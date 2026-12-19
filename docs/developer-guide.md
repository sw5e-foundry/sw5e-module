# Developer Guide

This guide is for contributors working directly in the `sw5e-module` repository. It explains where the important parts of the module live, how local changes flow into Foundry, and which files matter most when you need to debug or extend the project.

If you need a simpler setup-first walkthrough, start with the wiki's [Local Setup and Workflow](https://github.com/sw5e-foundry/sw5e-module/wiki/Local-Setup-and-Workflow). This document is the more technical companion for developers. Project workflow, Foundry development standards and QA requirements live in [`docs/process/`](./process/).

## Project Purpose

`sw5e-module` is a Foundry VTT module that layers SW5E content and behavior on top of the `dnd5e` system. It is not the legacy standalone SW5e game system.

The main manifest is [`module.json`](../module.json). It defines module metadata, the entry script, loaded styles, languages, compatibility, the custom `sw5e-module.maneuver` Item type, migration thresholds and the full compendium registry. It is the authority for supported versions; at the time of writing it declares Foundry `14.367` minimum / `14.370` verified, `dnd5e` minimum and verified `6.1.1` with maximum `6.1.2`, and `lib-wrapper` `1.13.5.1`. A maximum above the verified version allows activation for testing; it is not a verified-compatibility claim. Newer Foundry or dnd5e builds used for development testing are test targets, not compatibility claims. Foundry 13 appears only as a historical migration source.

In a checkout, `module.json` `version` is the placeholder `#{VERSION}#`; the release workflow substitutes the real version.

## Repo Map

The repository is split between runtime code, UI assets, and compendium source data.

| Path | Purpose |
| --- | --- |
| [`module.json`](../module.json) | Foundry manifest, pack registry, compatibility metadata, entry script, and loaded styles/languages |
| [`scripts/module.mjs`](../scripts/module.mjs) | Main runtime bootstrap; registers settings, preloads templates, applies patches, and runs migrations |
| [`scripts/patch/`](../scripts/patch/) | Runtime compatibility and behavior patches for `dnd5e` and module features |
| [`scripts/templates.mjs`](../scripts/templates.mjs) | Registers and preloads Handlebars partials |
| [`scripts/settings.mjs`](../scripts/settings.mjs) | Module setting registration |
| [`scripts/migration.mjs`](../scripts/migration.mjs) | World migration entrypoints used on `ready` |
| [`templates/`](../templates/) | Handlebars templates and sheet fragments |
| [`styles/`](../styles/) | LESS sources (`styles/less/module.less` entry) and the generated, tracked `styles/module.css` |
| [`languages/`](../languages/) | Localization files |
| [`icons/`](../icons/) | Pack and UI art assets |
| [`packs/_source/`](../packs/_source/) | Editable compendium source, one YAML file per document (`_folder.yml` for folders) |
| [`packs/`](../packs/) | Generated Foundry compendium databases; do not edit by hand |
| [`utils/packs.mjs`](../utils/packs.mjs) | Pack build, clean, and unpack pipeline |
| [`.github/workflows/main.yml`](../.github/workflows/main.yml) | Release packaging workflow |
| [`README.md`](../README.md) | User-facing overview plus basic local dev notes |
| [`CHANGELOG.md`](../CHANGELOG.md) | Release history and dated addenda |
| [`docs/process/`](./process/) | Development workflow, Foundry development standards and QA requirements |
| [`docs/foundry-14-1.4.3-migration-gates.md`](./foundry-14-1.4.3-migration-gates.md) | Historical migration gate record and addenda |

## Runtime Architecture

At runtime, the module is loaded directly from source files. There is no frontend bundler in this repo.

```mermaid
flowchart TD
  moduleJson[module.json]
  moduleScript[scripts/module.mjs]
  initHook[Foundry init hook]
  readyHook[Foundry ready hook]
  settings[scripts/settings.mjs]
  templates[scripts/templates.mjs]
  patches[scripts/patch/*.mjs]
  packsPatch[scripts/patch/packs.mjs]
  migrations[scripts/migration.mjs]

  moduleJson --> moduleScript
  moduleScript --> initHook
  moduleScript --> readyHook
  initHook --> settings
  initHook --> templates
  initHook --> patches
  readyHook --> packsPatch
  readyHook --> migrations
```

