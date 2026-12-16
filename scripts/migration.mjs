import {
	getModule,
	getModuleSettingValue,
	getModuleId,
	getModulePath,
	normalizeCompendiumReferences,
	normalizeCompendiumUuid,
	SETTINGS_NAMESPACE
} from "./module-support.mjs";
import {
	normalizeDnd5eItemSource,
	normalizeLegacyMasterActorSource,
	normalizeLegacyMasterItemSource
} from "./dnd5e-source-normalization.mjs";
import {
	getStarshipPrototypeTokenDimensions,
	normalizeLegacyStarshipActorSource,
	normalizeLegacyStarshipItemSource
} from "./starship-data.mjs";
import { normalizeAdvancementGrants } from "./proficiency-utils.mjs";
import { migrateBlasterWeaponData } from "./blaster-migration.mjs";
import {
	foldOrphanPhbCurrencyWallet,
	normalizeSwPriceDenomination
} from "./currencies.mjs";
import { applyManeuverFormulaMigration } from "./maneuver-formula-migration.mjs";
import {
	applyStarshipFoodCurrentMigration,
	auditStarshipFoodCurrent,
	beginStarshipFoodCurrentMigrationReport,
	endStarshipFoodCurrentMigrationReport,
	getActiveStarshipFoodCurrentMigrationReport
} from "./starship-food-value-migration.mjs";
import {
	cleanEffectAdvancementSupplantedChanges,
	remapSuperiorityEffectKeys
} from "./effect-change-collection.mjs";
import {
	createForcedReplacement,
	isForcedReplacement,
	unwrapForcedReplacement,
	unwrapForcedReplacementsDeep,
	valuesEqual
} from "./migration-operators.mjs";
import { executeAutoThrustersRemediation, verifyLiveAutoThrustersPostcondition } from "./auto-thrusters-remediation.mjs";
import { executeBwingResourceRemediation } from "./bwing-resource-remediation.mjs";
import { waitForDnd5eMigrationCompletion } from "./dnd5e-migration-barrier.mjs";
import { buildUnlinkedTokenDeltaWrite } from "./migration-actor-delta.mjs";
import {
	applyImagePathMigration,
	ArtworkMigrationInvariantError,
	collectArtworkInvariantViolations,
	formatArtworkInvariantDiagnostic
} from "./image-path-migration.mjs";
import {
	SOURCE_CONTEXT,
	describeItemSystemShape,
	getAdvancementEntries,
	emitMissingSystemDiagnostic,
	createMigrationRunState,
	recordDocumentFailure,
	recordAutoThrustersRemediationResult,
	recordBwingResourceRemediationResult,
	countBlockingAutoThrustersRemediationResults,
	countBlockingBwingResourceResults,
	countContinuableAutoThrustersResults,
	countContinuableBwingResourceResults,
	countNeedsReviewResults,
	collectMigrationCauseRows,
	hasBlockingMigrationOutcome,
	hasContinuableActorLevelErrors,
	upsertPackLedger,
	buildBoundedIdentity,
	classifyMissingSystem
} from "./migration-identity.mjs";

export { auditStarshipFoodCurrent };
export {
	SOURCE_CONTEXT,
	describeItemSystemShape,
	classifyMissingSystem,
	buildBoundedIdentity,
	countBlockingAutoThrustersRemediationResults
};

const MIGRATABLE_COMPENDIUM_DOCUMENTS = ["Actor", "Item", "Scene", "JournalEntry", "RollTable"];

let activeMigrationRun = null;
let lastMigrationRun = null;

export function getActiveMigrationRun() {
	return activeMigrationRun;
}

export function getLastMigrationRun() {
	return lastMigrationRun;
}

export class MigrationDocumentError extends Error {
	constructor(message, { cause, identity, packLedger, partialWrites }={}) {
		super(message, { cause });
		this.name = "MigrationDocumentError";
		this.identity = identity ?? null;
		this.originalError = cause ?? null;
		this.originalStack = cause?.stack ?? this.stack;
		this.packLedger = packLedger ?? [];
		this.partialWrites = Boolean(partialWrites);
	}
}

/**
 * Raised when a full-source write payload would empty a non-empty keyed Item collection
 * (`system.advancement`, `system.activities`) that the live document still holds.
 */
export class MigrationCollectionLossError extends Error {
	/**
	 * @param {object[]} violations
	 */
	constructor(violations=[]) {
		const first = violations[0];
		const summary = first
			? `${first.documentType} ${first.documentId} item ${first.itemId ?? first.documentId} ${first.collection} (${first.before} -> ${first.after})`
			: "unknown";
		super(`SW5E migration refused to persist collection loss (${violations.length}): ${summary}`);
		this.name = "MigrationCollectionLossError";
		this.violations = violations;
	}
}

/**
 * Raised when source serialization exposes an embedded-document ID that cannot be
 * expanded from the live collection. Fail closed so a full-source write cannot
 * persist unresolved ID strings.
 */
export class MigrationUnexpandedEmbedError extends Error {
	/**
	 * @param {object} [identity]
	 */
	constructor({ parentType, parentId, embeddedName, embedId }={}) {
		super(`SW5E migration could not expand embedded ${embeddedName ?? "collection"} ${embedId ?? "unknown"} on ${parentType ?? "Document"} ${parentId ?? "unknown"}`);
		this.name = "MigrationUnexpandedEmbedError";
		this.parentType = parentType ?? null;
		this.parentId = parentId ?? null;
		this.embeddedName = embeddedName ?? null;
		this.embedId = embedId ?? null;
	}
}

/** Keyed Item collections that must never be emptied by a migration write. */
const GUARDED_ITEM_COLLECTIONS = ["advancement", "activities"];

function isMapLikeCollection(value) {
	return Boolean(
		value
		&& (typeof value === "object")
		&& !Array.isArray(value)
		&& (typeof value.size === "number")
		&& (typeof value.get === "function")
		&& (typeof value.keys === "function")
		&& (typeof value.forEach === "function")
	);
}

/**
 * Count meaningful keyed-collection entries without mutating the value.
 * Accepts arrays, plain objects, Map-like fixtures, ForcedReplacement wrappers,
 * missing, and null.
 * @param {*} value
 * @returns {number}
 */
function countKeyedEntries(value) {
	if ( (value === undefined) || (value === null) ) return 0;
	if ( isForcedReplacement(value) ) value = unwrapForcedReplacement(value);
	if ( (value === undefined) || (value === null) ) return 0;
	if ( Array.isArray(value) ) return value.filter(v => v && (typeof v === "object")).length;
	if ( isMapLikeCollection(value) ) return Number(value.size);
	if ( typeof value === "object" ) return Object.keys(value).length;
	return 0;
}

function getLiveItemSystemSource(liveItem) {
	let system = liveItem?._source?.system;
	if ( !system && (typeof liveItem?.toObject === "function") ) system = liveItem.toObject()?.system;
	return (system && (typeof system === "object")) ? system : null;
}

/**
 * Compare one Item payload against the live Item source for guarded collection loss.
 * @param {object} liveItem     Live Item document (or mock)
 * @param {object} payloadItem  Item data about to be written
 * @param {object} identity
 * @returns {object[]}
 */
function collectItemCollectionLossViolations(liveItem, payloadItem, identity={}) {
	const violations = [];
	if ( !payloadItem || (typeof payloadItem !== "object") ) return violations;
	const payloadSystem = payloadItem.system;
	const hasSystemObject = payloadSystem && (typeof payloadSystem === "object") && !isForcedReplacement(payloadSystem);
	const liveSystem = getLiveItemSystemSource(liveItem);
	if ( !liveSystem ) return violations;
	for ( const key of GUARDED_ITEM_COLLECTIONS ) {
		const before = countKeyedEntries(liveSystem[key]);
		if ( before === 0 ) continue;
		const flatKey = `system.${key}`;
		let after;
		if ( flatKey in payloadItem ) after = payloadItem[flatKey];
		else if ( hasSystemObject ) after = payloadSystem[key];
		else continue;
		const afterCount = countKeyedEntries(after);
		if ( afterCount > 0 ) continue;
		violations.push({ ...identity, collection: flatKey, before, after: afterCount });
	}
	return violations;
}

/**
 * Collect advancement/activity loss violations for a write candidate. Only full-source
 * (`recursive: false`) writes can delete keys, so recursive diff writes are not checked
 * here. Embedded Item/ActiveEffect loss is checked by collectEmbeddedLossViolations.
 * @param {object} candidate
 * @returns {object[]}
 */
function collectCandidateCollectionLossViolations(candidate) {
	if ( !candidate ) return [];
	if ( !candidate.persistSourceMigration && (candidate.options?.recursive !== false) ) return [];
	const payload = candidate.writePayload ?? candidate.preparedUpdate;
	if ( !payload || (typeof payload !== "object") ) return [];
	const doc = candidate.document;
	const base = {
		documentType: candidate.documentType,
		documentId: candidate.documentId,
		documentUuid: candidate.document?.uuid ?? null,
		documentName: candidate.logName ?? null,
		caller: candidate.caller ?? null,
		operation: candidate.caller ?? "persistSourceMigration"
	};
	const violations = [];
	if ( candidate.documentType === "Item" ) {
		violations.push(...collectItemCollectionLossViolations(doc, payload, { ...base, itemId: candidate.documentId }));
	}
	const items = isForcedReplacement(payload.items) ? undefined : payload.items;
	if ( Array.isArray(items) ) {
		for ( const itemPayload of items ) {
			if ( !itemPayload || (typeof itemPayload !== "object") ) continue;
			const liveItem = doc?.items?.get?.(itemPayload._id);
			if ( !liveItem ) continue;
			violations.push(...collectItemCollectionLossViolations(liveItem, itemPayload, {
				...base,
				itemId: itemPayload._id,
				itemName: itemPayload.name ?? null
			}));
		}
	}
	return violations;
}

/* -------------------------------------------- */
/*  Embedded Document Loss Guard                */
/* -------------------------------------------- */

const EMBEDDED_GUARD_DOCUMENT_TYPES = ["Actor", "Item"];

function getEmbeddedGuardIdentity(candidate) {
	return {
		documentType: candidate?.documentType ?? null,
		documentId: candidate?.documentId ?? null,
		documentUuid: candidate?.document?.uuid ?? null,
		documentName: candidate?.logName ?? null,
		caller: candidate?.caller ?? null,
		operation: candidate?.caller ?? "persistSourceMigration"
	};
}

/**
 * IDs of the entries in a source array. ID-string refs count as entries.
 * @param {Array|undefined} entries
 * @returns {Set<string>}
 */
function getSourceEntryIds(entries) {
	const ids = new Set();
	if ( !Array.isArray(entries) ) return ids;
	for ( const entry of entries ) {
		const id = (typeof entry === "string") ? entry : (entry?._id ?? entry?.id ?? null);
		if ( id ) ids.add(id);
	}
	return ids;
}

/**
 * IDs of a live embedded collection: valid documents and invalid (hidden) documents.
 * @param {object|undefined} collection
 * @returns {Set<string>}
 */
function getLiveCollectionIds(collection) {
	const ids = new Set();
	if ( !collection ) return ids;
	const entries = Array.isArray(collection.contents) ? collection.contents
		: (typeof collection.values === "function" ? Array.from(collection.values()) : []);
	for ( const entry of entries ) {
		const id = entry?.id ?? entry?._id ?? null;
		if ( id ) ids.add(id);
	}
	for ( const id of collection.invalidDocumentIds ?? [] ) ids.add(id);
	return ids;
}

function getLiveEmbeddedDocument(collection, id) {
	return collection?.get?.(id) ?? collection?.get?.(id, { invalid: true }) ?? collection?.getInvalid?.(id) ?? null;
}

function unionIds(...sets) {
	const out = new Set();
	for ( const set of sets ) for ( const id of set ) out.add(id);
	return out;
}

/**
 * Every embedded ID the write must keep: the union of the source the migration read,
 * the live collection, and the live collection's invalid documents.
 * @param {object} candidate
 * @returns {{items: Set<string>, effects: Set<string>, itemEffects: Map<string, Set<string>>}}
 */
function getExpectedEmbeddedIds(candidate) {
	const before = candidate.beforeSource ?? {};
	const doc = candidate.document;
	const expected = { items: new Set(), effects: new Set(), itemEffects: new Map() };
	expected.effects = unionIds(getSourceEntryIds(before.effects), getLiveCollectionIds(doc?.effects));
	if ( candidate.documentType !== "Actor" ) return expected;
	expected.items = unionIds(getSourceEntryIds(before.items), getLiveCollectionIds(doc?.items));
	const beforeItems = new Map((Array.isArray(before.items) ? before.items : [])
		.filter(item => item && (typeof item === "object"))
		.map(item => [item._id, item]));
	for ( const itemId of expected.items ) {
		const liveItem = getLiveEmbeddedDocument(doc?.items, itemId);
		const ids = unionIds(getSourceEntryIds(beforeItems.get(itemId)?.effects), getLiveCollectionIds(liveItem?.effects));
		if ( ids.size ) expected.itemEffects.set(itemId, ids);
	}
	return expected;
}

function isDeclaredEmbeddedRemoval(candidate, key) {
	const declared = candidate.allowedEmbeddedRemovals;
	if ( !declared ) return false;
	return (declared instanceof Set) ? declared.has(key) : Array.from(declared).includes(key);
}

const EMBEDDED_GUARD_COLLECTIONS = ["items", "effects"];

/** The guard cannot establish the result of a write; the write is refused. */
class EmbeddedGuardUnavailableError extends Error {
	constructor(message) {
		super(`validation unavailable: ${message}`);
		this.name = "EmbeddedGuardUnavailableError";
	}
}

function guardViolation(identity, collection, stage, reason, extra={}) {
	return { ...identity, ...extra, collection, stage, before: extra.before ?? 1, after: extra.after ?? 0, reason };
}

/**
 * Clone a write payload for verification. ForcedReplacement operators are rebuilt around a
 * cloned value (foundry.utils.deepClone keeps operators by reference), so verification
 * cannot modify the real payload.
 * @param {*} value
 * @returns {*}
 */
function cloneGuardPayload(value) {
	if ( isForcedReplacement(value) ) return createForcedReplacement(cloneGuardPayload(unwrapForcedReplacement(value)));
	if ( Array.isArray(value) ) return value.map(cloneGuardPayload);
	if ( value && (typeof value === "object") ) {
		const proto = Object.getPrototypeOf(value);
		if ( (proto !== Object.prototype) && (proto !== null) ) return value; // ForcedDeletion carries no data
		const out = {};
		for ( const [key, entry] of Object.entries(value) ) out[key] = cloneGuardPayload(entry);
		return out;
	}
	return value;
}

/** Whether a payload changes an embedded collection: `items`, `effects`, dotted or `-=` keys. */
function payloadTouchesEmbedded(payload) {
	if ( !payload || (typeof payload !== "object") ) return false;
	return Object.keys(payload).some(key => EMBEDDED_GUARD_COLLECTIONS.includes(key.replace(/^-=/, "").split(".")[0]));
}

/**
 * Embedded IDs the payload supplies itself (tombstones excluded). They must exist after
 * the write as well.
 * @param {object} payload
 * @returns {{items: Set<string>, effects: Set<string>, itemEffects: Map<string, Set<string>>}}
 */
function getSuppliedEmbeddedIds(payload) {
	const plain = unwrapForcedReplacementsDeep(payload) ?? {};
	const supplied = { items: new Set(), effects: new Set(), itemEffects: new Map() };
	for ( const key of EMBEDDED_GUARD_COLLECTIONS ) {
		for ( const entry of (Array.isArray(plain[key]) ? plain[key] : []) ) {
			if ( !entry?._id || entry._tombstone ) continue;
			supplied[key].add(entry._id);
			if ( key !== "items" ) continue;
			const effectIds = getSourceEntryIds(entry.effects);
			if ( effectIds.size ) supplied.itemEffects.set(entry._id, effectIds);
		}
	}
	return supplied;
}

function mergeEmbeddedIdSets(...sets) {
	const out = { items: new Set(), effects: new Set(), itemEffects: new Map() };
	for ( const set of sets ) {
		for ( const id of set.items ) out.items.add(id);
		for ( const id of set.effects ) out.effects.add(id);
		for ( const [itemId, ids] of set.itemEffects ) out.itemEffects.set(itemId, unionIds(out.itemEffects.get(itemId) ?? [], ids));
	}
	return out;
}

