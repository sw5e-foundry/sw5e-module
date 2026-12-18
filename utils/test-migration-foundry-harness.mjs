/**
 * Node-only Foundry/game stub for SW5E migration unit tests.
 * Must not be loaded by Foundry worlds.
 */
import { readFileSync } from "node:fs";

const englishLocalization = JSON.parse(
	readFileSync(new URL("../languages/en.json", import.meta.url), "utf8")
);

export function formatLocalization(key, data={}) {
	const template = englishLocalization[key] ?? key;
	return template.replace(/\{(\w+)\}/g, (match, name) => (
		Object.hasOwn(data, name) ? String(data[name]) : match
	));
}
function isEmpty(value) {
	if ( value == null ) return true;
	if ( Array.isArray(value) ) return value.length === 0;
	if ( typeof value === "object" ) return Object.keys(value).length === 0;
	return false;
}

function getProperty(object, path) {
	if ( object == null || typeof path !== "string" ) return undefined;
	return path.split(".").reduce((cur, key) => (cur == null ? undefined : cur[key]), object);
}

function setProperty(object, path, value) {
	const parts = path.split(".");
	let cur = object;
	for ( let i = 0; i < parts.length - 1; i++ ) {
		const key = parts[i];
		if ( typeof cur[key] !== "object" || cur[key] === null ) cur[key] = {};
		cur = cur[key];
	}
	cur[parts[parts.length - 1]] = value;
	return object;
}

function mergeObject(original, other, { inplace=true }={}) {
	const target = inplace ? original : structuredClone(original ?? {});
	if ( !other || typeof other !== "object" ) return target;
	for ( const [key, value] of Object.entries(other) ) {
		if ( value && typeof value === "object" && !Array.isArray(value) && typeof target[key] === "object" && target[key] ) {
			mergeObject(target[key], value, { inplace: true });
		} else {
			target[key] = value;
		}
	}
	return target;
}

function objectsEqual(a, b) {
	return JSON.stringify(a) === JSON.stringify(b);
}

function equals(a, b) {
	return objectsEqual(a, b);
}

function expandObject(obj) {
	const out = {};
	for ( const [key, value] of Object.entries(obj ?? {}) ) {
		if ( key.includes(".") ) setProperty(out, key, value);
		else out[key] = value;
	}
	return out;
}

class ForcedReplacement {
	constructor(value) {
		this.value = value;
	}

	static create(value) {
		return new ForcedReplacement(value);
	}

	static get(value) {
		if ( value instanceof ForcedReplacement ) return value.value;
		return value;
	}
}

/* -------------------------------------------- */
/*  Validating document mocks                   */
/* -------------------------------------------- */

/**
 * Validation state for the mock document classes. The default rule mirrors the
 * Foundry schema requirement the migration defect broke: embedded Items and
 * ActiveEffects need an `_id` and a non-empty `name`. Tests can replace it.
 */
const mockValidation = { validator: null, calls: [] };

function defaultMockValidator(documentName, entry) {
	if ( entry?._tombstone ) return null;
	if ( !entry?._id ) return `${documentName}._id: may not be undefined`;
	if ( (typeof entry.name !== "string") || !entry.name ) return `${documentName}.name: may not be undefined`;
	return null;
}

/** Replace the embedded-document validator: (documentName, entry) => error string or null. */
export function setMockValidator(fn) {
	mockValidation.validator = fn;
}

/** Calls made to the mock validation APIs: { api, documentName, options }. */
export function getMockValidationCalls() {
	return mockValidation.calls;
}

const MOCK_EMBEDDED = {
	Actor: { items: "Item", effects: "ActiveEffect" },
	ActorDelta: { items: "Item", effects: "ActiveEffect" },
	Item: { effects: "ActiveEffect" },
	ActiveEffect: {}
};

function unwrapMockOperator(value) {
	const Operator = globalThis.foundry?.data?.operators?.ForcedReplacement ?? ForcedReplacement;
	if ( value && (typeof value === "object") && (value instanceof Operator) ) return { replace: true, value: Operator.get(value) };
	return { replace: false, value };
}

