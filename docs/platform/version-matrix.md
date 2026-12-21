---
topic: version-matrix
inspected: { foundry: "14.371", dnd5e: "6.1.2 (75750bf1b8bd), 6.1.1 (bc1b2c921e2f) by tag diff" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2 min / verified / max" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - module.json at SW5e tags v1.3.8, 1.4.0, 1.4.4, 2.0.0, 2.0.4 and the working tree
  - https://github.com/foundryvtt/dnd5e system.json at release-3.3.1, 4.0.0, 4.4.4, 5.0.0, 5.3.3, 6.0.0, 6.1.1, 6.1.2
  - https://github.com/sw5e-foundry/sw5e tags, releases and static/system.json
  - local Foundry resources/app/package.json and systems/dnd5e/system.json
  - https://foundryvtt.com/releases/ (stable-build boundaries, read 2026-12-17)
---

# Version matrix

This page is the only place where version mappings are recorded. Other pages link here and do not repeat them. The evidence classes are explained in [README](README.md#evidence-classes).

**How to read the manifest fields.** `minimum` is the lowest version the package declares. `verified` is the newest version its authors tested. It is **not** a maximum. Only an explicit `maximum` is a ceiling. None of the historical rows describe a compatibility claim for the current module. The manifest is changed only through a reviewed change.

## SW5e module releases

| SW5e tag / state | Foundry declared (min / verified / max) | dnd5e declared (min / verified / max) | Evidence |
| --- | --- | --- | --- |
| `v1.3.8`, `1.4.0`, `1.4.4` | 13 / 13 / — | 5.0.0 / 5.2.5 / — | `DECLARED` `module.json` at each tag |
| `2.0.0` | 14 / 14 / — | 5.0.0 / 5.3.3 / — | `DECLARED` `module.json` at `2.0.0` |
| `2.0.4` (same declaration at HEAD `14800a36a`) | 14.367 / 14.370 / — | 6.1.1 / 6.1.1 / 6.1.1 | `DECLARED` `module.json` at `2.0.4` |
| `v.next-2.X.X` after the 2.0.5 compatibility change (unreleased) | 14.371 / 14.371 / — | 6.1.2 / 6.1.2 / 6.1.2 | `DECLARED` committed `module.json`. The 2.0.5 release candidate (built from `9a5368cfd`) passed runtime verification on 14.371 / 6.1.2 on 2026-12-21, within the scope recorded in `CHANGELOG.md` and [the matrix](migration-compatibility-matrix.md) (E-03–E-05). Not yet published. Replaces the former uncommitted local allowance (dnd5e maximum 6.1.2) |

Foundry generation and dnd5e major version are not one-to-one. Generation 14 has been declared with dnd5e 5.x (`2.0.0`) and with 6.1.1 (`2.0.4`). Every release from 0.1 to 2.0.4, with its module ID and migration threshold, is listed in [history/sw5e-module](history/sw5e-module.md).

<a id="migration-destination"></a>
## Migration destination (as of 2026-12-17)

These three kinds of version are separate, and none implies another:

| Kind | Value | Evidence |
| --- | --- | --- |
| Latest stable Foundry V14 build (upstream) | **14.371**, 2026-11-26. No later build is listed. | `DOCS@v14` [releases index](https://foundryvtt.com/releases/) and [14.371](https://foundryvtt.com/releases/14.371), read 2026-12-17 |
| Latest stable dnd5e (upstream) | **6.1.2**, `release-6.1.2` (`75750bf1b8bd`), published 2026-11-26, marked "latest" | GitHub releases, read 2026-12-17 |
| SW5e officially declared | core 14.367 / 14.370; dnd5e 6.1.1 exactly (HEAD `14800a36a` = tag `2.0.4`) | `DECLARED` |
| SW5e local testing allowance | dnd5e maximum 6.1.2 | `LOCAL-ALLOWANCE`: not a compatibility claim |

The migration destination is therefore "Foundry 14.371 + dnd5e 6.1.2 + SW5e at `14800a36a`". That combination is a local-allowance combination, **not** an officially declared one. Re-confirm all four rows on the date of any later research and replace them if they are superseded.

**Update (2026-12-18):** the committed manifest on `v.next-2.X.X` now declares Foundry 14.371 (minimum and verified) and dnd5e exactly 6.1.2, so this destination is a declared combination for the next release, and no local testing allowance is needed. **Update (2026-12-21):** the 2.0.5 release candidate was observed at this destination (matrix evidence E-03–E-05); its runtime files equal `8484d1ac2` apart from the `module.json` compatibility values. 2.0.5 is not yet published. The rows above keep their 2026-12-17 values as a record of that date.

<a id="foundry-stable-builds"></a>
## Foundry stable builds (R1)

| Generation | First stable | Last stable | Evidence |
| --- | --- | --- | --- |
| V11 | 11.299 (2023-05-24) | 11.315 (2023-11-07) | `DOCS@v11` [releases index](https://foundryvtt.com/releases/), [11.299](https://foundryvtt.com/releases/11.299), read 2026-12-17 |
| V12 | 12.324 (2024-05-22) | 12.343 (2025-05-08) | `DOCS@v12`, as above, [12.324](https://foundryvtt.com/releases/12.324) |
| V13 | 13.341 (2025-04-27) | 13.351 (2025-11-12) | `DOCS@v13`, as above, [13.341](https://foundryvtt.com/releases/13.341) |
| V14 | 14.359 (2026-04-01) | 14.371 (2026-11-26), current | `DOCS@v14`, as above, [14.359](https://foundryvtt.com/releases/14.359) |

These were read through a research agent's fetch, which returns model-extracted text. The last-stable dates of 11.315, 12.343 and 13.351 come from the index only. 12.343 was released after 13.341, as V12 maintenance. Testing builds (11.296–298, 12.320–323, 13.336–340, 14.356–358) are not stable origins.

## What has actually been inspected or observed

| Product | Exact version | How | Evidence |
| --- | --- | --- | --- |
| Foundry VTT | 14.371 (generation 14, stable channel, build 371) | installed `resources/app/` read in place | `SOURCE@foundry-14.371` |
| dnd5e | 6.1.2, tag `release-6.1.2`, commit `75750bf1b8bd` | installed bundle plus upstream source at the tag | `SOURCE@dnd5e-6.1.2` |
| dnd5e | 6.1.1, tag `release-6.1.1`, commit `bc1b2c921e2f` | tag diff against 6.1.2 only (18 files under `module/` changed) | diff-based; see [api-surface](api-surface-and-libwrapper.md#version-scope) |
| Runtime | none recorded by this knowledge base | runtime results live in QA evidence reports, outside this directory | `RUNTIME@`: none |

Foundry 14.367–14.370 were **not** inspected. Claims about those builds are `INFERRED` unless a page cites release notes (`DOCS@v14`). Release notes for 14.371 exist at https://foundryvtt.com/releases/14.371 (read 2026-12-17; described there as a security-focused stable update).

## dnd5e upstream releases (as declared by dnd5e itself)

| dnd5e tag | Foundry declared (min / verified) | `needsMigrationVersion` | Evidence |
| --- | --- | --- | --- |
| `release-3.3.1` | 11.315 / 12 | 3.1.0 | `DECLARED` upstream `system.json` |
| `release-4.0.0` | 12.331 / 12 | 4.0.0 | same |
| `release-4.4.4` | 12.331 / 13 | 4.4.0 | same |
| `release-5.0.0` | 13.339 / 13.341 | 4.4.0 | same |
| `release-5.3.3` | 13.347 / 14 | 5.3.0 | same |
| `release-6.0.0` | 14.367 / 14 | 6.0.0 | same |
| `release-6.1.1`, `release-6.1.2` | 14.367 / 14 | 6.0.0 | same |

`needsMigrationVersion` is the threshold that the dnd5e ready-hook migration check compares against the world's stored version. A world with documents but no stored version also migrates, while an empty unstamped world is only stamped. See [migrations](migrations.md#dnd5e-world-migration-trigger).

## Legacy SW5e standalone system (`sw5e-foundry/sw5e`)

This is a separate game system with its own data template. It is **not** dnd5e and not this module. See [migrations](migrations.md#legacy-sw5e-system-data). Converting its worlds is `NOT SUPPORTED (policy)` ([support scope](migration-compatibility-matrix.md#support-scope)). This section is kept as historical reference.

| Release or tag | Tag commit (date) | `static/system.json` at the tag commit | Published release asset `system.json` | Evidence |
| --- | --- | --- | --- | --- |
| `2.1.5.2.4.7` | `de9b3c1ff084` (2023-06-09) | 2.1.5.2.4.7; core 10.291 / 10 | not checked | `SOURCE@sw5e-system` at the tag |
| `2.1.5.2.4.8`, `2.2.2.2.5.0`, `2.3.1.2.6.1`, `2.3.1.2.6.2` | all four tags point to `9c8ed57bb1aa` (2023-07-25) | 2.1.5.2.4.8; core 10.291 / 10 | not checked | same; three tag names do not match the commit's manifest |
| `2.3.1.2.6.3`, `2.3.1.2.6.4`, `2.3.1.2.6.5` | `26e64c1e5319`, `9a06aa0a942c`, `1e6849ff32a2` (2023-10/11) | matches tag; core 10.303 / 11 | not checked | same |
| `2.4.0.2.7.0` | `cdc9453031b5` (2023-11-30) | matches tag; core 10.303 / 11 | not checked | same |
| `2.4.1.2.8.0`, release marked **Latest** | `c79c8dbebe76` (2024-01-03) | 2.4.1.2.8.0; core 10.303 / 11 | 2.4.1.2.8.0; core 10.303 / 11 | same, plus GitHub release asset (read 2026-12-17) |
| `3.2.1.2.9.0`, pre-release published 2024-07-10, target `master` | `2a8c5546c1c0` (2024-01-12) | **2.4.1.2.8.0**; core 10.303 / 11 | **3.2.1.2.9.0**; core 11.315 / 12 | conflict, see below |
| `v2.4.1.2.8.1`, pre-release published 2025-09-06, target `beta` | `b319e59fb8ad` (2025-09-05) | **3.2.1.2.9.0**; core 11.315 / 12 | 3.2.1.2.9.0; core 11.315 / 12; its `download` URL points to `releases/latest` (the 2.4.1.2.8.0 zip) | conflict, see below |

Branch heads as read on 2026-12-17: `master` `beab2383231e` (2025-07-08) and `develop` `475624f06dc9` both declare 2.4.1.2.8.0. `beta` and `migration/v13` (`b319e59fb8ad`, `45cd3bd7a389`) declare 3.2.1.2.9.0. The manifest value `3.2.1.2.9.0` first appears in commit `c9202995` (2024-07-09), and branch `develop-3.2.1-core-update` was merged in `e8485387` (2024-07-10).

### Tag and manifest discrepancy (partly resolved)

- **Verified:** the git tag `3.2.1.2.9.0` points to a commit whose manifest says 2.4.1.2.8.0. The release published under that name ships a `system.json` that says 3.2.1.2.9.0. The tag `v2.4.1.2.8.1` points to a commit whose manifest says 3.2.1.2.9.0.
- **`INFERRED`:** the 3.2.1.2.9.0 release assets were built from a later commit than the one its tag points to, and `v2.4.1.2.8.1` is a beta pre-release that kept the 3.2.1.2.9.0 manifest. Neither is confirmed by upstream documentation.
- **Consequence:** tag names in this repository are not a reliable version identifier. Use the manifest `version` inside a world's data, the commit SHA, or the release asset. A world reporting system version `3.2.1.2.9.0` could come from either source state. The data shapes are read from commit `b319e59fb8ad`, the newest commit carrying that version. Code at `c9202995`…`b319e59fb8ad` has not been compared.

### Version-number scheme (`INFERRED`)

Legacy versions look like `<dnd5e base>.<sw5e version>`: 2.4.1.2.8.0 means dnd5e 2.4.1 base and SW5e 2.8.0. The evidence is commit message "2.4.1 core update" (`fed67d81`) and branch names `develop-3.0.0-core-update`, `develop-3.1.2-core-update`, `develop-3.2.1-core-update`. Upstream does not state the scheme.

## Official documentation generations

| Generation | API reference | Status read 2026-12-17 |
| --- | --- | --- |
| V14 | https://foundryvtt.com/api/v14/ | available (`DOCS@v14`) |
| V13 | https://foundryvtt.com/api/v13/ | available |
| V12 | https://foundryvtt.com/api/v12/ | available |
| V11 | https://foundryvtt.com/api/v11/ | available |
| Migration guides | https://foundryvtt.com/article/migration/ | an index of **API** migration guides for V10–V12, not a world-data migration guide |

## Unavailable sources

- Foundry core source for V11–V13 and for V14 builds other than 14.371 is not installed. Those claims rely on `DOCS@` and release notes, or stay `INFERRED`.
- No runtime observations are recorded here. Existing QA evidence is private and referenced only by its generalized findings.
- The legacy system's release history before `2.1.5.2.4.7` has not been listed yet, and untagged builds that users may have installed are not covered.
- dnd5e tags between those listed (for example 3.0.x, 4.1–4.3, 5.1–5.2) were not read.
