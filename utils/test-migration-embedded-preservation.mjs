#!/usr/bin/env node
/**
 * PLAN-01: migration must not drop embedded Items or ActiveEffects.
 *
 * Partial embedded diffs (`effects: [{ _id, img }]`) used to replace whole embedded
 * arrays in working sources. The affected Items then failed validation and a
 * `recursive:false` write deleted them. These checks cover the embedded-aware merge,
 * complete-versus-partial item results, compendium and ActorDelta paths, and the
 * fail-closed embedded-loss guard. They do not prove Foundry copied-world runtime.
 */
import assert from "node:assert/strict";
import {
	installMigrationTestHarness,
	resetMigrationTestHarness,
	createMockActor,
	getMockValidationCalls,
	setMockValidator
} from "./test-migration-foundry-harness.mjs";
import { createForcedReplacement } from "../scripts/migration-operators.mjs";
import { createMigrationRunState } from "../scripts/migration-identity.mjs";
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
		console.error(`  ${String(error?.message ?? error).split("\n").slice(0, 6).join("\n  ")}`);
	} finally {
		resetMigrationTestHarness();
	}
}

const LEGACY_ICON = name => `modules/sw5e/icons/packs/Feats/${name}.webp`;

function legacyEffect(id, name) {
	return {
		_id: id,
		name,
		img: LEGACY_ICON(name),
		changes: [{ key: "system.attributes.hp.bonuses.level", mode: 2, value: "1" }],
		disabled: false,
		duration: { rounds: 3 },
		transfer: true,
		description: `${name} description`,
		statuses: [],
		origin: null,
		flags: { sw5e: { custom: `${name}-flag` } }
	};
}

function featItem(id, name, effects=[]) {
	return {
		_id: id,
		name,
		type: "feat",
		img: "icons/svg/item-bag.svg",
		system: { description: { value: "", chat: "" }, type: { value: "feat", subtype: "" } },
		flags: { sw5e: { keep: id } },
		effects
	};
}

/** A legacy maneuver always takes the full-source path (type normalization). */
function legacyManeuver(id, name, effects=[]) {
	return {
		_id: id,
		name,
		type: "sw5e.maneuver",
		img: "icons/svg/sword.svg",
		system: { description: { value: "", chat: "" } },
		flags: {},
		effects
	};
}

function actorSource({ items=[], effects=[] }={}) {
	return {
		_id: "actor00000000001",
		name: "Legacy Pilot",
		type: "character",
		img: "icons/svg/mystery-man.svg",
		system: { attributes: { hp: { value: 10, max: 10 } } },
		flags: {},
		_stats: { systemId: "dnd5e", systemVersion: "6.1.2" },
		items,
		effects
	};
}

function assertEffectComplete(effect, name) {
	assert.ok(effect, `effect ${name} exists`);
	assert.equal(effect.name, name, `effect ${name} keeps its name`);
	assert.equal(effect.description, `${name} description`, `effect ${name} keeps its description`);
	assert.deepEqual(effect.flags?.sw5e, { custom: `${name}-flag` }, `effect ${name} keeps custom flags`);
	assert.equal(effect.duration?.rounds, 3, `effect ${name} keeps its duration`);
	assert.ok(Array.isArray(effect.changes) || Array.isArray(effect.system?.changes), `effect ${name} keeps its changes`);
	assert.ok(!String(effect.img).includes("modules/sw5e/"), `effect ${name} icon path is migrated`);
	assert.ok(String(effect.img).includes("sw5e-module"), `effect ${name} icon points at sw5e-module`);
}

function requireExport(name) {
	assert.equal(typeof migration[name], "function", `migration.mjs exports ${name}`);
	return migration[name];
}

/* -------------------------------------------- */
/*  A. Embedded-aware applyUpdateData            */
/* -------------------------------------------- */

await check("applyUpdateData merges embedded partials by _id and leaves untouched entries alone", () => {
	installMigrationTestHarness();
	const applyUpdateData = requireExport("applyUpdateData");
	const target = { effects: [legacyEffect("e1", "One"), legacyEffect("e2", "Two")] };
	applyUpdateData(target, { effects: [{ _id: "e1", img: "modules/sw5e-module/icons/x.webp" }] });
	assert.equal(target.effects.length, 2);
	assert.equal(target.effects[0].name, "One");
	assert.equal(target.effects[0].img, "modules/sw5e-module/icons/x.webp");
	assert.deepEqual(target.effects[1], legacyEffect("e2", "Two"));
});

await check("applyUpdateData appends unmatched embedded entries", () => {
	installMigrationTestHarness();
	const applyUpdateData = requireExport("applyUpdateData");
	const target = { items: [featItem("i1", "Kept")] };
	applyUpdateData(target, { items: [featItem("i2", "Added")] });
	assert.deepEqual(target.items.map(i => i._id), ["i1", "i2"]);
	assert.equal(target.items[0].name, "Kept");
});

await check("applyUpdateData merges item-embedded effects recursively", () => {
	installMigrationTestHarness();
	const applyUpdateData = requireExport("applyUpdateData");
	const target = { items: [featItem("i1", "Medic", [legacyEffect("e1", "Medic")])] };
	applyUpdateData(target, { items: [{ _id: "i1", effects: [{ _id: "e1", img: "modules/sw5e-module/icons/m.webp" }] }] });
	assert.equal(target.items[0].effects[0].name, "Medic");
	assert.equal(target.items[0].effects[0].img, "modules/sw5e-module/icons/m.webp");
});

await check("applyUpdateData keeps forced replacement of an embedded array", () => {
	installMigrationTestHarness();
	const applyUpdateData = requireExport("applyUpdateData");
	const target = { effects: [legacyEffect("e1", "One"), legacyEffect("e2", "Two")] };
	applyUpdateData(target, { effects: createForcedReplacement([{ _id: "e3", name: "Three" }]) });
	assert.deepEqual(target.effects, [{ _id: "e3", name: "Three" }]);
});

