---
topic: documents-and-data-models
inspected: { foundry: "14.371", dnd5e: "6.1.2 (release-6.1.2, 75750bf1b8bd)" }
declared: { foundry: "14.371 min / 14.371 verified", dnd5e: "6.1.2" }
docs_generation: v14
last_verified: 2026-12-17
sources:
  - local Foundry 14.371 common/abstract/data.mjs, common/data/fields.mjs, common/documents/actor-delta.mjs, client/documents/actor-delta.mjs
  - https://foundryvtt.com/api/v14/classes/foundry.abstract.DataModel.html (read 2026-12-17)
  - https://foundryvtt.com/api/v14/classes/foundry.documents.ActorDelta.html (read 2026-12-17)
  - https://github.com/foundryvtt/dnd5e/tree/release-6.1.2/module/data
---

# Documents, data models and ActorDelta

## Summary

- Source data, prepared data, flags, sheet context and transient state are different things. Persistence rules are in [`FOUNDRY_DEVELOPMENT.md` §4](../process/FOUNDRY_DEVELOPMENT.md#4-documents-schemas-and-persistence). This page covers the upstream mechanics behind them.
- In V14, `migrateData` runs **during data cleaning** every time a model is constructed from source, not only during a world migration. It must be idempotent, cheap and side-effect free, and it must return the source object.
- An unlinked token's actor is a **synthetic actor**: base actor data with the token's `ActorDelta` merged on top. Writes to it go to the delta, and the delta stores overrides only.
- SW5e extends dnd5e schemas by wrapping their static `defineSchema` ([inventory](api-surface-and-libwrapper.md#documents-and-data-models)). It adds one custom item type, `sw5e-module.maneuver`, and keeps legacy starship values in `flags.sw5e` (see [`developer-guide.md`](../developer-guide.md)).

## Native behaviour

<a id="datamodel-construction"></a>
### DataModel construction (`SOURCE@foundry-14.371`, `common/abstract/data.mjs`)

1. The constructor (`:45`) calls `_initializeSource` (`:69`), seals `_source` (`:73`), calls `_configure` (`:76`), then `validate` (`:79`), then `_initialize` (`:84`).
2. `_initializeSource` (`:295`, `@protected`) calls `cleanData` with `migrate: true`, `prune: true` and `model: true` unless `options.clean === false`. It then returns `shimData(data)` (`:308`).
3. Inside cleaning, every field runs `_migrate` when `options.migrate` is set (`common/data/fields.mjs:235`).
   - `DataModelSchemaField._migrate` calls the embedded model's `migrateDataSafe` (`fields.mjs:2905`).
   - `TypeDataField._migrate` calls the system type model's `migrateDataSafe` for the document's type (`fields.mjs:4456`).
4. `migrateDataSafe` (`:906`) wraps `migrateData` in try/catch. A failure is **logged as a warning and the unmigrated source is kept**, so a broken `migrateData` does not stop the document from loading.
5. `shimData` (`:939`) adds backwards-compatible accessors on top of current-schema data. It does not migrate.

`DOCS@v14` (DataModel page, read 2026-12-17): `migrateData`, `migrateDataSafe`, `shimData` and `cleanData` are documented static methods, and `_initializeSource` is documented as protected.

### System data (`SOURCE@dnd5e-6.1.2`)

dnd5e registers a data model per document subtype. Item and actor models are exported under `dnd5e.dataModels.item.*` and `dnd5e.dataModels.actor.*`. The shared bases are under `dnd5e.dataModels.abstract.*`, for example `ActorDataModel` (`module/data/abstract/_module.mjs:2`). Templates are combined through `.mixin(...)`. For example, `CommonTemplate extends ActorDataModel.mixin(CurrencyTemplate)` (`module/data/actor/templates/common.mjs:24`), and `VehicleData`, `CreatureTemplate` → `CharacterData`/`NPCData` build on it. Wrapping a template's prototype therefore affects every model that inherits from it, and only those.

<a id="actordelta"></a>
### ActorDelta and synthetic actors (`SOURCE@foundry-14.371`)

- `BaseActorDelta.applyDelta(delta, baseActor)` (`common/documents/actor-delta.mjs:92`, static, listed in `DOCS@v14`) works as follows:
  - It returns the base actor unchanged when the token is linked.
  - Otherwise it merges `delta.toObject()` over `baseActor.toObject()` and builds a new actor instance whose parent is the token.
- Embedded collections are merged record by record (`:118`–`:145`):
  - A delta record replaces the base record with the same `_id`.
  - A delta record flagged `_tombstone` hides the base record.
  - Base records that are not in the delta are kept.
- `ActorDelta.migrateData` delegates to `BaseActor.migrateData` (`:151`), so actor migrations also run on delta data.
- `updateSource` routes embedded changes through `_prepareDeltaUpdate` (`:177`; that helper is `@internal`).
- Client side (`client/documents/actor-delta.mjs`): `_createSyntheticActor` (`:131`), `updateSyntheticActor` (`:143`), `restore` (`:155`).

## SW5e integration

| Concern | Where | Notes |
| --- | --- | --- |
| Schema extensions | `patch/dataModels.mjs:196`–`259` | wraps `defineSchema` of creature, NPC, class, subclass, tool, weapon and equipment models; wraps `Item5e#_initializeSource`; merges `dataModels.item.config` into `CONFIG.Item.dataModels` |
| Custom type | `scripts/data/item/maneuver.mjs:67` (`ManeuverData`), declared in `module.json` `documentTypes` | implements dnd5e's static `_migrateData` hook (`maneuver.mjs:126`). dnd5e's `SystemDataModel.migrateData` calls `_migrateData` and then returns `super.migrateData(source)` (`SOURCE@dnd5e-6.1.2` `module/data/abstract/system-data-model.mjs:241`), so the v14 return-value deprecation does not reach this hook |
| Prepared starship data | `patch/starship-prepare.mjs` | derived from `flags.sw5e`; see [`developer-guide.md`](../developer-guide.md) |
| Unlinked token writes in migration | `scripts/migration-actor-delta.mjs` (`buildUnlinkedTokenDeltaWrite`, `:262`) | starts from the stored delta, never from a diff of the synthetic actor, and deletes removed fields with Foundry's forced-deletion operator; see [migrations](migrations.md) |

## Prefer native when… / custom justified when…

- **Prefer native:** add fields by extending the schema the system already owns, and do one-time shape changes in that model's `migrateData`. Use `flags.<module>` only for data the system schema cannot represent.
- **Custom is justified when** a value must survive a dnd5e schema change that would prune it. Pruning applies because `cleanData` prunes fields that are not in the schema.
- **Never** do async work, document updates or reads of other documents inside `migrateData`, `cleanData` or preparation. A plain-data, idempotent transform is the only safe shape (`INFERRED` from the construction path above).

## Version notes

- V14 deprecations that affect this area are in [breaking-changes](breaking-changes.md#foundry-v14), including a `migrateData` that returns `undefined` and the removed `_initializationOrder` generator.
- V11–V13: not source-inspected. The V10 API migration guide introduced `DataModel.migrateData`/`shimData` (`DOCS@v10` index at https://foundryvtt.com/article/migration/, read 2026-12-17). This is a reference for reading old data, not a compatibility claim.

## Open questions

- `UNVERIFIED`: whether SW5e's `defineSchema` additions are pruned when a world is opened with SW5e disabled. If they are, reopening with SW5e loses those fields. Verify on a disposable copy only, with authorization.
- `UNVERIFIED`: the cost of `_migrate` on large legacy compendiums in 14.371. No measurement is recorded.
