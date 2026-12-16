#!/usr/bin/env node
/**
 * PLAN-02 C2: world-migration transforms converge.
 *
 * A source already in the migrated shape is left alone: no `_stats.systemVersion`
 * downgrade, no `prepared`/`preparation` rewrite for powers, no pack-only tool index
 * mirrors, no Scene `actorId` write for tokens without an actor, and no full-source
 * write when the document class only reorders keys.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	installMigrationTestHarness,
	resetMigrationTestHarness
} from "./test-migration-foundry-harness.mjs";
import {
	TARGET_DND5E_VERSION,
	applyPowerCastingMethod,
	getPowerCastingMethodUpdate,
	normalizeDnd5eItemSource,
	normalizeLegacyMasterActorSource,
	normalizeLegacyMasterItemSource
} from "../scripts/dnd5e-source-normalization.mjs";
import { cleanPackEntry } from "./packs.mjs";
import { isForcedReplacement, unwrapForcedReplacement } from "../scripts/migration-operators.mjs";
import * as migration from "../scripts/migration.mjs";

let passed = 0;
let failed = 0;
async function check(name, fn) {
	try {
		await fn();
		passed += 1;
		console.log(`ok - ${name}`);
	} catch (error) {
		failed += 1;
		console.error(`not ok - ${name}`);
		console.error(`  ${String(error?.stack ?? error).split("\n").slice(0, 8).join("\n  ")}`);
	} finally {
		resetMigrationTestHarness();
		installPowerCastingConfig();
	}
}

const POWER_CASTING = {
	force: { schools: { lgt: {}, drk: {}, uni: {} } },
	tech: { schools: { tec: {} } }
};

function installPowerCastingConfig(config=globalThis.CONFIG ?? {}) {
	config.DND5E = { ...(config.DND5E ?? {}), powerCasting: POWER_CASTING };
	globalThis.CONFIG = config;
}
installPowerCastingConfig();

function current(stats={}) {
	return { systemId: "dnd5e", systemVersion: "6.1.2", ...stats };
}

function forcePower(options={}) {
	// `method: undefined` means "no method key", so read it without a default parameter.
	const method = ("method" in options) ? options.method : "powerCasting";
	const { prepared, school="lgt", stats=current() } = options;
	const system = {
		description: { value: "", chat: "" },
		school,
		level: 1,
		method,
		uses: { max: "1", spent: 0, recovery: [{ period: "lr", type: "recoverAll" }] },
		activities: {
			cast00000000000a: {
				_id: "cast00000000000a",
				type: "utility",
				consumption: {
					spellSlot: true,
					targets: [{ type: "attribute", target: "powercasting.force.points.value", value: "2", scaling: { mode: "amount", formula: "1" } }]
				}
			}
		}
	};
	if ( prepared !== undefined ) system.prepared = prepared;
	if ( method === undefined ) delete system.method;
	return { _id: "power00000000001", name: "Sap Vitality", type: "spell", system, _stats: { ...stats } };
}

// ---- _stats.systemVersion ----

await check("a newer systemVersion is never lowered and is not a change", async () => {
	const actor = { type: "npc", system: {}, _stats: current() };
	assert.equal(normalizeLegacyMasterActorSource(actor), false);
	assert.equal(actor._stats.systemVersion, "6.1.2");
	const item = { type: "feat", system: {}, _stats: current() };
	assert.equal(normalizeLegacyMasterItemSource(item), false);
	assert.equal(item._stats.systemVersion, "6.1.2");
});

await check("a missing or older systemVersion is raised to the target", async () => {
	for ( const version of [undefined, null, "", "5.2.0", "2.4.1.2.8.0"] ) {
		const actor = { type: "npc", system: {}, _stats: { systemId: "dnd5e", systemVersion: version } };
		assert.equal(normalizeLegacyMasterActorSource(actor), true, `version ${version}`);
		assert.equal(actor._stats.systemVersion, TARGET_DND5E_VERSION);
	}
	const equal = { type: "npc", system: {}, _stats: { systemId: "dnd5e", systemVersion: TARGET_DND5E_VERSION } };
	assert.equal(normalizeLegacyMasterActorSource(equal), false);
});

await check("systemId sw5e is still converted and still marks a write, without lowering the version", async () => {
	const actor = { type: "npc", system: {}, _stats: { systemId: "sw5e", systemVersion: "6.1.2" } };
	assert.equal(normalizeLegacyMasterActorSource(actor), true);
	assert.equal(actor._stats.systemId, "dnd5e");
	assert.equal(actor._stats.systemVersion, "6.1.2");
	const old = { type: "feat", system: {}, _stats: { systemId: "sw5e", systemVersion: "1.0.0" } };
	assert.equal(normalizeLegacyMasterItemSource(old), true);
	assert.deepEqual(old._stats, { systemId: "dnd5e", systemVersion: TARGET_DND5E_VERSION });
});

// ---- Power normalization (migration path) ----

await check("prepared is left exactly as given and powerCasting is not a change", async () => {
	for ( const prepared of [undefined, true, false, 0, 1, 2] ) {
		const power = forcePower({ prepared });
		const before = structuredClone(power);
		assert.equal(normalizeDnd5eItemSource(power, { toolIndexMirrors: false }), false, `prepared ${prepared}`);
		assert.deepEqual(power, before, `prepared ${prepared}`);
	}
});

await check("innate, spell, empty and missing method become powerCasting; nothing else changes", async () => {
	for ( const method of ["innate", "spell", "", undefined] ) {
		for ( const prepared of [undefined, 0, 2] ) {
			const power = forcePower({ method, prepared });
			const before = structuredClone(power);
			assert.equal(normalizeDnd5eItemSource(power, { toolIndexMirrors: false }), true, `method ${method}`);
			assert.equal(power.system.method, "powerCasting");
			assert.equal(power.system.prepared, before.system.prepared);
			assert.equal("prepared" in power.system, "prepared" in before.system);
			assert.equal("preparation" in power.system, false);
			assert.deepEqual(power.system.uses, before.system.uses);
			assert.deepEqual(power.system.activities, before.system.activities);
			assert.equal(power._stats.systemVersion, "6.1.2", "version not lowered");
			assert.equal(normalizeDnd5eItemSource(power, { toolIndexMirrors: false }), false, "second pass is a no-op");
		}
	}
});

await check("a tech power recognised by its point target becomes powerCasting", async () => {
	const power = forcePower({ method: "innate", school: "tec" });
	power.system.activities.cast00000000000a.consumption.targets[0].target = "powercasting.tech.points.value";
	assert.equal(normalizeDnd5eItemSource(power, { toolIndexMirrors: false }), true);
	assert.equal(power.system.method, "powerCasting");
});

await check("a standard-school dnd5e spell is untouched", async () => {
	const spell = {
		_id: "spell00000000001",
		name: "Magic Missile",
		type: "spell",
		system: { school: "evo", level: 1, method: "spell", prepared: 0, activities: {} },
		_stats: current()
	};
	const before = structuredClone(spell);
	assert.equal(normalizeDnd5eItemSource(spell, { toolIndexMirrors: false }), false);
	assert.deepEqual(spell, before);
});

// ---- Power normalization (create/drop path shares the method helper) ----

await check("the shared method helper writes only system.method, and only when it differs", async () => {
	assert.deepEqual(getPowerCastingMethodUpdate({ system: { method: "innate", prepared: 2 } }), { "system.method": "powerCasting" });
	assert.equal(getPowerCastingMethodUpdate({ system: { method: "powerCasting", prepared: 0 } }), null);
	assert.deepEqual(getPowerCastingMethodUpdate({}), { "system.method": "powerCasting" });
	const data = { system: { method: "spell", prepared: 0, uses: { max: "1" } } };
	assert.equal(applyPowerCastingMethod(data), true);
	assert.deepEqual(data, { system: { method: "powerCasting", prepared: 0, uses: { max: "1" } } });
	assert.equal(applyPowerCastingMethod(data), false);
});

await check("the create/drop path uses the shared helper and never writes prepared", async () => {
	const source = readFileSync(new URL("../scripts/patch/powercasting.mjs", import.meta.url), "utf8");
	const start = source.indexOf("function getDroppedPowerNormalizationUpdates");
	const end = source.indexOf("function normalizeRawDroppedPowerData");
	assert.ok(start > 0 && end > start, "drop-path functions found");
	const dropPath = source.slice(start, end);
	assert.match(dropPath, /getPowerCastingMethodUpdate|applyPowerCastingMethod/);
	assert.equal(/prepared|preparation/.test(dropPath), false, "drop path does not touch prepared");
	// Recognition stays local to the drop path; the migration's broader rule is not shared.
	assert.match(source, /function isSw5ePowerData\(itemData\)/);
});

// ---- Tools ----

function tool(system, stats=current()) {
	return { _id: "tool000000000001", name: "Tool", type: "tool", system: { description: { value: "", chat: "" }, ...system }, _stats: { ...stats } };
}

await check("world migration maps historical tool aliases into the stored type without index mirrors", async () => {
	const art = tool({ type: { value: "art", baseItem: "" }, baseItem: "chemist" });
	assert.equal(normalizeDnd5eItemSource(art, { toolIndexMirrors: false }), true);
	assert.equal(art.system.type.value, "artisan");
	assert.equal(art.system.type.baseItem, "chemist");
	assert.equal("toolType" in art.system, false);
	assert.equal(normalizeDnd5eItemSource(art, { toolIndexMirrors: false }), false, "second pass is a no-op");

	const kit = tool({ toolType: "kit" });
	assert.equal(normalizeDnd5eItemSource(kit, { toolIndexMirrors: false }), true);
	assert.equal(kit.system.type.value, "specialist");
	assert.equal(kit.system.toolType, "kit", "legacy field left for dnd5e to drop");
});

await check("a current tool without mirrors is not a change in world migration", async () => {
	const current0 = tool({ type: { value: "artisan", baseItem: "chemist" } });
	const before = structuredClone(current0);
	assert.equal(normalizeDnd5eItemSource(current0, { toolIndexMirrors: false }), false);
	assert.deepEqual(current0, before);
});

await check("the pack build still writes the tool index mirrors", async () => {
	const art = tool({ type: { value: "art", baseItem: "chemist" } }, { systemId: "dnd5e", systemVersion: TARGET_DND5E_VERSION });
	assert.equal(normalizeDnd5eItemSource(art), true);
	assert.equal(art.system.toolType, "artisan");
	assert.equal(art.system.baseItem, "chemist");
	const packed = tool({ type: { value: "artisan", baseItem: "chemist" } }, { systemId: "dnd5e", systemVersion: TARGET_DND5E_VERSION });
	cleanPackEntry(packed);
	assert.equal(packed.system.toolType, "artisan");
	assert.equal(packed.system.baseItem, "chemist");
});

// ---- Document-level convergence ----

function harness() {
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.4.2" });
	installPowerCastingConfig(globalThis.CONFIG);
}

await check("migrateItemData returns no update for a current power with any prepared value", async () => {
	harness();
	for ( const prepared of [undefined, 0, 1, 2] ) {
		const flags = { persistSourceMigration: false };
		const update = migration.migrateItemData(forcePower({ prepared }), {}, flags);
		assert.deepEqual(update, {}, `prepared ${prepared}`);
		assert.equal(flags.persistSourceMigration, false);
	}
});

await check("a migrated actor's second migrateActorData returns an empty update", async () => {
	harness();
	const actor = {
		_id: "actor00000000001",
		name: "Consular",
		type: "character",
		img: "icons/svg/mystery-man.svg",
		prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } },
		system: {},
		_stats: { systemId: "dnd5e", systemVersion: "5.2.0" },
		items: [forcePower({ method: "innate", prepared: 0, stats: { systemId: "dnd5e", systemVersion: "5.2.0" } })],
		effects: []
	};
	const flags = { persistSourceMigration: false };
	const first = migration.migrateActorData(structuredClone(actor), {}, flags);
	assert.equal(flags.persistSourceMigration, true, "first pass rewrites the legacy power");
	assert.equal(first.items[0].system.method, "powerCasting");
	assert.equal(first.items[0].system.prepared, 0);
	// Foundry's server stamps the running dnd5e version on the write.
	const persisted = structuredClone(first);
	persisted._stats.systemVersion = "6.1.2";
	for ( const item of persisted.items ) item._stats.systemVersion = "6.1.2";
	const secondFlags = { persistSourceMigration: false };
	const second = migration.migrateActorData(persisted, {}, secondFlags);
	assert.deepEqual(second, {});
	assert.equal(secondFlags.persistSourceMigration, false);
});

await check("a document class that only reorders keys is not a change", async () => {
	harness();
	const reorder = value => {
		if ( Array.isArray(value) ) return value.map(reorder);
		if ( !value || typeof value !== "object" ) return value;
		return Object.fromEntries(Object.keys(value).reverse().map(key => [key, reorder(value[key])]));
	};
	CONFIG.Item.documentClass = class { static migrateData(source) { return reorder(source); } };
	const flags = { persistSourceMigration: false };
	const update = migration.migrateItemData(forcePower({ prepared: 1 }), {}, flags);
	assert.deepEqual(update, {});
	assert.equal(flags.persistSourceMigration, false);
});

await check("a token without an actor produces no actorId update; a missing actor is still cleared", async () => {
	harness();
	const scene = {
		_id: "scene00000000001",
		name: "Scene",
		tokens: [
			{ _id: "tokenNoActor0001", actorLink: false, actorId: null, texture: { src: "icons/svg/mystery-man.svg" } },
			{ _id: "tokenGoneActor01", actorLink: true, actorId: "missingActor0001", texture: { src: "icons/svg/mystery-man.svg" } }
		]
	};
	const update = migration.migrateSceneData(scene, {});
	assert.deepEqual(update, { tokens: [{ actorId: null, _id: "tokenGoneActor01" }] });
});

// ---- Maneuver type (PLAN-02 V1 residual) ----

function maneuver(type, stats=current()) {
	return {
		_id: "maneuver00000001",
		name: "Parry",
		type,
		system: { description: { value: "", chat: "" }, activities: {} },
		_stats: { ...stats }
	};
}

await check("a current sw5e-module.maneuver is not a type change", async () => {
	const item = maneuver("sw5e-module.maneuver");
	const before = structuredClone(item);
	assert.equal(normalizeLegacyMasterItemSource(item), false);
	assert.deepEqual(item, before);
});

await check("legacy maneuver types are still converted to sw5e-module.maneuver", async () => {
	for ( const type of ["maneuver", "sw5e.maneuver"] ) {
		const item = maneuver(type);
		assert.equal(normalizeLegacyMasterItemSource(item), true, type);
		assert.equal(item.type, "sw5e-module.maneuver");
		assert.equal(normalizeLegacyMasterItemSource(item), false, `${type}: second pass is a no-op`);
	}
});

await check("an actor holding a current maneuver gets no update and no full-source write", async () => {
	harness();
	const actor = {
		_id: "actor00000000002",
		name: "Tor",
		type: "character",
		img: "icons/svg/mystery-man.svg",
		prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } },
		system: {},
		_stats: current(),
		items: [maneuver("sw5e-module.maneuver")],
		effects: []
	};
	const flags = { persistSourceMigration: false };
	const update = migration.migrateActorData(structuredClone(actor), {}, flags);
	assert.deepEqual(update, {});
	assert.equal(flags.persistSourceMigration, false);
});

// ---- Subclass advancement value (PLAN-02 V1 fixture b residual) ----

const SUBCLASS_ADV_ID = "sw5e25ic00000000";

function readAdvancement(update) {
	const raw = update?.["system.advancement"] ?? update?.system?.advancement;
	return isForcedReplacement(raw) ? unwrapForcedReplacement(raw) : raw;
}

function advancementEntries(update) {
	const advancement = readAdvancement(update);
	if ( !advancement ) return [];
	return Array.isArray(advancement) ? advancement : Object.values(advancement);
}

/** A class as dnd5e 6.1.2 stores it after the Subclass conversion (Denac's Berserker). */
function storedClass(subclassValue, extra={}) {
	return {
		_id: "5ZVDetZK0J74WqYS",
		name: "Berserker",
		type: "class",
		system: {
			identifier: "berserker",
			levels: 4,
			advancement: {
				sw5e14ig00000000: { _id: "sw5e14ig00000000", type: "ItemGrant", level: 1, title: "Features", configuration: { items: [] }, value: {} },
				[SUBCLASS_ADV_ID]: { _id: SUBCLASS_ADV_ID, type: "Subclass", level: 0, title: "Berserker Approaches", configuration: {}, value: subclassValue, ...extra }
			}
		},
		_stats: current()
	};
}

