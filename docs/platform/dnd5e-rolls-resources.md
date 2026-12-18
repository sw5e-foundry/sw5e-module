---
topic: dnd5e-rolls-resources
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - https://github.com/foundryvtt/dnd5e/tree/release-6.1.2/module (dice/basic-roll.mjs, documents/actor/actor.mjs, documents/actor/proficiency.mjs, documents/item.mjs, documents/token.mjs)
  - scripts/** hook listeners and wrappers at 14800a36a
---

# dnd5e rolls and resources

## Summary

- dnd5e builds every roll in three stages (`build` → configure, evaluate, post), and fires named hooks for each roll type. Adjust rolls in `dnd5e.preRoll*` / `dnd5e.postBuild*RollConfig` hooks rather than wrapping roll methods.
- Damage, rests and resources have their own `Hooks.call` hooks. Returning `false` cancels the action.
- `getRollData` is the source of `@` formula data. SW5e wraps it to add its own fields.

## Native behaviour (`SOURCE@dnd5e-6.1.2`)

### Roll pipeline (`module/dice/basic-roll.mjs`)

- `BasicRoll.build(config, dialog, message)` (`:68`) runs `buildConfigure`, `buildEvaluate` and `buildPost`.
- `buildConfigure` appends `""` to `config.hookNames`. For each name it calls `Hooks.call("dnd5e.preRoll<Name>")` and then `Hooks.call("dnd5e.preRoll<Name>V2")` (`:99`–`100`). If either returns `false`, no rolls are made. After each roll is built it calls `Hooks.callAll("dnd5e.postBuild<Name>RollConfig", config, roll, index)` (`:111`). The roll configuration dialog fires the same hook (`applications/dice/roll-configuration-dialog.mjs:319`).
- `dnd5e.postRollConfiguration` is documented in the same file (`:127`–`129`).
- Because `hookNames` ends with `""`, the generic `dnd5e.preRoll`/`dnd5e.preRollV2` also fire for every roll type. Specific names (attack, damage, skill, savingThrow, abilityCheck, …) are set by each caller.

### Damage, rests, cards (`module/documents/…`)

| Hook | Kind | Where |
| --- | --- | --- |
| `dnd5e.calculateDamage(actor, damages, options)` | `call` | `actor/actor.mjs:1001` |
| `dnd5e.preApplyDamage(actor, amount, updates, options)` | `call` | `actor/actor.mjs:827` |
| `dnd5e.applyDamage(actor, amount, options)` | `callAll` | `actor/actor.mjs:849` |
| `dnd5e.<type>Rest(actor, config)`, i.e. `shortRest`/`longRest` | `call` | `actor/actor.mjs:2334` |
| `dnd5e.preRestCompleted`, `dnd5e.restCompleted` | `call` / `callAll` | `actor/actor.mjs:2440`, `:2483` |
| `dnd5e.preDisplayCard(item, messageConfig)` | `call` | `item.mjs:806` |

### Roll data and resources

- `Actor5e#getRollData` (`actor/actor.mjs:597`) supplies formula data. `Actor5e#modifyTokenAttribute` (`:770`) and `TokenDocument5e#getBarAttribute` (`token.mjs:149`) handle token bars.
- `Proficiency#flat` (`actor/proficiency.mjs:47`) and `#dice` (`:58`) give the proficiency value.
- Activity consumption is in [dnd5e-activities-advancement](dnd5e-activities-advancement.md).

## SW5e integration

| Kind | Items |
| --- | --- |
| Roll hooks | `dnd5e.preRollAttack` (2), `preRollSavingThrow` (2), `preRollSkill`, `preRollDamage`, `preRollAbilityCheck`, `postRollConfiguration`, `postBuildAttackRollConfig` |
| Damage hooks | `dnd5e.calculateDamage`, `preApplyDamage`, `applyDamage` |
| Rest hooks | `dnd5e.shortRest` (3), `dnd5e.longRest` (3) |
| Card hook | `dnd5e.preDisplayCard` |
| Wrapped | `Actor5e#getRollData`, `#modifyTokenAttribute`; `TokenDocument5e#getBarAttribute`; `Proficiency#flat`/`#dice`; `AttackActivity#rollAttack`; `DamageApplicationElement#getTargetOptions` (see [api-surface](api-surface-and-libwrapper.md)) |

Counts are listener registrations found by search on 2026-12-17 (not proven exhaustive). Powercasting point computation is a SW5e subsystem described in [`developer-guide.md`](../developer-guide.md). This page does not restate it.

## Prefer native when…

- Modifying a roll: use the roll-type `preRoll*` hook (or `postBuild*RollConfig` for per-roll parts) instead of wrapping the roll method.
- Resources: use activity consumption targets and `getRollData` fields rather than custom resource counters where dnd5e has a matching concept.

## Version notes

- `dnd5e.preRoll*V2` and the generic `""` hook name exist at 6.1.2. When they were introduced was not traced (`UNVERIFIED`). Pre-4.0 roll hooks (`dnd5e.preRollAttack` with the old argument shape) belong to the legacy history (P3).