await check("applyUpdateData keeps deletion-key handling inside embedded entries the same as elsewhere", () => {
	installMigrationTestHarness();
	const applyUpdateData = requireExport("applyUpdateData");
	const plain = { flags: { a: 1 } };
	applyUpdateData(plain, { "flags.-=a": null });
	const embedded = { effects: [{ _id: "e1", name: "One", flags: { a: 1 } }] };
	applyUpdateData(embedded, { effects: [{ _id: "e1", "flags.-=a": null }] });
	assert.deepEqual(embedded.effects[0].flags, plain.flags);
	assert.equal(embedded.effects[0].name, "One");
});

await check("applyUpdateData leaves nested non-embedded arrays (system.advancement) with replace semantics", () => {
	installMigrationTestHarness();
	const applyUpdateData = requireExport("applyUpdateData");
	const target = { system: { advancement: [{ _id: "a1", type: "HitPoints" }, { _id: "a2", type: "Trait" }] } };
	applyUpdateData(target, { system: { advancement: [{ _id: "a1", type: "HitPoints", level: 1 }] } });
	assert.deepEqual(target.system.advancement, [{ _id: "a1", type: "HitPoints", level: 1 }]);
});

/* -------------------------------------------- */
/*  Migration transforms keep embedded data     */
/* -------------------------------------------- */

await check("migrateItemData full-source result keeps complete effects with migrated icons", () => {
	installMigrationTestHarness();
	const flags = { persistSourceMigration: false };
	const result = migration.migrateItemData(legacyManeuver("m1", "Parry", [legacyEffect("e1", "Parry")]), {}, flags);
	assert.equal(flags.persistSourceMigration, true, "legacy maneuver takes the full-source path");
	assert.equal(result.type, "sw5e-module.maneuver");
	assert.equal(result.effects.length, 1);
	assertEffectComplete(result.effects[0], "Parry");
});

await check("migrateActorData full-source result keeps every item and every effect complete", () => {
	installMigrationTestHarness();
	const source = actorSource({
		items: [
			featItem("i1", "Medic", [legacyEffect("e1", "Medic")]),
			featItem("i2", "Pathfinder", [legacyEffect("e2", "Pathfinder")]),
			legacyManeuver("m1", "Riposte", [legacyEffect("e3", "Riposte")])
		],
		effects: [legacyEffect("a1", "Darkness Charges")]
	});
	const flags = { persistSourceMigration: false };
	const result = migration.migrateActorData(structuredClone(source), {}, flags, { actorUuid: "Actor.actor00000000001" });
	assert.equal(flags.persistSourceMigration, true, "actor takes the full-source path");
	assert.deepEqual(result.items.map(i => i._id), ["i1", "i2", "m1"]);
	assertEffectComplete(result.items[0].effects[0], "Medic");
	assertEffectComplete(result.items[1].effects[0], "Pathfinder");
	assertEffectComplete(result.items[2].effects[0], "Riposte");
	assert.equal(result.effects.length, 1);
	assertEffectComplete(result.effects[0], "Darkness Charges");
	assert.deepEqual(result.items[0].flags.sw5e, { keep: "i1" }, "item custom flags preserved");
});

await check("a complete item source replaces the old owned item (obsolete fields removed)", () => {
	installMigrationTestHarness();
	const armor = {
		_id: "eq1",
		name: "Fiber armor",
		type: "equipment",
		system: { description: { value: "", chat: "" }, rarity: "rare", quantity: 1 },
		flags: {},
		effects: []
	};
	const flags = { persistSourceMigration: false };
	const result = migration.migrateActorData(actorSource({ items: [armor] }), {}, flags, {});
	assert.equal(flags.persistSourceMigration, true);
	const migrated = result.items.find(i => i._id === "eq1");
	assert.ok(migrated, "item kept");
	assert.equal(Object.hasOwn(migrated.system, "rarity"), false, "obsolete system.rarity removed by the complete source");
	assert.ok(migrated.system.rarities, "replacement field present");
	assert.equal(migrated.system.quantity, 1);
});

/* -------------------------------------------- */
/*  World, compendium and ActorDelta paths      */
/* -------------------------------------------- */

function legacyWorldActor() {
	return createMockActor({
		...actorSource({
			items: [
				featItem("i1", "Medic", [legacyEffect("e1", "Medic")]),
				legacyManeuver("m1", "Riposte", [])
			],
			effects: [legacyEffect("a1", "Darkness Charges")]
		})
	});
}

function capturingActor(mock) {
	const writes = [];
	const update = mock.update.bind(mock);
	mock.update = async (payload, options={}) => {
		writes.push({ payload: structuredClone(payload), options: { ...options } });
		return update(payload, options);
	};
	return writes;
}

await check("world migration writes a full-source actor payload with every embedded document intact", async () => {
	const actor = legacyWorldActor();
	const writes = capturingActor(actor);
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4", actors: [actor] });
	await migration.migrateWorld();
	const write = writes.find(w => w.options.recursive === false);
	assert.ok(write, "full-source actor write happened");
	assert.deepEqual(write.payload.items.map(i => i._id), ["i1", "m1"]);
	assertEffectComplete(write.payload.items[0].effects[0], "Medic");
	assertEffectComplete(write.payload.effects[0], "Darkness Charges");
	const run = migration.getLastMigrationRun();
	assert.equal(run.summary.completionState, "completed");
	assert.equal(run.documentFailures.length, 0);
});

