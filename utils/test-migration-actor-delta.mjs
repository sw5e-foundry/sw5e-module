#!/usr/bin/env node
/**
 * Unlinked-token migration persists ActorDelta overrides, not the merged actor.
 *
 * Foundry 14.370 ActorDelta.updateSource builds a temporary delta when
 * recursive === false, and DataModel.#performNonRecursiveUpdate wraps each root
 * key in a ForcedReplacement proxy. Object.seal then throws because that
 * proxy's ownKeys trap omits the operator symbol. These checks prove the
 * replacement write and the delta that is written instead.
 */
import assert from "node:assert/strict";
import { buildUnlinkedTokenDeltaWrite } from "../scripts/migration-actor-delta.mjs";
import { migrateWorld, needsMigration } from "../scripts/migration.mjs";
import {
	installMigrationTestHarness,
	resetMigrationTestHarness,
	createMockActor
} from "./test-migration-foundry-harness.mjs";

let passed = 0;

function check(name, fn) {
	try {
		fn();
		passed += 1;
		console.log(`ok - ${name}`);
	} catch (error) {
		console.error(`not ok - ${name}`);
		console.error(error);
		process.exitCode = 1;
	}
}

async function checkAsync(name, fn) {
	try {
		await fn();
		passed += 1;
		console.log(`ok - ${name}`);
	} catch (error) {
		console.error(`not ok - ${name}`);
		console.error(error);
		process.exitCode = 1;
	} finally {
		resetMigrationTestHarness();
		delete globalThis.__SW5E_MIGRATION_TEST_HOOKS__;
	}
}

function merge(target, source) {
	if ( !source || typeof source !== "object" ) return target;
	for ( const [key, value] of Object.entries(source) ) {
		if ( value && typeof value === "object" && !Array.isArray(value) && target[key] && typeof target[key] === "object" ) {
			merge(target[key], value);
		} else {
			target[key] = structuredClone(value);
		}
	}
	return target;
}

/** What the unlinked token shows after the base actor changes underneath a stored delta. */
function project(base, delta) {
	const actor = structuredClone(base);
	for ( const key of ["name", "img", "type"] ) {
		if ( delta[key] !== undefined ) actor[key] = structuredClone(delta[key]);
	}
	if ( delta.system ) merge(actor.system, structuredClone(delta.system));
	if ( delta.flags ) merge(actor.flags, structuredClone(delta.flags));
	for ( const collection of ["items", "effects"] ) {
		const entries = Array.isArray(delta[collection]) ? delta[collection] : [];
		const tombstones = new Set(entries.filter(entry => entry._tombstone).map(entry => entry._id));
		const managed = new Map(entries.filter(entry => !entry._tombstone).map(entry => [entry._id, entry]));
		actor[collection] = (actor[collection] ?? [])
			.filter(entry => !tombstones.has(entry._id))
			.map(entry => managed.get(entry._id) ?? entry);
		for ( const entry of managed.values() ) {
			if ( !(base[collection] ?? []).some(candidate => candidate._id === entry._id) ) {
				actor[collection].push(structuredClone(entry));
			}
		}
	}
	return actor;
}

function baseActor() {
	return {
		_id: "base",
		name: "Shuttle",
		type: "vehicle",
		img: "ships/shuttle.webp",
		system: {
			attributes: {
				hp: { value: 40, max: 40 },
				ac: { value: 14 }
			},
			traits: { size: "large" }
		},
		flags: {},
		items: [
			{ _id: "hull", name: "Hull", type: "equipment", system: { quantity: 1 } },
			{ _id: "gun", name: "Gun", type: "weapon", system: { quantity: 1 } }
		],
		effects: [
			{ _id: "running", name: "Running", disabled: false }
		],
		_stats: { systemId: "dnd5e", systemVersion: "6.0.0" }
	};
}

check("Foundry 14 recursive:false root replacement throws when the proxy is sealed", () => {
	const operatorValue = Symbol("DataFieldOperatorValue");
	const replacement = new Proxy({ [operatorValue]: { hp: { value: 1 } } }, {
		ownKeys(target) {
			const value = target[operatorValue];
			return (value && typeof value === "object") ? Reflect.ownKeys(value) : [];
		}
	});
	assert.throws(() => Object.seal(replacement), /ownKeys/);
});

