import * as dataModels from "./../data/_module.mjs";
import { ItemSheetSW5E } from "./../applications/item-sheet.mjs";
import { getModule, getModuleId, getModuleType } from "../module-support.mjs";
import {
	makeCastBonusFields,
	makeLegacyPowerAttackFields,
	makeLegacyPowerBonusFields
} from "./power-bonuses.mjs";
import { addStarshipEquipmentRegenRateField } from "./starship-equipment-schema.mjs";
import { addStarshipWeaponFacingFields } from "./starship-weapon-facing.mjs";
import { normalizeLegacyAdvancementUuids, resolveActorSizeKey } from "../dnd5e-source-normalization.mjs";

const { BooleanField, NumberField, SchemaField, SetField, StringField } = foundry.data.fields;

/**
 * Produce the schema field for a points resource.
 * @param {object} [schemaOptions]    Options passed to the outer schema.
 * @returns {PowerCastingData}
 */
function makePointsResource(schemaOptions = {}) {
	const baseLabel = schemaOptions.label;
	const schemaObj = {
		value: new NumberField({
			nullable: false,
			integer: true,
			min: 0,
			initial: 0,
			label: `${baseLabel}Current`
		}),
		max: new NumberField({
			nullable: true,
			integer: true,
			min: 0,
			initial: null,
			label: `${baseLabel}Override`
		}),
		bonuses: new SchemaField({
			level: new game.dnd5e.dataModels.fields.FormulaField({ deterministic: true, label: `${baseLabel}BonusLevel` }),
			overall: new game.dnd5e.dataModels.fields.FormulaField({ deterministic: true, label: `${baseLabel}BonusOverall` })
		})
	};
	if (schemaOptions.hasTemp) schemaObj.temp = new NumberField({
		integer: true,
		initial: 0,
		min: 0,
		label: `${baseLabel}Temp`
	});
	if (schemaOptions.hasTempMax) schemaObj.tempmax = new NumberField({
		integer: true,
		initial: 0,
		label: `${baseLabel}TempMax`
	});
	return new SchemaField(schemaObj, schemaOptions);
}
function addProgression(wrapped, ...args) {
	const result = wrapped(...args);
	result.spellcasting.fields.forceProgression = new StringField({
		required: true, initial: "none", blank: false, label: "SW5E.Powercasting.Force.Prog.Label"
	});
	result.spellcasting.fields.techProgression = new StringField({
		required: true, initial: "none", blank: false, label: "SW5E.Powercasting.Tech.Prog.Label"
	});
	result.spellcasting.fields.superiorityProgression = new StringField({
		required: true, initial: "none", blank: false, label: "SW5E.Superiority.Prog.Label"
	});
	return result;
}
function addPowercasting(result) {
	result.powercasting = new SchemaField({
		force: new SchemaField({
			known: new SchemaField({
				max: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.Known.Max.Override" })
			}),
			level: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.Level.Override" }),
			limit: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.Limit.Override" }),
			maxPowerLevel: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.MaxPowerLevel.Override" }),
			points: makePointsResource({ label: "SW5E.Powercasting.Force.Point.Label", hasTemp: true, hasTempMax: true }),
			schools: new SchemaField({
				lgt: new SchemaField({
					attr: new StringField({ nullable: true, initial: null, label: "SW5E.Powercasting.Force.School.Lgt.Attr.Override" }),
					dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.School.Lgt.Dc.Override" })
				}),
				uni: new SchemaField({
					attr: new StringField({ nullable: true, initial: null, label: "SW5E.Powercasting.Force.School.Uni.Attr.Override" }),
					dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.School.Uni.Dc.Override" })
				}),
				drk: new SchemaField({
					attr: new StringField({ nullable: true, initial: null, label: "SW5E.Powercasting.Force.School.Drk.Attr.Override" }),
					dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Force.School.Drk.Dc.Override" })
				})
			}, { label: "SW5E.Powercasting.Force.School.Label" }),
			used: new SetField(new NumberField(), { label: "SW5E.Powercasting.Force.Used" })
		}, { label: "SW5E.Powercasting.Force.Label" }),
		tech: new SchemaField({
			known: new SchemaField({
				max: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Tech.Known.Max.Override" })
			}),
			level: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Tech.Level.Override" }),
			limit: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Tech.Limit.Override" }),
			maxPowerLevel: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Tech.MaxPowerLevel.Override" }),
			points: makePointsResource({ label: "SW5E.Powercasting.Tech.Point.Label", hasTemp: true, hasTempMax: true }),
			schools: new SchemaField({
				tec: new SchemaField({
					attr: new StringField({ nullable: true, initial: null, label: "SW5E.Powercasting.Tech.School.Tec.Attr.Override" }),
					dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Powercasting.Tech.School.Tec.Dc.Override" })
				})
			}, { label: "SW5E.Powercasting.Tech.School.Label" }),
			used: new SetField(new NumberField(), { label: "SW5E.Powercasting.Tech.Used" })
		}, { label: "SW5E.Powercasting.Tech.Label" })
	}, { label: "SW5E.Powercasting.Label" });
}
function addSuperiority(result) {
	result.superiority = new SchemaField({
		known: new SchemaField({
			max: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Superiority.Known.Max.Override" })
		}),
		dice: makePointsResource({ label: "SW5E.Superiority.Dice.Label", hasTemp: true }),
		die: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Superiority.Die.Override" }),
		types: new SchemaField({
			physical: new SchemaField({
				attr: new StringField({ nullable: true, initial: null, label: "SW5E.Superiority.Type.Physical.Attr.Override" }),
				dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Superiority.Type.Physical.Dc.Override" })
			}),
			mental: new SchemaField({
				attr: new StringField({ nullable: true, initial: null, label: "SW5E.Superiority.Type.Mental.Attr.Override" }),
				dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Superiority.Type.Mental.Dc.Override" })
			}),
			general: new SchemaField({
				attr: new StringField({ nullable: true, initial: null, label: "SW5E.Superiority.Type.General.Attr.Override" }),
				dc: new NumberField({ nullable: true, min: 0, initial: null, label: "SW5E.Superiority.Type.General.Dc.Override" })
			})
		}, { label: "SW5E.Superiority.Type.Label" })
	}, { label: "SW5E.Superiority.Label" });
}
function addLegacyNpcDetailFields(result) {
	const detailsField = result.details;
	const detailSchema = detailsField?.fields ?? detailsField?.model?.fields;
	if ( !detailSchema ) return;

	const legacyLevelFields = {
		powerForceLevel: "SW5E.ForcecasterLevel",
		powerTechLevel: "SW5E.TechcasterLevel",
		superiorityLevel: "SW5E.SuperiorityLevel"
	};

	for (const [key, label] of Object.entries(legacyLevelFields)) {
		if ( key in detailSchema ) continue;
		detailSchema[key] = new NumberField({
			required: true,
			nullable: false,
			integer: true,
			min: 0,
			initial: 0,
			label
		});
	}

	if ( !("tier" in detailSchema) ) {
		detailSchema.tier = new NumberField({
			required: true,
			nullable: false,
			integer: true,
			min: 0,
			initial: 0,
			label: "Tier"
		});
	}
}

