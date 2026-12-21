## Changelog

### [2.0.5]

**Status:** prepared as the first **stable** 2.x release. Not tagged. Not published. The release candidate was built from `9a5368cfd` (`module.zip` SHA-256 `a9b72c2b5ca95f704222960936d34b17175157d97b9a47275282f7bb82f1e8bc`); later commits up to the release tag change documentation only. The release workflow rebuilds the published ZIP, so the published file is checked against the candidate after publication.

#### Compatibility

- The manifest now declares Foundry **14.371** as minimum and verified, and dnd5e **exactly 6.1.2** (minimum, verified and maximum). lib-wrapper stays **1.13.5.1**. Foundry builds before 14.371 and dnd5e **6.1.1** are no longer accepted: update Foundry to 14.371 and dnd5e to 6.1.2 before updating SW5E. The published 2.0.2–2.0.4 prereleases declare Foundry minimum 14.367, verified 14.370, and dnd5e exactly 6.1.1. The release candidate passed runtime verification on this combination within the scope given under *Validation*.
- **Foundry 13 is not supported by 2.x.** Published SW5E **1.4.4** remains the release for Foundry 13 and dnd5e 5.2.5. Once 2.0.5 is published as the latest release, the module's manifest URL points to it. Don't update SW5E on Foundry 13; update Foundry first, as described under *Upgrading from 1.4.4*.

#### Upgrading from 1.4.4

The full steps are in the README under *Upgrade from published SW5E 1.4.4 to 2.0.5*. In short:

- Back up every world before upgrading, and keep the backup outside Foundry's user data folder. When Foundry 14 shows *World Data Migration*, leave *Create a backup* ticked.
- On Foundry 14.371, update dnd5e to 6.1.2, lib-wrapper to 1.13.5.1 and SW5E to 2.0.5 **before** launching the world.
- After the first launch, open **Manage Modules** as GM and check that SW5E and lib-wrapper are enabled. A world that enabled SW5E under the former module ID `sw5e` (SW5E 1.0.0–1.2.7) opens with SW5E disabled: enable SW5E and reload before changing anything.
- **Stop** if SW5E or another module you expect is disabled and can't be enabled, if data appears to be missing, or if a migration reports errors or doesn't complete. Don't edit or save anything in that world; restore your backup.

#### Fixed

These fixes remove the specific causes described in each entry, as tested under *Validation*. They don't rule out other causes of repeated migrations or of lost embedded documents.

- World migration no longer deletes owned items through the cause described here. When an actor needed a full-source migration, its embedded ActiveEffects were rebuilt from partial updates that carried only `_id` and `img`. The items holding them became invalid, and the write deleted them. The affected items were mostly backgrounds, species and feats whose effects used legacy `modules/sw5e/` icons. Embedded updates are now merged into existing items and effects by `_id`. A fully migrated owned item replaces its old source.
- Migration refuses a write that would lose embedded documents, on the guarded write paths. These are Actor, Item, unlinked-token ActorDelta and Scene writes, in the world and in world compendia. Writes outside them are listed under *Validation* and are not covered. Neither are documents dnd5e or Foundry drop while SW5E is disabled. Before each write, the migration applies the change to an isolated copy with Foundry's own data model, never to the live document. It then checks that every embedded Item and ActiveEffect is still present: those the migration read, those in the live collection, invalid ones, and those the change supplies. A full-source change is built with invalid children rejected rather than dropped. A token delta must keep its tombstones and every inherited item and effect, and may not add a tombstone. If the check cannot be performed, the write is refused. A refused write leaves the document unchanged and records a document failure. The run ends `completed-with-errors` and does not stamp, so the migration runs again on the next GM load.

- A released package no longer repeats the world migration on every GM load because of normal starship play. Other causes, such as a document that keeps failing or a world compendium that stalls, still keep the migration version back by design. A B-Wing damaged in play, or an Auto-Thrusters effect a GM has disabled, is no longer treated as a failed repair. A starship whose data doesn't match the known defect, such as a customised Auto-Thrusters formula or a duplicate Auto-Thrusters item, is left unchanged and listed for review; it no longer stops the migration version from being saved. A starship repair the migration writes but can't confirm afterwards still keeps the version back, so the migration runs again.
- The Auto-Thrusters repair replaces only the outdated bonus and keeps any other changes on the effect. It no longer replaces the whole list of changes.
- World migration no longer rewrites every actor and item in full on each run. A document is no longer marked as changed because its recorded dnd5e version is newer than the version the migration targets, because of tool index fields that dnd5e discards, because a token has no actor, or because only the order of its fields differs.
- Power normalization, in migration and when a power is created or dropped onto an actor, now only sets the casting method to Powercasting. Innate powers move to Powercasting. It no longer changes the `prepared` value or recreates the old `preparation` field. In dnd5e 6.1.2 the `prepared` value does not affect SW5e powers. Uses, resource costs and other fields are kept.
- World migration no longer rewrites blasters that already have a magazine set up on each run, and it keeps GM changes to them. A blaster with a maximum (including 0) or any ammunition cost keeps its capacity and consumption as they are; only blasters that were never converted get the magazine size and shot costs. A blaster whose maximum was cleared and whose every ammunition cost was removed still looks unconverted and is converted.
- World migration no longer rewrites an actor on each run because it owns a maneuver, or because its class has no archetype selected yet.
- World migration no longer rewrites unlinked token data on each run. Token values kept in an older dnd5e format, empty fields and differences only in field order are left as they are. A field the migration does remove from a token is now actually deleted.
- Migration notices now say why a migration stopped or what needs attention, and the browser console has one `SW5E MODULE | Migration summary` record per run. SW5E Migration Tools shows the last run's failures and the starships that need review.
- SW5E Migration Tools and the migration check now read a migration version saved under the legacy `sw5e` settings namespace. Versions 1.0.0–1.2.7, released under the former `sw5e` module ID, saved it there, and so did 1.2.9, which already used the current `sw5e-module` ID but kept the old settings namespace. Such worlds showed `World migration: never`, and the check treated them as never migrated. Since 1.3.0 the module looked those settings up in a way Foundry's world settings don't support, so the legacy namespace was never consulted. A version saved under the current `sw5e-module` namespace still takes precedence. Worlds below the required version migrate as before, and no data loss has been demonstrated. One visible change: a world with no actors, items or scenes whose only migration version is under the legacy namespace is now migrated, including its world compendia, instead of being marked current without a migration.

#### Recovery

A world that lost items in an earlier migration does not get them back from this fix. Restore the backup you made before upgrading, install this fix, and migrate again. Without a backup, the deleted items have to be added again by hand.

#### Known limitations

- **Languages and tool proficiencies can be lost in migration.** Migration removes language, tool-proficiency, species and background changes from effects on items that carry advancements (classes, subclasses, species, backgrounds and feats), assuming the advancement already granted them. It doesn't check that the advancement was applied. In a tested beta world, two characters lost a language that only their background's effect granted. Effects inherited from other such items are open to the same removal; no other loss was found in the tested worlds. SW5E 1.2.9 to 2.0.4 removed these changes in the same way, so worlds migrated by those releases may have lost such grants already. After upgrading, check each character's languages and tool proficiencies, and add any that are missing on the sheet or by applying the item's advancement again. A correction is planned separately.
- **A Medpac's quantity does not decrease when it is used.** Reduce the quantity by hand after each use.
- **Opening a world while SW5E is disabled.** Without SW5E, Foundry can't load SW5E classes, species, backgrounds and maneuvers, and logs "Failed to initialize Item" for them. In the tested world they were all present again once SW5E was enabled, including after dnd5e's own migration had run with SW5E disabled. Whether editing or saving characters while SW5E is disabled can lose data is not established. Enable SW5E before changing anything, and keep your backup until the upgraded world has been checked.
- **dnd5e's migration completes even when single documents fail.** dnd5e records its migration as done after logging a failure for one document, and SW5E then migrates the world. In the tested worlds dnd5e reported no failures. If the browser console lists dnd5e migration errors, stop and keep your backup.
- **Imported legacy actors.** An actor brought in with Import Data from an export made before its world migrated, or from another package's compendium, can still carry an old SW5E background effect. That stops the actor's data from preparing: AC, hit points, skills and powercasting show wrong values, and the console reports "Cannot set property background". The in-place upgrade removes these effects (tested); such imports are not covered.
- **B-Wing review notice.** The A/SF-01 B-Wing from the shipyard compendium, imported into a world that has not migrated yet, is listed as needing review even when undamaged. Nothing is changed; for an undamaged, freshly imported B-Wing the notice can be ignored.
- A new world that contains only Foundry 14's default scene runs one migration pass that changes nothing.
- Starship-size advancements, roll-table and journal links to legacy compendiums, and other items in the [migration coverage-gap register](docs/platform/migration-coverage-gaps.md) are unchanged in this release.
- **Beta reports.** The fixes above address two classes of beta report: world migration repeating on every GM load, and owned items deleted during migration. The individual reports have not been reproduced, and their worlds are not confirmed as fixed. These are also still reported and not reproduced:
  - classes lost from existing sheets after the Foundry 14 update;
  - species or class that can't be replaced on existing sheets;
  - pilot proficiency applied only to ship saves;
  - some existing characters that can't be deployed as crew;
  - one starship sheet that won't open;
  - starship weapon overheat;
  - a Force Shield scale value of 0 at level-up.

  Importing folders from the Monsters compendium may warn "Invalid Document type 'Actor' provided for this Folder": the folder records in that pack have the wrong type.

#### Validation

**Release candidate (2026-12-21).** The 2.0.5 candidate was installed on Foundry **14.371** with dnd5e **6.1.2** and lib-wrapper **1.13.5.1**, and tested on three disposable worlds, each loaded at least twice. Each world was compared on disk before and after its upgrade.

- **Upgrade from published SW5E 1.4.4: PASS.** A representative world was built under SW5E 1.4.4 on Foundry 13.351 with dnd5e 5.2.5, using compendium content. It had three characters (force and tech casters, a fighter with a maneuver), an NPC, a starship with deployed crew, and a scene with linked and unlinked tokens.
  - SW5E stayed enabled through Foundry 14's first launch. dnd5e migrated from 5.2.5 to 6.1.2, then SW5E migrated: 7 documents updated, no failures, no console errors or warnings, and migration version 2.0.5 saved.
  - Nothing was lost: 5 actors, 129 owned items, 22 effects, 4 tokens and their unlinked-token data. Advancements, activities, maneuvers, power points, hull and shields, and crew deployment were unchanged.
  - The second load ran no migration and wrote nothing. SW5E Migration Tools reported version 2.0.5.
  - After the upgrade, these all worked and lasted through a reload: every sheet including the starship's Hull and Shields, casting a power (points deducted once), combat with initiative, an attack and damage to an unlinked token, a compendium NPC and its attack, a blaster shot and reload, Active Effects added, disabled and removed, and a Player session.
- **World last migrated by SW5E 1.2.4 under the former module ID: PASS, with an exception.** This was a copy of a beta world: 68 actors, 1,007 owned items and 4 world compendiums, last saved on Foundry 13.
  - SW5E was disabled at the first launch because the world enabled it as `sw5e`.
  - After SW5E was enabled, it migrated from the legacy-namespace version 1.2.4: 141 documents updated, no failures, version 2.0.5 saved.
  - The second load ran no migration and wrote nothing.
  - **Documents were preserved:** every actor, owned item, effect and advancement was kept, compared on disk by ID. Characters no longer reported background preparation errors.
  - **Semantic data was not fully preserved. This is an exception, not a pass:** migration removed changes from 13 kept effects. As a result, two characters lost a language that only a background effect granted (see *Known limitations*).
  - Powercasting was **not tested** in this world: its classes carry no force or tech progression.
- **New world: PASS.** SW5E 2.0.5 was enabled in a new Foundry 14 world. These all worked:
  - creating a character from compendium species, background and class through advancement;
  - casting a power;
  - importing a shipyard starship and deploying crew;
  - SW5E Migration Tools;
  - Sonic damage labels;
  - combat, NPCs, blasters and Active Effects;
  - a Player session.

  **Medpac: FAIL** for consumption. Its quantity did not decrease on use (see *Known limitations*). Automatic Medpac consumption is not verified.
