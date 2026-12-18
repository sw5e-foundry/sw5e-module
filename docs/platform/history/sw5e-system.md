---
topic: history-sw5e-system
inspected: { sw5e-system: "c79c8dbebe76 (manifest 2.4.1.2.8.0) and b319e59fb8ad (manifest 3.2.1.2.9.0)" }
declared: { foundry: "n/a (standalone system)", dnd5e: "n/a (standalone system)" }
docs_generation: v11, v12
last_verified: 2026-12-17
sources:
  - https://github.com/sw5e-foundry/sw5e at c79c8dbebe76 and b319e59fb8ad (static/system.json, static/template.json, module/migration.mjs, module/config.mjs, module/data, module/documents/advancement)
---

# History: the standalone SW5e system (`sw5e-foundry/sw5e`)

> **Migration-source reference.** This page documents what old worlds contain. It is not a runtime-compatibility claim. dnd5e schemas do **not** describe this data.
>
> **Not supported (policy, 2026-12-18).** Converting a world created under this standalone system into dnd5e plus SW5e is `NOT SUPPORTED (policy)` and is outside the current migration scope ([matrix → support scope](../migration-compatibility-matrix.md#support-scope); [gap G-01](../migration-coverage-gaps.md#scope-exclusions)). This page is kept as reference for a possible future, independently planned conversion utility.

Read this when a world was created with the standalone `sw5e` **system**, not with dnd5e plus this module. Version and tag caveats are in [version-matrix](../version-matrix.md#legacy-sw5e-standalone-system-sw5e-foundrysw5e). Every claim below is `SOURCE@sw5e-system-<sha>` for the commit named.

## Identity and versions

| Commit | Manifest version | Core (min / verified) | `needsMigrationVersion` | `compatibleMigrationVersion` |
| --- | --- | --- | --- | --- |
| `c79c8dbebe76` (2024-01-03; latest **stable** release `2.4.1.2.8.0`) | 2.4.1.2.8.0 | 10.303 / 11 | 2.4.0 | 0.8 |
| `b319e59fb8ad` (2025-09-05; tag `v2.4.1.2.8.1`, beta) | 3.2.1.2.9.0 | 11.315 / 12 | 3.1.0 | 0.8 |

- `static/system.json` `id` is `sw5e` at both commits. A world built on it has `system: "sw5e"` in `world.json`. That is a different system from dnd5e, so dnd5e's and SW5e-module's ready-hook migrations never run in such a world. See [the matrix](../migration-compatibility-matrix.md#lineage-a-standalone-sw5e-system).
- **Migration stamp:**
  - read: setting `sw5e.systemMigrationVersion`, falling back to `game.world.flags.sw5e.version` (`module/migration.mjs:10` at both commits);
  - written: when an unstamped world is empty (`:13`), and at the end of `migrateWorld` (`:144` at `c79c8dbebe76`, `:182` at `b319e59fb8ad`).

  The predicate has the same shape as dnd5e's ([migrations](../migrations.md#dnd5e-world-migration-trigger)).
- **Namespace overlap:** the SW5e **module** used the same `sw5e` namespace for its stamp `sw5e.moduleMigrationVersion` in releases 1.0.0–1.2.9 ([sw5e-module](sw5e-module.md); 1.2.9 kept the `sw5e` settings namespace under the new `sw5e-module` ID, corrected 2026-12-18). The keys differ (`systemMigrationVersion` vs `moduleMigrationVersion`), so the two stamps cannot collide, but a setting under `sw5e` does not by itself identify its writer.

## Data shapes

- **Actor types** (`static/template.json`, both commits): `character`, `npc`, `starship`, `vehicle`, `group`.
- **Item types:**
  - the dnd5e-like `weapon`, `equipment`, `consumable`, `tool`, `loot`, `background`, `class`, `feat`, `backpack`;
  - the SW5e-specific `species`, `archetype`, `power`, `classfeature`, `fightingmastery`, `fightingstyle`, `lightsaberform`, `maneuver`, `modification`, `deployment`, `deploymentfeature`, `venture`, `starship`, `starshipsize`, `starshipaction`, `starshipfeature`, `starshipmod`;
  - `container` was added between `c79c8dbebe76` and `b319e59fb8ad`. Every other type is in both lists.
- **Typed data models** at `b319e59fb8ad` exist only for part of these (`module/data/item/_module.mjs:51`–`68`): archetype, background, container, class, consumable, deployment, equipment, feat, loot, modification, maneuver, power, tool, species, starshipmod, starshipsize, weapon. The other types rely on `template.json`.
- **Advancement types:** `b319e59fb8ad` registers its own `HullPoints` and `ShieldPoints` advancements (`module/config.mjs:6462`–`6467`; classes in `module/documents/advancement/hull-points.mjs`, `shield-points.mjs`). dnd5e 6.1.2 and the current module do not register them ([dnd5e-activities-advancement](../dnd5e-activities-advancement.md#unregistered-advancement-types)). SW5e-module pack source still contains such entries (gap [G-06](../migration-coverage-gaps.md)).
- **Version-gated steps** in its own migration (`b319e59fb8ad`): duplicate-effect cleanup for documents older than 3.0.3 (`module/migration.mjs:65`, `:218`); actor steps gated on `_stats.systemVersion` older than 3.1.0 (`:410`); a compendium-configuration rewrite (`:278`–`285`).
- **Base lineage:** each release is assumed to be built on its own dnd5e line (`INFERRED`, see [version-matrix](../version-matrix.md#version-number-scheme-inferred)). Shared field names may match historical dnd5e. SW5e-specific fields must be read from this source at the matching commit.

## Not researched

- Releases older than `c79c8dbebe76`, and the commits between the two above.
- The full data shape of template-only types. A field-level comparison with what `scripts/migration.mjs` reads is not planned in the current scope. It belongs to any future conversion-utility plan (scope exclusion [G-01](../migration-coverage-gaps.md#scope-exclusions)).
