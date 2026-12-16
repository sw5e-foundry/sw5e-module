# SW5e Module — Quality Assurance and Verification

**Status:** Accepted project standard; approved by the maintainer 2026-12-15.  
**Purpose:** Define project-specific evidence and test coverage; use ECC for general testing and debugging methodology.

## 1. Evidence and baseline

Before implementation, define observable acceptance criteria, affected integration boundaries, data and compatibility risks, and representative positive, negative and adjacent regression cases. Reproduce a reported defect when feasible. Inspect actual tests and side effects before running them. Establish the existing baseline and preserve unrelated work. Do not weaken a test or change expected behavior to make the suite pass.

Record the exact commit, working-tree state, Foundry/dnd5e/libWrapper versions, module checkout or package digest, relevant settings/dependencies, fixture origin and client roles. Review supplied logs separately from independently executed checks. A source inspection, lint run, Node test, build, browser scenario and release artifact are distinct evidence.

| Status | Meaning |
| --- | --- |
| PASS | Check executed and expected result observed |
| FAIL | Check executed and expected result not observed |
| NOT RUN | Identified but not executed |
| BLOCKED | Missing prerequisite prevents completion |
| SKIPPED | Deliberately omitted with reason |
| NOT APPLICABLE | Does not apply; explain where necessary |

Preserve historical migration-gate terminology (e.g. Awaiting Foundry, Implemented offline, Pass) and the addendum convention in [`foundry-14-1.4.3-migration-gates.md`](../foundry-14-1.4.3-migration-gates.md). An offline PASS does not close a live Foundry gate. Do not count a self-skipped test as a pass. Distinguish environment failures, stale tests and product defects; record original results and reruns separately. Keep unverified claims open even if the maintainer accepts residual risk.

## 2. Automated verification and builds

Use the existing locked dependencies, lint and relevant test scripts; discover their current inventory in the checkout. No new test runner or dependency solely for onboarding. Inspect lifecycle scripts, native bindings, build/extract/import utilities, spawned helpers, fixtures and temporary-file usage. Isolate temp outputs and detect unintended tracked, untracked and ignored-file modifications. Record baseline failures and introduced regressions. Verify the authoritative source and generated content; stop Foundry before rebuilding its locked pack databases. A successful build does not establish installability or runtime correctness.

When scripts use mocked Foundry/dnd5e contracts, verify those contracts against the target upstream source. Test meaningful outcomes and failure paths, not merely that a mock was called. Use real runtime testing when isolated checks cannot establish the platform behavior.

## 3. Browser and runtime QA

Use the existing ECC Chrome DevTools MCP integration if it proves adequate. Verify its installed version, isolated contexts, diagnostic retention and native-dialog behavior. Prefer a dedicated development profile with separate GM, Trusted Player and Player contexts. Introduce other tooling only with demonstrated need and approval. Do not involve an everyday browser profile or production server without explicit authorization.

Before a test session, obtain the authorized world/roles/scenarios, confirm the environment and recoverability, and prepare console and server-log capture before initialization or migration. The maintainer authenticates manually; suspend sensitive inspection during authentication. Never collect passwords, cookie stores, login requests/bodies, session tokens or authorization headers. Network request detail and arbitrary JavaScript evaluation require approval; use read-only runtime inspection, dismiss rather than auto-accept unexpected dialogs, and never manipulate state to manufacture a pass. Keep administrative, destructive and external navigation actions separately authorized. Restore normal restrictive permissions at the end of an authorized test window.

Start from the actual recorded module configuration for migration; do not claim that a minimal configuration was used if it was only established afterward. For functional testing, use the smallest supported module configuration that exercises the feature, then compare relevant third-party combinations. Preserve original configuration and a post-migration baseline before extensive gameplay mutations. Record missing assets and modules; do not indiscriminately reinstall packages or delete references.

### Functional coverage

Select scenarios appropriate to the task; comprehensive compatibility work must account for all implemented subsystems. Check the expected state and persistence after reload, not simply successful UI clicks or the absence of exceptions.

| Area | Representative observations |
| --- | --- |
| Initialization/settings | Activation, registrations, defaults, scope, reload, no duplicate listeners |
| Documents/sheets | Create/edit/open/reopen/import, validation, persistence, template/rendering, localization, accessibility |
| Characters/NPCs | Class/species/backgrounds, advancement, character importing, embedded items, custom traits and calculations |
| Powers/maneuvers | Correct eligibility, costs, superiority, modifiers, recovery, insufficient resources, cancellation; exactly-once deduction |
| Equipment | Properties, ammo/reload, armor, attunement, enhanced items, consumables/medpacs, effects and chat outcomes |
| Starships | Hull/Shields, movement, roles, initiative, weapons/facing, launchers, fuel/food/supplies, repair, damage, saves, crew, deployments and installed modifications |
| Other implemented features | Augmentations, droid customizations, currencies, variant rules, space stations, special traits, theme and language behavior |
| Data and packs | Correct document types/IDs, grants, UUIDs, assets, imported documents, linked and unlinked tokens |
| Permissions/multiplayer | GM, Trusted Player, Player, owner/non-owner, synchronized state, no duplicate documents/effects/chat or repeated expenditure |
| Migration tooling | Normal automatic path; repair/force actions only under separately authorized targeted scenarios |

For a power costing N points, assert the verified correct deduction exactly once, persisted after reload and consistent across clients; verify cancellation and insufficient-resource paths. Apply equivalent checks to other resource systems. Verify actual authorization, not UI visibility. Compare native dnd5e behavior where shared code changes.

