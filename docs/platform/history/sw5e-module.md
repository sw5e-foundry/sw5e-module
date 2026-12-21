---
topic: history-sw5e-module
inspected: { sw5e-module: "tags 0.1 … 2.0.4 (module.json, scripts/migration.mjs; scripts/module-support.mjs at 1.2.7, 1.2.9, 1.3.0); 14800a36a; 8484d1ac2" }
declared: { foundry: "per tag, below", dnd5e: "per tag, below" }
docs_generation: v11 … v14
last_verified: 2026-12-17
sources:
  - this repository, git tags 0.1 … 2.0.4 and commits efec08080, d761d88f8, da1450c30, 8484d1ac2
  - https://foundryvtt.com/api/v13/classes/foundry.documents.collections.WorldSettings.html (read 2026-12-18)
---

# History: earlier SW5e module releases

> **Migration-source reference.** This page documents what old worlds contain. It is not a runtime-compatibility claim. The current orchestrator's design is in [`developer-guide.md` → Migration](../../developer-guide.md#migration) and is not restated here.

Every row is `DECLARED` from `git show <tag>:module.json`, read 2026-12-17. "Core" and "dnd5e" give minimum / verified / maximum, with "–" where none is declared. `verified` means "tested", not a ceiling.

## Releases by module ID