check("an empty delta stays empty when the synthetic migration only matches the base", () => {
	const base = baseActor();
	const synthetic = structuredClone(base);
	synthetic._stats.systemVersion = "6.0.0";
	const migrated = structuredClone(synthetic);
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: {},
		syntheticSource: synthetic,
		migratedSynthetic: migrated,
		baseSource: base
	});
	assert.equal(split, null);
});

check("an explicit override equal to the base stays pinned while an inherited field follows the base", () => {
	const base = baseActor();
	const delta = { system: { attributes: { hp: { value: 40 } } } };
	const synthetic = project(base, delta);
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: delta,
		syntheticSource: synthetic,
		migratedSynthetic: structuredClone(synthetic),
		baseSource: base
	});
	assert.equal(split, null, "no write is required to keep an equal-value pin");

	base.system.attributes.hp.value = 55;
	base.system.attributes.hp.max = 70;
	const shown = project(base, delta);
	assert.equal(shown.system.attributes.hp.value, 40);
	assert.equal(shown.system.attributes.hp.max, 70);
	assert.equal(delta.system.attributes.hp.max, undefined);
});

check("a custom hull override is kept and is not copied back onto the base", () => {
	const base = baseActor();
	const delta = {
		system: { attributes: { hp: { value: 12 } } },
		items: [{ _id: "gun", name: "Gun", type: "weapon", system: { quantity: 3 } }],
		effects: [{ _id: "running", name: "Running", disabled: true }]
	};
	const synthetic = project(base, delta);
	const migrated = structuredClone(synthetic);
	migrated.system.attributes.hp.value = 11;
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: delta,
		syntheticSource: synthetic,
		migratedSynthetic: migrated,
		baseSource: base
	});
	assert.equal(split.writePayload.system.attributes.hp.value, 11);
	assert.equal(split.writePayload.system.attributes.hp.max, undefined);
	assert.equal(split.writePayload.name, undefined);
	assert.equal(base.system.attributes.hp.value, 40);
	assert.equal(split.preparedUpdate.items[0].system.quantity, 3);
	assert.equal(split.preparedUpdate.effects[0].disabled, true);
});

check("a migration deletion and an existing token deletion stay distinct", () => {
	const base = baseActor();
	const delta = {
		items: [{ _id: "gun", _tombstone: true }]
	};
	const synthetic = project(base, delta);
	const migrated = structuredClone(synthetic);
	migrated.items = migrated.items.filter(item => item._id !== "hull");
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: delta,
		syntheticSource: synthetic,
		migratedSynthetic: migrated,
		baseSource: base
	});
	const tombstones = split.preparedUpdate.items.filter(item => item._tombstone).map(item => item._id).sort();
	assert.deepEqual(tombstones, ["gun", "hull"]);
	const shown = project(base, split.preparedUpdate);
	assert.deepEqual(shown.items.map(item => item._id), []);
	const retried = buildUnlinkedTokenDeltaWrite({
		deltaSource: split.preparedUpdate,
		syntheticSource: project(base, split.preparedUpdate),
		migratedSynthetic: project(base, split.preparedUpdate),
		baseSource: base
	});
	assert.equal(retried, null, "retry does not restore the deleted item or add another tombstone");
});

check("a sibling delta keeps its own overrides and does not receive the other token's changes", () => {
	const base = baseActor();
	const first = { system: { attributes: { hp: { value: 12 } } } };
	const second = { system: { attributes: { ac: { value: 18 } } } };
	const migratedBase = structuredClone(base);
	migratedBase.system.traits.size = "huge";
	const firstSplit = buildUnlinkedTokenDeltaWrite({
		deltaSource: first,
		syntheticSource: project(base, first),
		migratedSynthetic: project(migratedBase, first),
		baseSource: migratedBase
	});
	const secondSplit = buildUnlinkedTokenDeltaWrite({
		deltaSource: second,
		syntheticSource: project(base, second),
		migratedSynthetic: project(migratedBase, second),
		baseSource: migratedBase
	});
	assert.equal(firstSplit, null);
	assert.equal(secondSplit, null);
	assert.equal(first.system.attributes.ac, undefined);
	assert.equal(second.system.attributes.hp, undefined);
	assert.equal(project(migratedBase, first).system.traits.size, "huge");
	assert.equal(project(migratedBase, second).system.traits.size, "huge");
	assert.equal(project(migratedBase, first).system.attributes.hp.value, 12);
	assert.equal(project(migratedBase, second).system.attributes.ac.value, 18);
});