function stubPack(documentName, docs) {
	return {
		collection: `world.test-${documentName.toLowerCase()}`,
		documentName,
		locked: false,
		metadata: { packageType: "world" },
		index: new Map(docs.map(d => [d._id, d])),
		async configure({ locked }) { this.locked = locked; },
		async migrate() {},
		async getIndex() { return []; },
		async getDocuments() { return docs; }
	};
}

await check("compendium Actor migration keeps every embedded document", async () => {
	const actor = legacyWorldActor();
	const writes = capturingActor(actor);
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0" });
	const run = createMigrationRunState();
	await migration.migrateCompendium(stubPack("Actor", [actor]), run);
	const write = writes.find(w => w.options.recursive === false);
	assert.ok(write, "compendium actor full-source write happened");
	assert.deepEqual(write.payload.items.map(i => i._id), ["i1", "m1"]);
	assertEffectComplete(write.payload.items[0].effects[0], "Medic");
	assertEffectComplete(write.payload.effects[0], "Darkness Charges");
	assert.equal(run.documentFailures.length, 0);
});

await check("compendium Item migration keeps the item's effects complete", async () => {
	const source = legacyManeuver("m1", "Parry", [legacyEffect("e1", "Parry")]);
	const writes = [];
	const doc = {
		...structuredClone(source),
		id: "m1",
		uuid: "Compendium.world.test-item.Item.m1",
		effects: { contents: [], get() { return null; }, [Symbol.iterator]: function* () {} },
		toObject() { return structuredClone(source); },
		async update(payload, options={}) { writes.push({ payload: structuredClone(payload), options }); }
	};
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0" });
	const run = createMigrationRunState();
	await migration.migrateCompendium(stubPack("Item", [doc]), run);
	assert.equal(writes.length, 1, "compendium item written");
	assert.equal(writes[0].payload.type, "sw5e-module.maneuver");
	assertEffectComplete(writes[0].payload.effects[0], "Parry");
	assert.equal(run.documentFailures.length, 0);
});

await check("unlinked-token ActorDelta migration produces complete item and effect overrides", async () => {
	const baseSource = actorSource({ items: [featItem("i1", "Medic", [])], effects: [] });
	const base = createMockActor(baseSource);
	const deltaState = {
		_id: "delta1",
		items: [featItem("t1", "Token Gear", [legacyEffect("e9", "Token Gear")])],
		effects: [legacyEffect("a9", "Token Aura")]
	};
	const writes = [];
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4" });
	class TokenModel extends globalThis.foundry.abstract.DataModel {}
	const synthetic = () => {
		const s = structuredClone(baseSource);
		s.items = [...s.items, ...structuredClone(deltaState.items)];
		s.effects = structuredClone(deltaState.effects);
		return s;
	};
	const token = Object.assign(new TokenModel(), {
		id: "tok1", _id: "tok1", actorLink: false, actorId: base._id, baseActor: base,
		delta: {
			id: "delta1",
			toObject() { return structuredClone(deltaState); },
			async update(payload, options={}) { writes.push({ payload: structuredClone(payload), options }); }
		},
		get isLinked() { return false; },
		actor: { id: base._id, name: "Legacy Pilot", uuid: "Scene.s.Token.tok1.Actor.x", items: base.items, effects: base.effects, toObject: synthetic },
		toObject() { return { _id: "tok1", actorId: base._id, actorLink: false }; }
	});
	const scene = { id: "s", name: "Hangar", tokens: [token], async update() {}, toObject() { return { _id: "s", name: "Hangar", tokens: [] }; } };
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4", actors: [base], scenes: [scene] });
	globalThis.foundry.abstract.DataModel = TokenModel;
	token.delta.parent = token;
	await migration.migrateWorld();
	assert.equal(migration.getLastMigrationRun().documentFailures.length, 0, "guard accepted the delta write");
	const write = writes.find(w => Array.isArray(w.payload.items) || Array.isArray(w.payload.effects));
	assert.ok(write, "delta write with embedded overrides happened");
	assert.equal(write.options.recursive, true, "delta written recursively");
	const tokenGear = write.payload.items?.find(i => i._id === "t1");
	assert.ok(tokenGear, "token-local item kept");
	assert.ok(!tokenGear._tombstone, "token-local item not tombstoned");
	assertEffectComplete(tokenGear.effects[0], "Token Gear");
	const aura = write.payload.effects?.find(e => e._id === "a9");
	assertEffectComplete(aura, "Token Aura");
});

/* -------------------------------------------- */
/*  B. Fail-closed embedded-loss guard          */
/* -------------------------------------------- */

function liveActorWith({ items=["i1", "i2"], effects=["a1"], invalidItems=[] }={}) {
	const actor = createMockActor(actorSource({
		items: items.map(id => featItem(id, id, [])),
		effects: effects.map(id => legacyEffect(id, id))
	}));
	actor.items.invalidDocumentIds = new Set(invalidItems);
	return actor;
}

function fullCandidate(document, payload) {
	return {
		documentType: "Actor",
		documentId: document._id,
		document,
		beforeSource: document.toObject(),
		preparedUpdate: payload,
		writePayload: payload,
		options: { diff: false, recursive: false },
		persistSourceMigration: true,
		caller: "test",
		logName: "Legacy Pilot",
		actorId: document._id
	};
}

function guardRun() {
	const run = createMigrationRunState();
	run.phase = "write";
	return run;
}

await check("guard refuses a full-source payload missing a live item", () => {
	installMigrationTestHarness();
	const actor = liveActorWith();
	const payload = actor.toObject();
	payload.items = payload.items.filter(i => i._id !== "i2");
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, payload)), false);
	assert.equal(run.summary.collectionLossSkips, 1);
	assert.equal(run.documentFailures.length, 1);
});