**Earliest released module:** `0.1`, under ID `sw5e-module-test` (tag commit `e97b8e5b1`; GitHub release published 2024-07-22, read 2026-12-18). It declares core 11 minimum / 12 verified and dnd5e 3.0.0 minimum / 3.3.0 verified, with no maximums. It is the earliest supported migration origin ([matrix → support scope](../migration-compatibility-matrix.md#support-scope)). Being supported is not the same as being verified.

| Module ID | Tags (dates) | Core | dnd5e | `needsMigrationVersion` | Stamp written |
| --- | --- | --- | --- | --- | --- |
| `sw5e-module-test` | 0.1 – 0.18 (2024-07-22 – 2024-08-23) | 11 / 12 / – | 3.0.0 / 3.3.0–3.3.1 / – | none | none: no `scripts/migration.mjs` at 0.18 |
| `sw5e` | 1.0.0 – 1.1.0 (2024-08-29 – 09-13) | 11 / 12 / – | 3.0.0 / 3.3.1 / – (1.1.0: max 3.9.9) | 0.18 | `sw5e.moduleMigrationVersion` (`scripts/migration.mjs:12`, `:163`) |
| `sw5e` | 1.2.0 – 1.2.6 (2024-11-26 – 2025-10-31) | 11 / 12 / – | 4.0.0–4.3.0 / 4.1.2–4.3.5 / – | 0.18 | same |
| `sw5e` | 1.2.7 (2025-11-18) | 13 / 13 / – | 5.0.0 / 5.1.10 / – | 0.18 | same |
| `sw5e-module` | 1.2.9 (2026-03-23) | 13 / 13 / – | 5.0.0 / 5.2.5 / – | 0.25 | `sw5e.moduleMigrationVersion`: the module ID is new, but `SETTINGS_NAMESPACE` is still `"sw5e"` (`scripts/module-support.mjs:2`; read and write at `scripts/migration.mjs:28`, `:33`, `:185`). Corrected 2026-12-18. |
| `sw5e-module` | 1.3.0 – 1.3.9 (2026-04-03 – 07-10) | 13 / 13 / – | 5.0.0 / 5.2.5 / – | 0.31 → 0.41 | `sw5e-module.moduleMigrationVersion` (first release to write it); reads `sw5e-module`, then legacy `sw5e` |
| `sw5e-module` | 1.4.0 – 1.4.4 (2026-08-10 – 11-19) | 13 / 13 / – | 5.0.0 / 5.2.5 / – | 1.3.6 | same |
| `sw5e-module` | 2.0.0 – 2.0.1 (2026-08-28 – 09-03) | 14 / 14 / – | 5.0.0 / 5.3.3 / – | 2.0.0 | same |
| `sw5e-module` | 2.0.2 – 2.0.4 (2026-11-30 – 12-03) | 14.367 / 14.370 / – | 6.1.1 / 6.1.1 / 6.1.1 | 2.0.0 | same |

Notes:

- The ID changed from `sw5e` to `sw5e-module` at commit `efec08080` (2026-03-11). The last commit with `sw5e` is `d761d88f8`. This repository has no `1.2.8` tag, so an unreleased or untagged 1.2.8 build may exist. Its ID is `UNVERIFIED`.
- Tags `v1.3.4`, `v1.3.8` and `v1.3.9` carry a `v` prefix. 1.4.4 (2026-11-19) was tagged after 2.0.1, as a V13 maintenance release.
- From 1.3.0 the migration check reads `moduleMigrationVersion` through `getModuleSettingValue`: the `sw5e-module` value first, then the legacy `sw5e` value (`git show <tag>:scripts/migration.mjs`, 2 matches at each tag from 1.3.0 to 2.0.4; 0 at 1.2.9). The code is present, but on Foundry's world-settings storage that lookup cannot find the legacy value. `storage.get("sw5e.moduleMigrationVersion")` looks a setting up by key, while `WorldSettings` is keyed by document `_id` (`SOURCE@foundry-14.371` `client/documents/collections/world-settings.mjs:13`, `:35`–`37`). The lookup was introduced in commit `da1450c30`, first contained in tag 1.3.0. For V13, `DOCS@v13` (API reference, page footer 13.350, read 2026-12-18: [`WorldSettings`](https://foundryvtt.com/api/v13/classes/foundry.documents.collections.WorldSettings.html)) documents `WorldSettings` as a `WorldCollection` whose inherited `get` takes a document ID, with `getSetting(key, user)` as the key lookup. V13 source is not installed, so this is not source-checked. Commit `8484d1ac2` (F-SET-1, 2026-12-18) looks the setting up with `getSetting` instead. It was verified offline, and at runtime on 2026-12-21 with the 2.0.5 release candidate (matrix evidence E-04; G-19 closed). See [gap G-19](../migration-coverage-gaps.md) and [matrix T05](../migration-compatibility-matrix.md).
- **1.2.9 read its own namespace** (corrected 2026-12-18). It read and wrote `sw5e.moduleMigrationVersion` directly, so it found a stamp written by any 1.0.0–1.2.7 release (`SOURCE`: `git show 1.2.9:scripts/migration.mjs`).
- **Consequence for 1.3.0–2.0.4:** a world last stamped by 1.0.0–1.2.9 holds only the legacy stamp, which these releases could not read. They treated it as unstamped. A populated world migrated fully, and an empty one was stamped without migrating. `INFERRED` from the code; no runtime evidence.

## What each line's worlds contain

| Line | dnd5e data shape | SW5e-owned data |
| --- | --- | --- |
| 0.x, 1.0–1.1 | dnd5e 3.x (pre-activities) | no custom type before 1.1.0; flag namespaces not surveyed (`UNVERIFIED`) |
| 1.2.0–1.2.6 | dnd5e 4.x (activities, see [history/dnd5e](dnd5e.md)) | `sw5e` ID |
| 1.2.7 | dnd5e 5.x on V13 | `sw5e` ID |
| 1.2.9–1.4.4 | dnd5e 5.x on V13 | `sw5e-module` ID; settings namespace `sw5e` at 1.2.9, `sw5e-module` from 1.3.0 |
| 2.0.x | dnd5e 5.3.x (2.0.0–2.0.1) or 6.1.1 (2.0.2+) on V14 | `sw5e-module` ID |

The custom item type `maneuver` is declared in `module.json` `documentTypes` from 1.1.0 onward (absent at 0.18 and 1.0.0). Foundry namespaces a module subtype by module ID, so worlds hold `sw5e.maneuver` (1.1.0–1.2.7) or `sw5e-module.maneuver` (1.2.9 onward). Its legacy-ID handling is in `scripts/module-support.mjs` (`getLegacyModuleType`) and `scripts/migration-identity.mjs` (`INTENDED`; see [the matrix](../migration-compatibility-matrix.md)).

## Not researched

- The per-release migration transforms of 0.x–1.4.x. They are superseded by the current orchestrator, which handles their outputs as inputs. Which historical shapes it actually recognizes is gap [G-02](../migration-coverage-gaps.md).
