#!/usr/bin/env node
/**
 * F-SET-1: world settings are read by key through Foundry 14's WorldSettings#getSetting.
 *
 * game.settings.storage.get("world") is a WorldCollection keyed by Setting document _id
 * (client/documents/collections/world-settings.mjs). A "namespace.key" string passed to get() finds nothing,
 * which made the legacy `sw5e` namespace fallback of getModuleSettingValue unreachable.
 *
 * Part A checks the resolution contract of getModuleSettingValue against stand-ins that follow
 * WorldSettings and ClientSettings#get (client/helpers/client-settings.mjs). Part B checks migration
 * eligibility with the migration harness, whose world storage is modelled the same way.
 */
import assert from "node:assert/strict";
import {
	createMockActor,
	createMockWorldSettings,
	installMigrationTestHarness,
	resetMigrationTestHarness
} from "./test-migration-foundry-harness.mjs";
import { getModuleSettingValue, hasStoredWorldSetting } from "../scripts/module-support.mjs";
import { getLastMigrationRun, migrateWorld, needsMigration } from "../scripts/migration.mjs";

let passed = 0;
const failures = [];
async function check(name, fn) {
	try {
		await fn();
		passed += 1;
		console.log(`ok - ${name}`);
	} catch (err) {
		failures.push(name);
		console.log(`not ok - ${name}\n  ${err.message.split("\n").join("\n  ")}`);
	} finally {
		resetMigrationTestHarness();
	}
}

const KEY = "moduleMigrationVersion";
const CURRENT = `sw5e-module.${KEY}`;
const LEGACY = `sw5e.${KEY}`;

/**
 * Install game.settings with world storage and ClientSettings#get for world-scope settings:
 * an unregistered id throws, a stored Setting (user null) gives its value, otherwise the registered default.
 * @param {object} options
 * @param {Array<{key: string, value: any, user?: string|null}>} [options.records]  Stored Setting documents.
 * @param {Record<string, any>} [options.registered]                              Registered ids and defaults.
 */
function installSettings({ records=[], registered={ [CURRENT]: "", [LEGACY]: "" } }={}) {
	const world = createMockWorldSettings(() => records);
	globalThis.game = {
		settings: {
			storage: { get(scope) { return scope === "world" ? world : undefined; } },
			get(namespace, key) {
				const id = `${namespace}.${key}`;
				if ( !Object.hasOwn(registered, id) ) throw new Error(`"${id}" is not a registered game setting`);
				const doc = world.getSetting(id, null);
				return doc ? doc.value : registered[id];
			}
		}
	};
	return world;
}

// ---- Part A: resolution contract ----

await check("A0. the stand-in rejects namespace-qualified keys through Collection.get, like Foundry 14", () => {
	const world = installSettings({ records: [{ key: LEGACY, value: "1.2.4" }] });
	assert.equal(world.get(LEGACY), undefined);
	assert.equal(world.getSetting(LEGACY).value, "1.2.4");
});

await check("A1. current namespace only: the stored current value", () => {
	installSettings({ records: [{ key: CURRENT, value: "2.0.5" }] });
	assert.equal(hasStoredWorldSetting("sw5e-module", KEY), true);
	assert.equal(getModuleSettingValue(KEY, ""), "2.0.5");
});

await check("A2. legacy namespace only, registered: the stored legacy value", () => {
	installSettings({ records: [{ key: LEGACY, value: "1.2.4" }] });
	assert.equal(hasStoredWorldSetting("sw5e", KEY), true);
	assert.equal(hasStoredWorldSetting("sw5e-module", KEY), false);
	assert.equal(getModuleSettingValue(KEY, ""), "1.2.4");
});

await check("A3. legacy namespace only, unregistered there: the stored document value", () => {
	installSettings({
		records: [{ key: "sw5e.chassisRulesMode", value: "strict" }],
		registered: { "sw5e-module.chassisRulesMode": "guided" }
	});
	assert.equal(getModuleSettingValue("chassisRulesMode", "guided"), "strict");
});

await check("A4. both namespaces stored: the current namespace wins", () => {
	installSettings({ records: [{ key: LEGACY, value: "1.2.4" }, { key: CURRENT, value: "2.0.5" }] });
	assert.equal(getModuleSettingValue(KEY, ""), "2.0.5");
});

await check("A5. neither stored, registered: the current namespace's registered default", () => {
	installSettings({ registered: { "sw5e-module.spaceStationVariant": false } });
	assert.equal(getModuleSettingValue("spaceStationVariant", true), false);
	installSettings();
	assert.equal(getModuleSettingValue(KEY, "fallback"), "");
});