await check("guard refuses a full-source payload that omits an embedded collection entirely", () => {
	installMigrationTestHarness();
	const actor = liveActorWith();
	const payload = actor.toObject();
	delete payload.effects;
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, payload)), false);
	assert.equal(run.documentFailures.length, 1);
});

await check("guard refuses a payload missing an invalid (hidden) embedded document", () => {
	installMigrationTestHarness();
	const actor = liveActorWith({ invalidItems: ["hidden1"] });
	const payload = actor.toObject();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, payload)), false);
	assert.equal(run.documentFailures.length, 1);
});

await check("guard refuses a payload whose item drops an embedded effect", () => {
	installMigrationTestHarness();
	const actor = createMockActor(actorSource({ items: [featItem("i1", "Medic", [legacyEffect("e1", "Medic")])] }));
	const payload = actor.toObject();
	payload.items[0].effects = [];
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, payload)), false);
});

function mockCollection(entries=[], invalid=[]) {
	const docs = entries.map(entry => ({ ...entry, id: entry._id, effects: mockCollection(entry.effects ?? []) }));
	return {
		contents: docs,
		invalidDocumentIds: new Set(invalid),
		get(id) { return docs.find(doc => doc.id === id); }
	};
}

/**
 * Stub of Foundry 14 `Document.fromSource(source, {strict, dropInvalidEmbedded})`.
 * `fail` throws as strict construction does; `drop` and `markInvalid` model a
 * construction that drops or hides a child. The stub mutates the source it is given,
 * so the guard must pass a clone.
 */
function installValidatingActorClass({ fail=null, drop=null, markInvalid=null, throws=false }={}) {
	const calls = [];
	globalThis.CONFIG.Actor.documentClass = class Actor {
		static fromSource(source, options={}) {
			calls.push(options);
			if ( throws ) throw new Error("validator exploded");
			if ( (options.strict === true) && (options.dropInvalidEmbedded === false)
				&& (source.items ?? []).some(i => i._id === fail) ) {
				throw new Error(`Actor validation errors: items.${fail}.effects.0.name: may not be undefined`);
			}
			if ( drop ) source.items = source.items.filter(i => i._id !== drop);
			const valid = (source.items ?? []).filter(i => i._id !== markInvalid);
			return {
				items: mockCollection(valid, markInvalid ? [markInvalid] : []),
				effects: mockCollection(source.effects ?? [])
			};
		}
	};
	return calls;
}

await check("guard refuses a payload that fails isolated validation", () => {
	installMigrationTestHarness();
	installValidatingActorClass({ fail: "i2" });
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, actor.toObject())), false);
	assert.match(String(run.documentFailures[0]?.message ?? run.documentFailures[0]?.originalMessage ?? ""), /i2|collection|validation/i);
});

await check("guard validates with strict construction and dropInvalidEmbedded false", () => {
	installMigrationTestHarness();
	const calls = installValidatingActorClass();
	const actor = liveActorWith();
	migration.isCollectionLossSafeCandidate(guardRun(), fullCandidate(actor, actor.toObject()));
	assert.equal(calls.length, 1);
	assert.equal(calls[0].strict, true);
	assert.equal(calls[0].dropInvalidEmbedded, false);
});

await check("guard refuses a payload whose child is dropped during validation", () => {
	installMigrationTestHarness();
	installValidatingActorClass({ drop: "i1" });
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, actor.toObject())), false);
});

await check("guard refuses a payload whose validated clone holds an invalid child", () => {
	installMigrationTestHarness();
	installValidatingActorClass({ markInvalid: "i2" });
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, actor.toObject())), false);
});

function recursiveCandidate(document, payload) {
	return { ...fullCandidate(document, payload), options: { enforceTypes: false, diff: true, render: false }, persistSourceMigration: false };
}

await check("guard applies a recursive payload to an isolated copy, never the live document or the payload", () => {
	installMigrationTestHarness();
	const actor = liveActorWith();
	const liveBefore = actor.toObject();
	// A new effect without a name: the isolated update rejects it.
	const payload = { items: [{ _id: "i1", effects: [{ _id: "e1", img: "x.webp" }] }] };
	const before = structuredClone(payload);
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, payload)), false);
	assert.deepEqual(payload, before, "write payload unchanged by verification");
	assert.deepEqual(actor.toObject(), liveBefore, "live document unchanged by verification");
	const calls = getMockValidationCalls();
	assert.deepEqual(calls.find(c => c.api === "fromSource")?.options, { strict: false });
	assert.deepEqual(calls.find(c => c.api === "updateSource")?.options, { recursive: true, dropInvalidEmbedded: false });
	assert.equal(run.documentFailures.length, 1);
});

await check("guard accepts a recursive payload whose isolated result keeps every embedded document", () => {
	installMigrationTestHarness();
	const actor = createMockActor(actorSource({ items: [featItem("i1", "Medic", [legacyEffect("e1", "Medic")])] }));
	const payload = { items: [{ _id: "i1", effects: [{ _id: "e1", img: "modules/sw5e-module/icons/m.webp" }] }] };
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), recursiveCandidate(actor, payload)), true);
});

await check("guard refuses a recursive payload that force-replaces an embedded collection without an ID", () => {
	installMigrationTestHarness();
	const actor = liveActorWith();
	const payload = { items: createForcedReplacement([featItem("i1", "i1")]) };
	const candidate = { ...fullCandidate(actor, payload), options: { diff: true }, persistSourceMigration: false };
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), candidate), false);
});

await check("guard validates an isolated clone and never mutates the payload or live document", () => {
	installMigrationTestHarness();
	installValidatingActorClass({ drop: "i1" });
	const actor = liveActorWith();
	const payload = actor.toObject();
	const before = structuredClone(payload);
	migration.isCollectionLossSafeCandidate(guardRun(), fullCandidate(actor, payload));
	assert.deepEqual(payload, before, "payload unchanged");
	assert.equal(actor.items.size, 2, "live collection unchanged");
});