- **Not run:**
  - worlds from Foundry 11 or 12, or from SW5E releases other than 1.4.4 and the 1.2.4-stamped world above;
  - a direct upgrade from 1.4.3, or upgrades that skip a Foundry generation;
  - more than one player at a time, and other role combinations;
  - other modules;
  - the rest of the functional test matrix.

  Converting a world from the standalone SW5E game system is not supported. In one test session, the browser console showed one unexplained "Failed to load resource: 404" per page load, with no visible effect; it was not investigated.

**Earlier validation (before the release revision).** The results below were recorded from checkouts and with a locally built package versioned 2.0.5, not with the release candidate. The final runs, on revision `14800a36a`, carry forward by source comparison: their runtime files differ from the release candidate only in `scripts/module-support.mjs` (the legacy migration-version lookup) and in the manifest's compatibility values. Runs on earlier working trees are superseded where those final runs repeat them.

Verified from a checkout on Foundry **14.371** and dnd5e **6.1.2** with a disposable copy of a beta world. Every embedded item and effect was kept by ID on disk: 1,007 items, 90 item effects and 16 actor effects across 68 actors. Three loads completed with no failures, and loads 2 and 3 were identical. A test-only fault was refused with the documents preserved, and the next load migrated them. After the guard was extended, a fresh copy migrated with the same results: two loads with no failures and no refused writes. All 423 token-delta records were kept, including 34 delta effects and 2 tombstones, and classes, species and character levels were correct. Against live documents, the guard accepted safe Actor, token-delta and Scene changes. It refused new tombstones, lost item effects, lost inherited documents and documents Foundry drops during the update, and it left the live documents unchanged. Stamp persistence was not tested: it needs a versioned package. Writes made outside the guarded path are not covered: the legacy world-payload importer's full-source upserts, the legacy Item pack envelope repair, Auto-Thrusters and B-Wing remediation, and Foundry's own `pack.migrate()`.

The repeated-migration fixes were verified on Foundry **14.371** and dnd5e **6.1.2** with fresh disposable copies of the same world. From a checkout, the first load migrated with no failures and the same results as above. The second load updated none of its 390 documents and left the world data on disk unchanged. With a locally built package versioned 2.0.5, a disabled Auto-Thrusters effect, a customised formula, a duplicate Auto-Thrusters item and a B-Wing damaged in play were imported from the shipyard source before the module was enabled. The first load completed and saved the migration version, flagged only the customised and duplicate ships for review, and kept every ship's play state. The second load did not migrate, show a notice or write anything.

### [2.0.4 Alpha] 2026-12-04

Published prerelease: https://github.com/sw5e-foundry/sw5e-module/releases/tag/2.0.4. Tag `2.0.4` is `cfe128635`. (Status corrected 2026-12-15 from the GitHub release object; this entry previously said "Not tagged. Not published.")

#### Fixed

- Damage-type checklists, damage rolls, and resistance, immunity, and vulnerability labels show Sonic. dnd5e 6.1.1 localizes that row from `DND5E.DAMAGE.Type.Thunder`. The stored damage identifier remains `thunder`, and the older `DND5E.DamageThunder` translation remains Sonic.
- NPC sheets open when a swarm's size is stored as a full size name such as `medium`. That value is read as the dnd5e size key `med` before the creature-type label is built.
- Fixed characters and NPCs becoming unavailable for starship deployment when their previous crew assignment referenced a deleted ship.

The dedicated starship sheet is not the default and is not ready for general player use. Existing actors keep their current sheet. Weapons created from its Weapons section use `primary (starship)`. Player and limited permission checks remain blocked until a suitable account can log in without a permission change.

### [2.0.3 Alpha] 2026-12-02

Published prerelease: https://github.com/sw5e-foundry/sw5e-module/releases/tag/2.0.3. Tag `2.0.3` is `1ed05f1c1`. Normal SW5E world migration stays enabled, as it already is in 2.0.2. That is not a new 2.0.3 change.

#### Fixed

- Class, species, and subclass items whose Item Grant links still use a pre-1.3.5 compendium id load again. Initialization rewrites each link to `Compendium.<module>.<current pack>.Item.<id>` before dnd5e validates the item, including when world migration does not run. The grant entries stay in place. This passed on the checkout.

#### Validation

This is not a passed test of a final 2.0.3 ZIP. Direct 1.4.3 migration remains a release requirement and is not yet verified. Foundry **14.371** was not verified.

### [2.0.2] 2026-11-30

Published prerelease: https://github.com/sw5e-foundry/sw5e-module/releases/tag/2.0.2. Foundry **14.370**, dnd5e **6.1.1**. Tag `2.0.2` is `1dfef3612`. The range `2.0.1...2.0.2` is what shipped.

#### Shipped