The most important runtime entrypoint is [`scripts/module.mjs`](../scripts/module.mjs). In broad terms it does the following:

- On `init`, registers settings, registers `lib-wrapper` hooks, preloads templates, and applies the module's runtime patches.
- On `ready`, patches pack behavior, finishes proficiency setup, and runs world migrations if needed.

The patch layer in [`scripts/patch/`](../scripts/patch/) is where most feature work lands. Current patch files include areas such as:

- `addHooks.mjs` for wrapper and hook registration
- `config.mjs` and `dataModels.mjs` for `dnd5e` config/model changes
- `maneuver.mjs`, `powercasting.mjs`, `medpac.mjs`, and `blaster-reload.mjs` for feature-specific behavior
- `starship-prepare.mjs` and `starship-sheet.mjs` for starship-specific behavior and UI integration
- `packs.mjs` and `proficiency.mjs` for post-load pack and proficiency behavior

Advancement registration has upstream prerequisites, so verify the actual registration order in `scripts/module.mjs` before moving anything. `globalThis.sw5e` exposes migration, chassis, installed-mod effects, augmentation, customization, deployment and importer members; inspect callers before changing them, and do not assume they are stable public APIs.

### Subsystem map

Starting points, not an exhaustive tree. Trace actual calls before planning a change.

| Subsystem | Starting files |
| --- | --- |
| Configuration, models, wrappers | `scripts/patch/config.mjs`, `scripts/patch/dataModels.mjs`, `scripts/patch/addHooks.mjs` |
| Powers and recovery | `scripts/patch/powercasting.mjs`, `scripts/patch/force-recovery.mjs`, `scripts/patch/ideal-of-the-tranquil.mjs` |
| Maneuvers and advancement | `scripts/patch/maneuver.mjs`, `scripts/patch/item-choice-advancement.mjs`, `scripts/patch/proficiency.mjs`, `scripts/proficiency-utils.mjs` |
| Equipment | `scripts/patch/properties.mjs`, `scripts/patch/equippable-attunement.mjs`, `scripts/patch/blaster-reload.mjs`, `scripts/patch/blaster-ammo-ux.mjs`, `scripts/patch/medpac.mjs` |
| Chassis and customizations | `scripts/chassis.mjs`, `scripts/installed-mod-effects.mjs`, `scripts/augmentations.mjs`, `scripts/droid-customizations.mjs` and their apps |
| Starships | `scripts/patch/starship-create.mjs`, `starship-prepare.mjs`, `starship-sheet.mjs`, `starship-movement.mjs`, `starship-activity.mjs`, `starship-weapon-facing.mjs` (all in `scripts/patch/`); `scripts/starship-data.mjs` and the `scripts/starship-*` combat and resource helpers |
| Character integrations | `scripts/character-importer.mjs`, `scripts/character-deployments.mjs`, `scripts/patch/character-deployment-sheet.mjs`, `scripts/patch/character-sheet-tab-navigation.mjs`, `scripts/patch/special-traits-sheet.mjs` |
| Migration and identity | `scripts/migration.mjs`, `scripts/migration-identity.mjs`, `scripts/module-support.mjs`, `scripts/dnd5e-source-normalization.mjs` |
| Other | `scripts/patch/variantRules.mjs`, `scripts/patch/packs.mjs`, `scripts/sw5e-activity-trigger.mjs`, `scripts/dev/character-features-diagnostics.mjs` |

The `powers-maneuvers` pack holds both `sw5e-module.maneuver` Items and native `spell` Items. `module.json` is the authority for pack IDs and document types.

## UI And Template Layer

If a change is visible on a sheet, item form, or custom dialog, you will usually be working in one or more of these locations:

