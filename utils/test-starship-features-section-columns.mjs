#!/usr/bin/env node
/**
 * Features and inventory section columns required by dnd5e 6.1.1 prepareSections.
 */
import assert from "node:assert/strict";

globalThis.foundry = {
	utils: { escapeHTML: value => String(value ?? "") },
	applications: { api: {} }
};
globalThis.game = { i18n: { localize: key => key } };

const {
	PLAIN_VEHICLE_FEATURE_COLUMNS,
	STARSHIP_CARGO_INVENTORY_COLUMNS,
	STARSHIP_FEATURES_SECTION_DEFS,
	STARSHIP_INVENTORY_SECTION_DEFS,
	buildPlainVehicleFeatureSection
} = await import("../scripts/patch/starship-sheet-inventory.mjs");

const KNOWN_COLUMNS = {
	uses: { id: "uses" },
	recovery: { id: "recovery" },
	controls: { id: "controls" },
	price: { id: "price" },
	weight: { id: "weight" },
	quantity: { id: "quantity" },
	charges: { id: "charges" }
};

function mapColumns(cols) {
	return cols.flatMap(column => {
		if ( typeof column !== "string" ) return [column];
		const known = KNOWN_COLUMNS[column];
		return known ? [structuredClone(known)] : [];
	});
}

let passed = 0;
function test(name, fn) {
	fn();
	passed += 1;
	console.log(`ok - ${name}`);
}

test("ordinary vehicle features section supplies columns when empty", () => {
	const section = buildPlainVehicleFeatureSection();
	assert.deepEqual(section.columns, PLAIN_VEHICLE_FEATURE_COLUMNS);
	assert.deepEqual(section.items, []);
	const mapped = mapColumns(section.columns);
	assert.deepEqual(mapped.map(column => column.id), ["uses", "recovery", "controls"]);
});

test("ordinary vehicle features section keeps supplied items", () => {
	const section = buildPlainVehicleFeatureSection([{ id: "feat-1" }]);
	assert.equal(section.items.length, 1);
	assert.equal(section.columns.includes("uses"), true);
});

test("starship actions and systems use the feat column set", () => {
	for ( const def of STARSHIP_FEATURES_SECTION_DEFS ) {
		assert.equal(def.columns, "feat", def.key);
	}
	assert.equal(STARSHIP_FEATURES_SECTION_DEFS.some(def => def.key === "actions"), true);
	assert.equal(STARSHIP_FEATURES_SECTION_DEFS.some(def => def.key === "systems"), true);
});

test("inventory sections have a column array before prepareSections", () => {
	assert.equal(Array.isArray(STARSHIP_CARGO_INVENTORY_COLUMNS), true);
	assert.equal(STARSHIP_CARGO_INVENTORY_COLUMNS.length > 0, true);
	for ( const def of STARSHIP_INVENTORY_SECTION_DEFS ) {
		assert.notEqual(def.columns, "feat", def.key);
	}
	const mapped = mapColumns(STARSHIP_CARGO_INVENTORY_COLUMNS);
	assert.equal(mapped.length, STARSHIP_CARGO_INVENTORY_COLUMNS.length);
});

console.log(`${passed} passed`);