/** Invalid embedded entries of a source, by collection; nested item effects use `items.<id>.effects`. */
function findInvalidEmbedded(documentName, source) {
	const validate = mockValidation.validator ?? defaultMockValidator;
	const invalid = [];
	for ( const [key, childName] of Object.entries(MOCK_EMBEDDED[documentName] ?? {}) ) {
		for ( const entry of source?.[key] ?? [] ) {
			const error = validate(childName, entry);
			if ( error ) { invalid.push({ key, id: entry?._id, error }); continue; }
			if ( entry?._tombstone ) continue;
			for ( const nested of findInvalidEmbedded(childName, entry) ) {
				invalid.push({ key: `${key}.${entry._id}.${nested.key}`, id: nested.id, error: nested.error, parentId: entry._id });
			}
		}
	}
	return invalid;
}

/** Recursive embedded merge by _id, as Foundry 14 EmbeddedCollectionField#_updateDiff does. */
function mergeMockEmbedded(documentName, current=[], changes=[], { delta=false }={}) {
	const out = structuredClone(current);
	for ( const change of changes ) {
		if ( !change || (typeof change !== "object") ) continue;
		const index = out.findIndex(entry => entry?._id === change._id);
		const existing = index >= 0 ? out[index] : null;
		if ( delta && existing?._tombstone ) continue;                    // tombstones ignore ordinary updates
		if ( delta && change._tombstone ) {                                // a new tombstone replaces the entry
			if ( index >= 0 ) out.splice(index, 1);
			out.push(structuredClone(change));
			continue;
		}
		if ( !existing ) { out.push(applyMockChanges(documentName, {}, change, { recursive: true })); continue; }
		out[index] = applyMockChanges(documentName, existing, change, { recursive: true });
	}
	return out;
}

function applyMockChanges(documentName, source, changes, { recursive=true, delta=false }={}) {
	const next = structuredClone(source ?? {});
	const embedded = MOCK_EMBEDDED[documentName] ?? {};
	for ( const [key, raw] of Object.entries(changes ?? {}) ) {
		const { replace, value } = unwrapMockOperator(raw);
		if ( !recursive || replace ) { next[key] = structuredClone(value); continue; }
		if ( key in embedded ) {
			next[key] = mergeMockEmbedded(embedded[key], next[key] ?? [], value ?? [], { delta });
			continue;
		}
		if ( value && (typeof value === "object") && !Array.isArray(value) && next[key] && (typeof next[key] === "object") ) {
			next[key] = applyMockChanges("Object", next[key], value, { recursive: true });
		}
		else next[key] = structuredClone(value);
	}
	return next;
}

/** The array for a findInvalidEmbedded key: `items`, `effects` or `items.<id>.effects`. */
function locateMockCollection(source, key) {
	const [root, parentId, child] = key.split(".");
	if ( !child ) return Array.isArray(source?.[root]) ? source[root] : undefined;
	const parent = (source?.[root] ?? []).find(entry => entry?._id === parentId);
	return Array.isArray(parent?.[child]) ? parent[child] : undefined;
}

function mockDocumentCollection(documentName, entries, invalidIds) {
	const docs = entries.filter(entry => !invalidIds.has(entry?._id) && !entry?._tombstone)
		.map(entry => ({ ...structuredClone(entry), id: entry._id, ...mockChildCollections(documentName, entry) }));
	return {
		contents: docs,
		invalidDocumentIds: new Set(invalidIds),
		get(id) { return docs.find(doc => doc.id === id); },
		get size() { return docs.length; }
	};
}

function mockChildCollections(documentName, source, invalid=findInvalidEmbedded(documentName, source)) {
	const out = {};
	for ( const [key, childName] of Object.entries(MOCK_EMBEDDED[documentName] ?? {}) ) {
		const ids = new Set(invalid.filter(row => row.key === key).map(row => row.id));
		out[key] = mockDocumentCollection(childName, Array.isArray(source?.[key]) ? source[key] : [], ids);
	}
	return out;
}

/**
 * A validating stand-in for a Foundry 14 Document class. `fromSource` with
 * `{strict: true, dropInvalidEmbedded: false}` throws on an invalid embedded
 * document; otherwise invalid children are kept in source and listed in
 * `invalidDocumentIds`. `updateSource` merges embedded collections by `_id` and
 * throws when the result holds an invalid embedded document.
 */