function collectMissingEmbeddedIds(candidate, expectedIds, resultEntries, key) {
	const present = getSourceEntryIds(resultEntries);
	const missing = [];
	for ( const id of expectedIds ) {
		if ( present.has(id) || isDeclaredEmbeddedRemoval(candidate, `${key}:${id}`) ) continue;
		missing.push(id);
	}
	return missing;
}

/**
 * Compare the expected embedded IDs against a source shaped like the document.
 * @param {object} candidate
 * @param {object} expected
 * @param {object} result             Plain source, or a constructed clone (`toEntries` reads it).
 * @param {object} identity
 * @param {string} stage              "payload" or "validated-clone".
 * @param {Function} toEntries        (container, key) => entry array or undefined.
 * @returns {object[]}
 */
function collectEmbeddedPresenceViolations(candidate, expected, result, identity, stage, toEntries) {
	const violations = [];
	const report = (collection, expectedIds, entries, extra={}) => {
		const missing = collectMissingEmbeddedIds(candidate, expectedIds, entries, extra.declaredPrefix ?? collection);
		if ( !missing.length ) return;
		violations.push({
			...identity,
			...extra,
			collection,
			stage,
			before: expectedIds.size,
			after: expectedIds.size - missing.length,
			missing,
			reason: (entries === undefined) ? "embedded collection omitted from payload" : "embedded documents missing"
		});
	};
	if ( expected.items.size ) report("items", expected.items, toEntries(result, "items"));
	if ( expected.effects.size ) report("effects", expected.effects, toEntries(result, "effects"));
	const resultItems = toEntries(result, "items") ?? [];
	for ( const [itemId, ids] of expected.itemEffects ) {
		const item = resultItems.find(entry => (entry?._id ?? entry?.id) === itemId);
		if ( !item ) continue;
		report(`items.${itemId}.effects`, ids, toEntries(item, "effects"), {
			itemId,
			declaredPrefix: `items:${itemId}.effects`
		});
	}
	return violations;
}

function plainEntries(container, key) {
	const value = container?.[key];
	return Array.isArray(value) ? value : undefined;
}

function documentEntries(container, key) {
	const collection = container?.[key];
	if ( !collection ) return undefined;
	if ( Array.isArray(collection) ) return collection;
	const entries = Array.isArray(collection.contents) ? collection.contents
		: (typeof collection.values === "function" ? Array.from(collection.values()) : []);
	const invalid = Array.from(collection.invalidDocumentIds ?? []).map(id => ({ _id: id, invalid: true }));
	return [...entries, ...invalid];
}

function getIsolationContext(doc) {
	const context = {};
	if ( doc?.parent ) context.parent = doc.parent;
	if ( doc?.pack ) context.pack = doc.pack;
	return context;
}

function getIsolatingDocumentClass(documentType) {
	const DocumentClass = globalThis.CONFIG?.[documentType]?.documentClass;
	if ( typeof DocumentClass?.fromSource !== "function" ) {
		throw new EmbeddedGuardUnavailableError(`no ${documentType} document class can build an isolated copy`);
	}
	return DocumentClass;
}

/**
 * Validate a full-source payload by constructing an isolated document from a clone.
 * Embedded documents that fail validation throw (`dropInvalidEmbedded: false`), so a
 * payload that Foundry would accept by dropping a child is refused here.
 * @returns {object}  The constructed clone.
 * @throws {EmbeddedGuardUnavailableError}  When no document class can construct it.
 */
function constructValidatedClone(candidate, payload) {
	const DocumentClass = getIsolatingDocumentClass(candidate.documentType);
	return DocumentClass.fromSource(foundry.utils.deepClone(payload), {
		strict: true,
		dropInvalidEmbedded: false,
		...getIsolationContext(candidate.document)
	});
}

/** Invalid embedded documents of a document, as `items:<id>`, `effects:<id>`, `items:<id>.effects:<id>`. */
function collectInvalidEmbeddedKeys(doc) {
	const keys = new Set();
	const add = (collection, prefix) => {
		for ( const id of collection?.invalidDocumentIds ?? [] ) keys.add(`${prefix}:${id}`);
	};
	add(doc?.items, "items");
	add(doc?.effects, "effects");
	for ( const item of documentEntries(doc, "items") ?? [] ) {
		if ( item?.invalid ) continue;
		add(item?.effects, `items:${item?.id ?? item?._id}.effects`);
	}
	return keys;
}

function collectNewlyInvalidViolations(invalidBefore, doc, identity, stage) {
	const added = [...collectInvalidEmbeddedKeys(doc)].filter(key => !invalidBefore.has(key));
	if ( !added.length ) return [];
	return [guardViolation(identity, "embedded", stage, "embedded documents invalid after the update", {
		before: added.length,
		missing: added
	})];
}

/**
 * Apply a recursive write to an isolated copy with Foundry's own updateSource. The copy is
 * built from a clone of the source the migration read and receives a clone of the payload,
 * so neither the live document nor the real payload is touched.
 * @returns {{isolated: object, invalidBefore: Set<string>}}
 * @throws {EmbeddedGuardUnavailableError}  When no isolated copy can be built or updated.
 */
function applyToIsolatedCopy(candidate, payload) {
	const DocumentClass = getIsolatingDocumentClass(candidate.documentType);
	const source = candidate.beforeSource ?? candidate.document?.toObject?.();
	if ( !source || (typeof source !== "object") ) {
		throw new EmbeddedGuardUnavailableError(`no ${candidate.documentType} source to build an isolated copy from`);
	}
	const isolated = DocumentClass.fromSource(foundry.utils.deepClone(source), {
		strict: false,
		...getIsolationContext(candidate.document)
	});
	if ( typeof isolated?.updateSource !== "function" ) {
		throw new EmbeddedGuardUnavailableError(`the isolated ${candidate.documentType} copy cannot apply updates`);
	}
	const invalidBefore = collectInvalidEmbeddedKeys(isolated);
	isolated.updateSource(cloneGuardPayload(payload), {
		recursive: candidate.options?.recursive !== false,
		dropInvalidEmbedded: false
	});
	return { isolated, invalidBefore };
}

function isolatedSource(doc) {
	return doc?._source ?? doc?.toObject?.() ?? {};
}

function collectInvalidCloneViolations(clone, identity) {
	const violations = [];
	const check = (collection, path, extra={}) => {
		const invalid = Array.from(collection?.invalidDocumentIds ?? []);
		if ( invalid.length ) {
			violations.push({ ...identity, ...extra, collection: path, stage: "validated-clone", before: invalid.length,
				after: 0, missing: invalid, reason: "embedded documents invalid" });
		}
	};
	check(clone?.items, "items");
	check(clone?.effects, "effects");
	for ( const item of documentEntries(clone, "items") ?? [] ) {
		if ( item?.invalid ) continue;
		check(item?.effects, `items.${item?.id ?? item?._id}.effects`, { itemId: item?.id ?? item?._id });
	}
	return violations;
}

/**
 * Apply ActorDelta changes to an isolated ActorDelta built from a clone of the delta source
 * and parented to the live token, the way ActorDelta#updateSource builds its temporary
 * delta. The isolated delta builds its own synthetic actor, so the live delta, the live
 * synthetic actor and the base actor are not updated. Without a base actor the client
 * ActorDelta#updateSource does nothing, so the changes are applied with the common
 * BaseActorDelta implementation. Linked tokens are refused: their synthetic actor is the
 * live base actor.
 * @returns {{isolated: object, invalidBefore: Set<string>}}
 * @throws {EmbeddedGuardUnavailableError}
 */
function applyToIsolatedActorDelta(token, deltaSource, changes) {
	if ( !token ) throw new EmbeddedGuardUnavailableError("the ActorDelta has no parent token");
	if ( token.actorLink || token.isLinked ) {
		throw new EmbeddedGuardUnavailableError("ActorDelta changes on a linked token are not verified");
	}
	const DeltaClass = globalThis.CONFIG?.ActorDelta?.documentClass;
	if ( typeof DeltaClass?.fromSource !== "function" ) {
		throw new EmbeddedGuardUnavailableError("no ActorDelta document class can build an isolated copy");
	}
	const isolated = DeltaClass.fromSource(foundry.utils.deepClone(deltaSource ?? {}), { strict: false, parent: token });
	const synthetic = isolated?.syntheticActor ?? null;
	if ( synthetic && ((synthetic === token.actor) || (synthetic === token.baseActor)) ) {
		throw new EmbeddedGuardUnavailableError("the isolated ActorDelta resolved to a live actor");
	}
	const invalidBefore = collectInvalidEmbeddedKeys(synthetic);
	const options = { recursive: true, dropInvalidEmbedded: false };
	if ( synthetic && token.baseActor ) {
		if ( typeof isolated.updateSource !== "function" ) {
			throw new EmbeddedGuardUnavailableError("the isolated ActorDelta cannot apply updates");
		}
		isolated.updateSource(cloneGuardPayload(changes), options);
	}
	else {
		const baseUpdate = globalThis.foundry?.documents?.BaseActorDelta?.prototype?.updateSource;
		if ( typeof baseUpdate !== "function" ) {
			throw new EmbeddedGuardUnavailableError("BaseActorDelta#updateSource is not available");
		}
		baseUpdate.call(isolated, cloneGuardPayload(changes), options);
	}
	return { isolated, invalidBefore };
}

/**
 * Compare an ActorDelta before and after isolated changes.
 *
 * Every entry the delta held must remain; tombstones must stay tombstones; no new
 * tombstone may appear; every entry the changes supply must exist (an update to an
 * existing tombstone is ignored by Foundry and is not a loss); every effect of a managed
 * or supplied item must remain. With a base actor, the isolated synthetic actor must still
 * hold every item, actor effect and item effect the live synthetic actor has, so inherited
 * documents survive too.
 * @param {object} params
 * @returns {object[]}
 */
function collectActorDeltaResultViolations({ candidate, deltaBefore, changes, isolated, invalidBefore, liveSynthetic,
	identity, stage, declaredPrefix="" }) {
	const violations = [];
	const declared = key => isDeclaredEmbeddedRemoval(candidate, `${declaredPrefix}${key}`);
	const result = isolatedSource(isolated);
	const plainChanges = unwrapForcedReplacementsDeep(changes) ?? {};
	for ( const key of EMBEDDED_GUARD_COLLECTIONS ) {
		const beforeEntries = (Array.isArray(deltaBefore?.[key]) ? deltaBefore[key] : []).filter(entry => entry?._id);
		const resultEntries = (Array.isArray(result?.[key]) ? result[key] : []).filter(entry => entry?._id);
		const changeEntries = (Array.isArray(plainChanges[key]) ? plainChanges[key] : []).filter(entry => entry?._id);
		const beforeById = new Map(beforeEntries.map(entry => [entry._id, entry]));
		const resultById = new Map(resultEntries.map(entry => [entry._id, entry]));
		const missing = new Set();
		const tombstoned = [];
		const revived = [];
		for ( const entry of resultEntries ) {
			if ( entry._tombstone && !beforeById.get(entry._id)?._tombstone && !declared(`${key}:${entry._id}`) ) {
				tombstoned.push(entry._id);
			}
		}
		for ( const entry of beforeEntries ) {
			const after = resultById.get(entry._id);
			if ( !after ) {
				if ( !declared(`${key}:${entry._id}`) ) missing.add(entry._id);
			}
			else if ( entry._tombstone && !after._tombstone ) revived.push(entry._id);
		}
		for ( const entry of changeEntries ) {
			if ( entry._tombstone || beforeById.get(entry._id)?._tombstone ) continue;
			if ( !resultById.has(entry._id) && !declared(`${key}:${entry._id}`) ) missing.add(entry._id);
		}
		if ( missing.size ) {
			violations.push(guardViolation(identity, key, stage, "ActorDelta embedded documents missing", {
				before: beforeById.size, after: beforeById.size - missing.size, missing: [...missing]
			}));
		}
		if ( tombstoned.length ) {
			violations.push(guardViolation(identity, key, stage,
				"new ActorDelta tombstone would delete inherited embedded documents",
				{ before: tombstoned.length, missing: tombstoned }));
		}
		if ( revived.length ) {
			violations.push(guardViolation(identity, key, stage, "ActorDelta tombstone removed",
				{ before: revived.length, missing: revived }));
		}
		if ( key !== "items" ) continue;
		const changeById = new Map(changeEntries.map(entry => [entry._id, entry]));
		const itemIds = new Set([
			...beforeEntries.filter(entry => !entry._tombstone).map(entry => entry._id),
			...changeEntries.filter(entry => !entry._tombstone && !beforeById.get(entry._id)?._tombstone).map(entry => entry._id)
		]);
		for ( const itemId of itemIds ) {
			const after = resultById.get(itemId);
			if ( !after || after._tombstone ) continue;
			const expectedIds = unionIds(getSourceEntryIds(beforeById.get(itemId)?.effects),
				getSourceEntryIds(changeById.get(itemId)?.effects));
			const present = getSourceEntryIds(after.effects);
			const lost = [...expectedIds].filter(id => !present.has(id) && !declared(`items:${itemId}.effects:${id}`));
			if ( lost.length ) {
				violations.push(guardViolation(identity, `items.${itemId}.effects`, stage, "ActorDelta embedded documents missing", {
					itemId, before: expectedIds.size, after: expectedIds.size - lost.length, missing: lost
				}));
			}
		}
	}
	const synthetic = isolated?.syntheticActor ?? null;
	if ( liveSynthetic && synthetic ) {
		const expected = {
			items: getLiveCollectionIds(liveSynthetic.items),
			effects: getLiveCollectionIds(liveSynthetic.effects),
			itemEffects: new Map()
		};
		for ( const itemId of expected.items ) {
			const ids = getLiveCollectionIds(getLiveEmbeddedDocument(liveSynthetic.items, itemId)?.effects);
			if ( ids.size ) expected.itemEffects.set(itemId, ids);
		}
		const scopedCandidate = declaredPrefix
			? { ...candidate, allowedEmbeddedRemovals: Array.from(candidate.allowedEmbeddedRemovals ?? [])
				.filter(key => key.startsWith(declaredPrefix)).map(key => key.slice(declaredPrefix.length)) }
			: candidate;
		violations.push(...collectEmbeddedPresenceViolations(scopedCandidate, expected, synthetic, identity,
			`${stage}-synthetic-actor`, documentEntries));
		violations.push(...collectNewlyInvalidViolations(invalidBefore, synthetic, identity, `${stage}-synthetic-actor`));
	}
	return violations;
}

/**
 * Verify ActorDelta changes for a live token on an isolated delta. Errors are refusals.
 * @returns {object[]}
 */
function verifyActorDeltaChanges({ candidate, token, deltaBefore, changes, identity, stage, declaredPrefix }) {
	try {
		const { isolated, invalidBefore } = applyToIsolatedActorDelta(token, deltaBefore, changes);
		return collectActorDeltaResultViolations({
			candidate, deltaBefore, changes, isolated, invalidBefore,
			liveSynthetic: token.actor ?? null,
			identity, stage, declaredPrefix
		});
	} catch(err) {
		return [guardViolation(identity, "delta", stage, `ActorDelta changes failed verification: ${err?.message ?? err}`)];
	}
}

/**
 * Scene writes (world and compendium) carry token ActorDelta changes in `tokens[].delta`
 * (or legacy `actorData`). Each token change that touches embedded Items or ActiveEffects
 * is verified on an isolated ActorDelta for that token, as a token-pass ActorDelta write is.
 * @returns {object[]}
 */
function collectSceneTokenDeltaViolations(candidate, payload, identity) {
	const tokens = payload.tokens;
	if ( tokens === undefined ) return [];
	if ( !Array.isArray(tokens) ) {
		return [guardViolation(identity, "tokens", "scene-token-delta", "Scene token collection replacement is not verified")];
	}
	const scene = candidate.document;
	const beforeTokens = new Map((Array.isArray(candidate.beforeSource?.tokens) ? candidate.beforeSource.tokens : [])
		.filter(token => token?._id).map(token => [token._id, token]));
	const violations = [];
	for ( const tokenChange of tokens ) {
		if ( !tokenChange || (typeof tokenChange !== "object") ) continue;
		const deltaKey = ("delta" in tokenChange) ? "delta" : (("actorData" in tokenChange) ? "actorData" : null);
		if ( !deltaKey ) continue;
		const tokenId = tokenChange._id ?? null;
		const tokenIdentity = { ...identity, tokenId };
		const changes = tokenChange[deltaKey];
		if ( !changes || (typeof changes !== "object") || isForcedReplacement(changes) ) {
			violations.push(guardViolation(tokenIdentity, deltaKey, "scene-token-delta",
				"token ActorDelta removal or replacement is not verified"));
			continue;
		}
		if ( !payloadTouchesEmbedded(changes) ) continue;
		const token = scene?.tokens?.get?.(tokenId) ?? null;
		if ( !token ) {
			violations.push(guardViolation(tokenIdentity, deltaKey, "scene-token-delta", "token not found on the Scene"));
			continue;
		}
		const deltaBefore = token.delta?.toObject?.() ?? beforeTokens.get(tokenId)?.[deltaKey] ?? {};
		violations.push(...verifyActorDeltaChanges({
			candidate, token, deltaBefore, changes,
			identity: tokenIdentity,
			stage: "scene-token-delta",
			declaredPrefix: `tokens:${tokenId}.`
		}));
	}
	return violations;
}

