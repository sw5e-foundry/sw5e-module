# Foundry 14 / 1.4.3 → 2.x migration gates

Status: **Awaiting Foundry**. No gate on this page is closed. Offline tests (`utils/test-migration-*.mjs` and similar) do **not** close these gates. Do not record Pass results without a live Foundry run.

**1.x source:** SW5e **1.4.3** (Foundry 13 / dnd5e 5.2.5). Copy the world; never migrate production in place.

**Module stamp check (offline, not a Foundry Pass):** `module.json` `flags.needsMigrationVersion` is **2.0.0**, which is greater than the 1.4.3 world stamp **1.3.6**, so GM `ready` will run `migrateWorld` on a copied 1.4.3 world.

## Phase 1 — Foundry v14 (copy of a 1.4.3 world, GM user)

- [ ] Gate 1 — World loads after Foundry 14 upgrade (before or with dnd5e 6 — record which). — Awaiting Foundry
- [ ] Gate 2 — dnd5e system migration completes; SW5e barrier then `migrateWorld` completes and stamps `moduleMigrationVersion`. — Awaiting Foundry
- [ ] Gate 3 — Advancements and activities still on class/subclass/feat items. — Awaiting Foundry
- [ ] Gate 4 — Portraits, prototype tokens, and scene tokens remain. — Awaiting Foundry
- [ ] Gate 5 — Starships remain vehicles with Hull/Shields; Auto-Thrusters not duplicated. — Awaiting Foundry
- [ ] Gate 6 — Maneuvers still `sw5e-module.maneuver`; no `_stats.systemId: "sw5e"` left on migrated docs. — Awaiting Foundry

## Phase 2 — Foundry 14.368 + dnd5e 6.0.3 smoke

Run on a migrated 1.4.3 copy **and** a clean 2.x world.

- [ ] Gate P2-1 — No unverified-package warning for 14.368 / 6.0.3 after metadata lands. — Awaiting Foundry
- [ ] Gate P2-2 — Character / NPC / vehicle / starship sheets, Activities, chat cards, token bars. — Awaiting Foundry
- [ ] Gate P2-3 — Starship Role movement AEs still `system.attributes.movement.speeds.space|turn`. — Awaiting Foundry
- [ ] Gate P2-4 — Minimum path still loads: Foundry **14.367** + dnd5e **6.0.0**. — Awaiting Foundry
- [ ] Gate P2-5 — World-owned packs migrate; **module** packs are rebuild/reimport, not rewritten in user Data. — Awaiting Foundry

---

## Addendum — 2026-11-24 — SW5e world migration deferred on dnd5e 6.1.1

### Reason

On Foundry 14.367 or later with dnd5e exactly 6.1.1, the SW5e world migration is deferred. It does not run at GM startup or from Migration Tools, writes nothing, and does not stamp `moduleMigrationVersion`. dnd5e is pinned to exactly 6.1.1, so this applies to every supported install of the current line. See the 2026-11-24 addendum in `CHANGELOG.md` for the cause and the full list of what is not applied.

### Supersedes

The “Module stamp check” sentence above says GM `ready` will run `migrateWorld` on a copied 1.4.3 world. On dnd5e 6.1.1 that is no longer true: `ready` reports the migration as deferred instead.

The superseded content above is retained as historical evidence and must not be deleted.

### Validation impact

No gate above is closed, removed, or renumbered by this addendum. While the deferral is in place:

- **Gate 2** cannot pass on dnd5e 6.1.1. `migrateWorld` does not complete and does not stamp.
- **Gate 5** (Auto-Thrusters not duplicated) and **Gate 6** (no `_stats.systemId: "sw5e"` left) depend on migration steps that do not run. A world that already has that legacy data keeps it.
- **Gate P2-5** (world-owned packs migrate) cannot pass. SW5e does not touch world packs.
- **Gates 1, 3, 4** and **P2-1 to P2-4** can still be observed, but any result describes a world that SW5e has not migrated. Do not record them as a completed 1.4.3 → 2.x upgrade.