await check("guard turns a validation exception into a recorded failure instead of throwing", () => {
	installMigrationTestHarness();
	installValidatingActorClass({ throws: true });
	const actor = liveActorWith();
	const run = guardRun();
	let result;
	assert.doesNotThrow(() => { result = migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, actor.toObject())); });
	assert.equal(result, false);
	assert.equal(run.documentFailures.length, 1);
});

await check("guard accepts a complete, valid payload", () => {
	installMigrationTestHarness();
	installValidatingActorClass();
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, actor.toObject())), true);
	assert.equal(run.documentFailures.length, 0);
});

/* -------------------------------------------- */
/*  Fail-closed when validation is unavailable  */
/* -------------------------------------------- */

function lastViolationReason(run) {
	const failure = run.documentFailures.at(-1);
	return JSON.stringify(failure?.originalError?.violations ?? failure?.violations ?? failure ?? "");
}

await check("guard refuses a full-source write when no document class can validate it", () => {
	installMigrationTestHarness();
	globalThis.CONFIG.Actor.documentClass = class Actor {};
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, fullCandidate(actor, actor.toObject())), false);
	assert.match(lastViolationReason(run), /validation unavailable/);
});

await check("guard refuses a recursive write when no isolated copy can be built", () => {
	installMigrationTestHarness();
	delete globalThis.CONFIG.Actor;
	const actor = createMockActor(actorSource({ items: [featItem("i1", "Medic", [legacyEffect("e1", "Medic")])] }));
	const run = guardRun();
	const payload = { items: [{ _id: "i1", effects: [{ _id: "e1", img: "modules/sw5e-module/icons/m.webp" }] }] };
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, payload)), false);
	assert.match(lastViolationReason(run), /validation unavailable/);
});

await check("guard refuses a recursive write when the isolated copy cannot apply updates", () => {
	installMigrationTestHarness();
	globalThis.CONFIG.Actor.documentClass = class Actor { static fromSource(source) { return { _source: source }; } };
	const actor = createMockActor(actorSource({ items: [featItem("i1", "Medic", [])] }));
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, { items: [{ _id: "i1", img: "x.webp" }] })), false);
	assert.match(lastViolationReason(run), /validation unavailable/);
});

/* -------------------------------------------- */
/*  Embedded documents dropped by the update    */
/* -------------------------------------------- */

/** Wrap the harness Actor class so updateSource drops or hides an entry after merging. */
function installLossyActorUpdate({ dropItem=null, dropItemEffect=null, invalidateItem=null }={}) {
	const Base = globalThis.CONFIG.Actor.documentClass;
	globalThis.CONFIG.Actor.documentClass = class LossyActor extends Base {
		updateSource(changes, options) {
			const diff = super.updateSource(changes, options);
			if ( dropItem ) this._source.items = this._source.items.filter(item => item._id !== dropItem);
			if ( dropItemEffect ) {
				const [itemId, effectId] = dropItemEffect;
				const item = this._source.items.find(entry => entry._id === itemId);
				item.effects = item.effects.filter(effect => effect._id !== effectId);
			}
			if ( invalidateItem ) this.items.invalidDocumentIds.add(invalidateItem);
			return diff;
		}
	};
}

await check("guard refuses a recursive write whose isolated result drops an existing item", () => {
	installMigrationTestHarness();
	installLossyActorUpdate({ dropItem: "i2" });
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, { items: [{ _id: "i1", img: "x.webp" }] })), false);
	assert.match(lastViolationReason(run), /isolated-update/);
	assert.match(lastViolationReason(run), /i2/);
});

await check("guard refuses a recursive write whose isolated result drops a newly supplied item", () => {
	installMigrationTestHarness();
	installLossyActorUpdate({ dropItem: "i9" });
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, { items: [featItem("i9", "New Gear")] })), false);
	assert.match(lastViolationReason(run), /i9/);
});

await check("guard refuses a recursive write whose isolated result drops an item effect", () => {
	installMigrationTestHarness();
	installLossyActorUpdate({ dropItemEffect: ["i1", "e1"] });
	const actor = createMockActor(actorSource({ items: [featItem("i1", "Medic", [legacyEffect("e1", "Medic")])] }));
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, { items: [{ _id: "i1", img: "x.webp" }] })), false);
	assert.match(lastViolationReason(run), /items\.i1\.effects/);
});

await check("guard refuses a recursive write that leaves an embedded document invalid", () => {
	installMigrationTestHarness();
	installLossyActorUpdate({ invalidateItem: "i1" });
	const actor = liveActorWith();
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, recursiveCandidate(actor, { items: [{ _id: "i1", img: "x.webp" }] })), false);
	assert.match(lastViolationReason(run), /invalid after the update/);
});

await check("guard keeps a pre-existing invalid embedded document out of the newly-invalid check", () => {
	installMigrationTestHarness();
	setMockValidator((documentName, entry) => (entry?._id === "bad1" ? `${documentName}.system: invalid` : null));
	const source = actorSource({ items: [featItem("i1", "Medic", []), featItem("bad1", "Broken", [])] });
	const actor = createMockActor(source);
	actor.items.invalidDocumentIds = new Set(["bad1"]);
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), recursiveCandidate(actor, { items: [{ _id: "i1", img: "x.webp" }] })), true);
});

/* -------------------------------------------- */
/*  ActorDelta writes                           */
/* -------------------------------------------- */