check("a linked token is not represented by a delta write of the base actor", () => {
	const base = baseActor();
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: {},
		syntheticSource: base,
		migratedSynthetic: base,
		baseSource: base
	});
	assert.equal(split, null);
});

function actorSource(actor) {
	return {
		_id: actor._id,
		name: actor.name,
		type: actor.type,
		img: actor.img,
		system: structuredClone(actor.system),
		flags: structuredClone(actor.flags ?? {}),
		items: (actor.items?.contents ?? actor.items ?? []).map(item => ({
			_id: item._id,
			name: item.name,
			type: item.type,
			system: structuredClone(item.system ?? {})
		})),
		effects: (actor.effects?.contents ?? actor.effects ?? []).map(effect => structuredClone(effect)),
		_stats: structuredClone(actor._stats ?? {})
	};
}

function installTokenWorld({ failDeltaId=null, moduleMigrationVersion="1.4.3", initialDeltas=null }={}) {
	installMigrationTestHarness({
		moduleVersion: "2.0.0",
		needsMigrationVersion: "2.0.0",
		moduleMigrationVersion
	});
	const writes = [];
	const base = createMockActor({
		_id: "npc",
		name: "Pilot",
		type: "npc",
		img: "actors/pilot.webp",
		system: { attributes: { hp: { value: 20, max: 20 } }, details: { biography: "inherited" } },
		flags: {},
		items: [{ _id: "kit", name: "Kit", type: "equipment", system: { quantity: 1 }, effects: [] }],
		effects: [],
		_stats: { systemId: "dnd5e", systemVersion: "5.2.5" }
	});
	const deltas = initialDeltas ?? {
		first: {
			system: { attributes: { hp: { value: 20 } } },
			flags: { "sw5e-module-test": { mark: 1 } }
		},
		second: { flags: { "sw5e-module-test": { mark: 2 } } },
		linked: { system: { attributes: { hp: { value: 99 } } } }
	};
	const makeDelta = (id) => ({
		id,
		toObject() { return structuredClone({ _id: id, ...deltas[id] }); },
		async update(payload, options={}) {
			writes.push({ id, payload: structuredClone(payload), options: { ...options } });
			if ( options.recursive === false ) {
				throw new Error("ownKeys on proxy: trap result did not include Symbol(DataFieldOperatorValue)");
			}
			if ( payload.system ) merge(deltas[id], { system: payload.system });
			if ( payload.flags ) merge(deltas[id], { flags: payload.flags });
			if ( Array.isArray(payload.items) ) deltas[id].items = payload.items;
			if ( Array.isArray(payload.effects) ) deltas[id].effects = payload.effects;
		}
	});
	class TokenModel extends globalThis.foundry.abstract.DataModel {}
	const tokens = ["first", "second", "linked"].map(id => {
		const token = new TokenModel();
		token.id = id;
		token._id = id;
		token.actorLink = id === "linked";
		token.actorId = "npc";
		token.baseActor = base;
		token.delta = makeDelta(id);
		token.actor = {
			id: "npc",
			name: "Pilot",
			uuid: "Actor.npc",
			items: base.items,
			effects: base.effects,
			toObject() {
				return project(actorSource(base), deltas[id]);
			}
		};
		token.toObject = () => ({
			_id: id,
			actorId: "npc",
			actorLink: false,
			delta: structuredClone(deltas[id])
		});
		return token;
	});
	const scene = {
		id: "scene",
		name: "Hangar",
		tokens,
		async update() {},
		toObject() { return { _id: "scene", name: "Hangar", tokens: [] }; }
	};
	installMigrationTestHarness({
		moduleVersion: "2.0.0",
		needsMigrationVersion: "2.0.0",
		moduleMigrationVersion,
		actors: [base],
		scenes: [scene]
	});
	globalThis.foundry.abstract.DataModel = TokenModel;
	tokens.forEach(token => Object.setPrototypeOf(token, TokenModel.prototype));
	if ( failDeltaId ) {
		globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = {
			failUpdateDocumentId: failDeltaId,
			error: new Error("forced later write failure")
		};
	}
	return { writes, deltas, base };
}