function createMockDocumentClass(documentName) {
	return class MockDocument {
		static documentName = documentName;

		static fromSource(source, options={}) {
			mockValidation.calls.push({ api: "fromSource", documentName, options: { ...options } });
			return new this(source, options);
		}

		constructor(source={}, options={}) {
			const strict = options.strict === true;
			const dropInvalidEmbedded = options.dropInvalidEmbedded ?? !strict;
			const invalid = findInvalidEmbedded(documentName, source);
			if ( invalid.length && !dropInvalidEmbedded ) {
				throw new Error(`[${documentName}] validation errors: ${invalid.map(row => `${row.key}.${row.id}: ${row.error}`).join("; ")}`);
			}
			this.parent = options.parent ?? null;
			this._source = source;
			Object.assign(this, mockChildCollections(documentName, source, invalid));
		}

		toObject() {
			return structuredClone(this._source);
		}

		updateSource(changes={}, options={}) {
			mockValidation.calls.push({ api: "updateSource", documentName, options: { ...options } });
			const next = applyMockChanges(documentName, this._source, changes, {
				recursive: options.recursive !== false,
				delta: documentName === "ActorDelta"
			});
			// As observed on Foundry 14.371 with dropInvalidEmbedded false: a recursive update
			// silently drops a new embedded document that fails validation and ignores an
			// invalid change to an existing one. Untouched invalid siblings stay as they are.
			const rowKey = row => `${row.key}:${row.id}`;
			const invalidBefore = new Set(findInvalidEmbedded(documentName, this._source).map(rowKey));
			for ( const row of findInvalidEmbedded(documentName, next) ) {
				if ( invalidBefore.has(rowKey(row)) ) continue;
				const collection = locateMockCollection(next, row.key);
				const index = collection?.findIndex(entry => entry?._id === row.id) ?? -1;
				if ( index < 0 ) continue;
				const previous = locateMockCollection(this._source, row.key)?.find(entry => entry?._id === row.id);
				if ( previous ) collection[index] = structuredClone(previous);
				else collection.splice(index, 1);
			}
			this._source = next;
			Object.assign(this, mockChildCollections(documentName, next));
			return changes;
		}
	};
}

/** BaseActorDelta: plain delta updates with tombstone semantics, no synthetic actor. */
const MockBaseActorDelta = createMockDocumentClass("ActorDelta");

/** BaseActorDelta.applyDelta: delta entries (minus tombstones) plus base entries the delta does not list. */
function applyMockDelta(deltaSource, baseActor) {
	const actorData = baseActor.toObject();
	const delta = structuredClone(deltaSource ?? {});
	delete delta._id;
	for ( const key of ["items", "effects"] ) {
		const deltaEntries = Array.isArray(delta[key]) ? delta[key] : [];
		const deltaIds = new Set(deltaEntries.map(entry => entry?._id));
		actorData[key] = [
			...deltaEntries.filter(entry => !entry?._tombstone),
			...(actorData[key] ?? []).filter(entry => !deltaIds.has(entry?._id))
		];
		delete delta[key];
	}
	mergeObject(actorData, delta, { inplace: true });
	return actorData;
}

/**
 * Client ActorDelta stand-in: builds its own synthetic actor from the parent token's base
 * actor (the base actor itself for linked tokens, as Foundry does). Without a base actor,
 * updateSource does nothing, as ActorDelta#updateSource does in Foundry 14.
 */
class MockActorDelta extends MockBaseActorDelta {
	constructor(source={}, options={}) {
		super(source, options);
		this.syntheticActor = this.#buildSynthetic();
	}

	#buildSynthetic() {
		const base = this.parent?.baseActor ?? null;
		if ( !base ) return null;
		if ( this.parent.actorLink ) return base;
		return new globalThis.CONFIG.Actor.documentClass(applyMockDelta(this._source, base), {
			strict: true, dropInvalidEmbedded: true, parent: this.parent
		});
	}

	updateSource(changes={}, options={}) {
		if ( !this.syntheticActor || !this.parent?.baseActor ) return {};
		const diff = super.updateSource(changes, options);
		this.syntheticActor = this.#buildSynthetic();
		return diff;
	}
}

/** A validating stand-in for TokenDocument: `delta` changes use ActorDelta semantics. */
class MockTokenDocument {
	static documentName = "Token";

	constructor(source={}, options={}) {
		mockValidation.calls.push({ api: "Token", documentName: "Token", options: { ...options } });
		this.parent = options.parent ?? null;
		this._source = source;
	}

	toObject() {
		return structuredClone(this._source);
	}

