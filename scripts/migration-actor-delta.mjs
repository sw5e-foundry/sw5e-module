/**
 * Build the ActorDelta write for an unlinked token.
 *
 * The migration may compute its intended result from the merged synthetic actor.
 * That result is not the token delta. ActorDelta stores overrides only. A value
 * that equals the base actor is still an override when the delta already has
 * that key. A diff of the synthetic actor against the base actor drops those
 * keys, so this starts from the existing delta and then adds only token-local
 * migration changes.
 */

const SCALAR_KEYS = ["name", "type", "img", "system", "flags", "ownership"];
const COLLECTION_KEYS = ["items", "effects"];

function clone(value) {
	if ( value === undefined ) return undefined;
	const deepClone = globalThis.foundry?.utils?.deepClone;
	if ( typeof deepClone === "function" ) return deepClone(value);
	return structuredClone(value);
}

function isPlainObject(value) {
	return Boolean(value) && (typeof value === "object") && !Array.isArray(value);
}

function same(left, right) {
	return JSON.stringify(left) === JSON.stringify(right);
}

function hasPath(root, path) {
	let current = root;
	for ( const key of path ) {
		if ( !isPlainObject(current) || !Object.hasOwn(current, key) ) return false;
		current = current[key];
	}
	return true;
}

function getPath(root, path) {
	let current = root;
	for ( const key of path ) {
		if ( !isPlainObject(current) || !Object.hasOwn(current, key) ) return undefined;
		current = current[key];
	}
	return current;
}

function setPath(root, path, value) {
	let current = root;
	for ( let index = 0; index < path.length - 1; index += 1 ) {
		const key = path[index];
		if ( !isPlainObject(current[key]) ) current[key] = {};
		current = current[key];
	}
	current[path[path.length - 1]] = value;
}

function walkLeaves(node, visit, path=[]) {
	if ( Array.isArray(node) ) {
		if ( path.length ) visit(path, node);
		return;
	}
	if ( !isPlainObject(node) ) {
		if ( path.length ) visit(path, node);
		return;
	}
	for ( const [key, value] of Object.entries(node) ) {
		walkLeaves(value, visit, path.concat(key));
	}
}

/**
 * Keep every key the delta already stored. Update a leaf when the migrated
 * synthetic still has that path. Do not drop a leaf because it equals the base.
 * @param {*} originalNode
 * @param {*} migratedNode
 * @returns {*}
 */
function refreshOverrideTree(originalNode, migratedNode) {
	if ( !isPlainObject(originalNode) ) {
		return migratedNode === undefined ? clone(originalNode) : clone(migratedNode);
	}
	const out = {};
	for ( const [key, value] of Object.entries(originalNode) ) {
		if ( key === "_id" || key === "_tombstone" ) {
			out[key] = value;
			continue;
		}
		const migratedHas = isPlainObject(migratedNode) && Object.hasOwn(migratedNode, key);
		if ( isPlainObject(value) ) {
			const child = refreshOverrideTree(value, migratedHas ? migratedNode[key] : undefined);
			if ( isPlainObject(child) && Object.keys(child).length ) out[key] = child;
			else if ( !isPlainObject(child) && migratedHas ) out[key] = child;
			continue;
		}
		if ( !migratedHas ) continue;
		out[key] = clone(migratedNode[key]);
	}
	return out;
}

/**
 * Add migration changes that are not already explicit overrides and do not
 * simply match the base actor. Matching the base is inheritance.
 * @param {object} overrideNode
 * @param {object} beforeNode
 * @param {object} migratedNode
 * @param {object} baseNode
 * @returns {object}
 */
function addTokenLocalLeaves(overrideNode, beforeNode, migratedNode, baseNode) {
	const out = clone(overrideNode ?? {});
	walkLeaves(migratedNode, (path, migratedValue) => {
		if ( hasPath(out, path) ) return;
		if ( hasPath(beforeNode, path) && same(migratedValue, getPath(beforeNode, path)) ) return;
		if ( same(migratedValue, getPath(baseNode, path)) ) return;
		setPath(out, path, clone(migratedValue));
	});
	return out;
}

function byId(entries=[]) {
	const map = new Map();
	for ( const entry of entries ) {
		if ( entry?._id ) map.set(entry._id, entry);
	}
	return map;
}

/**
 * @param {object[]} originalEntries
 * @param {object[]} beforeEntries
 * @param {object[]} migratedEntries
 * @param {object[]} baseEntries
 * @returns {object[]}
 */
