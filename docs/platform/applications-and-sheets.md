---
topic: applications-and-sheets
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - Foundry 14.371 resources/app (client/applications/api/application.mjs, client/applications/api/handlebars-application.mjs)
  - https://github.com/foundryvtt/dnd5e/tree/release-6.1.2/module/applications
  - scripts/patch/*sheet*.mjs, scripts/applications/starship-actor-sheet.mjs, scripts/patch/dataModels.mjs at 14800a36a
---

# Applications and sheets

## Summary

- All dnd5e 6.x actor and item sheets are ApplicationV2 with `HandlebarsApplicationMixin`. Extend them through `PARTS`, context preparation and render hooks, not by editing the DOM after every render where a part or context hook would do.
- Render hooks fire once **per class in the inheritance chain**, from the concrete class upward. `renderActorSheetV2` therefore fires for every V2 actor sheet.
- How tabs work, and SW5e's starship and character tabs, are documented in [`docs/actor-sheet-tabs.md`](../actor-sheet-tabs.md). That page is written against Foundry 13 and dnd5e 5.x, and its version notes are below.

## Native behaviour

<a id="render-hooks"></a>
### ApplicationV2 render cycle and hooks (`SOURCE@foundry-14.371` `client/applications/api/application.mjs`)

- `render` runs `_preFirstRender` (first render only), then `_preRender` (hook `preRender{Class}`), then HTML rendering, then `_onFirstRender`, `_onRender` (hook `render{Class}`) and `_postRender` (`:543`–`596`). Closing runs `_preClose`, then `_onClose` (hook `close{Class}`) (`:1010`–`1039`).
- `#callHooks` (`:1736`–`1740`) walks `inheritanceChain()` (`:416`) and calls `Hooks.callAll(hookName.replace("{}", cls.name), this, ...args)` for each class with a name. A dnd5e character sheet therefore fires `renderCharacterActorSheet`, then `renderBaseActorSheet`, …, then `renderActorSheetV2`, then `renderApplicationV2`. The chain is class names in the installed code, so a renamed upstream class silently changes the hook name.
- `DEFAULT_OPTIONS` are merged along the same chain (`_initializeApplicationOptions`, `:437`–`450`).
- `_getHeaderControls` fires `getHeaderControls{Class}` (`:761`–`764`).

### Handlebars parts (`SOURCE@foundry-14.371` `client/applications/api/handlebars-application.mjs`)

- `static PARTS` (`:51`) declares template parts. `_configureRenderParts` (`:88`) can add, remove or reorder parts per render. `_preparePartContext(partId, context)` (`:153`) builds each part's context. `_renderHTML` (`:118`) and `_replaceHTML` (`:191`) render and insert them.
- A part re-renders in place, so DOM nodes injected into a part by a render hook are lost on the next render of that part. They must be re-injected on every `render{Class}` call.

### dnd5e sheet layer (`SOURCE@dnd5e-6.1.2`)

- `PrimarySheetMixin` (`module/applications/api/primary-sheet-mixin.mjs`) defines `static TABS` (`:36`) and `_getTabs()` (`:213`, `@protected`). `_getTabs` is called while the context is prepared (`:180`).
- `BaseActorSheet` (`module/applications/actor/api/base-actor-sheet.mjs`) holds the actor-sheet context preparation that SW5e wraps (`_prepareEffectsContext`, `:254`, and others). The full list is in [api-surface](api-surface-and-libwrapper.md#applications-and-components).
- Sheets are registered with `foundry.applications.apps.DocumentSheetConfig.registerSheet(documentClass, scope, sheetClass, options)`.

## SW5e integration

| Mechanism | Where | Notes |
| --- | --- | --- |
| Own sheet classes | `scripts/patch/dataModels.mjs:262` (`ItemSheetSW5E` for the module's item subtypes); `scripts/applications/starship-actor-sheet.mjs:315`–`319` (dedicated starship sheet) | registered through `DocumentSheetConfig.registerSheet` |
| Wrapped sheet methods | `BaseActorSheet` (7), `VehicleActorSheet` (6), `CharacterActorSheet` (2), `ItemSheet5e` (2), and others | see [api-surface](api-surface-and-libwrapper.md#applications-and-components) |
| Render hooks | `renderActorSheetV2` (10 listeners), `renderItemSheet5e` (6), `renderApplicationV2` (3), `renderChatMessageHTML` (3), `renderBaseActorSheet`, `renderActorSheet5e`, `renderActorDirectory`, `closeItemSheet5e` | A hook fires only if a class of that exact name is in the chain. `ItemSheet5e` exists (`module/applications/item/item-sheet.mjs:21`), so `renderItemSheet5e` and `closeItemSheet5e` match. **No class named `ActorSheet5e` exists anywhere in dnd5e 6.1.2** (search of `module/` and `dnd5e.mjs`). The `renderActorSheet5e` listener (`scripts/patch/chassis-item-sheet.mjs:1146`) therefore cannot fire from a dnd5e sheet. It is a pre-5.0 name. `SOURCE@dnd5e-6.1.2`; the runtime effect is `UNVERIFIED`. |
| Tab injection | `starship-sheet.mjs`, `character-deployment-sheet.mjs` | design in [`actor-sheet-tabs.md`](../actor-sheet-tabs.md) |

## Prefer native when…

- Adding a section: prefer a new `PARTS` entry or a wrapped `_preparePartContext` over DOM insertion in a render hook.
- Adding a tab: prefer adding to `TABS` or `_getTabs` output plus a part, as dnd5e does, over building tab buttons by hand.
- Custom justified: when dnd5e exposes no part or context seam for the data (for example, starship Hull/Shield summary), a render hook with idempotent re-injection is acceptable. Record it in the subsystem doc.

## Version notes

- [`actor-sheet-tabs.md`](../actor-sheet-tabs.md) describes Foundry v13 and dnd5e 5.x `VehicleActorSheet`. For 6.1.2 the wrapped members were checked by tag diff ([api-surface → Version scope](api-surface-and-libwrapper.md#version-scope)). The rest of that page's description has not been re-verified against 6.1.2 (`INFERRED` unchanged).
- ApplicationV2 sheets appear in dnd5e at 5.0.0 ([D5-1](breaking-changes.md#dnd5e)).

## Open questions

- `UNVERIFIED` at runtime: what the unreachable `renderActorSheet5e` listener was meant to do (prefetch installed-modification effects), and whether anything depends on it. This is a potential concern for separate planning, not changed here.