### New gates (deferral)

- [ ] Gate D-1 — Fresh dnd5e 6.1.1 world: a ship imported from the module pack renders, shows Hull/Shields and space/turn movement, and accepts an unlinked token update, with the SW5e migration never running. — Awaiting Foundry
- [ ] Gate D-2 — Copied legacy world: two GM loads and one attempted manual run cause no SW5e migration writes and leave `moduleMigrationVersion` unchanged. — Awaiting Foundry

### Status

Implemented offline (`utils/test-migration-deferral.mjs`). Awaiting Foundry.

---

## Addendum — 2026-11-30 — isolated 14.370 / 1.4.4 evidence

### Reason

An isolated Foundry **14.370** / dnd5e **6.1.1** build, with the deferral removed only in that copy, ran the corrected migration on a world created with the published SW5E **1.4.4** package. The package manifest version was **1.4.4**. The world’s actual starting stamp was **1.4.4**. GM startup and the real Repair and Force Migration button both completed. Overrides and an NPC deletion tombstone survived, and the load after the successful startup did no further SW5E migration.

### Supersedes

Nothing in the gate lists above. This is a different baseline and a build that does not match the prerelease.

The deferred-shipping content above is retained as historical evidence and must not be deleted.

### Revised decision or behavior

The checkout that would be shipped still defers automatic and manual SW5E world migration on Foundry 14.367+ with dnd5e exactly 6.1.1. The isolated 14.370 run does not close Gates 1–6, P2-1–P2-5, D-1, or D-2. It is not a verified 1.4.3 upgrade, not Foundry 14.371 coverage, and not a smoke test of a built prerelease package.

### Validation impact

No gate above is checked, closed, removed, or renumbered. Those gates remain Awaiting Foundry while the prerelease defers migration.

### Status

Isolated 14.370 / 1.4.4 evidence recorded. Shipping gates unchanged.

---

## Addendum — 2026-11-30 — packaged 1.4.4 proof passed; deferral lifted in the checkout

### Reason

The release-workflow package `2.0.0-prerelease.1` (ZIP SHA256 `DE3C1397099B745B7E12C211E923C298C870C1A2624662FB5B648618E1A75A8D`) passed on Foundry **14.370** / dnd5e **6.1.1** using untouched published SW5E **1.4.4** restores. Startup used the unmodified ZIP. The manual test used a second installation of that same ZIP; only its ready-hook migration call was suppressed, and the world was still at stamp **1.4.4** with the original token deltas immediately before Repair and Force Migration. Both runs completed with 0 document failures, preserved the custom hull pin, the sibling name, and the NPC tombstone, and the startup world's next GM load did not migrate again.

The inherited HP bonus check used `tempmax`, because this vehicle cannot store `hp.bonuses.overall`. The custom token's effective bonus followed the base actor after reload, and the stored hull value and max stayed pinned. The delta writer was not changed.

### Supersedes

The 2026-11-30 addendum above says the checkout still defers migration and that a built prerelease package had not been smoke-tested. The checkout no longer defers, and this package proof is that smoke test.

The superseded content above is retained as historical evidence and must not be deleted.

### Revised decision or behavior

Back up the world and test this prerelease on a copy first. The tested path is published SW5E **1.4.4** to this prerelease on Foundry **14.370** with dnd5e exactly **6.1.1**. This is not Foundry **14.371** coverage and not a verified direct upgrade from published SW5E **1.4.3**.

### Validation impact

No gate above is checked, closed, removed, or renumbered. Gates 1–6, P2-1–P2-5, D-1, and D-2 remain Awaiting Foundry. Gate D-2 described the deferred manual action; that description is historical. This package proof does not mark it passed.

### Status

Package proof passed on Foundry 14.370 / dnd5e 6.1.1 / SW5E 1.4.4. Gates unchanged.