/**
 * Collect embedded Item and ActiveEffect loss for a write candidate.
 *
 * Actor and Item writes: expected IDs come from the source the migration read, the live
 * collection and its invalid documents (actor items, actor effects, each item's effects),
 * plus every ID the payload supplies. A full-source (`recursive: false`) payload must list
 * every expected ID (an omitted collection counts) and is constructed as an isolated clone
 * with `strict: true, dropInvalidEmbedded: false`. A recursive payload that touches an
 * embedded collection is applied with Foundry's updateSource to an isolated copy of the
 * source; the copy must hold every expected ID and no newly invalid embedded document.
 *
 * ActorDelta writes and Scene token delta writes are applied to an isolated ActorDelta
 * (see collectActorDeltaResultViolations).
 *
 * When the result cannot be established (no document class, no isolated copy, no update
 * method), the write is refused. Removals are allowed only when the candidate declares
 * them in `allowedEmbeddedRemovals` (`items:<id>`, `effects:<id>`, `items:<id>.effects:<id>`;
 * Scene token deltas prefix `tokens:<tokenId>.`).
 *
 * Validation errors are returned as violations; nothing is thrown.
 * @param {object} candidate
 * @returns {object[]}
 */
function collectEmbeddedLossViolations(candidate) {
	if ( !candidate ) return [];
	const payload = candidate.writePayload ?? candidate.preparedUpdate;
	if ( !payload || (typeof payload !== "object") ) return [];
	const identity = getEmbeddedGuardIdentity(candidate);

	if ( candidate.documentType === "ActorDelta" ) {
		if ( !payloadTouchesEmbedded(payload) ) return [];
		const doc = candidate.document;
		return verifyActorDeltaChanges({
			candidate,
			token: doc?.parent ?? null,
			deltaBefore: candidate.beforeSource ?? doc?.toObject?.() ?? {},
			changes: payload,
			identity,
			stage: "isolated-delta"
		});
	}

	if ( candidate.documentType === "Scene" ) return collectSceneTokenDeltaViolations(candidate, payload, identity);

	if ( !EMBEDDED_GUARD_DOCUMENT_TYPES.includes(candidate.documentType) ) return [];
	const fullSource = Boolean(candidate.persistSourceMigration) || (candidate.options?.recursive === false);
	if ( !fullSource && !payloadTouchesEmbedded(payload) ) return [];

	const expected = mergeEmbeddedIdSets(getExpectedEmbeddedIds(candidate), getSuppliedEmbeddedIds(payload));
	const violations = [];
	try {
		if ( fullSource ) {
			const result = unwrapForcedReplacementsDeep(payload);
			violations.push(...collectEmbeddedPresenceViolations(candidate, expected, result, identity, "payload", plainEntries));
			if ( violations.length ) return violations;
			const clone = constructValidatedClone(candidate, result);
			violations.push(...collectEmbeddedPresenceViolations(candidate, expected, clone, identity,
				"validated-clone", documentEntries));
			violations.push(...collectInvalidCloneViolations(clone, identity));
		}
		else {
			const { isolated, invalidBefore } = applyToIsolatedCopy(candidate, payload);
			violations.push(...collectEmbeddedPresenceViolations(candidate, expected, isolatedSource(isolated), identity,
				"isolated-update", plainEntries));
			violations.push(...collectNewlyInvalidViolations(invalidBefore, isolated, identity, "isolated-update"));
		}
	} catch(err) {
		violations.push(guardViolation(identity, fullSource ? "source" : "changes", "validation",
			`failed validation: ${err?.message ?? err}`));
	}
	return violations;
}

export function formatCollectionLossDiagnostic(v) {
	const parts = [
		"SW5E migration collection-loss violation",
		`type=${v.documentType}`,
		`id=${v.documentId}`,
		`uuid=${v.documentUuid ?? ""}`,
		`item=${v.itemId ?? ""}`,
		`collection=${v.collection}`,
		`before=${v.before}`,
		`after=${v.after}`,
		`operation=${v.operation ?? v.caller ?? ""}`
	];
	if ( v.stage ) parts.push(`stage=${v.stage}`);
	if ( v.missing?.length ) parts.push(`missing=${v.missing.join(",")}`);
	if ( v.reason ) parts.push(`reason=${String(v.reason).replace(/\s+/g, " ").slice(0, 500)}`);
	return parts.join(" ");
}

/**
 * Refuse to write a candidate whose payload would lose advancements or activities the
 * live document still has, or would lose or invalidate embedded Items or
 * ActiveEffects. Records a document failure so the run cannot stamp clean. A guard
 * error is a refusal too.
 * @param {object} run
 * @param {object} candidate
 * @returns {boolean}
 */
export function isCollectionLossSafeCandidate(run, candidate) {
	let violations;
	try {
		violations = [
			...collectCandidateCollectionLossViolations(candidate),
			...collectEmbeddedLossViolations(candidate)
		];
	} catch(err) {
		violations = [{
			...getEmbeddedGuardIdentity(candidate),
			collection: "guard",
			stage: "guard",
			before: 1,
			after: 0,
			reason: `embedded-loss guard error: ${err?.message ?? err}`
		}];
	}
	if ( !violations.length ) return true;
	if ( run?.summary ) run.summary.collectionLossSkips = Number(run.summary.collectionLossSkips ?? 0) + 1;
	const err = new MigrationCollectionLossError(violations);
	for ( const violation of violations ) console.error(formatCollectionLossDiagnostic(violation));
	recordDocumentFailure(run, err, {
		phase: run?.phase ?? "write",
		sourceContext: candidate.sourceContext ?? run?.identity?.sourceContext ?? null,
		packId: candidate.packCollection ?? null,
		documentType: candidate.documentType,
		documentId: candidate.documentId,
		documentName: candidate.logName,
		sceneId: candidate.sceneId ?? null,
		tokenId: candidate.tokenId ?? null,
		actorId: candidate.actorId ?? null,
		itemId: candidate.itemId ?? violations[0]?.itemId ?? null
	});
	return false;
}

function applyMigrationTestHook(point, run) {
	const hook = globalThis.__SW5E_MIGRATION_TEST_HOOKS__;
	if ( !hook?.forceUnexpectedAt || hook.forceUnexpectedAt !== point ) return;
	const err = hook.error instanceof Error
		? hook.error
		: new Error(String(hook.error ?? `SW5E test-only unexpected migration failure at ${point}`));
	throw err;
}

function applyDocumentMigrationTestHook(identity={}) {
	const hook = globalThis.__SW5E_MIGRATION_TEST_HOOKS__;
	if ( !hook?.failDocumentId || hook.failDocumentId !== identity.documentId ) return;
	const err = hook.error instanceof Error
		? hook.error
		: new Error(String(hook.error ?? `SW5E test-only document migration failure for ${identity.documentId}`));
	throw err;
}

function applyCandidateMutationTestHook(candidate) {
	const hook = globalThis.__SW5E_MIGRATION_TEST_HOOKS__;
	if ( !candidate || !hook ) return;
	if ( hook.forceArtworkClearForId === candidate.documentId ) {
		candidate.preparedUpdate = foundry.utils.deepClone(candidate.preparedUpdate ?? {});
		candidate.preparedUpdate.img = "";
	}
	if ( (hook.forceEmbedDropForId === candidate.documentId) || (hook.forceEmbedCorruptForId === candidate.documentId) ) {
		applyEmbedFaultTestHook(candidate, hook.forceEmbedDropForId === candidate.documentId ? "drop" : "corrupt");
	}
}

/**
 * Test-only negative fixture for the embedded-loss guard: drop the first embedded
 * document from the write payload, or remove a required field from it (the shape of
 * the original partial-effect defect). The guard must refuse the write.
 * @param {object} candidate
 * @param {"drop"|"corrupt"} fault
 */
function applyEmbedFaultTestHook(candidate, fault) {
	const payload = foundry.utils.deepClone(candidate.writePayload ?? candidate.preparedUpdate ?? {});
	if ( (candidate.documentType === "Scene") || (candidate.documentType === "ActorDelta") ) {
		const deltas = (candidate.documentType === "Scene")
			? (Array.isArray(payload.tokens) ? payload.tokens : []).map(token => token?.delta ?? token?.actorData)
			: [payload];
		deltas.some(delta => applyDeltaEmbedFaultTestHook(delta, fault));
		candidate.writePayload = payload;
		return;
	}
	const items = Array.isArray(payload.items) ? payload.items : [];
	const effects = Array.isArray(payload.effects) ? payload.effects : [];
	if ( fault === "drop" ) {
		if ( items.length ) items.shift();
		else if ( effects.length ) effects.shift();
	} else {
		const itemWithEffect = items.find(item => Array.isArray(item?.effects) && item.effects.length);
		if ( itemWithEffect ) delete itemWithEffect.effects[0].name;
		else if ( effects.length ) delete effects[0].name;
		else if ( items.length ) delete items[0].name;
	}
	candidate.writePayload = payload;
	candidate.preparedUpdate = payload;
}

/**
 * Test-only ActorDelta fault for a recursive delta write: "drop" turns the first managed
 * item into a new tombstone (deleting it); "corrupt" adds an item without a name, which
 * Foundry 14.371 drops during the update.
 * @returns {boolean}  Whether a fault was applied.
 */
function applyDeltaEmbedFaultTestHook(delta, fault) {
	if ( !delta || (typeof delta !== "object") ) return false;
	if ( fault === "corrupt" ) {
		delta.items = [...(Array.isArray(delta.items) ? delta.items : []), { _id: "sw5eGuardFault01", type: "loot" }];
		return true;
	}
	const item = (Array.isArray(delta.items) ? delta.items : []).find(entry => entry?._id && !entry._tombstone);
	if ( !item ) return false;
	for ( const key of Object.keys(item) ) if ( key !== "_id" ) delete item[key];
	item._tombstone = true;
	return true;
}

/**
 * Serialize a live Document into a plain source object for migration.
 *
 * Always uses `Document.toObject()` (source=true), which deepClones `_source`.
 *
 * Never use `toObject(false)` here. That serializes *prepared* data through the class
 * schema. In dnd5e 5.3.3 the `system.advancement` and `system.activities` MappingFields
 * initialize to Collection (Map) instances, and Foundry's `TypedObjectField.toObject`
 * iterates them with `for...in`, which yields `{}`. Fed into the full-source write path
 * (`diff: false, recursive: false`) that empties every advancement and activity on the
 * document. See ai/sessions/2026-09-03-migration-advancement-wipe-investigation.md.
 *
 * Defensive embed expansion: if an embedded collection in `_source` is stored as ID
 * strings (LevelDB sidecar refs), each string is replaced with the matching live
 * embedded Document's own source. The 2026-08-26 live probe found `_source` already
 * expanded on Foundry 14.367, so this is a safeguard rather than the expected path.
 * @param {object} document
 * @returns {object|null}
 */
export function getExpandedMigrationSource(document) {
	if ( !document ) return null;
	if ( typeof document.toObject !== "function" ) return foundry.utils.deepClone(document);
	const source = document.toObject();
	if ( !source || (typeof source !== "object") ) return source ?? null;
	expandEmbeddedSourceRefs(source, document, "items");
	expandEmbeddedSourceRefs(source, document, "effects");
	return source;
}

/**
 * Replace ID-string entries in `source[embeddedName]` with the live embedded Document's
 * source. Recurses into item-embedded effects.
 * @param {object} source
 * @param {object} document
 * @param {"items"|"effects"} embeddedName
 */
function expandEmbeddedSourceRefs(source, document, embeddedName) {
	const entries = source?.[embeddedName];
	if ( !Array.isArray(entries) ) return;
	const collection = document?.[embeddedName];
	const parentType = document?.documentName
		?? source?.documentName
		?? (embeddedName === "items" ? "Actor" : "Document");
	const parentId = document?.id ?? document?._id ?? source?._id ?? null;
	for ( let i = 0; i < entries.length; i++ ) {
		const entry = entries[i];
		if ( typeof entry === "string" ) {
			const embedded = collection?.get?.(entry);
			const expanded = embedded ? getExpandedMigrationSource(embedded) : null;
			if ( !expanded || (typeof expanded !== "object") ) {
				throw new MigrationUnexpandedEmbedError({
					parentType,
					parentId,
					embeddedName,
					embedId: entry
				});
			}
			entries[i] = expanded;
		} else if ( entry && (typeof entry === "object") && (embeddedName === "items") ) {
			const embedded = collection?.get?.(entry._id);
			if ( embedded ) {
				expandEmbeddedSourceRefs(entry, embedded, "effects");
				continue;
			}
			const unresolvedEffect = Array.isArray(entry.effects)
				? entry.effects.find(effect => typeof effect === "string")
				: null;
			if ( unresolvedEffect ) {
				throw new MigrationUnexpandedEmbedError({
					parentType: "Item",
					parentId: entry._id ?? parentId,
					embeddedName: "effects",
					embedId: unresolvedEffect
				});
			}
		}
	}
}

function tryBuildCandidate(run, builder) {
	run.summary.documentsAttempted += 1;
	try {
		applyDocumentMigrationTestHook(run.identity);
		const candidate = builder();
		if ( !candidate ) {
			run.summary.documentsUnchanged += 1;
			return null;
		}
		applyCandidateMutationTestHook(candidate);
		return candidate;
	} catch(err) {
		recordDocumentFailure(run, err, run.identity);
		return null;
	}
}

async function writeCandidate(run, candidate) {
	try {
		if ( !isCollectionLossSafeCandidate(run, candidate) ) return;
		const hook = globalThis.__SW5E_MIGRATION_TEST_HOOKS__;
		if ( hook?.failUpdateDocumentId && hook.failUpdateDocumentId === candidate.documentId ) {
			const err = hook.error instanceof Error
				? hook.error
				: new Error(String(hook.error ?? `SW5E test-only document update failure for ${candidate.documentId}`));
			throw err;
		}
		console.log(`Migrating ${candidate.documentType} document ${candidate.logName}`);
		const payload = candidate.writePayload ?? candidate.preparedUpdate;
		await candidate.document.update(payload, candidate.options);
		run.summary.documentsUpdated += 1;
	} catch(err) {
		recordDocumentFailure(run, err, {
			phase: "write",
			sourceContext: candidate.sourceContext ?? run.identity?.sourceContext ?? null,
			packId: candidate.packCollection ?? null,
			documentType: candidate.documentType,
			documentId: candidate.documentId,
			documentName: candidate.logName,
			sceneId: candidate.sceneId ?? null,
			tokenId: candidate.tokenId ?? null,
			actorId: candidate.actorId ?? null,
			itemId: candidate.itemId ?? null
		});
	}
}

/**
 * Run world-Actor Auto-Thrusters and B-Wing resource remediation after ordinary migration.
 * @param {object} run
 */
async function _runWorldRemediationPass(run) {
	run.phase = "remediation";
	run.identity = { phase: "remediation", documentType: "World" };
	for ( const actor of game.actors ) {
		run.identity = {
			phase: "remediation",
			documentType: "Actor",
			documentId: actor.id,
			documentName: actor.name,
			actorId: actor.id
		};
		const liveActor = game.actors.get(actor.id) ?? actor;
		const autoResult = await executeAutoThrustersRemediation(liveActor);
		run.remediationResults.push(autoResult);
		recordAutoThrustersRemediationResult(run, autoResult);

		const bwingResult = await executeBwingResourceRemediation(game.actors.get(actor.id) ?? liveActor);
		run.bwingResults.push(bwingResult);
		recordBwingResourceRemediationResult(run, bwingResult);
	}
}