await check("dnd5e's empty subclass selection {document: null, uuid: null} is already normalized", async () => {
	harness();
	const item = storedClass({ document: null, uuid: null });
	const before = structuredClone(item);
	const flags = { persistSourceMigration: false };
	const update = migration.migrateItemData(structuredClone(item), {}, flags);
	assert.equal(update["system.advancement"], undefined, "no advancement rewrite");
	assert.deepEqual(update, {});
	assert.equal(flags.persistSourceMigration, false);
	assert.deepEqual(item, before);
});

await check("an empty subclass value {} is already normalized", async () => {
	harness();
	const update = migration.migrateItemData(storedClass({}), {}, { persistSourceMigration: false });
	assert.deepEqual(update, {});
});

await check("a valid subclass selection and its current UUID are kept", async () => {
	harness();
	// Archetypes live in the character-classes pack; an `archetypes` pack UUID is legacy and is remapped.
	for ( const value of [
		{ document: "subclassItem0001", uuid: "Compendium.sw5e-module.character-classes.Item.abcdefghijklmnop" },
		{ document: "subclassItem0001", uuid: null },
		{ document: null, uuid: "Compendium.sw5e-module.character-classes.Item.abcdefghijklmnop" }
	] ) {
		const update = migration.migrateItemData(storedClass(value), {}, { persistSourceMigration: false });
		assert.deepEqual(update, {}, JSON.stringify(value));
	}
});

