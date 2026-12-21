---
topic: migrations
inspected: { foundry: "14.371", dnd5e: "6.1.2 (75750bf1b8bd); 5.3.3 for the migration trigger only", sw5e-system: "b319e59fb8ad (manifest 3.2.1.2.9.0)" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - https://github.com/foundryvtt/dnd5e/blob/release-6.1.2/dnd5e.mjs and system.json
  - https://github.com/foundryvtt/dnd5e/blob/release-5.3.3/dnd5e.mjs and system.json
  - https://github.com/sw5e-foundry/sw5e at b319e59fb8ad (static/system.json, static/template.json, module/migration.mjs, module/data/item/_module.mjs)
  - local Foundry 14.371 common/abstract/data.mjs, common/data/fields.mjs
  - SW5e scripts/migration.mjs, scripts/dnd5e-migration-barrier.mjs, scripts/migration-actor-delta.mjs
---

# Migrations

## Summary

Three separate mechanisms are called "migration". Keep them apart:

| Mechanism | Runs | Owner | Where it is described |
| --- | --- | --- | --- |
| Model migration (`DataModel.migrateData`) | every time a document is built from source, in memory only | Foundry core plus each data model | [documents-and-data-models](documents-and-data-models.md#datamodel-construction) |
| dnd5e world migration | on `ready`, GM only. It runs when the stored version is below `needsMigrationVersion`, **or** when a world that has documents has no stored version. An empty unstamped world is only stamped. It writes documents. | dnd5e | below |
| SW5e world migration | after dnd5e's, through the SW5e orchestrator and barrier; it writes documents | this module | [`developer-guide.md` → Migration](../developer-guide.md#migration), [`legacy-world-migration.md`](../legacy-world-migration.md) |

Migration design rules are in [`FOUNDRY_DEVELOPMENT.md` §8](../process/FOUNDRY_DEVELOPMENT.md#8-migration-design-and-diagnostics), and the recovery and test gates are in [`QUALITY_ASSURANCE.md` §4](../process/QUALITY_ASSURANCE.md#4-migration-and-recovery). This page records only the upstream facts that those rules depend on.

## Native behaviour

<a id="dnd5e-world-migration-trigger"></a>
### dnd5e world migration trigger (`SOURCE@dnd5e-6.1.2`, `dnd5e.mjs` `_handleMigration`, lines 656–680)

1. Only a GM runs it.
2. The current version `cv` is the `dnd5e.systemMigrationVersion` setting, or else `game.world.flags.dnd5e.version`. The setting is a world `String` with default `""` (`module/settings.mjs:77`–`82`), so a world with neither value has an empty `cv`.
3. **Empty world, no stamp:** with no `cv` and no actors, scenes or items, dnd5e stamps the current system version and returns. It does not migrate.
4. **Stamped and current:** if `cv` exists and is not older than `game.system.flags.needsMigrationVersion`, it returns. That value is `6.0.0` in 6.1.1/6.1.2 and `5.3.0` in 5.3.3 (see [version-matrix](version-matrix.md#dnd5e-upstream-releases-as-declared-by-dnd5e-itself)).
5. **Every other case continues toward migration:**
   - A stamped world whose `cv` is older than `needsMigrationVersion` continues.
   - So does a **populated world with no stamp**: no `cv`, but at least one actor, scene or item. Neither return condition applies to it.
6. If `cv` is older than 3.0.0, compendium folders are reparented. An absent `cv` also counts as older, because `foundry.utils.isNewerVersion(v1, v0)` returns `true` when `v0` is null or undefined (`SOURCE@foundry-14.371` `common/utils/helpers.mjs:929`–`931`).
7. If a `cv` exists and is older than `compatibleMigrationVersion` (`0.8`), a permanent "too old" error is shown, **and the migration still runs**. An unstamped world skips this check.
8. It then calls `migrations.migrateWorld()`.

`SOURCE@dnd5e-5.3.3` (`dnd5e.mjs` lines 587–596) has the same predicate. 6.1.2 additionally clears the `firstRun` setting first, which does not affect the predicate.

### What the trigger means for SW5e

`scripts/dnd5e-migration-barrier.mjs` mirrors this predicate (`evaluateDnd5eMigrationRequirement`). Its branches are:

- `empty-world-stamp-only`: no `cv` and no documents;
- `already-current`: `cv` exists and is not older than `needsMigrationVersion`;
- otherwise `migration-required`, which includes a populated world with no stamp.

Its comment cites 5.3.3, and the predicate is unchanged in 6.1.2, so the mirror is still accurate for 6.1.1–6.1.2 by tag comparison. Re-check it whenever `needsMigrationVersion` or `_handleMigration` changes upstream.

### Model migration in V14 (`SOURCE@foundry-14.371`)

- `migrateData` runs inside `cleanData` through each field's `_migrate` (`common/data/fields.mjs:235`). For system data, `TypeDataField._migrate` calls the type model's `migrateDataSafe` (`:4456`).
- Failures are caught and logged, and the unmigrated source is kept (`common/abstract/data.mjs:906`).
- A `migrateData` that returns `undefined` is deprecated in v14, with removal planned by v16 (`fields.mjs:4457`; see [breaking-changes](breaking-changes.md#foundry-v14)).
- `ActorDelta.migrateData` delegates to `BaseActor.migrateData` (`common/documents/actor-delta.mjs:151`), so token deltas are model-migrated in memory too. Writing the migrated result back to a delta needs the care described in [documents-and-data-models](documents-and-data-models.md#actordelta).

<a id="legacy-sw5e-system-data"></a>
## Legacy SW5e system data

This section moved to [history/sw5e-system](history/sw5e-system.md) in Phase 3: data shapes, stamps, advancement types and the two inspected commits. Converting standalone-system worlds is `NOT SUPPORTED (policy)`; migration support starts with module-origin worlds ([matrix → support scope](migration-compatibility-matrix.md#support-scope)). Its earlier statement that the `sw5e` module ID covered "versions up to 1.2.9" was wrong. Released `sw5e`-ID versions are 1.0.0–1.2.7, and 1.2.9 is already `sw5e-module` ([history/sw5e-module](history/sw5e-module.md)). 1.2.9 still kept its settings, including the migration stamp, under the `sw5e` namespace, so the legacy-namespace stamp covers 1.0.0–1.2.9 (corrected 2026-12-18).

<a id="r11-migration-mechanics"></a>
## Migration mechanics (R11)

This section covers the upstream and cross-product facts. SW5e's own orchestrator behaviour is documented in [`developer-guide.md` → Migration](../developer-guide.md#migration) and only referenced here. Per-pathway application is in the [compatibility matrix](migration-compatibility-matrix.md).

| Question | Foundry 14.371 | dnd5e 6.1.2 | SW5e at `14800a36a` |
| --- | --- | --- | --- |
| **R11a Sequencing** | `init` → `setup` → `ready` ([lifecycle](lifecycle-hooks-settings.md)). Model migration happens whenever a document is constructed, before `ready`. Core's world-data migration happens server-side at world launch, before any client hook (`DOCS`; [history/foundry-core](history/foundry-core.md)). | World migration starts in its `ready` listener (`dnd5e.mjs:610`, `_handleMigration`). | `ready` listener (`scripts/module.mjs:143`–`149`). `migrateWorld` waits on the barrier until `dnd5e.systemMigrationVersion` ≥ the running system version, polling with a 5-minute timeout (`scripts/dnd5e-migration-barrier.mjs:7`, `:72`–`110`). A timeout blocks the run. |
| **R11b Schema registration timing** | Types and data models must be registered in `init`. A world collection builds each document with `strict: true, dropInvalidEmbedded: true` (`client/documents/abstract/document-collection.mjs:55`–`63`). An unrecognized `type` throws in `DocumentTypeField._validateType` (`common/data/fields.mjs:4315`–`4331`). A top-level document is then held in `invalidDocumentIds`. An invalid **embedded** document (for example a maneuver item on an actor) is dropped from the in-memory parent. Whether a later write of the parent persists that drop is `UNVERIFIED`. | `CONFIG.DND5E.*` registries are filled in dnd5e's `init`. Unregistered advancement types are dropped from the runtime collection ([advancement](dnd5e-activities-advancement.md#unregistered-advancement-types)). | Registers `sw5e-module.maneuver` and extends dnd5e registries in `init` after dnd5e. |
| **R11c Data preservation** | `migrateDataSafe` keeps the unmigrated source on a throw (`data.mjs:906`). A full-source write (`recursive: false`) drops embedded documents that are not in the payload. | Diffed updates. Invalid documents are read from raw `game.data`. Duplicated effects are deleted for data older than 3.0.3 ([history/dnd5e](history/dnd5e.md)). | Collection-loss guard before writes, embedded merge by `_id`, `ForcedDeletion` for ActorDelta keys (developer guide). The legacy payload importer and `pack.migrate()` write outside the guard (developer guide). |
| **R11d Interruption / resumption** | `UNVERIFIED` for the core server-side migration. | The stamp is written last (`migration.mjs:217`). Caught per-document failures do not stop it, so those documents are not retried. An interrupted run, or an uncaught failure, ends before it and re-runs completely on the next GM load (`INFERRED`; [history/dnd5e](history/dnd5e.md)). | The stamp is written only after a non-blocked, error-free run, so blocked or partial runs re-run on the next GM load. The pack preflight resumes from the remaining legacy types ([`legacy-world-migration.md`](../legacy-world-migration.md)). |
| **R11e Idempotency** | Model migration is designed to be repeatable (it runs on every load). | Diff-based, so a migrated document produces no write. Full idempotency is `UNVERIFIED`. | The design requires convergence (a second run makes no writes); a named offline test exists. Its run status and versions are in the [matrix](migration-compatibility-matrix.md) evidence register (E-01, E-01H). |
| **R11f Stamps** | `world.json` `coreVersion`, `systemVersion` (rewrite rule `UNVERIFIED`) | `dnd5e.systemMigrationVersion` (world `String`, default `""`), falling back to `world.flags.dnd5e.version`. It is written even when documents failed, if those failures were caught. | `sw5e-module.moduleMigrationVersion`, falling back to legacy `sw5e.moduleMigrationVersion` (module 1.0.0–1.2.9; 1.2.9 kept the `sw5e` settings namespace under the new ID, corrected 2026-12-18). At `14800a36a` the legacy fallback never matches on Foundry 14. Commit `8484d1ac2` (F-SET-1) fixes it with `WorldSettings#getSetting`. It was verified offline, and at runtime on 2026-12-21 with the 2.0.5 release candidate ([G-19](migration-coverage-gaps.md#other-gaps), closed; T05, evidence E-04). It is never written from a checkout (`#{VERSION}#`). The legacy **system** used `sw5e.systemMigrationVersion` and `world.flags.sw5e.version`, which SW5e does not read ([history/sw5e-system](history/sw5e-system.md)). |

Evidence classes: the Foundry and dnd5e columns are `SOURCE@foundry-14.371` / `SOURCE@dnd5e-6.1.2` at the cited lines, except where marked `DOCS`, `INFERRED` or `UNVERIFIED`. The SW5e column is `SOURCE@sw5e-14800a36a`, plus `8484d1ac2` for the stamp lookup. None of it is runtime evidence.

### Cross-product consequences

- **dnd5e stamps despite failures**, and SW5e's barrier waits only for that stamp. A dnd5e document failure therefore does not block SW5e's run. SW5e's own migration then reads that document in its model-migrated (in-memory) shape, not its stored shape (`INFERRED`).
- **Unregistered types:** if SW5e is not active, its `sw5e-module.maneuver` items and its schema extensions are not registered. What validation and dnd5e's migration then do, and whether the result is persisted, is the "SW5e disabled" edge state in the matrix (`UNVERIFIED`).

## SW5e integration

| Concern | Where |
| --- | --- |
| Orchestrator, thresholds, stamps, development placeholder | `scripts/migration.mjs` (`needsMigration` `:1426`, `migrateWorld` `:1450`, `migrateCompendium` `:1966`); described in [`developer-guide.md`](../developer-guide.md#migration) |
| Wait for dnd5e before SW5e writes | `scripts/dnd5e-migration-barrier.mjs` |
| Unlinked token delta writes | `scripts/migration-actor-delta.mjs` |
| Legacy and current identities | `scripts/migration-identity.mjs`, `scripts/module-support.mjs` |

## Prefer native when… / custom justified when…

- **Prefer `migrateData`** for a pure shape change of a model SW5e owns, such as `ManeuverData`. It runs on every load, needs no stamp, and covers compendium and world documents alike.
- **A world migration is justified** when the change needs a persisted rewrite: renames across documents, type conversion, reference repair, or anything that must not repeat on every load. It also applies to data that SW5e does not own a model for, such as dnd5e-owned item types extended by wrapped schemas.
- **Never** depend on dnd5e's world migration having run without the barrier. It is asynchronous, and it only runs on `ready` for the GM.

## Version notes

- 5.3.3 → 6.x: `needsMigrationVersion` moved from 5.3.0 to 6.0.0, so a world last migrated by dnd5e 5.x runs the dnd5e 6 world migration before SW5e's.
- Per-generation history is in [history/](history/foundry-core.md): Foundry core, dnd5e, the standalone system and earlier module releases. It is a reference for reading old data, not a compatibility claim.

## Open questions

- `UNVERIFIED`: which dnd5e 6.x world-migration steps change data shapes that SW5e's migration reads. The 6.0.0 effect functions are named in [history/dnd5e](history/dnd5e.md); the field-level comparison is gap G-03 in the [gap register](migration-coverage-gaps.md).
- Resolved for the stable release: legacy 2.4.1.2.8.0 (`c79c8dbebe76`) has the same item types as 3.2.1.2.9.0 except `container` ([history/sw5e-system](history/sw5e-system.md)). Older releases are not read.
- Partly resolved: the legacy tag/version discrepancy, recorded in [version-matrix](version-matrix.md#tag-and-manifest-discrepancy-partly-resolved).
