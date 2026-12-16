#!/usr/bin/env node
/**
 * PLAN-02 V1 residual: the world blaster migration converts legacy blasters once and
 * leaves already-configured blasters exactly as they are.
 *
 * A legacy blaster (One Shots pristine data, dnd5e 4.3.x) has an empty `system.uses.max`
 * and no consumption target on any activity. A blaster that has a stored maximum or any
 * consumption target has already been configured (compendium data, an earlier
 * migration, or the GM), so its capacity and consumption are homebrew to keep.
 */
import assert from "node:assert/strict";
import { installMigrationTestHarness, resetMigrationTestHarness } from "./test-migration-foundry-harness.mjs";
import { migrateBlasterWeaponData } from "../scripts/blaster-migration.mjs";
import * as migration from "../scripts/migration.mjs";

let passed = 0;
let failed = 0;
async function check(name, fn) {
	try {
		installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.4.2" });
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

const ITEM_USES = value => ({ type: "itemUses", target: "", value: String(value) });

function activity(id, { type="attack", name, targets=[] }={}) {
	const entry = { _id: id, type, consumption: { targets: structuredClone(targets) } };
	if ( name ) entry.name = name;
	return entry;
}

/** A Light pistol shaped like the One Shots / compendium source: legacy reload flags are always present. */
function blaster({ max="", spent=0, activities=null, rel=8, flagProperties={}, reloadFlag={} }={}) {
	return {
		_id: "lightpistol00001",
		name: "Light pistol",
		type: "weapon",
		flags: {
			sw5e: {
				properties: { powerCell: "range 40/160", rel, reload: rel, lgt: true, ...flagProperties },
				reload: { types: ["powerCell"], ...reloadFlag }
			}
		},
		system: {
			uses: { max, spent, recovery: [] },
			activities: activities ?? { sw5e0attack00000: activity("sw5e0attack00000") }
		}
	};
}

function migrate(item) {
	const working = structuredClone(item);
	const update = migrateBlasterWeaponData(working, {});
	return { update, working };
}

function apply(item, update) {
	const next = structuredClone(item);
	for ( const [path, value] of Object.entries(update) ) {
		const keys = path.split(".");
		let node = next;
		for ( const key of keys.slice(0, -1) ) node = node[key] ??= {};
		node[keys.at(-1)] = structuredClone(value);
	}
	return next;
}

// ---- Genuine legacy conversion ----

await check("a legacy blaster is converted: magazine size and itemUses consumption", async () => {
	const legacy = blaster();
	const { update } = migrate(legacy);
	assert.equal(update["system.uses.max"], "8");
	assert.deepEqual(update["system.activities"].sw5e0attack00000.consumption.targets, [ITEM_USES(1)]);
});

await check("a converted legacy blaster needs no second write", async () => {
	const legacy = blaster();
	const converted = apply(legacy, migrate(legacy).update);
	assert.deepEqual(migrate(converted).update, {});
});

await check("legacy Rapid and Burst activities get their shot costs", async () => {
	const legacy = blaster({
		flagProperties: { rapid: 2, burst: 4 },
		activities: {
			sw5e0attack00000: activity("sw5e0attack00000"),
			rapid00000000000: activity("rapid00000000000", { type: "save", name: "Rapid Attack" }),
			burst00000000000: activity("burst00000000000", { type: "save", name: "Burst Attack" })
		}
	});
	const { update } = migrate(legacy);
	const acts = update["system.activities"];
	assert.deepEqual(acts.rapid00000000000.consumption.targets, [ITEM_USES(2)]);
	assert.deepEqual(acts.burst00000000000.consumption.targets, [ITEM_USES(4)]);
	assert.deepEqual(migrate(apply(legacy, update)).update, {});
});

await check("a legacy remaining-shots value becomes uses.spent once", async () => {
	const legacy = blaster({ spent: null, reloadFlag: { value: 3 } });
	const { update } = migrate(legacy);
	assert.equal(update["system.uses.spent"], 5);
	assert.deepEqual(migrate(apply(legacy, update)).update, {});
});

// ---- Already-configured blasters: homebrew is kept ----

const configured = {
	"custom increased capacity": { max: "20", activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [ITEM_USES(1)] }) } },
	"custom decreased capacity": { max: "4", activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [ITEM_USES(1)] }) } },
	"maximum uses set to zero": { max: "0", activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [ITEM_USES(1)] }) } },
	"maximum uses cleared": { max: "", activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [ITEM_USES(1)] }) } },
	"ammunition consumption removed": { max: "8", activities: { sw5e0attack00000: activity("sw5e0attack00000") } },
	"custom consumption target": {
		max: "8",
		activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [{ type: "attribute", target: "resources.primary.value", value: "1" }] }) }
	},
	"custom consumption target with the maximum cleared": {
		max: "",
		activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [{ type: "material", target: "cellItem00000001", value: "2" }] }) }
	},
	"consumption removed from one activity of several": {
		max: "8",
		flagProperties: { rapid: 2 },
		activities: {
			sw5e0attack00000: activity("sw5e0attack00000", { targets: [ITEM_USES(1)] }),
			rapid00000000000: activity("rapid00000000000", { type: "save", name: "Rapid Attack" })
		}
	}
};

for ( const [label, options] of Object.entries(configured) ) {
	await check(`an already-configured blaster keeps its configuration: ${label}`, async () => {
		const item = blaster(options);
		const before = structuredClone(item);
		const { update, working } = migrate(item);
		assert.deepEqual(update, {}, "no update");
		assert.deepEqual(working.system, before.system, "the working source is not altered");
	});
}

// ---- World migration path ----

await check("migrateItemData writes no blaster fields for a current compendium-shaped blaster", async () => {
	const item = blaster({ max: "8", activities: { sw5e0attack00000: activity("sw5e0attack00000", { targets: [ITEM_USES(1)] }) } });
	item._stats = { systemId: "dnd5e", systemVersion: "6.1.2" };
	const update = migration.migrateItemData(structuredClone(item), {}, { persistSourceMigration: false });
	assert.equal(update["system.uses.max"], undefined);
	assert.equal(update["system.activities"], undefined);
});

console.log(`\n${passed} passed, ${failed} failed`);
if ( failed ) process.exit(1);
