# SW5e Module — Development Workflow and Release Policy

**Status:** Accepted project standard; approved by the maintainer 2026-12-15.  
**Repository:** [sw5e-foundry/sw5e-module](https://github.com/sw5e-foundry/sw5e-module)

## 1. Responsibilities and authority

Use Everything Claude Code (ECC) for general planning, research, debugging, review, testing, security, and context management. Inspect the installed version and active rules, skills, agents, and hooks; plugin installation alone does not establish that every rule is enabled. Apply the Karpathy principles: think before coding, simplicity first, surgical changes, and goal-driven execution. Use an equivalent manual process when an applicable capability is unavailable. Do not duplicate ECC tooling without a demonstrated need. Where an ECC default conflicts with this repository's conventions or these documents (for example conventional-commit messages, or coverage thresholds and test-first tooling that would need new dependencies), the repository's conventions and these documents govern.

- **Claude Code:** Primary local investigator, planner, implementer, and automated/runtime tester. Use applicable ECC capabilities and Plan Mode for substantive planning. Opus with High effort is the current maintainer preference, subject to availability.
- **ChatGPT:** Independent plan and implementation reviewer, architectural advisor, and QA reviewer. Inspect exact repository revisions and supplied evidence; distinguish local reports from independently verified results.
- **Maintainer:** Final authority over requirements, design decisions, implementation scope, environment changes, acceptance, and release actions. ECC review and tool permissions supplement, but never replace, this authority.

Use the companion [`FOUNDRY_DEVELOPMENT.md`](FOUNDRY_DEVELOPMENT.md) for platform-specific contracts, [`QUALITY_ASSURANCE.md`](QUALITY_ASSURANCE.md) for verification, and the [Developer Guide](../developer-guide.md) for the technical reference. If evidence contradicts guidance, disclose the conflict and resolve it before acting. Apply requirements proportionately; a small localization correction need not trigger a major architectural review.

## 2. Plan, review, implement, verify

1. **Plan.** Initial prompts begin `Plan the following:` and state the objective, context, requirements, constraints, acceptance criteria, regression risks, and documentation needs. Claude investigates the actual checkout and matching upstream sources before choosing an implementation. Planning is read-only unless separately authorized.
2. **Review.** ChatGPT independently evaluates correctness, simplicity, compatibility, data integrity, security, performance, scope, tests, documentation, and alternatives. Identify confirmed findings separately from uncertainties. Cite relevant evidence and code locations. A plan may explicitly include bounded investigation if the root cause is not yet established.
3. **Revise if needed.** Provide one consolidated copy-ready Markdown code block beginning `Update the plan with the following:`. Preserve satisfactory portions, separate required corrections from optional suggestions, and remain in Plan Mode. Do not continually expand requirements or pursue theoretical perfection.
4. **Authorize.** Independent approval is a recommendation, not execution authority. The maintainer explicitly approves implementation and the applicable phase. Preserve the approved plan as the working specification across handoffs and compaction.
5. **Implement.** Make only approved changes and necessary tests/documentation updates. Preserve unrelated code and user data. Routine implementation details within scope do not need another plan. Stop for material architectural changes, new dependencies, destructive operations, incompatible behavior, or scope expansion.
6. **Report and independently verify.** Supply actual changes, relevant diffs, deviations, exact tested revision/environment, acceptance criteria, executed checks and outcomes, data/compatibility impact, documentation, and remaining risks. Request targeted evidence if verification is incomplete; return substantial corrective work to planning. Minor corrections may use explicitly authorized lightweight plans.

### Review classifications

| Severity | Meaning |
| --- | --- |
| P0 — Critical | Severe security, data-loss, corruption, or fundamental release/operation risk |
| P1 — High | Material correctness, compatibility, or verification issue that blocks the affected scope |
| P2 — Medium | Meaningful maintainability, coverage, or noncritical behavior issue |
| P3 — Low | Minor issue or optional refinement; not normally a blocker |

The same scale is used for provisional beta-report severity (see [QA §5](QUALITY_ASSURANCE.md#5-discord-beta-reports)).

Planning verdicts: **APPROVED — Ready for implementation**, **REVISION REQUIRED — Changes are necessary**, **BLOCKED — Essential information is missing**.

Implementation verdicts: **VERIFIED — Ready for maintainer acceptance**, **CORRECTION REQUIRED**, **VERIFICATION REQUIRED**. Acceptance of one phase can allow unrelated subsequent work while unresolved checks stay open. Never convert an unexecuted check to PASS. The maintainer retains final acceptance authority.

## 3. Authorization boundaries and working-tree protection

Inspect branch, commit, upstream, staged/unstaged/untracked state and relevant ignored files before working. Remote source is not proof of the local tree or a distributed artifact. Keep the existing branch model; do not create branches, worktrees or cleanup tasks incidentally. Follow the repository's existing commit-message style.

| Action | Required authority |
| --- | --- |
| Relevant read-only investigation | Authorized task scope |
| Source, documentation or configuration changes | Approved implementation scope |
| Install dependencies, build or regenerate data | Approved scope and verified side effects |
| Start or migrate a world; restore backups; change network, users, or permissions | Explicit relevant authorization and safeguards |
| Stage, commit, switch/create branches, push or modify PRs | Authorization covering the specific operation and destination |
| Merge, tag, change release metadata, publish or announce | Separate explicit authorization covering the action |
| Discard data or work, rewrite history, delete branches/tags | Specific authorization, verified scope, and recovery path |

Never reset, clean, stash, overwrite or stage unrelated changes to manufacture a clean baseline. Inspect scripts before running them; approval prompts are supplementary safeguards, not a security boundary. Avoid chained consequential shell operations that bypass expected prompts. Never use bypassPermissions; a local `.claude/settings.json` can disable it. Private configuration and machine-specific paths belong in ignored local files; verify ignore rules before creation. No access to production through desktop development authorization.

## 4. Shared documentation and handoffs

The repository is the durable source of project knowledge, not AI conversations. Update existing authoritative documentation before creating new files. Maintain one authoritative home per subject; keep agent instructions (`CLAUDE.md`, `AGENTS.md`) concise and link to detailed developer guidance. The wiki remains the principal user documentation home unless the maintainer changes that convention.

Every substantial plan identifies documentation and changelog impacts or explains why none apply. Record consequential decisions, rationale, integration contracts, schemas/flags, compatibility, setup/build commands, migration/recovery procedures, known limitations and reproducible verification. Document why a workaround exists and when it can be removed. Preserve historical validation and use the existing migration-gate addendum convention ([`foundry-14-1.4.3-migration-gates.md`](../foundry-14-1.4.3-migration-gates.md)) rather than silently rewriting history.

A handoff records objective, approved scope, branch/commit and tree state, environment, decisions, evidence, changes, verification, and remaining work. Keep temporary investigation notes, raw Discord reports, private campaign data, credentials, and diagnostics out of Git. Promote only verified, reusable, de-identified knowledge. Review documentation for accuracy and working links before acceptance.

## 5. Release preparation and distribution

Follow the existing versioning and prerelease conventions. Verify the actual comparison base, approved revision/tag, changelog, release notes, manifest compatibility and dependency relationships, migration risks, backups, and remaining limitations. Do not infer publication from a changelog or widen verified support because a world launches. Do not advance versions or create releases as incidental development work.

The established release process is `.github/workflows/main.yml` (mechanics in the [Developer Guide](../developer-guide.md#release-process)): publishing a GitHub release triggers generation and attachment of `module.json` and `module.zip`. Verify this workflow at the intended revision. A tag alone or a draft release is not its configured trigger. The runner substitutes `#{VERSION}#` and release URLs, installs locked dependencies, builds and packages files. Do not hardcode source-manifest placeholders or routinely build/upload replacement assets manually.

**Before publication:** verify a representative versioned artifact when required, including manifest, pack contents, runtime entry points, templates, localization, assets, archive layout, installation/update and relevant gameplay/migration. Exclude private data, local settings, diagnostics and unintended development files. Record exact revision, version and artifact digest. Obtain publication authorization.

**After publication:** verify the actual Actions run, checkout revision/tag, attached assets, manifest and download URLs, update channel, archive contents and applicable installation behavior. A successful local package does not prove the published ZIP is identical. Do not announce downloads while asset generation is pending or failed. Verify prerelease vs latest-stable routing before sharing installation links. Update `CHANGELOG.md` and `README.md` release status to match the published release object.

For a failed release, inspect the run and artifacts; preserve evidence, assess affected users, and obtain authorization for recovery or a corrective release. Do not blindly rerun, replace assets, reuse a distributed version for different code or assume a downgrade reverses world migration.

Release notes describe actual delivered changes, compatibility, breaking changes, backup and upgrade guidance, known limits, testing priorities and verified links. Drafting announcements is not permission to post them. The maintainer publishes Discord responses and announcements unless separately authorizing communication.
