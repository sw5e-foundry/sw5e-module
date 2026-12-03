import { getModuleId, getModulePath } from "../module-support.mjs";
import {
	DEDICATED_STARSHIP_SHEET_MARKER
} from "../starship-actor-sheet-contract.mjs";
import { isSw5eStarshipActor, STARSHIP_FEATURES_TAB_ID, STARSHIP_TAB_ID } from "../starship-sheet-ids.mjs";
import { getDerivedStarshipRuntime } from "../starship-data.mjs";
import { shouldShowStarshipPowerRouting } from "../starship-routing-gate.mjs";
import {
	bindDedicatedStarshipSheetControls,
	handleStarshipSheetActorDrop,
	maybeWarnSpaceStationUndersized,
	renderDedicatedStarshipCoreHtml
} from "../patch/starship-sheet.mjs";
import {
	applyStarshipSheetItemContext,
	buildPlainVehicleFeatureSection,
	buildStarshipSectionCreateData,
	getStarshipFeaturesListControls,
	injectStarshipFeaturesSections,
	suppressNativeStarshipStationsAbilityAndFeatures
} from "../patch/starship-sheet-inventory.mjs";
import { renderStarshipSidebarSections } from "../patch/starship-sheet-sidebar.mjs";
import { applyStarshipSidebarChrome } from "../patch/starship-sheet-neutralize.mjs";

const BaseActorSheet = globalThis.dnd5e.applications.actor.BaseActorSheet;
const PART_IDS = ["sidebar", STARSHIP_TAB_ID, "inventory", STARSHIP_FEATURES_TAB_ID];

/**
 * Optional vehicle sheet for SW5e starships.
 * Ordinary vehicles can open it without starship mechanics or document writes.
 */
export class StarshipActorSheet extends BaseActorSheet {
	static [DEDICATED_STARSHIP_SHEET_MARKER] = true;

	/** @override */
	static DEFAULT_OPTIONS = {
		actions: {
			createStarshipSectionItem: StarshipActorSheet.#onCreateSectionItem
		},
		classes: ["vehicle", "vertical-tabs", "sw5e-starship-sheet", "sw5e-starship-actor-sheet"],
		position: {
			width: 840,
			height: 900
		}
	};

	/** @override */
	static PARTS = {
		sidebarCollapser: {
			template: "systems/dnd5e/templates/actors/parts/sidebar-collapser.hbs"
		},
		sidebar: {
			template: getModulePath("templates/starship-actor-sidebar.hbs"),
			scrollable: [""]
		},
		tabs: {
			classes: ["tabs-right"],
			template: "systems/dnd5e/templates/shared/sidebar-tabs.hbs"
		},
		[STARSHIP_TAB_ID]: {
			container: { classes: ["tab-body"], id: "tabs" },
			template: getModulePath("templates/starship-core-part.hbs"),
			scrollable: [""]
		},
		inventory: {
			container: { classes: ["tab-body"], id: "tabs" },
			template: "systems/dnd5e/templates/actors/tabs/actor-inventory.hbs",
			templates: [
				"systems/dnd5e/templates/inventory/inventory.hbs",
				"systems/dnd5e/templates/inventory/activity.hbs",
				"systems/dnd5e/templates/inventory/containers.hbs",
				"systems/dnd5e/templates/inventory/encumbrance.hbs"
			],
			scrollable: [""]
		},
		[STARSHIP_FEATURES_TAB_ID]: {
			container: { classes: ["tab-body"], id: "tabs" },
			template: "systems/dnd5e/templates/actors/tabs/actor-features.hbs",
			templates: [
				"systems/dnd5e/templates/inventory/inventory.hbs",
				"systems/dnd5e/templates/inventory/activity.hbs",
				getModulePath("templates/inventory/columns/starship-recovery.hbs")
			],
			scrollable: [""]
		},
		effects: {
			container: { classes: ["tab-body"], id: "tabs" },
			template: "systems/dnd5e/templates/actors/tabs/actor-effects.hbs",
			scrollable: [""]
		},
		description: {
			container: { classes: ["tab-body"], id: "tabs" },
			template: "systems/dnd5e/templates/actors/vehicle/description.hbs",
			scrollable: [""]
		}
	};

