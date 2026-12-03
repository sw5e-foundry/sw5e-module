#!/usr/bin/env node
/**
 * Dedicated starship sheet contract: selection ids, injection exclusion, item context, listeners.
 */
import assert from "node:assert/strict";
import {
	bindStarshipRootListener,
	DEDICATED_STARSHIP_SHEET_MARKER,
	isDedicatedStarshipSheet,
	retainDedicatedStarshipSheetClass,
	shouldApplyLegacyStarshipSheetInjection
} from "../scripts/starship-actor-sheet-contract.mjs";
import { normalizeLegacyStarshipActorData } from "../scripts/starship-data.mjs";

globalThis.game = {
	i18n: { localize: key => key }
};
globalThis.foundry = {
	utils: { escapeHTML: value => String(value ?? "") },
	applications: { api: {} }
};

const { applyStarshipSheetItemContext } = await import("../scripts/patch/starship-sheet-inventory.mjs");

const CANONICAL = "sw5e-module.StarshipActorSheet";
const LEGACY = "sw5e.StarshipActorSheet";
let passed = 0;

function test(name, fn) {
	fn();
	passed += 1;
	console.log(`ok - ${name}`);
}

function starshipFixture(sheetClass) {
	const data = {
		type: "vehicle",
		name: "Contract Ship",
		items: [],
		system: { details: { biography: { value: "keep" } } },
		flags: {
			sw5e: {
				legacyStarshipActor: { type: "starship", system: {} }
			}
		}
	};
	if ( sheetClass !== undefined ) data.flags.core = { sheetClass };
	return data;
}

function withoutSheetClass(data) {
	const copy = structuredClone(data);
	if ( copy.flags?.core ) delete copy.flags.core.sheetClass;
	return copy;
}

test("exact dedicated sheet ids are retained", () => {
	assert.equal(retainDedicatedStarshipSheetClass(CANONICAL), CANONICAL);
	assert.equal(retainDedicatedStarshipSheetClass(LEGACY), LEGACY);
});

test("lookalike and foreign sheet ids are not retained", () => {
	for ( const id of [
		"dnd5e.ActorSheet5eVehicle",
		"sw5e-module.StarshipActorSheet.backup",
		"sw5e.StarshipSheet",
		"sw5e-module.StarshipActorSheetOld",
		"other-module.StarshipActorSheet",
		"",
		null
	] ) {
		assert.equal(retainDedicatedStarshipSheetClass(id), undefined);
	}
});

test("normalization keeps only an exact dedicated sheet id", () => {
	const kept = starshipFixture(CANONICAL);
	const legacy = starshipFixture(LEGACY);
	const foreign = starshipFixture("dnd5e.ActorSheet5eVehicle");
	const backup = starshipFixture("sw5e-module.StarshipActorSheet.backup");
	const missing = starshipFixture(undefined);
	const empty = starshipFixture("");
	for ( const data of [kept, legacy, foreign, backup, missing, empty] ) {
		assert.equal(normalizeLegacyStarshipActorData(data), true);
	}
	assert.equal(kept.flags.core.sheetClass, CANONICAL);
	assert.equal(legacy.flags.core.sheetClass, LEGACY);
	assert.equal(foreign.flags.core.sheetClass, undefined);
	assert.equal(backup.flags.core.sheetClass, undefined);
	assert.equal(missing.flags.core?.sheetClass, undefined);
	assert.equal(empty.flags.core?.sheetClass, undefined);
	assert.deepEqual(withoutSheetClass(kept), withoutSheetClass(foreign));
	assert.deepEqual(withoutSheetClass(legacy), withoutSheetClass(foreign));
});

test("legacy injection includes vehicle subclasses and excludes the dedicated sheet", () => {
	class VehicleActorSheet {}
	class CustomVehicle extends VehicleActorSheet {}
	class StarshipActorSheet {}
	StarshipActorSheet[DEDICATED_STARSHIP_SHEET_MARKER] = true;
	class CustomStarship extends StarshipActorSheet {}
	const actor = { type: "vehicle", flags: { sw5e: { legacyStarshipActor: { type: "starship" } } } };
	const plain = { type: "vehicle", flags: {} };
	assert.equal(shouldApplyLegacyStarshipSheetInjection({ constructor: VehicleActorSheet, actor }, actor), true);
	assert.equal(shouldApplyLegacyStarshipSheetInjection(new CustomVehicle(), actor), true);
	assert.equal(isDedicatedStarshipSheet(new StarshipActorSheet()), true);
	assert.equal(shouldApplyLegacyStarshipSheetInjection(new StarshipActorSheet(), actor), false);
	assert.equal(shouldApplyLegacyStarshipSheetInjection(new CustomStarship(), actor), false);
	assert.equal(shouldApplyLegacyStarshipSheetInjection(new VehicleActorSheet(), plain), false);
});

test("item context groups starship rows and ignores other actors", () => {
	const actor = { type: "vehicle", flags: { sw5e: { legacyStarshipActor: { type: "starship" } } } };
	const weapon = { type: "weapon", system: { type: { value: "primary (starship)" }, firingArc: "Forward" } };
	const equipment = { type: "equipment", system: { type: { value: "starship" } } };
	const action = { type: "feat", system: { type: { value: "starshipAction" } } };
	const weaponCtx = {};
	const equipmentCtx = {};
	const actionCtx = {};
	applyStarshipSheetItemContext(actor, weapon, weaponCtx, "physical");
	applyStarshipSheetItemContext(actor, equipment, equipmentCtx, "physical");
	applyStarshipSheetItemContext(actor, action, actionCtx, "feature");
	assert.equal(weaponCtx.groups.sw5eInventory, "weapons");
	assert.match(weaponCtx.subtitle, /Forward/);
	assert.equal(equipmentCtx.groups.sw5eInventory, "equipment");
	assert.equal(actionCtx.groups.sw5eFeatures, "actions");
	const plain = {};
	applyStarshipSheetItemContext({ type: "vehicle", flags: {} }, equipment, plain, "physical");
	assert.equal(plain.groups, undefined);
});

test("root and part listeners stay independent", () => {
	const listeners = [];
	const root = {
		dataset: {},
		addEventListener(type, fn, options) {
			listeners.push({ type, fn, options });
		}
	};
	let rootHits = 0;
	let partHits = 0;
	const rootSignal = new AbortController();
	const partSignal = new AbortController();
	assert.equal(bindStarshipRootListener(root, "rootKey", "click", () => { rootHits += 1; }, rootSignal.signal), true);
	assert.equal(bindStarshipRootListener(root, "rootKey", "click", () => { rootHits += 1; }, rootSignal.signal), false);
	assert.equal(bindStarshipRootListener(root, "partKey", "click", () => { partHits += 1; }, partSignal.signal), true);
	assert.equal(listeners.length, 2);
	partSignal.abort();
	assert.equal(root.dataset.rootKey, "1");
	assert.equal(root.dataset.partKey, undefined);
	const rootListener = listeners.find(entry => entry.options?.signal === rootSignal.signal);
	const partListener = listeners.find(entry => entry.options?.signal === partSignal.signal);
	rootListener.fn();
	assert.equal(rootHits, 1);
	assert.equal(partSignal.signal.aborted, true);
	assert.equal(partListener.options.signal.aborted, true);
	rootSignal.abort();
	assert.equal(root.dataset.rootKey, undefined);
	assert.equal(bindStarshipRootListener(root, "rootKey", "click", () => { rootHits += 1; }, null), true);
});

console.log(`${passed} passed`);
