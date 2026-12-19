# Foundry and dnd5e platform reference

This is a short, cited record of how Foundry VTT and dnd5e behave where SW5e depends on them, by exact version. It is a **reference**, not a standard: [`docs/process/`](../process/) governs, and nothing here authorizes anything. Read this index, then only the page you need.

## Pages

| Page | Read when… |
| --- | --- |
| [version-matrix](version-matrix.md) | You need to know which Foundry, dnd5e or legacy SW5e version a claim, tag or world belongs to. |
| [migrations](migrations.md) | You are writing or reviewing a migration, `migrateData`, legacy-world handling or the dnd5e migration barrier. |
| [documents-and-data-models](documents-and-data-models.md) | You are adding or changing a schema field, flags, preparation, embedded documents or unlinked-token (ActorDelta) data. |
| [api-surface-and-libwrapper](api-surface-and-libwrapper.md) | You are touching `libWrapper.register`, overriding a prototype, or relying on a `_`-prefixed or `@protected` upstream member. |
| [breaking-changes](breaking-changes.md) | You are moving to a new Foundry build or dnd5e release, or an upstream method stopped behaving as expected. |
| [extension-points](extension-points.md) | You are choosing between `CONFIG`, a hook, a subclass or a libWrapper wrapper for a new integration. |
| [dnd5e-activities-advancement](dnd5e-activities-advancement.md) | You are touching activities, activity use or consumption, advancement types, or the ASI flow. |
| [active-effects](active-effects.md) | You are creating or applying Active Effects or status conditions, or writing effect `changes`. |
| [applications-and-sheets](applications-and-sheets.md) | You are adding a sheet, part, tab or render hook, or wrapping sheet context preparation. |
| [lifecycle-hooks-settings](lifecycle-hooks-settings.md) | You are deciding what runs in `init` or `ready`, using `Hooks.call` or `Hooks.callAll`, or registering a setting. |
| [dnd5e-rolls-resources](dnd5e-rolls-resources.md) | You are changing a roll, damage, rest, chat card or `getRollData`. |
| [compendiums](compendiums.md) | You are working with SW5e packs, pack indexes, `keepId` imports, or the dnd5e compendium browser. |
| [migration-compatibility-matrix](migration-compatibility-matrix.md) | You need to know which origins are supported (worlds created with the SW5e module from 0.1 onward; standalone-system worlds are not supported), how such a world reaches the current destination, and what is verified. |
| [migration-coverage-gaps](migration-coverage-gaps.md) | You are planning migration work and need the known gaps and their risks. |
| [history/foundry-core](history/foundry-core.md) · [history/dnd5e](history/dnd5e.md) · [history/sw5e-system](history/sw5e-system.md) · [history/sw5e-module](history/sw5e-module.md) | You are reading data from an old world and need what that generation, system or module line stored (a migration-source reference, not a compatibility claim). |
| [TEMPLATE](TEMPLATE.md) | You are writing a new page. |

## Evidence classes

Every claim, or group of claims sharing one source and version, carries one class:

| Class | Meaning | Citation |
| --- | --- | --- |
| `DECLARED` | What a committed manifest declares | file + tag/commit |
| `LOCAL-ALLOWANCE` | A local, uncommitted testing allowance; never a compatibility claim. Used for evidence recorded before 2026-12-18; the committed manifest has declared dnd5e 6.1.2 since then | working-tree note |
| `SOURCE@<exact>` | Read in source of one exact version, e.g. `SOURCE@dnd5e-6.1.2`, `SOURCE@foundry-14.371` | file:line + version/tag/commit |
| `RUNTIME@<exact>` | Observed in a running Foundry with recorded versions | evidence report + versions |
| `DOCS@<generation>` | Official generation-level documentation, e.g. `DOCS@v14` | URL + date read |
| `INFERRED` | Reasoning, including extending a claim to a version that was not inspected | the reason |
| `UNVERIFIED` | Assumption pending a check | — |

A `SOURCE@` or `RUNTIME@` claim holds only for the version it names. It applies to another version only if that version was also inspected, or if a tag diff shows the relevant code unchanged (cite both tags). Otherwise the extension is `INFERRED`.

## API status tags

`public` (documented API), `@protected` / `@private` / `@internal` (as marked in the upstream JSDoc of the cited version), `untagged` (no visibility marker), `deprecated (since X, removed Y)`. An underscore prefix alone does **not** make a member private. The status comes from the upstream marker or documentation.

## Maintaining these pages

- Update a page when:
  - `module.json` compatibility changes
  - a new Foundry build or dnd5e release is adopted for testing
  - a change adds or alters a libWrapper target, hook, schema field or migration
  - QA contradicts a claim
- Change `last_verified` only after rechecking the page's claims. When one section is rechecked, give it an inline dated note instead.
- Every subject has one home. Version mappings are in the version matrix, breaks in `breaking-changes`, and SW5e subsystem design stays in [`developer-guide.md`](../developer-guide.md) and the existing subsystem docs. Link to them; don't restate them.
- Link and summarise upstream. Quote only short identifiers and signatures, and never copy Foundry core source.
