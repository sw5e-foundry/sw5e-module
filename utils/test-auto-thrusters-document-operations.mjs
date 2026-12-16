#!/usr/bin/env node
import assert from "node:assert/strict";
import {
	AUTO_THRUSTERS_CANONICAL_EFFECT_ID,
	AUTO_THRUSTERS_V14_TARGET,
	AUTO_THRUSTERS_V14_FORMULA,
	executeAutoThrustersRemediation
} from "../scripts/auto-thrusters-remediation.mjs";
import {
	createMigrationRunState,
	recordAutoThrustersRemediationResult,
	hasBlockingMigrationOutcome,
	hasContinuableActorLevelErrors
} from "../scripts/migration-identity.mjs";
import {
	installMigrationTestHarness,
	resetMigrationTestHarness,
	createMockActor
} from "./test-migration-foundry-harness.mjs";

let passed = 0;
async function check(name, fn) {
	await fn();
	passed += 1;
	console.log(`ok - ${name}`);
}

function legacyActor() {
	return {
		_id: "LRB3mTAKyvKVAV3Z",
		name: "A/SF-01 B-wing starfighter",
		type: "vehicle",
		flags: { sw5e: { legacyStarshipActor: { type: "starship" } } },
		effects: [{
			_id: "9hTss8Gebtw4efXl",
			name: "Auto-Thrusters",
			transfer: false,
			origin: "Actor.Y0Vf2Yi6pPQjliD1.Item.bYUvLvm9ant0G9t7",
			changes: [{
				key: "system.abilities.dex.save",
				value: "((@str.mod)/2)",
				mode: 2,
				priority: 20
			}]
		}],
		items: [{
			_id: "bYUvLvm9ant0G9t7",
			name: "Auto-Thrusters",
			type: "feat",
			system: { description: { value: "", chat: "" } },
			_stats: { compendiumSource: "Compendium.sw5e-module.starships.Ps2LiBeSQQAi57Kf" },
			effects: [{
				_id: AUTO_THRUSTERS_CANONICAL_EFFECT_ID,
				name: "Auto-Thrusters",
				transfer: true,
				origin: null,
				changes: [{
					key: "system.abilities.dex.save",
					value: "((@str.mod)/2)",
					mode: 2,
					priority: 20
				}]
			}]
		}]
	};
}

