---
topic: history-foundry-core
inspected: { foundry: "14.371 (installed, V14 claims only); V11–V13 from official release notes and articles" }
declared: { foundry: "n/a", dnd5e: "n/a" }
docs_generation: v11, v12, v13, v14
last_verified: 2026-12-17
sources:
  - https://foundryvtt.com/releases/ and per-build pages 11.292, 11.293, 11.299, 12.316, 12.324, 13.332, 13.341, 14.349, 14.359, 14.360, 14.371 (read 2026-12-17)
  - https://foundryvtt.com/article/installation/, /article/backups/, /article/v11-leveldb-packs/, /article/v11-actor-delta/, /article/v11-document-hierarchy/, /article/v11-active-effects/ (read 2026-12-17)
---

# History: Foundry core across V11–V14

> **Migration-source reference.** It is not a compatibility claim. Historical Foundry core source is not installed and was not downloaded (plan §13.7). Every V11–V13 claim is `DOCS@<generation>`.
>
> **Reading method:** pages were read on 2026-12-17 through a research agent's web fetch, which returns model-extracted text rather than the raw page. Each claim is therefore `DOCS@` as extracted. Recheck the wording before relying on it for a decision. Build boundaries are in [version-matrix](../version-matrix.md#foundry-stable-builds).

## Upgrade pathways (R2)

| Statement | Evidence |
| --- | --- |
| Each generation's first stable release says that launching an older world performs a data migration that "cannot be reversed" without a backup. All modules are disabled on the first launch, and reverting means restoring the backup. | `DOCS@v11` 11.299; `DOCS@v12` 12.324; `DOCS@v13` 13.341 |
| The release notes describe the upgrade only from the **immediately preceding** generation ("those users updating from Version 12 to Version 13", 13.341). | `DOCS@v13` 13.341; the same pattern in 11.299 and 12.324 |
| A generation upgrade cannot use the in-app updater; it needs a reinstall. V14 advises a separate install and user-data folder for testing, and keeps certain modules active during the reset. | `DOCS@v14` 14.359 |
| **Observed at 14.371 (2026-12-21), one world each:** the first launch of a Foundry 13 world showed a *World Data Migration* dialog saying all modules would be disabled. Afterwards the world kept installed modules enabled: `sw5e-module` and lib-wrapper in one world, lib-wrapper in another. Modules that were not installed were removed from the world's module configuration, including the legacy SW5e ID `sw5e`. The dialog's *Create a backup* checkbox is ticked by default. | Runtime observation, not `DOCS`: [matrix](../migration-compatibility-matrix.md) evidence E-03 and E-04 |
| "After a data migration, the World may no longer be launchable in older versions." "Foundry VTT never forces you to update versions." | `DOCS` installation article |
| Core offers an automatic backup before migrating, with a checkbox the user can untick. | `DOCS` backups article |
| The extracted text of 14.359 did not contain the explicit "cannot be reversed" sentence. Its absence is unconfirmed and is **not** evidence that the migration is reversible. | `DOCS@v14` 14.359 (extraction) |

**Skipping generations** (for example V11 → V14 directly): no official statement allows or forbids it. The sources are silent, so a multi-generation jump is `UNVERIFIED` and is not assumed to be supported (plan §13.1). The matrix therefore models one stage per generation and flags each as "documented N-1 → N" rather than "required".

## Storage and schema by transition (R3, R8 core rows)

| Transition | Storage | Schema notes relevant to SW5e data | Evidence |
| --- | --- | --- | --- |
| V10 → V11 | NeDB replaced by LevelDB. Conversion is automatic and "non-destructive": originals are kept, and later changes go only to LevelDB. Each pack becomes a folder of files. NeDB packs are converted when a world using the package launches. | **ActorDelta introduced**: token `actorData` is replaced by `delta`. Document hierarchy: grandchild documents. ActiveEffect `label` → `name`, `statuses` array. Compendium folders. Compendium UUIDs changed to handle mixed documents (exact format not stated). Modules can define document subtypes. | `DOCS@v11` 11.292, 11.293, 11.299; v11 articles |
| V11 → V12 | — | All subclasses of a base document share one schema. `ObjectField {required:false}` initializes as `undefined`. `ChatMessage#user` → `author`. `DocumentUUIDField`. Server-side migration framework; `fromImport` for older-version data. V10-era deprecations finalized. | `DOCS@v12` 12.316, 12.324 |
| V12 → V13 | — | `appendNumber`/`prependAdjective` moved to `PrototypeToken`. `user` setting scope added. `Symbol` is no longer a setting type. Core classes moved to `foundry.*` namespaces (old globals until V15). Default actor/item sheet registrations removed. | `DOCS@v13` 13.332, 13.341 |
| V13 → V14 | — | ActiveEffects became primary documents, storable in packs. `legacyTransferral` retired. `ActorDelta` may be `null`, and `source.delta` is ignored for linked tokens. `importDocument` prefers keeping `_id`. `-=`/`==` update keys deprecated for `DataFieldOperator`. 14.371 disallows `keepId: true` creation over an existing id ([F14-5](../breaking-changes.md#foundry-v14)). | `DOCS@v14` 14.349, 14.359, 14.360, 14.371 |

`world.json` (`DOCS@v11`/`v14` `BaseWorld`/`WorldManifestData`): `coreVersion` and `systemVersion` record the versions "for which this world has been migrated". `system` names the world's system. Where these are rewritten, and by what rule, is not documented (`UNVERIFIED`).

## Native core migration (R4)

- **Persisted:** the database-engine conversion (V11) and the "data migration when worlds are launched" for each generation (`DOCS` as above). What the server-side migration rewrites per document is not documented.
- **In memory:** `DataModel.migrateData`/`shimData` on construction (`DOCS@v14` DataModel API; `SOURCE@foundry-14.371`, see [documents-and-data-models](../documents-and-data-models.md#datamodel-construction)). Core's own document migrations, such as the V14 ActiveEffect `changes` → `system.changes` ([active-effects](../active-effects.md)), persist only when the document is next written. That is `INFERRED` from the API descriptions.
- **System split:** core converts storage and its own documents. Converting system data is the system's job, through its data models ("system-development" article, `DOCS`).

## Not found (recorded, not worked around)

- An official V12 → V13 or V13 → V14 API migration guide (the migration index lists V10–V12).
- The on-disk layout of world data, the exact compendium UUID format change in V11, and the rule for rewriting `world.json` versions.
- How V10 unlinked tokens were converted to ActorDelta.
