---
topic: lifecycle-hooks-settings
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - Foundry 14.371 resources/app (client/game.mjs, client/helpers/hooks.mjs, client/helpers/client-settings.mjs, client/documents/collections/world-settings.mjs)
  - https://github.com/foundryvtt/dnd5e/blob/release-6.1.2/dnd5e.mjs
  - scripts/module.mjs, scripts/settings.mjs, scripts/module-support.mjs at 14800a36a + working tree
---

# Lifecycle, hooks and settings

## Summary

- Do registration (settings, data models, sheets, `CONFIG` entries, libWrapper) in `init`. Do anything that needs `game.packs`, documents or other users' data in `ready`.
- `Hooks.call` stops at the first listener that returns `false`. `Hooks.callAll` always runs every listener. Only `call` hooks can be vetoed.
- Settings are namespaced. SW5e writes to `sw5e-module` and reads the legacy `sw5e` namespace too. See [Settings](#settings).

## Native behaviour

### Lifecycle (`SOURCE@foundry-14.371` `client/game.mjs`)

| Hook | Called at | Use for |
| --- | --- | --- |
| `init` | `Hooks.callAll("init")`, `game.mjs:658` | registrations; no documents yet |
| `i18nInit` | after localization loads | anything that needs translated strings |
| `setup` | `Hooks.callAll("setup")`, `game.mjs:745` | after packages are initialized, before documents are prepared |
| `ready` | `Hooks.callAll("ready")`, `game.mjs:784` | documents, packs and users are available; GM-only work such as migration |

dnd5e registers its own `Hooks.once` listeners for `init`, `setup`, `i18nInit` and `ready` (`SOURCE@dnd5e-6.1.2` `dnd5e.mjs:61`, `:483`, `:553`, `:610`).

SW5e's `init` (`scripts/module.mjs:104`) assumes that dnd5e's `init` listener has already run. Listeners run in registration order (`hooks.mjs`, see below), and the system's script is loaded before module scripts. That load order is `INFERRED`: it was not traced in `game.mjs`.

### Hooks API (`SOURCE@foundry-14.371` `client/helpers/hooks.mjs`)

- `Hooks.on(hook, fn, {once})` (`:49`), `Hooks.once` (`:70`) and `Hooks.off` (`:81`) register and remove listeners. Listeners run in the order they were registered.
- `Hooks.callAll(hook, ...args)` (`:114`) calls every listener, and a return value cannot stop it.
- `Hooks.call(hook, ...args)` (`:138`) stops when a listener returns `false`, and itself returns `false`. dnd5e uses `call` for every `pre*` hook, so a SW5e listener that returns `false` cancels the dnd5e action. Examples: `dnd5e.preUseActivity` and `dnd5e.preRoll*`. See [dnd5e-rolls-resources](dnd5e-rolls-resources.md).
- ApplicationV2 render hooks are named for each class in the inheritance chain. See [applications-and-sheets](applications-and-sheets.md#render-hooks).

<a id="settings"></a>
### Settings (`SOURCE@foundry-14.371` `client/helpers/client-settings.mjs`)

- `game.settings.register(namespace, key, data)` (`:125`) and `registerMenu` (`:185`) register settings. `get` (`:212`) and `set` (`:249`) read and write them.
- The scopes are `world` (stored as a world `Setting` document), `client` (local storage) and `user`.
- `WorldSettings#getSetting(key, user)` finds a stored world setting by full key (`namespace.key`) and user (`world-settings.mjs:35`). It can read a stored value for a namespace that has no registered setting this session.

## SW5e integration

| Area | Where | Notes |
| --- | --- | --- |
| `init` | `scripts/module.mjs:91`–`141` | settings, `addHooks` (libWrapper), templates, `CONFIG.DND5E` patch, data models, then about 40 `patch*`/`register*Hooks` calls |
| `ready` | `scripts/module.mjs:143`–`149` | `patchPacks`, proficiency finalization, diagnostics, then `migrations.needsMigration()` → `migrateWorld()` |
| Settings | `scripts/settings.mjs` | one menu (`migrationTools`); 10 `world` and 1 `client` setting under `sw5e-module`; hidden `moduleMigrationVersion` registered under both `sw5e-module` and `sw5e` (`:32`–`36`) |
| Listeners | `scripts/**` | Foundry: `renderActorSheetV2` (10), `updateActor`/`preUpdateActor` (8 each), `renderItemSheet5e` (6), `ready` (6), and others. dnd5e: `dnd5e.preUseActivity` (4), `shortRest`/`longRest` (3 each), `preRollSavingThrow`/`preRollAttack` (2 each), and others. Counts from a search on 2026-12-17, not proven exhaustive. |
| Emitted | `scripts/**` | `dnd5e.getItemContextOptions` (1). Two listeners for `sw5e.ActorSheet5eCharacter.getData` have no emitter (see [api-surface](api-surface-and-libwrapper.md#open-questions)). |

The settings namespace helper (`getModuleSettingValue`) and the migration stamp rules are documented in [`developer-guide.md`](../developer-guide.md#migration). Stamp identity across products is researched as R11f in [migrations](migrations.md).

## Prefer native when…

- A setting, menu or keybinding: use `game.settings` and `game.keybindings`, never a custom store.
- Reacting to an upstream action: prefer a documented `dnd5e.*` hook over a libWrapper wrapper. See [extension-points](extension-points.md).

## Open questions

- `UNVERIFIED`: the exact load order of system and module `esmodules` in 14.371 (`game.mjs` was not traced).