await checkAsync("startup migration writes the delta recursively and does not copy inherited fields", async () => {
	const { writes, deltas, base } = installTokenWorld();
	await migrateWorld();
	const deltaWrites = writes.filter(write => write.id);
	assert.ok(deltaWrites.every(write => write.options.recursive === true));
	assert.ok(deltaWrites.every(write => write.options.diff === true));
	assert.equal(deltas.first.system.attributes.hp.value, 20);
	assert.equal(deltas.first.system.details, undefined);
	assert.equal(deltas.second.system, undefined);
	assert.ok(!writes.some(write => write.id === "linked"));
	base.system.details.biography = "changed after migration";
	const shown = project(actorSource(base), deltas.first);
	assert.equal(shown.system.details.biography, "changed after migration");
	assert.equal(shown.system.attributes.hp.value, 20);
	const persisted = game.settings.get("sw5e-module", "moduleMigrationVersion");
	assert.equal(persisted, "2.0.0");
});

await checkAsync("a later write failure leaves the stamp unchanged and retry does not duplicate or restore", async () => {
	const first = installTokenWorld({ failDeltaId: "second" });
	await migrateWorld();
	assert.equal(game.settings.get("sw5e-module", "moduleMigrationVersion"), "1.4.3");
	assert.ok(first.writes.some(write => write.id === "first"));
	assert.ok(!first.writes.some(write => write.id === "second"));
	const effectCount = () => (first.deltas.second.effects ?? []).length;
	assert.equal(effectCount(), 0);

	resetMigrationTestHarness();
	const retry = installTokenWorld({
		initialDeltas: structuredClone(first.deltas)
	});
	retry.base._stats.systemVersion = "6.0.0";
	retry.base._source._stats.systemVersion = "6.0.0";
	await migrateWorld();
	assert.equal(game.settings.get("sw5e-module", "moduleMigrationVersion"), "2.0.0");
	assert.equal((retry.deltas.second.effects ?? []).length, 0);
	assert.equal(retry.deltas.first.system.attributes.hp.max, undefined);
	assert.equal(retry.deltas.first.system.attributes.hp.value, 20);
	assert.ok(retry.writes.some(write => write.id === "second"));

	resetMigrationTestHarness();
	const quiet = installTokenWorld({
		moduleMigrationVersion: "2.0.0",
		initialDeltas: structuredClone(retry.deltas)
	});
	quiet.base._stats.systemVersion = "6.0.0";
	quiet.base._source._stats.systemVersion = "6.0.0";
	assert.equal(needsMigration(), false);
	assert.equal(quiet.writes.filter(write => write.id).length, 0);
});

/* -------------------------------------------- */
/*  PLAN-02 V1 residual: ActorDelta convergence  */
/* -------------------------------------------- */

/** Foundry 14.371 common/data/operators.mjs ForcedDeletion: a value-less DataFieldOperator. */
class NativeForcedDeletion { constructor() {} }

function withDeletionOperator(fn, operator=NativeForcedDeletion) {
	const previous = globalThis.foundry;
	globalThis.foundry = { ...(previous ?? {}), data: { ...(previous?.data ?? {}), operators: { ForcedDeletion: operator } } };
	if ( !operator ) delete globalThis.foundry.data.operators.ForcedDeletion;
	try { return fn(); } finally { globalThis.foundry = previous; }
}

