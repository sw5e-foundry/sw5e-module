# SW5e Module — FoundryVTT Development Standards

**Status:** Accepted project standard; approved by the maintainer 2026-12-15.  
**Scope:** Platform-specific requirements supplementing ECC, not a replacement for ECC.

## 1. Version-aware integration

Before API-dependent work, establish the exact branch, commit, local changes, Foundry build, dnd5e version, libWrapper version, module artifact/checkout and affected world origin. Separate declared compatibility, current test targets, observed behavior and unverified combinations. Consult the [Developer Guide](../developer-guide.md) for a starting point, not an immutable authority.

Verify the actual integration contract against matching [Foundry API documentation](https://foundryvtt.com/api/), installed Foundry source where available, and [dnd5e source](https://github.com/foundryvtt/dnd5e) at the matching tag or commit. Use the actual installed dependency version. Never invent methods, hooks, schemas, file paths, lifecycle guarantees or test results. For upstream changes, identify affected extensions and data migrations before changing compatibility metadata. Verified contracts are recorded, with their exact versions and evidence, in the [platform reference](../platform/README.md); it is a reference and does not override this standard.

## 2. Ownership and extension boundaries

| Layer | Responsibility |
| --- | --- |
| Foundry core | Document persistence, applications, lifecycle, permissions, canvas, client/server coordination and packages |
| dnd5e | System schemas, preparation, Activities, rolls, advancement, resource handling and system UI |
| SW5e module | Star Wars rules, configuration, custom data, content, presentation and compatibility adaptations |
| Third-party modules | Their own documented capabilities; optional integrations must tolerate absence |
| World data | User-owned campaign content, not interchangeable with shipped source data |

Prefer existing native behavior, module utilities, configuration and documented registration APIs. Choose hooks/subclasses where their contracts fit; use cooperative libWrapper integration when narrower mechanisms cannot satisfy the requirement. Avoid wholesale upstream replacements, speculative adapters, duplicate persistent state and direct prototype reassignment. Document justified workarounds and their removal conditions. Do not modify upstream or unrelated modules as a shortcut.

## 3. Lifecycle, hooks and wrappers

Trace `scripts/module.mjs` and its actual registration sequence. Identify when settings, templates, data models, Activities, advancement, sheets and dependencies become available. Register one-time behavior once; clean up listeners and temporary resources. Do not use arbitrary delays to hide readiness problems. Keep early registration separate from world-wide operations.

For each hook, verify the event, arguments, cancellation/return contract, pre/post persistence or rendering timing, client delivery, async-await semantics and registration lifetime. Prevent duplicate listeners, recursive update loops, unhandled asynchronous failures and duplicate resource expenditure across clients.

For wrappers, verify target existence and registration timing, wrapper mode, invocation context, arguments, returned values/errors and sync/async semantics. Preserve the wrapped call chain and execute it only as intended. Check relevant module interoperability. Changes such as an upstream method becoming async require review of downstream ordering and consumers, not just name matching.

## 4. Documents, schemas and persistence

Distinguish persistent source, prepared/derived values, namespaced flags, sheet context and transient state. Inspect the actual model, preparation and serialization before changing a field; a displayed value is not necessarily the stored value. Use supported document and embedded-document operations for persistence. Do not edit raw world databases or bypass ownership checks.

- Schema fields, subtypes, defaults and flag namespaces are persistent contracts. Review model validation, import/export, legacy data, consumers and migration needs. Do not treat missing values as zero/false without verifying the rule.
- World actors/items, compendium documents, actor-owned embedded items and token-specific synthetic actors are different entities. Verify the target and parent context. Preserve ActorDelta semantics for unlinked tokens.
- Derived calculations must be repeatable, preserve source fields and not accumulate modifiers on preparation or rendering. Avoid persistent writes during ordinary preparation/rendering. Cache only with defined invalidation.
- Preserve document IDs, embedded IDs, pack IDs, UUIDs, advancement grants, journals, artwork and references unless an approved migration requires a change. Prefer stable identifiers to localized/user-editable names. Handle unresolved references explicitly; do not delete references because assets are missing.

## 5. Gameplay and presentation

Verify expected behavior against [SW5e rules](https://sw5e.com/) and approved module adaptations; do not infer rules from similarly named dnd5e mechanics. Reuse native Activity, roll, effect, resource and advancement workflows when suitable. Trace the full path from configuration/eligibility through execution, consumption, cancellation, effects, chat and persistence. Preserve intentionally shared dnd5e behavior.

| Area | Integration concerns |
| --- | --- |
| Force/techcasting | Known powers, point costs, discounts, bonuses, recovery, legal exceptions and cancellation |
| Maneuvers | Module-specific item type, superiority eligibility, dice/resources, consumption and recovery |
| Characters/NPCs | Classes, species, backgrounds, feats, advancements, importers, preparation and custom rules |
| Equipment | Weapons, armor, properties, ammunition/reload, enhanced items, attunement, consumables, Active Effects |
| Starships | Vehicle data, Hull/Shields, roles, movement, facing, initiative, launchers, resources, repair/damage, destruction saves, crew and deployments, chassis/modifications |
| Other adaptations | Augmentations, droid customizations, variant rules, currencies, special traits and space stations where implemented |

Check exact implemented behavior before assuming a feature exists. Preserve persisted identifiers when changing display terms or localization. Use the existing application/sheet lifecycle and template conventions; verify render, submit, close/reopen, event cleanup, focus, translated labels, and layout. Scope CSS to relevant UI and regenerate from authoritative LESS when needed. Avoid writing documents simply to render a sheet.

## 6. Settings, permissions and multiplayer

Use supported settings registration; verify scope (world/client), defaults, type, visibility, changes and reload behavior. Settings changes can affect existing worlds. Do not introduce switches for implementation details.

Check actual permissions and ownership, not button visibility alone. Privileged workflows require a supported, narrowly scoped mechanism and validation of initiating user, target and action. Treat client/socket payloads and document IDs as untrusted. Do not expose GM-only information in chat or diagnostics.

Identify the authoritative writer and observing clients. Ensure shared effects, resource changes and migrations occur exactly as intended, not once per client. Account for stale data, concurrent actions, retries, deleted documents and unavailable GMs. Verify affected operations with GM, Trusted Player and Player contexts as appropriate (see [QA §3](QUALITY_ASSURANCE.md#3-browser-and-runtime-qa)).

## 7. Content, packs and assets

Locate the authoritative source under `packs/_source/`, transformation/import scripts and generated pack output before changes. Verify the actual format; do not edit compiled LevelDB directly or overwrite approved content through an unrelated reimport. Check IDs, folder/document types, required fields, Item Grants, Activities, embedded items, formulas, effects, references and images. Validate generated artifacts and representative runtime imports, not just source files.

Updates to shipped compendiums do not automatically replace already imported world copies. Preserve custom edits; use an explicitly reviewed migration if needed. Maintain content provenance, licensing and attribution. Check paths, case sensitivity, packaged assets and external dependencies; avoid unnecessary remote services. Distinguish missing campaign assets from SW5e-owned assets and migration damage.

## 8. Migration design and diagnostics

Determine whether persistent data really requires a migration. Review all affected actors, embedded/standalone items, token deltas, settings and compendiums. Use the existing migration orchestrator, thresholds and upstream barrier; verify actual timing and activation before upstream migration. Legacy `sw5e` and current `sw5e-module` identities, settings namespaces, custom types and compendium references are distinct. Verify their conversion path before launching a legacy world.

Use targeted, repeatable transforms preserving custom data and unrelated fields. Handle partial progress, already migrated and unsupported inputs; prevent duplicate/concurrent execution. Do not stamp completion before required writes succeed. Never manufacture fixtures by lowering stamps. The development placeholder intentionally prevents stamp persistence when the migration runs; it does not force migration when the existing stamp satisfies the threshold. See [QA §4](QUALITY_ASSURANCE.md#4-migration-and-recovery) for recovery, fixture and package testing.

Capture relevant browser/server errors and warnings with trigger, versions, source and stack. Distinguish SW5e defects, upstream defects, missing assets and third-party conflicts. Do not suppress warnings, swallow exceptions or claim a clean console proves gameplay correctness. Limit hot-path work in preparation, render, hooks, startup and packs; optimize measured bottlenecks and avoid redundant updates. Keep diagnostic output private and remove temporary instrumentation unless approved.