	/** @override */
	static TABS = [
		{ tab: STARSHIP_TAB_ID, label: "SW5E.StarshipSheet.CoreTab", icon: "fa-solid fa-shuttle-space" },
		{ tab: "inventory", label: "DND5E.Inventory", svg: "systems/dnd5e/icons/svg/backpack.svg" },
		{ tab: STARSHIP_FEATURES_TAB_ID, label: "DND5E.Features", icon: "fa-solid fa-list" },
		{ tab: "effects", label: "DND5E.EFFECT.Tab", icon: "fas fa-bolt" },
		{ tab: "description", label: "DND5E.Description", icon: "fas fa-feather" }
	];

	#rootController = null;
	#rootElement = null;
	#partController = null;
	#partNodes = [];

	/**
	 * @param {object} [options]
	 */
	constructor(options = {}) {
		super(options);
		// ApplicationV2 only records numeric keys for an array TABS list.
		// PrimarySheetMixin reads tabGroups.primary, and changeTab keeps that value.
		if ( !this.tabGroups.primary ) {
			this.tabGroups.primary = isSw5eStarshipActor(this.actor) ? STARSHIP_TAB_ID : "inventory";
		}
	}

	/** @override */
	async _preparePartContext(partId, context, options) {
		context = await super._preparePartContext(partId, context, options);
		context.tab ??= context.tabs?.[partId] ?? { id: partId, group: "primary", cssClass: "" };
		switch ( partId ) {
			case "sidebar": return this.#prepareSidebarContext(context);
			case STARSHIP_TAB_ID: return this.#prepareCoreContext(context);
			case "inventory": return this.#prepareInventoryPart(context, options);
			case STARSHIP_FEATURES_TAB_ID: return this.#prepareFeaturesPart(context);
			case "effects": return this._prepareEffectsContext(context, options);
			case "description": return this.#prepareDescriptionContext(context);
			default: return context;
		}
	}

	/** @override */
	async _prepareItemPhysical(item, ctx) {
		await super._prepareItemPhysical(item, ctx);
		applyStarshipSheetItemContext(this.actor, item, ctx, "physical");
	}

	/** @override */
	async _prepareItemFeature(item, ctx) {
		await super._prepareItemFeature(item, ctx);
		applyStarshipSheetItemContext(this.actor, item, ctx, "feature");
	}

	/** @override */
	_addDocumentItemTypes(tab) {
		if ( tab === STARSHIP_FEATURES_TAB_ID ) return ["feat"];
		return super._addDocumentItemTypes(tab);
	}

	/** @override */
	async _onDropActor(event, actor) {
		if ( !isSw5eStarshipActor(this.actor) ) return super._onDropActor(event, actor);
		await handleStarshipSheetActorDrop(this, event, actor);
	}

	/** @override */
	async _onRender(context, options) {
		await super._onRender(context, options);
		const root = this.element;
		if ( !(root instanceof HTMLElement) || this.actor?.limited ) return;
		const rootSignal = this.#syncRootSignal(root);
		if ( !isSw5eStarshipActor(this.actor) ) return;
		maybeWarnSpaceStationUndersized(this.actor);
		const partSignal = this.#syncPartSignal(root);
		this._sw5ePartListenerSignal = partSignal;
		const showPowerRouting = shouldShowStarshipPowerRouting(this.actor);
		const runtime = getDerivedStarshipRuntime(this.actor, { showPowerRouting });
		applyStarshipSidebarChrome(root, this.actor, this, { runtime });
		await renderStarshipSidebarSections(root, this.actor, this, { runtime, allowPartial: false });
		bindDedicatedStarshipSheetControls(root, this, this.actor, rootSignal, partSignal);
	}

	/** @override */
	async close(options) {
		this.#abortRoot();
		this.#abortPart();
		return super.close(options);
	}

