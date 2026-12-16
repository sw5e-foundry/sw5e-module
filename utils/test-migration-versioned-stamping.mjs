#!/usr/bin/env node
/**
 * PLAN-02: a versioned package migrates once and stamps the world.
 *
 * Each scenario runs two GM loads against a versioned module (2.0.5, world stamp 1.4.2).
 * Legitimate play states (damaged hull, disabled or customised Auto-Thrusters,
 * duplicate items) must not stop the stamp; real migration failures must.
 */
import assert from "node:assert/strict";
import {
	installMigrationTestHarness,
	resetMigrationTestHarness,
	createMockActor,
	formatLocalization
} from "./test-migration-foundry-harness.mjs";
import {
	AUTO_THRUSTERS_CANONICAL_EFFECT_ID,
	AUTO_THRUSTERS_V14_TARGET,
	AUTO_THRUSTERS_V14_FORMULA
} from "../scripts/auto-thrusters-remediation.mjs";
import {
	BWING_ACTOR_COMPENDIUM_PROVENANCE,
	BWING_AUTO_THRUSTERS_ITEM_ID,
	BWING_SIZE_ITEM_ID,
	BWING_SIZE_ITEM_PROVENANCE
} from "../scripts/bwing-resource-remediation.mjs";
import * as migration from "../scripts/migration.mjs";

const VERSION = "2.0.5";
const OLD_STAMP = "1.4.2";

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
	}
}

const CORRECTED_CHANGE = Object.freeze({
	key: AUTO_THRUSTERS_V14_TARGET,
	type: "add",
	value: AUTO_THRUSTERS_V14_FORMULA,
	priority: 20,
	phase: "initial"
});
const LEGACY_CHANGE = Object.freeze({ key: "system.abilities.dex.save", value: "((@str.mod)/2)", mode: 2, priority: 20 });
const CANONICAL_HP = Object.freeze({ value: 44, max: 44, temp: 75, tempmax: 75 });

function autoThrustersItem(id, effectPatch={}) {
	return {
		_id: id,
		name: "Auto-Thrusters",
		type: "feat",
		system: { description: { value: "", chat: "" } },
		_stats: { compendiumSource: "Compendium.sw5e-module.starships.Ps2LiBeSQQAi57Kf" },
		effects: [{
			_id: AUTO_THRUSTERS_CANONICAL_EFFECT_ID,
			name: "Auto-Thrusters",
			transfer: true,
			disabled: false,
			origin: null,
			system: { changes: [{ ...CORRECTED_CHANGE }] },
			...effectPatch
		}]
	};
}

function ship(id, { hp=CANONICAL_HP, bwing=false, effect={}, extraItems=[], effects=[] }={}) {
	return {
		_id: id,
		name: `Ship ${id}`,
		type: "vehicle",
		flags: { sw5e: { legacyStarshipActor: { type: "starship", system: { attributes: { hp: { ...hp } } } } } },
		_stats: bwing ? { compendiumSource: BWING_ACTOR_COMPENDIUM_PROVENANCE } : {},
		system: { attributes: { hp: { ...hp } } },
		effects,
		items: [
			...(bwing ? [{
				_id: BWING_SIZE_ITEM_ID,
				name: "Small Starship",
				type: "feat",
				system: { description: { value: "", chat: "" } },
				_stats: { compendiumSource: BWING_SIZE_ITEM_PROVENANCE },
				flags: { sw5e: { legacyStarshipSize: { size: "sm", tier: 3, hullDice: "d6", shldDice: "d6" } } }
			}] : []),
			autoThrustersItem(bwing ? BWING_AUTO_THRUSTERS_ITEM_ID : "autoThrusters001", effect),
			...extraItems
		]
	};
}

function ordinaryActor(id="OrdinaryNpc000001") {
	return {
		_id: id,
		name: "Ordinary NPC",
		type: "npc",
		img: "icons/svg/mystery-man.svg",
		prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } },
		system: {},
		items: [{ _id: `${id}Feat`, name: "Feat", type: "feat", system: { description: { value: "", chat: "" } } }],
		effects: []
	};
}

function install(actors, extra={}) {
	return installMigrationTestHarness({
		moduleVersion: VERSION,
		needsMigrationVersion: "2.0.0",
		moduleMigrationVersion: OLD_STAMP,
		actors: actors.map(actor => (actor?.update ? actor : createMockActor(actor))),
		...extra
	});
}