await check("A6. neither stored, unregistered: the caller's fallback", () => {
	installSettings({ registered: {} });
	assert.equal(getModuleSettingValue("notRegistered", "fallback"), "fallback");
});

await check("A7. stored false, 0 and \"\" are returned as stored, in either namespace", () => {
	for ( const value of [false, 0, ""] ) {
		installSettings({
			records: [{ key: "sw5e-module.flag", value }, { key: "sw5e.flag", value: "legacy" }],
			registered: { "sw5e-module.flag": "default", "sw5e.flag": "default" }
		});
		assert.equal(getModuleSettingValue("flag", "fallback"), value, `current ${JSON.stringify(value)}`);
		installSettings({
			records: [{ key: "sw5e.flag", value }],
			registered: { "sw5e-module.flag": "default", "sw5e.flag": "default" }
		});
		assert.equal(getModuleSettingValue("flag", "fallback"), value, `legacy registered ${JSON.stringify(value)}`);
		installSettings({ records: [{ key: "sw5e.flag", value }], registered: { "sw5e-module.flag": "default" } });
		assert.equal(getModuleSettingValue("flag", "fallback"), value, `legacy unregistered ${JSON.stringify(value)}`);
	}
	installSettings({ records: [{ key: CURRENT, value: "" }, { key: LEGACY, value: "1.2.4" }] });
	assert.equal(getModuleSettingValue(KEY, "fallback"), "", "a stored current \"\" still wins over the legacy stamp");
});

await check("A8. a user-scoped Setting with the same key is not the world value", () => {
	installSettings({ records: [{ key: LEGACY, value: "9.9.9", user: "User000000000001" }] });
	assert.equal(hasStoredWorldSetting("sw5e", KEY), false);
	assert.equal(getModuleSettingValue(KEY, "fallback"), "");
});

// The unregistered-legacy branch (A3) returns the stored value as it is; it has never cloned.
await check("A9. values read through game.settings.get are copies, in either namespace", () => {
	for ( const namespace of ["sw5e-module", "sw5e"] ) {
		const stored = { enabled: ["a"] };
		installSettings({
			records: [{ key: `${namespace}.rates`, value: stored }],
			registered: { "sw5e-module.rates": {}, "sw5e.rates": {} }
		});
		const value = getModuleSettingValue("rates", {});
		assert.deepEqual(value, stored, namespace);
		assert.notEqual(value, stored, namespace);
		value.enabled.push("b");
		assert.deepEqual(stored, { enabled: ["a"] }, namespace);
	}
});

await check("A10. a stored null under an unregistered legacy key gives the caller's fallback", () => {
	installSettings({ records: [{ key: "sw5e.flag", value: null }], registered: { "sw5e-module.flag": "default" } });
	assert.equal(getModuleSettingValue("flag", "fallback"), "fallback");
});

await check("A11. without world storage or getSetting, the registered default is read", () => {
	installSettings({ records: [{ key: LEGACY, value: "1.2.4" }] });
	const settings = globalThis.game.settings;
	settings.storage = { get() { return { get() { return undefined; } }; } };
	assert.equal(hasStoredWorldSetting("sw5e", KEY), false);
	assert.equal(getModuleSettingValue(KEY, "fallback"), "");
	settings.storage = undefined;
	assert.equal(getModuleSettingValue(KEY, "fallback"), "");
});

// ---- Part B: migration eligibility (threshold 2.0.0) ----

function ordinaryActor(id="OrdinaryNpc000001") {
	return createMockActor({
		_id: id,
		name: "Ordinary NPC",
		type: "npc",
		img: "icons/svg/mystery-man.svg",
		prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } },
		system: {},
		items: [{ _id: `${id}Feat`, name: "Feat", type: "feat", system: { description: { value: "", chat: "" } } }],
		effects: []
	});
}

function install({ actors=[ordinaryActor()], ...options }={}) {
	return installMigrationTestHarness({
		moduleVersion: "2.0.5",
		needsMigrationVersion: "2.0.0",
		compatibleMigrationVersion: "0",
		actors,
		...options
	});
}

const tooOld = env => env.notifications.filter(n => n.type === "error" && n.message === "MIGRATION.sw5eVersionTooOldWarning");

await check("B1. legacy-only 1.2.4 is read as the world version and still needs migration", () => {
	install({ legacyModuleMigrationVersion: "1.2.4" });
	assert.equal(getModuleSettingValue(KEY, ""), "1.2.4");
	assert.equal(needsMigration(), true);
});

