---
topic: history-dnd5e
inspected: { dnd5e: "tags release-3.3.1, 4.0.0, 4.4.4, 5.0.0, 5.3.3, 6.0.0, 6.1.2 (module/migration.mjs function lists, system.json); full read of 6.1.2 migration.mjs:1-240" }
declared: { foundry: "n/a", dnd5e: "n/a" }
docs_generation: v11 … v14
last_verified: 2026-12-17
sources:
  - https://github.com/foundryvtt/dnd5e tags release-3.3.1 … release-6.1.2
---

# History: dnd5e world migration across lines

> **Migration-source reference.** This page documents what old worlds contain and what dnd5e itself converts. It is not a compatibility claim. It describes **dnd5e** data only, not standalone-SW5e data ([sw5e-system](sw5e-system.md)).

Version thresholds (`needsMigrationVersion`, core declarations) live in [version-matrix](../version-matrix.md#dnd5e-upstream-releases-as-declared-by-dnd5e-itself). The ready-hook trigger is in [migrations](../migrations.md#dnd5e-world-migration-trigger).

## Two layers of dnd5e migration

1. **Model migration** (`_migrateData` in each data model): runs in memory on every load, for world **and** compendium documents ([documents-and-data-models](../documents-and-data-models.md#datamodel-construction)). Most dnd5e shape changes since 4.0 live here. One example is the advancement `title`/`icon` → `name`/`img` change in 6.0 (`data/advancement/base-advancement.mjs:56`–`62`).
2. **World migration** (`module/migration.mjs` `migrateWorld`): persists the results. For each valid document it takes `toObject()`, which is already model-migrated, computes an update with the `migrate*Data` functions, and writes it with `diff: true` (`SOURCE@dnd5e-6.1.2` `:45`–`61`, `:77`–`95`). Invalid documents are read from raw `game.data` (`:46`, `:50`). The migration also covers unlinked-token deltas (`:170`–`199`), macros, chat messages and roll tables (`:106`–`142`), and eligible compendiums ([compendiums](../compendiums.md)).

## World-migration functions added per line

These are function names in `module/migration.mjs`, compared tag by tag. Removed or renamed functions are shown with "−". `SOURCE@dnd5e-<tag>`. Names only: the bodies were read at 6.1.2 alone.

| Tag | Added (relevant names) |
| --- | --- |
| `release-3.3.1` | baseline: 25 functions |
| `release-4.0.0` | `_migrateItemUses`, `_shouldMigrateCompendium`, `migrateSettings` (activities arrive with the model layer, [D4-1](../breaking-changes.md#dnd5e)) |
| `release-4.4.4`, `release-5.0.0` | no change in names |
| `release-5.3.3` | `_migrateActorFlags`, `migrateMessageData` |
| `release-6.0.0` | `_migrateEffectChanges`, `_migrateEffectMagical`, `_migrateEffectOrigin`, `_migrateEffectTransfer`, `_migrateEnchantmentTransfer`; − `_migrateEffectArmorClass`, − `_migrateTransferEffect` |
| `release-6.1.2` | no change in names since 6.0.0 |

## Mechanics relevant to R11 (`SOURCE@dnd5e-6.1.2` `module/migration.mjs`)

| Property | Behaviour |
| --- | --- |
| Error handling | Each document is wrapped in `try`/`catch`. Errors are logged and the run continues (`:69`–`70` and per collection). All collections except chat messages log through `logError`, which sets `hasErrors`. The chat-message `catch` uses `console.error` only (`:132`–`135`), so a caught message error does not set `hasErrors`. |
| Stamp | `game.settings.set("dnd5e", "systemMigrationVersion", game.system.version)` at the end of `migrateWorld` (`:217`; `:216` is the comment). It is **not awaited**. It is written **even when documents failed and their failures were caught**: `hasErrors` only changes the progress style (`:218`). A document whose failure was caught is therefore not retried on the next load. It stays unmigrated in storage and is migrated in memory each load by the model layer. |
| Interruption | An **uncaught** failure, or a stop, before `:217` leaves the stamp unchanged, so the next GM load runs everything again (`INFERRED` from the code order). Steps with no per-document `catch` include `getMigrationData()` and `migrateSettings()` (`:35`–`36`), the final chat-message batch write (`:137`) and the pack-level steps of `migrateCompendium` (`:211`; `try`/`finally` without `catch` at `:269`–`330`). The caller does not catch (`dnd5e.mjs:679`). |
| Re-run safety | Valid documents are diffed (`diff: true`), so an already-migrated document produces no write. One-off destructive steps are version-gated, for example deleting duplicated effects only below 3.0.3 (`:63`–`67`). Full idempotency is `UNVERIFIED`. |
| Destructive steps | duplicate-effect deletion (above); `persistSourceMigration` full-source writes with `recursive: false` (`:55`–`60`) |

## Not researched

- Bodies of the world-migration functions before 6.1.2, and the model `_migrateData` chains per line. Shape changes that matter to SW5e are gap [G-03](../migration-coverage-gaps.md).