function captureSummaries() {
	const records = [];
	const originals = {};
	for ( const level of ["info", "log", "warn", "error"] ) {
		originals[level] = console[level];
		console[level] = (...args) => {
			if ( args[0] === "SW5E MODULE | Migration summary" ) records.push({ level, data: args[1] });
			else if ( level === "error" ) originals[level](...args);
		};
	}
	return { records, restore() { Object.assign(console, originals); } };
}

async function load(env) {
	const needs = migration.needsMigration();
	let thrown = null;
	const capture = captureSummaries();
	try {
		if ( needs ) await migration.migrateWorld();
	} catch (err) {
		thrown = err;
	} finally {
		capture.restore();
	}
	return {
		needs,
		thrown,
		run: needs ? migration.getLastMigrationRun() : null,
		stamp: env.settingsStore["sw5e-module.moduleMigrationVersion"],
		summaries: capture.records
	};
}

function notices(env, type) {
	return env.notifications.filter(n => n.type === type).map(n => n.message);
}

async function assertStampsOnceThenSkips(actors, { review=0 }={}) {
	const env = install(actors);
	const first = await load(env);
	assert.equal(first.needs, true, "load 1 migrates");
	assert.equal(first.thrown, null, first.thrown?.message);
	assert.equal(first.run.summary.completionState, "completed");
	assert.equal(first.run.summary.stampPersisted, true);
	assert.equal(first.stamp, VERSION, "load 1 stamps the package version");
	assert.equal(first.summaries.length, 1, "one migration summary record");
	assert.equal(first.summaries[0].data.completionState, "completed");
	assert.equal(first.summaries[0].data.needsReview.length, review);
	if ( review ) {
		const expected = formatLocalization("MIGRATION.sw5eCompleteNeedsReview", { version: VERSION, count: review });
		assert.ok(notices(env, "warn").includes(expected), `needs-review notice: ${JSON.stringify(env.notifications)}`);
		assert.equal(notices(env, "info").includes(formatLocalization("MIGRATION.sw5eCompleteSuccess", { version: VERSION })), false);
	} else {
		assert.ok(notices(env, "info").includes(formatLocalization("MIGRATION.sw5eCompleteSuccess", { version: VERSION })));
		assert.deepEqual(notices(env, "warn"), []);
	}
	assert.deepEqual(notices(env, "error"), []);
	const second = await load(env);
	assert.equal(second.needs, false, "load 2 is skipped");
	assert.equal(second.stamp, VERSION);
	return first;
}

async function assertDoesNotStamp(actors, { hooks=null, extra={}, state, notice } = {}) {
	const env = install(actors, extra);
	if ( hooks ) globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = hooks;
	const first = await load(env);
	assert.equal(first.needs, true);
	assert.equal(first.run.summary.completionState, state);
	assert.notEqual(first.run.summary.stampPersisted, true);
	assert.equal(first.stamp, OLD_STAMP, "stamp not advanced");
	assert.equal(first.summaries.length, 1, "one migration summary record on this exit");
	assert.equal(first.summaries[0].data.completionState, state);
	if ( notice ) assert.ok(env.notifications.some(n => notice(n)), `expected notice: ${JSON.stringify(env.notifications)}`);
	globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = {};
	assert.equal(migration.needsMigration(), true, "retried on the next load");
	return first;
}

await check("every PLAN-02 notice key exists in en.json", async () => {
	for ( const key of [
		"MIGRATION.sw5eBlockedCause", "MIGRATION.sw5eCauseBarrier", "MIGRATION.sw5eCausePack",
		"MIGRATION.sw5eCauseRemediationCheck", "MIGRATION.sw5eCauseUnexpandedInput", "MIGRATION.sw5eCauseStamp",
		"MIGRATION.sw5eCauseUnexpected", "MIGRATION.sw5eCompleteNeedsReview", "MIGRATION.sw5eCompleteNeedsReviewDevelopment",
		"MIGRATION.sw5eCompleteWithStarshipErrors", "MIGRATION.sw5eCompleteWithMixedErrors",
		"MIGRATION.sw5eToolsLastRunDetails", "MIGRATION.sw5eToolsNoCauses", "MIGRATION.sw5eToolsRowFailed",
		"MIGRATION.sw5eToolsRowNeedsReview", "MIGRATION.sw5eToolsCompletedSteps"
	] ) {
		const text = formatLocalization(key, { version: VERSION, count: 1, documents: 1, starships: 1, pack: "p", phase: "x", cause: "c" });
		assert.notEqual(text, key, `${key} missing`);
		assert.equal(/\{\w+\}/.test(text), false, `${key} has an unresolved placeholder`);
	}
});