function wrapUnexpectedMigrationError(err, run) {
	if ( err instanceof MigrationDocumentError || err instanceof ArtworkMigrationInvariantError ) return err;
	const packCompleted = Boolean(run?.foundryPackMigrateCompleted?.length);
	return new MigrationDocumentError(err?.message ?? String(err), {
		cause: err,
		identity: run?.identity ?? null,
		packLedger: run?.packLedger ?? [],
		partialWrites: Boolean(run?.sw5eWritesBegun || packCompleted)
	});
}

function resolveItemContext(flags={}, context={}, itemData={}) {
	return {
		phase: context.phase ?? flags.migrationContext?.phase ?? activeMigrationRun?.phase ?? null,
		sourceContext: context.sourceContext
			?? flags.migrationContext?.sourceContext
			?? SOURCE_CONTEXT.WORLD_ITEM,
		packId: context.packId ?? flags.migrationContext?.packId ?? null,
		documentType: context.documentType ?? "Item",
		documentId: context.documentId ?? itemData?._id ?? itemData?.id ?? null,
		documentName: context.documentName ?? itemData?.name ?? null,
		parentDocumentId: context.parentDocumentId ?? context.actorId ?? context.sceneId ?? null,
		sceneId: context.sceneId ?? null,
		tokenId: context.tokenId ?? null,
		actorLink: context.actorLink ?? null,
		actorId: context.actorId ?? null,
		itemId: context.itemId ?? itemData?._id ?? itemData?.id ?? null
	};
}

function _collectCandidateArtworkViolations(candidate, migrationVersion) {
	const violations = [];
	if ( candidate.sceneTokenArtwork && candidate.sceneUpdate?.tokens ) {
		const beforeTokens = candidate.beforeSource?.tokens ?? [];
		for ( const tokenUpdate of candidate.sceneUpdate.tokens ) {
			const beforeToken = beforeTokens.find(t => t._id === tokenUpdate._id) ?? {};
			const afterToken = foundry.utils.mergeObject(
				foundry.utils.deepClone(beforeToken),
				tokenUpdate,
				{ inplace: false }
			);
			violations.push(...collectArtworkInvariantViolations({
				documentType: "Token",
				documentId: tokenUpdate._id,
				beforeSource: beforeToken,
				preparedSource: afterToken,
				caller: "migrateWorld:Scene.tokens",
				updateMode: candidate.options,
				migrationVersion
			}));
		}
	}

	violations.push(...collectArtworkInvariantViolations({
		documentType: candidate.documentType,
		documentId: candidate.documentId,
		beforeSource: candidate.beforeSource,
		preparedSource: candidate.preparedUpdate,
		caller: candidate.caller,
		updateMode: {
			diff: candidate.options?.diff,
			recursive: candidate.options?.recursive,
			persistSourceMigration: candidate.persistSourceMigration
		},
		migrationVersion
	}));
	return violations;
}

function isArtworkSafeCandidate(run, candidate, migrationVersion) {
	const violations = _collectCandidateArtworkViolations(candidate, migrationVersion);
	if ( !violations.length ) return true;
	run.summary.artworkInvariantSkips += 1;
	const err = new ArtworkMigrationInvariantError(violations);
	for ( const violation of violations ) console.error(formatArtworkInvariantDiagnostic(violation));
	recordDocumentFailure(run, err, {
		phase: run.phase,
		sourceContext: candidate.sourceContext ?? null,
		packId: candidate.packCollection ?? null,
		documentType: candidate.documentType,
		documentId: candidate.documentId,
		documentName: candidate.logName,
		sceneId: candidate.sceneId ?? null,
		tokenId: candidate.tokenId ?? null,
		actorId: candidate.actorId ?? null,
		itemId: candidate.itemId ?? null
	});
	return false;
}

function isSw5eStarshipActorData(actor) {
	return actor?.type === "vehicle" && actor?.flags?.sw5e?.legacyStarshipActor?.type === "starship";
}

function migrateSw5eStarshipPrototypeToken(actorData, updateData = null, { persistToSource = false } = {}) {
	if ( !isSw5eStarshipActorData(actorData) ) return updateData;
	const sizeKey = actorData?.system?.traits?.size
		?? actorData?.flags?.sw5e?.legacyStarshipActor?.system?.traits?.size
		?? "med";
	const { width, height } = getStarshipPrototypeTokenDimensions(sizeKey);
	if ( persistToSource ) {
		actorData.prototypeToken ??= {};
		actorData.prototypeToken.width = width;
		actorData.prototypeToken.height = height;
		return updateData;
	}
	if ( actorData?.prototypeToken?.width !== width ) updateData["prototypeToken.width"] = width;
	if ( actorData?.prototypeToken?.height !== height ) updateData["prototypeToken.height"] = height;
	return updateData;
}

function _isManeuverItem(item) {
	if ( typeof item?.type !== "string" ) return false;
	const normalizedType = item.type.split(".").at(-1) ?? item.type;
	return normalizedType === "maneuver";
}

function _mapLegacySuperiorityProgression(progression) {
	if ( progression === "" || progression === null || progression === undefined ) return null;
	if ( progression === 0 || progression === "0" || progression === "none" ) return "none";
	if ( progression === 0.5 || progression === "0.5" || progression === "half" ) return "half";
	if ( progression === 1 || progression === "1" || progression === "full" ) return "full";
	return null;
}

function _itemHasSuperiorityProgression(item) {
	if ( !["class", "subclass"].includes(item?.type) ) return false;
	const levels = Number(item.system?.levels ?? 0);
	if ( item.type === "class" && !(levels >= 1) ) return false;

	const progression = item.system?.spellcasting?.superiorityProgression;
	if ( progression && progression !== "none" ) return true;

	const mapped = _mapLegacySuperiorityProgression(item.system?.superiority?.progression);
	return mapped != null && mapped !== "none";
}

function _actorHasSuperiorityProgression(actorData) {
	for ( const item of actorData.items ?? [] ) {
		if ( _itemHasSuperiorityProgression(item) ) return true;
	}
	return false;
}

function _actorHasSuperiorityIndicators(actorData) {
	if ( _actorHasSuperiorityProgression(actorData) ) return true;
	if ( actorData.system?.attributes?.super ) return true;
	if ( (actorData.items ?? []).some(item => _isManeuverItem(item)) ) return true;
	if ( Number(actorData.system?.details?.superiorityLevel ?? 0) > 0 ) return true;
	return false;
}

/**
 * Clear stale persisted superiority dice.max overrides written as 0.
 * @param {object} actorData
 * @param {object} updateData
 * @returns {object}
 * @private
 */
function _migrateStaleSuperiorityDiceMax(actorData, updateData) {
	if ( !["character", "npc"].includes(actorData.type) ) return updateData;

	const diceMax = foundry.utils.getProperty(actorData, "system.superiority.dice.max");
	if ( diceMax !== 0 ) return updateData;
	if ( !_actorHasSuperiorityIndicators(actorData) ) return updateData;

	const path = "system.superiority.dice.max";
	foundry.utils.setProperty(updateData, path, null);
	foundry.utils.setProperty(actorData, path, null);
	return updateData;
}

/**
 * Initialize / normalize Starship Food current stock (system + legacy mirror).
 * Idempotent. Skips non-starships and valid integral stock (including explicit 0).
 * @param {object} actorData
 * @param {object} updateData
 * @returns {object}
 * @private
 */
function _migrateStarshipFoodCurrentValue(actorData, updateData) {
	if ( !isSw5eStarshipActorData(actorData) ) return updateData;
	applyStarshipFoodCurrentMigration(actorData, updateData);
	return updateData;
}

/**
 * Fold orphan PHB wallet keys (and credit aliases) into Galactic Credits.
 * @param {object} actorData
 * @param {object} updateData
 * @returns {object}
 * @private
 */
function _migrateOrphanCurrencyWallet(actorData, updateData) {
	const currency = foundry.utils.getProperty(actorData, "system.currency");
	if ( !currency || (typeof currency !== "object") || Array.isArray(currency) ) return updateData;

	const folded = foldOrphanPhbCurrencyWallet(currency);
	if ( JSON.stringify(folded) === JSON.stringify(currency) ) return updateData;

	const path = "system.currency";
	foundry.utils.setProperty(updateData, path, folded);
	foundry.utils.setProperty(actorData, path, folded);
	return updateData;
}

/**
 * Remap stale PHB / alias price denominations to Galactic Credits.
 * @param {object} itemData
 * @param {object} updateData
 * @returns {object}
 * @private
 */
function _migratePriceDenomination(itemData, updateData) {
	const path = "system.price.denomination";
	const denomination = foundry.utils.getProperty(itemData, path);
	if ( denomination == null || denomination === "" ) return updateData;

	const normalized = normalizeSwPriceDenomination(denomination);
	if ( normalized === denomination ) return updateData;

	foundry.utils.setProperty(updateData, path, normalized);
	foundry.utils.setProperty(itemData, path, normalized);
	return updateData;
}

/**
 * Bug 27C: repair known obsolete Maneuver heal/temphp formulas on canonical carriers.
 * @param {object} itemData
 * @param {object} updateData
 * @returns {object}
 * @private
 */
function _migrateManeuverHealFormulas(itemData, updateData) {
	return applyManeuverFormulaMigration(itemData, updateData);
}

/**
 * Read-only form of the {@link needsMigration} decision. Never writes a setting or notifies.
 * @returns {{ required: boolean, reason: string, module: object|null, tooOld: boolean }}
 */
function evaluateMigrationRequirement() {
	if ( !game.user.isGM ) return { required: false, reason: "not-gm", module: null, tooOld: false };
	const cv = getModuleSettingValue("moduleMigrationVersion", "");
	const totalDocuments = game.actors.size + game.scenes.size + game.items.size;
	const sw5eModule = getModule();
	if ( !sw5eModule ) return { required: false, reason: "no-module", module: null, tooOld: false };
	if ( !cv && totalDocuments === 0 ) {
		return { required: false, reason: "empty-world", module: sw5eModule, tooOld: false };
	}
	if ( cv && !foundry.utils.isNewerVersion(sw5eModule.flags.needsMigrationVersion, cv) ) {
		return { required: false, reason: "already-current", module: sw5eModule, tooOld: false };
	}
	return {
		required: true,
		reason: "migration-required",
		module: sw5eModule,
		tooOld: Boolean(cv && foundry.utils.isNewerVersion(sw5eModule.flags.compatibleMigrationVersion, cv))
	};
}

/**
 * Checks if the world needs migrating.
 * @returns {boolean}      Wheter migration is needed or not.
 */
export const needsMigration = function() {
	// Determine whether a system migration is required and feasible
	const requirement = evaluateMigrationRequirement();
	if ( requirement.reason === "empty-world" ) {
		if ( requirement.module.version !== "#{VERSION}#" ) {
			game.settings.set(SETTINGS_NAMESPACE, "moduleMigrationVersion", requirement.module.version);
		}
		return false;
	}
	if ( !requirement.required ) return false;

	if ( requirement.tooOld ) {
		ui.notifications.error("MIGRATION.sw5eVersionTooOldWarning", { localize: true, permanent: true });
	}

	return true;
};

/* -------------------------------------------- */

/**
 * Perform a system migration for the entire World, applying migrations for Actors, Items, and Compendium packs
 * @returns {Promise}      A Promise which resolves once the migration is completed
 */
export const migrateWorld = async function() {
	const version = getModule()?.version ?? game.system.version ?? "";
	ui.notifications.info(game.i18n.format("MIGRATION.sw5eBegin", {version}), {permanent: true});

	const run = createMigrationRunState();
	activeMigrationRun = run;
	lastMigrationRun = run;
	run.identity = {
		phase: "migrate-world-start",
		documentType: "World"
	};
	const migrationData = await getMigrationData();
	beginStarshipFoodCurrentMigrationReport();
	try {
		applyMigrationTestHook("migrate-world-start", run);
		run.identity = { phase: "dnd5e-barrier", documentType: "World" };
		applyMigrationTestHook("dnd5e-barrier", run);
		const barrier = await waitForDnd5eMigrationCompletion();
		run.summary.dnd5eBarrier = barrier;
		if ( barrier.required && !barrier.passed ) {
			run.summary.completionState = "blocked";
			const err = new Error(`DND5e migration barrier failed: timedOut=${barrier.timedOut}`);
			throw wrapUnexpectedMigrationError(err, run);
		}

		run.identity = { phase: "collect-world", documentType: "World" };
		applyMigrationTestHook("collect-world", run);
		await _migrateWorldDocuments(migrationData, run);
		await _runWorldRemediationPass(run);
		run.sw5eWritesCompleted = true;
	} catch(err) {
		run.summary.completionState = "blocked";
		const wrapped = wrapUnexpectedMigrationError(err, run);
		console.error("SW5E MODULE | Migration could not complete", {
			identity: wrapped.identity ?? run.identity,
			originalMessage: wrapped.originalError?.message ?? wrapped.message,
			originalStack: wrapped.originalStack,
			packLedger: wrapped.packLedger,
			partialWrites: wrapped.partialWrites,
			documentFailures: run.documentFailures
		});
		if ( err instanceof ArtworkMigrationInvariantError ) {
			for ( const violation of err.violations ) {
				console.error(formatArtworkInvariantDiagnostic(violation));
			}
		}
		const cause = resolveBlockedCause(run, { thrown: true });
		notifyMigrationBlocked(version, cause);
		emitMigrationSummary(run, { version, cause });
		throw wrapped;
	} finally {
		endStarshipFoodCurrentMigrationReport();
		activeMigrationRun = null;
	}

	const moduleVersion = getModule()?.version ?? version;
	const blocked = hasBlockingMigrationOutcome(run.summary);
	const continuableErrors = hasContinuableActorLevelErrors(run.summary);
	if ( blocked && !continuableErrors ) {
		run.summary.completionState = "blocked";
		const cause = resolveBlockedCause(run);
		notifyMigrationBlocked(version, cause);
		emitMigrationSummary(run, { version, cause });
		return;
	}
	if ( continuableErrors || run.documentFailures.length > 0 ) {
		run.summary.completionState = "completed-with-errors";
		const documents = run.documentFailures.length;
		const starships = countContinuableAutoThrustersResults(run.summary)
			+ countContinuableBwingResourceResults(run.summary);
		let message;
		if ( documents && starships ) {
			message = game.i18n.format("MIGRATION.sw5eCompleteWithMixedErrors", { documents, starships, version });
		} else if ( starships ) {
			message = game.i18n.format("MIGRATION.sw5eCompleteWithStarshipErrors", { count: starships, version });
		} else {
			message = game.i18n.format("MIGRATION.sw5eCompleteWithErrors", { count: documents, version });
		}
		ui.notifications.warn(message, { permanent: true });
		emitMigrationSummary(run, { version });
		return;
	}

	// Needs-review starships were left unchanged and are reported; they don't hold back the stamp.
	const needsReview = countNeedsReviewResults(run.summary);
	run.summary.completionState = "completed";
	if ( moduleVersion === "#{VERSION}#" ) {
		run.summary.stampSkippedReason = "development-placeholder-version";
		if ( needsReview ) {
			ui.notifications.warn(
				game.i18n.format("MIGRATION.sw5eCompleteNeedsReviewDevelopment", { version, count: needsReview }),
				{ permanent: true }
			);
		} else {
			ui.notifications.info(game.i18n.format("MIGRATION.sw5eCompleteSuccessDevelopment", { version }), { permanent: true });
		}
		emitMigrationSummary(run, { version });
		return;
	}

	try {
		await game.settings.set(SETTINGS_NAMESPACE, "moduleMigrationVersion", moduleVersion);
		const persisted = game.settings.get(SETTINGS_NAMESPACE, "moduleMigrationVersion");
		if ( persisted !== moduleVersion ) {
			run.summary.completionState = "blocked";
			throw new Error(`Migration stamp mismatch: expected ${moduleVersion}, got ${persisted}`);
		}
		run.summary.stampPersisted = true;
	} catch(err) {
		run.summary.completionState = "blocked";
		const wrapped = wrapUnexpectedMigrationError(err, run);
		console.error("SW5E MODULE | Migration version could not be persisted", {
			identity: { phase: "persist-version", documentType: "World" },
			originalMessage: wrapped.originalError?.message ?? wrapped.message,
			originalStack: wrapped.originalStack
		});
		const cause = resolveBlockedCause(run, { stampFailed: true });
		notifyMigrationBlocked(version, cause);
		emitMigrationSummary(run, { version, cause });
		throw wrapped;
	}

	// "Stamped" is reported only after the stamp has been read back.
	if ( needsReview ) {
		ui.notifications.warn(
			game.i18n.format("MIGRATION.sw5eCompleteNeedsReview", { version: moduleVersion, count: needsReview }),
			{ permanent: true }
		);
	} else {
		ui.notifications.info(game.i18n.format("MIGRATION.sw5eCompleteSuccess", { version: moduleVersion }), { permanent: true });
	}
	emitMigrationSummary(run, { version: moduleVersion });
};