/** A live unlinked token with its base actor, live ActorDelta and live synthetic actor. */
function deltaToken({ baseItems=[featItem("i1", "Medic", [legacyEffect("e1", "Medic")]), featItem("i2", "Pathfinder", [])],
	baseEffects=[legacyEffect("a1", "Base Aura")], delta={}, linked=false, withBase=true, id="tok1" }={}) {
	const base = createMockActor(actorSource({ items: baseItems, effects: baseEffects }));
	const token = { id, _id: id, actorLink: linked, actorId: base._id, baseActor: withBase ? base : null };
	token.delta = new globalThis.CONFIG.ActorDelta.documentClass(structuredClone({ _id: null, ...delta }), { parent: token });
	token.actor = linked ? base : token.delta.syntheticActor;
	return { base, token };
}

function deltaCandidate(token, payload) {
	return {
		documentType: "ActorDelta",
		documentId: token.id,
		document: token.delta,
		beforeSource: token.delta.toObject(),
		preparedUpdate: payload,
		writePayload: payload,
		options: { enforceTypes: false, diff: true, recursive: true, render: false },
		persistSourceMigration: false,
		caller: "test",
		logName: "Token Pilot",
		tokenId: token.id
	};
}

function liveTokenSnapshot(token, base) {
	return JSON.stringify({ delta: token.delta.toObject(), synthetic: token.actor?.toObject?.(), base: base.toObject() });
}

const TOKEN_DELTA = {
	items: [featItem("t1", "Token Gear", [legacyEffect("e9", "Token Gear")]), { _id: "i2", _tombstone: true }],
	effects: [legacyEffect("a9", "Token Aura")]
};

await check("guard accepts safe ActorDelta changes and never touches the live token, delta, synthetic or base actor", () => {
	installMigrationTestHarness();
	const { base, token } = deltaToken({ delta: TOKEN_DELTA });
	const before = liveTokenSnapshot(token, base);
	const payload = { items: [{ _id: "t1", effects: [{ _id: "e9", img: "modules/sw5e-module/icons/g.webp" }] }] };
	const payloadBefore = structuredClone(payload);
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), deltaCandidate(token, payload)), true);
	assert.equal(liveTokenSnapshot(token, base), before, "live documents unchanged");
	assert.deepEqual(payload, payloadBefore, "payload unchanged");
});

await check("guard refuses an ActorDelta write that newly tombstones an inherited item", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, { items: [{ _id: "i1", _tombstone: true }] })), false);
	assert.match(lastViolationReason(run), /new ActorDelta tombstone/);
});

await check("guard refuses ActorDelta changes that drop a managed item's effects (nested)", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	const payload = { items: [{ _id: "t1", effects: createForcedReplacement([]) }] };
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, payload)), false);
	assert.match(lastViolationReason(run), /items\.t1\.effects/);
});

await check("guard refuses ActorDelta changes that replace the delta items and lose a tombstone", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	const payload = { items: createForcedReplacement([featItem("t1", "Token Gear", [legacyEffect("e9", "Token Gear")])]) };
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, payload)), false);
	assert.match(lastViolationReason(run), /i2/);
});

await check("guard refuses ActorDelta changes that drop an inherited item effect from the synthetic actor", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	// Adopting inherited i1 into the delta with no effects removes inherited effect e1.
	const payload = { items: [{ ...featItem("i1", "Medic"), effects: [] }] };
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, payload)), false);
	assert.match(lastViolationReason(run), /synthetic-actor/);
});

await check("guard refuses ActorDelta changes whose new item is dropped during the update (fails validation)", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, { items: [{ _id: "sw5eGuardFault01", type: "loot" }] })), false);
	assert.match(lastViolationReason(run), /sw5eGuardFault01/);
});

await check("guard accepts an invalid change to an existing delta item that the update ignores (nothing lost)", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), deltaCandidate(token, { items: [{ _id: "t1", name: null }] })), true);
});

await check("guard keeps an existing ActorDelta tombstone: an update to it is ignored, not lost", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), deltaCandidate(token, { items: [{ _id: "i2", name: "Revived?" }] })), true);
});

await check("guard verifies ActorDelta changes without a base actor through BaseActorDelta", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA, withBase: false });
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(),
		deltaCandidate(token, { items: [{ _id: "t1", img: "x.webp" }] })), true);
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, { items: [{ _id: "t1", _tombstone: true }] })), false);
	assert.match(lastViolationReason(run), /new ActorDelta tombstone/);
});

await check("guard refuses ActorDelta verification when it is unavailable", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA, withBase: false });
	delete globalThis.foundry.documents;
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, { items: [{ _id: "t1", img: "x.webp" }] })), false);
	assert.match(lastViolationReason(run), /validation unavailable/);
	installMigrationTestHarness();
	const linked = deltaToken({ delta: TOKEN_DELTA, linked: true });
	const linkedRun = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(linkedRun, deltaCandidate(linked.token, { items: [{ _id: "t1", img: "x.webp" }] })), false);
	assert.match(lastViolationReason(linkedRun), /linked token/);
	assert.equal(linked.base.items.get("t1"), undefined, "linked base actor not updated");
});

/* -------------------------------------------- */
/*  Scene token delta writes                    */
/* -------------------------------------------- */

function sceneWithTokens(tokens) {
	const list = [...tokens];
	list.get = id => list.find(token => token.id === id);
	return { id: "scene1", _id: "scene1", name: "Hangar", tokens: list, uuid: "Scene.scene1" };
}

function sceneCandidate(scene, payload) {
	return {
		documentType: "Scene",
		documentId: scene.id,
		document: scene,
		beforeSource: { _id: scene.id, tokens: scene.tokens.map(token => ({ _id: token.id, delta: token.delta.toObject() })) },
		preparedUpdate: payload,
		writePayload: payload,
		options: { enforceTypes: false, render: false },
		persistSourceMigration: false,
		caller: "test",
		logName: scene.name,
		sceneId: scene.id
	};
}