	updateSource(changes={}, options={}) {
		mockValidation.calls.push({ api: "updateSource", documentName: "Token", options: { ...options } });
		const next = structuredClone(this._source);
		for ( const [key, value] of Object.entries(changes) ) {
			if ( (key === "delta") && value && (typeof value === "object") ) {
				next.delta = applyMockChanges("ActorDelta", next.delta ?? {}, value, { recursive: true, delta: true });
			}
			else next[key] = structuredClone(value);
		}
		const invalid = findInvalidEmbedded("ActorDelta", next.delta ?? {});
		if ( invalid.length ) {
			throw new Error(`[Token] delta validation errors: ${invalid.map(row => `${row.key}.${row.id}: ${row.error}`).join("; ")}`);
		}
		this._source = next;
		return changes;
	}
}

function createEmbeddedCollection(parent, embeddedName, entries=[]) {
	const byId = new Map(entries.map(entry => [entry._id ?? entry.id, structuredClone(entry)]));
	return {
		get size() { return byId.size; },
		get contents() { return [...byId.values()]; },
		map(fn) { return [...byId.values()].map(fn); },
		[Symbol.iterator]() { return byId.values(); },
		get(id) { return byId.get(id); },
		has(id) { return byId.has(id); },
		async updateEmbeddedDocuments(_embeddedName, updates=[], _operation={}) {
			const out = [];
			for ( const update of updates ) {
				const id = update._id;
				const current = byId.get(id);
				if ( !current ) continue;
				const merged = mergeObject(current, update, { inplace: false });
				if ( update.system?.changes ) delete merged.changes;
				byId.set(id, merged);
				out.push(merged);
			}
			return out;
		},
		async deleteEmbeddedDocuments(_embeddedName, ids=[], _operation={}) {
			const out = [];
			for ( const id of ids ) {
				const current = byId.get(id);
				if ( !current ) continue;
				byId.delete(id);
				out.push(current);
			}
			return out;
		}
	};
}

function normalizeEffectData(effect) {
	const normalized = structuredClone(effect);
	if ( !normalized.system?.changes && Array.isArray(normalized.changes) ) {
		normalized.system = normalized.system ?? {};
		normalized.system.changes = normalized.changes.map(change => ({
			...change,
			type: change.type ?? "add",
			phase: change.phase ?? "initial",
			priority: change.priority ?? 20
		}));
	}
	return normalized;
}

function normalizeItemData(item) {
	const normalized = structuredClone(item);
	const effects = (normalized.effects ?? []).map(normalizeEffectData);
	normalized.effects = effects;
	return normalized;
}

export function createMockActor(raw={}) {
	const data = structuredClone(raw);
	const id = data.id ?? data._id;
	data.id = id;
	data._id = id;
	const itemEntries = (data.items ?? []).map(normalizeItemData);
	const effectEntries = (data.effects ?? []).map(normalizeEffectData);
	const items = createEmbeddedCollection(data, "Item", itemEntries);
	const effects = createEmbeddedCollection(data, "ActiveEffect", effectEntries);
	const actor = {
		...data,
		uuid: data.uuid ?? `Actor.${id}`,
		type: data.type ?? "vehicle",
		flags: data.flags ?? {},
		_stats: data._stats ?? {},
		system: data.system ?? { attributes: { hp: {} } },
		_source: data._source ?? {
			system: data.system ?? { attributes: { hp: {} } },
			flags: data.flags ?? {},
			_stats: data._stats ?? {}
		},
		items,
		effects,
		allApplicableEffects() {
			const out = [];
			for ( const effect of effects.contents ) {
				if ( effect.disabled ) continue;
				out.push({ ...effect, active: true });
			}
			for ( const item of items.contents ) {
				for ( const effect of item.effects.contents ?? item.effects ?? [] ) {
					if ( effect.transfer === true ) out.push({ ...effect, active: true });
				}
			}
			return out;
		},
		async update(updateData={}, _options={}) {
			const expanded = expandObject(updateData);
			if ( Array.isArray(expanded.items) ) {
				for ( const itemData of expanded.items ) {
					const id = itemData?._id ?? itemData?.id;
					const existing = items.get(id);
					if ( !existing ) continue;
					const effectUpdates = itemData.effects;
					const itemPatch = { ...itemData };
					delete itemPatch.effects;
					mergeObject(existing, itemPatch, { inplace: true });
					if ( Array.isArray(effectUpdates) ) {
						for ( const effectData of effectUpdates ) {
							const effectId = effectData?._id ?? effectData?.id;
							const existingEffect = existing.effects?.get?.(effectId);
							if ( existingEffect ) {
								mergeObject(existingEffect, effectData, { inplace: true });
								if ( effectData.system?.changes ) delete existingEffect.changes;
							}
						}
					}
				}
				delete expanded.items;
			}
			if ( Array.isArray(expanded.effects) ) {
				for ( const effectData of expanded.effects ) {
					const id = effectData?._id ?? effectData?.id;
					const existing = effects.get(id);
					if ( existing ) mergeObject(existing, effectData, { inplace: true });
				}
				delete expanded.effects;
			}
			mergeObject(actor, expanded, { inplace: true });
			mergeObject(actor._source, expanded, { inplace: true });
			actor.updated = true;
			return actor;
		},
		async deleteEmbeddedDocuments(embeddedName, ids=[], _operation={}) {
			return effects.deleteEmbeddedDocuments(embeddedName, ids, _operation);
		},
		toObject(expanded=false) {
			return {
				_id: actor._id,
				name: actor.name,
				type: actor.type,
				flags: structuredClone(actor.flags),
				system: structuredClone(actor.system),
				_stats: structuredClone(actor._stats),
				items: items.contents.map(item => ({
					_id: item._id,
					name: item.name,
					type: item.type,
					flags: structuredClone(item.flags ?? {}),
					system: structuredClone(item.system ?? {}),
					_stats: structuredClone(item._stats ?? {}),
					effects: item.effects.contents.map(effect => structuredClone(effect))
				})),
				effects: effects.contents.map(effect => structuredClone(effect))
			};
		}
	};
	for ( const item of items.contents ) {
		item.parent = actor;
		const effectList = Array.isArray(item.effects) ? item.effects : [...(item.effects?.contents ?? [])];
		item.effects = createEmbeddedCollection(item, "ActiveEffect", effectList);
		item.updateEmbeddedDocuments = (...args) => item.effects.updateEmbeddedDocuments(...args);
	}
	return actor;
}

