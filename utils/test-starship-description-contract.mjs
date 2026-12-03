#!/usr/bin/env node
/**
 * Description tab stays on the stock biography editor, and the portrait submits its image src.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");

const sheet = read("scripts/applications/starship-actor-sheet.mjs");
const sidebar = read("templates/starship-actor-sidebar.hbs");
const preload = read("scripts/templates.mjs");
const english = JSON.parse(read("languages/en.json"));

let passed = 0;
function test(name, fn) {
	fn();
	passed += 1;
	console.log(`ok ${name}`);
}

test("description uses the stock vehicle biography template", () => {
	assert.match(sheet, /template: "systems\/dnd5e\/templates\/actors\/vehicle\/description\.hbs"/);
	assert.doesNotMatch(sheet, /starship-actor-description|actor-trait-line|specLength|classificationText/);
	assert.doesNotMatch(preload, /starship-actor-description|actor-trait-line/);
	assert.equal(english["SW5E.StarshipSheet.SpecLength"], undefined);
	assert.match(sheet, /system\?\.details\?\.biography\?\.value/);
	assert.match(sheet, /secrets: this\.actor\.isOwner/);
	assert.doesNotMatch(sheet, /actor\.update\(/);
});

test("portrait submits the image src only while editing", () => {
	assert.doesNotMatch(sidebar, /<div class="portrait"[^>]*data-edit/);
	assert.match(sidebar, /\{\{#if editable\}\}data-action="editImage" data-edit="img"\{\{else\}\}data-action="showArtwork"\{\{\/if\}\}/);
	assert.match(sidebar, /<img src="\{\{ actor\.img \}\}"/);
	assert.match(sidebar, /name="system\.traits\.size"/);
});

test("the dedicated sheet still lists five tabs and does not condition Core", () => {
	const tabs = sheet.slice(sheet.indexOf("static TABS = ["), sheet.indexOf("];", sheet.indexOf("static TABS = [")));
	for ( const id of ["STARSHIP_TAB_ID", "\"inventory\"", "STARSHIP_FEATURES_TAB_ID", "\"effects\"", "\"description\""] ) {
		assert.match(tabs, new RegExp(id.replaceAll("\"", "\\\"")));
	}
	assert.doesNotMatch(tabs, /condition:/);
});

console.log(`${passed} passed`);