- [`scripts/augmentations-app.mjs`](../scripts/augmentations-app.mjs) and [`scripts/droid-customizations-app.mjs`](../scripts/droid-customizations-app.mjs) for the custom applications
- [`templates/items/details/details-maneuver.hbs`](../templates/items/details/details-maneuver.hbs) and related maneuver templates for maneuver-specific item sheet UI
- [`templates/starship-sheet-layer.hbs`](../templates/starship-sheet-layer.hbs) and related `templates/starship-sidebar-*.hbs` / `templates/starship-warnings-dialog.hbs` for starship sheet extensions
- [`templates/powercasting-sheet-tracker.hbs`](../templates/powercasting-sheet-tracker.hbs) for powercasting UI
- [`styles/module.css`](../styles/module.css) for module styling

For template-related debugging, also check [`scripts/templates.mjs`](../scripts/templates.mjs), which preloads the partials used by the module.

## Compendium Source Of Truth

The most important repo rule is:

- edit `packs/_source/`
- build into `packs/`

[`packs/_source/`](../packs/_source/) contains editable YAML source files. [`packs/`](../packs/) contains generated LevelDB compendium data used by Foundry. The generated `packs/` directory is intentionally ignored by git, except for the source subtree.

Do not hand-edit files under `packs/`. If you change compendium content and do not rebuild, Foundry will continue using stale generated data.

## Build And Data Pipeline

The build process in this repo is mostly about compendium packaging, not asset bundling.

Available npm scripts from [`package.json`](../package.json) (confirm them at your revision before running):

| Command | Purpose / caution |
| --- | --- |
| `npm ci` | Installs locked dependencies; `postinstall` then runs `build:styles` and `build:db`. Use `npm ci --ignore-scripts` to install without building. |
| `npm run lint` | `utils/lint-types.mjs` syntax and JSON checks |
| `npm run build:styles` | Compiles LESS into the tracked `styles/module.css` |
| `npm run build:db` | Compiles `packs/_source/` into Foundry compendia in `packs/`. Stop Foundry first; it locks the pack databases. |
| `npm run build` | `lint`, then `build:styles`, then `build:db` |
| `npm run compile` | `build:styles`, then `build:db` |
| `npm run build:json` / `build:source` / `extract` | Extracts built packs back into `packs/_source/` as YAML (`.yml`, despite the command name); can rewrite source data, so inspect before use |
| `npm run build:clean` | Cleans and normalizes source pack data; can rewrite source data |
| `npm run import:books` / `import:books:dry` | Journal import and its dry run; inspect effects before running |

Targeted commands are also supported:

- `npm run build:db -- classes`
- `npm run build:json -- classes Barbarian`
- `npm run build:clean -- classes Barbarian`

The implementation lives in [`utils/packs.mjs`](../utils/packs.mjs). That script:

- parses the `package [action] [pack] [entry]` CLI
- cleans and normalizes source data before writing output
- converts legacy SW5E data shapes into current `dnd5e`-compatible forms
- applies grant-reference corrections, NPC weapon backfill, starship and custom-bonus transformations
- compiles source into ClassicLevel databases under `packs/`
- extracts built pack data back into source files when needed

### Tests

Tests are standalone Node scripts, mostly `utils/test-*.mjs` plus a few nested suites under `utils/`. There is no `npm test`; run one file at a time with `node utils/test-<name>.mjs`. They are offline checks: a passing Node test does not establish behavior in a running Foundry and does not close a migration gate. A few tests need local inputs that are not in the repository (a Foundry install path via `FOUNDRY_VTT_APP`, or the untracked `ai/` sources) and fail or skip without them; record those as environment results, not product passes. `classic-level` uses a native binding, so do not assume it works on every platform. See [`docs/process/QUALITY_ASSURANCE.md`](./process/QUALITY_ASSURANCE.md) for evidence requirements.

## Common Change Routing

Use this as a quick "where should I start?" reference.

| If you need to change... | Start here |
| --- | --- |
| Compendium entry data | [`packs/_source/`](../packs/_source/) |
| A `dnd5e` behavior patch or system integration | [`scripts/patch/`](../scripts/patch/) |
| Module startup flow | [`scripts/module.mjs`](../scripts/module.mjs) |
| Template preloading | [`scripts/templates.mjs`](../scripts/templates.mjs) |
| Module settings | [`scripts/settings.mjs`](../scripts/settings.mjs) |
| Custom dialog/application behavior | `scripts/*-app.mjs` and the related `scripts/*-browser.mjs` |
| Sheet layout or injected markup | [`templates/`](../templates/) |
| CSS styling | [`styles/`](../styles/) |
| Localization text | [`languages/`](../languages/) |
| Asset paths or icons | [`icons/`](../icons/) |
| Pack build behavior | [`utils/packs.mjs`](../utils/packs.mjs) |
| Release packaging | [`.github/workflows/main.yml`](../.github/workflows/main.yml) |

