#!/usr/bin/env node
/**
 * Empty starship sections stay visible, and section create data lands in the existing groups.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry = {
	utils: {
		deepClone: value => structuredClone(value),
		escapeHTML: value => String(value ?? "")
	},
	applications: { api: {} }
};
globalThis.game = { i18n: { localize: key => key } };
globalThis.customElements = {
	get() {
		return {
			mapColumns(cols) {
				return cols.flatMap(column => (typeof column === "string" ? [{ id: column }] : [column]));
			},
			prepareSections(sections) {
				return sections.map(section => ({ ...section, items: section.items ?? [] }));
			}
		};
	}
};

const {
	STARSHIP_FEATURES_SECTION_DEFS,
	STARSHIP_INVENTORY_SECTION_DEFS,
	buildStarshipGroupedSections,
	buildStarshipSectionCreateData
} = await import("../scripts/patch/starship-sheet-inventory.mjs");
const { resolveStarshipItemGroup } = await import("../scripts/starship-sheet-categorize.mjs");

const root = new URL("..", import.meta.url);
const sheetSource = readFileSync(new URL("scripts/applications/starship-actor-sheet.mjs", root), "utf8");

let passed = 0;
function test(name, fn) {
	fn();
	passed += 1;
	console.log(`ok ${name}`);
}

function sheetFor(items = []) {
	return {
		actor: { items },
		options: { elements: { inventory: "dnd5e-inventory" } }
	};
}

test("empty starship sections still render with columns and a section key", () => {
	const inventory = { sections: [{ id: "loot", items: [] }] };
	buildStarshipGroupedSections(sheetFor(), inventory, STARSHIP_INVENTORY_SECTION_DEFS);
	const inventoryIds = inventory.sections.map(section => section.dataset.sw5eSection);
	assert.deepEqual(inventoryIds, ["weapons", "equipment", "modifications"]);
	assert.equal(inventory.sections.some(section => section.id === "loot"), false);
	for ( const section of inventory.sections ) assert.ok(section.columns.length);

	const features = { sections: [] };
	buildStarshipGroupedSections(sheetFor(), features, STARSHIP_FEATURES_SECTION_DEFS, {
		includeStockRemainder: false
	});
	assert.deepEqual(features.sections.map(section => section.dataset.sw5eSection), ["actions", "systems"]);
	for ( const section of features.sections ) assert.ok(section.columns.length);
});

test("section create data categorizes into separate groups", () => {
	const weapon = buildStarshipSectionCreateData("weapons");
	assert.equal(weapon.system.type.value, "primary (starship)");
	assert.match(weapon.system.type.value, /\(starship\)/i);
	assert.equal(weapon.system.equipped, undefined);
	assert.equal(weapon.system.proficient, undefined);
	const expected = {
		weapons: "weapons",
		equipment: "equipment",
		modifications: "modifications",
		actions: "actions",
		systems: "systems"
	};
	for ( const [key, group] of Object.entries(expected) ) {
		assert.equal(resolveStarshipItemGroup(buildStarshipSectionCreateData(key)), group);
	}
	assert.equal(resolveStarshipItemGroup({ type: "feat", system: { type: { value: "" } } }), null);
	assert.notEqual(
		resolveStarshipItemGroup(buildStarshipSectionCreateData("actions")),
		resolveStarshipItemGroup(buildStarshipSectionCreateData("systems"))
	);
});

test("the dedicated sheet calls shared helpers and does not convert ordinary vehicles", () => {
	assert.match(sheetSource, /renderDedicatedStarshipCoreHtml/);
	assert.match(sheetSource, /renderStarshipSidebarSections/);
	assert.match(sheetSource, /bindDedicatedStarshipSheetControls/);
	assert.match(sheetSource, /injectStarshipFeaturesSections/);
	assert.doesNotMatch(sheetSource, /renderStarshipLayer/);
	assert.match(sheetSource, /context\.keepEmpty = true/);
	assert.match(sheetSource, /tab === STARSHIP_FEATURES_TAB_ID \) return \["feat"\]/);
	assert.doesNotMatch(sheetSource, /legacyStarshipActor\s*=/);
	assert.doesNotMatch(sheetSource, /actor\.update\(/);
});

console.log(`${passed} passed`);
