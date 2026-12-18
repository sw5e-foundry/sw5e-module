---
topic: extension-points
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - the other pages in this folder (each claim is cited there)
---

# Extension points: choosing how to integrate

## Summary

Use the least invasive mechanism that does the job. Each step down this list couples SW5e more tightly to upstream internals and adds maintenance on every Foundry or dnd5e release.

| Order | Mechanism | Use when | Coupling | Where it is documented |
| --- | --- | --- | --- | --- |
| 1 | **`CONFIG` entries** (`CONFIG.DND5E.*`, `CONFIG.statusEffects`, `CONFIG.Item.dataModels`) | adding damage types, abilities, tools, activity or advancement types, statuses or item subtypes | lowest: upstream reads them by design | `scripts/patch/config.mjs`; [dnd5e-activities-advancement](dnd5e-activities-advancement.md#registries) |
| 2 | **Registration APIs** (`game.settings.register`, `DocumentSheetConfig.registerSheet`, `module.json` `documentTypes`) | settings, sheets, new document subtypes | low | [lifecycle-hooks-settings](lifecycle-hooks-settings.md#settings), [applications-and-sheets](applications-and-sheets.md) |
| 3 | **Documented hooks** (`dnd5e.preUseActivity`, `dnd5e.preRoll*`, `render{Class}`, `preUpdateActor`, …) | reacting to or vetoing an upstream action | low to medium: arguments can change between majors | [lifecycle-hooks-settings](lifecycle-hooks-settings.md), [dnd5e-rolls-resources](dnd5e-rolls-resources.md) |
| 4 | **Data-model hooks** (`_migrateData`, `migrateData`, `prepare*Data` in SW5e's own models) | shaping SW5e's own data | low, inside SW5e's types | [documents-and-data-models](documents-and-data-models.md) |
| 5 | **Subclassing** an upstream class and registering the subclass | a whole new sheet or document class | medium: protected members may change | [applications-and-sheets](applications-and-sheets.md) |
| 6 | **libWrapper** on an upstream method | no hook or config seam exists | high: tied to the member's name, signature and behaviour | [api-surface-and-libwrapper](api-surface-and-libwrapper.md) |
| 7 | **Direct prototype assignment** | never for new code | highest: bypasses libWrapper conflict handling | [api-surface → direct assignments](api-surface-and-libwrapper.md) |

## Rules of thumb

- Before writing a libWrapper wrapper, search the installed dnd5e source for a `Hooks.call("dnd5e.` near the behaviour. dnd5e 6.1.2 exposes `pre*` hooks for activity use, consumption, every roll type, damage, rests and chat cards ([dnd5e-rolls-resources](dnd5e-rolls-resources.md)).
- A wrapper on an `@protected` or untagged `_`-prefixed member must be listed in the api-surface inventory with its defining class. Re-check it on every dnd5e release (tag diff, as in [api-surface → Version scope](api-surface-and-libwrapper.md#version-scope)).
- Registering a type is not optional: an advancement of an unregistered type is invisible at runtime ([dnd5e-activities-advancement](dnd5e-activities-advancement.md#unregistered-advancement-types)).
- Render hooks are keyed by class name. A listener for a class name that no longer exists fails silently ([applications-and-sheets](applications-and-sheets.md#render-hooks)).
- Write data in the current upstream shape, not a shape that only a deprecated `migrateData` shim accepts (for example [F14-4](breaking-changes.md#foundry-v14)).

## Evidence

This page is guidance derived from the cited facts on the linked pages (`INFERRED`). It adds no source claims of its own, and it authorizes nothing: the governing standard is [`FOUNDRY_DEVELOPMENT.md`](../process/FOUNDRY_DEVELOPMENT.md).
