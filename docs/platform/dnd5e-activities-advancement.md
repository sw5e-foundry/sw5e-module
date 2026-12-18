---
topic: dnd5e-activities-advancement
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - https://github.com/foundryvtt/dnd5e/tree/release-6.1.2/module (config.mjs, documents/activity, documents/advancement, data/advancement, data/fields, applications/advancement)
  - scripts/patch/item-choice-advancement.mjs, scripts/patch/variantRules.mjs, scripts/patch/medpac.mjs, packs/_source/starships/starship-sizes at 14800a36a
---

# dnd5e activities and advancement

## Summary

- Activities (dnd5e ≥ 4.0.0) are what an item *does*: attack, save, heal, and so on. They live in `item.system.activities`. Use them, and the `dnd5e.*Activity*` hooks, rather than item-level roll code.
- Advancement is what an item *grants* on level-up. Its types are registered in `CONFIG.DND5E.advancementTypes`. **An advancement of an unregistered type is dropped from the runtime collection.** See [Unregistered types](#unregistered-advancement-types).
- dnd5e 6.0 renamed advancement `title`/`icon` to `name`/`img` and migrates the old names on load.

## Native behaviour (`SOURCE@dnd5e-6.1.2`)

<a id="registries"></a>
### Registries (`module/config.mjs`)

- `DND5E.activityTypes` (`:4607`): `attack`, `cast`, `check`, `damage`, `enchant`, `forward`, `heal`, `order`, `save`, `summon`, `teleport`, `transform`, `utility`. Each entry has a `documentClass`.
- `DND5E.advancementTypes` (`:4658`): `AbilityScoreImprovement`, `HitPoints`, `ItemChoice`, `ItemGrant`, `ModifyItem`, `ScaleValue`, `Size`, `Subclass`, `Trait`.

### Activity use flow (`module/documents/activity/mixin.mjs`)

| Step | Hook (all `Hooks.call` unless noted) | Line |
| --- | --- | --- |
| before use; `false` cancels | `dnd5e.preUseActivity(activity, usageConfig, dialogConfig, messageConfig)` | `:258` |
| before consumption; `false` cancels | `dnd5e.preActivityConsumption` | `:338` |
| consumption updates computed; `false` cancels | `dnd5e.activityConsumption(activity, usageConfig, messageConfig, updates)` | `:354` |
| chat card (`callAll`) | `dnd5e.preCreateUsageMessage`, `dnd5e.postCreateUsageMessage` | `:806`, `:818` |
| after use | `dnd5e.postUseActivity(activity, usageConfig, results)` | `:308` |

The usage dialog is `applications.activity.ActivityUsageDialog` (`_prepareScalingContext :369`, `_prepareSubmitData :515`).

### Advancement

- Hooks: `dnd5e.preAdvancementManagerRender` (`applications/advancement/advancement-manager.mjs:548`), `dnd5e.preAdvancementManagerComplete` (`:920`), and `dnd5e.getItemAdvancementContext` (`documents/advancement/advancement.mjs:466`, `callAll`).
- `BaseAdvancement` (`data/advancement/base-advancement.mjs`) has `name` (`:40`) and `img` (`:42`). Its migration copies `title` → `name` and `icon` → `img` and deletes the old keys (`:56`–`62`), in memory. The `title` and `icon` getters on `Advancement` warn `since DnD5e 6.0, until DnD5e 7.0` (`documents/advancement/advancement.mjs:145`, `:178`).

<a id="unregistered-advancement-types"></a>
### Unregistered types

- `AdvancementCollectionField` resolves each entry's model with `CONFIG.DND5E.advancementTypes[type]?.documentClass` (`data/fields/advancement-collection-field.mjs:11`).
- `AdvancementCollection` adds only entries that are `instanceof BaseAdvancement`. Others are skipped, so an advancement whose type has no registered class does not appear in `item.system.advancement` at runtime. Whether its raw data stays in the stored source through later updates was not traced (`UNVERIFIED`; handed to the P3 gap register).

## SW5e integration

| Where | What |
| --- | --- |
| `scripts/patch/item-choice-advancement.mjs` | extends the registered `ItemChoice` class's valid types for maneuvers (after dnd5e `init`; `scripts/module.mjs:104`) |
| `scripts/patch/variantRules.mjs` | ASI flow: libWrapper on `AbilityScoreImprovementAdvancement#allowFeat/apply/reverse`, plus direct prototype assignment of `AbilityScoreImprovementFlow#_prepareContentContext/_handleForm/_onDrop` (`:154`, `:196`, `:263`) |
| `scripts/patch/medpac.mjs` and others | wraps `UtilityActivity#onChatAction`, `AttackActivity#rollAttack/getAttackData`, `SaveActivity#prepareFinalData`, `HealActivity#ability` |
| `dnd5e.preUseActivity` (4 listeners), `dnd5e.activityConsumption`, `dnd5e.preCreateUsageMessage` | hook listeners |
| `packs/_source/starships/starship-sizes/*.yml` | advancement entries of type `HullPoints` and `ShieldPoints`. Neither dnd5e 6.1.2 nor SW5e registers these types (searched `scripts/` for `advancementTypes`), so they are skipped at runtime as described above. |
| Pack source advancement entries | use the pre-6.0 keys `title`/`icon` (about 1,500 occurrences in 538 files; a key count, not parsed). Loaded through the dnd5e 6 migration; see [D6-3](breaking-changes.md#dnd5e). |

Full target list, status tags and defining classes: [api-surface](api-surface-and-libwrapper.md).

## Prefer native when…

- New item behaviour: add or configure an activity type instead of wrapping `Item5e` roll methods.
- New level-up choices: configure an existing advancement type (`ItemChoice`, `ItemGrant`, `ScaleValue`) before writing a new one. A new type must be registered in `CONFIG.DND5E.advancementTypes`, or its data is invisible at runtime.

## Version notes

- Activities first appear at 4.0.0 ([D4-1](breaking-changes.md#dnd5e)). Advancement `name`/`img` changed at 6.0.0 ([D6-3](breaking-changes.md#dnd5e)).

## Open questions

- `UNVERIFIED`: whether `HullPoints`/`ShieldPoints` advancement data is preserved in storage when a starship-size item is updated under dnd5e 6.1.2, and whether these types were ever registered by the legacy SW5e system (P3, `history/sw5e-system.md`).