/**
 * Name the cause class of a blocked migration for the notice and the summary record.
 * @param {object} run
 * @param {{ thrown?: boolean, stampFailed?: boolean }} [options]
 * @returns {{ id: string, key: string, data: object }}
 */
function resolveBlockedCause(run, { thrown=false, stampFailed=false }={}) {
	if ( stampFailed ) return { id: "stamp", key: "MIGRATION.sw5eCauseStamp", data: {} };
	const barrier = run.summary?.dnd5eBarrier;
	if ( (barrier?.required && !barrier.passed) || (thrown && run.identity?.phase === "dnd5e-barrier") ) {
		return { id: "barrier", key: "MIGRATION.sw5eCauseBarrier", data: {} };
	}
	const failedPack = (run.packLedger ?? []).find(row => row.failurePhase)
		?? (thrown && run.identity?.packId ? { packId: run.identity.packId, failurePhase: run.identity.phase } : null);
	if ( failedPack ) {
		return {
			id: "pack",
			key: "MIGRATION.sw5eCausePack",
			data: { pack: failedPack.packId, phase: failedPack.failurePhase ?? "unknown" }
		};
	}
	const at = run.summary?.autoThrusters ?? {};
	const br = run.summary?.bwingResources ?? {};
	if ( at.postconditionFailed || at.laterOverwrite || br.postconditionFailed ) {
		return { id: "remediation-check", key: "MIGRATION.sw5eCauseRemediationCheck", data: {} };
	}
	if ( at.unexpandedInput ) return { id: "unexpanded-input", key: "MIGRATION.sw5eCauseUnexpandedInput", data: {} };
	return { id: "unexpected", key: "MIGRATION.sw5eCauseUnexpected", data: {} };
}

function notifyMigrationBlocked(version, cause) {
	const causeText = game.i18n.format(cause.key, cause.data ?? {});
	ui.notifications.error(game.i18n.format("MIGRATION.sw5eBlockedCause", { version, cause: causeText }), { permanent: true });
}

/**
 * Write the single end-of-run console record. Called on every migrateWorld exit.
 * @param {object} run
 * @param {{ version: string, cause?: object }} options
 * @returns {object}
 */
function emitMigrationSummary(run, { version, cause=null }={}) {
	const summary = run.summary ?? {};
	const rows = collectMigrationCauseRows(run);
	const record = {
		version,
		completionState: summary.completionState,
		stampPersisted: summary.stampPersisted,
		stampSkippedReason: summary.stampSkippedReason,
		cause: cause?.id ?? null,
		causeDetail: cause?.data ?? null,
		counts: {
			documentsAttempted: summary.documentsAttempted,
			documentsUpdated: summary.documentsUpdated,
			documentsUnchanged: summary.documentsUnchanged,
			expectedLegacyNoOps: summary.expectedLegacyNoOps,
			documentFailures: summary.documentFailures,
			packsAttempted: summary.packsAttempted,
			packFailures: summary.packFailures,
			artworkInvariantSkips: summary.artworkInvariantSkips,
			collectionLossSkips: summary.collectionLossSkips,
			failed: rows.failed.length,
			needsReview: rows.needsReview.length
		},
		dnd5eBarrier: summary.dnd5eBarrier ?? null,
		autoThrusters: { ...(summary.autoThrusters ?? {}) },
		bwingResources: { ...(summary.bwingResources ?? {}) },
		failed: rows.failed,
		needsReview: rows.needsReview,
		packLedger: (run.packLedger ?? []).map(row => ({ ...row }))
	};
	run.lastSummaryRecord = record;
	const level = summary.completionState === "blocked"
		? "error"
		: ((summary.completionState === "completed") && !rows.needsReview.length ? "info" : "warn");
	console[level]("SW5E MODULE | Migration summary", record);
	return record;
}

/**
 * Document migration body for migrateWorld (Actors, Items, Scenes, world packs).
 * Each document transform/update is attempted independently. Recoverable document
 * failures are recorded and skipped. Pack.migrate(), lock restore, and enumeration
 * failures remain blocking.
 * @param {object} migrationData
 * @param {object} [run]
 * @private
 */
async function _migrateWorldDocuments(migrationData, run=createMigrationRunState()) {
	const migrationVersion = getModule()?.flags?.needsMigrationVersion
		?? getModule()?.version
		?? "";

	run.phase = "write";
	applyMigrationTestHook("before-sw5e-write", run);
	run.sw5eWritesBegun = true;

	const actors = game.actors.map(a => [a, true])
		.concat(Array.from(game.actors.invalidDocumentIds).map(id => [game.actors.getInvalid(id), false]));
	for ( const [actor, valid] of actors ) {
		const flags = { persistSourceMigration: false };
		const source = valid
			? getExpandedMigrationSource(actor)
			: getInvalidDocumentSource(game.actors, actor.id, "actors");
		if ( !source ) continue;
		run.identity = {
			phase: run.phase,
			sourceContext: SOURCE_CONTEXT.ACTOR_EMBEDDED_ITEM,
			documentType: "Actor",
			documentId: actor.id,
			documentName: actor.name,
			actorId: actor.id
		};
		const candidate = tryBuildCandidate(run, () => {
			const updateData = migrateActorData(source, migrationData, flags, {
				actorUuid: actor.uuid,
				context: run.identity
			});
			if ( foundry.utils.isEmpty(updateData) ) return null;
			const preparedUpdate = prepareMigratedSource(source, updateData, flags);
			return {
				documentType: "Actor",
				documentId: actor.id,
				document: actor,
				beforeSource: source,
				preparedUpdate,
				writePayload: preparedUpdate,
				options: getDocumentUpdateOptions({
					valid,
					persistSourceMigration: flags.persistSourceMigration
				}),
				caller: "migrateWorld:Actor",
				persistSourceMigration: flags.persistSourceMigration,
				logName: actor.name,
				sourceContext: SOURCE_CONTEXT.ACTOR_EMBEDDED_ITEM,
				actorId: actor.id
			};
		});
		if ( candidate && isArtworkSafeCandidate(run, candidate, migrationVersion) ) {
			await writeCandidate(run, candidate);
		} else if ( run.documentFailures.some(row => row.documentId === actor.id) ) {
			const foodReport = getActiveStarshipFoodCurrentMigrationReport();
			if ( foodReport ) foodReport.failures += 1;
		}
	}

	const items = game.items.map(i => [i, true])
		.concat(Array.from(game.items.invalidDocumentIds).map(id => [game.items.getInvalid(id), false]));
	for ( const [item, valid] of items ) {
		const flags = { persistSourceMigration: false };
		const source = valid
			? getExpandedMigrationSource(item)
			: getInvalidDocumentSource(game.items, item.id, "items");
		if ( !source ) continue;
		run.identity = {
			phase: run.phase,
			sourceContext: SOURCE_CONTEXT.WORLD_ITEM,
			documentType: "Item",
			documentId: item.id,
			documentName: item.name,
			itemId: item.id
		};
		const candidate = tryBuildCandidate(run, () => {
			const updateData = migrateItemData(source, migrationData, flags, run.identity);
			if ( foundry.utils.isEmpty(updateData) ) return null;
			const preparedUpdate = prepareMigratedSource(source, updateData, flags);
			return {
				documentType: "Item",
				documentId: item.id,
				document: item,
				beforeSource: source,
				preparedUpdate,
				writePayload: preparedUpdate,
				options: getDocumentUpdateOptions({
					valid,
					persistSourceMigration: flags.persistSourceMigration
				}),
				caller: "migrateWorld:Item",
				persistSourceMigration: flags.persistSourceMigration,
				logName: item.name,
				sourceContext: SOURCE_CONTEXT.WORLD_ITEM,
				itemId: item.id
			};
		});
		if ( candidate && isArtworkSafeCandidate(run, candidate, migrationVersion) ) {
			await writeCandidate(run, candidate);
		}
	}

	for ( const m of game.macros ) {
		const source = m.toObject();
		run.identity = {
			phase: run.phase,
			documentType: "Macro",
			documentId: m.id,
			documentName: m.name
		};
		const candidate = tryBuildCandidate(run, () => {
			const updateData = migrateMacroData(source, migrationData);
			if ( foundry.utils.isEmpty(updateData) ) return null;
			return {
				documentType: "Macro",
				documentId: m.id,
				document: m,
				beforeSource: source,
				preparedUpdate: applyUpdateToClone(source, updateData),
				writePayload: updateData,
				options: { enforceTypes: false, render: false },
				caller: "migrateWorld:Macro",
				persistSourceMigration: false,
				logName: m.name,
				writeMode: "delta"
			};
		});
		if ( candidate && isArtworkSafeCandidate(run, candidate, migrationVersion) ) {
			await writeCandidate(run, candidate);
		}
	}

	for ( const table of game.tables ) {
		const source = table.toObject();
		run.identity = {
			phase: run.phase,
			documentType: "RollTable",
			documentId: table.id,
			documentName: table.name
		};
		const candidate = tryBuildCandidate(run, () => {
			const updateData = migrateRollTableData(source, migrationData);
			if ( foundry.utils.isEmpty(updateData) ) return null;
			return {
				documentType: "RollTable",
				documentId: table.id,
				document: table,
				beforeSource: source,
				preparedUpdate: applyUpdateToClone(source, updateData),
				writePayload: updateData,
				options: { enforceTypes: false, render: false },
				caller: "migrateWorld:RollTable",
				persistSourceMigration: false,
				logName: table.name,
				writeMode: "delta"
			};
		});
		if ( candidate && isArtworkSafeCandidate(run, candidate, migrationVersion) ) {
			await writeCandidate(run, candidate);
		}
	}

	for ( const s of game.scenes ) {
		const sceneSource = s.toObject?.() ?? s;
		run.identity = {
			phase: run.phase,
			sourceContext: SOURCE_CONTEXT.SCENE_ACTOR_DELTA_ITEM,
			documentType: "Scene",
			documentId: s.id,
			documentName: s.name,
			sceneId: s.id
		};
		const sceneCandidate = tryBuildCandidate(run, () => {
			const sceneUpdate = migrateSceneData(s, migrationData, run.identity);
			if ( foundry.utils.isEmpty(sceneUpdate) ) return null;
			return {
				documentType: "Scene",
				documentId: s.id,
				document: s,
				beforeSource: sceneSource,
				preparedUpdate: applyUpdateToClone(sceneSource, sceneUpdate),
				writePayload: sceneUpdate,
				options: { enforceTypes: false, render: false },
				caller: "migrateWorld:Scene",
				persistSourceMigration: false,
				logName: s.name,
				writeMode: "delta",
				sceneTokenArtwork: true,
				sceneUpdate,
				sourceContext: SOURCE_CONTEXT.SCENE_ACTOR_DELTA_ITEM,
				sceneId: s.id
			};
		});
		if ( sceneCandidate && isArtworkSafeCandidate(run, sceneCandidate, migrationVersion) ) {
			await writeCandidate(run, sceneCandidate);
		}

		for ( const token of s.tokens ) {
			if ( token.actorLink || !token.actor || !token.delta ) continue;
			const flags = { persistSourceMigration: false };
			const source = getExpandedMigrationSource(token.actor);
			const baseDocument = token.baseActor ?? game.actors.get(token.actorId ?? token.actor?.id);
			const baseKnown = Boolean(baseDocument);
			const baseSource = baseKnown ? getExpandedMigrationSource(baseDocument) : {};
			const deltaSource = typeof token.delta.toObject === "function"
				? token.delta.toObject()
				: foundry.utils.deepClone(token.delta);
			run.identity = {
				phase: run.phase,
				sourceContext: SOURCE_CONTEXT.SCENE_ACTOR_DELTA_ITEM,
				documentType: "ActorDelta",
				documentId: token.delta.id ?? token.id,
				documentName: token.actor.name,
				sceneId: s.id,
				tokenId: token.id,
				actorLink: token.actorLink,
				actorId: token.actorId ?? token.actor.id,
				actorDeltaPresent: true
			};
			const deltaCandidate = tryBuildCandidate(run, () => {
				const updateData = migrateActorData(source, migrationData, flags, {
					actorUuid: token.actor.uuid,
					context: run.identity
				});
				const migratedSynthetic = foundry.utils.isEmpty(updateData)
					? source
					: prepareMigratedSource(source, updateData, flags);
				// The synthetic result is the intended merged actor. Persist only the
				// delta. A recursive:false replacement of that merged actor becomes a
				// ForcedReplacement proxy and throws while constructing the delta.
				const split = buildUnlinkedTokenDeltaWrite({
					deltaSource,
					syntheticSource: source,
					migratedSynthetic,
					baseSource,
					baseKnown
				});
				if ( !split ) return null;
				return {
					documentType: "ActorDelta",
					documentId: token.delta.id ?? token.id,
					document: token.delta,
					beforeSource: split.beforeSource,
					preparedUpdate: split.preparedUpdate,
					writePayload: split.writePayload,
					options: { enforceTypes: false, diff: true, recursive: true, render: false },
					caller: "migrateWorld:ActorDelta",
					persistSourceMigration: false,
					logName: token.actor.name,
					sourceContext: SOURCE_CONTEXT.SCENE_ACTOR_DELTA_ITEM,
					sceneId: s.id,
					tokenId: token.id,
					actorId: token.actorId ?? token.actor.id
				};
			});
			if ( deltaCandidate && isArtworkSafeCandidate(run, deltaCandidate, migrationVersion) ) {
				await writeCandidate(run, deltaCandidate);
			}
		}
	}

	for ( let p of game.packs ) {
		if ( p.metadata.packageType !== "world" ) continue;
		if ( !MIGRATABLE_COMPENDIUM_DOCUMENTS.includes(p.documentName) ) continue;
		await migrateCompendium(p, run);
	}

	run.summary.expectedLegacyNoOps = [...(run.diagnostics?.values?.() ?? [])]
		.reduce((n, row) => n + (row?.count ?? 0), 0);

	const legacyEmptyFolderNames = new Set([
		"Powers & Maneuvers",
		"Tools",
		"Weapons",
		"Customization Options"
	]);
	const leftover = [];
	for ( const folder of game.folders ) {
		if ( !legacyEmptyFolderNames.has(folder.name) ) continue;
		if ( folder.contents.length === 0 && folder.children.length === 0 ) leftover.push(folder.name);
	}
	if ( leftover.length ) {
		console.info(`SW5E | Migration left empty legacy-named folders for manual cleanup: ${leftover.join(", ")}`);
	}
}

/* -------------------------------------------- */

/**
 * Apply migration rules to all Documents within a single Compendium pack.
 * Document transform failures are recoverable; pack.migrate() and lock restore are blocking.
 * @param {CompendiumCollection} pack  Pack to be migrated.
 * @param {object} [run]
 * @returns {Promise}
 */