## Typical Developer Workflows

### Code, Template, Style, Or Localization Change

1. Edit the relevant file in `scripts/`, `templates/`, `styles/`, or `languages/`.
2. Reload Foundry.
3. Re-test the affected feature.

You usually do not need `npm run build:db` for code-only or template-only work.

### Compendium Content Change

1. Edit the relevant file in `packs/_source/`.
2. Stop Foundry fully, then run `npm run build:db`.
3. Restart Foundry (a browser reload is not enough).
4. Open the affected compendium entry in a test world and verify the result.

Updating a shipped compendium does not change copies already imported into a world.

### LESS Change

Edit `styles/less/`, run `npm run build:styles`, reload Foundry, and commit the regenerated `styles/module.css` with the LESS change.

### Pack Data Cleanup Or Inspection

Use `npm run build:clean` when you want to normalize pack source data, or `npm run build:json` when you need to re-extract built pack content into YAML source files (`utils/packs.mjs` extracts with `yaml: true`).

## Release Process

Release packaging is handled by [`.github/workflows/main.yml`](../.github/workflows/main.yml) and runs only when a GitHub release is **published**. Pushing a tag or saving a draft release does not run it. Authorization and verification requirements for releases are in [`docs/process/DEVELOPMENT_WORKFLOW.md`](./process/DEVELOPMENT_WORKFLOW.md#5-release-preparation-and-distribution).

At a high level, the workflow:

1. checks out the repository
2. extracts the version from the release tag
3. replaces placeholder values in [`module.json`](../module.json) (`#{VERSION}#` and the manifest and download URLs)
4. runs `npm ci` on Node.js 24.24.0 (which also runs `postinstall`)
5. runs `npm run build:db`
6. creates `module.zip`
7. checks that the archive contains the theme assets (`assets/ui/parchments/sw5e-light-parchment.png`, `assets/ui/parchments/sw5e-dark-parchment.png`, `assets/ui/SW5e-logo2.svg`)
8. uploads `module.json` and `module.zip` to the release

The workflow does not run the Node tests or any Foundry runtime check.

The release archive includes:

- `module.json`
- `README.md`
- `LICENSE`
- `assets/`
- `applications/`
- `icons/`
- `languages/`
- `packs/`
- `scripts/`
- `styles/`
- `templates/`

The workflow still lists `applications/`, which no longer exists in the repository. The editable `packs/_source/` files and `*.psd` files are excluded from the release archive. Release artifacts ship built pack data, not the raw authoring source.

The manifest URL in released packages is `https://github.com/sw5e-foundry/sw5e-module/releases/latest/download/module.json`, which follows GitHub's latest non-prerelease release. Tag-specific assets are at `/releases/download/<tag>/module.json` and `/releases/download/<tag>/module.zip`. Verify which release a link resolves to before sharing it.

After a release is published, download its `module.zip` from the tag-specific URL and check that `scripts/migration.mjs` is byte-identical to the file at the release tag (for example, compare `git show <tag>:scripts/migration.mjs` with the extracted file). Console stack traces in migration reports are read against the tagged source, so a mismatch makes their line numbers unreliable and must be resolved before the release is used for diagnosis.

## Migration

`module.json` `flags.needsMigrationVersion` (currently `2.0.0`) and `flags.compatibleMigrationVersion` (currently `0`) drive the world migration decision in [`scripts/migration.mjs`](../scripts/migration.mjs) (`evaluateMigrationRequirement` / `needsMigration`). For a GM, a world whose stored `moduleMigrationVersion` already meets the threshold is "already current" and is skipped; an empty, unstamped world is stamped without migrating (except from a checkout). Otherwise `migrateWorld` waits for the upstream dnd5e migration barrier (`scripts/dnd5e-migration-barrier.mjs`) and writes the stamp only when the run has no blocking outcome and no document or remediation failure. A blocked run, or one that completes with errors, leaves the stamp unchanged, so the migration runs again on the next GM load.

The starship remediation passes (`scripts/auto-thrusters-remediation.mjs`, `scripts/bwing-resource-remediation.mjs`) run after the document pass. Each result falls into one of four outcome groups, counted in `scripts/migration-identity.mjs`:

- **Repaired** (`UPDATED_VERIFIED`, `RESOURCE_UPDATED_VERIFIED`).
- **Not applicable** (`NOT_AFFECTED`, `ALREADY_CORRECT`, `NOT_BWING`, `ALREADY_CANONICAL`, `RESOURCE_NOT_APPLICABLE`). No write is needed, so nothing is verified. A corrected Auto-Thrusters effect that is disabled or suppressed, or a B-Wing whose hull and shields don't match either historical broken tuple (for example after damage in play), belongs here. Current play state is not a migration failure.
- **Needs review** (`USER_MODIFIED`, `AMBIGUOUS`, `RESOURCE_AMBIGUOUS`). The data doesn't match the known defect, so the migration leaves the actor untouched and lists it (`needsReview`). A retry can't change the outcome, so these don't hold back the stamp.
- **Failed.** The migration's own write didn't take. `UPDATE_FAILED`, `DELETE_FAILED`, `PARTIAL` (the effect update succeeded and the snapshot delete failed; `completedSteps` names what was done) and `RESOURCE_UPDATE_FAILED` end the run `completed-with-errors`. A postcondition failure after a write, `UNEXPANDED_INPUT` and `LATER_OVERWRITE` block it.

The Auto-Thrusters repair replaces only the recognized legacy change (`system.abilities.dex.save` / `((@str.mod)/2)`) and keeps every other change on the effect. After a write, the postcondition re-reads the live item and effect and checks the persisted fields only: one canonical change, no legacy change, custom changes unchanged, `transfer: true`, and the snapshot gone when it was deleted. The B-Wing postcondition checks the stored hull and shield values and their legacy mirror, not prepared HP. Neither check depends on whether an effect is currently active.

World-migration transforms must converge: a source already in the migrated shape produces no update, so a second run makes no SW5e writes (`utils/test-migration-convergence.mjs`). They write stored fields only. `_stats.systemVersion` is raised when missing or older than `TARGET_DND5E_VERSION` and never lowered (Foundry's server stamps the running dnd5e version on every write); a `systemId` of `sw5e` is still converted. The top-level tool index mirrors `system.toolType` and `system.baseItem` are written only by the pack build (`toolIndexMirrors: true`); world migration maps a historical alias into `system.type.value` instead. Recognized SW5e powers get `system.method: "powerCasting"` and nothing else: `prepared` and `system.preparation` are never read or written. In dnd5e 6.1.2 SW5e's `powerCasting` config is rebuilt as a base `SpellcastingModel` without `prepares`, so `prepared` has no effect on casting, cost, upcasting, at-will or limited uses. Recheck that on a dnd5e upgrade. The power create/drop path in `scripts/patch/powercasting.mjs` shares the method helper (`getPowerCastingMethodUpdate`) but keeps its own recognition rule. `applyDocumentMigration` compares sources without regard to key order, and a Scene token without an actor gets no `actorId` write. A current `sw5e-module.maneuver` is not a type change. A Subclass advancement value holding only dnd5e's `document` and `uuid` fields is already normalized, including the unselected `{document: null, uuid: null}`. Only legacy ItemChoice keys such as `added` are cleared. A managed blaster is converted only while it is unconfigured: an empty `system.uses.max` and no consumption target on any activity (`isConfiguredBlasterItemData`, `utils/test-blaster-migration.mjs`). A stored maximum, including `"0"`, or any consumption target marks it as current, and the GM's capacity and consumption are kept. The legacy `flags.sw5e` reload and property flags don't decide this, because compendium blasters still carry them. A current blaster with both the maximum cleared and every consumption target removed can't be told apart from a legacy one and is converted.

The unlinked-token ActorDelta write (`scripts/migration-actor-delta.mjs`, `utils/test-migration-actor-delta.mjs`) compares without regard to key order. It keeps a stored delta field the synthetic actor never shows, such as an old dnd5e key the document class migrates on load or an empty object. A field the migration removed is written as `foundry.data.operators.ForcedDeletion`, because the recursive update can't remove a key it omits. Without that operator the candidate fails as a document failure, so nothing is silently dropped.

Every exit of `migrateWorld` writes one console record, `SW5E MODULE | Migration summary`: the completion state, whether the stamp persisted, the blocked cause (`barrier`, `pack` with its name and step, `remediation-check`, `unexpanded-input`, `stamp` or `unexpected`), the counts, every failed, partial and needs-review row (document type, ID, name, classification, reason, completed steps) and the pack ledger. The notices name the cause class (`MIGRATION.sw5e*` keys in `languages/en.json`). The needs-review notice ("completed and the migration version was saved") appears only after `game.settings.get` returns the new stamp. SW5E Migration Tools lists the last run's failed and needs-review rows from the same in-memory run state; nothing is persisted. `utils/test-migration-versioned-stamping.mjs` runs a versioned module through two loads for each of these outcomes.

Migration functions return either a partial update or, when `flags.persistSourceMigration` is set, the complete migrated source written with `recursive: false`. A full-source write removes any embedded document missing from the payload, and Foundry drops an embedded document that fails validation. `applyUpdateData` therefore merges the embedded `items` and `effects` arrays (including each item's `effects`) by `_id` instead of replacing them. A ForcedReplacement still replaces the whole collection: `applyUpdateData` checks `isForcedReplacement` before merging, because Foundry 14's operator is a Proxy that forwards array methods. Other arrays such as `system.advancement` keep their replace semantics. A complete owned-item result replaces the old item source.

`writeCandidate` runs `isCollectionLossSafeCandidate` inside its `try` before every write. The guard covers Actor, Item, ActorDelta and Scene candidates, in the world and in world compendia.

- **Actor and Item.** The expected embedded IDs are the source the migration read, the live collection, that collection's `invalidDocumentIds`, and every ID the payload supplies, for actor items, actor effects and each item's effects. A full-source payload must list every expected ID; an omitted `items` or `effects` key counts as a loss. It is then constructed with `DocumentClass.fromSource(clone, {strict: true, dropInvalidEmbedded: false})`. A recursive payload that touches `items` or `effects` is applied with Foundry's own `updateSource(clone, {recursive: true, dropInvalidEmbedded: false})` to an isolated copy built from a clone of the source with `fromSource(…, {strict: false})`. The copy must still hold every expected ID, and no embedded document may become invalid. A successful `validate()` alone is not accepted as proof that embedded documents survive.
- **ActorDelta (token pass) and Scene token deltas.** Each `tokens[].delta` change in a Scene payload, and each token-pass ActorDelta payload, is applied to an isolated `CONFIG.ActorDelta.documentClass` built from a clone of the delta and parented to the live token. Foundry's own `ActorDelta#updateSource` builds its temporary delta the same way, and the isolated delta builds its own synthetic actor. Without a base actor, the client `updateSource` does nothing, so the guard applies `foundry.documents.BaseActorDelta.prototype.updateSource`. The result must keep every entry the delta held, keep tombstones as tombstones, add no tombstone, keep every supplied entry and every effect of a managed or supplied item, and, with a base actor, keep every item, actor effect and item effect of the live synthetic actor. An update aimed at an existing tombstone is ignored by Foundry and does not count as a loss. Linked tokens, missing tokens and replaced or removed deltas are refused.
- **Fail closed.** If the guard cannot build or update an isolated copy (no document class, no `fromSource`, no `updateSource`), it refuses the write with `validation unavailable`. Verification uses clones: operators are rebuilt around cloned values, because `foundry.utils.deepClone` keeps operators by reference, and the live documents are never updated.

A deliberate removal must be declared in `candidate.allowedEmbeddedRemovals` (`items:<id>`, `effects:<id>`, `items:<id>.effects:<id>`, with a `tokens:<tokenId>.` prefix for Scene token deltas). A violation or guard error skips the write, increments `run.summary.collectionLossSkips`, logs `SW5E migration collection-loss violation …` and records a document failure. The legacy world-payload importer (`upsertWorldDocument` / `upsertCompendiumDocument`), `repairLegacyItemPack`, the remediation passes and `pack.migrate()` write outside this guard. The test hooks `forceEmbedDropForId` and `forceEmbedCorruptForId` in `__SW5E_MIGRATION_TEST_HOOKS__` exercise refusals. For Scene and ActorDelta candidates they tombstone the first managed delta item, or add an unnamed item that Foundry drops during the update. See `utils/test-migration-embedded-preservation.mjs`. The harness document classes in `utils/test-migration-foundry-harness.mjs` validate embedded `_id` and `name`, merge embedded collections by `_id`, and model ActorDelta tombstones and synthetic actors. As Foundry 14.371 does, a recursive update drops a new embedded document that fails validation and ignores an invalid change to an existing one. Tests that need validation unavailable remove them explicitly.

From a checkout, the `#{VERSION}#` placeholder stops the stamp from being written when a migration runs, so a world below the threshold migrates again on every GM load. It does not force migration for a world that is already current. Don't replace the placeholder or lower stamps to test migration; stamp persistence and second-load behavior need a genuinely versioned package.

Legacy `sw5e` and current `sw5e-module` identities, settings namespaces, custom types and compendium references are distinct; `scripts/module-support.mjs` and `scripts/migration-identity.mjs` handle both.

`getModuleSettingValue(key, fallback)` in `scripts/module-support.mjs` resolves a world setting in this order: a value stored under `sw5e-module`, then a value stored under the legacy `sw5e` namespace, then the registered `sw5e-module` default, then `fallback`. A stored value counts even when it is `false`, `0` or `""`, so a stored current value always wins over a legacy one. A stored setting is found with Foundry's `WorldSettings#getSetting(key)`: `game.settings.storage.get("world")` is keyed by Setting document ID, so `get("namespace.key")` finds nothing. The helper never writes and never copies a legacy value into the current namespace. Today only `moduleMigrationVersion` is registered in both namespaces; the migration check (`evaluateMigrationRequirement`) and SW5E Migration Tools read it through this helper. `utils/test-module-settings-lookup.mjs` covers the order and the migration decision with a legacy-only stamp, and `utils/test-migration-foundry-harness.mjs` models world storage the same way Foundry does.

The historical gate record is [`foundry-14-1.4.3-migration-gates.md`](./foundry-14-1.4.3-migration-gates.md); add dated addenda rather than rewriting it. Migration design and test requirements are in [`docs/process/FOUNDRY_DEVELOPMENT.md`](./process/FOUNDRY_DEVELOPMENT.md#8-migration-design-and-diagnostics) and [`docs/process/QUALITY_ASSURANCE.md`](./process/QUALITY_ASSURANCE.md#4-migration-and-recovery).

## Project-Specific Conventions And Gotchas

- There is no app bundler to rebuild after JS or CSS edits. Foundry loads the runtime files declared in [`module.json`](../module.json) directly.
- `packs/` is generated output. Treat `packs/_source/` as the source of truth.
- `lib-wrapper` is required for the module's patch layer to behave correctly in the expected test setup.
- The sibling `sw5e` repository is reference material for older compatibility work. For this project, make changes in `sw5e-module` unless you intentionally start a different task.
- If a change seems to affect sheet rendering, inspect both the relevant patch file and the matching template/CSS files. Many visible behaviors cross those boundaries.

## Suggested Reading Order

For a fast orientation, read these files in order:

1. [`README.md`](../README.md)
2. The wiki's [Local Setup and Workflow](https://github.com/sw5e-foundry/sw5e-module/wiki/Local-Setup-and-Workflow)
3. [`module.json`](../module.json)
4. [`scripts/module.mjs`](../scripts/module.mjs)
5. [`utils/packs.mjs`](../utils/packs.mjs)
6. [`docs/process/`](./process/) before planning a change
7. [`docs/platform/README.md`](./platform/README.md) for cited, version-specific Foundry and dnd5e behaviour (read the index, then only the page you need)

That sequence gives you the quickest overview of what the module is, how it loads, and how content is built.