- Starship movement adapted for dnd5e 6.0 ([#76](https://github.com/sw5e-foundry/sw5e-module/pull/76)).
- Foundry 14.368 / dnd5e 6.0.3 product line, including 1.4.3 copy-then-migrate notes and pack `system.rarities` ([#77](https://github.com/sw5e-foundry/sw5e-module/pull/77)).
- Recent v.next behavior ported onto this line ([#80](https://github.com/sw5e-foundry/sw5e-module/pull/80)): compendium size identifiers use the Huge/Gargantuan hull and shield tier; hull and shield dice updates are combined; equipment regeneration fields stay on equipment and an explicit `0` disables regeneration; each Commando source actor has one Dexterity IWS weapon; Drake role movement is published and Fire-Linked text no longer says “slave circuit”; world Item packs are scanned before Foundry migration; starship weapons store facing and turret status; weapon damage applies Wisdom before the routing check; empty Force/Tech meters stay hidden in Play at caster level zero; the Pilot compendium item no longer carries level advancements.
- Compatibility audit for Foundry 14 / dnd5e 6.1.1 ([#81](https://github.com/sw5e-foundry/sw5e-module/pull/81)).
- Activity, ASI, and pack-effect behavior aligned with dnd5e 6.1.1 (`079a3afad`): ASI options are forwarded, attack bonuses use the current shape, only the current maneuver sheet is registered, and DAE custom bonuses are stored as strings when packs are compiled.
- Unlinked-token migrations persist as actor deltas (`b7813f0eb`). The ready hook calls `migrateWorld()` when `needsMigration()` is true. This tag ships with normal SW5E world migration enabled.
- The README documents the tested upgrade from published SW5E 1.4.4 (`1dfef3612`).

The published GitHub notes name only pull requests #76, #77, #80, and #81. The three bullets above that cite commits are in the tag and belong to 2.0.2.

#### Validation

The 1.4.4 upgrade passed on Foundry **14.370** and dnd5e **exactly 6.1.1** with package `2.0.0-prerelease.1`. That package has the same migration behavior now in this tag. The published 2.0.2 ZIP was not the artifact that passed. This is not Foundry **14.371** coverage and not a verified direct upgrade from published SW5E **1.4.3**.

### [2.0.1] 2026-09-03

Published prerelease (2.0.1 Alpha): https://github.com/sw5e-foundry/sw5e-module/releases/tag/2.0.1. Tag `2.0.1` is `5303dce46`. The published release notes say: "Fix for advancements and activities being wiped upon migration."

#### Shipped

The range `2.0.0...2.0.1` contains:

- Legacy advancement ID migration fix ([#75](https://github.com/sw5e-foundry/sw5e-module/pull/75), `c13139e40`).
- World migration serializes Item source data, so Foundry 14 full-source writes no longer empty advancements or activities (`5303dce46`). That commit recorded the fix under `[2.0.0]` → *Fixed* below, with copied-world runtime validation pending.

(Section added 2026-12-15 from the GitHub release object and the tag history. No 2.0.1 section existed before.)

### [2.0.0] 2026-08-29

**Status:** Published prerelease (2.0.0 Alpha): https://github.com/sw5e-foundry/sw5e-module/releases/tag/2.0.0. Tag `2.0.0` is `9e9651be2`. (Status corrected 2026-12-15 from the GitHub release object. This section was written before tagging and said: "Local release candidate prepared on branch `v.next-2.X.X`. Not tagged. Not published. Not installable from GitHub Releases until a separate ship authorization." The rest of the section, including its addenda, is unchanged.)

**Release line:** First **2.x** release, published as a **prerelease** (2.0.0 Alpha), not a stable release. (Corrected 2026-12-15; this line previously said "First stable 2.x release".) Foundry **14**-oriented. Does **not** claim Foundry 13 compatibility.

**Q-09 note:** Historical `[1.4.0]` changelog material below remains the Foundry **13** / dnd5e **5.2.5** development record. Public GitHub tags/releases `1.4.0`–`1.4.3` belong to that 1.x line and are preserved as published history. This `2.0.0` section covers the Foundry 14 / dnd5e 5.3.3 compatibility line and must not be read as a renumbering of `1.4.0`.

#### Compatibility
- **Foundry VTT:** minimum **14**, verified **14** (validated on **14.367**; historical **14.365** evidence retained).
- **dnd5e:** minimum **5.0.0**, verified **5.3.3**.
- **lib-wrapper:** minimum and verified **1.13.5.1** (required).
- **`needsMigrationVersion`:** **2.0.0** (bumped so worlds already stamped at **1.3.6** receive ForcedReplacement / equality / Auto-Thrusters world remediation).

#### Added / validated for Foundry 14
- Full Foundry 14 / dnd5e 5.3.3 compatibility validation (clean install, character/NPC/vehicle/starship sheets, packs, Activities, ChatMessage usage, token bars, permissions matrix).
- Offline regression suite for release readiness.
- Release packaging continues to exclude `packs/_source/*` and `*.psd`; theme parchment assets and SW5e logo are verified in the release archive.

#### Changed
- Compatibility declarations raised for the 2.x Foundry 14 line (see Compatibility above).
- Actor/token artwork preservation, Active Effect `system.changes` handling, and advancement runtime normalization verified on Foundry 14.
- Migration uses Foundry 14 `ForcedReplacement` for advancement updates (no legacy `==advancement` keys) and `foundry.utils.equals` for macro flag comparison.
- Existing-world Auto-Thrusters remediation: repair legacy embedded transferable effects to the locked V14 target/formula; remove only exact redundant Actor-level snapshots.
- Starship sheet corrections retained and revalidated: B-Wing Hull **44/44** and Shields **75/75**, Auto-Thrusters once-only, Drake duplicate cleanup.
- NPC gear property presentation and superiority-school icons revalidated.
- Artwork, pause banner, and light/dark sheet theme parity (PR #72 line) revalidated on Foundry 14.

#### Fixed
- World migration no longer strips Item advancements and activities when migrating legacy content under Foundry 14 / dnd5e 5.3.3. Copied-world runtime validation remains pending maintainer confirmation.

#### Known issues
- **Launcher compatibility** remains a deferred known issue. Do not expect the Foundry launcher path to replace portable/harness install guidance for this release line.
- Tech Recovery is not implemented (intentional absence).
- Excluding `scripts/dev` from the release zip remains deferred cleanup and is not a ship requirement for 2.0.0.

#### Upgrade from 1.x
1. Back up every world before upgrading.
2. Install Foundry **14** and **dnd5e 5.3.3**.
3. Install **lib-wrapper 1.13.5.1** (or newer matching the declared minimum).
4. Install SW5e **2.0.0** from the published release assets when available.
5. Run **dnd5e system migration**, then **SW5e module migration**.
6. Confirm portraits, prototype tokens, scene tokens, and starship Hull/Shields after migration.

#### Addendum — 2026-09-15 — dnd5e 6.0.0 before publication

The unpublished `2.0.0` line above planned Foundry 14 / dnd5e **5.3.3** as the verified target. That planned target was superseded **before publication**. This addendum does not rewrite the 5.3.3 bullets, 1.x history, or 5.2.5 entries.

**Current unpublished 2.0.0 declarations:** Foundry minimum and verified **14.367**; dnd5e minimum and verified **exactly 6.0.0**; lib-wrapper **1.13.5.1**; module ID `sw5e-module`. No 5.3.3 runtime fallback.

**Upgrade (supersedes the 5.3.3 install steps above for anyone installing this unpublished line):** back up every world; do not migrate a production original in place; install Foundry **14.367** and **dnd5e 6.0.0**; install lib-wrapper **1.13.5.1**; install SW5e; run **dnd5e system migration first**, then **SW5e module migration**.

This addendum does not tag, publish, or claim that 2.0.0 is publicly installable.

#### Addendum — 2026-09-18 — SW5e 1.4.3 copy-then-migrate

This addendum does not rewrite the `[1.4.0]` section, the Q-09 note, or the 2026-09-15 5.3.3 / 6.0.0 addendum above.

**1.x source:** **SW5e 1.4.3** is the last public 1.x release (Foundry 13 / dnd5e verified **5.2.5**, world stamp `needsMigrationVersion` **1.3.6**). Upgrade a **copy** of that world into 2.x. Never migrate a production original in place.

**Upgrade order:** Foundry **14** (minimum **14.367**) → dnd5e **6.x** (minimum **6.0.0**) + lib-wrapper **1.13.5.1** → SW5e **2.x** → **dnd5e system migration first**, then **SW5e module migration**. Confirm portraits, prototype tokens, scene tokens, and starship Hull/Shields.

`flags.needsMigrationVersion` **2.0.0** is greater than the 1.4.3 stamp **1.3.6**, so GM `ready` still runs `migrateWorld` on copied 1.4.3 worlds.

Copied-world Foundry validation remains pending. Offline tests do not close that gate. Checklist: [docs/foundry-14-1.4.3-migration-gates.md](docs/foundry-14-1.4.3-migration-gates.md) (all **Awaiting Foundry**).

#### Addendum — 2026-09-18 — Foundry 14.368 / dnd5e 6.0.3 verified pins

This addendum does not rewrite the 5.3.3 historical bullets, the Q-09 note, the `[1.4.0]` section, or the 2026-09-15 text above.

**Current unpublished 2.0.0 declarations:** Foundry minimum **14.367**, verified **14.368**; dnd5e minimum **6.0.0**, verified **6.0.3**; lib-wrapper **1.13.5.1**; module ID `sw5e-module`. Minimums are unchanged from the 6.x floor. Live Foundry **14.368** + dnd5e **6.0.3** smoke remains pending.

**Upgrade (supersedes the 14.367 / 6.0.0 install wording for this unpublished line):** back up every world; copy-then-migrate from **SW5e 1.4.3**; never migrate a production original in place; install Foundry **14.368** (minimum **14.367**) and **dnd5e 6.0.3** (minimum **6.0.0**); if a 6.0 pre-release was installed, uninstall/reinstall per dnd5e notes; install lib-wrapper **1.13.5.1**; install SW5e **2.x**; run **dnd5e system migration first**, then **SW5e module migration**. Confirm portraits, tokens, and starship Hull/Shields.

#### Addendum — 2026-11-19 — ported v.next behavior, live gates pending

This addendum does not rewrite the sections above, the `[1.4.0]` history, or the compatibility minimums. Verified pins stay Foundry **14.368** and dnd5e **6.0.3**. Foundry **14.370** / dnd5e **6.1.1** was not run.

Offline evidence exists for these ports:

- Compendium size identifiers such as `huge-starship` use the Huge/Gargantuan hull and shield tier gain.
- Hull spend and shield recovery write one size-item update.
- Equipment fields `regrateco`, `cscap`, `sscap`, and `powerdicerec` stay on EquipmentData. Explicit regeneration `0` disables regeneration.
- Each Commando source actor has one IWS weapon whose Blaster Mode activity is Dexterity `1d8 + @mod` energy.
- Drake role ability bonuses for Corvette, Cruiser, and Explorer use add mode. Listed Freighter, Yacht, Warship, Gunship, Battleship, and renamed fighter embeddings publish movement on `system.attributes.movement.speeds`. Fire-Linked descriptions that still said “slave circuit” now use the canonical modification text. No Drake remediation script ships with this change.
- World Item packs are scanned and repaired before `pack.migrate()`. A partial repair does not stamp `2.0.0`.
- Starship weapons can store facing and turret status. Weapon damage applies Wisdom before the routing check. Empty Force/Tech meters stay hidden in Play when caster level is zero. The Pilot compendium item no longer carries level advancements.

Live Foundry checks for both version combinations remain pending. Do not treat this addendum as a compatibility bump.

#### Addendum — 2026-11-19 — Foundry 14.370 and dnd5e 6.1.1

The 2026-09-15 declarations above remain the historical unpublished target. They are superseded for the current working tree by the declarations below. The older text is retained.

**Current unpublished 2.0.0 declarations:** Foundry minimum **14.367**, verified **14.370**. dnd5e minimum, verified, and maximum **6.1.1** (the maximum is what makes the exact pin enforceable; verified alone does not). lib-wrapper **1.13.5.1**. `TARGET_DND5E_VERSION` stays **6.0.0** because it only stamps `_stats.systemVersion` after a normalization rewrite, and dnd5e 6.1.1 still migrates worlds at **6.0.0**.

**Upgrade (supersedes the 6.0.0 install steps above for this unpublished line):** back up every world; do not migrate a production original in place; install Foundry **14.370** and **dnd5e 6.1.1**; install lib-wrapper **1.13.5.1**; install SW5e; run **dnd5e system migration first**, then **SW5e module migration**.

Validated on the local world `vanilla-v14` at Foundry **14.370** / dnd5e **6.1.1** on 2026-11-19. This addendum supersedes the verified-pin wording in the 2026-09-18 Foundry 14.368 / dnd5e 6.0.3 addendum and the “14.370 / 6.1.1 was not run” sentence in the port addendum above. Those earlier paragraphs stay as history. This addendum does not tag or publish 2.0.0.

#### Addendum — 2026-11-24 — SW5e world migration deferred on dnd5e 6.1.1

This addendum does not rewrite the sections above. It supersedes the “then **SW5e module migration**” step in every upgrade paragraph above for the current working tree, and the “Fixed” and “Existing-world Auto-Thrusters remediation” bullets insofar as they describe something that runs on upgrade. Those paragraphs stay as history. Compatibility pins and `TARGET_DND5E_VERSION` are unchanged.

**What changed:** on Foundry **14.367 or later** with dnd5e **exactly 6.1.1**, the SW5e world migration does not run. dnd5e is pinned to exactly 6.1.1, so this covers every supported install of the current unpublished line.

- GM startup checks the deferral before `needsMigration()`. Nothing is written and `moduleMigrationVersion` is not advanced, including the stamp an empty world would otherwise receive.
- When a migration would otherwise have run, the GM gets a warning that it is **deferred**. It is never reported as completed. Empty worlds, worlds already at the required version, and non-GM users see nothing.
- **Settings → SW5E Migration Tools → Repair and Force Migration** is disabled and explains why. It stops before the backup prompt. **Analyze World** still works; it only reads pack indexes.
- `migrateWorld()` itself returns early with the same warning, so a console or macro call is deferred too.
- dnd5e’s own system migration is not touched and still runs.

**Why:** on dnd5e 6.1.1 the migration chooses a whole-document, non-recursive write for every actor, because saved documents are stamped `_stats.systemVersion` 6.1.1 and the normalizer compares against `TARGET_DND5E_VERSION` 6.0.0. On an unlinked token Foundry 14 turns that write into a `ForcedReplacement` of `system` and actor construction throws (`'ownKeys' on proxy: trap result did not include 'Symbol(DataFieldOperatorValue)'`). A world with one unlinked token therefore finishes “with errors”, never records its version, and repeats the whole-actor rewrite on every GM load. Deferral stops those writes. It does not fix the write path and adds no replacement migration.

**What is deferred. None of this is applied to an existing world on this combination:**

- **Auto-Thrusters remediation.** World starships keep a legacy `system.abilities.dex.save` / `((@str.mod)/2)` effect if they have one, and a redundant Actor-level copy is not removed.
- **B-Wing Hull and Shield correction.** World B-Wings carrying the known bad values are not set to Hull **44/44** and Shields **75/75**.
- **World-owned compendium migration.** World Item packs are not scanned or repaired for obsolete Item types, `pack.migrate()` is not called by SW5e, and no SW5e transform is applied to world-pack Actors, Items, Scenes, Journal Entries, or Roll Tables.
- **dnd5e 6 rarity persistence.** `system.rarities` is not written for world items that still carry `system.rarity`. Runtime rarity lookups continue to read the leftover field.
- **`_stats` normalization.** `_stats.systemId: "sw5e"` is left as is.
- **Every older document step**, for data that has not already been through it: legacy Item and Actor type conversion (`power`, `species`, `archetype`, `modification`, legacy starship, deployment, size, and modification types), compendium link and image path remaps, weapon and equipment property keys, advancement link and Subclass normalization, blaster ammunition and uses, orphan currency folding and price denominations, obsolete Maneuver heal formulas, legacy superiority effect keys, stale powers-known and superiority-dice maxima, Starship Food current stock, starship prototype token size, and Macro and Roll Table references.

**Older worlds are not fully upgraded by this build.** A world copied from SW5e 1.x loads with whatever dnd5e’s migration does and nothing from SW5e. Do not treat such a world as migrated. The copy-then-migrate instructions above cannot be completed on dnd5e 6.1.1 until the write path is reworked and the deferral is lifted.

**Not affected:** content imported from the module’s own compendium packs, which the pack build already writes in current shape; and the one unrelated load-time update that sets `movementAction: "space"` on starship tokens that lack it.

Offline regression: `utils/test-migration-deferral.mjs` covers the supported lower boundary (14.367), a later Foundry patch, an empty release-build world, a populated world, the startup path, the manual action, and unaffected dnd5e versions.

#### Addendum — 2026-11-30 — prerelease still defers migration

This addendum does not rewrite the 2026-11-24 deferral text above. That text remains the record of why deferral was added, including the sentence that deferral itself does not fix the write path. The shipping claim below is the current state of this unpublished tree.

**Current shipping state:** the unlinked-token delta-write fix is present. An unlinked token is updated through its actor delta, not by writing the merged actor with `recursive: false`. In an isolated Foundry **14.370** / dnd5e **6.1.1** build, with the deferral removed only in that copy, a world created with the published SW5E **1.4.4** package passed both GM startup migration and the real Repair and Force Migration action. The package manifest version was **1.4.4** and the world’s actual starting `moduleMigrationVersion` was **1.4.4**. Token overrides and an NPC deletion tombstone survived, and the next GM load did not migrate again.

**What this prerelease still does:** on Foundry **14.367 or later** with dnd5e **exactly 6.1.1**, automatic startup and **Repair and Force Migration** stay deferred. Nothing from SW5E is written and the migration stamp is not advanced. Use a fresh or disposable world for prerelease testing. Do not treat an existing world as upgraded.

**Not claimed:** Foundry **14.371** support, a verified upgrade from published SW5E **1.4.3**, or a passed smoke test of a built prerelease package. None of those were run. The 14.370 result used an isolated copy with the guard removed, not the package this checkout would ship.

**Already committed, not previously noted:** `079a3afad` keeps activity, ASI, and pack-effect behavior aligned with dnd5e 6.1.1. ASI options are forwarded, attack bonuses use the current shape, only the current maneuver sheet is registered, and DAE custom bonuses are stored as strings when packs are compiled. The Foundry **14.370** / dnd5e **6.1.1** pin alignment in `99e14b188` is already recorded in the 2026-11-19 addendum and is not repeated here.

#### Addendum — 2026-11-30 — packaged 1.4.4 upgrade passed and the deferral is lifted

This addendum does not rewrite the 2026-11-24 deferral text or the earlier 2026-11-30 note that the checkout still deferred. Those paragraphs stay as history. This addendum does not tag or publish a release.

**Current upgrade path:** back up the world and test this prerelease on a copy first. The tested path is published SW5E **1.4.4** to this prerelease on Foundry **14.370** with dnd5e **exactly 6.1.1**. This is not Foundry **14.371** coverage and not a verified upgrade from published SW5E **1.4.3**.

**Package that passed:** version `2.0.0-prerelease.1`. It was built outside this checkout by substituting the version, running `npm run build:db`, then running the release workflow `zip` command. ZIP SHA256 `DE3C1397099B745B7E12C211E923C298C870C1A2624662FB5B648618E1A75A8D`. The shared checkout still uses `#{VERSION}#`.

Before the first GM login, both restores still had `moduleMigrationVersion` **1.4.4**, the X-Wing at hull 32/32, the Hidden Turret with Circuitry, the custom hull pin 31/32, the renamed Attack Run, the disabled ASI, the sibling name Sibling X-Wing, and the NPC Circuitry tombstone. Startup from the unmodified ZIP completed with 0 document failures, updated 5 documents, stamped `2.0.0-prerelease.1`, and the next GM load did not migrate. The manual test used a separate installation of that same ZIP and an untouched 1.4.4 restore. Only the ready-hook migration call was suppressed in that test installation. The ZIP and the startup installation were not patched. Immediately before Repair and Force Migration, the stamp was still **1.4.4**, SW5E had not changed the token deltas, and dnd5e had already reached 6.1.1. The button then completed with the same preservation result.

**HP bonus check:** VehicleData on dnd5e 6.1.1 does not store `system.attributes.hp.bonuses.overall`. The effective HP bonus these ships apply is `tempmax`. On the disposable world whose custom-hull delta had gained empty `hp.bonuses` leaves, changing the base `tempmax` from 75 to 90 changed the token's effective bonus from 75 to 90 after reload. The explicit hull value stayed 31 and the max stayed 32. The new bonus did not appear in the stored delta. The delta writer was not changed, so the packaged failure/retry was not rerun.

**What this tree now does:** startup and Repair and Force Migration run. The deferral warning, the explanation that disabled the button, and the tests that asserted migration was blocked are removed. Delta-write and failure/retry regressions remain. An empty world with no documents can receive a release stamp again. A `#{VERSION}#` build still does not stamp.

---

### [1.4.0] 2026-07-14

### Added
- **Scum and Villainy Monsters pack:** New Actor compendium `snv-monsters` (**508** NPCs from complete SnV entries), listed with other Monster packs. Organized into Foundry Creature Type folders (Aberration, Beast, Construct, Custom Type, Droid, Force Entity, Humanoid, Plant, Undead).
- **SnV Force/Tech embedding:** Force- and Tech-casting SnV monsters embed canonical powers with point pools, Activities, and consumption (Force **83** / Tech **47** source casters). Outdated SnV Tech names **Charge Power Cell** / **Scorching Ray** resolve to SW5e **Capacity Boost** / **Shocking Ray** on affected Actors.
- **SnV artwork policy:** Avatar/Token resolution prefers exact local art, then approved likely match, then provenanced external art, else generic NPC fallback marked for replacement. Module description notes some SnV art may be unofficial fan-made original replacements (not Disney/Lucasfilm licensed or endorsed).
- **Vesh's Galactic Holodex pack:** New Actor compendium `veshs-galactic-holodex` (**115** NPCs), listed with other Monster packs. Organized into Creature Type folders (Aberration, Beast, Custom Type, Droid, Humanoid, Plant, Undead). Visible source **Vesh's Galactic Holodex**; generation provenance in `flags.sw5e.veshsGalacticHolodex`. Force/Tech casters embed powers consistently with the SnV embedding approach. Custom per-creature artwork remains deferred (generic/canonical icons for now).
- **Force/Tech Point Discount:** Actors can configure separate non-negative whole-number Force and Tech point discounts on the Force/Tech Points configuration dialogs (`flags.sw5e.forcePowerDiscount` / `flags.sw5e.techPowerDiscount`). Recognized Force and Tech powers apply `finalCost = max(0, rawCost − discount)` consistently to usage-dialog preview, Consumption section text and warnings, affordability, and actual point spend without mutating Item or Activity source costs. Missing flags behave as discount 0 (no migration). Duplicate Special Traits characterFlags discount entries were removed so configuration ownership stays on the Power Point dialogs.
- **Starship Hull and Shield token resources (Bug 10):** Token and Prototype Token configuration expose Starship-only **Starship Hull** and **Starship Shields** resource choices (`sw5e.starshipHull` / `sw5e.starshipShields`) so placed tokens can show independent Hull and Shield bars. Stock Hit Points remains available. Resources are manual opt-in only (no automatic assignment or migration of existing tokens). Linked and unlinked Token HUD editing supports Foundry absolute, delta, equals, and percentage inputs, writing Hull to `hp.value` and Shields to `hp.temp` while clamping to effective maxima. Chat-card / stock Hit Points damage continues to use dnd5e shield-first handling.
- **Starship weapon attack firing-crew proficiency:** Starship weapon/ammo attack rolls add the proficiency bonus of the qualified Pilot/Crew character firing the weapon (Deployment rank ≥ 1, finite prepared PB) via a dedicated `@sw5eCrewAttackProf` term. Reuses the skill responsible-crew resolver (`explicitActor`) and the same 0/1/2+ picker modes; fast-forward with multiple candidates forces the firing-crew picker. Public attack chat stays ship-attributed (no firer name/UUID). Unexpected nonzero stock `@prof` soft-defers inject (no silent strip, no stacked crew PB). `AttackActivity.rollAttack` is wrapped via libWrapper on `dnd5e.documents.activity.AttackActivity.prototype.rollAttack` (init-time registration with a Foundry `ready` retry if needed), with roll-scoped invocation-map correlation into `postBuildAttackRollConfig`. Starship attack roll dialogs open in a usable vertical band instead of stock `clientY - 80` near the top edge.
- **Starship skill responsible-crew picker:** When two or more distinct qualified Pilot/Crew Actors are aboard (Deployment rank ≥ 1, finite prepared PB), the Starship skill roll dialog shows a **Responsible Crew Member** selector. One qualified Actor is used automatically; zero qualified Actors roll with no crew PB. Selection is local to that roll (no Active Crew restore, no persistence). GM/Assistant users see all qualified visible Pilot/Crew; ordinary players only their owned qualified Actors. Fast-forward with multiple candidates opens the dialog instead of silently choosing a source.
- **Starship Core crew roster PC/NPC groups:** Core Crew & Passengers lists assigned Actors under Player Characters and NPCs headings (Other when applicable).
- **Starship Core crew roster interactions:** collapsible crew groups (sheet-local), Actor-sheet open from portrait/name, Deployment feat subtitles, and permission-aware ContextMenu5e actions (View, Display in Chat; Remove when authorized).
- **Starship Core crew PLAY management chrome:** visible Set Pilot / Remove controls are restricted to EDIT; authorized users may still Remove through the PLAY/EDIT context menu via `undeployStarshipCrew`.
- **Starship Add Crew multi-select:** deploy multiple distinct Actors from the Add Crew dialog in one Crew or Passenger action (Pilot requires exactly one selection). Aggregate NPC quantity is not included.

### Changed
- **SW5E appearance model:** Application chrome follows stock Foundry/dnd5e presentation. Selectable SW5E theme modes are removed (see Removed). Core SW5E branding remains: animated Pause display, lightsaber sheet headers, and approved logos/icons. Essential Starship functional/layout CSS remains for AC, Power Dice, Ship’s Stores, System Damage, movement, vitals, and related controls.
- **Starship Recover Power:** Explicit Recover Power opens one combined multi-pool allocation dialog. Players choose eligible pools and quantities; Current/Maximum are not duplicated in the dialog; allocations are validated against live headroom and persist in one update. Regen keeps its separate legacy allocation caller policy.
- **Starship Ship’s Stores configuration:** EDIT mode uses one Ship’s Stores settings cog/dialog for Fuel and Food current, capacity, cost, and Per Unit / Per Restock cost modes. Modes preload and persist independently; Cancel does not write. PLAY keeps Fuel/Food bars and actions without the cog.
- **Starship Regen Power Die and Shield recovery:** Automatic Regen Power Die recovery quietly no-ops when pools are already full (no misleading full-capacity warning), while explicit Advanced Power Recover still warns. Passive Shield regeneration uses whole-number recovery (`Math.trunc`) so chat totals match the applied integer (for example `20 × 0.667` → 13).
- **Starship EDIT-mode movement/travel sidebar:** Space Speed, Travel Speed, and Travel Pace hide their numeric counters in EDIT mode while Space Speed keeps the existing movement configuration control (Space, Turn, and travel). Turning Speed remains visible in EDIT. PLAY mode still shows all four values. Character, NPC, and ordinary Vehicle sheets are unchanged.
- **Starship Role movement Active Effects:** All 36 Role records publish canonical Override Active Effects on `system.attributes.movement.space` and `.turn` (Medium Courier corrected to 400/250). Role item speed fields remain metadata/validation only and are not a runtime movement fallback. Existing world Role items may need refresh from the rebuilt Role compendium to receive those effects.
- **Starship skill crew PB attribution:** GM and starship-update users see a local named crew PB source on the starship skill sheet and skill roll dialog when a qualifying source exists. Public skill chat remains nameless (ship speaker; no crew Actor name/UUID in public flavor).
- **Starship Core assigned roster sort:** Within each Player Characters / NPCs / Other group, assigned rows sort as Pilot, then Pilot/Crew with a Deployment assignment, then Pilot/Crew without Deployment, then passengers (Actor name tie-break). Custom Role alone does not count as a Deployment for sorting.
- **Starship Core membership pills:** Pilot shows a compact `P` pill (existing Pilot colors) and Crew shows `C`; Passenger-only members show no membership pill. Accessible Pilot/Crew names remain on the visible pills.
- **Starship Core assigned roster search:** Assigned-roster search matches Actor name/type, Deployment assignment labels, stored Custom Roles (even when a Deployment label is shown), and stable membership terms `pilot` / `crew` / `passenger` (`crew` includes the Pilot; passenger-only members match `passenger` only).
- **Starship skill proficiency source:** Starship skill checks use the proficiency bonus of the qualified assigned or controlled Pilot/Crew character (Pilot or Crew membership and Deployment rank ≥ 1) instead of Active Crew or Pilot silent fallback. Passenger-only and rank-zero crew do not supply skill PB. Passive skill preview uses the assigned character only. Ability checks and attacks are unchanged by that skill path.
- **Starship saving-throw Pilot proficiency (Bug 29C):** When an ability is save-equipped (`system.abilities.<abil>.proficient > 0`), starship saving throws add the assigned Pilot’s proficiency bonus **once** (from `deployment.pilot.value`, Deployment rank ≥ 1, finite prepared PB). Stock `rollSavingThrow` remains primary; Pilot PB is injected via per-roll `rolls` merge / `dnd5e.preRollSavingThrow` without writing Actor data or multiplying by expanded equip tiers. Bare ability checks stay mod-only. Enemy/NPC/stat-block Starships use proficiency already incorporated in their stat blocks (no separate Bug 29 crew-PB resolver path).
- **Starship Active Crew UI removed (Bug 29D):** Activate/Deactivate controls, Active badge, Active-first roster sorting, and the Active Crew overview note are removed. Stealth/deployed-set scans use Pilot/Crew/Passenger membership only (stale `deployment.active.value` is ignored). The legacy `active.value` flag may remain persisted but is behaviorally inert; no migration.
- **HGTTG species pack flags:** removed absolute local `pdfPath` values from HoloNet Guide to the Galaxy species source and stopped import tooling from writing those paths back into pack flags.
- **Sabacc RollTables:** table face icons now use `modules/sw5e-module/` asset paths instead of legacy `modules/sw5e/` paths.
- **NPC power provenance:** relinked embedded fistoscodex/monsters power `sourceId` / `compendiumSource` UUIDs to current Powers & Maneuvers document IDs where name+type matched uniquely.
- **Mandalorian Codex packs (MVP):** normalized Codex items and NPCs toward dnd5e 5.2.5 shapes (system properties, Active Effect `name`/`img`, removed Better Rolls flags and starship-only armor pollution, placeholder images / coreVersion updates). Some armor AC modernization and final art remain deferred.
- **Inventory sheet injectors:** Powers-tab stats inject through a single `renderActorSheetV2` path; powercasting meter templates are preloaded so hot-path inject stays synchronous when cached.
- **Compendium browser packs:** character creation `sourcePacks` now resolve the live `sw5e-module` backgrounds, character-classes, equipment, and species packs.
- **Customization Options UUIDs:** rewrote legacy `Compendium.sw5e.` / `sw5e-companions` references and broken self-origins to current `sw5e-module` documents where remappable; intentional `uuid: null` and orphan Active Effect provenance left alone.
- **Companion archetypes:** companion subclass documents use unique `identifier` values (no longer collide with their parent archetypes).
- **Background feat links:** background advancement feat UUIDs use the canonical `.Item.` form; empty `startingEquipment` lists are unchanged.
- **Starship crew UI:** crew panel labels, badges, empty state, and “Crew & Passengers” heading use `SW5E.StarshipCrew*` locale keys.
- **Release packaging:** release zip excludes `*.psd` icon templates.
- **Currency (Credits-only):** character/NPC wallets and price denomination UIs again show **Galactic Credits only**. Strict `patchConfig` wipes stock dnd5e `pp`/`gp`/`ep`/`sp`/`cp` from `CONFIG.DND5E.currencies` and publishes `gc` (Era 1 behavior restored; optional Era 2 multi-denom settings UI remains removed).
- **Repository hygiene:** HGTTG PDF art cache is gitignored and untracked; dormant legacy reload subsystem and CheckboxSelect app/template were removed.

### Fixed
- **SnV NaN skill check bonuses:** SnV Actors no longer serialize non-finite skill check bonuses (e.g. Piloting).
- **SnV omitted weapons/traits:** Double-star Action lines no longer drop weapons/traits during population; **Unarmed Strike** is treated as natural.
- **SnV Compendium folder taxonomy:** Source-section folders replaced with singular Creature Type folders aligned to `system.details.type`.
- **Starship multi-unit Fuel burn (Bug 7):** Burn opens a quantity prompt (default 1). A valid amount burns that many units; requests above remaining fuel apply only the available amount and show a soft warning with both the requested and applied quantities. Cancel leaves fuel unchanged; Burn at 0 fuel is a no-op. Refuel is unchanged.
- **Starship sidebar Armor Class / Damage Reduction presentation:** On Starship sheets in PLAY mode, the duplicate sidebar Armor Class row is hidden while the portrait Armor Class badge remains. Damage Reduction uses a left-aligned label and right-aligned value aligned with Max Fires/Round (no colon-joined display). Armor Class and Damage Reduction calculations are unchanged.
- **Starship Max Fires/Round (Bug 8):** Starship sidebars show Max Fires/Round below Damage Reduction using `ceil(max(1, prepared Strength modifier) × SotG Size multiplier)` with verified RAW Size constants (Tiny/Small 1, Medium 1.5, Large 2.5, Huge 2, Gargantuan 3). The value is live-derived (not persisted), responds to prepared Strength Active Effects, and is informational only — it does not count, warn, or block weapon firing. Legacy Size-pack `hardpointMult` is not used for this statistic. Character, NPC, and ordinary Vehicle sheets are unchanged.
- **Starship Space/Turn movement (Bug 11):** Starship combat Space and Turn speeds use Role Override Active Effects as the prepared baseline, then apply Power Routing once and Slowed once. Slowed no longer compounds on sheet re-derivation and does not change Travel Speed or Travel Pace. Size is not a movement-value authority. Homebrew uses underlying Actor Space/Turn after disabling or deleting the applicable movement Override effect; effect-controlled edits warn and do not save ineffective changes. Add-mode movement effects do not trigger the base-control warning. Character, NPC, and ordinary Vehicle movement are unchanged.
- **Starship Hull/Shield dice by size and tier:** Hull and Shield die maxima now gain dice per Tier Upgrade by size band — Tiny through Large gain 1 of each per tier; Huge and Gargantuan gain 2 of each per tier. Tier 0 adds none. Unknown/homebrew sizes default to gain 1 without blocking play. Die denominations, tier-0 starting counts, and spent (`hullDiceUsed` / `shldDiceUsed`) are preserved; available remains maximum minus used. Hull Points and Shield Points are not auto-recalculated. Character, NPC, and ordinary Vehicle behavior is unchanged.
- **Starship aggregate NPC crew quantity:** EDIT +/− on the Flight Manifest promotes an eligible NPC membership to an aggregate with quantity 2 and adjusts quantity (minimum 1). Legacy UUID memberships dual-read as quantity-1 individuals without render-time writes. Drop, Add Crew, and redeploy do not increment or reset aggregate quantity. The Flight Manifest count uses the sum of quantity for viewer-visible memberships (hidden aggregates remain GM-only). Hide/Reveal, Custom Role, Remove, and quantity controls use membership identity; crew profiles re-key to that identity while preserving hidden, custom role, and sibling fields. Bug 29 still resolves the source Actor once regardless of quantity. PCs cannot promote; no Actor clones.
- **Starship Alt-drop hidden crew membership:** As GM, Alt+dragging a PC or NPC onto a SW5E starship sheet deploys them as hidden Crew (or hides an already-deployed member without duplication). Non-GM Alt+drop matches plain visible drop. Hidden intent goes through the storage-abstracted deploy API (same Bug 6 GM-only privacy); the drop handler does not write `crewProfiles` paths directly.
- **Starship hidden crew membership (stowaway):** GMs can Hide/Reveal crew members on the Core Flight Manifest so non-GM viewers (including Starship Owners) do not see hidden members. Hidden rows remain visible only to GMs at reduced opacity; Hide/Reveal refreshes the open sheet immediately; the Flight Manifest count uses the viewer’s filtered roster.
- **Starship attack firing-crew PB registration:** `AttackActivity.rollAttack` wrapping now registers through the same init-time libWrapper lifecycle as other working Activity wraps (namespace `dnd5e.documents.activity.AttackActivity.prototype.rollAttack`, with a Foundry `ready` retry if needed). A late `libWrapper.Ready` subscription never ran on libWrapper 1.13.4.0, so firing-crew prepare/picker/PB inject and dialog positioning never executed.
- **Starship skill crew candidate lists:** Pilot/Crew UUID lists used for skill crew PB and the responsible-crew picker correctly read Foundry-stored deployment crew containers (arrays, Sets, and numeric-key object maps), so qualified crew are not under-counted.
- **Starship Actor drop → crew:** dragging a PC or NPC onto a SW5E starship sheet deploys them into the SW5E Crew & Passengers roster as crew (via existing deployment flags), instead of doing nothing or only writing stock vehicle `system.crew` / `system.passengers`. Non-starship vehicles keep stock dnd5e drop behavior. GM Alt+drop can create or update hidden membership (see Alt-drop entry above).
- **Maneuver Heal `@mod`:** Heal Activities on Maneuver items with blank Activity ability now resolve `@mod` from the Maneuver ability contract (`item.abilityMod` key), instead of always using `0`.
- **Maneuver heal formulas (pack):** Powers & Maneuvers heal/temp-HP formulas that used `1d@superiority.die + max(...)` now use `1d@superiority.die + @mod`.
- **Existing Maneuver heal formulas:** world-owned Maneuver healing and temporary-hit-point formulas that still used obsolete ability-modifier expressions are corrected to `1d@superiority.die + @mod` without overwriting homebrew formulas.
- **Superiority Style:** Superiority Style grants one Superiority die and the character-level die denomination (`d4`→`d12`) without requiring a class superiority progression.
- **Superiority dice maximum:** class Superiority dice pools no longer collapse to `0` when Active Effect ADD changes interact with prepared `dice.max` (explicit overrides and ADD effects still apply).
- **Multiclass powercasting:** max power level is no longer `NaN` when combining Force and/or tech casting progressions.
- **Power save DC / attack bonuses:** installed chassis-mod bonuses apply on the DC path; Focus Generator school Atk on the Powers tab matches per-power attack rows.
- **Simplified forcecasting:** prepare no longer mutates global `CONFIG.DND5E` school attributes in place.
- **NPC preparation:** NPC powercasting prepare no longer calls `updateSource` during data prep.
- **NPC description text:** removed corrupted `\0` sequences from affected fistoscodex/monsters descriptions.
- **Blaster reload:** reload updates apply as a single atomic embedded-item update.
- **API permissions:** augmentation/droid `force` helpers and the character importer require a GM user.
- **World migration safety:** migration no longer auto-deletes empty folders by English name alone; legacy world convert defaults to non-replace upserts.
- **Config keys:** corrected `piloting` and `reference` typos in module config.
- **Species effect icons:** world migration remaps legacy Species Active Effect image filenames (including Droid Class and related pack mismatches) to on-disk names.
- **Macro migration:** Macro flag comparison uses Foundry `objectsEqual` instead of non-existent `deepEqual`, so remigration no longer throws on Macros.
- **Companion trait icons:** world migration remaps legacy `icons/companions/` image paths to `icons/packs/Companions/`.
- **Hidden PHB wallet amounts:** after Credits-only CONFIG, orphan `pp`/`gp`/`ep`/`sp`/`cp` values no longer sit invisible on actors — world migration folds them into `gc` (see Migration).
- **Superiority Powers tab:** Maneuver list rows now show Time and Range with the same stock inventory column context as Force/Tech powers; superiority-only characters still get the full Powers column set.
- **Maneuver Item Details:** Source Class uses identifier/label options (no `[object Object]`); activation, range, and duration selects use localized option arrays matching Power sheet shapes.
- **Maneuver Item Effects:** Maneuver Item sheets expose the stock Effects tab (`metadata.hasEffects`), reusing the dnd5e Effects PART without custom editors or pack changes.
- **Maneuver Description summary:** Maneuver Description tabs show a compact Activation Time / Range / Target / Duration summary from prepared Item labels (empty rows omitted; Power-only fields excluded).

### Removed
- **Selectable SW5E themes:** SW5E Light, SW5E Dark, and Underworld Alloy theme modes, the theme mode setting, theme runtime/hooks, theme-root injection, and theme-specific LESS/assets are removed to restore normal Foundry/dnd5e presentation and reduce UI overhead. No game-data migration is required; stale world `themeMode` values are ignored. Pause branding and lightsaber headers are preserved (see Changed).
- **Starship movementOverrides / Use Derived / Clear Override:** The parallel `movementOverrides` flag layer and Movement dialog **Use Derived** / **Clear Override** controls are gone. Stale world `movementOverrides` flags may remain but are ignored. Size and Role item-speed runtime fallbacks for Space/Turn are also gone.

### Migration
- Bumped `needsMigrationVersion` to **1.3.2** (Species pack image remaps), **1.3.3** (legacy companion icon folder remap), **1.3.4** (orphan PHB currency → Galactic Credits), and **1.3.5** (obsolete embedded Maneuver heal/temphp formulas → `1d@superiority.die + @mod`).
- **1.3.4 currency fold (GM load):** converts actor `system.currency` orphans into `gc` using stock dnd5e coin-to-gp rates (`pp`÷0.1, `gp`÷1, `ep`÷2, `sp`÷10, `cp`÷100; credit aliases 1:1), then deletes those keys. Remaps world item `system.price.denomination` from stale PHB/alias keys to `gc`. Era 2 leftover keys (`wu`/`tr`/etc.) are left alone if present.
- **1.3.5 Maneuver formulas (GM load):** for canonical Administer Aid / Vanity / Water of Life / Inner Strength / Parry / You Call This Archaeology copies only, rewrites recognized obsolete `max(...)` and die-less `@mod` heal/temphp formulas to `1d@superiority.die + @mod`. Homebrew and unknown formulas are left unchanged.
- **Back up the world before the first GM load** on builds that include **1.3.4** or **1.3.5** — wallet merges and formula rewrites are not reversible by reverting module code alone.
- Pack `_source` updates in this release require `npm run build:db` with Foundry fully stopped, then a Foundry restart, before compendium browsers show new UUID/icon data.
- Worlds below **1.3.3** remigrate matching image fields on the next GM load.

### [1.3.9] 2026-07-10

### Added
- **Superiority sheet controls:** character sheets now have edit-mode Superiority cogs on the Powers tab and the sidebar tracker, with dedicated dialogs for type ability overrides and Superiority Dice resource settings.
- **Tech powercasting configuration:** Configure Powercasting now supports tech casting ability overrides alongside Force Light/Dark/Universal, including per-item casting-ability save DC resolution and tech override effect paths.
- **Space station variant:** optional world setting for space-station rules (fixed movement, doubled suite max, +2 hull per die, AC −2, stock modifications on create/convert); Role Specialization feats by size (Large/Huge/Gargantuan) with soft RAW size warning when flagged below Large.
- **Starship flat Damage Reduction (SotG):** replaces armor-based ion/lightning/necrotic resistance modeling with flat DR; `starship` AC calculation mode; equipment/plating Active Effect DR; sidebar Play/Edit DR display with manual override; world setting to toggle flat DR automation; Drake's Shipyard ships migrated from `flat` AC calc.
- **Starship crew-role groups:** Core crew UI groups assigned PCs by deployment/venture roles with per-user collapse state, crew-sourced feature resolution, and restricted context actions for external items.
- **Starship AC badge:** portrait AC badge on starship sheets matching character-sheet UI.
- **Galactic Credit icon:** module `assets/currency/gc.svg` with currency resolution fallbacks for GC display.
- **Species languages:** added 14 missing species languages (Advb, Aingtii, Anomid Sign Language, Anx, Baragwinian, Caamasi, Culisetto, Ho'Din, Notho, Pantoran, Patrolian, Quermian, Ugor, Xextese).
- **Advancement Manager theming:** full SW5E Light, Dark, and Underworld theming for the dnd5e level-up Advancement Manager wizard.

### Changed
- **Special Traits tab:** cleaned up SW5E-facing wording and localized the tab, section labels, and Original Class block without replacing the stock dnd5e sheet tab.
- **Actor sheet tabs:** powercasting, starship, and Special Traits tab-label adjustments now share a single `_prepareTabsContext` wrapper instead of competing libWrapper registrations.
- **Starship tier:** sheet tier prefers `actor.system.details.tier` over size-item tier, and syncs the size item when tier is updated from the sheet.
- **Blaster migration:** extracted managed-blaster migration into `scripts/blaster-migration.mjs` for reuse and clearer world-item upgrade paths.
- **Theme packaging:** `assets/` is included in the release zip; CI verifies parchment and logo theme files are present in `module.zip`.
- **Theme polish:** light/dark surface gradients and opacities; Underworld header watermark and button-icon contrast; Active Effect config and checkbox token scoping; SW5E Light starship sidebar and control-icon token centralization; CSS/LESS mixin extraction for dialog shells and compendium browsers.
- **Starship sheet cleanup:** removed orphaned SotG tab markup and unused related CSS.

### Fixed
- **Localization loading:** resolved SW5E locale namespace collisions that prevented module translation keys from loading in Foundry, restoring SW5E `Powers` / `Powerbook` wording and eliminating raw `SW5E.*` labels on actor sheets and related UI.
- **Character sheet labels:** restored localized SW5E wording for Special Traits, custom skills (`Lore`, `Piloting`, `Technology`), and SW5E weapon proficiencies on actor sheets.
- **Special Traits bonus labels:** added missing `SW5E.Bonus*` locale coverage for actor `system.bonuses` fields so the stock `Global Bonuses` section shows readable power bonus labels instead of raw keys like `SW5E.BonusAttack`.
- **Startup / libWrapper:** consolidated duplicate `BaseActorSheet._prepareTabsContext` registrations from powercasting, starship, and Special Traits patches into one module-owned wrapper, removing init-time libWrapper duplicate-registration errors.
- **Blaster reload warnings:** narrowed legacy blaster ammo warnings to stale runtime state only; modern blasters with `system.uses` no longer warn solely because compatibility metadata like `flags.sw5e.reload.types` is still present.
- **Blaster migration:** world item migration now backfills `system.uses.max` for managed blasters instead of writing obsolete `system.ammo.value`.
- **Theme regressions:** dark advancement dialogs are readable again, light-theme windows are less translucent, and advancement level lists have stronger contrast; parchment theme assets no longer 404 in packaged releases.
- **Powers tab:** `powerCasting` items once again show the correct save DC in the roll column.
- **Superiority data:** missing Fighter and Scholar superiority progression now backfills correctly, and the Scholar `Superiority Dice` feature again uses the scale-based die formula and resource path; legacy superiority scalars, stale `dice.max` zeros, and legacy superiority Active Effect keys are remapped on migration.
- **Powercasting known max:** migration clears stale `known.max` overrides written as `0` when an actor has no active powercasting progression.
- **Consumables / weapon normalization:** explosives again consume and destroy themselves correctly, burst/rapid blasters missing a base attack regain a normal attack activity for downstream integrations, and NPC/monster weapons no longer double-count flat ability-mod damage.
- **Starship sidebar polish:** Initiative and Tier portrait badges now render with themed backgrounds in Light, Dark, and Underworld, and Tier is editable from the sidebar in Edit mode.
- **Pause overlay:** restored safe SW5E custom pause rings, including Underworld Alloy, without resizing the root `#pause` container or crowding the chat/sidebar region.
- **Species icons:** fixed icons for HoloNet Guide to the Galaxy species pack entries.
- **Droid species images:** migrate legacy URL-encoded droid class effect image paths to hyphenated filenames.

### Migration
- Bumped `needsMigrationVersion` through `0.39` (droid image paths), `0.40` (powercasting `known.max` cleanup), and `0.41` (blaster migration module / starship tier sync).
- Flat DR and space-station behavior apply at runtime; Drake's Shipyard AC-calc and armor DR source updates require a compendium rebuild/import to appear in packed data.
- Older world-copied starships, blasters, and superiority actors may need migration or refresh to pick up the new data shapes.

### [1.3.8] 2026-06-24

### Added
- **Underworld Alloy theme:** new theme mode with tokens, Foundry theme scoping, global dialog/app foundation styling, and themed PC/NPC actor sheets, item sheets, Starship sheets, chat/roll cards, and journal/datapad surfaces.
- **Starship sheet layout:** primary tabs are now **Core | Inventory | Features | Effects | Description**; Inventory holds Weapons, Equipment, Modifications, and stock Loot/Cargo; Features holds Starship Actions and Systems; Modifications header shows slot and suite usage stats.
- **Starship Core layout:** redesigned Core tab with Crew Management, Power Routing, and Fuel controls moved from the old Crew tab; collapsible Crew & Passengers, Fuel, and Power Die Allocation panels; Recharge, Refitting, and Regen repair workflows on Core.
- **Starship movement:** registered Space Speed and Turning Speed movement modes; integrated Starships with the stock dnd5e Movement dialog; added stock-compatible **Use Derived** movement reset; fixed Starship token movement to use Space movement.
- **Starship abilities:** ability config cog behavior, skill/ability save-tab roll behavior, and NPC/character-style ability cards on the Starship sheet.
- **System Damage (levels 1–6):** disadvantage on Starship skill/ability checks (level 1+), slowed movement contribution (level 2+), outgoing attack/save disadvantage (level 3+), effective Hull/Shield/Regen caps (level 4+), Used latch (level 5+), and catastrophic helper state (level 6); System Damage sidebar pips and token icon sync when SD > 0.
- **Destruction Saves:** stock dnd5e D20 roll configuration dialog; failure and natural 1 increment System Damage; natural 20 restores Hull to 1 and resets counters; three successes stabilize; sidebar tray at Hull 0.
- **Starship conditions:** starship-only Effects condition grid with RAW tooltips; explicit Slowed level buttons (1–4); Used flag-backed control; condition-derived slowed movement stacking (Disabled/Stalled/Stunned/Tractored) with deduplication.
- **Starship roll modifiers:** default outgoing disadvantage/advantage for Ionized, Blinded, and Invisible; incoming attack default advantage/disadvantage vs targeted Blinded/Stalled/Stunned/Invisible Starships; Stalled/Stunned STR/DEX save auto-fail (Destruction Saves unaffected).
- **Token HUD / token icons:** starship-only status palette filtering; Used, Slowed 1–4, Cover, and System Damage display icons synced from flags/SD (display-only ActiveEffects, not source of truth).
- **Chassis / item modifications:** compact collapsible Modification Chassis panel with slot cards, footer icon actions, and tooltips; clickable installed modification names that open the source item sheet; chassis install picker sourced from Enhanced Items → Item Modifications; drag/drop installation from compendiums and world items; installed mod effect aggregation with synthetic roll-time contribution from active hosts.
- **Powercasting ability overrides:** generic per-school forcecasting ability override system for features such as Cunning Forcecaster; Configure Powercasting dialog from the Powers tab Edit-mode cog; Light/Dark casting ability and max force point ability overrides; Universal **Highest Effective Light/Dark** mode with **Fixed Ability** option; documented Active Effect / flag paths for overrides.
- **Active Effects / automation:** force and tech power attack bonuses; force and tech save DC bonuses including ability-specific and save-target DC keys; melee/ranged power attack bonuses via `mpak`/`rpak`; `CONFIG.SW5E.powerBonusEffectKeys` registry; Superiority Dice max changes via `system.superiority.dice.max` with formula bonus support.
- **Expanded proficiency / mastery:** Mastery, High Mastery, and Grand Mastery skill-tier automation (advantage, double proficiency, chat-card rerolls) with improved inline reroll UX.
- **Item source Active Effects:** Focus Generator and Wristpad item YAML; save-target DC effects on Fadecasting, Rendcasting, and Withercasting modifications; `mpak`/`rpak` effects on Channeling, Crystalizing, and related modifications.
- **Theming:** SW5E Light and SW5E Dark polish across item sheets, advancement/config apps, roll configuration, tooltips, dropdowns/selects, and Foundry core UI surfaces; Cybernetic Augmentations dialog theming; Short Rest, Long Rest, and dnd5e activity usage dialogs (e.g. Cast Power / Save) for SW5E Light, SW5E Dark, and Underworld Alloy.
- **Blaster reload workflow:** supported PC and NPC blasters now use magazine-style `system.uses` tracking; reloading consumes a compatible Power Cell or Slug Cartridge from inventory and refills the weapon.
- **Blaster ammo UX:** empty or insufficient-ammo Attack / Rapid / Burst uses now whisper owners + GMs with a private Reload chat card for supported managed blasters.
- **Developer / internal:** migration and validation utilities for power-bonus and modification item effects; tests/utilities for `mpak`/`rpak` and installed-mod aggregation.

### Changed
- **Starship sheet:** removed the legacy Crew tab (crew now on Core); removed the experimental Starship Sheet V2 preview shell; removed sidebar Starship Systems summary card (Mod Slots/Suites); stock vehicle Features tab hidden in favor of dedicated Starship Features tab; improved Starship sheet Light/Dark theme sync and select/dropdown normalization; Patch and Regenerate Shields fall through to stock item use (custom compact recovery dialog removed).
- **Starship repair:** Refitting optional Reduce System Damage applies before restore target calculation; Recharge and Refitting reset Destruction Saves; Regen does not reset Destruction Saves; SD level 4 caps Recharge/Refitting restore targets at effective max.
- **Starship token status sync:** distinct embedded ActiveEffect IDs per synced status (fixes Slowed level icon swaps); fresh mutable options on embedded-document operations (fixes sync crash).
- **Chassis install picker:** removed developer/debug metadata from normal browser rows; simplified compatibility badges and issue messaging.
- **Equipment attunement:** restored Attunement controls on SW5E equipment item sheets for attunable items without the dnd5e magic property by deriving magic during preparation.
- **Proficiency config:** kept dnd5e-facing `proficiencyLevels` string-shaped and moved SW5E tier metadata to `CONFIG.SW5E.proficiencyTiers`.
- **Configure Powercasting:** removed header and per-field helper text; **Save Changes** now saves and closes the dialog; Universal default compares effective Light/Dark abilities (after overrides) instead of raw Wisdom/Charisma.
- **Currency:** simplified currency handling and removed the custom currency settings UI.
- **Journal AppV2:** improved theme scoping for Underworld Alloy and related surfaces.

### Fixed
- **Starship:** non-starship vehicles no longer show Space/Turn movement fields; save-tab roll markup and overlap issues on the Starship sheet.
- **Starship token status sync:** `Cannot add property parent, object is not extensible` when toggling Used/Slowed/System Damage statuses.
- **Starship Effects tab:** display-only sync ActiveEffects no longer appear in the generic Active Effects list.
- **Destruction Saves:** roll formula corrected to single `1d20` (not double d20); stale three-failure destroy wording removed.
- **Starship UI polish:** condition hover styling; destruction save dialog parity; shield meter fill; sidebar vital meter placement.
- **Startup / compatibility:** early libWrapper registration for Starship movement; dnd5e pre-localization error for Space/Turn movement type registration; Mastery proficiency config localization startup/render errors.
- **Cybernetics dialog:** selector compilation issue that blocked SW5E Light theming; readability of installed augmentation cards, install area, buttons, scrollbars, and metadata.
- **Chassis UI:** installed modification name styling no longer inherits global button slab styling.
- **Power bonuses:** save DC preparation now consumes supported bonus keys.
- **Powercasting UI:** Forcecasting config cog hidden in sheet Play mode; visible only in Edit mode.
- **Character sheet tabs:** restored readable SW5E Light vertical tab backing after icon-control rules regressed transparency.
- **Mastery rerolls:** reroll values no longer incorrectly always return 20.
- **Superiority Dice:** preparation now preserves Active Effect changes to maximum dice and applies formula bonuses.
- **Active Effects:** dropdown/select normalization across SW5E Light, SW5E Dark, and Underworld Alloy.
- **Theme scope:** rest and activity usage ApplicationV2 dialogs now receive `sw5e-theme-root` scoping.
- **Blaster activities:** supported reloadable blasters now consume the correct `itemUses` shots for Attack, Rapid, and Burst activities, including alternate-fire shot costs.
- **Blaster reload controls:** restored the character-sheet reload control and managed-blaster detection for affected existing world items, including legacy `flags.sw5e.reload.types` compatibility.
- **Blaster reload polish:** localized reload labels/messages and aligned sheet/chat reload interactions for supported blasters, including direct reload access from weapon rows and out-of-ammo chat cards.

### Weapon Activities
- Added stock dnd5e Attack Activities to primary and secondary Starship weapons and propagated matching Activities to eligible Drake's Shipyard embedded source weapons while preserving legacy weapon data for compatibility.
- Starship weapon rolls now use Wisdom by default when no attack ability is set, and Power Routing damage scaling applies through stock dnd5e damage rolls.
- Added save-based Activities for Proton Torpedo and Concussion Missile; these tertiary payloads use Dexterity saves, deal half damage on a successful save, and keep launcher shells as utility/gating items without fake `0d0` Attack Activities.
- Normal single-target weapon Activities no longer prompt for measured templates, while weapons with explicit template geometry keep measured-template placement enabled.
- Fixed invalid weapon Activity duration data where `duration.value` incorrectly stored `inst`, and normalized measured-template prompt defaults across the migrated weapon categories.
- Cleaned up the remaining non-Starship wrapper and natural-weapon Activity serialization so these records use valid instantaneous duration data and explicit single-target prompt defaults without changing weapon mechanics.
- Deferred launcher selection, reload, ammo consumption, bombs/mines/cluster munitions, and migration of existing world actors until the broader Starship weapon rollout is complete.

### Migration
- Bumped `needsMigrationVersion` to `0.38` so updated worlds recognize this release.
- No destructive actor/item migration is required for this bump.
- New or updated compendium source Active Effects require a compendium rebuild/import to appear in packed data.
- Updated blaster weapon Activity `itemUses` consumption requires the normal compendium rebuild/import flow to appear in packed data, and older actor-owned or world-copied weapons may still need refresh/re-import to pick up the new reload/use configuration.
- Starship sheet, condition, System Damage, and token icon sync behavior applies at runtime on existing vehicle-backed starship actors.

### Testing
- `npm run lint` passed; `npm run build:styles` passed.
- Release-prep QA on B-wing starship (sheet tabs, sidebar, Effects grid, Token HUD, Slowed icon swap, Used/SD icons) documented in `ai/sessions/2026-06-24-starship-release-prep-qa.md`.

### [1.3.7] 2026-06-04
### Added
- SVG icon files for types of powercasting and maneuvers. Credit to Vizaer for producing the initial versions of these images.
- Assigned icons to powercasting schools and maneuver types. Maneuvers do not currently show these images.
- Added 11 languages missing languages from website species
### Changed
- Adjusted CSS to ensure spinning pause icon remains behind pause text.
- Grouped common and rare languages based on sites common language designation
### Fixed
- Fixed maneuver type dropdown on maneuver sheet.

### [1.3.6] 2026-06-01
### Changed
- Removed effects from backgrounds as they are not supported in DND5e and would cause issues in v14.
- Added proper tool proficiency advancement options on all backgrounds.
- Added distinct background features to the items granted by all backgrounds. 

### Changed
- Cybernetic Augmentations now use a more V2-style manager popup with compact installed rows, a browser-backed `Install` flow, and side effects shown below the install controls only once they become active.
- Cybernetic Augmentations now also support a secondary `World Item...` install path plus popup and inline-sheet drag/drop installs that reuse the same validation and persistence flow as browser installs.
- Droid Customizations now use a matching refreshed manager popup with compact installed rows, embedded install controls inside the installed section, collapsible `Motor Upgrade` and `Capacity Settings` cards, and popup/inline drag-drop install support that reuses the normal installation check workflow.

### Fixed
- Character-sheet ability score inputs in EDIT mode now keep keyboard focus moving with `Tab` and `Shift+Tab` instead of dropping back to the canvas/map.
- The Cybernetic Augmentations compendium browser no longer crashes when eligible item packs contain legacy scalar `system.source` data.
- The Cybernetic Augmentations browser now localizes its install hint correctly and no longer shows duplicate generic rarity/filter controls alongside the augmentation-specific filters.

### Migration
- Bumped the module migration gate so updated worlds rerun the existing cleanup/normalization pass once more during the 1.3.6 update.


### [1.3.5] 2026-05-27

### Changed
- Parent Deployment compendium entries now include top-of-description UUID link sections for rank features, role-specific options, and ventures to support easier manual drag/drop onto actors.
- Polished the inline Cybernetic Augmentations and Droid Customizations sections to better match the native dnd5e sheet presentation, including improved compact populated states and clearer empty/edit affordances.
- Deployment cards now support editable rank selection, item-open parity with class-pill behavior, and module-aware rank flag handling with legacy fallback.
- Changed spell level label in en.json for consistency.
- Adjusted compendium flags in module.json for customization-options to include classes and subclasses from companions in the compendium browser.
- Refined starship skill presentation with clearer tooltip/layout behavior and better parity between the core sheet and the V2 preview.
- Renamed Field and Emergency rations for clarity, included description and consumption activity.
- Update storage adventuring gear to have correct capacity settings.
- Trauma kit and Emergency Battery now have uses and basic stabilize activity.
- Antitoxkit and Repairkit now have uses.
- Improved the chassis panel UI and related dialogs.
- World migration now removes certain empty folders left behind from before the YAML conversion.
- Converted all source compendium entries to the state generated by our packing process from the older system data.
- Updated our pack process to more closely match the process used by dnd5e and commented out code from our original process. Most notably it now sorts compendiums based on folders within the compendiums themselves and extracts to the same struture. This allows for folders like force powers to be sorted easily by level.
- Consolidated multiple related compendium entries using folders within the compendiums. The folders where multiple entries were combined are listed below. Character classses, customization options and powers-maneuvers are new.
    - Character Classes (classes, classfeatures, archetypefeatures, archetypes, invocations)
    - Species (speciesfeatures)	
    - Equipment (adventuringgear, ammo, armor, blasters, consumables, gamingsets, implements, explosives, lightweapons, kits, implements, musicalinstruments, vibroweapons)
    - enhanceditems (modifications)
    - Customization Options (fightingmasteries, fightingstyles, lightsaberforms)
    - powers-maneuvers (forcepowers, maneuvers, echpowers)
    - deployments (deploymentfeatures ,ventures)
    - hgttgspecies (hgttgspeciesfeatures)
    - starships (starshipactions,starshiparmor,starshipequipment,starshipfeatures,starshipmodifications,starshipweapons)
- Ordered compendium packs alphabetically in module.json
- Converted all source files to YAML and adjusted the pack/unpack process to do the same.
- Updated all feature references in compendiums to point to the new compendium if they had been moved. This includes proficiency references in the patch/config.mjs file.
- Most image from icons/packs/Species/hgttg/ can be found in icons/packs/Species/ and are cleaner images in webp format. Update image references to point at that folder instead. 

### Added
- Added Deployment summary cards to the Character/NPC Features tab with stored rank display and dedicated Deployment/Venture feature grouping.
- Added Icons for for sw5e specific actor skills.
- Added Companions based on previous standalone module by unrealkakeman89. Special thanks to Vizaer for help in migrating the module's content.
    - This includes Companion classes, class feautres, Natures and traits.
    - Folders have been reorganized for our new compendium layout formatting.
- Added icons for the companion types.
- Added an experimental Starship Sheet V2 preview shell and normalized starship sheet context behind a setting.
- Added Equipment Packs

### Fixed
- Starship skill rolls now use the active or pilot crew member's proficiency bonus more reliably.
- Fixed an error preventing starship tiers from being altered.

### Implementation Notes
- Currently we do not handle the special rules for companion powers or maneuvers natively. This has been noted on the relevant powercasting features.
- When creating a companion it is best to select your nature first and then add the first level of the follower class. The Hit Die size of the follower class will then need to be modified manually based on your chosen nature/traits. Then you can level the follower class up as needed.
- Not all traits/features have been automated as much as might be possible. I believe more of these traits will be worth automating once we are on foundry v14 to allow for more token changes with active effects.

### Still to do
- Some hgttg species are still missing images and will need to be generated.
- Look for other invalid image links.

### [1.3.4] - 2026-04-26

### Added
- Added hue-rotate filters to the dual_color_saber background image used on encounter, group, npc, vehicle and item sheets to provide a visual distinction between the sheets.

### Changed
- Removed ".dnd5e2.sheet.actor .window-content {position: relative;}" as it was causing the tabs on the group sheet to not function and was offsetting buttons on the sheet.

### Fixed
- dual_color_saber background image now replaces the DND5e image used for encounter, group, npc, vehicle and item sheets properly where it had not before due to formatting differences between the player sheet and the others.
- Tabs of the group sheet now render properly to the right of the sheet and function as intended.


### [1.3.3] - 2026-04-23

### Added

- Starship **Core** dashboard on the **SotG** tab, with character-sheet-aligned ability and skill presentation for both **PLAY** and **EDIT** modes.
- Dedicated starship **Weapons** subtab for mounted weapons and starship ordnance, separated from **Actions**.
- Starship **Systems** subtab status copy for setup-vs-play behavior, including a **Usable in Play mode** badge for power routing and edit-mode hints for fuel/supporting fields.
- Starship ability tiles now open a check-or-save prompt, matching the expected character sheet interaction.

### Changed

- Starship **Overview** is now labeled **Core**, and the former **Features** subtab is now labeled **Actions**.
- Starship **SotG** no longer shows the old **Starship at a Glance** heading/description block.
- Starship **SotG item groups and rows** now use dnd5e-style inventory/cargo presentation more closely, including primary name-strip interaction, grouped card headers, right-side icon controls, context-menu parity, and visible **Price** / **Weight** columns where the subtab stands on its own.
- Starship **Core ability editing** now follows the expected base-vs-effective split: **PLAY** shows effective/live values, while **EDIT** presents the stored base score for direct editing.
- Starship **Cargo** filters out items already surfaced in SotG **Actions**, **Weapons**, **Equipment**, or **Modifications**, while preserving true cargo and uncategorized items.
- Starship sheet layout now treats **SotG + Cargo** as the main starship workflow by suppressing duplicate stock vehicle ability/features presentation and moving starship ability/skill presentation into the custom SW5E Core experience.

### Fixed

- Starship **SotG row actions** now behave consistently: the primary action in **PLAY** uses/posts the item, **EDIT** opens the item sheet, and the **ellipsis/context menu** and **delete** controls work reliably without overlapping hit targets.
- Starship **Core ability** inputs no longer compete with duplicate stock vehicle controls during form submission, preventing invalid integer submits and other starship ability serialization conflicts.
- Starship ability score editing no longer accumulates repeated drift when toggling **EDIT -> PLAY**; base values persist correctly, active effects are no longer baked back into the actor by the toggle path, and **DEX/WIS/CON** no longer step upward or downward on each mode change.
- Starship ability checks and saving throws now roll through a starship-safe prompt path, include the correct ability modifier and bonuses, and avoid the dnd5e `mergeObject` crash seen on vehicle-backed starships.
- Starship Cargo filtering no longer walks broad dnd5e config objects, avoiding deprecated `CONFIG.DND5E.spellPreparationModes` / `spellcastingTypes` compatibility warnings.

### Migration

- No new persisted schema migration is required for the 1.3.3 starship sheet work. Existing vehicle-backed starships continue through the current `legacyStarshipActor` normalization path, while new ability edits are sanitized and mirrored to the legacy starship flag during actor updates.

### [1.3.2] - 2026-04-17

### Added

- Actor creation option to make a **Starship** as a **vehicle** actor with SW5E starship identity and seeded `legacyStarshipActor` data so new hulls open cleanly on the starship sheet workflow.
- Chassis **Install Modification** browser: subdued **informational hint** line (template + styling) for legacy pack metadata, low-confidence inference, missing slot-role / tool–DC notes, etc., separate from the **Warning** badge.
- **Cybernetic Augmentations:** Actor-level implant data and validation; inline section and **manager** on eligible character/NPC sheets with **install/remove**, installed list, **derived** and **effective** side effects, **GM overrides**, body-slot and capacity checks; routing via **Custom Label** `Cybernetic Augmentation` and native `flags.sw5e.augmentation`; routed items **excluded** from the chassis modification browser; **clickable** installed names when the source item resolves (with snapshot preview fallback when available).
- **Droid Customizations:** Actor-level customization data with **motor slots** (including **upgrades** toward a maximum of 6), **parts/protocol** limits, validation, inline sheet summary, and **manager** for droid-class species; routing via **Custom Label** `Droid Customization` and native `flags.sw5e.droidCustomization`; **species-only** separation from cybernetic augmentations; routed items **excluded** from the chassis browser and from the cybernetic picker; **clickable** installed names when the source item resolves.

### Changed

- **Cybernetic Augmentations** and **Droid Customizations** manager windows (ApplicationV2): fixed window height with **scrollable** inner body and **dark-themed** shell consistent with the augmentations UX.
- Starship skill **inline configure (cog)**: Save uses DialogV2’s `submit(result, dialog)` contract and reads **Ability** and **Check bonus** from the dialog form (`FormData` / `dialog.form`). **Proficiency level** was removed from the cog UI and save path so it no longer overwrites persisted skill tier (`skill.value`); existing stored tiers remain for roll math.
- Starship **skill list / modifiers**: per-skill **ability** from saved data is preferred over `CONFIG.DND5E.starshipSkills` defaults; proficiency **multiplier** uses tier numbers **0**, **0.5**, **1–5** (dnd5e 5.2 `proficiencyLevels` are labels without `.mult`); proficiency tier **hover** text localizes CONFIG string entries; merged **vehicle proficiency** for display prefers `actor.system.attributes.prof` when present.
- Starship **legacy skill merge** on vehicle actors: flag-backed `skills` are not clobbered by prepared or empty `actor.system.skills`.
- Chassis **Install Modification** browser: **Valid / Warning / Blocked** row tier for **Modifications compendium** candidates is driven by **significant** validation issues only (rarity + placement policy unchanged). Informational codes such as legacy pack adaptation, low-confidence inference, and install-DC notes no longer force a **Warning** badge by themselves; **Warning** text on the row shows those significant issues only. **Strict / guided / freeform** behavior and source rules (**Modifications** pack + explicit world `flags.sw5e.chassisMod`) are unchanged.
- Chassis install **confirm** dialog: **Confirm install** / **Install anyway** button callbacks **return `true`** after commit so DialogV2 closes reliably.

### Fixed

- Starship skill **rolls** apply **proficiency bonus × skill tier** using the **rolling user’s** assigned **character** when that actor is on this ship’s **deployment** roster (pilot, active station, crew, or passenger). If the roller has no assigned character or is not deployed, the proficiency term is **zero** (vehicles are not treated as carrying their own PB for this path). Roll configuration preview and `@prof` substitution in roll data use the same deployed character bonus.
- Chassis **Install Modification** workflow: **Continue** reads the user’s choice from DialogV2’s real form (**`button.form`**, with fallbacks), uses **`RadioNodeList` / named form fields** for the pick, and maps the UUID through a stable **row map** so the selected browser row (including **effective compendium metadata** for install and snapshot) matches commit-time validation. **Empty selection**, **missing form**, and **orphan radio values** surface clear notifications instead of failing silently.

### [1.3.1] - 2026-04-09

### Added

- **Crew management UI** on the **SotG** (Song of the Galaxy) tab for vehicle starships.
- **SotG sidebar** readouts for **hull / shield dice**, **power routing**, and **mod slot** usage.
- Beta testing checklist documentation and a **README** link (starship / beta coverage).

### Changed

- Removed dead **character-backed** starship paths in favor of the vehicle starship workflow.
- **Power routing** summary text aligned between the **sidebar** and the **Overview** card.
- `starship-character.mjs` cleanup and hardening from review feedback.

### Fixed

- Starship **vehicle movement** type no longer displays as **air** when it should be **space**.
- **Edit mode** no longer resets the active sheet tab from **SotG** to **Cargo** after toggling.

### [1.3.0] - 2026-04-03

### Added

- Optional Star Wars currencies with GM-managed enablement, custom exchange rates, and exchange-rate tooltips integrated into actor wallets and item price denomination selectors.
- Baked-in Heretic's Guide to the Galaxy species compendiums, published as dedicated `HGTTG Species` and `HGTTG Species Features` packs with migrated artwork and V13 / `dnd5e` 5.2.5-compatible data.

### Changed

- Currency support now follows the dnd5e multi-denomination workflow more closely, including wallet normalization for existing actors and better compatibility with convert and transfer actions.
- The SW currency configuration app now uses the module namespace correctly, appears under `SW5E` in settings, and supports a bounded scrollable layout.
- Legacy HGTTG species are now separated from the main `Species` compendium instead of being merged into the core species roster.
- Repository line-ending rules are now pinned with `.gitattributes` so generated compendium source files behave consistently across Windows and non-Windows development environments.
- Vehicle-backed starships are now the authoritative SW5E runtime path, with legacy and character-backed starship data normalized into the vehicle sheet workflow during migration and pack conversion.
- Starship sheet navigation now presents `SotG` and `SotG Features` ahead of the stock tabs, while hiding the stock `Features` tab on SW5E starship sheets so the remaining tabs can use the full width.

### Fixed

- Force and Tech point editing on character and NPC sheets, including current-point save behavior, post-bonus max handling, repeated save drift, and edit access from the cog-only sheet control.
- The redundant Power Point Controls panel on actor sheets has been removed.
- Currency fields now render correctly on the Inventory tab for enabled denominations, and tooltip text no longer shows unresolved placeholders.
- Legacy image migration no longer replaces actor and vehicle avatars with the loot bag icon, and affected worlds are repaired during migration.
- Stale dnd5e image references in migrated data and compendium content no longer cause repeated missing-image errors.
- Starship compendium builds now preserve vehicle-backed system data such as `details.type`, and migrated starships retain their SW5E movement, travel, crew, and routing data more consistently.

### [1.2.9] - 2026-03-13

### Added

- Local development and contributor documentation, including install instructions and a plain-English change request template.
- A guided legacy world conversion tool for migrating older SW5E worlds into the module workflow.
- Vehicle-backed starship sheets with custom `SW5E` and `Features` tabs, starship skill rolls, travel and hyperdrive displays, crew-aware summaries, and starship item quick actions.

### Changed

- Starship movement now uses a derived runtime for flying speed, turning speed, travel pace, hyperdrive, crew state, and power-routing effects.
- Force and Tech point sheet support has been expanded to better match the dnd5e sheet workflow across character and NPC use cases.
- Compendium and migration handling has been hardened for legacy SW5E data and newer dnd5e data expectations.

### Fixed

- Foundry V13 and dnd5e 5.2.5 compatibility issues across starship sheets, roll dialogs, migration, item activity normalization, and deprecated roll/application APIs.
- Multiple starship sheet issues affecting warnings dialogs, tab visibility, sidebar summaries, skill rolls, and ship weapon interactions.
- Powercasting sheet display issues, medpac syntax/runtime problems, and reload-related item workflow regressions.

### [1.2.8] - 2025-12-14

### Fixed

- Weapon Templates on Attacks.
- Powercasting Cards on Sheets.
- DnD5e 5.2 Conflict/Incompatibility.

### [1.2.7] - 2025-11-21

### Added

- Unify art style for images of conditions.

### Fixed

- Tool Proficiencies on Character Sheet.
- Enhanced property on Weapons and Equipment.
- Image rendering of icon for damage type of energy, ion, kinetic, etc.

### [1.2.6] - 2025-10-31

### Added

- Conditions now have descriptions and images.

### Fixed

- Powercasting Bars on Character Sheet.
- Classes now have additional labels within their details to specify Powercasting and Maneuver progression.
- Equipments and Weapons now have specific configuration labels for their special Properties.

### [1.2.5] - 2025-03-03

### Changed

- Module is now compatible with and requires dnd5e 4.3.x.

### [1.2.4] - 2025-02-12

### Added

- Consumable type and subtypes for explosives.

### Changed

- Compendium updates.

### [1.2.3] - 2025-02-09

### Added

- Backgrounds now have advancements granting their skill and language proficiencies.

### Changed

- Compendium Updates.

### [1.2.2] - 2024-12-05

### Added

- Force/Tech Points will now be displayed as bars bellow hit points.

### Changed

- Compendium Updates.

### Fixed

- Dropping powers on powercasters now properly set them to 'powercasting' preparation.
- Power 'properties' are no longer automatically added on opening their sheet.

### [1.2.1] - 2024-11-27

### Changed

- Compendium Updates.

### Fixed

- The UI for editing numeric item properties should once again work.

### Removed

- Reload system temporarily removed.


### [1.2.0] - 2024-11-26

### Added

- Compatibility with dnd5e 4.1.0.

### Fixed

- Superiority progression selectors will no longer show up as 'nulldnull dice' when not available.

### [1.1.0] - 2024-09-13

### Added

- Support for Maneuvers and Superiority 'casting'.

### Fixed

- Compendium Powers now have their resource consumption set to use the correct amount of power points.
- Powercasting and Superiority progression selectors will now be properly disabled on non editable class sheets (unowned or on locked compendia).

### [1.0.0] - 2024-08-29

### Added

- Compendium Powers now have their resource consumption set to use power points.
- Migration.

### Changed

- Module name changed from `sw5e-module-test` to `sw5e`.
- Github repository ownership changed to the `sw5e-foundry` organization.

### Fixed

- Adde missing localization for Power and Shield dice.
- Powerbook tab should properly populate with sections for available powercasting levels.

### [0.18] - 2024-08-23

### Added

- Item IDs for specific proficiencies and base items.

### Fixed

- Compendium item advancements should now use the correct ids for tool and blaster proficiencies.
- Compendium weapons should no longer have wrong properties due to their descriptions.

### [0.17] - 2024-08-13

### Added

- Reload Property automation.
- Very minor rapid/burst automation (when the item action is set to 'saving throw', the base ammo cost is set to the rapid/burst value).

### Fixed

- Compendium items should now have the correct ids on the advancements.
- Compendium species should no longer have active effects that change proficiencies, senses, movement, or any other traits handled by the species item and advancements.
- Compendium classes and archetypes should have the proper powercasting progression.

### [0.16] - 2024-08-01

### Fixed

- Compendium Packs should now actually be included in the release.

### [0.15] - 2024-07-30

### Added

- Compendium Packs - This is highly experimental and untested, the majority of the items are untested.

### Fixed

- NPC sheets and unowned powers should no longer fail to open.

### [0.14] - 2024-07-29

### Changed

- Force/Tech Powers now use the proper ability scores and respect max power level.

### [0.13] - 2024-07-24

#### Added

- Powercasting

### [0.1] - 2024-07-22

#### Added

- Localization overrides (I.E: Spell -> Power, Subclass -> Archetype, Race -> Species...)
- Skills (lore, piloting, tech)
- Weapon types (blaster, lightweapon, vibroweapon)
- Tool types (specialist's kits)
- Creature types (droid, force)
- Equipment types (wristpad, focus generator, starship armor, starship equipments)
- Ammunition types (power cell, cartridge...)
- Feature types (invocations, customization options, deployments...)
- Item properties (auto, burst, keen...)
- Galactic Credits
- Damage types (ernegy, ion, kinetic)
- Higher proficiency levels (only display, no automation)
- Conditions (corroded, ignited, shocked, slowed...)
- Languages
- Character flags (Maneuver Critical Threshold, Force/Tech Power discount, Supreme XYZ, Encumbrance Multiplier) (only display, no automation)
- Source Books (PHB, SnV, WH...)
- Numeric Item Properties can have their values set correctly
- Keen property automated