export const migrateCompendium = async function(pack, run=null) {
	const documentName = pack.documentName;
	if ( !MIGRATABLE_COMPENDIUM_DOCUMENTS.includes(documentName) ) return;

	const ownsRun = !run;
	run ??= createMigrationRunState();
	const migrationData = await getMigrationData();
	const migrationVersion = getModule()?.flags?.needsMigrationVersion
		?? getModule()?.version
		?? "";

	run.summary.packsAttempted += 1;
	run.phase = "collect-pack";
	run.identity = {
		phase: run.phase,
		packId: pack.collection,
		documentType: documentName
	};
	const wasLocked = pack.locked;
	upsertPackLedger(run, {
		packId: pack.collection,
		documentName,
		initialLocked: wasLocked,
		unlockRequired: Boolean(wasLocked),
		foundryMigrateAttempted: true,
		foundryMigrateCompleted: false,
		sw5eTransformCompleted: false,
		sw5eUpdatesAttempted: false,
		sw5eUpdatesCompleted: false,
		finalLocked: wasLocked,
		failurePhase: "collect-pack"
	});

	await pack.configure({ locked: false });
	try {
		if ( documentName === "Item" ) {
			const { analyzeLegacyItemPack, repairLegacyItemPack } = await import("./legacy-pack-preflight.mjs");
			const report = await analyzeLegacyItemPack(pack);
			run.legacyPackPreflight ??= [];
			run.legacyPackPreflight.push(report);
			if ( report.entries?.length ) await repairLegacyItemPack(pack, report.entries);
		}
		await pack.migrate();
		upsertPackLedger(run, {
			packId: pack.collection,
			foundryMigrateCompleted: true
		});
		run.foundryPackMigrateCompleted.push(pack.collection);
		applyMigrationTestHook("after-foundry-pack-migrate", run);

		const documents = await pack.getDocuments();
		upsertPackLedger(run, {
			packId: pack.collection,
			sw5eUpdatesAttempted: true,
			failurePhase: "write-pack"
		});
		for ( let doc of documents ) {
			const flags = { persistSourceMigration: false };
			const source = getExpandedMigrationSource(doc);
			const packContext = {
				phase: run.phase,
				packId: pack.collection,
				documentType: documentName,
				documentId: doc.id,
				documentName: doc.name
			};
			switch ( documentName ) {
				case "Actor":
					packContext.sourceContext = SOURCE_CONTEXT.COMPENDIUM_ACTOR_ITEM;
					packContext.actorId = doc.id;
					break;
				case "Item":
					packContext.sourceContext = SOURCE_CONTEXT.COMPENDIUM_ITEM;
					packContext.itemId = doc.id;
					break;
				case "Scene":
					packContext.sourceContext = SOURCE_CONTEXT.COMPENDIUM_SCENE_DELTA_ITEM;
					packContext.sceneId = doc.id;
					break;
				default:
					break;
			}
			run.identity = packContext;
			const candidate = tryBuildCandidate(run, () => {
				let updateData = {};
				switch ( documentName ) {
					case "Actor":
						updateData = migrateActorData(source, migrationData, flags, { actorUuid: doc.uuid, context: packContext });
						break;
					case "Item":
						updateData = migrateItemData(source, migrationData, flags, packContext);
						break;
					case "Scene":
						updateData = migrateSceneData(source, migrationData, packContext);
						break;
					case "JournalEntry":
						updateData = migrateJournalEntryData(source, migrationData);
						break;
					case "RollTable":
						updateData = migrateRollTableData(source, migrationData);
						break;
				}
				if ( foundry.utils.isEmpty(updateData) ) return null;
				const preparedUpdate = prepareMigratedSource(source, updateData, flags);
				return {
					documentType: documentName,
					documentId: doc.id,
					document: doc,
					beforeSource: source,
					preparedUpdate,
					writePayload: preparedUpdate,
					options: getDocumentUpdateOptions({
						valid: true,
						persistSourceMigration: flags.persistSourceMigration
					}),
					caller: `migrateCompendium:${pack.collection}`,
					persistSourceMigration: flags.persistSourceMigration,
					logName: doc.name,
					packCollection: pack.collection,
					sourceContext: packContext.sourceContext ?? null,
					actorId: packContext.actorId ?? null,
					itemId: packContext.itemId ?? null,
					sceneId: packContext.sceneId ?? null
				};
			});
			if ( candidate && isArtworkSafeCandidate(run, candidate, migrationVersion) ) {
				await writeCandidate(run, candidate);
				console.log(`Migrated ${documentName} document ${candidate.logName} in Compendium ${pack.collection}`);
			}
		}
		upsertPackLedger(run, {
			packId: pack.collection,
			sw5eTransformCompleted: true,
			sw5eUpdatesCompleted: true,
			failurePhase: null
		});
	} catch(err) {
		run.summary.packFailures += 1;
		upsertPackLedger(run, {
			packId: pack.collection,
			failurePhase: run.phase,
			finalLocked: pack.locked
		});
		throw err;
	} finally {
		await pack.configure({ locked: wasLocked });
		upsertPackLedger(run, { packId: pack.collection, finalLocked: pack.locked });
	}

	if ( ownsRun ) console.log(`Migrated all ${documentName} documents from Compendium ${pack.collection}`);
	else console.log(`Migrated all ${documentName} documents from Compendium ${pack.collection}`);
};

/* -------------------------------------------- */

function toDocumentArray(value) {
	if ( Array.isArray(value) ) return value;
	if ( !value || (typeof value !== "object") ) return [];
	return Array.isArray(value.contents) ? value.contents : [];
}

function getLegacyPayloadArrays(payload={}) {
	return {
		actors: toDocumentArray(payload.actors),
		items: toDocumentArray(payload.items),
		scenes: toDocumentArray(payload.scenes),
		macros: toDocumentArray(payload.macros),
		rollTables: toDocumentArray(payload.rollTables ?? payload.tables),
		journalEntries: toDocumentArray(payload.journalEntries ?? payload.journal ?? payload.journals)
	};
}

async function upsertWorldDocument(DocumentClass, source, { replaceExisting=true, dryRun=false }={}) {
	const sourceId = source?._id ?? null;
	const collection = DocumentClass?.metadata?.collection ? game[DocumentClass.metadata.collection] : null;
	const existing = sourceId && collection?.get?.(sourceId);

	if ( dryRun ) {
		if ( existing && replaceExisting ) return "updated";
		return "created";
	}

	if ( existing && replaceExisting ) {
		await existing.update(source, {
			enforceTypes: false,
			diff: false,
			recursive: false,
			render: false
		});
		return "updated";
	}

	await DocumentClass.create(source, { keepId: true, renderSheet: false });
	return "created";
}

async function upsertCompendiumDocument(pack, source, { replaceExisting=true, dryRun=false }={}) {
	const sourceId = source?._id ?? null;
	const hasExisting = sourceId && pack.index.has(sourceId);

	if ( dryRun ) {
		if ( hasExisting && replaceExisting ) return "updated";
		return "created";
	}

	if ( hasExisting && replaceExisting ) {
		const existing = await pack.getDocument(sourceId);
		await existing.update(source, {
			enforceTypes: false,
			diff: false,
			recursive: false
		});
		return "updated";
	}

	const DocumentClass = getDocumentClass(pack.documentName);
	await DocumentClass.create(source, { pack: pack.collection, keepId: true, renderSheet: false });
	return "created";
}

function prepareMigratedSource(source, updateData, { persistSourceMigration=false }={}) {
	if ( persistSourceMigration ) return foundry.utils.deepClone(updateData);
	return applyUpdateToClone(source, updateData);
}

function getDocumentUpdateOptions({ valid=true, persistSourceMigration=false }={}) {
	if ( persistSourceMigration ) {
		return {
			enforceTypes: false,
			diff: false,
			recursive: false,
			render: false
		};
	}

	return {
		enforceTypes: false,
		diff: valid,
		render: false
	};
}

function convertSourceByType(documentName, source, migrationData, options={}) {
	const flags = { persistSourceMigration: false };
	let updateData = {};
	switch ( documentName ) {
		case "Actor":
			updateData = migrateActorData(source, migrationData, flags, { actorUuid: options.actorUuid });
			break;
		case "Item":
			updateData = migrateItemData(source, migrationData, flags);
			break;
		case "Scene":
			updateData = migrateSceneData(source, migrationData);
			break;
		case "Macro":
			updateData = migrateMacroData(source, migrationData);
			break;
		case "RollTable":
			updateData = migrateRollTableData(source, migrationData);
			break;
		case "JournalEntry":
			updateData = migrateJournalEntryData(source, migrationData);
			break;
		default:
			return { source, changed: false, flags };
	}

	if ( foundry.utils.isEmpty(updateData) ) return { source, changed: false, flags };
	return {
		source: prepareMigratedSource(source, updateData, flags),
		changed: true,
		flags
	};
}

function getTokenActorDeltaSource(tokenData) {
	if ( typeof tokenData?.delta?.toObject === "function" ) return tokenData.delta.toObject();
	if ( tokenData?.delta && (typeof tokenData.delta === "object") ) return foundry.utils.deepClone(tokenData.delta);
	if ( tokenData?.actorData && (typeof tokenData.actorData === "object") ) return foundry.utils.deepClone(tokenData.actorData);
	return null;
}

function setTokenActorDeltaUpdate(tokenData, update, deltaSource, actorFlags) {
	if ( foundry.utils.isEmpty(update) ) return update;
	const prepared = prepareMigratedSource(deltaSource, update, actorFlags);
	if ( tokenData?.delta && (typeof tokenData.delta === "object") ) return { delta: prepared };
	if ( tokenData?.actorData && (typeof tokenData.actorData === "object") ) return { actorData: prepared };
	return {};
}

/**
 * Convert a legacy SW5E world payload and import it into the current world.
 * @param {object} payload                                     Parsed legacy world data payload.
 * @param {object} [options]
 * @param {boolean} [options.replaceExisting=false]            Replace matching _id documents instead of always creating.
 * @param {boolean} [options.includeCompendia=false]           Import world compendia present in payload.compendia.
 * @param {boolean} [options.dryRun=false]                     Run conversion analysis without creating/updating documents.
 * @returns {Promise<object>}                                  Conversion report.
 */
export async function convertLegacyWorldPayload(payload, {
	replaceExisting=false,
	includeCompendia=false,
	dryRun=false
}={}) {
	if ( !game.user?.isGM ) throw new Error("Only a GM can run world conversion.");
	if ( game.system?.id !== "dnd5e" ) throw new Error("Open a dnd5e world before running SW5E world conversion.");
	if ( !payload || (typeof payload !== "object") ) throw new Error("Conversion payload must be a JSON object.");

	const migrationData = await getMigrationData();
	const report = {
		created: 0,
		updated: 0,
		skipped: 0,
		errors: [],
		warnings: [],
		processed: {
			Actor: 0,
			Item: 0,
			Scene: 0,
			Macro: 0,
			RollTable: 0,
			JournalEntry: 0,
			Compendium: 0
		}
	};

	const payloadArrays = getLegacyPayloadArrays(payload);
	const worldCollections = [
		{ name: "Actor", docs: payloadArrays.actors, cls: CONFIG.Actor.documentClass },
		{ name: "Item", docs: payloadArrays.items, cls: CONFIG.Item.documentClass },
		{ name: "Scene", docs: payloadArrays.scenes, cls: CONFIG.Scene.documentClass },
		{ name: "Macro", docs: payloadArrays.macros, cls: CONFIG.Macro.documentClass },
		{ name: "RollTable", docs: payloadArrays.rollTables, cls: CONFIG.RollTable.documentClass },
		{ name: "JournalEntry", docs: payloadArrays.journalEntries, cls: CONFIG.JournalEntry.documentClass }
	];

	for ( const { name, docs, cls } of worldCollections ) {
		for ( const document of docs ) {
			try {
				const source = foundry.utils.deepClone(document);
				const converted = convertSourceByType(name, source, migrationData);
				report.processed[name] += 1;
				if ( !converted.changed && !replaceExisting ) {
					report.skipped += 1;
					continue;
				}
				const result = await upsertWorldDocument(cls, converted.source, { replaceExisting, dryRun });
				if ( result === "created" ) report.created += 1;
				else if ( result === "updated" ) report.updated += 1;
			} catch ( err ) {
				report.errors.push(`[${name}] ${document?.name ?? document?._id ?? "unknown"}: ${err.message}`);
			}
		}
	}

	if ( includeCompendia ) {
		const compendia = Array.isArray(payload.compendia) ? payload.compendia : [];
		for ( const entry of compendia ) {
			const collectionId = entry?.collection ?? null;
			if ( !collectionId ) {
				report.warnings.push("Skipped a compendium entry without collection id.");
				continue;
			}
			const pack = game.packs.get(collectionId);
			if ( !pack ) {
				report.warnings.push(`Compendium ${collectionId} is not present in this world; skipped.`);
				continue;
			}
			if ( !MIGRATABLE_COMPENDIUM_DOCUMENTS.includes(pack.documentName) ) {
				report.warnings.push(`Compendium ${collectionId} (${pack.documentName}) is not supported for import; skipped.`);
				continue;
			}

			const docs = toDocumentArray(entry.documents ?? entry.contents);
			if ( !docs.length ) continue;

			const wasLocked = pack.locked;
			if ( !dryRun ) await pack.configure({ locked: false });
			try {
				for ( const doc of docs ) {
					try {
						const source = foundry.utils.deepClone(doc);
						const converted = convertSourceByType(pack.documentName, source, migrationData);
						report.processed.Compendium += 1;
						const result = await upsertCompendiumDocument(pack, converted.source, { replaceExisting, dryRun });
						if ( result === "created" ) report.created += 1;
						else if ( result === "updated" ) report.updated += 1;
					} catch ( err ) {
						report.errors.push(`[Compendium:${collectionId}] ${doc?.name ?? doc?._id ?? "unknown"}: ${err.message}`);
					}
				}
			} finally {
				if ( !dryRun ) await pack.configure({ locked: wasLocked });
			}
		}
	}

	return report;
}

/* -------------------------------------------- */

function _remapSuperiorityEffectKeys(effect, updateData) {
	return remapSuperiorityEffectKeys(effect, updateData);
}

/**
 * Migrate any active effects attached to the provided parent.
 * @param {object} parent           Data of the parent being migrated.
 * @param {object} [migrationData]  Additional data to perform the migration.
 * @returns {object[]}              Updates to apply on the embedded effects.
 */
export const migrateEffects = function(parent, migrationData) {
	if (!parent.effects) return {};
	return parent.effects.reduce((arr, e) => {
		const effectData = e instanceof CONFIG.ActiveEffect.documentClass
			? getExpandedMigrationSource(e)
			: e;
		let effectUpdate = migrateEffectData(effectData, migrationData, { parent });
		if (!foundry.utils.isEmpty(effectUpdate)) {
			effectUpdate._id = effectData._id;
			arr.push(foundry.utils.expandObject(effectUpdate));
		}
		return arr;
	}, []);
};

/* -------------------------------------------- */
/*  Document Type Migration Helpers             */
/* -------------------------------------------- */

/**
 * Whether an actor has at least one class item with non-none powercasting progression.
 * @param {object} actorData
 * @param {"force"|"tech"} castType
 * @returns {boolean}
 * @private
 */
function _actorHasPowercastingProgression(actorData, castType) {
	const progressionKey = castType === "force" ? "forceProgression" : "techProgression";
	for ( const item of actorData.items ?? [] ) {
		if ( item.type !== "class" ) continue;
		const levels = Number(item.system?.levels ?? 0);
		if ( !(levels >= 1) ) continue;
		const progression = item.system?.spellcasting?.[progressionKey];
		if ( progression && progression !== "none" ) return true;
	}
	return false;
}

/**
 * Clear stale persisted powercasting known.max overrides written as 0.
 * @param {object} actorData
 * @param {object} updateData
 * @returns {object}
 * @private
 */
function _migrateStalePowercastingKnownMax(actorData, updateData) {
	if ( actorData.type !== "character" ) return updateData;

	for ( const castType of ["force", "tech"] ) {
		const knownMax = foundry.utils.getProperty(actorData, `system.powercasting.${castType}.known.max`);
		if ( knownMax !== 0 ) continue;
		if ( !_actorHasPowercastingProgression(actorData, castType) ) continue;

		const path = `system.powercasting.${castType}.known.max`;
		foundry.utils.setProperty(updateData, path, null);
		foundry.utils.setProperty(actorData, path, null);
	}

	return updateData;
}

/**
 * Migrate a single Actor document to incorporate latest data model changes
 * Return an Object of updateData to be applied
 * @param {object} actor                The actor data object to update
 * @param {object} [migrationData]      Additional data to perform the migration
 * @param {object} [flags={}]           Track the needs migration flag.
 * @param {object} [options]
 * @param {string} [options.actorUuid]  The UUID of the actor.
 * @returns {object}                    The updateData to apply
 */
