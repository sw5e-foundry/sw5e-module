#!/usr/bin/env node
import assert from "node:assert/strict";
import {
	BWING_ACTOR_COMPENDIUM_PROVENANCE,
	BWING_CANONICAL_HULL,
	BWING_CANONICAL_SHIELDS,
	BWING_SIZE_ITEM_ID,
	BWING_AUTO_THRUSTERS_ITEM_ID,
	inspectBwingResourceCandidate,
	executeBwingResourceRemediation
} from "../scripts/bwing-resource-remediation.mjs";
import { AUTO_THRUSTERS_CANONICAL_EFFECT_ID } from "../scripts/auto-thrusters-remediation.mjs";
import {
	createMigrationRunState,
	recordBwingResourceRemediationResult,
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

function bwingActor(hp={ value: 38, max: 0, temp: 57, tempmax: null }) {
	return {
		_id: "LRB3mTAKyvKVAV3Z",
		name: "A/SF-01 B-wing starfighter",
		type: "vehicle",
		flags: {
			sw5e: {
				legacyStarshipActor: {
					type: "starship",
					system: { attributes: { hp: { ...hp } } }
				}
			}
		},
		_stats: { compendiumSource: BWING_ACTOR_COMPENDIUM_PROVENANCE },
		system: { attributes: { hp: { ...hp } } },
		items: [{
			_id: BWING_SIZE_ITEM_ID,
			name: "Small Starship",
			type: "feat",
			_stats: { compendiumSource: "Compendium.sw5e-module.starships.6BN8l5E8QtYt103T" },
			flags: { sw5e: { legacyStarshipSize: { size: "sm", tier: 3, hullDice: "d6", shldDice: "d6" } } }
		}, {
			_id: BWING_AUTO_THRUSTERS_ITEM_ID,
			name: "Auto-Thrusters",
			type: "feat",
			_stats: { compendiumSource: "Compendium.sw5e-module.starships.Ps2LiBeSQQAi57Kf" },
			effects: [{
				_id: AUTO_THRUSTERS_CANONICAL_EFFECT_ID,
				name: "Auto-Thrusters",
				transfer: true,
				system: { changes: [{ key: "system.abilities.dex.bonuses.save", type: "add", value: "+1", priority: 20, phase: "initial" }] }
			}]
		}],
		effects: []
	};
}

await check("exact B-Wing matcher accepts pre-dnd5e broken tuple", async () => {
	installMigrationTestHarness({ actors: [createMockActor(bwingActor())] });
	const inspection = inspectBwingResourceCandidate(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(inspection.classification, "MATCHED");
	assert.equal(inspection.needsUpdate, true);
	assert.equal(inspection.historicalTuple, "pre-dnd5e");
	resetMigrationTestHarness();
});

await check("B-Wing resource remediation restores 44/44 hull and 75/75 shields", async () => {
	installMigrationTestHarness({ actors: [createMockActor(bwingActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	const result = await executeBwingResourceRemediation(actor);
	assert.equal(result.classification, "RESOURCE_UPDATED_VERIFIED");
	const live = game.actors.get("LRB3mTAKyvKVAV3Z");
	assert.equal(Number(live.system.attributes.hp.value), BWING_CANONICAL_HULL.value);
	assert.equal(Number(live.system.attributes.hp.max), BWING_CANONICAL_HULL.max);
	assert.equal(Number(live.system.attributes.hp.temp), BWING_CANONICAL_SHIELDS.temp);
	assert.equal(Number(live.system.attributes.hp.tempmax), BWING_CANONICAL_SHIELDS.tempmax);
	resetMigrationTestHarness();
});

await check("non-B-Wing starship actors are skipped", async () => {
	const actor = bwingActor();
	delete actor._stats;
	installMigrationTestHarness({ actors: [createMockActor(actor)] });
	const result = await executeBwingResourceRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "NOT_BWING");
	resetMigrationTestHarness();
});

await check("already-canonical 44/44/75/75 is idempotent, not ambiguous", async () => {
	const actor = bwingActor({
		value: BWING_CANONICAL_HULL.value,
		max: BWING_CANONICAL_HULL.max,
		temp: BWING_CANONICAL_SHIELDS.temp,
		tempmax: BWING_CANONICAL_SHIELDS.tempmax
	});
	installMigrationTestHarness({ actors: [createMockActor(actor)] });
	const inspection = inspectBwingResourceCandidate(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(inspection.classification, "ALREADY_CANONICAL");
	assert.equal(inspection.needsUpdate, false);
	const result = await executeBwingResourceRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "ALREADY_CANONICAL");
	assert.equal(result.updateRequested, false);
	resetMigrationTestHarness();
});

// PLAN-02 C1: play state is not a migration failure.

function runWith(result) {
	const run = createMigrationRunState();
	recordBwingResourceRemediationResult(run, result);
	return run;
}

const CANONICAL_HP = {
	value: BWING_CANONICAL_HULL.value,
	max: BWING_CANONICAL_HULL.max,
	temp: BWING_CANONICAL_SHIELDS.temp,
	tempmax: BWING_CANONICAL_SHIELDS.tempmax
};

await check("a B-Wing damaged in play is NOT_APPLICABLE: no write, no warning", async () => {
	const damaged = { value: 20, max: 44, temp: 10, tempmax: 75 };
	installMigrationTestHarness({ actors: [createMockActor(bwingActor(damaged))] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	let updates = 0;
	const update = actor.update.bind(actor);
	actor.update = async (...args) => { updates += 1; return update(...args); };
	const result = await executeBwingResourceRemediation(actor);
	assert.equal(result.classification, "RESOURCE_NOT_APPLICABLE");
	assert.equal(updates, 0);
	const run = runWith(result);
	assert.equal(run.summary.bwingResources.notApplicable, 1);
	assert.equal(run.summary.bwingResources.needsReview, 0);
	assert.equal(hasBlockingMigrationOutcome(run.summary), false);
	assert.equal(hasContinuableActorLevelErrors(run.summary), false);
	resetMigrationTestHarness();
});

await check("canonical stored HP with different prepared HP is ALREADY_CANONICAL, not a failure", async () => {
	const source = bwingActor(CANONICAL_HP);
	source._source = {
		system: { attributes: { hp: { ...CANONICAL_HP } } },
		flags: structuredClone(source.flags),
		_stats: structuredClone(source._stats)
	};
	source.system = { attributes: { hp: { value: 44, max: 50, temp: 75, tempmax: 90 } } };
	installMigrationTestHarness({ actors: [createMockActor(source)] });
	const result = await executeBwingResourceRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "ALREADY_CANONICAL");
	assert.equal(result.error, null);
	assert.equal(hasBlockingMigrationOutcome(runWith(result).summary), false);
	resetMigrationTestHarness();
});

await check("missing or replaced B-Wing items are needs review, not continuable errors", async () => {
	const source = bwingActor();
	source.items = source.items.filter(item => item._id !== BWING_SIZE_ITEM_ID);
	installMigrationTestHarness({ actors: [createMockActor(source)] });
	const result = await executeBwingResourceRemediation(game.actors.get("LRB3mTAKyvKVAV3Z"));
	assert.equal(result.classification, "RESOURCE_AMBIGUOUS");
	assert.equal(result.needsReview, true);
	assert.equal(result.error, "missing-required-items");
	const run = runWith(result);
	assert.equal(run.summary.bwingResources.needsReview, 1);
	assert.equal(hasContinuableActorLevelErrors(run.summary), false);
	assert.equal(hasBlockingMigrationOutcome(run.summary), false);
	resetMigrationTestHarness();
});

await check("a stored HP write that does not persist fails the postcondition and blocks", async () => {
	installMigrationTestHarness({ actors: [createMockActor(bwingActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	actor.update = async () => actor;
	const result = await executeBwingResourceRemediation(actor);
	assert.equal(result.classification, "RESOURCE_POSTCONDITION_FAILED");
	assert.match(result.error, /stored-/);
	assert.equal(hasBlockingMigrationOutcome(runWith(result).summary), true);
	resetMigrationTestHarness();
});

await check("a failed B-Wing write is continuable and counted as a failure", async () => {
	installMigrationTestHarness({ actors: [createMockActor(bwingActor())] });
	const actor = game.actors.get("LRB3mTAKyvKVAV3Z");
	actor.update = async () => { throw new Error("update refused"); };
	const result = await executeBwingResourceRemediation(actor);
	assert.equal(result.classification, "RESOURCE_UPDATE_FAILED");
	assert.equal(hasContinuableActorLevelErrors(runWith(result).summary), true);
	resetMigrationTestHarness();
});

console.log(`\n${passed} passed`);
