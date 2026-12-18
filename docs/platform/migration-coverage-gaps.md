---
topic: migration-coverage-gaps
inspected: { foundry: "14.371", dnd5e: "6.1.2", sw5e-module: "14800a36a + working tree", sw5e-system: "c79c8dbebe76, b319e59fb8ad" }
declared: { foundry: "14.367 min / 14.370 verified", dnd5e: "6.1.1" }
docs_generation: v11 … v14
last_verified: 2026-12-18
sources:
  - migration-compatibility-matrix.md (evidence E-01, E-01H, E-02), migrations.md (R11), history/*, breaking-changes.md
---

# Migration coverage gaps

> **Status: Phase 4 conditionally approved (final review 2026-12-18); review corrections applied.**
> - This register **proposes no fix and changes no code**. Each "next step" is a suggestion for **separate, independently reviewed planning**.
> - Risk uses the P0–P3 definitions in [`DEVELOPMENT_WORKFLOW.md`](../process/DEVELOPMENT_WORKFLOW.md). P1 is a "material correctness, compatibility, or verification issue that blocks the affected scope"; P0 includes data loss.
> - Ratings are research ratings. The final Phase 4 review (2026-12-18) approved these priority decisions: G-07, G-08 and G-23 at P1; the G-01 and G-12 scope exclusions; G-04 at P3. Other ratings remain provisional.
> - **Scope** (2026-12-18, [matrix → support scope](migration-compatibility-matrix.md#support-scope)): migration support starts with worlds created with SW5e as a dnd5e module, from release 0.1. Converting a world from the standalone `sw5e` system is `NOT SUPPORTED (policy)`. Its gaps are listed as scope exclusions, not as implementation gaps.

## Classes

Each gap has one primary class. A data-loss risk is flagged separately, because it can come with any class.

| Class | Meaning |
| --- | --- |
| **Confirmed defect** | The source, or a runtime record, shows the wrong outcome directly. Labelled "(source)" when it has not been reproduced at runtime. |
| **Missing implementation** | No code performs a transformation that a lineage needs. |
| **Missing verification** | Code exists (`INTENDED`), but no test or record shows it working for the named inputs. |
| **Research gap** | The behaviour is not yet known. |
| **Scope exclusion (policy)** | Deliberately outside the current scope by a maintainer decision. It is not a defect and not a required implementation gap. It is kept for a possible future, independently planned piece of work. |
| **Data loss** | `possible`: a path could lose data, unproven. `observed`: a runtime record shows it. `no`: links or behaviour break, but no data is lost. |

## Priority gaps (P1)

These are G-07, G-08 and G-23, approved as P1 in the final Phase 4 review. G-23 is a **verification gate**, not an identified software defect. G-01 was rated P1 until 2026-12-18 and is now a [scope exclusion](#scope-exclusions).

| ID | Origin rows | Subject | Class | Data loss | Evidence | Risk | Suggested next step (separate planning) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-07 | B–F | dnd5e's completion stamp is treated as success | Missing implementation (SW5e has no check) + missing verification | possible, limited by the SW5e loss guard (T14) | dnd5e catches failures per document (actor, item, macro, message, table, scene, token), logs them and still writes its stamp at the end of the run (`module/migration.mjs:217`). SW5e's barrier waits only for that stamp, then transforms documents that may still hold pre-6.x shapes. An **uncaught** dnd5e failure is a different case: it aborts before the stamp, so the barrier holds SW5e back ([matrix → completion is not success](migration-compatibility-matrix.md#completion-vs-success)). E-02 also showed dnd5e 6's stricter validation hiding one item that had malformed pre-existing data. | **P1** (approved) | Decide whether SW5e should detect documents that dnd5e failed or invalidated (for example `invalidDocumentIds`, or dnd5e's logged errors), and hold, skip or report them before writing. Add a fixture for the populated case. |
| G-08 | B–G | World opened while SW5e is disabled: module subtypes and SW5e fields. This includes the **normal generation upgrade**, not only a manual disable. | Research gap + missing verification | **possible** (persistent loss unverified) | **Normal upgrade path, V11–V13 (documented):** the first stable release notes of V11, V12 and V13 state that all modules are disabled on the first launch after the upgrade (`DOCS@v11` 11.299, `DOCS@v12` 12.324, `DOCS@v13` [13.341](https://foundryvtt.com/releases/13.341); [history/foundry-core](history/foundry-core.md)). Lineages B and C cross V11→V12 and/or V12→V13, so each opens the world at least once with SW5e disabled. The system stays active (`INFERRED`: a world cannot launch without its system), so dnd5e's world migration can run in that same launch whenever its `needsMigrationVersion` is above the world's stamp. **V14 reset (not established):** the V13→V14 boundary, the only one D and E cross and the last one for B and C, is described by 14.359 as a reset that keeps certain modules active. Whether SW5e is disabled or stays active there is `UNVERIFIED`. **Mechanism:** invalid embedded documents are dropped in memory (`SOURCE@foundry-14.371` `document-collection.mjs:55`–`63`, `fields.mjs:4315`–`4331`). Whether any write persists the drop is untraced: dnd5e's full-source actor writes (`persistSourceMigration`, `module/migration.mjs:50`, `:56`, `:60`), or a user edit. F and G cross no generation, so for them only a manual disable applies. | **P1** (approved); a P0 candidate if persistence is confirmed | Trace dnd5e 6.1.2's update paths for documents that hold dropped embedded entries, in the first launch after an upgrade. Then test on a disposable copy, under separate authorization. Plan a mitigation or user guidance (for example, the order in which to re-enable SW5e) if the drop persists. |
| G-23 | B–E | No runtime evidence of any SW5e migration run at the destination | Missing verification (**verification gate**; not an identified software defect) | possible (unknown) | E-02 is the only runtime record, and SW5e's migration was skipped in it. E-01 and E-01H run against a stub. No record shows T05–T19 on real documents. | **P1** (approved). It gates any claim that migration is verified for B–E. | Under separate authorization, migrate disposable copies of a representative world for each lineage at the destination build, and compare them before and after. |

<a id="scope-exclusions"></a>
## Scope exclusions (policy)

| ID | Origin rows | Subject | Class | Data loss | Evidence | Risk | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-01 | A1, A2 | Converting a world from the standalone `sw5e` system (`system: "sw5e"`) into dnd5e plus this module | Scope exclusion (policy) | n/a (the data stays in the legacy world, unconverted) | There is no in-place pathway. The import API `convertLegacyWorldPayload` has no caller, no UI, no payload specification and no test ([matrix](migration-compatibility-matrix.md#lineage-a-standalone-sw5e-system), T11). The research is kept in [history/sw5e-system](history/sw5e-system.md). Previously rated provisional P1 as a required implementation gap; reclassified 2026-12-18. | n/a (excluded; not rated) | None in the current scope. A future conversion utility would need its own independent plan, covering scope, route (export/import format), a field-level comparison at `c79c8dbebe76`/`b319e59fb8ad`, and its own data-integrity and verification requirements. |
| G-12 | A | Legacy-system releases before `c79c8dbebe76`, and the mismatch between tag and manifest | Scope exclusion (policy) | n/a | [version-matrix](version-matrix.md#tag-and-manifest-discrepancy-partly-resolved) | n/a (excluded; not rated) | Research it only if a future conversion utility is planned. |

## Other gaps

| ID | Origin rows | Subject | Class | Data loss | Evidence | Risk | Suggested next step (separate planning) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-02 | B, C, D, E | Item, actor and flag shapes written by module releases 0.1–1.4.4 | Missing verification + research gap | possible | T07's tests use synthetic fixtures, not the output of historical releases from 0.1 (the earliest supported origin) onward ([history/sw5e-module](history/sw5e-module.md)). | P2 | Inventory the shapes the converter recognizes against each release line's outputs. Add fixtures from released pack data. |
| G-03 | B–E | The dnd5e 3.x–5.2 → 6.x migration steps that SW5e reads after them, especially the 6.0 effect functions | Research gap | unknown | Function names only ([history/dnd5e](history/dnd5e.md)); T03b is `INTENDED` (upstream). | P2 | Read the bodies of the 6.0.0 effect-migration functions and compare them with SW5e's effect handling. |
| G-04 | — (import API; lineage A is out of scope) | Legacy payload import with `keepId: true` under Foundry 14.371 | Confirmed defect (source + upstream notes), for an existing id | no (the creation is refused) | [F14-5](breaking-changes.md#foundry-v14): 14.371 refuses creation over an existing id. When the id exists and `replaceExisting` is false, `upsertWorldDocument`/`upsertCompendiumDocument` still call `create(…, {keepId: true})` (`scripts/migration.mjs:2138`–`2184`); a dry run reports "created". `convertLegacyWorldPayload` defaults to `replaceExisting=false` (`:2267`). The API is not reachable from the UI, and it serves only the excluded lineage A. | P3 (approved; was P2, lowered because no supported pathway uses it) | Address it within any future conversion-utility plan (for example with `createOrReplaceDocuments`). No action in the current scope. |
| G-05 | B–E | Skipping Foundry generations | Research gap (upstream) | unknown | No official statement either way ([history/foundry-core](history/foundry-core.md)). | P2 | A maintainer decision on what upgrade advice is supported; optionally ask upstream. |
| G-06 | SW5e packs | Starship-size advancements `HullPoints`/`ShieldPoints` | Research gap | **possible** | The legacy system registered them (`b319e59fb8ad` `module/config.mjs:6462`–`6467`); dnd5e 6.1.2 and SW5e do not. `AdvancementCollection` skips them at runtime. They are still in `packs/_source/starships/starship-sizes/*.yml`. | P2 | Trace whether updates persist or drop these entries. Decide whether to register, convert or remove them. |
| G-09 | B–G | Historical documents imported after the world is stamped (compendium, JSON, Adventure) | Missing verification + research gap | possible | They rely only on model migration and on the create and drop paths. Neither SW5e nor dnd5e migrates Adventure, Playlist or Cards packs ([matrix](migration-compatibility-matrix.md), note after T20). | P2 | List the import paths and which SW5e conversions each one receives. |
| G-14 | all | Foundry core world migration (T01a): what is rewritten, and the rule for rewriting `world.json` `coreVersion`/`systemVersion` | Research gap (upstream) | unknown | Undocumented ([history/foundry-core](history/foundry-core.md)). | P2 | Ask upstream, or test on a disposable copy under separate authorization. |
| G-15 | B–E | RollTable results that reference legacy packs | Confirmed defect (source) | no (the links break) | `migrateRollTableData` (`scripts/migration.mjs:2654`–`2690`) rewrites `text`, `documentCollection` and `collection`. On Foundry 13+, by the time SW5e reads `toObject()` those fields have already become `description` and `documentUuid` (`SOURCE@foundry-14.371` `common/documents/table-result.mjs:54`, `:129`–`160`). The legacy branches therefore never run, and `Compendium.sw5e.*` references remain. No test. | P2 | Normalize `documentUuid` and `description` in a reviewed change, with fixtures in the V13+ shape. |
| G-16 | B–E | Legacy compendium links in world journals and actor text | Missing implementation | no (the links break) | Neither SW5e nor dnd5e migrates world `JournalEntry` documents. SW5e migrates journals only inside packs (`scripts/migration.mjs:86`, `:2062`). Item descriptions are normalized (`_migrateDescriptionLinks`); actor biographies are not. No test. | P2 | Decide whether links in world journals and actor text are in scope. If they are, plan a transform with fixtures. |
| G-17 | B–E | Legacy pack UUIDs in `_stats.compendiumSource` and in effect `origin` | Missing implementation, or a deliberate omission (undecided) | no | Neither `scripts/migration.mjs` nor `scripts/dnd5e-source-normalization.mjs` normalizes them. These fields drive source tracking and origin lookups, not stored game data. | P3 | Decide whether to normalize them. |
| G-18 | B–F | SW5e flags on old chat messages | Missing verification | no | dnd5e migrates its own message flags (T17). SW5e migrates no messages, by design. Whether old SW5e cards still work is untested. | P3 | Check old SW5e chat-card flags only if beta reports show broken cards. |
| G-19 | C, D | Reading the legacy `sw5e` stamp at committed HEAD | Confirmed defect (source), fix pending | no | At HEAD, `hasStoredWorldSetting`/`getModuleSettingValue` look settings up with `storage.get("namespace.key")`. `WorldSettings` is keyed by document `_id` (`SOURCE@foundry-14.371` `world-settings.mjs:13`, `:35`–`37`), so the legacy value is never found. Populated worlds migrate either way. Migration Tools shows "never", and an empty world with a legacy stamp is stamped instead of migrated. The uncommitted F-SET-1 change fixes the lookup; E-01 covers it (T05). The committed tests (E-01H) pass at HEAD because the committed harness keys settings by `"namespace.key"`, which hides the defect. | P2 | Review and commit F-SET-1 through the normal workflow. |
| G-20 | B–E | Barrier test coverage | Missing verification | no | `test-dnd5e-migration-barrier` has no case for a populated, unstamped world. The barrier's comment says it mirrors the dnd5e 5.3.3 predicate; its branches match 6.1.2 ([migrations](migrations.md)). | P3 | Add the populated, unstamped case and update the comment. |
| G-21 | B–E | A persistently failing document re-runs the whole SW5e migration on every GM load | Missing verification (recovery) | no (writes are diff-based, and idempotency is tested offline) | By design, a run with errors stays unstamped and retries (T15). There is no limit on retries and no record of documents to skip. Only offline tests show that repeated full runs are idempotent. | P2 | Decide whether retries need a limit, a per-document skip ledger, or user guidance. Verify a repeated run at runtime. |
| G-22 | — (pack data) | `flags.sw5e.snvMonsters.prototype` is lost on update | Confirmed (runtime, E-02) | **observed** (nothing reads it) | Foundry 14's `setProperty` skips keys named `prototype` (`SOURCE@foundry-14.371` `common/utils/helpers.mjs:842`, `:859`, `:866`). `utils/snv-monsters/generate-generalized.mjs` writes the key into 508 files under `packs/_source/snv-monsters`. Nothing in `scripts/` reads it. | P3 | Rename the key in the generator and the pack data in a reviewed change, or drop it. |
| G-10 | — (current code) | Active Effect data written in the deprecated shape | Confirmed (source): deprecated usage | no (works through the V14 shim) | `scripts/space-station.mjs:126` writes `mode: 2` ([F14-4](breaking-changes.md#foundry-v14)). | P3 | Write `system.changes` with `type: "add"` in a reviewed change. |
| G-11 | — (current code) | Unreachable render hook | Confirmed defect (source) | no | `renderActorSheet5e` is not a dnd5e 6.1.2 class hook ([applications-and-sheets](applications-and-sheets.md)). | P3 | Confirm the intent, then retarget the hook or remove it. |
| G-13 | E–G | A newer build writes a stamp, then an older build opens the world (downgrade) | Research gap | unknown | `UNKNOWN` in the matrix | P3 | Document it as unsupported, or research it. |

## Summary by class

| Class | Gaps |
| --- | --- |
| Confirmed defect | G-11, G-15, G-19 (source); G-04 (source, in an unsupported API); G-22 (runtime); G-10 (deprecated usage) |
| Missing implementation | G-07, G-16, G-17 |
| Missing verification | G-02, G-09, G-18, G-20, G-21; G-23 (verification gate); G-07 and G-08 in part |
| Research gap | G-03, G-05, G-06, G-08, G-13, G-14 |
| Scope exclusion (policy) | G-01, G-12 |
| Data loss possible or observed | possible: G-02, G-06, G-07, G-08, G-09, G-23; observed: G-22 |

Evidence follows PLAN-KB-1 §14.9: evidence from an older destination counts only with a cited diff showing that the code path is unchanged. Runtime evidence carried forward that way is labelled "carried forward by source comparison", never as a newly observed runtime result.
