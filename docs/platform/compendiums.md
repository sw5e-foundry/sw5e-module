---
topic: compendiums
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - Foundry 14.371 resources/app (client/documents/collections/compendium-collection.mjs)
  - https://github.com/foundryvtt/dnd5e/blob/release-6.1.2/module/migration.mjs
  - https://github.com/foundryvtt/dnd5e/blob/release-6.1.2/module/applications/compendium-browser.mjs
  - https://foundryvtt.com/article/v11-leveldb-packs/ (read 2026-12-17, via researcher fetch)
  - module.json, scripts/patch/packs.mjs, scripts/migration.mjs at 14800a36a
---

# Compendiums

## Summary

- SW5e ships 27 packs (Actor, Item, JournalEntry, RollTable). They are built from `packs/_source/` YAML. The pipeline is in [`developer-guide.md`](../developer-guide.md), not here.
- **dnd5e's world migration never migrates SW5e's own packs**, because the module declares `manifest` and `download` URLs. Pack data reaches the current schema only through in-memory model migration when loaded, or through SW5e's build pipeline.
- SW5e hides dnd5e's packs from the dnd5e compendium browser by overwriting their type filter at `ready`.

## Native behaviour

### CompendiumCollection (`SOURCE@foundry-14.371` `client/documents/collections/compendium-collection.mjs`)

- `getIndex({fields})` (`:337`) loads the lightweight index. Use it, not full document loads, for lookups.
- `importDocument` (`:463`) imports into the pack. Folders are routed to the pack's folder collection.
- `configure(...)` stores per-world pack configuration (ownership, folder) in the `core.compendiumConfiguration` setting (`CONFIG_SETTING`, `:89`). `locked` is `:227`.
- Since V11, each pack is a LevelDB folder, not a single `.db` file. Core converted NeDB packs on first launch (`DOCS@v11`, [v11-leveldb-packs](https://foundryvtt.com/article/v11-leveldb-packs/), read 2026-12-17).

### dnd5e and packs (`SOURCE@dnd5e-6.1.2`)

- `_shouldMigrateCompendium(pack)` (`module/migration.mjs:229`–`240`) applies only to `Actor`, `Item` and `Scene` packs:
  - world packs: always migrated;
  - system packs: never;
  - module packs: only when the module has neither `download` nor `manifest`.

  SW5e's `module.json` has both, so its packs are excluded from `migrateWorld()` (`:23`–`29`, `:210`).
- The compendium browser filters packs by `pack.metadata.flags.dnd5e.types` (`applications/compendium-browser.mjs:1152`, `:1168`). Sorting and display come from `flags.dnd5e.sorting`/`display` (`module-registration.mjs:98`–`117`).

## SW5e integration

| Where | What |
| --- | --- |
| `module.json` `packs` (27) and `packFolders` (1) | declared packs |
| `scripts/patch/packs.mjs` (`patchPacks`, called at `ready` with `strict = true`, `scripts/module.mjs:89`, `:144`) | sets `flags.dnd5e.types = ["nope"]` on every pack whose `packageName` is `dnd5e`, so the browser's type filter excludes them. This mutates pack metadata in memory only. |
| `scripts/migration.mjs:2158`, `:2182` | recreates documents with `keepId: true` (world and pack). See the 14.371 note below. |
| `utils/packs.mjs` | build pipeline that normalizes legacy shapes (described in [`developer-guide.md`](../developer-guide.md)) |

## Prefer native when…

- Look-ups: `pack.getIndex({fields})` plus `fromUuid` instead of loading whole packs.
- Hiding content: prefer pack ownership or the browser's documented filters. The `["nope"]` type flag is a workaround that depends on the browser's filter predicate above.

## Version notes

- 14.371's release notes list a breaking change to `keepId: true` document creation (`DOCS@v14`, [14.371](https://foundryvtt.com/releases/14.371), read 2026-12-17 via researcher). SW5e's migration uses `keepId: true`. The effect on its recreate path is `UNVERIFIED` and is recorded in [breaking-changes](breaking-changes.md#foundry-v14) as F14-5.
- Compendium UUID changes across generations (V11 "mixed Documents" UUIDs, V12 `DocumentUUIDField`) are historical. They are covered in P3 `history/foundry-core.md`.
