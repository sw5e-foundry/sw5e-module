/**
 * Build the ActorDelta write for an unlinked token.
 *
 * The migration may compute its intended result from the merged synthetic actor.
 * That result is not the token delta. ActorDelta stores overrides only. A value
 * that equals the base actor is still an override when the delta already has
 * that key. A diff of the synthetic actor against the base actor drops those
 * keys, so this starts from the existing delta and then adds only token-local
 * migration changes.
 *
 * The write converges: comparisons ignore key order, stored fields the synthetic
 * actor never shows (old keys the document class migrates on load, empty
 * objects) are kept as stored, and a field the migration removed is written as
 * Foundry's ForcedDeletion, since a recursive update cannot remove an omitted key.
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

/** Key-order-insensitive JSON: a reordered object is the same stored value. */
function canonicalJson(value) {
	return JSON.stringify(value, (_key, entry) => {
		if ( !isPlainObject(entry) ) return entry;
		return Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]));
	});
}

function same(left, right) {
	return canonicalJson(left) === canonicalJson(right);
}

/**
 * Foundry's native deletion operator, for a delta field the migration removed.
 * A recursive update leaves an omitted key in place, so omission cannot delete it.
 * Without the operator the write is refused rather than silently dropped.
 * @returns {object}
 */
function createForcedDeletion() {
	const ForcedDeletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
	if ( typeof ForcedDeletion !== "function" ) {
		throw new Error("removing an ActorDelta field needs foundry.data.operators.ForcedDeletion, which is not available");
	}
	return new ForcedDeletion();
}

/**
 * Clone a desired override and mark each removed path with ForcedDeletion.
 * @param {object} desired
 * @param {string[][]} deletions
 * @returns {object}
 */
function withDeletions(desired, deletions=[]) {
	const payload = clone(desired) ?? {};
	for ( const path of deletions ) setPath(payload, path, createForcedDeletion());
	return payload;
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
 *
 * A stored key the migrated synthetic lacks is one of two things:
 * - the synthetic actor before migration lacked it too: the document class reads
 *   it on load (dnd5e's old `movement.walk`, `legact.value`) or it is an empty
 *   object the synthetic omits. It is an intentionally preserved delta field and
 *   is kept exactly as stored;
 * - the synthetic actor had it and the migration removed it: a required deletion,
 *   recorded in `deletions` and absent from the result.
 * @param {*} originalNode
 * @param {*} migratedNode
 * @param {*} beforeNode          The same node of the synthetic actor before migration.
 * @param {string[][]} deletions  Receives the paths the migration removed.
 * @param {string[]} [path]
 * @returns {*}
 */
function refreshOverrideTree(originalNode, migratedNode, beforeNode, deletions, path=[]) {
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
		if ( !migratedHas ) {
			const beforeHas = isPlainObject(beforeNode) && Object.hasOwn(beforeNode, key);
			if ( beforeHas ) deletions.push(path.concat(key));
			else out[key] = clone(value);
			continue;
		}
		const migratedValue = migratedNode[key];
		if ( isPlainObject(value) && isPlainObject(migratedValue) ) {
			out[key] = refreshOverrideTree(value, migratedValue, isPlainObject(beforeNode) ? beforeNode[key] : undefined,
				deletions, path.concat(key));
		}
		else out[key] = clone(migratedValue);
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
 * @returns {{entries: object[], deletions: Map<string, string[][]>}}
 */
function buildEmbeddedDelta(originalEntries, beforeEntries, migratedEntries, baseEntries, baseKnown) {
	const migratedById = byId(migratedEntries);
	const beforeById = byId(beforeEntries);
	const baseById = byId(baseEntries);
	const result = [];
	const deletions = new Map();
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
		const beforeDoc = beforeById.get(entry._id) ?? entry;
		const removed = [];
		const refreshed = refreshOverrideTree(entry, migrated, beforeDoc, removed);
		refreshed._id = entry._id;
		// A token-only document has no base to inherit from: every migrated change is local.
		const withLocal = addTokenLocalLeaves(refreshed, beforeDoc, migrated, baseDoc ?? {});
		withLocal._id = entry._id;
		delete withLocal._tombstone;
		result.push(withLocal);
		if ( removed.length ) deletions.set(entry._id, removed);
	}

	if ( !baseKnown ) return { entries: result, deletions };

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

	return { entries: result, deletions };
}

function diffEmbedded(originalEntries=[], desiredEntries=[], deletions=new Map()) {
	const originalById = byId(originalEntries);
	const operations = [];
	for ( const entry of desiredEntries ) {
		const previous = originalById.get(entry._id);
		const removed = deletions.get(entry._id);
		if ( !previous || !same(previous, entry) || removed?.length ) operations.push(withDeletions(entry, removed));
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
	const deletions = {};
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
		const removed = [];
		const refreshed = hadOverride
			? refreshOverrideTree(originalValue, migratedSynthetic?.[key], syntheticSource?.[key], removed)
			: {};
		if ( removed.length ) deletions[key] = removed;
		const withLocal = baseKnown
			? addTokenLocalLeaves(
				refreshed,
				syntheticSource?.[key],
				migratedSynthetic?.[key],
				baseSource?.[key]
			)
			: refreshed;
		// A stored override object stays, even when it is empty.
		if ( isPlainObject(withLocal) && (hadOverride || Object.keys(withLocal).length) ) desired[key] = withLocal;
	}

	const embeddedDeletions = {};
	for ( const key of COLLECTION_KEYS ) {
		const { entries, deletions: removed } = buildEmbeddedDelta(
			Array.isArray(original[key]) ? original[key] : [],
			Array.isArray(syntheticSource?.[key]) ? syntheticSource[key] : [],
			Array.isArray(migratedSynthetic?.[key]) ? migratedSynthetic[key] : [],
			Array.isArray(baseSource?.[key]) ? baseSource[key] : [],
			baseKnown
		);
		if ( entries.length ) desired[key] = entries;
		embeddedDeletions[key] = removed;
	}

	// Compare without key order. Write only what differs; removals use ForcedDeletion
	// because the recursive update cannot remove a key it omits.
	const writePayload = {};
	for ( const key of SCALAR_KEYS ) {
		if ( desired[key] === undefined ) continue;
		const removed = deletions[key] ?? [];
		if ( !same(original[key], desired[key]) || removed.length ) {
			writePayload[key] = removed.length ? withDeletions(desired[key], removed) : clone(desired[key]);
		}
	}
	for ( const key of COLLECTION_KEYS ) {
		const operations = diffEmbedded(original[key], desired[key], embeddedDeletions[key]);
		if ( operations.length ) writePayload[key] = operations;
	}

	if ( !Object.keys(writePayload).length ) return null;
	return {
		beforeSource: original,
		preparedUpdate: desired,
		writePayload
	};
}