export const migrateActorData = function(actor, migrationData, flags={}, { actorUuid, context }={}) {
	const updateData = {};
	const actorContext = {
		...context,
		sourceContext: context?.sourceContext
			?? (context?.packId ? SOURCE_CONTEXT.COMPENDIUM_ACTOR_ITEM : SOURCE_CONTEXT.ACTOR_EMBEDDED_ITEM),
		actorId: context?.actorId ?? actor?._id ?? actor?.id ?? null,
		documentName: context?.documentName ?? actor?.name ?? null,
		phase: context?.phase ?? activeMigrationRun?.phase ?? null,
		packId: context?.packId ?? null
	};
	const normalizedActor = foundry.utils.deepClone(actor);
	const normalizedLegacyMasterActor = normalizeLegacyMasterActorSource(normalizedActor);
	const normalizedLegacyStarshipActor = normalizeLegacyStarshipActorSource(normalizedActor);
	const migratedActor = applyDocumentMigration(CONFIG.Actor.documentClass, normalizedActor);
	const workingActor = migratedActor.source;
	let requiresFullSourceMigration = normalizedLegacyMasterActor
		|| normalizedLegacyStarshipActor
		|| migratedActor.changed
		|| normalizeLegacyMasterActorSource(workingActor)
		|| normalizeLegacyStarshipActorSource(workingActor);

	applyImagePathMigration(workingActor, updateData);
	_migrateObjectFlags(workingActor, updateData);
	_migrateStalePowercastingKnownMax(workingActor, updateData);
	_migrateStaleSuperiorityDiceMax(workingActor, updateData);
	_migrateOrphanCurrencyWallet(workingActor, updateData);
	_migrateStarshipFoodCurrentValue(workingActor, updateData);

	const embedsAreIdRefs = (
		(Array.isArray(workingActor.items) && workingActor.items.length > 0 && typeof workingActor.items[0] === "string")
		|| (Array.isArray(workingActor.effects) && workingActor.effects.length > 0 && typeof workingActor.effects[0] === "string")
	);
	if ( embedsAreIdRefs ) {
		migrateSw5eStarshipPrototypeToken(workingActor, updateData);
		return updateData;
	}

	// Migrate embedded effects
	if ( workingActor.effects ) {
		const effects = migrateEffects(workingActor, migrationData);
		if ( effects.length > 0 ) updateData.effects = effects;
	}
	applyUpdateData(workingActor, updateData);

	// Migrate Owned Items
	if ( !workingActor.items ) {
		if ( requiresFullSourceMigration ) {
			migrateSw5eStarshipPrototypeToken(workingActor, null, { persistToSource: true });
			flags.persistSourceMigration = true;
			return workingActor;
		}
		migrateSw5eStarshipPrototypeToken(workingActor, updateData);
		return updateData;
	}

	const items = workingActor.items.reduce((arr, i) => {
		// Migrate the Owned Item
		let itemData = i instanceof CONFIG.Item.documentClass ? getExpandedMigrationSource(i) : i;
		const itemFlags = { persistSourceMigration: false };
		let itemUpdate = migrateItemData(itemData, migrationData, itemFlags, {
			...actorContext,
			itemId: itemData?._id ?? itemData?.id ?? null,
			itemType: itemData?.type ?? null,
			documentType: "Item",
			documentId: itemData?._id ?? itemData?.id ?? null,
			documentName: itemData?.name ?? null,
			parentDocumentId: actorContext.actorId
		});
		// A full-source result is the complete migrated item: it replaces the old
		// source, so fields the migration removed stay removed. A partial result is
		// merged, embedded effects by _id.
		if ( itemFlags.persistSourceMigration ) itemData = foundry.utils.deepClone(itemUpdate);
		else applyUpdateData(itemData, itemUpdate);

		// Update the Owned Item
		if ( itemFlags.persistSourceMigration ) requiresFullSourceMigration = true;
		if ( !foundry.utils.isEmpty(itemUpdate) && !requiresFullSourceMigration ) {
			arr.push({ ...itemUpdate, _id: itemData._id });
		}

		// Keep workingActor.items aligned when itemData is a clone or a replacement.
		if ( itemData !== i && Array.isArray(workingActor.items) ) {
			const idx = workingActor.items.findIndex(entry => (entry?._id ?? entry) === itemData._id);
			if ( idx >= 0 ) workingActor.items[idx] = itemData;
		}

		return arr;
	}, []);

	if ( requiresFullSourceMigration ) {
		migrateSw5eStarshipPrototypeToken(workingActor, null, { persistToSource: true });
		flags.persistSourceMigration = true;
		return workingActor;
	}

	migrateSw5eStarshipPrototypeToken(workingActor, updateData);
	if ( items.length > 0 ) updateData.items = items;

	return updateData;
};

/* -------------------------------------------- */

/**
 * Migrate a single Item document to incorporate latest data model changes
 *
 * @param {object} item             Item data to migrate
 * @param {object} [migrationData]  Additional data to perform the migration
 * @param {object} [flags={}]       Track the needs migration flag.
 * @returns {object}                The updateData to apply
 */
export function migrateItemData(item, migrationData, flags={}, context={}) {
	const itemContext = resolveItemContext(flags, context, item);
	const normalizedItem = foundry.utils.deepClone(item);
	const normalizedLegacyMasterItem = normalizeLegacyMasterItemSource(normalizedItem);
	// World migration writes stored fields only; the tool index mirrors are pack-only.
	const normalizedDnd5eItem = normalizeDnd5eItemSource(normalizedItem, { toolIndexMirrors: false });
	const normalizedLegacyStarshipItem = normalizeLegacyStarshipItemSource(normalizedItem);
	const migratedItem = applyDocumentMigration(CONFIG.Item.documentClass, normalizedItem);
	const workingItem = migratedItem.source;
	const updateData = {};
	const requiresFullSourceMigration = normalizedLegacyMasterItem
		|| normalizedDnd5eItem
		|| normalizedLegacyStarshipItem
		|| migratedItem.changed
		|| normalizeLegacyMasterItemSource(workingItem)
		|| normalizeLegacyStarshipItemSource(workingItem);
	if ( requiresFullSourceMigration ) flags.persistSourceMigration = true;

	applyImagePathMigration(workingItem, updateData);
	_migrateDescriptionLinks(workingItem, updateData);
	_migrateObjectFlags(workingItem, updateData);
	_migrateItemProperties(workingItem, updateData);
	_migrateSpellScaling(workingItem, updateData);
	_migrateAdvancements(workingItem, updateData, itemContext);
	_migrateWeaponData(workingItem, updateData);
	_migrateBlasterAmmoData(workingItem, updateData);
	_migratePriceDenomination(workingItem, updateData);
	_migrateManeuverHealFormulas(workingItem, updateData);

	// Migrate embedded effects
	if ( workingItem.effects ) {
		const effects = migrateEffects(workingItem, migrationData);
		if ( effects.length > 0 ) updateData.effects = effects;
	}

	if ( requiresFullSourceMigration ) {
		applyUpdateData(workingItem, updateData);
		return workingItem;
	}

	return updateData;
}

/* -------------------------------------------- */

/**
 * Migrate the provided active effect data.
 * @param {object} effect            Effect data to migrate.
 * @param {object} [migrationData]   Additional data to perform the migration.
 * @param {object} [options]         Additional options.
 * @param {object} [options.parent]  Parent of this effect.
 * @returns {object}                 The updateData to apply.
 */
export const migrateEffectData = function(effect, migrationData, { parent }={}) {
	const updateData = {};
	applyImagePathMigration(effect, updateData);
	_remapSuperiorityEffectKeys(effect, updateData);
	_cleanEffect(effect, updateData, parent);
	return updateData;
};

/* -------------------------------------------- */

/**
 * Migrate a single Macro document to incorporate latest data model changes.
 * @param {object} macro            Macro data to migrate
 * @param {object} [migrationData]  Additional data to perform the migration
 * @returns {object}                The updateData to apply
 */
export const migrateMacroData = function(macro, migrationData) {
	const updateData = {};
	applyImagePathMigration(macro, updateData);
	_migrateObjectFlags(macro, updateData);
	if ( typeof macro.command === "string" ) {
		const normalized = normalizeLegacyContentString(macro.command);
		if ( normalized !== macro.command ) updateData.command = normalized;
	}
	if ( macro.flags ) {
		const normalizedFlags = normalizeCompendiumReferences(foundry.utils.deepClone(macro.flags), { moduleId: getModuleId() });
		if ( !valuesEqual(normalizedFlags, macro.flags) ) updateData.flags = normalizedFlags;
	}
	return updateData;
};

/* -------------------------------------------- */

/**
 * Migrate a single RollTable document to incorporate the latest data model changes.
 * @param {object} table            Roll table data to migrate.
 * @param {object} [migrationData]  Additional data to perform the migration.
 * @returns {object}                The update delta to apply.
 */
export function migrateRollTableData(table, migrationData) {
	const updateData = {};
	applyImagePathMigration(table, updateData);
	_migrateObjectFlags(table, updateData);

	if ( Array.isArray(table.results) ) {
		const results = table.results.reduce((arr, result) => {
			const resultData = result instanceof foundry.abstract.DataModel ? result.toObject() : foundry.utils.deepClone(result);
			const resultUpdate = {};
			applyImagePathMigration(resultData, resultUpdate);
			_migrateObjectFlags(resultData, resultUpdate);

			if ( typeof resultData.text === "string" ) {
				const normalizedText = normalizeLegacyContentString(resultData.text);
				if ( normalizedText !== resultData.text ) resultUpdate.text = normalizedText;
			}

			const normalizedCollection = normalizeLegacyDocumentCollection(resultData.documentCollection);
			if ( normalizedCollection !== resultData.documentCollection ) {
				resultUpdate.documentCollection = normalizedCollection;
			}

			if ( typeof resultData.collection === "string" ) {
				const normalizedCompendium = normalizeCompendiumUuid(resultData.collection, { moduleId: getModuleId() });
				if ( normalizedCompendium !== resultData.collection ) resultUpdate.collection = normalizedCompendium;
			}

			if ( !foundry.utils.isEmpty(resultUpdate) ) {
				resultUpdate._id = resultData._id;
				arr.push(resultUpdate);
			}
			return arr;
		}, []);
		if ( results.length ) updateData.results = results;
	}
	return updateData;
}

/* -------------------------------------------- */

/**
 * Migrate a single JournalEntry document to incorporate latest data model changes.
 * @param {object} journal          JournalEntry data to migrate.
 * @param {object} [migrationData]  Additional data to perform the migration.
 * @returns {object}                The updateData to apply.
 */
export function migrateJournalEntryData(journal, migrationData) {
	const updateData = {};
	applyImagePathMigration(journal, updateData);
	_migrateObjectFlags(journal, updateData);

	if ( Array.isArray(journal.pages) ) {
		const pages = journal.pages.reduce((arr, page) => {
			const pageData = page instanceof foundry.abstract.DataModel ? page.toObject() : foundry.utils.deepClone(page);
			const pageUpdate = {};
			applyImagePathMigration(pageData, pageUpdate);
			_migrateObjectFlags(pageData, pageUpdate);

			if ( typeof pageData.text?.content === "string" ) {
				const normalizedContent = normalizeLegacyContentString(pageData.text.content);
				if ( normalizedContent !== pageData.text.content ) pageUpdate["text.content"] = normalizedContent;
			}

			if ( !foundry.utils.isEmpty(pageUpdate) ) {
				pageUpdate._id = pageData._id;
				arr.push(pageUpdate);
			}
			return arr;
		}, []);
		if ( pages.length ) updateData.pages = pages;
	}

	return updateData;
}

/* -------------------------------------------- */

/**
 * Migrate a single Scene document to incorporate changes to the data model of its actor data overrides
 * Return an Object of updateData to be applied
 * @param {object} scene            The Scene data to Update
 * @param {object} [migrationData]  Additional data to perform the migration
 * @returns {object}                The updateData to apply
 */
export const migrateSceneData = function(scene, migrationData, context={}) {
	const sceneContext = {
		...context,
		sourceContext: context.sourceContext
			?? (context.packId ? SOURCE_CONTEXT.COMPENDIUM_SCENE_DELTA_ITEM : SOURCE_CONTEXT.SCENE_ACTOR_DELTA_ITEM),
		sceneId: context.sceneId ?? scene?._id ?? scene?.id ?? null,
		documentName: context.documentName ?? scene?.name ?? null,
		documentType: "Scene",
		packId: context.packId ?? null,
		phase: context.phase ?? activeMigrationRun?.phase ?? null
	};
	const tokens = scene.tokens.reduce((arr, token) => {
		const t = token instanceof foundry.abstract.DataModel ? token.toObject() : token;
		const update = {};
		applyImagePathMigration(t, update);
		_migrateObjectFlags(t, update);
		// Clear only a reference to a missing actor; a token without an actor needs no write.
		if ( t.actorId && !game.actors.has(t.actorId) ) update.actorId = null;
		const deltaSource = (!t.actorLink && t.actorId) ? getTokenActorDeltaSource(t) : null;
		if ( deltaSource ) {
			const actorFlags = { persistSourceMigration: false };
			const actorUpdate = migrateActorData(deltaSource, migrationData, actorFlags, {
				context: {
					...sceneContext,
					tokenId: t._id ?? t.id ?? null,
					actorLink: t.actorLink ?? false,
					actorId: t.actorId ?? null,
					actorDeltaPresent: true,
					parentDocumentId: sceneContext.sceneId
				}
			});
			Object.assign(update, setTokenActorDeltaUpdate(t, actorUpdate, deltaSource, actorFlags));
		}
		if ( !foundry.utils.isEmpty(update) ) arr.push({ ...update, _id: t._id });
		return arr;
	}, []);
	if ( tokens.length ) return { tokens };
	return {};
};

/* -------------------------------------------- */

/**
 * Fetch bundled data for large-scale migrations.
 * @returns {Promise<object>}  Object mapping original system icons to their core replacements.
 */
export const getMigrationData = async function() {
	const data = {};
	try {
	} catch(err) {
		console.warn(`Failed to retrieve migration data: ${err.message}`);
	}
	return data;
};

function normalizeLegacyContentString(content) {
	if ( typeof content !== "string" ) return content;
	const moduleId = getModuleId();
	let normalized = normalizeCompendiumReferences(content, { moduleId });
	normalized = normalized.replace(/systems\/sw5e\/packs\/Icons/g, getModulePath("icons/packs"));
	normalized = normalized.replace(/modules\/sw5e\/icons\/packs/g, getModulePath("icons/packs"));
	normalized = normalized.replace(/modules\/sw5e-module-test\/icons\/packs/g, getModulePath("icons/packs"));
	return normalized;
}

function normalizeLegacyDocumentCollection(collection) {
	if ( typeof collection !== "string" ) return collection;
	if ( collection.startsWith("Compendium.") ) return normalizeCompendiumUuid(collection, { moduleId: getModuleId() });
	if ( /^(sw5e|sw5e-module-test)\./.test(collection) ) {
		return collection.replace(/^(sw5e|sw5e-module-test)\./, `${getModuleId()}.`);
	}
	return collection;
}

function getInvalidDocumentSource(collection, id, legacyKey) {
	const invalid = collection.getInvalid?.(id);
	const source = invalid?._source ? foundry.utils.deepClone(invalid._source) : invalid?.toObject?.();
	if ( source ) return source;
	const legacy = game.data?.[legacyKey]?.find?.(doc => doc._id === id);
	return legacy ? foundry.utils.deepClone(legacy) : null;
}

/**
 * Embedded collection keys merged by `_id` when an update is applied to a working
 * source. Item sources nest their own `effects`; ActiveEffect sources nest none.
 */
const EMBEDDED_UPDATE_KEYS = {
	root: ["items", "effects"],
	items: ["effects"],
	effects: []
};

/**
 * Apply migration update data to an in-memory working source.
 *
 * `mergeObject` replaces arrays wholesale. A migration update for an embedded
 * collection is a list of partial entries (`[{ _id, img }]`), so a plain merge
 * would replace complete embedded documents with those partials. Embedded keys
 * are merged by `_id` instead: matched entries receive their partial update,
 * unmatched entries are appended, and entries without an update are kept as
 * they are. A ForcedReplacement for an embedded key still replaces the whole
 * collection. Every other array, such as `system.advancement`, keeps its
 * replace semantics. Deletion keys (`-=key`) are handled as before.
 * @param {object} target                 The working source, mutated in place.
 * @param {object} updateData             Migration update data.
 * @param {string[]} [embeddedKeys]       Embedded keys merged by `_id` at this level.
 */