// ---- Scenarios that must stamp on load 1 and skip load 2 ----

await check("clean world stamps once", async () => {
	await assertStampsOnceThenSkips([ordinaryActor()]);
});

await check("B-Wing damaged in play stamps once, with no warning", async () => {
	const first = await assertStampsOnceThenSkips([ship("bwingDamaged0001", { bwing: true, hp: { value: 20, max: 44, temp: 10, tempmax: 75 } })]);
	assert.equal(first.run.summary.bwingResources.notApplicable, 1);
});

await check("disabled, already-corrected Auto-Thrusters stamps once, with no warning", async () => {
	const first = await assertStampsOnceThenSkips([ship("thrustersOff0001", { effect: { disabled: true } })]);
	assert.equal(first.run.summary.autoThrusters.alreadyCorrect, 1);
});

await check("customised Auto-Thrusters stamps once and warns that one starship needs review", async () => {
	const first = await assertStampsOnceThenSkips(
		[ship("thrustersMod0001", { effect: { system: { changes: [{ ...CORRECTED_CHANGE, value: "+2" }] } } })],
		{ review: 1 }
	);
	const row = first.summaries[0].data.needsReview[0];
	assert.equal(row.documentId, "thrustersMod0001");
	assert.equal(row.classification, "USER_MODIFIED");
});

await check("duplicate Auto-Thrusters items stamp once and warn that one starship needs review", async () => {
	const duplicate = autoThrustersItem("autoThrusters002");
	const first = await assertStampsOnceThenSkips([ship("thrustersDup0001", { extraItems: [duplicate] })], { review: 1 });
	assert.equal(first.summaries[0].data.needsReview[0].reason, "multiple-auto-thrusters-items");
});

await check("a legacy Auto-Thrusters ship is repaired and the world stamps once", async () => {
	const legacy = ship("thrustersOld0001", {
		effect: { system: undefined, changes: [{ ...LEGACY_CHANGE }] }
	});
	const first = await assertStampsOnceThenSkips([legacy]);
	assert.equal(first.run.summary.autoThrusters.updatedVerified, 1);
});

await check("the needs-review notice is shown only after the stamp is read back", async () => {
	const env = install([ship("thrustersMod0002", { effect: { system: { changes: [{ ...CORRECTED_CHANGE, value: "+2" }] } } })], {
		throwOnSettingsSet: new Error("settings write refused")
	});
	const first = await load(env);
	assert.ok(first.thrown);
	assert.equal(first.run.summary.completionState, "blocked");
	assert.equal(first.stamp, OLD_STAMP);
	assert.equal(env.notifications.some(n => n.message === formatLocalization("MIGRATION.sw5eCompleteNeedsReview", { version: VERSION, count: 1 })), false);
	const blocked = formatLocalization("MIGRATION.sw5eBlockedCause", {
		version: VERSION,
		cause: formatLocalization("MIGRATION.sw5eCauseStamp")
	});
	assert.ok(notices(env, "error").includes(blocked), JSON.stringify(env.notifications));
	assert.equal(first.summaries.length, 1);
	assert.equal(first.summaries[0].data.completionState, "blocked");
	assert.equal(first.summaries[0].data.cause, "stamp");
});

// ---- Real migration failures must not stamp ----

function sw5eStatsActor(id) {
	const source = ordinaryActor(id);
	source._stats = { systemId: "sw5e", systemVersion: "1.0.0" };
	source.effects = [{ _id: `${id}Fx`.slice(0, 16), name: "Effect", changes: [], disabled: false, transfer: false }];
	return source;
}

await check("a document write failure does not stamp", async () => {
	const first = await assertDoesNotStamp([sw5eStatsActor("WriteFailActor001")], {
		hooks: { failUpdateDocumentId: "WriteFailActor001", error: new Error("write refused") },
		state: "completed-with-errors",
		notice: n => n.type === "warn" && n.message === formatLocalization("MIGRATION.sw5eCompleteWithErrors", { version: VERSION, count: 1 })
	});
	assert.equal(first.summaries[0].data.failed.some(row => row.documentId === "WriteFailActor001"), true);
});