await check("a selection with a legacy sw5e UUID is still normalized and keeps its document", async () => {
	harness();
	const update = migration.migrateItemData(storedClass({ document: "subclassItem0001", uuid: "Compendium.sw5e.archetypes.Item.abcdefghijklmnop" }), {}, { persistSourceMigration: false });
	const entry = advancementEntries(update).find(adv => adv._id === SUBCLASS_ADV_ID);
	assert.equal(entry.value.document, "subclassItem0001");
	assert.match(entry.value.uuid, /^Compendium\.sw5e-module\./);
});

await check("legacy ItemChoice archetype advancement still converts, then converges once dnd5e stores it", async () => {
	harness();
	const legacy = storedClass(null);
	legacy.system.advancement = [
		{ _id: "sw5e14ig00000000", type: "ItemGrant", level: 1, title: "Features", configuration: { items: [] }, value: {} },
		{ _id: SUBCLASS_ADV_ID, type: "ItemChoice", title: "Berserker Approaches", configuration: { type: "archetype", pool: [] }, value: { added: {}, replaced: {} } }
	];
	const first = migration.migrateItemData(structuredClone(legacy), {}, { persistSourceMigration: false });
	const converted = advancementEntries(first).find(adv => adv._id === SUBCLASS_ADV_ID);
	assert.equal(converted.type, "Subclass");
	assert.deepEqual(converted.configuration, {});
	assert.deepEqual(converted.value, {});
	// dnd5e's SubclassValueData stores the empty selection with its field defaults.
	const stored = storedClass({ document: null, uuid: null });
	stored.system.advancement[SUBCLASS_ADV_ID].title = converted.title;
	const second = migration.migrateItemData(stored, {}, { persistSourceMigration: false });
	assert.deepEqual(second, {});
});