function createCollection(docs=[]) {
	const normalized = docs.map(doc => doc?.update ? doc : createMockActor(doc));
	const byId = new Map(normalized.map(d => [d.id ?? d._id, d]));
	return {
		get size() { return byId.size; },
		invalidDocumentIds: new Set(),
		map(fn) { return [...byId.values()].map(fn); },
		[Symbol.iterator]() { return byId.values(); },
		get(id) { return byId.get(id); },
		has(id) { return byId.has(id); },
		getInvalid() { return null; },
		contents: [...byId.values()]
	};
}

/**
 * World setting storage shaped like Foundry 14's WorldSettings (client/documents/collections/world-settings.mjs).
 * It is a WorldCollection keyed by Setting document _id: get(id) finds nothing for a "namespace.key" string.
 * Look a setting up by key with getSetting(key, user=null) or getItem(key, user).
 * @param {() => Array<{key: string, value: any, user?: string|null}>} readRecords  Current stored records.
 */
export function createMockWorldSettings(readRecords) {
	const ids = new Map();
	const documents = () => readRecords().map(({ key, value, user=null }) => {
		const identity = `${key}|${user ?? ""}`;
		if ( !ids.has(identity) ) ids.set(identity, `MockSetting${String(ids.size).padStart(6, "0")}`);
		const id = ids.get(identity);
		return { id, _id: id, key, user, value };
	});
	return {
		get size() { return documents().length; },
		get contents() { return documents(); },
		get(id) { return documents().find(doc => doc.id === id); },
		has(id) { return documents().some(doc => doc.id === id); },
		find(fn) { return documents().find(fn); },
		getSetting(key, user=null) { return documents().find(s => (s.key === key) && (s.user === user)); },
		getItem(key, user) { return this.getSetting(key, user)?.value ?? null; }
	};
}