await check("a PLAN-01 guard refusal does not stamp", async () => {
	const first = await assertDoesNotStamp([sw5eStatsActor("GuardRefuseActor1")], {
		hooks: { forceEmbedDropForId: "GuardRefuseActor1" },
		state: "completed-with-errors"
	});
	assert.equal(first.run.summary.collectionLossSkips, 1);
});

await check("a pack migrate() failure does not stamp and names the pack", async () => {
	const pack = {
		collection: "world.test-actors",
		documentName: "Actor",
		locked: false,
		metadata: { packageType: "world", label: "Test Actors" },
		async configure({ locked }) { this.locked = locked; },
		async migrate() { throw new Error("pack migrate exploded"); },
		async getIndex() { return []; },
		async getDocuments() { return []; }
	};
	const first = await assertDoesNotStamp([ordinaryActor()], {
		extra: { packs: [pack] },
		state: "blocked",
		notice: n => n.type === "error" && n.message === formatLocalization("MIGRATION.sw5eBlockedCause", {
			version: VERSION,
			cause: formatLocalization("MIGRATION.sw5eCausePack", { pack: "world.test-actors", phase: "collect-pack" })
		})
	});
	assert.equal(first.summaries[0].data.cause, "pack");
	assert.ok(first.summaries[0].data.packLedger.some(row => row.packId === "world.test-actors"));
});

await check("a dnd5e barrier failure does not stamp", async () => {
	const first = await assertDoesNotStamp([ordinaryActor()], {
		hooks: { forceUnexpectedAt: "dnd5e-barrier" },
		state: "blocked"
	});
	assert.ok(first.thrown);
});

await check("an Auto-Thrusters write that does not persist does not stamp", async () => {
	const legacy = createMockActor(ship("thrustersOld0002", { effect: { system: undefined, changes: [{ ...LEGACY_CHANGE }] } }));
	legacy.items.get("autoThrusters001").updateEmbeddedDocuments = async () => [];
	const first = await assertDoesNotStamp([legacy], {
		state: "blocked",
		notice: n => n.type === "error" && n.message === formatLocalization("MIGRATION.sw5eBlockedCause", {
			version: VERSION,
			cause: formatLocalization("MIGRATION.sw5eCauseRemediationCheck")
		})
	});
	assert.equal(first.summaries[0].data.failed.some(row => row.classification === "POSTCONDITION_FAILED"), true);
});

await check("a B-Wing write that does not persist does not stamp", async () => {
	const broken = createMockActor(ship("bwingBroken00001", { bwing: true, hp: { value: 38, max: 0, temp: 57, tempmax: null } }));
	const update = broken.update.bind(broken);
	broken.update = async (payload, options) => {
		if ( Object.keys(payload ?? {}).some(key => key.startsWith("system.attributes.hp")) ) return broken;
		return update(payload, options);
	};
	const first = await assertDoesNotStamp([broken], { state: "blocked" });
	assert.equal(first.summaries[0].data.failed.some(row => row.classification === "RESOURCE_POSTCONDITION_FAILED"), true);
});

await check("a partial Auto-Thrusters repair does not stamp and is reported as a starship failure", async () => {
	const legacy = createMockActor(ship("thrustersOld0003", {
		effect: { system: undefined, changes: [{ ...LEGACY_CHANGE }] },
		effects: [{
			_id: "9hTss8Gebtw4efXl",
			name: "Auto-Thrusters",
			transfer: false,
			origin: "Actor.Y0Vf2Yi6pPQjliD1.Item.autoThrusters001",
			changes: [{ ...LEGACY_CHANGE }]
		}]
	}));
	legacy.deleteEmbeddedDocuments = async () => { throw new Error("delete refused"); };
	const first = await assertDoesNotStamp([legacy], {
		state: "completed-with-errors",
		notice: n => n.type === "warn" && n.message === formatLocalization("MIGRATION.sw5eCompleteWithStarshipErrors", { version: VERSION, count: 1 })
	});
	const row = first.summaries[0].data.failed.find(entry => entry.classification === "PARTIAL");
	assert.ok(row);
	assert.deepEqual(row.completedSteps, ["embedded-effect-update"]);
});

console.log(`\n${passed} passed, ${failed} failed`);
if ( failed ) process.exit(1);
