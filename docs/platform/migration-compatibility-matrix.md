---
topic: migration-compatibility-matrix
inspected: { foundry: "14.371", dnd5e: "6.1.2; tags 3.3.1–6.1.2 (system.json, migration.mjs names)", sw5e-module: "tags 0.1–2.0.4; 14800a36a; 8484d1ac2 (F-SET-1); 2.0.5 release candidate built from 9a5368cfd", sw5e-system: "c79c8dbebe76, b319e59fb8ad" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2" }
docs_generation: v11 … v14
last_verified: 2026-12-21
sources:
  - the history/ pages, migrations.md (R11), version-matrix.md (destination, stable builds)
  - utils/test-*.mjs (run 2026-12-18: evidence E-01 with the F-SET-1 working tree, E-01C at commit 8484d1ac2, E-01H at 14800a36a before the fix); one sanitized runtime record (2026-12-15, evidence E-02); three sanitized runtime records of the 2.0.5 release candidate (2026-12-21, evidence E-03–E-05)
  - module.json at SW5e tags 0.1, 0.18, 1.0.0, 1.2.6, 1.2.7, 1.4.4, 2.0.1, 2.0.4; dnd5e system.json at release-3.3.1, 4.3.5, 5.1.10, 5.2.5, 5.3.3 (stage combinations)
---

# Migration compatibility matrix

> **Status: Phase 4 conditionally approved (final review 2026-12-18); review corrections applied.** Support scope revised 2026-12-18: module-origin worlds only ([support scope](#support-scope)).
> - **2026-12-21:** runtime records E-03–E-05 of the 2.0.5 release candidate were added to the [evidence register](#evidence-register-plan-149). Only T05, the S-D′ stage row and the V13→V14 module-activation notes were updated from them. The other transformation statuses and the [derived pathway status](#derived-pathway-status) table have **not** been re-derived from E-03–E-05.
> - Every status applies to **one transformation** and to the **inputs named** for it.
> - A pathway is only as strong as its weakest required transformation, and no pathway here is fully verified.
> - Code being present is `INTENDED`, not verification.
> - Offline tests run against a Node stub of Foundry and dnd5e (`utils/test-migration-foundry-harness.mjs`). An offline PASS shows SW5e's logic on a fixture. It does not show real schema cleaning, `migrateData` or persistence.

**Destination** (as of 2026-12-17, see [version-matrix](version-matrix.md#migration-destination)): Foundry **14.371** + dnd5e **6.1.2** + SW5e at **`14800a36a`**. On that date it was a local-allowance combination, and the official SW5e declaration was dnd5e 6.1.1 exactly. Since 2026-12-18 the committed manifest on `v.next-2.X.X` declares Foundry 14.371 (minimum and verified) and dnd5e exactly 6.1.2, so no local allowance is needed. On 2026-12-21 the 2.0.5 release candidate, built from `9a5368cfd`, was observed at this destination (E-03–E-05). Its runtime files equal `8484d1ac2` apart from the `module.json` compatibility values (`git diff --stat 8484d1ac2 9a5368cfd -- scripts templates languages styles assets icons packs/_source module.json`). 2.0.5 is not yet published. Evidence rows below that name the local allowance record how they were run and are unchanged.

**F-SET-1 committed (2026-12-18):** commit `8484d1ac2` fixes the legacy stamp lookup (T05). Its code differs from `14800a36a` only in `scripts/module-support.mjs` and two test files (`git diff --stat 14800a36a 8484d1ac2 -- scripts utils module.json packs templates languages`). Every status below recorded against `14800a36a` therefore holds for `8484d1ac2` too, except T05, which is given for both. The fix is verified **offline only** (E-01, E-01C). No runtime record covers it. The destination is not otherwise re-baselined here.

<a id="support-scope"></a>
## Support scope (policy)

Maintainer decision, 2026-12-18:

- **Supported origin:** worlds created with SW5e as a **module for the dnd5e system** (lineages B–G), under each historical module ID (`sw5e-module-test`, `sw5e`, `sw5e-module`), wherever this matrix shows a viable pathway.
- **Earliest supported origin:** the first released module, **0.1**:
  - module ID `sw5e-module-test`;
  - tag `0.1`, commit `e97b8e5b1`; GitHub release published 2024-07-22;
  - declares Foundry core minimum 11, verified 12, no maximum;
  - declares dnd5e minimum 3.0.0, verified 3.3.0, no maximum.

  Evidence: `DECLARED` from `git show 0.1:module.json`; release list read 2026-12-18. `verified` means "tested", not a ceiling.
- **`NOT SUPPORTED (policy)`:** converting a world created under the standalone `sw5e` **game system** (lineage A) into dnd5e plus this module.
  - It is outside the current migration implementation scope.
  - A conversion utility may be planned later, independently.
  - The historical research is kept for reference ([history/sw5e-system](history/sw5e-system.md)).
- **Supported does not mean verified.** A supported lineage is in scope and its transformations are `INTENDED`. Each transformation still needs the evidence on this page before it is called verified. Every data-integrity, automatic-migration, verification and review requirement applies unchanged to supported origins.

## Status vocabulary

| Status | Meaning |
| --- | --- |
| `VERIFIED-RUNTIME@<build>` | An existing runtime record shows it at the named build, for the inputs named. A record from an earlier SW5e build is marked **carried forward by source comparison**, with the unchanged path cited. It is never a new observation. |
| `VERIFIED-OFFLINE` | Named test cases pass at the recorded tree (E-01), for the inputs they contain. "Partial" means some inputs are covered and the rest are listed. |
| `INTENDED` | Code (SW5e) or upstream source (Foundry/dnd5e, marked "upstream") aims to handle it, but no test or record shows it. |
| `UNVERIFIED` | Researched; nothing establishes that it works. |
| `UNKNOWN` | Not researched. |
| `DEFECT (source)` | The source shows the intended transformation cannot happen for the named input. Not reproduced at runtime. |
| `NOT SUPPORTED (policy)` | Excluded from the current scope by a maintainer decision ([support scope](#support-scope)). No implementation or verification is planned under the current scope. This is not a statement that it is technically impossible. |
| `NOT SUPPORTED (upstream)` | Upstream documents it as impossible. Not used: no source says so. |

<a id="evidence-modes"></a>
### Evidence modes for runtime claims

A runtime record supports a lineage's transformation in one of three ways. Only the first two count as runtime evidence.

| Mode | Meaning | Counts as runtime for the row? |
| --- | --- | --- |
| **Direct observation** | A runtime record of a world **of this lineage**, at the exact Foundry, dnd5e and SW5e builds the claim names | yes |
| **Carried forward (source comparison)** | A direct observation of this lineage at an **earlier SW5e build**, applied to the destination SW5e build because a cited diff shows the relevant path unchanged | yes, always labelled "carried forward"; never a new observation |
| **Inferred applicability** | A record of a **different lineage** or a different combination, applied by reasoning | **no**. The transformation stays `UNVERIFIED` for the row, with an `INFERRED` note naming the record. |

Before 2026-12-21, no lineage had a direct runtime observation at the destination combination (14.371 · dnd5e 6.1.2 · SW5e `14800a36a`), or with SW5e `8484d1ac2`. E-02 is a direct observation of **one lineage-F world** at 14.371 · dnd5e 6.1.2 · SW5e `cfe12863`. E-03 is a direct observation of **one lineage-E world** (last migrated by 1.4.4) and E-04 of **one world with a C-origin legacy stamp**, both at 14.371 · dnd5e 6.1.2 · SW5e 2.0.5 release candidate.

## Evidence register (plan §14.9)

| ID | What | Versions | Date | Kind | Covers | Does not cover |
| --- | --- | --- | --- | --- | --- | --- |
| E-01 | 18 migration-related test files, run one at a time: `test-migration-{actor-delta, advancement-preservation, advancements, convergence, coordinator, embedded-preservation, operators, versioned-stamping}`, `test-dnd5e-migration-barrier`, `test-legacy-pack-preflight`, `test-artwork-migration-{payload, scene-token}`, `test-blaster-migration`, `test-image-path-migration`, `test-maneuver-formula-migration`, `test-normalize-legacy-item-advancement`, `test-starship-food-value-migration`, `test-module-settings-lookup` | SW5e HEAD `14800a36a` **plus the uncommitted F-SET-1 working tree**: `scripts/module-support.mjs` (sha256 `e68341a2…`), `utils/test-migration-foundry-harness.mjs` (`ec7221d0…`), `utils/test-module-settings-lookup.mjs` (`1395c3a7…`). These three files are byte-identical to the ones committed in `8484d1ac2` (see E-01C). Node 24.12.0. No Foundry or dnd5e code is loaded: the harness is a stub. | 2026-12-18 | offline | 18/18 files exit 0, 0 failed. The tests' own summaries report 328 passed checks (266 carry a `check("…")` label). SW5e transform logic on synthetic fixtures. | Real Foundry/dnd5e document classes, validation and cleaning; persistence; the actual output of any historical release; the tree before F-SET-1 (see E-01H) |
| E-01C | The same 18 test files at **commit `8484d1ac2`** (F-SET-1 committed), run one at a time in a `git archive` export of that commit, with `node_modules` linked from the checkout | SW5e `8484d1ac2` exactly: no working-tree changes and no local allowance. Node 24.12.0. Stub harness as committed: world settings keyed by `_id` with a `getSetting` lookup, and a legacy `sw5e` stamp input. | 2026-12-18 | offline | 18/18 files exit 0, 0 failed. 328 passed checks, with per-file counts equal to E-01's. **Revert check:** with only `scripts/module-support.mjs` restored to `14800a36a`, `module-settings-lookup` fails 11 of its 26 cases (A1–A3, A7, A9, A10, B1–B3, B6a, B7c), so those cases detect the defect. | Everything E-01 does not cover; in particular real `Setting` documents and any running Foundry |
| E-01H | The same test files at **`14800a36a` only, before F-SET-1**, run one at a time in a `git archive` export of `14800a36a` (no working-tree changes). `test-module-settings-lookup` does not exist at HEAD, so 17 files ran. | SW5e `14800a36a` exactly. Node 24.12.0. Stub harness as committed: it stores world settings in a map keyed by `"namespace.key"` and has no legacy `sw5e` stamp input, so it does not model Foundry's `_id`-keyed `WorldSettings`. | 2026-12-18 | offline | 17/17 files exit 0, 0 failed; their summaries report 302 passed checks. Per-file counts equal E-01's for the 17 shared files. | The stamp lookup (T05) for any namespace: no HEAD case can tell the correct lookup from the defective one, because the HEAD harness masks the defect. Everything E-01 does not cover. |
| E-02 | One local world launched on the destination stack and compared before and after against a pristine copy (private record, generalized here) | Foundry 14.371; dnd5e **5.3.3 → 6.1.2**; SW5e **`cfe12863`** (tag 2.0.4) plus the local dnd5e-max allowance. Origin: core 14.367, stamps `dnd5e` 5.3.3 / `sw5e-module` 2.0.1 (lineage F) | 2026-12-15 | runtime | Foundry 14.367→14.371 load and the dnd5e 5.3.3→6.1.2 world migration completed. The SW5e migration was **skipped** (already current). Comparison: 0 failures, every review difference attributed to the dnd5e 6 migration or core behaviour. On a second launch, core wrote nothing. | Any SW5e migration run; any other lineage; a client-side second load; behaviour of SW5e-owned steps at `14800a36a` |
| E-03 | One disposable world built under published SW5e 1.4.4 on an isolated Foundry 13 install, from compendium content, then launched on the destination stack and compared on disk against copies taken before the upgrade and after it (private record, generalized here) | Origin: Foundry 13.351 · dnd5e 5.2.5 · `sw5e-module`@1.4.4 (lineage E, stage S-V13b; stamps `dnd5e` 5.2.5 / `sw5e-module` 1.4.4). Destination: Foundry 14.371 · dnd5e 6.1.2 · lib-wrapper 1.13.5.1 · **SW5e 2.0.5 release candidate** | 2026-12-21 | runtime | **V13→V14 first launch:** `sw5e-module` stayed enabled. **Load 1:** dnd5e 5.2.5 → 6.1.2 with 0 per-document failures; barrier released after dnd5e's stamp; SW5e migrated (10 documents attempted, 7 updated, 0 failures) and persisted stamp 2.0.5; 0 console errors or warnings; 0 invalid documents before or after. **On disk:** actors 5, world items 3, owned items 129, effects 22, tokens 4, token deltas 4, tombstones 0, all equal by ID; advancements, activities, item types (including `sw5e-module.maneuver`), points, hull, shields, deployment and the unlinked token's delta unchanged; only Foundry 14 effect-change and origin shape conversions. **Load 2:** no migration and no writes. Post-upgrade sheets, a power cast, combat, an NPC import, item use and Active Effects work | Long-lived user data (journals, macros, world packs, multiple scenes); legacy background effects (1.4.4 packs carry none, so F-BG-1's check is a negative control here); effects with keys removed by G-24; other 1.4.4 worlds; other lineages |
| E-04 | One disposable copy of a beta world, compared on disk against a pristine copy (private record, generalized here) | Origin: `world.json` core 13.351, system dnd5e 5.2.5; module enabled under the legacy ID `sw5e`; only stamp legacy `sw5e.moduleMigrationVersion` 1.2.4 (C-origin stamp). Destination as E-03 | 2026-12-21 | runtime | **V13→V14 first launch:** only installed modules stayed enabled, so SW5e was disabled at load 1. dnd5e migrated, and 62 owned SW5e items failed to initialize (G-08). **Load 1b** (`sw5e-module` enabled in Manage Modules): SW5e read the legacy stamp, migrated (390 documents attempted, 141 updated, 4 world packs, 0 failures) and persisted `sw5e-module.moduleMigrationVersion` 2.0.5. **Load 2:** no migration and no writes. **On disk:** actors 68, owned items 1,007, actor effects 16, item effects 90 and world items 50, all equal; advancements 619 → 619; background-override changes 10 → 0. **Documents preserved, semantic data not:** two characters lost a language grant (G-24) | Powercasting values (the world's classes have no progression); other C-origin worlds; worlds stamped by 1.2.9; edits made while SW5e was disabled |
| E-05 | One new world created on the destination stack with the release candidate | Foundry 14.371 · dnd5e 6.1.2 · SW5e 2.0.5 release candidate; no origin | 2026-12-21 | runtime | Load 1 stamped 2.0.5 after one migration pass that changed nothing (Foundry 14 adds a default scene, so the world is not treated as empty); load 2 no migration | Any upgrade |

**E-03–E-05 scope.** Each record is one world. They are direct observations at the destination combination with the 2.0.5 release candidate. They support T05 (below) and the V13→V14 activation notes, and they add observations to G-07, G-08 and G-23 in the [gap register](migration-coverage-gaps.md). They do not verify any other lineage, other worlds of the same lineage, or the historical pathway as a whole.

**E-02 carry-forward to `14800a36a`** is by source comparison only:

- Foundry and dnd5e are the same builds at the destination.
- The SW5e files that register types and schemas did not change between `cfe12863` and `14800a36a`: `git diff --stat cfe12863 14800a36a -- scripts/data scripts/patch/dataModels.mjs scripts/patch/config.mjs module.json` is empty.
- E-02 is therefore carried forward **only** for Foundry- and dnd5e-owned transformations (T01b, T03a, T04).
- SW5e's migration code did change (961 changed lines in `scripts/migration.mjs`), so E-02 is **not** carried forward for any SW5e-owned transformation.
- E-02 observed a **lineage-F** world. For lineage G (dnd5e 6.1.1, SW5e 2.0.2–2.0.4, no dnd5e world migration) it is only **inferred applicability**, so it is not counted as runtime evidence for G.

Beta reports and unreproduced findings are not evidence here and certify nothing.

## Upstream stage rules

- **Foundry** (`DOCS`, [history/foundry-core](history/foundry-core.md)):
  - Each generation documents the upgrade only from the generation before it.
  - Skipping a generation is **undocumented**: neither required nor forbidden.
  - Each row lists one stage per generation, flagged `documented N-1→N`.
- **dnd5e** (`SOURCE`):
  - Its world migration runs from any stored version; `compatibleMigrationVersion` 0.8 only warns.
  - The dnd5e version at each stage is constrained by its Foundry generation ([version-matrix](version-matrix.md#dnd5e-upstream-releases-as-declared-by-dnd5e-itself)).
- **SW5e** (`SOURCE@14800a36a`):
  - It migrates when `moduleMigrationVersion` is below `2.0.0`, or absent from a populated world.
  - It waits for dnd5e first ([migrations → R11](migrations.md#r11-migration-mechanics)).
  - The legacy-namespace read differs between `14800a36a` and `8484d1ac2` (T05).

Exact Foundry · dnd5e · SW5e combinations for each stage are listed under [stage combinations](#stage-combinations).

<a id="completion-vs-success"></a>
## Completion is not success

A migration stamp records that a run **finished**, not that every document migrated.

| Layer | When the stamp is written | What it does not establish | Evidence |
| --- | --- | --- | --- |
| Foundry core | world `coreVersion` after launch | what was rewritten per document (T01) | `DOCS`; [history/foundry-core](history/foundry-core.md) |
| dnd5e 6.1.2 | at the end of `migrateWorld` (`module/migration.mjs:217`; `:216` is the comment), not awaited. **Caught document-level failures let the stamp advance:** each world actor, item, macro, message, table, scene and token update has its own `try`/`catch` that logs the error. All but chat messages log through `logError`, which sets `hasErrors` (e.g. `:48`/`:69`, `:155`/`:161`, `:172`/`:202`). The chat-message `catch` logs with `console.error` only (`:132`–`135`), so a caught message error does not set `hasErrors`. `hasErrors` only changes the progress style (`:218`). **An uncaught failure is different:** it aborts `migrateWorld` before `:217`, so no stamp is written and the whole dnd5e migration runs again on the next GM load (`INFERRED` from the code order). Steps outside any per-document `catch` include `getMigrationData()` and `migrateSettings()` (`:35`–`36`), the final chat-message batch write (`:137`), and pack-level steps of `migrateCompendium` (`:211`; its `try`/`finally` at `:269`–`330` restores the pack lock but has no `catch`, e.g. for `pack.configure` or `pack.getDocuments` at `:270`, `:274`). The caller does not catch it either (`dnd5e.mjs:679`). | after a caught failure: that the failed document migrated. It keeps its old shape in storage and is not retried. | `SOURCE@dnd5e-6.1.2` |
| SW5e `14800a36a` | only after a run with no document, pack, barrier or setting failure; then read back before the success notice | that items flagged "needs review" (e.g. a customised Auto-Thrusters) were changed: a review notice does not hold back the stamp | `SOURCE`. E-01: `test-migration-coordinator` cases 5–13 and "Ambiguous Auto-Thrusters…"; `test-migration-versioned-stamping` (7 "does not stamp" cases and the read-back case) |

**Consequences:**

1. SW5e's barrier (T06) waits for dnd5e's stamp, which only signals **completion**. After caught document-level failures, the stamp is current and SW5e runs over documents that dnd5e failed to migrate (gap G-07). After an uncaught dnd5e failure there is no new stamp, so the barrier holds SW5e back (T06, "a dnd5e barrier failure does not stamp").
2. An SW5e run with errors stays unstamped and **re-runs in full on every GM load** until it is clean. That is the intended retry, but a persistently failing document repeats the whole run indefinitely (gap G-21).
3. A document that dnd5e 6's stricter validation rejects becomes invalid and is hidden, whether or not any migration "succeeded". E-02 observed one such item, caused by a truncated formula in pre-existing data.

## Pathways by lineage

Stage notation: `Foundry build · system@version · module@version`. Each `→` is a separate launch at the next stage.

<a id="lineage-a-standalone-sw5e-system"></a>
### A. Standalone SW5e system (`system: "sw5e"`): `NOT SUPPORTED (policy)`

Out of the current scope ([support scope](#support-scope)). The rows below are kept as historical reference for a possible future, independently planned conversion utility. They are not a supported pathway.

| Origin | Stages to destination | Notes |
| --- | --- | --- |
| A1: Foundry 10.303–11.x · `sw5e`@2.4.1.2.8.0 (`c79c8dbebe76`) | V11 stable 11.315 (documented N-1→N) → V12 12.343 (documented) → V13 13.351 (documented) → **14.371 · dnd5e@6.1.2 · sw5e-module@14800a36a** | No official source documents changing a world's system from `sw5e` to `dnd5e` (`UNVERIFIED`). Neither dnd5e's nor SW5e-module's migration runs in an `sw5e`-system world. Whether the legacy system loads on V13/V14 is `UNKNOWN`. |
| A2: Foundry 11.315–12.x · `sw5e`@3.2.1.2.9.0 (`b319e59fb8ad`) | V12 12.343 → V13 13.351 → destination, as A1 | as A1 |

The code does contain an import API, `convertLegacyWorldPayload` (`scripts/migration.mjs:2266`), exposed as `globalThis.sw5e.migrations` (`scripts/module.mjs:62`–`63`). It has no caller, no UI, no payload specification and no test, and it is **not** a supported route. See the scope exclusion G-01 and the defect G-04, which is recorded for reference.

### B–D. Module under the IDs `sw5e-module-test` / `sw5e`, on dnd5e

| Origin | Stages to destination | SW5e stamp found at destination |
| --- | --- | --- |
| B: 11.x–12.x · dnd5e@3.0.0–3.3.1 · `sw5e-module-test`@0.1–0.18 (0.1 is the earliest supported origin) | V12 stage (S-V12, from a V11 origin) → V13 stage (S-V13) → destination (S-D). Every Foundry stage is documented N-1→N. The module ID changes, so the old module is replaced, not updated. Which SW5e and dnd5e versions run at each intermediate stage is `UNVERIFIED`. | none (0.x wrote no stamp), so a populated world migrates |
| C: 11.x–12.x · dnd5e@3.0.0–4.3.5 · `sw5e`@1.0.0–1.2.6 | as B | `sw5e.moduleMigrationVersion` (≤ 1.2.6). Before F-SET-1 (`14800a36a`) the legacy read misses it (T05), so the world counts as unstamped. From `8484d1ac2` it is read (offline evidence only). Either way the value is below 2.0.0, so a populated world migrates. |
| D: 13.x · dnd5e@5.0.0–5.1.10 · `sw5e`@1.2.7 | → S-D (V13→V14 documented N-1→N). An update within V13 first (S-V13a or S-V13b) is optional and `UNVERIFIED`. | as C |

### E–G. Module `sw5e-module`

| Origin | Stages to destination | SW5e stamp |
| --- | --- | --- |
| E: 13.x · dnd5e@5.0.0–5.2.5 · `sw5e-module`@1.2.9–1.4.4 | → S-D directly (V13→V14 documented N-1→N). An intermediate V14 stage with SW5e 2.0.x (S-V14) is neither required nor documented (`UNVERIFIED`). | Last stamped by **1.2.9**: legacy `sw5e.moduleMigrationVersion` only. 1.2.9 kept the `sw5e` settings namespace under the new module ID (`SOURCE`: `git show 1.2.9:scripts/module-support.mjs`, line 2). As for C, that stamp is missed before F-SET-1 and read from `8484d1ac2`. Last stamped by **1.3.0–1.4.4**: `sw5e-module.moduleMigrationVersion`, which takes precedence over any older legacy stamp. Every value is below 2.0.0, so a populated world migrates. |
| F: 14.x · dnd5e@5.0.0–5.3.3 · `sw5e-module`@2.0.0–2.0.1 | → S-D in the same generation; dnd5e 5.x → 6.1.2 (dnd5e `needsMigrationVersion` 6.0.0). Observed once as an exact combination (E-02, see S-F). | ≥ 2.0.0, so SW5e skips it as already current. dnd5e migrates. |
| G: 14.367–14.371 · dnd5e@6.1.1 · `sw5e-module`@2.0.2–2.0.4 | → S-D; dnd5e 6.1.1 → 6.1.2 (no dnd5e migration: 6.1.1 ≥ 6.0.0). Never observed. | ≥ 2.0.0, so skipped |

<a id="stage-combinations"></a>
## Stage combinations (exact versions)

"Declared compatible" means each product's own manifest admits the others at that stage (`DECLARED`; `verified` is "tested", not a ceiling). It establishes only that the combination is a documented one, **not** that a world migrates correctly through it. Nothing is runtime-verified except S-F.

| Stage | Foundry | dnd5e | SW5e | Declared compatible? | Part of a supported pathway? |
| --- | --- | --- | --- | --- | --- |
| S-V12a | 12.343 (last V12 stable) | 3.3.1 (declares core 11.315 min / 12 verified) | `sw5e-module-test`@0.18 (core 11 min / 12 verified; dnd5e 3.0.0 min / 3.3.1 verified) | yes | `UNVERIFIED` (B only) |
| S-V12b | 12.343 | 4.3.5 (core 12.331 min / 13.336 verified) | `sw5e`@1.2.6 (core 11 min / 12 verified; dnd5e 4.3.0 min / 4.3.5 verified) | yes | `UNVERIFIED` (B, C). For B it changes the module ID. |
| S-V13a | 13.351 (last V13 stable) | 5.1.10 (core 13.347 min / 13 verified) | `sw5e`@1.2.7 (core 13 / 13; dnd5e 5.0.0 min / 5.1.10 verified) | yes | `UNVERIFIED` (C, D: same module ID) |
| S-V13b | 13.351 | 5.2.5 (core 13.347 min / 13 verified) | `sw5e-module`@1.4.4 (core 13 / 13; dnd5e 5.0.0 min / 5.2.5 verified) | yes | `UNVERIFIED` (B–D: changes the module ID; E: its own last release) |
| S-V14 | 14.367–14.371 | 5.3.3 (core 13.347 min / 14 verified) | `sw5e-module`@2.0.1 (core 14 / 14; dnd5e 5.0.0 min / 5.3.3 verified) | yes | not required by any source; `UNVERIFIED` as an intermediate stage for B–E |
| S-F (observed) | 14.367 → 14.371 | 5.3.3 → 6.1.2 | `sw5e-module`@2.0.1 → `cfe12863` (tag 2.0.4) plus the local allowance | origin yes; target by local allowance | **direct observation** of lineage F (E-02); carried forward to `14800a36a` for Foundry- and dnd5e-owned steps only |
| S-G (origin) | 14.367–14.371 | 6.1.1 (core 14.367 min / 14 verified) | `sw5e-module`@2.0.2–2.0.4 (core 14.367 min / 14.370 verified; dnd5e 6.1.1 exactly) | yes | origin only; never observed |
| S-D (destination) | 14.371 | 6.1.2 (core 14.367 min / 14 verified) | `sw5e-module`@`14800a36a` (declares dnd5e 6.1.1 exactly) | **no**: dnd5e 6.1.2 only by `LOCAL-ALLOWANCE` | destination; no direct runtime observation |
| S-D′ (2.0.5 destination) | 14.371 | 6.1.2 | `sw5e-module` 2.0.5 release candidate, built from `9a5368cfd` (declares core 14.371 min / 14.371 verified; dnd5e 6.1.2 exactly) | yes | destination for 2.0.5. **Direct observation:** E-03 (from S-V13b, lineage E), E-04 (C-origin legacy stamp), E-05 (new world). One world each |

Unresolved, and `UNVERIFIED` until evidence exists:

- Which of S-V12a/S-V12b and S-V13a/S-V13b a supported pathway uses, and whether an intermediate stage is needed at all beyond Foundry's documented N-1→N launches. dnd5e's world migration runs from any stored version (`SOURCE@dnd5e-6.1.2`), so no source requires an intermediate dnd5e line (G-05).
- Whether a world must change module ID at an intermediate stage, or only at the destination.
- Other builds inside each declared range, for example dnd5e 5.3.3 on V13 under SW5e 1.4.4, which no maximum excludes but no manifest names as verified.
- At the V11→V12 and V12→V13 boundaries, the first stable release notes document that all modules are disabled on the first launch (`DOCS@v12` 12.324, `DOCS@v13` 13.341). A world crossing either boundary is opened once with SW5e disabled. The V13→V14 boundary is different: 14.359 describes a reset that keeps certain modules active. **Observed at 14.371 (2026-12-21, one world each):** installed modules stayed enabled, and SW5e stayed active in a world that had enabled it as `sw5e-module` (E-03). Modules that were not installed were dropped, including the legacy ID `sw5e`, so SW5e started disabled in that world (E-04). Persistence of loss while SW5e is disabled remains open (G-08).

Evidence: `git show <tag>:module.json` at SW5e tags 0.18, 1.2.6, 1.2.7, 1.4.4, 2.0.1, 2.0.2 and 2.0.4; dnd5e `system.json` at `release-3.3.1`, `release-4.3.5`, `release-5.1.10`, `release-5.2.5`, `release-5.3.3`, `release-6.1.1` and `release-6.1.2` (read 2026-12-18, and [version-matrix](version-matrix.md#dnd5e-upstream-releases-as-declared-by-dnd5e-itself)); Foundry stable builds from [version-matrix](version-matrix.md#foundry-stable-builds-r1).

## Transformations by owner

"Covered inputs" names the E-01 test file (with the `test-` prefix dropped) and what its cases contain.

| ID | Transformation | Owner | Applies to | Status | Covered inputs / evidence | Not covered |
| --- | --- | --- | --- | --- | --- | --- |
| T01a | Core storage and data migration across a generation (V11→V12, V12→V13, V13→V14) | Foundry | B–E | `UNVERIFIED` | `DOCS` per generation | what is rewritten (G-14) |
| T01b | Core load within V14 (14.367 → 14.371) | Foundry | F, G | **F:** `VERIFIED-RUNTIME@14.371` (E-02, 1 world, carried forward by source comparison). **G:** `UNVERIFIED`; applicability `INFERRED` from E-02 (a lineage-F world), not observed. | one lineage-F world | any lineage-G world; other worlds; earlier V14 builds |
| T02 | Model migration in memory on every load (e.g. AE `mode`→`type`; TableResult `text`→`description`, `documentCollection`/`documentId`→`documentUuid`) | Foundry | all | `INTENDED` (upstream) | `SOURCE@foundry-14.371` ([active-effects](active-effects.md); `common/documents/table-result.mjs:129`–`160`) | no record isolates it |
| T03a | dnd5e world migration 5.3.3 → 6.1.2 | dnd5e | F | `VERIFIED-RUNTIME@dnd5e-6.1.2` (E-02, 1 world, carried forward by source comparison) | the actors, items and scenes of one world | worlds heavy in unlinked tokens or world packs |
| T03b | dnd5e world migration from 3.x, 4.x and 5.0–5.2 | dnd5e | B–E | `INTENDED` (upstream) | `SOURCE@dnd5e-6.1.2` `module/migration.mjs` | everything (G-03) |
| T04 | dnd5e model migration (`_migrateData`), e.g. advancement `title`→`name`; short compendium UUIDs gain the document type | dnd5e | B–G | **F** (5.3.3-shaped data): `VERIFIED-RUNTIME@dnd5e-6.1.2` (E-02, carried forward by source comparison). **G** (6.1.1 data) and **B–E**: `INTENDED` (upstream). | observed in E-02's comparison | older shapes; 6.1.1-shaped data |
| T05 | Read the SW5e stamp: the current namespace, else the legacy `sw5e` one | SW5e | B–G (a legacy stamp exists only for C, D and 1.2.9-stamped E) | **From `8484d1ac2` (F-SET-1 committed):** `VERIFIED-OFFLINE` (E-01, E-01C: `module-settings-lookup` A0–A11, B1–B8). The stamp is looked up with `WorldSettings#getSetting`, as Foundry's own `ClientSettings#get` does (`SOURCE@foundry-14.371` `world-settings.mjs:35`–`37`, `client-settings.mjs` `get`). **Runtime (2026-12-21):** `VERIFIED-RUNTIME@14.371` for a populated world with only a legacy stamp. E-04 shows the 2.0.5 release candidate, with the same runtime files as `8484d1ac2` apart from `module.json`, migrating from the legacy 1.2.4 stamp, writing the current-namespace stamp and skipping load 2. The legacy value as shown by Migration Tools was observed from a checkout at `89f9ed39f` (same runtime files apart from `module.json`; carried forward by source comparison). E-03 covers a 1.4.4 current-namespace stamp. G-19 is closed. **Before F-SET-1** (`14800a36a`, and the same lookup in releases 1.3.0–2.0.4): `DEFECT (source)` for the legacy namespace. `storage.get("sw5e.moduleMigrationVersion")` cannot match Foundry's `_id`-keyed `WorldSettings` (`SOURCE@foundry-14.371` `client/documents/collections/world-settings.mjs:13`, `:35`–`37`). The current namespace is still read there, through the `game.settings.get` fallback (`INTENDED`), but no E-01H case can show it, because the pre-fix harness masks the defect. | `8484d1ac2`: legacy-only, current-only, both, none, below/at/above threshold, stored `false`/`0`/`""`, a user-scoped duplicate, an empty world, the placeholder version. A revert check shows the cases detect the defect (E-01C). `14800a36a`: none. | at runtime: an empty world with only a legacy stamp; a world stamped by 1.2.9 |
| T06 | Wait for dnd5e's stamp before SW5e writes | SW5e | B–E | `VERIFIED-OFFLINE` (partial): `dnd5e-migration-barrier` (empty and unstamped, current, older); `migration-versioned-stamping` ("a dnd5e barrier failure does not stamp") | as named | a **populated, unstamped** world (G-20); a stamp written despite dnd5e failures (G-07) |
| T07 | Convert legacy item types and shapes into dnd5e plus SW5e types | SW5e | B–E | `VERIFIED-OFFLINE` (partial): `migration-convergence` (powercasting method, tool aliases, subclass/ItemChoice); `legacy-pack-preflight` (1 integration case); `blaster-migration`; `maneuver-formula-migration`; `normalize-legacy-item-advancement` | synthetic fixtures | the actual outputs of historical releases (G-02) |
| T08 | Legacy subtype `sw5e.maneuver` → `sw5e-module.maneuver` | SW5e | C–D | `VERIFIED-OFFLINE` (`migration-convergence`: legacy conversion; the current type is unchanged; an actor holding one gets no write) | as named | a world opened before conversion with the module disabled (G-08) |
| T09 | Rewrite unlinked-token ActorDelta data | SW5e (after T03) | B–E | `VERIFIED-OFFLINE`: `migration-actor-delta` (16 cases); `migration-embedded-preservation` (scene and token delta cases); `migration-advancements` (sparse delta) | overrides, tombstones, siblings, linked tokens, ForcedDeletion | real `ActorDelta` documents |
| T10 | Rewrite legacy compendium references and image paths | SW5e | B–E | `VERIFIED-OFFLINE` (partial): image paths (`image-path-migration`, `artwork-migration-*`); advancement, subclass and Item Grant UUIDs (`migration-advancements`, `migration-convergence`, `normalize-legacy-item-advancement`). `INTENDED` only: item description links (`_migrateDescriptionLinks`) and Macro command links. `DEFECT (source)`: RollTable results (T18). Not implemented: world journals (T19), `_stats.compendiumSource`, effect `origin`. | as named | G-15, G-16, G-17 |
| T11 | Import a legacy world payload with `keepId` | SW5e (API only) | A only | `NOT SUPPORTED (policy)`: not part of any supported pathway. Recorded for reference: `DEFECT (source + 14.371 notes)` when the id already exists and `replaceExisting` is false (G-04, [F14-5](breaking-changes.md#foundry-v14)). | no test | out of scope (G-01) |
| T12 | Starship advancements `HullPoints`/`ShieldPoints` | none at the destination | SW5e packs (the legacy-system registration is history) | `UNKNOWN` (skipped at runtime; persistence untraced) | — | G-06 |
| T13 | Starship remediation (Auto-Thrusters, B-Wing) | SW5e | E–F | `VERIFIED-OFFLINE` (`migration-versioned-stamping`; the `migration-coordinator` Auto-Thrusters cases) | clean, damaged, disabled, customised, duplicate, legacy and partial repairs; writes that do not persist | real starship documents |
| T14 | Loss guard: refuse a write that would drop embedded documents, advancements or activities | SW5e | B–E | `VERIFIED-OFFLINE`: `migration-embedded-preservation` (55 cases); `migration-advancement-preservation` (14 cases) | full-source and recursive payloads, item effects, invalid children, ActorDelta, scene tokens, native ForcedReplacement | real validation (the validator is a stub) |
| T15 | Stamp only a clean run; keep failures retryable | SW5e | B–E | `VERIFIED-OFFLINE`: `migration-coordinator` (cases 1–16 and the rerun cases); `migration-versioned-stamping` | per-document, pack, lock-restore, setting-persistence and barrier failures | a real interrupted session |
| T16 | Macros | dnd5e (icons, dnd5e command syntax); SW5e (image paths, flags, legacy links in the command) | B–E | dnd5e: `INTENDED` (upstream). SW5e: `VERIFIED-OFFLINE` (partial) for flag comparison (`migration-operators`); `INTENDED` for command links | as named | rewriting links in the command |
| T17 | Chat messages | dnd5e (`migrateMessageData`: `flags.dnd5e.*` → `system.*`, 6.0) | B–F | `INTENDED` (upstream). SW5e migrates no messages, by design: it does not duplicate dnd5e. | — | SW5e-written message flags in old cards (G-18) |
| T18 | Roll tables | Foundry (T02 reshapes results); dnd5e (icons); SW5e (image paths, flags, legacy links) | B–E | SW5e image and flag part: `INTENDED`. SW5e legacy-link part: `DEFECT (source)` on V13+ shapes. `migrateRollTableData` (`scripts/migration.mjs:2654`–`2690`) reads `text`, `documentCollection` and `collection`, which T02 has already replaced with `description` and `documentUuid` before `toObject()`. `documentUuid` and `description` are never normalized. | no test | G-15 |
| T19 | Journal entries | Foundry (T02 only); SW5e for compendium journals in migrated packs (`migrateJournalEntryData`) | B–E | world journals: **not migrated by SW5e or dnd5e**. Compendium journals: `INTENDED`, no test. | — | G-16 |
| T20 | Folders, world settings, stamps | dnd5e (compendium folders, settings, its stamp); SW5e (reports empty legacy-named folders without writing; its stamp) | B–F | dnd5e: `INTENDED` (upstream). The SW5e stamp write is covered by T15. | — | — |

No layer migrates Playlists, Cards or Adventure documents beyond Foundry's model migration. Adventure contents are migrated only when imported (G-09). SW5e migrates packs of Actor, Item, Scene, JournalEntry and RollTable documents (`scripts/migration.mjs:86`). dnd5e migrates world packs of Actor, Item and Scene documents (`module/migration.mjs:231`).

<a id="coverage-by-dimension"></a>
## Test coverage by dimension

From E-01 (working tree with F-SET-1), which E-01C reproduces at commit `8484d1ac2`. "Not covered" means no case in E-01 exercises it. At `14800a36a`, before the fix (E-01H), every row is the same except that `module-settings-lookup` does not exist. Its stamp-lookup cases, including the idempotency case B8, are therefore not covered there.

| Dimension | Covered by (cases) | Not covered |
| --- | --- | --- |
| Data preservation | `embedded-preservation` (complete items and effects after migration); `advancement-preservation` (advancements and activities from a prepared-wipe fixture); `advancements` (items without `system` are preserved); `coordinator` (a missing-system item; an artwork-violating document is skipped); `artwork-migration-payload` (a B-Wing keeps its portrait, hull, shields and effects) | real DataModel cleaning of unknown fields; real persistence |
| Embedded document counts and IDs | the loss guard (a missing live item, an omitted collection, a dropped effect, a newly invalid child, a lost tombstone); "keeps its ID and effects"; merge by `_id`; ID-string expansion fails closed | counts against a real collection. E-02's counts (class, species and advancement counts unchanged) come from a run in which SW5e did not migrate. |
| UUID references | advancement, subclass, ItemChoice and Item Grant UUIDs; a token's `actorId` is cleared when the actor is missing | item description links; Macro commands; RollTable results (defect); world journals; `_stats.compendiumSource`; effect `origin` |
| Customizations | a custom hull override in a delta; custom art (idempotent); homebrew maneuver formulas; custom data on an unselected Subclass advancement; an unknown advancement type and payload; a customised Auto-Thrusters flagged for review | user-added flags; customized compendium copies |
| Domain-specific SW5e data | powercasting method; tool aliases; maneuver type and formula; blasters; Auto-Thrusters; B-Wing; starship food value; archetypes; image paths | deployments, superiority, force and tech points (no case names them); legacy starship flag families beyond the remediations; `HullPoints`/`ShieldPoints` |
| Recovery | failure isolation per document (actors, items, scenes, packs); failures stay unstamped and are retried; the pack lock is restored; blocked runs never stamp; a corrected rerun stamps | a real interrupted session; dnd5e's partial runs (upstream, not retried) |
| Idempotency | a second `migrateActorData` is empty; second artwork, blaster and maneuver passes are empty; P8B-01; the advancement pool link; an ActorDelta retry is quiet; "stamps once"; module-settings B8 ("load 2 skips") | a runtime second load with an SW5e run. E-02 shows only core idempotency (the second load wrote nothing), on a path where SW5e skipped. |

## Derived pathway status

A pathway is never higher than its weakest required transformation (§14.3). Counts are of required transformations, and each row's counts add up to its total.

- **Runtime columns** follow the [evidence modes](#evidence-modes): no lineage has a direct observation at the destination, and inferred applicability is counted as unverified, never as runtime.
- **Two trees:** "pre-fix" is `14800a36a` (offline evidence E-01H). "`8484d1ac2`" is the commit that adds F-SET-1 (E-01, E-01C). They differ only in T05. The `8484d1ac2` gains are offline only: no runtime column changes.

| Lineage | Required (total) | Tree | Runtime: direct at destination | Runtime: carried forward | Offline (full or partial) | Intended only | Unverified, unknown, defect or inferred-only | Derived status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | — | — | — | — | — | — | — | `NOT SUPPORTED (policy)`; no pathway is assessed |
| B | T01a, T02, T03b, T04, T05, T06, T07, T09, T10, T14–T19 (15) | pre-fix | 0 | 0 | 7 (T06, T07, T09, T10, T14, T15, T16; several partial) | 5 (T02, T03b, T04, T05, T17) | 3 (T01a, T18, T19) | partially verified offline (7 of 15), 0 runtime |
| | | `8484d1ac2` | 0 | 0 | 8 (adds T05) | 4 | 3 | partially verified offline (8 of 15), 0 runtime |
| C, D | as B, plus T08 (16) | pre-fix | 0 | 0 | 8 (B's 7 plus T08) | 4 (T02, T03b, T04, T17) | 4 (T01a, T18, T19; T05 is a defect) | partially verified offline (8 of 16), 0 runtime; **T05 defective** |
| | | `8484d1ac2` | 0 | 0 | 9 (adds T05) | 4 | 3 | partially verified offline (9 of 16), 0 runtime |
| E | as B, plus T13 (16) | pre-fix | 0 | 0 | 8 (B's 7 plus T13) | 4 (T02, T03b, T04, T17); T05 for a 1.3.0–1.4.4 stamp | 4 (T01a, T18, T19; T05 is a defect for a 1.2.9 stamp) | partially verified offline (8 of 16), 0 runtime; **T05 defective for a 1.2.9 origin** (corrected 2026-12-18: 1.2.9 wrote the legacy `sw5e` stamp) |
| | | `8484d1ac2` | 0 | 0 | 9 (adds T05) | 4 | 3 | partially verified offline (9 of 16), 0 runtime |
| F | T01b, T02, T03a, T04, T05, T20 (6) | pre-fix | 0 | 3 (T01b, T03a, T04; E-02) | 0 | 3 (T02, T05, T20) | 0 | partially verified (3 of 6, all carried forward). The SW5e skip path (T05) was not re-observed at `14800a36a`. |
| | | `8484d1ac2` | 0 | 3 | 1 (T05) | 2 (T02, T20) | 0 | partially verified (4 of 6: 3 carried forward, 1 offline) |
| G | T01b, T02, T04, T05 (4) | pre-fix | 0 | 0 | 0 | 3 (T02, T04, T05) | 1 (T01b, inferred from E-02 only) | **not verified (0 of 4)**. There is no runtime record of a lineage-G world. |
| | | `8484d1ac2` | 0 | 0 | 1 (T05) | 2 (T02, T04) | 1 (T01b, inferred) | partially verified offline (1 of 4), 0 runtime |

## Edge states by lineage (plan §14.5)

| Edge state | A (system): `NOT SUPPORTED (policy)` | B–D (`sw5e-module-test`/`sw5e` IDs) | E–G (`sw5e-module`) |
| --- | --- | --- | --- |
| Partially migrated world | out of scope | After caught document-level failures dnd5e still stamps, so the failed documents are not retried. After an uncaught failure dnd5e writes no stamp and re-runs in full ([completion is not success](#completion-vs-success)). SW5e does not stamp a run with errors, so it re-runs: `VERIFIED-OFFLINE` (T15). Overall `UNVERIFIED` (G-07, G-21). | as B–D |
| Stale or inconsistent stamp | out of scope | Before F-SET-1 (`14800a36a`) a legacy `sw5e` stamp is not found, so the world counts as unstamped (T05). From `8484d1ac2` it is read, and a hand-edited legacy stamp ≥ 2.0.0 would skip migration: `VERIFIED-OFFLINE` (B2, B3), not runtime-verified. | A 1.2.9-stamped world holds only the legacy stamp, so it behaves as B–D on this row. Otherwise: a downgrade after a newer stamp: `UNKNOWN` (G-13) |
| Opened with SW5e disabled | out of scope | **B, C (V11 or V12 origin): expected, not only by accident.** The V12 and V13 first stable release notes document that all modules are disabled on the first launch after the upgrade (`DOCS@v12` 12.324, `DOCS@v13` 13.341; the V11 notes, 11.299, say the same for V10→V11). A B or C world crosses V11→V12 and/or V12→V13. **D (V13 origin)** crosses only V13→V14; see the next column. Module subtypes are invalid while SW5e is absent. Top-level documents go to `invalidDocumentIds`; embedded ones are dropped in memory (R11b). Whether the drop persists is `UNVERIFIED` (G-08). | **V13→V14 (also the last boundary for B–D):** the 14.359 notes describe a reset that keeps certain modules active ([history/foundry-core](history/foundry-core.md)). Observed at 14.371, one world each: a world that enabled SW5e as `sw5e-module` kept it active (E-03), and a world that enabled it as `sw5e` (B–D IDs) opened with SW5e disabled (E-04). Persistence of loss is open (G-08). **F, G:** no generation upgrade on the pathway, so only a manual disable (G-08). |
| Failed migration | out of scope | SW5e: blocked or errored runs stay unstamped and re-run (`VERIFIED-OFFLINE`, T15). dnd5e: errors are logged and the stamp is still written (`SOURCE`). | as B–D |
| Imported historical documents (old compendium, JSON, Adventure) | out of scope | dnd5e model migration applies on load (T04). SW5e's world migration does not run again once stamped, so imported legacy shapes rely on model migration and on the create and drop paths. `UNVERIFIED` (G-09). | as B–D |

Every `UNKNOWN`, `UNVERIFIED` or `DEFECT` cell above has an entry in the [gap register](migration-coverage-gaps.md). Cells marked out of scope are covered by the scope exclusions there.
