#!/usr/bin/env node
/**
 * Swarm creature types stored with dnd5e's full size name must map to the actorSizes key.
 * formatCreatureType reads actorSizes[swarm].label and throws when the key is missing.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveActorSizeKey } from "../scripts/dnd5e-source-normalization.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PATCH = fs.readFileSync(path.join(ROOT, "scripts/patch/dataModels.mjs"), "utf8");
const SIZES = {
	tiny: { label: "Tiny" },
	sm: { label: "Small", fullKey: "small" },
	med: { label: "Medium", fullKey: "medium" },
	lg: { label: "Large", fullKey: "large" },
	huge: { label: "Huge", fullKey: "huge" },
	grg: { label: "Gargantuan", fullKey: "gargantuan" }
};

let passed = 0;
function test(name, fn) {
	fn();
	passed += 1;
	console.log(`ok - ${name}`);
}

test("full size names map to dnd5e actor size keys", () => {
	assert.equal(resolveActorSizeKey("medium", SIZES), "med");
	assert.equal(resolveActorSizeKey("small", SIZES), "sm");
	assert.equal(resolveActorSizeKey("large", SIZES), "lg");
	assert.equal(resolveActorSizeKey("gargantuan", SIZES), "grg");
});

test("keys that already exist are unchanged", () => {
	assert.equal(resolveActorSizeKey("med", SIZES), "med");
	assert.equal(resolveActorSizeKey("tiny", SIZES), "tiny");
	assert.equal(resolveActorSizeKey("huge", SIZES), "huge");
	assert.equal(resolveActorSizeKey("", SIZES), "");
	assert.equal(resolveActorSizeKey("custom", SIZES), "custom");
});

test("creature type formatting maps the swarm size before dnd5e reads it", () => {
	assert.match(PATCH, /dnd5e\.documents\.Actor5e\.formatCreatureType/);
	assert.match(PATCH, /resolveActorSizeKey\(typeData\.swarm/);
});

console.log(`\n${passed} passed`);