await check("B1b. legacy-only 1.2.4 with the #{VERSION}# placeholder still needs migration (fixture c shape)", () => {
	install({ moduleVersion: "#{VERSION}#", legacyModuleMigrationVersion: "1.2.4" });
	assert.equal(needsMigration(), true);
});

await check("B2. legacy-only stamp at the threshold (2.0.0) is already current", () => {
	install({ legacyModuleMigrationVersion: "2.0.0" });
	assert.equal(needsMigration(), false);
});

await check("B3. legacy-only stamp above the threshold (2.0.5) is already current", () => {
	install({ legacyModuleMigrationVersion: "2.0.5" });
	assert.equal(needsMigration(), false);
});

await check("B4. current 2.0.5 wins over legacy 1.2.4: not needed (fixture d shape)", () => {
	install({ moduleMigrationVersion: "2.0.5", legacyModuleMigrationVersion: "1.2.4" });
	assert.equal(getModuleSettingValue(KEY, ""), "2.0.5");
	assert.equal(needsMigration(), false);
});

await check("B5. current 1.4.2 wins over legacy 2.0.5: needed", () => {
	install({ moduleMigrationVersion: "1.4.2", legacyModuleMigrationVersion: "2.0.5" });
	assert.equal(needsMigration(), true);
});

await check("B6a. a legacy-only stamp below compatibleMigrationVersion shows the too-old warning", () => {
	const env = install({ compatibleMigrationVersion: "1.0.0", legacyModuleMigrationVersion: "0.9.0" });
	assert.equal(needsMigration(), true);
	assert.equal(tooOld(env).length, 1);
});

await check("B6b. a current stamp below compatibleMigrationVersion still shows the too-old warning", () => {
	const env = install({ compatibleMigrationVersion: "1.0.0", moduleMigrationVersion: "0.9.0" });
	assert.equal(needsMigration(), true);
	assert.equal(tooOld(env).length, 1);
});

await check("B6c. no stored stamp gives no too-old warning", () => {
	const env = install({ compatibleMigrationVersion: "1.0.0" });
	assert.equal(needsMigration(), true);
	assert.equal(tooOld(env).length, 0);
});

await check("B7a. empty, unstamped world with a versioned module: stamped without migrating", () => {
	const env = install({ actors: [] });
	assert.equal(needsMigration(), false);
	assert.equal(env.settingsStore[CURRENT], "2.0.5");
});

await check("B7b. empty, unstamped world with the #{VERSION}# placeholder: nothing is written", () => {
	const env = install({ actors: [], moduleVersion: "#{VERSION}#" });
	assert.equal(needsMigration(), false);
	assert.equal(Object.hasOwn(env.settingsStore, CURRENT), false);
});

await check("B7c. empty world with a legacy-only stamp below the threshold is migrated, not stamped", () => {
	const env = install({ actors: [], legacyModuleMigrationVersion: "1.2.4" });
	assert.equal(needsMigration(), true);
	assert.equal(Object.hasOwn(env.settingsStore, CURRENT), false);
	assert.equal(env.settingsStore[LEGACY], "1.2.4");
});

await check("B7d. empty world with a stored current \"\" and a legacy 1.2.4: the stored current value wins", () => {
	const env = install({ actors: [], legacyModuleMigrationVersion: "1.2.4" });
	env.settingsStore[CURRENT] = "";
	assert.equal(needsMigration(), false);
	assert.equal(env.settingsStore[CURRENT], "2.0.5");
	assert.equal(env.settingsStore[LEGACY], "1.2.4");
});

await check("B8. a versioned run on a legacy-only 1.2.4 world stamps only the current namespace; load 2 skips", async () => {
	const env = install({ legacyModuleMigrationVersion: "1.2.4" });
	assert.equal(needsMigration(), true);
	const originals = { info: console.info, log: console.log, warn: console.warn };
	console.info = console.log = console.warn = () => {};
	try {
		await migrateWorld();
	} finally {
		Object.assign(console, originals);
	}
	assert.equal(getLastMigrationRun().summary.completionState, "completed");
	assert.equal(env.settingsStore[CURRENT], "2.0.5");
	assert.equal(env.settingsStore[LEGACY], "1.2.4");
	assert.equal(needsMigration(), false);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if ( failures.length ) {
	console.log(`failed: ${failures.join("; ")}`);
	process.exit(1);
}
