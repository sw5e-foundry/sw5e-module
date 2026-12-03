#!/usr/bin/env node
/**
 * dnd5e 6.1.1 prelocalizes CONFIG.DND5E.damageTypes.thunder.label from
 * DND5E.DAMAGE.Type.Thunder. The displayed name is Sonic. The identifier stays thunder.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, "languages/en.json"), "utf8"));
const CONFIG_SRC = fs.readFileSync(path.join(ROOT, "scripts/patch/config.mjs"), "utf8");

let passed = 0;
function test(name, fn) {
	fn();
	passed += 1;
	console.log(`ok - ${name}`);
}

test("English overrides both the dnd5e 6.1.1 key and the legacy thunder label", () => {
	assert.equal(EN["DND5E.DAMAGE.Type.Thunder"], "Sonic");
	assert.equal(EN["DND5E.DamageThunder"], "Sonic");
});

test("damage type patch keeps the thunder identifier", () => {
	const block = CONFIG_SRC.slice(
		CONFIG_SRC.indexOf("// Damage"),
		CONFIG_SRC.indexOf("// Powercasting")
	);
	assert.ok(block.includes("config.damageTypes = {"), "damageTypes assignment missing");
	assert.match(block, /\.\.\.config\.damageTypes/);
	assert.doesNotMatch(block, /damageTypes\.thunder\s*=/);
	assert.doesNotMatch(block, /thunder:\s*\{/);
	assert.doesNotMatch(block, /delete config\.damageTypes\.thunder/);
	assert.match(block, /delete config\.damageTypes\.bludgeoning/);
	assert.match(block, /delete config\.damageTypes\.radiant/);
});

console.log(`\n${passed} passed`);
