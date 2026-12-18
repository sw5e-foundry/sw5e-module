---
name: foundry-platform
description: Use before relying on Foundry VTT or dnd5e behaviour in this repository, for example when touching libWrapper targets, Hooks, CONFIG, data models or schemas (defineSchema, migrateData, flags), ActorDelta or unlinked tokens, Active Effects, ApplicationV2 sheets, settings, compendiums, migrations, legacy sw5e world data, or when moving to a new Foundry build or dnd5e release. Routes to the cited reference in docs/platform/; holds no knowledge itself.
---

# Foundry platform reference (router)

The knowledge lives in `docs/platform/`, so Cursor, ChatGPT and human contributors read the same content. This skill only says how to use it.

1. Read `docs/platform/README.md`. Pick the one or two pages whose "Read when…" row matches the task. Don't load the whole directory.
2. Respect the evidence classes:
   - `SOURCE@<exact>` and `RUNTIME@<exact>` hold only for the version they name.
   - `DECLARED` and `LOCAL-ALLOWANCE` are manifest facts, not behaviour.
   - `INFERRED` and `UNVERIFIED` are not evidence.
3. Before acting on a claim, compare its version with what is installed:
   - Foundry: `resources/app/package.json`
   - dnd5e: `Data/systems/dnd5e/system.json` (paths in `CLAUDE.md`)

   If they differ, re-check the cited upstream source.
4. If a page is missing, stale or silent on the question, verify against installed or tagged upstream source. Never answer from memory. Then propose a page update in the TEMPLATE format and leave `last_verified` alone unless the page's claims were rechecked.
5. An underscore prefix does not make a member private. Use the upstream JSDoc marker or the official docs.
6. `docs/process/` governs, and these pages authorize nothing. Authorization rules in `CLAUDE.md` still apply.
