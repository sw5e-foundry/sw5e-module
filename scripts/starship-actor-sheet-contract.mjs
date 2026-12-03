/**
 * Identity for the optional SW5e Starship Sheet.
 * Registration, normalization, and legacy-injection exclusion share this module.
 */

import { CANONICAL_MODULE_ID, LEGACY_MODULE_ID } from "./module-support.mjs";
import { isSw5eStarshipActor } from "./starship-sheet-ids.mjs";

export const STARSHIP_ACTOR_SHEET_CLASS_NAME = "StarshipActorSheet";

/** Inherited by subclasses through the constructor chain. */
export const DEDICATED_STARSHIP_SHEET_MARKER = "SW5E_DEDICATED_STARSHIP_SHEET";

const DEDICATED_STARSHIP_SHEET_CLASS_IDS = Object.freeze(new Set([
	`${CANONICAL_MODULE_ID}.${STARSHIP_ACTOR_SHEET_CLASS_NAME}`,
	`${LEGACY_MODULE_ID}.${STARSHIP_ACTOR_SHEET_CLASS_NAME}`
]));

/**
 * Foundry sheet id for a module scope. The class name is exactly StarshipActorSheet.
 * @param {string} [moduleId]
 * @returns {string}
 */
export function dedicatedStarshipSheetClassId(moduleId = CANONICAL_MODULE_ID) {
	return `${moduleId}.${STARSHIP_ACTOR_SHEET_CLASS_NAME}`;
}

/**
 * True only for the two ids this module can register.
 * Prefixes, suffixes, and other modules do not match.
 * @param {unknown} sheetClass
 * @returns {boolean}
 */
export function isDedicatedStarshipSheetClassId(sheetClass) {
	return typeof sheetClass === "string" && DEDICATED_STARSHIP_SHEET_CLASS_IDS.has(sheetClass);
}

/**
 * Sheet class to keep through legacy starship normalization.
 * @param {unknown} sheetClass
 * @returns {string|undefined}
 */
export function retainDedicatedStarshipSheetClass(sheetClass) {
	return isDedicatedStarshipSheetClassId(sheetClass) ? sheetClass : undefined;
}

/**
 * True for the dedicated starship sheet and subclasses that inherit its marker.
 * @param {object|null|undefined} app
 * @returns {boolean}
 */
export function isDedicatedStarshipSheet(app) {
	if ( !app ) return false;
	let ctor = app.constructor ?? null;
	while ( ctor ) {
		if ( ctor[DEDICATED_STARSHIP_SHEET_MARKER] === true ) return true;
		if ( ctor.name === STARSHIP_ACTOR_SHEET_CLASS_NAME ) return true;
		const parent = Object.getPrototypeOf(ctor);
		if ( !parent || parent === Function.prototype ) break;
		ctor = parent;
	}
	return false;
}

/**
 * Existing starship injection rule, minus the dedicated sheet and its subclasses.
 * VehicleActorSheet subclasses stay eligible.
 * @param {object|null|undefined} app
 * @param {object|null|undefined} [actor]
 * @returns {boolean}
 */
export function shouldApplyLegacyStarshipSheetInjection(app, actor) {
	const subject = actor ?? app?.actor ?? app?.document ?? null;
	if ( !isSw5eStarshipActor(subject) ) return false;
	if ( isDedicatedStarshipSheet(app) ) return false;
	return true;
}

/**
 * Register one listener. A second call with the same dataset key does not stack.
 * Aborting `signal` removes that listener and clears the key. Other keys are left alone.
 * @param {EventTarget & { dataset?: Record<string, string> }} root
 * @param {string} datasetKey
 * @param {string} type
 * @param {EventListener} listener
 * @param {AbortSignal|null|undefined} signal
 * @param {AddEventListenerOptions} [listenerOptions]
 * @returns {boolean}
 */
export function bindStarshipRootListener(root, datasetKey, type, listener, signal, listenerOptions = {}) {
	if ( !root || typeof root.addEventListener !== "function" || !root.dataset ) return false;
	if ( root.dataset[datasetKey] === "1" ) return false;
	root.dataset[datasetKey] = "1";
	const options = { ...listenerOptions };
	if ( signal ) {
		options.signal = signal;
		signal.addEventListener("abort", () => {
			if ( root.dataset[datasetKey] === "1" ) delete root.dataset[datasetKey];
		}, { once: true });
	}
	root.addEventListener(type, listener, options);
	return true;
}
