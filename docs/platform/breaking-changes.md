---
topic: breaking-changes
inspected: { foundry: "14.371", dnd5e: "6.1.2; tag listings of 3.3.1, 4.0.0, 4.4.4, 5.0.0, 5.3.3, 6.0.0" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - local Foundry 14.371 common/abstract/data.mjs, common/data/fields.mjs
  - https://github.com/foundryvtt/dnd5e tags release-3.3.1 … release-6.1.2 (git ls-tree, system.json)
  - https://github.com/foundryvtt/dnd5e/releases/tag/release-6.0.0 (release notes, read 2026-12-17)
  - local Foundry 14.371 common/documents/active-effect.mjs, common/constants.mjs (F14-4)
  - https://foundryvtt.com/releases/14.371 (release notes, read 2026-12-17; F14-5)
---

# Breaking changes and deprecations

Each break or deprecation has exactly one entry here, with its SW5e impact. Topic pages link to the entry and do not restate it. Version mappings are in [version-matrix](version-matrix.md). Entries for versions SW5e no longer targets are a reference for reading old data and code, **not a compatibility claim**.

How to add an entry: give the version or versions, the evidence class and citation, what changed, the SW5e impact (a file, or "none found" with the search used), and the action taken or still open.

<a id="foundry-v14"></a>
## Foundry V14

| ID | Change | Evidence | SW5e impact |
| --- | --- | --- | --- |
| F14-1 | A `migrateData` implementation that returns `undefined` is deprecated. When it happens, `TypeDataField._migrate` logs a compatibility warning (`since: 14, until: 16`) and uses the in-place-mutated value. | `SOURCE@foundry-14.371` `common/data/fields.mjs:4457`–`4461` | None found. SW5e's only data model, `ManeuverData`, implements dnd5e's `_migrateData` hook, and dnd5e's `SystemDataModel.migrateData` returns a value. See [documents-and-data-models](documents-and-data-models.md#sw5e-integration). The search was `migrateData` in `scripts/`. |
| F14-2 | `DataModel._initializationOrder` is no longer a static generator. The static form throws, and it must be called per instance. | `SOURCE@foundry-14.371` `common/abstract/data.mjs:961`–`966` (`@deprecated since v14`) | None found (search: `_initializationOrder` in `scripts/`). |
| F14-3 | Model migration runs inside `cleanData` through each field's `_migrate` (`options.migrate`). | `SOURCE@foundry-14.371` `common/data/fields.mjs:235` | Behavioural context, not a confirmed break: V13 was not source-inspected. Described in [documents-and-data-models](documents-and-data-models.md#datamodel-construction). |
| F14-4 | Active Effect changes moved from top-level `changes` to `system.changes`, and the numeric `mode` was replaced by a string `type`. Old data is converted by `BaseActiveEffect.migrateData` (`@deprecated since v14`), and reading `change.mode` warns. | `SOURCE@foundry-14.371` `common/documents/active-effect.mjs:136`–`186`, `:302`–`312`; `common/constants.mjs:107`, `:2369` | `scripts/space-station.mjs:115`–`134` still builds `changes: [{ mode: 2 }]`. It works through the deprecated shim. Open, potential concern; no code changed. See [active-effects](active-effects.md). |
| F14-5 | 14.371 disallows creating documents with `keepId: true` when that id already exists in the world or pack, and adds `Document.createOrReplaceDocuments`. It also prevents reassigning a `Setting` to a different key or user scope, and requires GM approval of script macros authored by players. | `DOCS@v14` [14.371 release notes](https://foundryvtt.com/releases/14.371) "Breaking Changes" (read 2026-12-17) | `scripts/migration.mjs` `upsertWorldDocument`/`upsertCompendiumDocument` (`:2138`–`2184`) call `create(..., { keepId: true })` whenever the id is absent **or** `replaceExisting` is `false`. `convertLegacyWorldPayload` defaults to `replaceExisting=false` (`:2267`), so a colliding id is now refused. What happened before 14.371 is `UNVERIFIED`, and so is the runtime effect. Open, potential concern; no code changed. This API serves only standalone-system conversion, which is out of the current scope: see the [support scope](migration-compatibility-matrix.md#support-scope) and gap G-04 in the [coverage-gap register](migration-coverage-gaps.md#other-gaps). The `Setting` change: no direct `Setting` document writes were found (search in `scripts/` for `settings.storage`, `getSetting(`, `Setting.create/update`, `"Setting"`), so no impact found. |

## dnd5e

| ID | Version | Change | Evidence | SW5e impact |
| --- | --- | --- | --- | --- |
| D4-1 | 4.0.0 | Activities introduced. `module/documents/activity/` exists at `release-4.0.0` and not at `release-3.3.1`. | `SOURCE@dnd5e-4.0.0` / `-3.3.1` (tag tree listing) | Legacy SW5e system data was built on dnd5e lines up to 3.2.1 (`INFERRED`, see [version-matrix](version-matrix.md#version-number-scheme-inferred)), so it predates activities. Conversion is handled by dnd5e's own migration and SW5e's. See [migrations](migrations.md). |
| D5-1 | 5.0.0 | `applications/actor/api/base-actor-sheet.mjs` (`BaseActorSheet`, ApplicationV2-based) first appears at `release-5.0.0` and is absent at `release-4.4.4`. | `SOURCE@dnd5e-5.0.0` / `-4.4.4` (tag tree listing) | Every actor-sheet wrapper in [api-surface](api-surface-and-libwrapper.md#applications-and-components) targets this generation of sheet. Before 5.0.0 the targets don't exist. |
| D6-1 | 6.0.0 | `needsMigrationVersion` raised to 6.0.0, and minimum core raised to 14.367. | `DECLARED` dnd5e `system.json` at `release-6.0.0` | dnd5e 6 runs its world migration before SW5e's for worlds last migrated by 5.x. The barrier predicate is unchanged; see [migrations](migrations.md#dnd5e-world-migration-trigger). |
| D6-2 | 6.0.0 | Chat usage changes: `getTargetDescriptors` deprecated in favour of `TargetsField.getDescriptors`; `UsageMessageData#item`/`#activity` getters removed; `Activity#shouldHideChatButton` receives the stored descriptor; `activateChatListeners`, `metadata.usage.chatCard` and `_usageChatContext` deprecated; `tooltipSubtitle` removed. | `DOCS@dnd5e-6.0.0` release notes "Breaking Changes" (read 2026-12-17) | No direct use found (search for those names in `scripts/`). `patch/medpac.mjs` wraps `UtilityActivity#onChatAction` ([api-surface](api-surface-and-libwrapper.md#documents-and-data-models)). It is unaffected by name, but chat-action behaviour should be checked at runtime (`UNVERIFIED`). |
| D6-3 | 6.0.0 | Advancement data migrated to use `name` and `img` like other document types (#5782). | `DOCS@dnd5e-6.0.0` release notes | Checked in Phase 2 (`SOURCE@dnd5e-6.1.2` `data/advancement/base-advancement.mjs:56`–`62`): the migration copies `title`→`name` and `icon`→`img` in memory, and the old getters warn until DnD5e 7.0. `patch/item-choice-advancement.mjs` and `patch/variantRules.mjs` do not read `title` or `icon` (searched). SW5e pack source still stores the old keys. Its packs are not migrated by dnd5e ([compendiums](compendiums.md)), so they load through the in-memory migration. See [dnd5e-activities-advancement](dnd5e-activities-advancement.md). |
| D6.1.2-1 | 6.1.1 → 6.1.2 | No change inside any wrapped member. | tag diff, see [api-surface](api-surface-and-libwrapper.md#version-scope) | None. |

## Not yet covered

- Foundry V11 → V12 → V13 API changes. The official API migration guides cover V10–V12 (https://foundryvtt.com/article/migration/, read 2026-12-17). V13 → V14 has no guide on that page. Add entries only when they touch SW5e or the legacy data it reads.
- dnd5e 4.x and 5.x release notes beyond the two entries above.