await check("guard accepts a safe Scene token delta write", () => {
	installMigrationTestHarness();
	const { base, token } = deltaToken({ delta: TOKEN_DELTA });
	const scene = sceneWithTokens([token]);
	const before = liveTokenSnapshot(token, base);
	const payload = { tokens: [{ _id: "tok1", delta: { ...structuredClone(TOKEN_DELTA), _id: null } }] };
	assert.equal(migration.isCollectionLossSafeCandidate(guardRun(), sceneCandidate(scene, payload)), true);
	assert.equal(liveTokenSnapshot(token, base), before, "live documents unchanged");
});

await check("guard refuses a Scene token delta write that drops a managed item's effects", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	const payload = { tokens: [{ _id: "tok1", delta: { items: [{ _id: "t1", effects: createForcedReplacement([]) }] } }] };
	assert.equal(migration.isCollectionLossSafeCandidate(run, sceneCandidate(sceneWithTokens([token]), payload)), false);
	assert.match(lastViolationReason(run), /scene-token-delta/);
	assert.match(lastViolationReason(run), /tok1/);
});

await check("guard refuses a Scene token delta write that tombstones an inherited item", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const run = guardRun();
	const payload = { tokens: [{ _id: "tok1", img: "x.webp", delta: { items: [{ _id: "i1", _tombstone: true }] } }] };
	assert.equal(migration.isCollectionLossSafeCandidate(run, sceneCandidate(sceneWithTokens([token]), payload)), false);
});

await check("guard refuses Scene token delta writes it cannot verify (missing token, delta replacement)", () => {
	installMigrationTestHarness();
	const { token } = deltaToken({ delta: TOKEN_DELTA });
	const scene = sceneWithTokens([token]);
	const missing = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(missing,
		sceneCandidate(scene, { tokens: [{ _id: "ghost", delta: { items: [{ _id: "t1", img: "x.webp" }] } }] })), false);
	assert.match(lastViolationReason(missing), /token not found/);
	const replaced = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(replaced,
		sceneCandidate(scene, { tokens: [{ _id: "tok1", delta: createForcedReplacement({ items: [] }) }] })), false);
	assert.match(lastViolationReason(replaced), /removal or replacement/);
});

/** A world/compendium Scene document whose single token carries a legacy-icon delta. */
function migratableScene() {
	const { base, token } = deltaToken({ delta: TOKEN_DELTA });
	class TokenModel extends globalThis.foundry.abstract.DataModel {}
	globalThis.foundry.abstract.DataModel = TokenModel;
	Object.setPrototypeOf(token, TokenModel.prototype);
	token.toObject = () => ({ _id: token.id, actorId: base._id, actorLink: false, delta: token.delta.toObject() });
	const writes = [];
	token.delta.update = async (payload, options={}) => { writes.push({ type: "ActorDelta", payload: structuredClone(payload), options }); };
	const scene = sceneWithTokens([token]);
	scene.toObject = () => ({ _id: scene.id, name: scene.name, tokens: [token.toObject()] });
	scene.update = async (payload, options={}) => { writes.push({ type: "Scene", payload: structuredClone(payload), options }); };
	return { base, token, scene, writes };
}

await check("world migration verifies and writes a Scene token delta update", async () => {
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4" });
	const { base, scene, writes } = migratableScene();
	const DataModel = globalThis.foundry.abstract.DataModel;
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4",
		actors: [base], scenes: [scene] });
	globalThis.foundry.abstract.DataModel = DataModel;
	await migration.migrateWorld();
	const run = migration.getLastMigrationRun();
	assert.equal(run.documentFailures.length, 0, JSON.stringify(run.documentFailures.map(f => f.message ?? f.originalMessage)));
	const sceneWrite = writes.find(w => w.type === "Scene");
	assert.ok(sceneWrite, "Scene write happened");
	const delta = sceneWrite.payload.tokens[0].delta;
	assertEffectComplete(delta.items.find(i => i._id === "t1").effects[0], "Token Gear");
	assert.ok(delta.items.find(i => i._id === "i2")?._tombstone, "existing tombstone kept");
});

await check("world migration refuses an unsafe Scene token delta write and keeps the stamp", async () => {
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4" });
	const { base, scene, writes } = migratableScene();
	const DataModel = globalThis.foundry.abstract.DataModel;
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4",
		actors: [base], scenes: [scene] });
	globalThis.foundry.abstract.DataModel = DataModel;
	globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = { forceEmbedDropForId: scene.id };
	await migration.migrateWorld();
	const run = migration.getLastMigrationRun();
	assert.equal(writes.filter(w => w.type === "Scene").length, 0, "unsafe Scene write refused");
	assert.ok(run.documentFailures.some(f => f.documentId === scene.id));
	assert.equal(run.summary.completionState, "completed-with-errors");
	assert.equal(game.settings.get("sw5e-module", "moduleMigrationVersion"), "1.2.4", "stamp not advanced");
});

await check("compendium Scene migration verifies token deltas and refuses an unsafe one", async () => {
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0" });
	const safe = migratableScene();
	const DataModel = globalThis.foundry.abstract.DataModel;
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", actors: [safe.base] });
	globalThis.foundry.abstract.DataModel = DataModel;
	const run = createMigrationRunState();
	await migration.migrateCompendium(stubPack("Scene", [safe.scene]), run);
	assert.equal(run.documentFailures.length, 0, "safe compendium Scene accepted");
	assert.equal(safe.writes.filter(w => w.type === "Scene").length, 1, "compendium Scene written");

	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0" });
	const unsafe = migratableScene();
	const DataModel2 = globalThis.foundry.abstract.DataModel;
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", actors: [unsafe.base] });
	globalThis.foundry.abstract.DataModel = DataModel2;
	globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = { forceEmbedCorruptForId: unsafe.scene.id };
	const unsafeRun = createMigrationRunState();
	await migration.migrateCompendium(stubPack("Scene", [unsafe.scene]), unsafeRun);
	assert.equal(unsafe.writes.filter(w => w.type === "Scene").length, 0, "unsafe compendium Scene refused");
	assert.equal(unsafeRun.documentFailures.length, 1);
});