/** Apply a delta write the way a recursive update does: merge, honouring ForcedDeletion. */
function applyRecursive(target, payload) {
	const out = structuredClone(target);
	const visit = (node, patch) => {
		for ( const [key, value] of Object.entries(patch) ) {
			if ( value instanceof NativeForcedDeletion ) { delete node[key]; continue; }
			if ( value && typeof value === "object" && !Array.isArray(value) && node[key] && typeof node[key] === "object" && !Array.isArray(node[key]) ) {
				visit(node[key], value);
			} else node[key] = structuredClone(value);
		}
	};
	for ( const key of Object.keys(payload) ) {
		if ( ["items", "effects"].includes(key) ) {
			out[key] ??= [];
			for ( const entry of payload[key] ) {
				const existing = out[key].find(candidate => candidate._id === entry._id);
				if ( existing ) visit(existing, entry);
				else out[key].push(structuredClone(entry));
			}
		} else if ( payload[key] && typeof payload[key] === "object" ) {
			out[key] ??= {};
			visit(out[key], payload[key]);
		} else out[key] = payload[key];
	}
	return out;
}

function reversedKeys(value) {
	if ( Array.isArray(value) ) return value.map(reversedKeys);
	if ( !value || typeof value !== "object" ) return value;
	return Object.fromEntries(Object.keys(value).reverse().map(key => [key, reversedKeys(value[key])]));
}

check("a delta field the system migrates on load is preserved without a write", () => {
	const base = baseActor();
	base.type = "npc";
	base.system.resources = { legact: { max: 3, spent: 0 } };
	base.system.attributes.movement = { speeds: { walk: 30 } };
	// dnd5e 6.x reads these old keys through migrateData every time it builds the synthetic actor.
	// The live hp override sits next to them, as in the One Shots token deltas.
	const delta = { system: { resources: { legact: { value: 2 } }, attributes: { hp: { value: 12 }, movement: { walk: 80 } } } };
	const synthetic = structuredClone(base);
	synthetic.system.resources.legact.spent = 1;
	synthetic.system.attributes.hp.value = 12;
	synthetic.system.attributes.movement.speeds.walk = 80;
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: delta,
		syntheticSource: synthetic,
		migratedSynthetic: structuredClone(synthetic),
		baseSource: base
	});
	assert.equal(split, null, "the stored override is kept, not rewritten without its old key");
	assert.equal(delta.system.attributes.movement.walk, 80);
});

check("empty objects stored in a delta are preserved without a write", () => {
	const base = baseActor();
	const delta = {
		flags: {},
		items: [{
			_id: "gun", name: "Gun", type: "weapon", flags: {},
			system: { quantity: 3, advancement: {}, activities: { a1: { _id: "a1", type: "attack", flags: {} } } }
		}]
	};
	// project() shares the delta's entry objects, so take a copy before shaping the synthetic actor.
	const synthetic = structuredClone(project(base, delta));
	const gun = synthetic.items.find(item => item._id === "gun");
	delete gun.flags;
	delete gun.system.advancement;
	delete gun.system.activities.a1.flags;
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: delta,
		syntheticSource: synthetic,
		migratedSynthetic: structuredClone(synthetic),
		baseSource: base
	});
	assert.equal(split, null);
});

check("a key-order-only difference is not a write", () => {
	const base = baseActor();
	const delta = {
		system: { attributes: { hp: { value: 12, temp: 0 } } },
		items: [{ _id: "gun", name: "Gun", type: "weapon", system: { quantity: 3, damage: { parts: [{ number: 1, denomination: 4, types: ["energy"] }] } } }]
	};
	const synthetic = reversedKeys(project(base, delta));
	const split = buildUnlinkedTokenDeltaWrite({
		deltaSource: delta,
		syntheticSource: synthetic,
		migratedSynthetic: structuredClone(synthetic),
		baseSource: base
	});
	assert.equal(split, null);
});