export function applyUpdateData(target, updateData, embeddedKeys=EMBEDDED_UPDATE_KEYS.root) {
	if ( foundry.utils.isEmpty(updateData) ) return;
	const rest = {};
	const embedded = [];
	for ( const [key, value] of Object.entries(updateData) ) {
		// A ForcedReplacement (Foundry's Proxy forwards array methods) replaces the collection.
		if ( embeddedKeys.includes(key) && !isForcedReplacement(value) && Array.isArray(value) && Array.isArray(target?.[key])
			&& target[key].every(entry => entry && (typeof entry === "object")) ) {
			embedded.push([key, value]);
		}
		else rest[key] = value;
	}
	if ( !foundry.utils.isEmpty(rest) ) {
		const plainUpdate = unwrapForcedReplacementsDeep(rest);
		foundry.utils.mergeObject(target, foundry.utils.expandObject(plainUpdate), { inplace: true });
	}
	for ( const [key, entries] of embedded ) mergeEmbeddedEntries(target[key], entries, EMBEDDED_UPDATE_KEYS[key] ?? []);
}

/**
 * Merge partial embedded entries into a working embedded array by `_id`.
 * An existing ActorDelta tombstone stays a tombstone.
 * @param {object[]} collection
 * @param {object[]} entries
 * @param {string[]} nestedKeys
 */
function mergeEmbeddedEntries(collection, entries, nestedKeys) {
	for ( const entry of entries ) {
		if ( !entry || (typeof entry !== "object") ) continue;
		const existing = entry._id ? collection.find(candidate => candidate._id === entry._id) : null;
		if ( !existing ) {
			collection.push(unwrapForcedReplacementsDeep(entry));
			continue;
		}
		if ( existing._tombstone ) continue;
		applyUpdateData(existing, entry, nestedKeys);
	}
}

function applyUpdateToClone(source, updateData) {
	const clone = foundry.utils.deepClone(source);
	applyUpdateData(clone, updateData);
	return clone;
}

function canonicalJson(value) {
	return JSON.stringify(value, (_key, entry) => {
		if ( !entry || (typeof entry !== "object") || Array.isArray(entry) ) return entry;
		return Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]));
	});
}

/** Key-order-insensitive comparison: a document class that only reorders keys is no change. */
function sourcesDiffer(left, right) {
	return canonicalJson(left) !== canonicalJson(right);
}

function applyDocumentMigration(DocumentClass, source) {
	const workingSource = foundry.utils.deepClone(source);
	if ( typeof DocumentClass?.migrateData !== "function" ) return { source: workingSource, changed: false };

	const migrated = DocumentClass.migrateData(workingSource);
	const migratedSource = (migrated && (typeof migrated === "object")) ? migrated : workingSource;
	return {
		source: migratedSource,
		changed: sourcesDiffer(source, migratedSource)
	};
}

function mergePersistedMigrationSource(source, updateData) {
	return foundry.utils.mergeObject(source, updateData, { inplace: false });
}

/* -------------------------------------------- */
/*  Low level migration utilities
/* -------------------------------------------- */

/**
 * Migrate flags from the sw5e test module.
 * @param {object} objectData      Object data to migrate.
 * @param {object} updateData      Existing update to expand upon.
 * @returns {object}               The updateData to apply
 * @private
 */
function _migrateObjectFlags(objectData, updateData) {
	if (objectData.flags?.["sw5e-module-test"]) {
		updateData["flags.sw5e"] = objectData.flags["sw5e-module-test"];
		updateData["flags.-=sw5e-module-test"] = null;
	}

	return updateData;
}

/**
 * Remove any old effects that have been suplanted by advancements.
 * @param {object} effectData      Effect data to migrate.
 * @param {object} updateData      Existing update to expand upon.
 * @returns {object}               The updateData to apply
 * @private
 */
function _cleanEffect(effect, updateData, parent) {
	return cleanEffectAdvancementSupplantedChanges(effect, updateData, parent);
}

function _migrateDescriptionLinks(itemData, updateData) {
	const moduleId = getModuleId();
	for ( const prop of ["system.description.value", "system.description.chat"] ) {
		const text = foundry.utils.getProperty(itemData, prop);
		if ( typeof text !== "string" ) continue;
		let normalized = normalizeCompendiumReferences(text, { moduleId });
		normalized = normalized.replace(/systems\/sw5e\/packs\/Icons/g, getModulePath("icons/packs"));
		normalized = normalized.replace(/modules\/sw5e\/icons\/packs/g, getModulePath("icons/packs"));
		normalized = normalized.replace(/modules\/sw5e-module-test\/icons\/packs/g, getModulePath("icons/packs"));
		if ( normalized !== text ) updateData[prop] = normalized;
	}

	return updateData;
}

function _normalizeAdvancementLink(item, field, moduleId) {
	if ( typeof item === "string" ) {
		if ( field === "grants" ) {
			const normalizedGrant = normalizeAdvancementGrants([item]);
			return normalizedGrant.changed
				? { item: normalizedGrant.grants[0], changed: true }
				: { item, changed: false };
		}
		if ( item === "languages:standard:basic" ) return { item: "languages:standard:common", changed: true };
		const normalizedUuid = normalizeCompendiumUuid(item, { moduleId });
		if ( field === "pool" && normalizedUuid.startsWith("Compendium.") ) {
			return { item: { uuid: normalizedUuid }, changed: true };
		}
		if ( field === "items" && normalizedUuid.startsWith("Compendium.") ) {
			return { item: { uuid: normalizedUuid, optional: false }, changed: true };
		}
		return { item: normalizedUuid, changed: normalizedUuid !== item };
	}

	if ( !item || (typeof item !== "object") ) return { item, changed: false };

	let changed = false;
	if ( item.uuid ) {
		const normalizedUuid = normalizeCompendiumUuid(item.uuid, { moduleId });
		if ( normalizedUuid !== item.uuid ) {
			item.uuid = normalizedUuid;
			changed = true;
		}
	}
	if ( (field === "items") && (item.uuid?.startsWith("Compendium.")) && (item.optional === undefined) ) {
		item.optional = false;
		changed = true;
	}
	return { item, changed };
}

function _normalizeItemChoiceValue(value, moduleId) {
	if ( !value || (typeof value !== "object") ) return { value, changed: false };
	let changed = false;

	if ( value.added && (typeof value.added === "object") ) {
		for ( const added of Object.values(value.added) ) {
			if ( !added || (typeof added !== "object") ) continue;
			for ( const [key, uuid] of Object.entries(added) ) {
				if ( typeof uuid !== "string" ) continue;
				const normalizedUuid = normalizeCompendiumUuid(uuid, { moduleId });
				if ( normalizedUuid !== uuid ) {
					added[key] = normalizedUuid;
					changed = true;
				}
			}
		}
	}

	if ( value.replaced && (typeof value.replaced === "object") ) {
		for ( const replaced of Object.values(value.replaced) ) {
			if ( !replaced || (typeof replaced !== "object") ) continue;
			if ( typeof replaced.replacement === "string" ) {
				const normalizedUuid = normalizeCompendiumUuid(replaced.replacement, { moduleId });
				if ( normalizedUuid !== replaced.replacement ) {
					replaced.replacement = normalizedUuid;
					changed = true;
				}
			}
		}
	}

	return { value, changed };
}

/** The fields of dnd5e's SubclassValueData. */
const SUBCLASS_VALUE_FIELDS = ["document", "uuid"];

function _normalizeSubclassValue(value, moduleId) {
	if ( !value || (typeof value !== "object") ) return { value: {}, changed: true };

	if ( value.document || value.uuid ) {
		const normalizedValue = { ...value };
		let changed = false;
		if ( typeof normalizedValue.uuid === "string" ) {
			const normalizedUuid = normalizeCompendiumUuid(normalizedValue.uuid, { moduleId });
			if ( normalizedUuid !== normalizedValue.uuid ) {
				normalizedValue.uuid = normalizedUuid;
				changed = true;
			}
		}
		return { value: normalizedValue, changed };
	}

	for ( const added of Object.values(value.added ?? {}) ) {
		if ( !added || (typeof added !== "object") ) continue;
		const [document, uuid] = Object.entries(added)[0] ?? [];
		if ( !document ) continue;
		return {
			value: {
				document,
				...(typeof uuid === "string" ? { uuid: normalizeCompendiumUuid(uuid, { moduleId }) } : {})
			},
			changed: true
		};
	}

	// dnd5e's SubclassValueData stores an unselected subclass as its field defaults,
	// `{document: null, uuid: null}`. That is already normalized; only other (legacy) keys
	// are a change.
	const changed = Object.keys(value).some(key => !SUBCLASS_VALUE_FIELDS.includes(key));
	return changed ? { value: {}, changed } : { value, changed };
}

/**
 * Migrate properties from the old sw5e system.
 * @param {object} itemData        Item data to migrate.
 * @param {object} updateData      Existing update to expand upon.
 * @returns {object}               The updateData to apply
 * @private
 */
function _migrateItemProperties(itemData, updateData) {
	const propertyChanges = {
		"weapon": {
			aut: "auto",
			bur: "burst",
			dir: "dire",
			heavy: "hvy",
			hid: "hidden",
			ken: "keen",
			pic: "piercing",
			ran: "range",
			rap: "rapid",
			reload: "rel",
			smr: "smart",
			spc: "special",
			vic: "vicious",

			bit: "biting",
			bri: "bright",
			bru: "brutal",
			cor: "corruption",
			def: "defensive",
			dex: "dexRq",
			drm: "disarming",
			dsg: "disguised",
			dis: "disintegrate",
			dpt: "disruptive",
			dou: "double",
			finesse: "fin",
			fix: "fixed",
			ilk: "interlockingWeapon",
			light: "lgt",
			lum: "luminous",
			mig: "mighty",
			mod: "modal",
			neu: "neuralizing",
			pen: "penetrating",
			pcl: "powerCell",
			reach: "rch",
			rck: "reckless",
			returning: "ret",
			shk: "shocking",
			sil: "silentWeapon",
			slg: "slug",
			son: "sonorous",
			spz: "specialized",
			str: "strRq",
			swi: "switch",
			thrown: "thr",
			twoHanded: "two",
			versatileWeapon: "ver",

			con: "conRq",
			exp: "explosive",
			hom: "homing",
			ion: "ionizing",
			mlt: "melt",
			ovr: "overheat",
			pow: "power",
			sat: "saturate",
			zon: "zone",
		},
		"equipment": {
			Absorptive: "absorptive",
			Agile: "agile",
			Anchor: "anchor",
			Avoidant: "avoidant",
			Barbed: "barbed",
			Bulky: "bulky",
			Charging: "charging",
			Concealing: "concealing",
			Cumbersome: "cumbersome",
			Gauntleted: "gauntleted",
			Imbalanced: "imbalanced",
			Impermeable: "impermeable",
			Insulated: "insulated",
			Interlocking: "interlockingEquipment",
			Lambent: "lambent",
			Lightweight: "lightweight",
			Magnetic: "magnetic",
			Obscured: "obscured",
			Obtrusive: "obtrusive",
			Powered: "powered",
			Reactive: "reactive",
			Regulated: "regulated",
			Reinforced: "reinforced",
			Responsive: "responsive",
			Rigid: "rigid",
			Silent: "silentEquipment",
			Spiked: "spiked",
			Strength: "strength",
			Steadfast: "steadfast",
			Versatile: "versatileEquipment",

			c_Absorbing: "absorbing",
			c_Acessing: "acessing",
			c_Amplifying: "amplifying",
			c_Bolstering: "bolstering",
			c_Constitution: "constitution",
			c_Dispelling: "dispelling",
			c_Elongating: "elongating",
			c_Enlarging: "enlarging",
			c_Expanding: "expanding",
			c_Extending: "extending",
			c_Fading: "fading",
			c_Focused: "focused",
			c_Increasing: "increasing",
			c_Inflating: "inflating",
			c_Mitigating: "mitigating",
			c_Ranging: "ranging",
			c_Rending: "rending",
			c_Repelling: "repelling",
			c_Storing: "storing",
			c_Surging: "surging",
			c_Withering: "withering",
		},
	};

	if ( itemData.system?._propertyValues ) {
		Object.entries(itemData.system._propertyValues).forEach(([k,v]) => {
			if (typeof v === "boolean") return;
			if ((itemData.type in propertyChanges) && (k in propertyChanges[itemData.type])) k = propertyChanges[itemData.type][k];
			updateData[`flags.sw5e.properties${k}`] = v;
		});
		updateData["system.-=_propertyValues"] = null;
	}

	if ( itemData.system?.properties && (itemData.type in propertyChanges) ) {
		let changed = false;
		const properties = itemData.system.properties instanceof Set
			? Array.from(itemData.system.properties)
			: itemData.system.properties;
		const newProperties = properties.map(k => {
			if (k in propertyChanges[itemData.type]) {
				changed = true;
				return propertyChanges[itemData.type][k];
			}
			return k;
		});
		if (changed) updateData["system.properties"] = newProperties;
	}

	return updateData;
}

/**
 * Migrate spell data from the old sw5e system.
 * @param {object} itemData        Item data to migrate.
 * @param {object} updateData      Existing update to expand upon.
 * @returns {object}               The updateData to apply
 * @private
 */
function _migrateSpellScaling(itemData, updateData) {
	if (itemData.type !== "spell") return updateData;

	if (itemData.system?.scaling === "power") updateData["system.scaling"] = "spell";

	return updateData;
}

/**
 * Migrate advancement data from the sw5e test module or the old system.
 * @param {object} itemData        Item data to migrate.
 * @param {object} updateData      Existing update to expand upon.
 * @returns {object}               The updateData to apply
 * @private
 */
function _migrateAdvancements(itemData, updateData, context={}) {
	const shape = describeItemSystemShape(itemData);
	if ( !shape.hasSystem ) {
		emitMissingSystemDiagnostic(activeMigrationRun, context, itemData, shape);
		return updateData;
	}
	if ( !shape.advancementDefined ) return updateData;

	const { form, entries } = getAdvancementEntries(itemData.system.advancement);
	if ( form === "malformed" || !entries ) {
		const identity = buildBoundedIdentity(context, itemData, shape);
		console.warn("SW5E MODULE | Malformed advancement value skipped", {
			...identity,
			advancementType: typeof itemData.system.advancement
		});
		return updateData;
	}

	let changed = false;
	const moduleId = getModuleId();
	for (const adv of entries) {
		if ( !adv || typeof adv !== "object" ) continue;
		for (const field of ["pool", "items", "grants"]) {
			if ( !adv?.configuration?.[field] ) continue;
			if ( field === "grants" ) {
				const normalizedGrants = normalizeAdvancementGrants(adv.configuration.grants);
				if ( normalizedGrants.changed ) {
					adv.configuration.grants = normalizedGrants.grants;
					changed = true;
				}
				continue;
			}
			if ( !Array.isArray(adv.configuration[field]) ) continue;
			adv.configuration[field] = adv.configuration[field].map(item => {
				const normalized = _normalizeAdvancementLink(item, field, moduleId);
				changed ||= normalized.changed;
				return normalized.item;
			});
		}

		if ( (itemData.type === "class") && (adv.type === "ItemChoice")
			&& ["archetype", "subclass"].includes(adv.configuration?.type) ) {
			adv.type = "Subclass";
			adv.configuration = {};
			const normalizedValue = _normalizeSubclassValue(adv.value, moduleId);
			adv.value = normalizedValue.value;
			changed = true;
			continue;
		}

		if ( adv.type === "Subclass" ) {
			const normalizedValue = _normalizeSubclassValue(adv.value, moduleId);
			if ( normalizedValue.changed ) {
				adv.value = normalizedValue.value;
				changed = true;
			}
			continue;
		}

		if ( adv.type === "ItemChoice" ) {
			const normalizedValue = _normalizeItemChoiceValue(adv.value, moduleId);
			if ( normalizedValue.changed ) {
				adv.value = normalizedValue.value;
				changed = true;
			}
		}
	}
	if ( changed ) {
		const advancementValue = form === "object" ? itemData.system.advancement : entries;
		// Foundry 14: force-replace advancement (never emit legacy ==advancement keys).
		updateData["system.advancement"] = createForcedReplacement(advancementValue);
	}

	return updateData;
}

/**
 * Migrate weapon data from the sw5e test module or the old system.
 * @param {object} itemData        Item data to migrate.
 * @param {object} updateData      Existing update to expand upon.
 * @returns {object}               The updateData to apply
 * @private
 */
function _migrateWeaponData(itemData, updateData) {
	if (itemData.type !== "weapon") return updateData;

	if (["martialB", "simpleB", "exoticB"].includes(itemData.system?.type?.value)) {
		updateData["system.type.value"] = `${itemData.system.type.value}L`;
	}

	return updateData;
}

function _migrateBlasterAmmoData(itemData, updateData) {
	return migrateBlasterWeaponData(itemData, updateData);
}