function addPowerBonusFields(result) {
	const bonusFields = result.bonuses?.fields;
	if ( !bonusFields ) return;

	bonusFields.mpak = makeLegacyPowerAttackFields({ label: "SW5E.BonusMPAttack" });
	bonusFields.rpak = makeLegacyPowerAttackFields({ label: "SW5E.BonusRPAttack" });
	bonusFields.power = makeLegacyPowerBonusFields();
	bonusFields.force = makeCastBonusFields("force");
	bonusFields.tech = makeCastBonusFields("tech");
}

function changeProficiency(result, type) {
	if (type === "creature") {
		result.skills.model.fields.value.max = 5;
		result.abilities.model.fields.proficient.max = 5;
	} else {
		if (type !== "weapon") result.proficient.max = 5;
		result.proficient.integer = false;
		result.proficient.step = 0.5;
	}
}

export function patchDataModels() {
	// Item documents validate Item Grant UUIDs while they initialize, before the
	// ready-hook migration can see an invalid embedded item. Rewrite the legacy
	// UUID in the source object first. This does not write the world.
	libWrapper.register(
		getModuleId(),
		"dnd5e.documents.Item5e.prototype._initializeSource",
		function (wrapped, data, options) {
			if ( data && (typeof data === "object") && !(data instanceof foundry.abstract.DataModel) ) {
				normalizeLegacyAdvancementUuids(data);
			}
			return wrapped(data, options);
		},
		"WRAPPER"
	);

	// Swarm actors stored with a full size name (`medium`) crash the NPC header.
	// dnd5e looks up `actorSizes[swarm].label` and the config key is `med`.
	libWrapper.register(
		getModuleId(),
		"dnd5e.documents.Actor5e.formatCreatureType",
		function (wrapped, typeData) {
			if ( typeData && (typeof typeData === "object") && (typeof typeData.swarm === "string") ) {
				const size = resolveActorSizeKey(typeData.swarm, CONFIG.DND5E?.actorSizes);
				if ( size !== typeData.swarm ) typeData = { ...typeData, swarm: size };
			}
			return wrapped(typeData);
		},
		"WRAPPER"
	);

	// Powercasting
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.item.ClassData.defineSchema', addProgression, 'WRAPPER');
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.item.SubclassData.defineSchema', addProgression, 'WRAPPER');
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.actor.CreatureTemplate.defineSchema', function (wrapped, ...args) {
		const result = wrapped(...args);
		addLegacyNpcDetailFields(result);
		addPowerBonusFields(result);
		addPowercasting(result);
		addSuperiority(result);
		changeProficiency(result, "creature");
		return result;
	}, 'WRAPPER');
	// DND5e 5.3.3 owns NPC `details` on NPCData, not CreatureTemplate. Re-apply legacy
	// powerForceLevel / powerTechLevel / superiorityLevel after NPCData.replace-merge.
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.actor.NPCData.defineSchema', function (wrapped, ...args) {
		const result = wrapped(...args);
		addLegacyNpcDetailFields(result);
		return result;
	}, 'WRAPPER');
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.item.ToolData.defineSchema', function (wrapped, ...args) {
		const result = wrapped(...args);
		changeProficiency(result, "tool");
		return result;
	}, 'WRAPPER');
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.item.WeaponData.defineSchema', function (wrapped, ...args) {
		const result = wrapped(...args);
		changeProficiency(result, "weapon");
		addStarshipWeaponFacingFields(result, { StringField, BooleanField });
		return result;
	}, 'WRAPPER');
	libWrapper.register(getModuleId(), 'dnd5e.dataModels.item.EquipmentData.defineSchema', function (wrapped, ...args) {
		const result = wrapped(...args);
		addStarshipEquipmentRegenRateField(result, { SchemaField, NumberField, StringField });
		return result;
	}, 'WRAPPER');

	Object.assign(CONFIG.Item.dataModels, dataModels.item.config);
	const module = getModule();
	const types = Object.keys(module?.documentTypes?.Item ?? {}).map(subtype => getModuleType(subtype));
	foundry.applications.apps.DocumentSheetConfig.registerSheet(Item, getModuleId(), ItemSheetSW5E, { types, makeDefault: true });
}