function buildEmbeddedDelta(originalEntries, beforeEntries, migratedEntries, baseEntries, baseKnown) {
	const migratedById = byId(migratedEntries);
	const beforeById = byId(beforeEntries);
	const baseById = byId(baseEntries);
	const result = [];
	const seen = new Set();

	for ( const entry of originalEntries ) {
		if ( !entry?._id ) continue;
		seen.add(entry._id);
		if ( entry._tombstone ) {
			result.push({ _id: entry._id, _tombstone: true });
			continue;
		}
		const migrated = migratedById.get(entry._id);
		if ( !migrated ) {
			result.push({ _id: entry._id, _tombstone: true });
			continue;
		}
		const baseDoc = baseById.get(entry._id);
		const refreshed = refreshOverrideTree(entry, migrated);
		refreshed._id = entry._id;
		const withLocal = baseDoc
			? addTokenLocalLeaves(refreshed, entry, migrated, baseDoc)
			: clone(migrated);
		withLocal._id = entry._id;
		delete withLocal._tombstone;
		result.push(withLocal);
	}

	if ( !baseKnown ) return result;

	for ( const [id] of beforeById) {
		if ( seen.has(id) || migratedById.has(id) || !baseById.has(id) ) continue;
		result.push({ _id: id, _tombstone: true });
		seen.add(id);
	}

	for ( const doc of migratedEntries ) {
		if ( !doc?._id || seen.has(doc._id) || baseById.has(doc._id) || beforeById.has(doc._id) ) continue;
		result.push(clone(doc));
		seen.add(doc._id);
	}

	return result;
}

function diffEmbedded(originalEntries=[], desiredEntries=[]) {
	const originalById = byId(originalEntries);
	const operations = [];
	for ( const entry of desiredEntries ) {
		const previous = originalById.get(entry._id);
		if ( !previous || !same(previous, entry) ) operations.push(clone(entry));
	}
	return operations;
}

/**
 * @param {object} params
 * @param {object} [params.deltaSource]         Current ActorDelta source.
 * @param {object} [params.syntheticSource]     Merged actor before this migration pass.
 * @param {object} [params.migratedSynthetic]   Intended merged actor after migration.
 * @param {object} [params.baseSource]          Base actor source, already migrated on its own pass.
 * @param {boolean} [params.baseKnown]          False when the base actor document is unavailable.
 *                                              Token-local additions are not inferred against an empty base.
 * @returns {{beforeSource: object, preparedUpdate: object, writePayload: object}|null}
 */
export function buildUnlinkedTokenDeltaWrite({
	deltaSource={},
	syntheticSource={},
	migratedSynthetic={},
	baseSource={},
	baseKnown=true
}={}) {
	const original = clone(deltaSource ?? {});
	const desired = {};
	if ( original._id ) desired._id = original._id;

	for ( const key of SCALAR_KEYS ) {
		const originalValue = original[key];
		const hadOverride = originalValue !== undefined;
		if ( hadOverride && !isPlainObject(originalValue) ) {
			const migratedValue = migratedSynthetic?.[key];
			desired[key] = migratedValue === undefined ? clone(originalValue) : clone(migratedValue);
			continue;
		}
		if ( !hadOverride && !isPlainObject(migratedSynthetic?.[key]) ) {
			const migratedValue = migratedSynthetic?.[key];
			if (
				baseKnown
				&& migratedValue !== undefined
				&& !same(migratedValue, syntheticSource?.[key])
				&& !same(migratedValue, baseSource?.[key])
			) desired[key] = clone(migratedValue);
			continue;
		}
		const refreshed = hadOverride
			? refreshOverrideTree(originalValue, migratedSynthetic?.[key])
			: {};
		const withLocal = baseKnown
			? addTokenLocalLeaves(
				refreshed,
				syntheticSource?.[key],
				migratedSynthetic?.[key],
				baseSource?.[key]
			)
			: refreshed;
		if ( isPlainObject(withLocal) && Object.keys(withLocal).length ) desired[key] = withLocal;
	}

	for ( const key of COLLECTION_KEYS ) {
		const entries = buildEmbeddedDelta(
			Array.isArray(original[key]) ? original[key] : [],
			Array.isArray(syntheticSource?.[key]) ? syntheticSource[key] : [],
			Array.isArray(migratedSynthetic?.[key]) ? migratedSynthetic[key] : [],
			Array.isArray(baseSource?.[key]) ? baseSource[key] : [],
			baseKnown
		);
		if ( entries.length ) desired[key] = entries;
	}

	const writePayload = {};
	for ( const key of SCALAR_KEYS ) {
		if ( desired[key] === undefined ) continue;
		if ( !same(original[key], desired[key]) ) writePayload[key] = clone(desired[key]);
	}
	for ( const key of COLLECTION_KEYS ) {
		const operations = diffEmbedded(original[key], desired[key]);
		if ( operations.length ) writePayload[key] = operations;
	}

	if ( !Object.keys(writePayload).length ) return null;
	return {
		beforeSource: original,
		preparedUpdate: desired,
		writePayload
	};
}