await check("document operations update embedded effect before deleting actor snapshot", async () => {
	installMigrationTestHarness({ actors: [createMockActor(legacyActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "UPDATED_VERIFIED");
	assert.equal(result.updateRequested, true);
	assert.equal(result.updateSucceeded, true);
	assert.equal(result.deleteRequested, true);
	assert.equal(result.deleteSucceeded, true);
	const item = game.actors.get("LRB3mTAKyvKVAV3Z").items.get("bYUvLvm9ant0G9t7");
	const effect = item.effects.get(AUTO_THRUSTERS_CANONICAL_EFFECT_ID);
	assert.equal(effect.system.changes[0].key, AUTO_THRUSTERS_V14_TARGET);
	assert.equal(game.actors.get("LRB3mTAKyvKVAV3Z").effects.has("9hTss8Gebtw4efXl"), false);
	// PLAN-02: the postcondition checks persisted fields, not the active-contribution count.
	assert.deepEqual(result.completedSteps, ["embedded-effect-update", "snapshot-delete"]);
	resetMigrationTestHarness();
});

await check("second document-operation pass is idempotent", async () => {
	installMigrationTestHarness({ actors: [createMockActor(legacyActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	await executeAutoThrustersRemediation(actor);
	const second = await executeAutoThrustersRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(second.classification, "ALREADY_CORRECT");
	assert.equal(second.updateRequested, false);
	assert.equal(second.deleteRequested, false);
	resetMigrationTestHarness();
});

// PLAN-02 C1: outcome classes. Play state is not a migration failure.

const CORRECTED_CHANGE = Object.freeze({
	key: AUTO_THRUSTERS_V14_TARGET,
	type: "add",
	value: AUTO_THRUSTERS_V14_FORMULA,
	priority: 20,
	phase: "initial"
});
const CUSTOM_CHANGE = Object.freeze({ key: "system.attributes.movement.fly", type: "add", value: "50", priority: 20, phase: "initial" });

function correctedActor(effectPatch={}) {
	const source = legacyActor();
	source.effects = [];
	source.items[0].effects = [{
		_id: AUTO_THRUSTERS_CANONICAL_EFFECT_ID,
		name: "Auto-Thrusters",
		transfer: true,
		disabled: false,
		origin: null,
		system: { changes: [{ ...CORRECTED_CHANGE }] },
		...effectPatch
	}];
	return source;
}

function trackWrites(actor) {
	const writes = [];
	const item = actor.items.get("bYUvLvm9ant0G9t7");
	const updateEffects = item.updateEmbeddedDocuments;
	item.updateEmbeddedDocuments = async (...args) => { writes.push(["update", args[1]]); return updateEffects(...args); };
	const deleteEffects = actor.deleteEmbeddedDocuments;
	actor.deleteEmbeddedDocuments = async (...args) => { writes.push(["delete", args[1]]); return deleteEffects(...args); };
	return writes;
}

function runWith(result) {
	const run = createMigrationRunState();
	recordAutoThrustersRemediationResult(run, result);
	return run;
}

await check("a disabled, already-corrected effect is ALREADY_CORRECT with no write and no postcondition", async () => {
	installMigrationTestHarness({ actors: [createMockActor(correctedActor({ disabled: true }))] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	const writes = trackWrites(actor);
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "ALREADY_CORRECT");
	assert.equal(result.error, null);
	assert.deepEqual(writes, []);
	const run = runWith(result);
	assert.equal(hasBlockingMigrationOutcome(run.summary), false);
	assert.equal(hasContinuableActorLevelErrors(run.summary), false);
	assert.equal(run.summary.autoThrusters.needsReview, 0);
	resetMigrationTestHarness();
});

await check("a suppressed, already-corrected effect (no active contribution) is ALREADY_CORRECT", async () => {
	const mock = createMockActor(correctedActor());
	mock.allApplicableEffects = () => [];
	installMigrationTestHarness({ actors: [mock] });
	const result = await executeAutoThrustersRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "ALREADY_CORRECT");
	assert.equal(result.error, null);
	resetMigrationTestHarness();
});

await check("a customised non-legacy effect is USER_MODIFIED: no write, needs review, not a failure", async () => {
	installMigrationTestHarness({ actors: [createMockActor(correctedActor({ system: { changes: [{ ...CORRECTED_CHANGE, value: "+2" }] } }))] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	const writes = trackWrites(actor);
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "USER_MODIFIED");
	assert.equal(result.needsReview, true);
	assert.deepEqual(writes, []);
	const run = runWith(result);
	assert.equal(run.summary.autoThrusters.needsReview, 1);
	assert.equal(hasBlockingMigrationOutcome(run.summary), false);
	assert.equal(hasContinuableActorLevelErrors(run.summary), false);
	resetMigrationTestHarness();
});

await check("a corrected change with transfer disabled by the GM is USER_MODIFIED, not rewritten", async () => {
	installMigrationTestHarness({ actors: [createMockActor(correctedActor({ transfer: false }))] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	const writes = trackWrites(actor);
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "USER_MODIFIED");
	assert.deepEqual(writes, []);
	resetMigrationTestHarness();
});

await check("ambiguous candidates are needs review, not continuable errors", async () => {
	const source = legacyActor();
	source.items[0].effects = [];
	installMigrationTestHarness({ actors: [createMockActor(source)] });
	const result = await executeAutoThrustersRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "AMBIGUOUS");
	assert.equal(result.needsReview, true);
	const run = runWith(result);
	assert.equal(run.summary.autoThrusters.ambiguous, 1);
	assert.equal(run.summary.autoThrusters.needsReview, 1);
	assert.equal(hasContinuableActorLevelErrors(run.summary), false);
	assert.equal(hasBlockingMigrationOutcome(run.summary), false);
	resetMigrationTestHarness();
});

await check("repair replaces only the legacy change and keeps custom changes, verified as persisted", async () => {
	const source = legacyActor();
	source.items[0].effects[0].changes.push({ key: CUSTOM_CHANGE.key, value: CUSTOM_CHANGE.value, mode: 2, priority: 20 });
	installMigrationTestHarness({ actors: [createMockActor(source)] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	const customBefore = structuredClone(actor.items.get("bYUvLvm9ant0G9t7").effects.get(AUTO_THRUSTERS_CANONICAL_EFFECT_ID).system.changes[1]);
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "UPDATED_VERIFIED", result.error ?? "");
	const changes = game.actors.get("LRB3mTAKyvKVAV3Z").items.get("bYUvLvm9ant0G9t7").effects.get(AUTO_THRUSTERS_CANONICAL_EFFECT_ID).system.changes;
	assert.equal(changes.length, 2);
	assert.equal(changes[0].key, AUTO_THRUSTERS_V14_TARGET);
	assert.equal(changes[0].value, AUTO_THRUSTERS_V14_FORMULA);
	assert.deepEqual(changes[1], customBefore);
	assert.equal(game.actors.get("LRB3mTAKyvKVAV3Z").effects.has("9hTss8Gebtw4efXl"), false);
	resetMigrationTestHarness();
});

await check("legacy change beside an existing corrected change is removed, not duplicated", async () => {
	const source = legacyActor();
	source.items[0].effects[0].changes.push({ ...CORRECTED_CHANGE });
	installMigrationTestHarness({ actors: [createMockActor(source)] });
	const result = await executeAutoThrustersRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "UPDATED_VERIFIED", result.error ?? "");
	const changes = game.actors.get("LRB3mTAKyvKVAV3Z").items.get("bYUvLvm9ant0G9t7").effects.get(AUTO_THRUSTERS_CANONICAL_EFFECT_ID).system.changes;
	assert.equal(changes.filter(change => change.key === AUTO_THRUSTERS_V14_TARGET).length, 1);
	assert.equal(changes.some(change => change.key === "system.abilities.dex.save"), false);
	resetMigrationTestHarness();
});

await check("update succeeds and snapshot delete fails: PARTIAL, a failure with the completed step", async () => {
	installMigrationTestHarness({ actors: [createMockActor(legacyActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	actor.deleteEmbeddedDocuments = async () => { throw new Error("delete refused"); };
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "PARTIAL");
	assert.equal(result.updateSucceeded, true);
	assert.equal(result.deleteSucceeded, false);
	assert.deepEqual(result.completedSteps, ["embedded-effect-update"]);
	assert.equal(result.failedStep, "snapshot-delete");
	const run = runWith(result);
	assert.equal(run.summary.autoThrusters.partial, 1);
	assert.equal(run.summary.autoThrusters.skipped, 0);
	assert.equal(hasContinuableActorLevelErrors(run.summary), true);
	resetMigrationTestHarness();
});

await check("snapshot-only delete failure stays DELETE_FAILED and continuable", async () => {
	const source = correctedActor();
	source.effects = legacyActor().effects;
	installMigrationTestHarness({ actors: [createMockActor(source)] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	actor.deleteEmbeddedDocuments = async () => { throw new Error("delete refused"); };
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "DELETE_FAILED");
	assert.equal(hasContinuableActorLevelErrors(runWith(result).summary), true);
	resetMigrationTestHarness();
});

await check("a write that does not persist fails the postcondition and blocks", async () => {
	installMigrationTestHarness({ actors: [createMockActor(legacyActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	actor.items.get("bYUvLvm9ant0G9t7").updateEmbeddedDocuments = async () => [];
	const result = await executeAutoThrustersRemediation(actor);
	assert.equal(result.classification, "POSTCONDITION_FAILED");
	assert.match(result.error, /embedded-legacy-change-remains|embedded-effect-not-corrected/);
	assert.equal(hasBlockingMigrationOutcome(runWith(result).summary), true);
	resetMigrationTestHarness();
});

await check("postcondition after a write does not depend on the active-contribution count", async () => {
	const source = legacyActor();
	source.items[0].effects[0].disabled = true;
	const mock = createMockActor(source);
	mock.allApplicableEffects = () => [];
	installMigrationTestHarness({ actors: [mock] });
	const result = await executeAutoThrustersRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "UPDATED_VERIFIED", result.error ?? "");
	resetMigrationTestHarness();
});

console.log(`\n${passed} passed`);
