#!/usr/bin/env node
/**
 * A world character whose crew flag names a deleted ship must remain deployable.
 * The missing ship is skipped. A ship that still exists is still cleared first.
 */
import assert from "node:assert/strict";
import {
	buildAvailableStarshipCrewChoices,
	buildVehicleAvailableActors,
	canCurrentUserDeployStarshipCrewRole,
	deployStarshipCrew
} from "../scripts/starship-character.mjs";

const previousFromUuid = globalThis.fromUuidSync;
const previousGame = globalThis.game;

function deployment() {
	return {
		pilot: { value: null, active: false },
		crew: { items: [], active: false },
		passenger: { items: [], active: false },
		active: { value: null }
	};
}

function applyDeploymentUpdate(starship, data) {
	const prefix = "flags.sw5e.legacyStarshipActor.system.attributes.deployment";
	const dep = starship.flags.sw5e.legacyStarshipActor.system.attributes.deployment;
	if ( `${prefix}.pilot.value` in data ) dep.pilot.value = data[`${prefix}.pilot.value`];
	if ( `${prefix}.crew.items` in data ) dep.crew.items = Array.from(data[`${prefix}.crew.items`]);
	if ( `${prefix}.passenger.items` in data ) dep.passenger.items = Array.from(data[`${prefix}.passenger.items`]);
}

function makeShip(id, name) {
	const ship = {
		documentName: "Actor",
		type: "vehicle",
		id,
		uuid: `Actor.${id}`,
		name,
		flags: {
			sw5e: {
				legacyStarshipActor: {
					type: "starship",
					system: { attributes: { deployment: deployment() } }
				},
				starship: { crewProfiles: {} }
			}
		},
		canUserModify() { return true; },
		async update(data) {
			applyDeploymentUpdate(this, data);
			return this;
		}
	};
	return ship;
}

function makeCrew(id, name, flag = null) {
	return {
		documentName: "Actor",
		type: "character",
		id,
		uuid: `Actor.${id}`,
		name,
		img: "icons/svg/mystery-man.svg",
		flags: { sw5e: flag ? { starshipDeployment: flag } : {} },
		canUserModify() { return true; },
		async update(data) {
			const key = "flags.sw5e.starshipDeployment";
			if ( key in data ) this.flags.sw5e.starshipDeployment = data[key];
			if ( data["flags.sw5e.-=starshipDeployment"] === null ) delete this.flags.sw5e.starshipDeployment;
			return this;
		}
	};
}

let passed = 0;
function test(name, fn) {
	const result = fn();
	if ( result && typeof result.then === "function" ) throw new Error(`Async test ${name}`);
	passed += 1;
	console.log(`ok - ${name}`);
}
async function testAsync(name, fn) {
	await fn();
	passed += 1;
	console.log(`ok - ${name}`);
}

globalThis.game = { user: { isGM: true }, actors: [] };

try {
	const ship = makeShip("shipA", "Ship A");
	const other = makeShip("shipB", "Ship B");
	const stale = makeCrew("stale", "Stale Hero", {
		starshipUuid: "Actor.missingship00001",
		starshipName: "Gone",
		roles: ["crew"]
	});
	const plain = makeCrew("plain", "Plain Hero");
	const known = new Map([ship, other, stale, plain].map(actor => [actor.uuid, actor]));
	game.actors = [ship, other, stale, plain];
	game.actors.get = () => null;
	globalThis.fromUuidSync = uuid => known.get(uuid) ?? null;

	test("a deleted previous ship does not hide the character", () => {
		assert.equal(canCurrentUserDeployStarshipCrewRole(ship, stale, "crew"), true);
		const names = buildAvailableStarshipCrewChoices(ship).map(choice => choice.name);
		assert.ok(names.includes("Stale Hero"));
		assert.ok(names.includes("Plain Hero"));
	});

	test("an actor already on this ship is omitted from the available picker", () => {
		ship.flags.sw5e.legacyStarshipActor.system.attributes.deployment.crew.items = [plain.uuid];
		const available = buildVehicleAvailableActors(ship).map(choice => choice.name);
		assert.equal(available.includes("Plain Hero"), false);
		assert.equal(available.includes("Stale Hero"), true);
		ship.flags.sw5e.legacyStarshipActor.system.attributes.deployment.crew.items = [];
	});

	await testAsync("deploy replaces a stale ship flag without a previous-ship write", async () => {
		const ok = await deployStarshipCrew(ship, stale, "crew");
		assert.equal(ok, true);
		assert.equal(stale.flags.sw5e.starshipDeployment.starshipUuid, ship.uuid);
		assert.deepEqual(
			ship.flags.sw5e.legacyStarshipActor.system.attributes.deployment.crew.items,
			[stale.uuid]
		);
	});

	await testAsync("reassignment clears the previous disposable ship", async () => {
		const ok = await deployStarshipCrew(other, stale, "passenger");
		assert.equal(ok, true);
		assert.equal(stale.flags.sw5e.starshipDeployment.starshipUuid, other.uuid);
		assert.equal(
			ship.flags.sw5e.legacyStarshipActor.system.attributes.deployment.crew.items.includes(stale.uuid),
			false
		);
		assert.deepEqual(
			other.flags.sw5e.legacyStarshipActor.system.attributes.deployment.passenger.items,
			[stale.uuid]
		);
	});
} finally {
	if ( previousFromUuid === undefined ) delete globalThis.fromUuidSync;
	else globalThis.fromUuidSync = previousFromUuid;
	if ( previousGame === undefined ) delete globalThis.game;
	else globalThis.game = previousGame;
}

console.log(`\n${passed} passed`);
