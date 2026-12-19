---
topic: api-surface-and-libwrapper
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd); 6.1.1 by tag diff" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - SW5e working tree at 14800a36a (scripts/)
  - https://github.com/foundryvtt/dnd5e/tree/release-6.1.2/module
  - local Foundry 14.371 resources/app/client and common
---

# Upstream API surface and libWrapper targets

## Summary

- SW5e patches dnd5e and Foundry through **69 distinct libWrapper targets** and **5 direct prototype assignments**. In dnd5e 6.1.2 and Foundry 14.371, every target resolves to a defining class.
- Most targets are `@protected` or untagged members of sheets and data models. They are upstream implementation details that can change in any minor release. Re-check this table whenever dnd5e or Foundry changes.
- An underscore prefix is not treated as "private". The marker column records the upstream JSDoc tag at the inspected version.
- When a native hook or `CONFIG` entry can do the job, prefer it over a new wrapper. See [`FOUNDRY_DEVELOPMENT.md` §2–3](../process/FOUNDRY_DEVELOPMENT.md#2-ownership-and-extension-boundaries).

## How this inventory was built

Discovered on 2026-12-17 by searching `scripts/` and then inspecting each result. It is **not proven exhaustive**: add entries when you find them and note the date.

1. Search for `libWrapper.register`, local helper wrappers (`registerHook`/`addHook`/`addHookAsync` in `patch/addHooks.mjs`, `registerWrapper` in several files, `registerProficiencyOverride`), the alias `const lw = globalThis.libWrapper` (`patch/character-deployment-sheet.mjs:667`), target constants and template literals, and `X.prototype.y =` assignments.
2. Dynamic targets resolved by reading the code:
   - `patch/equippable-attunement.mjs` loops over `EquipmentData`, `WeaponData`, `ConsumableData`, `ContainerData`.
   - `starship-movement-config.mjs` builds `${target}.prototype._preparePartContext`.
   - `CONFIG.DND5E.advancementTypes.AbilityScoreImprovement.documentClass` resolves to `AbilityScoreImprovementAdvancement` (`config.mjs:4660`).
   - `CONFIG.Actor.documentClass` resolves to `Actor5e`, but `toggleStatusEffect` is defined by Foundry core `Actor`.
3. Inherited members were resolved to the class that actually defines them, including dnd5e mixins (`PrimarySheetMixin`, `ActivityMixin`, `EquippableItemTemplate`, `PseudoDocumentMixin`, `ActorDataModel`).

<a id="version-scope"></a>**Version scope.** Locations and markers are `SOURCE@dnd5e-6.1.2` / `SOURCE@foundry-14.371`. The diff `release-6.1.1..release-6.1.2` changes 18 files under `module/`. Five of them contain targets: `base-actor-sheet.mjs`, `spell.mjs`, `activity/mixin.mjs`, `activity/utility.mjs` and `actor/actor.mjs`. No changed hunk falls inside a wrapped member: the hunks are at `base-actor-sheet.mjs` 1828–1920, `spell.mjs` 53 (a schema label), `mixin.mjs` 293 and 706, `utility.mjs` 93 (inside `rollFormula`, not `onChatAction`) and `actor.mjs` 2867. The table therefore also holds for 6.1.1 by tag diff. Foundry 14.367–14.370 are `INFERRED`.

## Inventory

Mode is `WRAPPER` unless stated. "Defined on" is the class whose source defines the member, as file:line in dnd5e 6.1.2 `module/` or Foundry 14.371 `client/`. Markers: `prot` is `@protected`, `inh` is `@inheritDoc` (status follows the parent definition), `ovr` is `@override`, and `—` means untagged.

### Documents and data models

| Target (`dnd5e.` omitted) | Defined on | Marker | Mode | SW5e site |
| --- | --- | --- | --- | --- |
| `documents.Actor5e.prototype._prepareSpellcasting` | `documents/actor/actor.mjs:656` | prot | via `addHook` | `patch/addHooks.mjs:47` |
| `documents.Actor5e.prototype.spellcastingClasses` (getter) | `actor.mjs:192` | — | via `addHook` | `patch/addHooks.mjs:48` |
| `documents.Actor5e.prototype.getRollData` | `actor.mjs:597` | inh | | `patch/starship-prepare.mjs:58` |
| `documents.Actor5e.prototype.modifyTokenAttribute` | `actor.mjs:770` | ovr | MIXED | `starship-token-resources.mjs:45` |
| `documents.Actor5e.formatCreatureType` (static) | `actor.mjs:334` | — | | `patch/dataModels.mjs:212` |
| `documents.Item5e.prototype._initializeSource` | `documents/item.mjs:97` | inh (core `DataModel#_initializeSource` is `@protected`, `DOCS@v14`) | | `patch/dataModels.mjs:198` |
| `documents.Item5e.prototype.spellcasting` (getter) | `item.mjs:431` | — | via `addHook` | `patch/addHooks.mjs:50` |
| `documents.Item5e.fromDropData` (static) | `documents/mixins/pseudo-document.mjs:297` | — | via `addHookAsync` | `patch/addHooks.mjs:51` |
| `documents.Proficiency.prototype.flat` / `.dice` (getters) | `documents/actor/proficiency.mjs:47` / `:58` | — | MIXED | `patch/proficiency.mjs:458`, `:468` |
| `documents.TokenDocument5e.prototype.getBarAttribute` | `documents/token.mjs:149` | inh | | `starship-token-resources.mjs:44` |
| `documents.activity.AttackActivity.prototype.getAttackData` | `data/activity/attack-data.mjs:275` | — | | `patch/power-bonuses.mjs:346` |
| `documents.activity.AttackActivity.prototype.rollAttack` | `documents/activity/attack.mjs:83` | — | | `starship-weapon-rolls.mjs:365` |
| `documents.activity.HealActivity.prototype.ability` (getter) | `data/activity/base-activity.mjs:118` | — | | `patch/maneuver.mjs:599` |
| `documents.activity.SaveActivity.prototype.prepareFinalData` | `data/activity/base-activity.mjs:605` | — | | `patch/power-bonuses.mjs:361` |
| `documents.activity.UtilityActivity.prototype.onChatAction` | `documents/activity/mixin.mjs:1022` | — | MIXED | `patch/medpac.mjs:10`, `:237` |
| `CONFIG.DND5E.advancementTypes.AbilityScoreImprovement.documentClass.prototype.allowFeat` / `.apply` / `.reverse` | `documents/advancement/ability-score-improvement.mjs:72` / `:176` / `:231` | — / inh / inh | WRAPPER / WRAPPER / MIXED | `patch/variantRules.mjs:94`, `:104`, `:117` |
| `CONFIG.Actor.documentClass.prototype.toggleStatusEffect` | Foundry `client/documents/actor.mjs:547` | — | MIXED | `starship-token-status.mjs:973` |
| `dataModels.actor.CommonTemplate.prototype._prepareScaleValues` | `data/abstract/actor-data-model.mjs:82` (`ActorDataModel`) | prot | via `addHook` | `patch/addHooks.mjs:59` |
| `dataModels.actor.VehicleData.prototype.prepareAbilities` | `data/actor/templates/common.mjs:313` (`CommonTemplate`) | — | | `patch/starship-prepare.mjs:64` |
| `dataModels.actor.VehicleData.prototype.prepareDerivedData` | `data/actor/vehicle.mjs:273` | inh | | `patch/starship-prepare.mjs:133` |
| `dataModels.actor.{CreatureTemplate,NPCData}.defineSchema` | `data/actor/templates/creature.mjs:32`, `data/actor/npc.mjs:56` | inh | | `patch/dataModels.mjs:226`, `:237` |
| `dataModels.item.{ClassData,SubclassData,ToolData,WeaponData,EquipmentData}.defineSchema` | `data/item/class.mjs:42`, `subclass.mjs:32`, `tool.mjs:51`, `weapon.mjs:56`, `equipment.mjs:54` | inh | | `patch/dataModels.mjs:224`–`253` |
| `dataModels.item.{Equipment,Weapon,Consumable,Container}Data.prototype.prepareFinalEquippableData` | `data/item/templates/equippable-item.mjs:125` | — | | `patch/equippable-attunement.mjs:34` (loop) |
| `dataModels.item.ActivitiesTemplate.prototype.criticalThreshold` (getter) | `data/item/templates/activities.mjs:78` | — | MIXED | `patch/properties/keen.mjs:9` |
| `dataModels.item.SpellData.prototype.getSheetData` / `availableAbilities` / `_typeAbilityMod` | `data/item/spell.mjs:575` / `:156` / `:259` | inh / ovr / inh | via `addHook`/`addHookAsync` | `patch/addHooks.mjs:61`–`63` |

### Applications and components

| Target (`dnd5e.applications.` omitted) | Defined on | Marker | Mode | SW5e site |
| --- | --- | --- | --- | --- |
| `actor.BaseActorSheet.prototype._getTabs` | `applications/api/primary-sheet-mixin.mjs:213` | prot | | `patch/powercasting.mjs:106` |
| `actor.BaseActorSheet.prototype._assignItemCategories` / `_prepareSpellbook` | `applications/actor/api/base-actor-sheet.mjs:817` / `:633` | prot | via `addHook` | `patch/addHooks.mjs:70`, `:71` |
| `actor.BaseActorSheet.prototype._prepareItem` | `base-actor-sheet.mjs:897` | prot | | `patch/power-bonuses.mjs:386` |
| `actor.BaseActorSheet.prototype._prepareItemFeature` | `base-actor-sheet.mjs:942` | prot | | `patch/maneuver.mjs:547` |
| `actor.BaseActorSheet.prototype._prepareEffectsContext` | `base-actor-sheet.mjs:254` | prot | | `starship-conditions.mjs:560` |
| `actor.{BaseActorSheet,NPCActorSheet}.prototype._prepareSpecialTraitsContext` | `base-actor-sheet.mjs:415`, `npc-sheet.mjs:407` | prot / inh | | `patch/special-traits-sheet.mjs:113`, `:114` |
| `actor.CharacterActorSheet.prototype._prepareItemFeature` / `_prepareFeaturesContext` | `character-sheet.mjs:857` / `:402` | inh / prot | via alias `lw` | `patch/character-deployment-sheet.mjs:675`, `:696` |
| `actor.VehicleActorSheet.prototype._prepareContext` / `_preparePartContext` / `_prepareItemPhysical` | `vehicle-sheet.mjs:134` / `:217` / `:369` | inh | | `patch/starship-sheet-inventory.mjs:57`, `:650`; `patch/starship-sheet.mjs:1234` |
| `actor.VehicleActorSheet.prototype._prepareItemFeature` | `base-actor-sheet.mjs:942` (inherited) | prot | | `patch/starship-sheet-inventory.mjs:656` |
| `actor.VehicleActorSheet.prototype._configureRenderOptions` | `base-actor-sheet.mjs:183` (inherited) | inh | | `patch/starship-sheet.mjs:1129` |
| `actor.VehicleActorSheet.prototype._onDropActor` | `vehicle-sheet.mjs:597` | ovr | MIXED | `patch/starship-sheet.mjs:1268` |
| `actor.{AbilityConfig,SkillToolConfig}.prototype._preparePartContext` | `actor/config/ability-config.mjs:35`, `skill-tool-config.mjs:36` | inh | WRAPPER | `patch/proficiency.mjs:611`, `:617` |
| `actor.ArmorClassConfig.prototype._preparePartContext` | `actor/config/armor-class-config.mjs:60` | ovr | | `patch/starship-armor-class-config.mjs:47` |
| `shared.MovementSensesConfig.prototype._preparePartContext` | `shared/movement-senses-config.mjs:85` | inh | | `starship-movement-config.mjs:182` (template literal) |
| `item.ItemSheet5e.prototype._prepareDetailsContext` | `item/item-sheet.mjs:371` | prot | | `patch/starship-feature-recovery-labels.mjs:51` |
| `item.ItemSheet5e.prototype._renderHTML` | Foundry `client/applications/api/handlebars-application.mjs:118` (inherited) | prot, ovr | | `patch/starship-weapon-facing.mjs:369` |
| `activity.ActivityUsageDialog.prototype._prepareScalingContext` / `_prepareSubmitData` | `activity/activity-usage-dialog.mjs:369` / `:515` | prot / — | via `addHookAsync` | `patch/addHooks.mjs:75`, `:76` |
| `components.ProficiencyCycleElement.prototype.type#set` / `validValues` | `components/proficiency-cycle.mjs:110` / `:125` | — | **OVERRIDE** | `patch/proficiency.mjs:590`, `:605` |
| `components.EffectsElement.prototype._onToggleCondition` | `components/effects.mjs:333` | prot | MIXED | `starship-conditions.mjs:582` |
| `components.DamageApplicationElement.prototype.getTargetOptions` | `components/damage-application.mjs:158` | — | | `starship-damage-reduction.mjs:181` |
| `TokenConfig5e` / `PrototypeTokenConfig5e` `.prototype._prepareResourcesTab` | `token-config.mjs:41` / `:246` | inh | | `starship-token-resources.mjs:42`, `:43` |
| `foundry.applications.hud.TokenHUD.prototype._getStatusEffectChoices` | Foundry `client/applications/hud/token-hud.mjs:101` | prot | MIXED | `starship-token-status.mjs:937` |

### Direct prototype assignments (not through libWrapper)

| Assignment | Upstream member | SW5e site |
| --- | --- | --- |
| `ItemDataModel.prototype.getProperty = …` | none: adds a new method (no `getProperty` in dnd5e 6.1.2 `module/`) | `patch/properties.mjs:8` |
| `AbilityScoreImprovementFlow.prototype._prepareContentContext` / `_handleForm` / `_onDrop` replaced, keeping the original | `applications/advancement/ability-score-improvement-flow.mjs:81` / `:235` / `:276` (inh / ovr / inh) | `patch/variantRules.mjs:154`, `:196`, `:263` |
| `DamageApplicationElement.prototype.getTargetOptions` fallback, used only when the class is not reachable through the `dnd5e` namespace | `components/damage-application.mjs:158` | `starship-damage-reduction.mjs:191`–`194` |

Direct assignment bypasses libWrapper's conflict detection and wrapper chaining with other modules. That conflicts with the guidance in [`FOUNDRY_DEVELOPMENT.md` §2](../process/FOUNDRY_DEVELOPMENT.md#2-ownership-and-extension-boundaries) against direct prototype reassignment. This is a **potential concern**, not a verified defect. No change is made here.

## Custom hooks emitted by SW5e

`patch/addHooks.mjs` re-emits wrapped calls as `sw5e.pre<Name>` / `sw5e.<Name>`. The namespace is `HOOKS_NAMESPACE`, which equals the legacy ID `sw5e` (`scripts/module-support.mjs:4`). `sw5e.ActorSheet5eCharacter.getData` is listened to at `patch/maneuver.mjs:367` and `patch/powercasting.mjs:960`, but no emitter was found in `scripts/`. **Open question:** these listeners may be dead code left over from the AppV1 sheet.

## Open questions

- `addHooks.mjs:58` says "ActorDataModel is not exported in dnd5e 6.1". In 6.1.2 it is exported as `dnd5e.dataModels.abstract.ActorDataModel` (`module/data/abstract/_module.mjs:2`), though not under `dataModels.actor`. Wrapping `CommonTemplate.prototype._prepareScaleValues` affects only subclasses of `CommonTemplate`. Whether group-type actors need the hook is `UNVERIFIED`.
- How these wrappers interact with other modules that wrap the same targets is not recorded. Check the relevant targets when an interoperability report arrives.
- `starship-token-resources.mjs:40` records its targets as "confirmed against dnd5e 5.2.5". They also resolve in 6.1.2 (this page), but the comment predates that check.