	#prepareSidebarContext(context) {
		const sizes = globalThis.CONFIG?.DND5E?.actorSizes ?? {};
		const current = this.actor.system?.traits?.size ?? "";
		context.sourceName = this.actor._source?.name ?? this.actor.name ?? "";
		context.sizeLabel = globalThis.game?.i18n?.localize?.("DND5E.Size") ?? "Size";
		context.sizeLabelValue = sizes[current]?.label ?? current;
		context.sizeOptions = Object.entries(sizes).map(([value, config]) => ({
			value,
			label: config?.label ?? value,
			selected: value === current
		}));
		return context;
	}

	async #prepareCoreContext(context) {
		context.sw5eCoreHtml = await renderDedicatedStarshipCoreHtml(this, this.actor);
		return context;
	}

	async #prepareInventoryPart(context, options) {
		context = await this._prepareInventoryContext(context, options);
		if ( typeof this.actor.system?.getEncumbrance === "function" ) {
			try {
				context.encumbrance = await this.actor.system.getEncumbrance();
			} catch ( err ) {
				console.warn("SW5E MODULE | Vehicle encumbrance could not be prepared.", err);
			}
		}
		if ( !Array.isArray(context.listControls?.grouping) && context.listControls ) context.listControls.grouping = [];
		context.keepEmpty = true;
		if ( isSw5eStarshipActor(this.actor) ) {
			suppressNativeStarshipStationsAbilityAndFeatures(this, "inventory", context);
		}
		return context;
	}

	#prepareFeaturesPart(context) {
		context.showCurrency = false;
		context.keepEmpty = true;
		if ( isSw5eStarshipActor(this.actor) ) {
			context.listControls = getStarshipFeaturesListControls();
			if ( !Array.isArray(context.listControls.grouping) ) context.listControls.grouping = [];
			injectStarshipFeaturesSections(this, context);
			return context;
		}
		const Inventory = customElements.get(this.options.elements.inventory);
		const section = buildPlainVehicleFeatureSection(context.itemCategories?.features ?? []);
		context.sections = Inventory?.prepareSections
			? Inventory.prepareSections([section])
			: [section];
		context.listControls = {
			label: "DND5E.FeatureSearch",
			list: "features",
			filters: [],
			sorting: [],
			grouping: []
		};
		return context;
	}

	async #prepareDescriptionContext(context) {
		context.source ??= context.editable ? this.actor.system._source : this.actor.system;
		const biography = this.actor.system?.details?.biography?.value ?? "";
		const TextEditor = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
		context.description = typeof TextEditor?.enrichHTML === "function"
			? await TextEditor.enrichHTML(biography, {
				secrets: this.actor.isOwner,
				relativeTo: this.actor,
				rollData: context.rollData
			})
			: biography;
		if ( context.tab ) {
			const classes = new Set(`${context.tab.cssClass ?? ""}`.split(/\s+/).filter(Boolean));
			classes.add("sheet-description");
			if ( context.editable ) classes.add("editing");
			context.tab.cssClass = [...classes].join(" ");
		}
		return context;
	}

	static async #onCreateSectionItem(event, target) {
		if ( !isSw5eStarshipActor(this.actor) ) return;
		const data = buildStarshipSectionCreateData(target?.dataset?.sw5eSection);
		if ( !data ) return;
		const ItemDoc = foundry.documents?.Item ?? globalThis.Item;
		if ( typeof ItemDoc?.create !== "function" ) return;
		await ItemDoc.create(data, { parent: this.actor, renderSheet: true });
	}

	#syncRootSignal(root) {
		if ( this.#rootElement !== root ) {
			this.#abortRoot();
			this.#rootController = new AbortController();
			this.#rootElement = root;
		}
		return this.#rootController.signal;
	}

	#syncPartSignal(root) {
		const nodes = PART_IDS.map(id => root.querySelector(`[data-application-part="${id}"]`));
		const changed = nodes.length !== this.#partNodes.length
			|| nodes.some((node, index) => node !== this.#partNodes[index]);
		if ( changed ) {
			this.#abortPart();
			this.#partController = new AbortController();
			this.#partNodes = nodes;
		}
		return this.#partController.signal;
	}

	#abortRoot() {
		this.#rootController?.abort();
		this.#rootController = null;
		this.#rootElement = null;
	}

	#abortPart() {
		this.#partController?.abort();
		this.#partController = null;
		this.#partNodes = [];
		this._sw5ePartListenerSignal = null;
	}
}

/**
 * Register the optional vehicle sheet. Does not change the default vehicle sheet.
 */
export function registerDedicatedStarshipSheet() {
	const Config = foundry.applications?.apps?.DocumentSheetConfig;
	const ActorDoc = foundry.documents?.Actor ?? globalThis.CONFIG?.Actor?.documentClass;
	if ( !Config?.registerSheet || !ActorDoc || !BaseActorSheet ) return;
	const moduleId = getModuleId();
	Config.registerSheet(ActorDoc, moduleId, StarshipActorSheet, {
		types: ["vehicle"],
		makeDefault: false,
		label: "SW5E.StarshipSheet.SheetLabel"
	});
}