export function installMigrationTestHarness({
	moduleVersion="1.4.1",
	needsMigrationVersion="1.3.6",
	compatibleMigrationVersion="1.0.0",
	moduleMigrationVersion="",
	legacyModuleMigrationVersion="",
	dnd5eMigrationVersion="6.0.0",
	actors=[],
	items=[],
	scenes=[],
	macros=[],
	tables=[],
	packs=[],
	throwOnSettingsSet=null,
	worldDnd5eVersion="6.0.0"
}={}) {
	const settingsStore = {
		"dnd5e.systemMigrationVersion": dnd5eMigrationVersion
	};
	if ( moduleMigrationVersion !== "" && moduleMigrationVersion != null ) {
		settingsStore["sw5e-module.moduleMigrationVersion"] = moduleMigrationVersion;
	}
	if ( legacyModuleMigrationVersion !== "" && legacyModuleMigrationVersion != null ) {
		settingsStore["sw5e.moduleMigrationVersion"] = legacyModuleMigrationVersion;
	}
	// Registered by scripts/settings.mjs in both namespaces, with default "".
	const registeredDefaults = {
		"sw5e-module.moduleMigrationVersion": "",
		"sw5e.moduleMigrationVersion": ""
	};
	const worldSettings = createMockWorldSettings(
		() => Object.entries(settingsStore).map(([key, value]) => ({ key, value }))
	);
	const notifications = [];
	const module = {
		id: "sw5e-module",
		version: moduleVersion,
		active: true,
		flags: { needsMigrationVersion, compatibleMigrationVersion }
	};
	const game = {
		user: { isGM: true },
		system: {
			id: "dnd5e",
			version: "6.0.0",
			flags: { needsMigrationVersion: "6.0.0", compatibleMigrationVersion: "5.0.0" }
		},
		world: { id: "synth-test", title: "synth-test", coreVersion: "14.367", flags: { dnd5e: { version: worldDnd5eVersion } } },
		actors: createCollection(actors),
		items: createCollection(items),
		scenes: createCollection(scenes),
		macros,
		tables,
		packs,
		folders: createCollection([]),
		modules: {
			get(id) { return id === "sw5e-module" ? module : null; },
			find(fn) { return fn(module) ? module : null; }
		},
		i18n: {
			format(key, data={}) { return formatLocalization(key, data); },
			localize(key) { return key; }
		},
		settings: {
			storage: {
				get(scope) { return scope === "world" ? worldSettings : undefined; }
			},
			get(ns, key) {
				const full = `${ns}.${key}`;
				if ( !(full in settingsStore) ) {
					if ( `${ns}.${key}` === "dnd5e.systemMigrationVersion" ) return "";
					if ( full in registeredDefaults ) return registeredDefaults[full];
					throw new Error(`${full} is not a registered game setting`);
				}
				return settingsStore[full];
			},
			set(ns, key, value) {
				if ( throwOnSettingsSet && `${ns}.${key}` === "sw5e-module.moduleMigrationVersion" ) {
					throw throwOnSettingsSet instanceof Error
						? throwOnSettingsSet
						: new Error(String(throwOnSettingsSet));
				}
				settingsStore[`${ns}.${key}`] = value;
				return Promise.resolve(value);
			}
		}
	};
	globalThis.game = game;
	globalThis.ui = {
		notifications: {
			info(message, options) { notifications.push({ type: "info", message, ...options }); },
			error(message, options) { notifications.push({ type: "error", message, ...options }); },
			warn(message, options) { notifications.push({ type: "warn", message, ...options }); }
		}
	};
	globalThis.foundry = {
		utils: {
			deepClone: value => structuredClone(value),
			isEmpty,
			getProperty,
			setProperty,
			mergeObject,
			objectsEqual,
			equals,
			expandObject,
			isNewerVersion(a, b) {
				if ( !b ) return true;
				if ( !a ) return false;
				const normalize = v => String(v).split("-")[0];
				const pa = normalize(a).split(".").map(Number);
				const pb = normalize(b).split(".").map(Number);
				for ( let i = 0; i < Math.max(pa.length, pb.length); i++ ) {
					const av = pa[i] ?? 0;
					const bv = pb[i] ?? 0;
					if ( av > bv ) return true;
					if ( av < bv ) return false;
				}
				return false;
			}
		},
		data: {
			operators: { ForcedReplacement }
		},
		abstract: { DataModel: class DataModel {} },
		documents: { BaseActorDelta: MockBaseActorDelta }
	};
	globalThis._replace = ForcedReplacement.create;
	mockValidation.validator = null;
	mockValidation.calls = [];
	globalThis.CONFIG = {
		Item: { documentClass: createMockDocumentClass("Item") },
		Actor: { documentClass: createMockDocumentClass("Actor") },
		ActiveEffect: { documentClass: createMockDocumentClass("ActiveEffect") },
		ActorDelta: { documentClass: MockActorDelta },
		Token: { documentClass: MockTokenDocument }
	};
	globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = {};
	return { game, notifications, settingsStore, module };
}

export function resetMigrationTestHarness() {
	delete globalThis.game;
	delete globalThis.ui;
	delete globalThis.foundry;
	delete globalThis.CONFIG;
	delete globalThis.__SW5E_MIGRATION_TEST_HOOKS__;
	mockValidation.validator = null;
	mockValidation.calls = [];
}