/* -------------------------------------------- */
/*  Native Foundry 14.371 ForcedReplacement     */
/* -------------------------------------------- */

/**
 * The Foundry 14.371 operator shape (foundry.mjs, ForcedReplacement.create): a Proxy over
 * an operator instance whose traps forward to the wrapped value, so an array value
 * answers `.every`, `.length` and indices while `Array.isArray` is false.
 */
function installNativeForcedReplacement() {
	const VALUE = Symbol("DataFieldOperatorValue");
	class DataFieldOperator {
		constructor(value) { this[VALUE] = value; }
		static get(value) { return value instanceof DataFieldOperator ? value[VALUE] : value; }
	}
	class ForcedReplacement extends DataFieldOperator {
		constructor(value) { super(ForcedReplacement.get(value)); }
		static create(value) {
			return new Proxy(new ForcedReplacement(value), {
				get(target, prop, receiver) {
					if ( Reflect.has(target, prop) ) return Reflect.get(target, prop, receiver);
					const v = target[VALUE];
					if ( v && (typeof v === "object") ) return Reflect.get(v, prop, receiver);
				},
				has(target, key) {
					if ( Reflect.has(target, key) ) return true;
					const v = target[VALUE];
					if ( v && (typeof v === "object") ) return Reflect.has(v, key);
				},
				ownKeys(target) {
					const v = target[VALUE];
					return (v && (typeof v === "object")) ? Reflect.ownKeys(v) : [];
				},
				getOwnPropertyDescriptor(target, prop) {
					const v = target[VALUE];
					if ( v && (typeof v === "object") ) {
						const descriptor = Reflect.getOwnPropertyDescriptor(v, prop);
						if ( descriptor?.configurable === false ) Object.defineProperty(target, prop, descriptor);
						return descriptor;
					}
				}
			});
		}
	}
	globalThis.foundry.data.operators.ForcedReplacement = ForcedReplacement;
	globalThis._replace = ForcedReplacement.create;
	return ForcedReplacement;
}

await check("applyUpdateData treats the native 14.371 ForcedReplacement as a replacement, not an embedded merge", () => {
	installMigrationTestHarness();
	installNativeForcedReplacement();
	const replacement = createForcedReplacement([{ _id: "e3", name: "Three" }]);
	assert.equal(Array.isArray(replacement), false, "native operator is not an array");
	assert.equal(typeof replacement.every, "function", "native operator forwards array methods");
	const target = { effects: [legacyEffect("e1", "One"), legacyEffect("e2", "Two")] };
	requireExport("applyUpdateData")(target, { effects: replacement });
	assert.deepEqual(target.effects, [{ _id: "e3", name: "Three" }]);
	const nested = { items: [featItem("i1", "Medic", [legacyEffect("e1", "Medic")])] };
	requireExport("applyUpdateData")(nested, { items: [{ _id: "i1", effects: createForcedReplacement([]) }] });
	assert.deepEqual(nested.items[0].effects, [], "nested native replacement replaces item effects");
	assert.equal(nested.items[0].name, "Medic", "item merged around the replacement");
});

await check("guard verifies native ForcedReplacement payloads on a rebuilt copy and refuses the loss", () => {
	installMigrationTestHarness();
	const ForcedReplacement = installNativeForcedReplacement();
	const { base, token } = deltaToken({ delta: TOKEN_DELTA });
	const before = liveTokenSnapshot(token, base);
	const inner = [];
	const payload = { items: [{ _id: "t1", effects: ForcedReplacement.create(inner) }] };
	const run = guardRun();
	assert.equal(migration.isCollectionLossSafeCandidate(run, deltaCandidate(token, payload)), false);
	assert.match(lastViolationReason(run), /items\.t1\.effects/);
	assert.ok(payload.items[0].effects instanceof ForcedReplacement, "payload operator kept");
	assert.equal(ForcedReplacement.get(payload.items[0].effects), inner, "payload operator value is the original array");
	assert.deepEqual(inner, [], "payload operator value not modified");
	assert.equal(liveTokenSnapshot(token, base), before, "live documents unchanged");
});

await check("a refused world write leaves the actor intact, records the failure and keeps the stamp", async () => {
	const actor = legacyWorldActor();
	const writes = capturingActor(actor);
	installMigrationTestHarness({ moduleVersion: "2.0.5", needsMigrationVersion: "2.0.0", moduleMigrationVersion: "1.2.4", actors: [actor] });
	globalThis.__SW5E_MIGRATION_TEST_HOOKS__ = { forceEmbedDropForId: actor._id };
	await migration.migrateWorld();
	const run = migration.getLastMigrationRun();
	assert.equal(writes.filter(w => w.options.recursive === false).length, 0, "unsafe write refused");
	assert.equal(actor.items.size, 2, "persisted items unchanged");
	assert.equal(actor.effects.size, 1, "persisted effects unchanged");
	assert.equal(run.summary.collectionLossSkips, 1);
	assert.ok(run.documentFailures.some(f => f.documentId === actor._id));
	assert.equal(run.summary.completionState, "completed-with-errors");
	assert.notEqual(run.summary.stampPersisted, true);
	assert.equal(game.settings.get("sw5e-module", "moduleMigrationVersion"), "1.2.4", "stamp not advanced");
});

console.log(`${passed} passed, ${failed} failed`);
if ( failed ) process.exit(1);