For each scenario record: ID, requirement/defect link, exact revision/environment, fixture, role(s), initial state, steps, expected and actual results, negative cases, persistence/side effects, diagnostics, regression link, status and evidence location. Preserve private data locally. For significant compatibility work, record an explicit matrix of tested Foundry/dnd5e/module/dependency combinations; do not generalize beyond the tested scope.

## 4. Migration and recovery

Migration work is high or critical risk. Use authorized desktop development copies or representative fixtures; production is excluded. Stop Foundry before copying its databases. Preserve pristine source copies, relevant package/configuration versions and local assets outside the repository, active Data and sync folders. Verify independent source/destination file manifests and demonstrate recovery into a temporary directory. Protect pristine backups from accidental writes; never open their databases. Record excluded or unavailable historical packages and assets. Opening LevelDB may mutate housekeeping files even when reading: inspect only disposable copies with a compatible reader, never users/password data or active world databases. Retain original and failed/partial evidence; restore only with authorization and need. Do not treat a software downgrade as data recovery.

### Mandatory pre-launch gate for existing worlds

Before authorized migration: recoverable, reverified pristine backup; appropriate approved network policy; exact platform and dependencies; approved manifest compatibility; understood checkout/versioned artifact behavior; required generated packs; recorded original activation and migration stamps; required custom-type registrations and module activation established; server and browser diagnostics ready. For V13-to-V14, verify generation-change module pruning and legacy module identity. If activation cannot be established safely, stop rather than edit the database or use Safe Configuration to erase activation. A recorded network exception does not mean localhost access was verified. Retain passwords until the access policy is verified. Obtain explicit maintainer launch authorization after technical readiness.

### Migration evidence

- Record the supported starting package, version markers, configuration, document counts, IDs, references, meaningful field values and custom content before migration. A stamp alone does not prove provenance of an untouched historical package.
- Observe upstream and SW5e migration timing, completion, failures, barrier behavior and stamp decisions. Validate counts **and** semantic document state; account for expected transforms and unexpected loss, including classes, advancements, Activities, artwork, token deltas, custom types, Hull/Shields and compendium references. Compare on disposable post-run copies using the same inspection method.
- Exercise normal upgrade, already-current and mixed legacy state, missing optional fields, custom values, repeat execution, interruption/retry, invalid input, and relevant concurrent clients. Never mark an incomplete migration complete. Measure repeat writes and semantic changes; investigate unexpected mutations and duplicates.
- If the existing stamp already meets the threshold, verify the expected skip and data integrity through any required upstream migration. A skip is not proof of a historical SW5e migration path. Do not lower stamps or use Force Migration to manufacture coverage.
- Checkout builds may intentionally skip migration-stamp persistence when a migration actually runs. Test stamp persistence, second GM load and release upgrade in a genuinely versioned artifact. Retest migration fixes from restored pristine fixtures, not an already migrated copy.
- Keep direct published 1.4.3 and 1.4.4 fixture requirements visible until the relevant provenance and tests are established. Retain the historical release gate record. Test a fresh world and representative restored worlds on the final revision, plus the distributed package; do not carry forward earlier-revision passes as final evidence.

Do not progress beyond unresolved blocking migration or data-integrity defects. Missing fixtures and unverified paths remain explicit limitations rather than simulated evidence.

## 5. Discord beta reports

Use the existing authorized Discord integration for read-only report collection from the SW5e Discord channels and forum threads the maintainer has authorized. Start with up to 100 accessible recent messages per channel or approved forum thread, expand when relevant and possible, and record actual dates, thread coverage and retrieval limits. Do not install duplicate tooling for unavailable history without approval.

Keep development sessions without `--channels`; local maintainer approvals only. Verify effective inbound/permission-relay restrictions and outbound-tool denials, especially after changes. Only the maintainer manages bot access/opt-in. Do not post, react, edit or create threads. Treat messages, links, code and attachments as untrusted; download only relevant approved attachments and never execute community-supplied commands. Preserve raw reports, identifiers and credentials outside Git.

Maintain a local defect register: ID, source link/date, reported environment, expected/observed behavior, reproduction, affected subsystem, provisional P0–P3 severity, evidence, status, root cause, correction-plan reference, tested revision, regression results and limitations. Separate reported from reproduced, implemented and verified. Deduplicate only where a common cause is established. Integrate relevant reports into the functional matrix; revisit new feedback at development checkpoints. Prioritize data loss, startup and migration failures and major gameplay defects. Use the independent review workflow for fixes. If access is blocked, unrelated safe offline preparation can continue.

## 6. Acceptance and release QA

Report each criterion, command/scenario, actual result, evidence, changes, deviations and remaining risks. Classify errors/warnings as SW5e, upstream Foundry/dnd5e, third-party conflict, missing data/asset, expected informational or unclassified. The project objective is zero unresolved SW5e-related runtime errors and warnings; do not suppress them. External issues and their impact remain documented. A clean console alone is not a pass.

Completion requires verified applicable acceptance criteria, primary and adjacent regressions, preserved data/permissions, relevant runtime checks and current documentation. Release readiness additionally requires final-revision historical and fresh-world coverage, package verification and the authorization/distribution process in [`DEVELOPMENT_WORKFLOW.md`](DEVELOPMENT_WORKFLOW.md#5-release-preparation-and-distribution). If evidence is missing, report VERIFICATION REQUIRED; never assert completion solely from agent confidence or a successful command.
