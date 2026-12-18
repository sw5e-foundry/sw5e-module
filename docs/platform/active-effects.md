---
topic: active-effects
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - Foundry 14.371 resources/app (common/documents/active-effect.mjs, client/documents/active-effect.mjs, common/constants.mjs)
  - https://foundryvtt.com/releases/14.359 (read 2026-12-17, via researcher fetch)
  - scripts/space-station.mjs, scripts/starship-token-status.mjs at 14800a36a
---

# Active Effects

## Summary

- In V14, effect changes live in `system.changes`, and each change has a **string** `type` (`add`, `override`, …). Numeric `mode` and top-level `changes` are migrated on construction by a deprecated shim.
- Write new effect data in the V14 shape. Data in the old shape still loads, but only through the shim.
- Override the V14 extension points (`applyChangeField`, `_applyChange<Type>`), not the deprecated `apply`/`applyField`/`_applyLegacy`.

## Native behaviour

### Change data and migration (`SOURCE@foundry-14.371` `common/documents/active-effect.mjs`)

- `BaseActiveEffect.migrateData` (`:152`):
  - moves top-level `changes` into `system.changes` (`:175`);
  - converts a numeric `mode` into a string `type` with `#MODES_TO_TYPES` (`:136`–`143`: `0 custom`, `1 multiply`, `2 add`, `3 downgrade`, `4 upgrade`, `5 override`), and deletes `mode` (`:180`–`183`);
  - sets `flags.core.originText` and nulls `origin` when `origin` is not a parseable UUID;
  - moves `duration.startTime`/`startRound`/`startTurn`/`combat` into `start.*`.

  Each block is commented `@deprecated since v14`. Like all `migrateData`, it runs in memory on construction ([documents-and-data-models](documents-and-data-models.md#datamodel-construction)).
- An accessor defined on each change (`:302`–`312`) warns when the numeric `mode` is read, and converts a `mode` that is written into `type`.
- `CONST.ACTIVE_EFFECT_CHANGE_TYPES` (`common/constants.mjs:107`) holds the string types. `CONST.ACTIVE_EFFECT_MODES` (`:2369`) is a Proxy that warns: "Changes now have string types".

### Application (`SOURCE@foundry-14.371` `client/documents/active-effect.mjs`)

- `static applyChange` (`:526`), `applyChangeField` (`:571`) and `_applyChangeUnguided` (`:593`) dispatch to `_applyChangeAdd`/`Subtract`/`Multiply`/`Override`/`Upgrade`/`Custom` (`:750`–`900`).
- Overriding the pre-V14 methods warns `since: 14, until: 16` (`:542`–`664`). `apply`, `applyField` and `_applyLegacy` are `@deprecated since v14` (`:1064`–`1089`).
- `shouldApplyChange` (`:499`), `isExpiryEvent` (`:916`) and the duration helpers (`:287`–`416`) handle filtering and expiry. `static fromStatusEffect` (`:127`) builds status effects.

### V14 platform notes (`DOCS@v14`, 14.359 release notes, read 2026-12-17 via researcher)

ActiveEffects became primary documents that can be stored directly in compendium packs. `CONFIG.ActiveEffect.legacyTransferral` support was retired.

## SW5e integration

| Where | What | Status |
| --- | --- | --- |
| `scripts/space-station.mjs:115`–`134` | builds effect data with top-level `changes: [{ mode: 2, … }]` | Works only through the deprecated `migrateData` shim. See [F14-4](breaking-changes.md#foundry-v14). |
| `scripts/starship-token-status.mjs:794` | creates status `ActiveEffect`s | not inspected for change shape |
| `applications.components.EffectsElement#_onToggleCondition`, `CONFIG.Actor.documentClass#toggleStatusEffect`, `TokenHUD#_getStatusEffectChoices`, `BaseActorSheet#_prepareEffectsContext` | wrapped | see [api-surface](api-surface-and-libwrapper.md) |
| Pack source (`packs/_source/`) | effect changes | not surveyed for `mode` vs `type`; deferred to P3 history |

## Prefer native when…

- Status conditions: register them in `CONFIG.statusEffects` and the dnd5e condition config, and use `toggleStatusEffect`. Wrap only where SW5e needs different choices.
- Change arithmetic: use a standard `type`. Use `custom` only with an `applyChangeField` override.

## Open questions

- `UNVERIFIED`: whether the `migrateData` shim for `mode` has an announced removal version. The code comment says only "deprecated since v14". The method overrides say `until: 16`.