await check("a legacy ItemChoice selection still converts to the selected subclass", async () => {
	harness();
	const legacy = storedClass(null);
	legacy.system.advancement = [{
		_id: SUBCLASS_ADV_ID, type: "ItemChoice", configuration: { type: "archetype" },
		value: { added: { 3: { subclassItem0001: "Compendium.sw5e.archetypes.Item.abcdefghijklmnop" } }, replaced: {} }
	}];
	const update = migration.migrateItemData(legacy, {}, { persistSourceMigration: false });
	const converted = advancementEntries(update).find(adv => adv._id === SUBCLASS_ADV_ID);
	assert.equal(converted.type, "Subclass");
	assert.equal(converted.value.document, "subclassItem0001");
	assert.match(converted.value.uuid, /^Compendium\.sw5e-module\./);
});

await check("a Subclass value still holding legacy ItemChoice keys is still cleared", async () => {
	harness();
	const update = migration.migrateItemData(storedClass({ added: {}, replaced: {} }), {}, { persistSourceMigration: false });
	const entry = advancementEntries(update).find(adv => adv._id === SUBCLASS_ADV_ID);
	assert.deepEqual(entry.value, {});
});

await check("custom data on an unselected Subclass advancement is left alone", async () => {
	harness();
	const item = storedClass({ document: null, uuid: null }, { hint: "Pick at level 3", flags: { "custom-module": { note: 1 } } });
	const update = migration.migrateItemData(structuredClone(item), {}, { persistSourceMigration: false });
	assert.deepEqual(update, {});
});

await check("an actor whose class has an unselected archetype gets no update", async () => {
	harness();
	const actor = {
		_id: "IYM0etHke3MUWs53",
		name: "Denac",
		type: "character",
		img: "icons/svg/mystery-man.svg",
		prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } },
		system: {},
		_stats: current(),
		items: [storedClass({ document: null, uuid: null })],
		effects: []
	};
	const flags = { persistSourceMigration: false };
	const update = migration.migrateActorData(structuredClone(actor), {}, flags);
	assert.deepEqual(update, {});
	assert.equal(flags.persistSourceMigration, false);
});

console.log(`\n${passed} passed, ${failed} failed`);
if ( failed ) process.exit(1);