check("a field the migration removes is deleted with Foundry's ForcedDeletion, and a retry is quiet", () => {
	withDeletionOperator(() => {
		const base = baseActor();
		const delta = { system: { details: { obsolete: "legacy", keep: "custom" } }, flags: { "custom-module": { note: 1 } } };
		const synthetic = project(base, delta);
		const migrated = structuredClone(synthetic);
		delete migrated.system.details.obsolete;
		const split = buildUnlinkedTokenDeltaWrite({ deltaSource: delta, syntheticSource: synthetic, migratedSynthetic: migrated, baseSource: base });
		assert.ok(split, "the deletion is written");
		assert.ok(split.writePayload.system.details.obsolete instanceof NativeForcedDeletion);
		assert.equal(split.writePayload.flags, undefined, "custom data is not rewritten");
		assert.equal("obsolete" in split.preparedUpdate.system.details, false);
		assert.equal(split.preparedUpdate.system.details.keep, "custom");
		const written = applyRecursive(delta, split.writePayload);
		assert.deepEqual(written.system.details, { keep: "custom" });
		assert.deepEqual(written.flags, { "custom-module": { note: 1 } });
		const synthetic2 = project(base, written);
		const retried = buildUnlinkedTokenDeltaWrite({
			deltaSource: written, syntheticSource: synthetic2, migratedSynthetic: structuredClone(synthetic2), baseSource: base
		});
		assert.equal(retried, null);
	});
});

check("a field removed from a delta item is deleted with ForcedDeletion and the item keeps its ID and effects", () => {
	withDeletionOperator(() => {
		const base = baseActor();
		const delta = {
			items: [{ _id: "gun", name: "Gun", type: "weapon", system: { quantity: 3, legacyAmmo: { value: 4 } }, effects: [{ _id: "fx", name: "Charged" }] }]
		};
		const synthetic = project(base, delta);
		const migrated = structuredClone(synthetic);
		delete migrated.items.find(item => item._id === "gun").system.legacyAmmo;
		const split = buildUnlinkedTokenDeltaWrite({ deltaSource: delta, syntheticSource: synthetic, migratedSynthetic: migrated, baseSource: base });
		const entry = split.writePayload.items.find(item => item._id === "gun");
		assert.ok(entry.system.legacyAmmo instanceof NativeForcedDeletion);
		const written = applyRecursive(delta, split.writePayload);
		const gun = written.items.find(item => item._id === "gun");
		assert.equal(gun.system.quantity, 3);
		assert.equal("legacyAmmo" in gun.system, false);
		assert.deepEqual(gun.effects, [{ _id: "fx", name: "Charged" }]);
	});
});

check("a required deletion fails closed when the native deletion operator is unavailable", () => {
	withDeletionOperator(() => {
		const base = baseActor();
		const delta = { system: { details: { obsolete: "legacy" } } };
		const synthetic = project(base, delta);
		const migrated = structuredClone(synthetic);
		delete migrated.system.details.obsolete;
		assert.throws(
			() => buildUnlinkedTokenDeltaWrite({ deltaSource: delta, syntheticSource: synthetic, migratedSynthetic: migrated, baseSource: base }),
			/ForcedDeletion/
		);
	}, null);
});

check("a real migration change is written while a preserved field stays untouched", () => {
	const base = baseActor();
	base.system.resources = { legact: { max: 3, spent: 0 } };
	const delta = {
		system: { resources: { legact: { value: 2 } } },
		items: [{ _id: "gun", name: "Gun", type: "weapon", system: { quantity: 3, uses: { max: "", spent: 0 } } }]
	};
	const synthetic = structuredClone(base);
	synthetic.system.resources.legact.spent = 1;
	synthetic.items = synthetic.items.map(item => item._id === "gun" ? structuredClone(delta.items[0]) : item);
	const migrated = structuredClone(synthetic);
	migrated.items.find(item => item._id === "gun").system.uses.max = "8";
	const split = buildUnlinkedTokenDeltaWrite({ deltaSource: delta, syntheticSource: synthetic, migratedSynthetic: migrated, baseSource: base });
	assert.ok(split);
	assert.equal(split.writePayload.system, undefined, "the preserved legact override is not rewritten");
	const gun = split.writePayload.items.find(item => item._id === "gun");
	assert.equal(gun.system.uses.max, "8");
	assert.equal(applyRecursive(delta, split.writePayload).system.resources.legact.value, 2);
});

if ( process.exitCode ) {
	console.error(`${passed} passed before a failure`);
	process.exit(process.exitCode);
}
console.log(`${passed} passed`);
