# Repository Agent Rules

These rules apply to all automated coding agents and repository-wide maintenance work.

## Source and adaptation

Adapted from [WindowTidy AGENTS.md](https://github.com/StanleyLl0yd/WindowTidy/blob/main/AGENTS.md) (source blob `5c54bba3bcea3797ff16d9059e0827274b382206`). The repository-wide audit/refactoring protocol below is intentionally preserved from the original; project-specific additions are limited to FootClubSim invariants, milestone exit verification, and repository security/workflow.

## FootClubSim project scope and invariants

FootClubSim is a Russian-language-first, browser-based, single-player football club management simulator. The initial **playable** competition is the original fictional **«Лига приколов»** with 16 approved fictional club IDs, names and geometric badge designs, inspired by the 2026/27 Russian Premier League (RPL) participants but subject to **genuine source-verified applicable RPL/RFU/IFAB sporting rules**. M0's 16-club/368-person **synthetic test catalog is distinct and not the playable 2026/27 personnel pack**. Wikipedia-first revision-pinned real player/staff prototype research is staged only; Wikidata is explicitly **secondary** for identity/field cross-checks and cannot supersede Wikipedia-led discovery or authoritative dated RFU/RPL/club registration evidence. Playable parody personnel and proper source/rights review belong to M2 under ADR-0006 as clarified by [ADR-0015](docs/adr/0015-practical-realism-and-personnel-sources.md). macOS Safari and Windows Chromium-based browsers are priority clients; standalone macOS/Windows packaging may follow. A dedicated Linux application is not in scope.

- The **same deterministic match engine** must support fully automatic calculations and authorized **interactive in-match commands** (substitutions, formation, team/player tactics at legal virtual-time checkpoints) as approved in [ADR-0007](docs/adr/0007-match-tactics-multicurrency.md). 2D/3D pitch rendering is optional and not required in initial milestones. Keep simulation independent of UI, frameworks, and hosting; M0 does not implement M1 gameplay.
- Preserve coherent game state: matches, events, standings, contracts, injuries, fatigue, transfers, finances, and multi-season career outcomes must agree with the same authoritative state.
- Use reproducible seeded simulation for tests. Statistical realism must be assessed over suitably large samples; do not hard-code desired outcomes or invent passing benchmark statistics.
- Keep deterministic game-domain computation and saved careers browser-local where designed, but **internet connectivity may be required for gameplay**; mandatory offline operation was superseded by [ADR-0008](docs/adr/0008-online-daily-fx-rounding.md). Local storage and network failures must never corrupt existing saves. An approved later-stage CBR-only FX adapter or relay is permissible subject to browser security, source rights, and [ADR-0009](docs/adr/0009-rub-only-ledger-and-cbr-source-option.md); do not introduce server-authoritative single-player simulation implicitly.
- Treat imported football data as untrusted. Validate structure, ranges, identifiers, size and provenance; do not silently accept conflicting identities, duplicate players, impossible fixture states, or malformed career saves.
- Do not convert research-only Wikipedia/Wikidata/RFU roster observations into M0 playable data or claim that a dated match appearance proves active competition registration, coach employment, qualification or current club eligibility. The user-approved 46 «Надир» display names and 16 fictional club designs are original identities, not rights clearance.
- Separate immutable/versioned starting datasets from mutable career state. Changes to base RPL data must not silently rewrite an existing career; preserve compatible save formats or provide tested migrations.
- Apply [ADR-0015](docs/adr/0015-practical-realism-and-personnel-sources.md): use Wikipedia, Wikidata, Transfermarkt, WhoScored, FBref, RFU/RPL and official club websites as approved research references within lawful access/reuse boundaries. Build original fictional personnel with reliable available facts as permitted and explicitly modeled missing game parameters. Closed real registration/contract/licensing documents are not required to establish fictional eligibility. Never claim real-world registration from a match appearance, or model missing facts as verified. No copied proprietary database, ratings, real names, photos or crests in the playable pack; no prohibited scraping or access-control bypass. Track source provenance and review actual shipped content.
- The repository is public but proprietary (all rights reserved). Do not add an open-source license or import incompatible third-party code/assets without owner approval.
- Keep UI text Russian initially, but design translation boundaries so future localization does not require rewriting game logic. Do not use language-specific strings as internal IDs.
- Respect current milestone scope and accepted architecture decisions. Do not prematurely introduce real-time multiplayer, server-authoritative simulation, match graphics, or speculative platform layers.

## Controlling product development policy

Follow [ADR-0014](docs/adr/0014-game-first-development.md): **Game-First, Gameplay-Driven, Release-Oriented Development**. Prioritize completed player journeys and playable club-management capabilities over simulation depth, research, PR counts or infrastructure activity. Use end-to-end slices (domain rules, canonical career state, UI, integration, tests and playable build); do not ship empty placeholders. Prefer one default playable engine and a clearly identified active career format. Avoid new research or engine variants absent material gameplay need. Medical v5 remains frozen under ADR-0013. Ordinary development uses roughly 55% gameplay, 20% UX, 15% correctness/security/testing/reliability, 5% engine refinement and 5% architecture/docs; these are priorities, not quotas.

Preserve all applicable approved milestone criteria, source/rights obligations, RUB-only ledger, granular staff delegation, Russian-language UI, local authoritative simulation, browser priorities and protected-main governance. ADR-0012 explicitly permits incompatible disposable prototype saves during the single-user preview; it does not permit corruption of the active career, unrelated data loss or weakening stable-release gate #155. Historical preservation language does not impose mandatory migration of disposable preview formats. Both complete repository-wide audit passes, security/source review and final verification remain mandatory wherever required; the product strategy does not narrow audit scope.

During ordinary development prefer 1–3 active implementation PRs. Consolidate compatible already-prepared audit fixes into dependency-aware, traceable batches with all applicable fresh exact-head checks, protected squash and exact-main verification. Preserve original findings, tests and evidence; close superseded drafts only after their changes are verified on main. Continue useful independent work while CI runs, without inventing access to local/native environments or background execution. Persist the verified checkpoint and next actions in GitHub; do not restart completed work or request routine signoff already delegated.

### Protected auto-merge (owner direction 2026-12-16)

Prefer GitHub protected squash auto-merge for eligible, reviewed and authorized PRs. Arm it after review and all additional non-enforced acceptance gates pass, while enforced required CI is still pending. If GitHub reports the candidate clean and every applicable gate has passed, use ordinary protected squash merge with the exact reviewed head instead of attempting to arm auto-merge on an already mergeable PR. If enabling or executing auto-merge fails, record the concrete error and inspect mergeability, signatures, current base, draft state, review requirements and check results; remediate the actual blocker instead of repeatedly retrying or waiting. Never use an administrative override. Recheck the current exact head and all applicable gates before any protected squash fallback. Before enabling it, confirm the exact reviewed head, correct base, applicable authorization, resolved review threads, no blocking findings, and active no-bypass protections. All applicable pre-merge gates must either be enforced by GitHub for that PR or already verified at its exact head; a green required-check subset is not a waiver for other required native, cohort, source/rights, audit or acceptance checks. Keep drafts unarmed until eligible. Do not arm auto-merge while an applicable non-enforced gate is outstanding, or on a candidate requiring independent approval that has not been granted. Revalidate changed heads and disable/revoke auto-merge before further candidate changes where needed. Preserve strict up-to-date checks, signed commits, squash-only merges, CodeQL and all release and milestone gates. Continue useful independent work after arming; record actual merge, signed main tree, exact-main checks and publication separately. Never claim a queued merge is complete, or bypass a blocked gate.

Where repository rules require signatures, create GitHub-native verified signed commits before opening or arming a PR. If a REST-created candidate is unsigned, use a verified signed replacement on a new feature branch. A narrowly scoped, temporary GitHub Actions job may use its own short-lived repository token and GraphQL createCommitOnBranch to copy an allowlisted exact candidate tree, with a pinned expected head and verified signature. Do not use custom author identity, long-lived signing secrets, force pushes or bypass. Keep the signing job out of production PRs; create the reviewed PR separately and verify all fresh applicable gates on the signed head. Preserve prior evidence until verified integration.

### Product delivery after M1 (2026-12-09)

M1 is accepted and closed in [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3#issuecomment-7548951265). Use [ROADMAP.md](ROADMAP.md) and the [M2 checkpoint #4](https://github.com/StanleyLl0yd/FootClubSim/issues/4) as the current delivery plan. Do not reopen M1 or rerun frozen research unless a concrete defect, material change or mandatory criterion requires it.

- Close the gaps in the current game, not additional historical research: synthetic personnel, provisional competition rules, limited tactical/manager feedback, missing delegation, club economy and multi-season progression. Within the authorized milestone, prefer the next complete player journey and reuse working domain capabilities rather than designing replacements.
- For M2, work on applicable verified rules (#15) and rights-reviewed original personnel (#91) alongside independently executable squad, tactics, standings, manager effects (#76) and responsibility/delegation (#58) slices. Use eligible public facts and original fictional content under ADR-0015; do not copy protected datasets, invent authority, claim unverified rules, or substitute the M0 synthetic preview for the required new versioned M2 personnel pack. Track unresolved requirements and continue unblocked work; do not seek unnecessary permissions or repeat settled source investigations.
- Keep gameplay understandable: show why an action is available or refused, what the manager can change, and its consequences. Integrate Russian UI, keyboard access, responsive layout, actionable feedback and manager navigation with each functional slice; no empty tabs. Prefer targeted user-visible improvements over speculative infrastructure.
- Treat historical engine and test complexity as a maintenance risk. Use one default engine; retain necessary replay, evidence and supported contracts. Simplify only proven redundant paths, and apply ADR-0012 preview-format flexibility without corrupting active careers. Do not initiate another full audit outside required scope merely to tidy legacy code.
- Resolve genuine CI regressions before integration. Keep UI tests coupled to semantic controls/columns rather than incidental positions when practical; preserve assertions of actual game-state integrity. Reuse accepted evidence for unchanged behavior, run relevant fresh checks and all mandatory gates, and avoid repeated polling or unnecessary research reruns.
- Keep README current, ROADMAP explicit about missing functionality, and checkpoint evidence aligned with the verified main. Distinguish implemented, merged, published and accepted; do not present a preview as a stable release. Before release, complete #155 and applicable acceptance/audit gates. No scope or protection waiver is implied.

## Mandatory repository-wide audit and deep-refactoring protocol

When a task requests a full audit, cleanup, optimization, simplification, or deep refactoring, the rules in this section are mandatory.

A repository-wide audit is an implementation task, not merely a request for recommendations.

### Objective

Audit the entire repository and reduce the codebase to the minimum necessary complexity while preserving 100% of its current functionality and externally observable behavior.

The refactored project must preserve, unless an explicitly requested bug fix requires otherwise:

- user-facing functionality;
- application behavior;
- UI/UX;
- business or game logic;
- public APIs and contracts;
- persisted and exchanged data formats;
- platform-specific behavior;
- documented capabilities;
- edge-case semantics.

The goal is minimum **necessary complexity**, not minimum line count.

Do not perform code golf.

A change is justified only when it objectively reduces one or more of:

- code volume;
- duplication;
- conceptual complexity;
- branching or state;
- coupling;
- maintenance burden;
- dependency surface;
- runtime cost;
- regression risk.

If a change merely makes the implementation different without making it demonstrably smaller, simpler, safer, clearer, or more efficient, leave the code unchanged.

Default decision rule:

- if code is proven unnecessary, delete it;
- if code can be objectively simplified, simplify it;
- if duplicate responsibilities can be safely consolidated, consolidate them;
- if an abstraction no longer provides value, remove it;
- if the benefit is uncertain, preserve the existing working behavior.

### Required audit scope

Before making repository-wide refactoring changes, inspect the complete repository rather than only recently changed files or obvious hotspots.

Review all relevant areas, including:

- production source code;
- tests and test utilities;
- resources and assets;
- configuration files;
- build scripts and build configuration;
- CI/CD workflows;
- release tooling;
- dependencies and development dependencies;
- static-analysis and security configuration;
- documentation;
- platform-specific integration;
- generated-code integration points;
- directory and module structure.

First establish:

1. the actual architecture;
2. authoritative sources of state and business logic;
3. all current user-visible functionality;
4. important internal behavior and contracts;
5. persistence and compatibility requirements;
6. framework-, build-, platform-, or convention-driven entry points.

Only then begin removing or consolidating code.

### Required removal candidates

Actively search for and remove, when proven safe:

- dead code;
- unreachable code;
- unused functions;
- unused classes;
- unused methods;
- unused variables;
- unused constants;
- unused types;
- unused interfaces;
- unused imports and exports;
- unused files;
- unused resources and assets;
- obsolete legacy code that no longer participates in current behavior;
- temporary workarounds whose original constraint no longer exists;
- duplicate or near-duplicate implementations;
- unnecessary abstraction layers;
- unnecessary wrappers;
- unnecessary helper functions;
- adapter chains that add no meaningful semantics;
- redundant data conversions;
- redundant intermediate objects;
- redundant intermediate state;
- redundant copies and transformations;
- defensive checks for states already guaranteed by types, architecture, invariants, or earlier validation;
- repeated validation of already validated data;
- repeated checks of the same condition;
- redundant fallbacks;
- obsolete compatibility branches;
- unused feature flags;
- obsolete configuration options;
- unused dependencies;
- unused development dependencies;
- duplicate-purpose dependencies;
- commented-out historical code;
- stale TODO/FIXME items;
- leftovers from previous migrations or refactors.

Pay particular attention to patterns such as:

- repeated null/state/bounds checks;
- nested checks of the same condition;
- repeated validation across adjacent layers;
- unnecessary `try/catch` blocks;
- wrapper -> wrapper -> wrapper call chains;
- DTO/model conversion chains;
- multiple representations of the same authoritative state;
- temporary states that duplicate existing state;
- compatibility paths left behind after migrations;
- helpers with only one trivial caller;
- abstractions created for future scenarios that never materialized.

### Proving code is unused

Do not classify code as unused solely because a textual search finds no direct call.

Before removing anything, check for indirect or convention-driven use through:

- callbacks;
- events;
- observers;
- dependency injection;
- reflection;
- dynamic loading;
- serialization/deserialization;
- framework conventions;
- lifecycle hooks;
- manifests;
- resources;
- routing;
- configuration;
- generated code;
- build scripts;
- CI/CD;
- release tooling;
- plugins;
- native/platform integration;
- test or debug tooling;
- external/public contracts.

When uncertainty remains, preserve the code until its lack of use can be demonstrated.

### Required simplification review

Look for opportunities to safely:

- shorten code without reducing readability;
- simplify control flow;
- reduce nesting;
- reduce mutable state;
- reduce the number of branches;
- merge equivalent paths;
- merge components with the same responsibility;
- remove unnecessary temporary values;
- remove unnecessary objects and allocations;
- remove redundant copies;
- remove repeated transformations;
- remove redundant loops or passes over the same data;
- compute invariant values once instead of repeatedly;
- replace custom code with standard language, platform, framework, or library facilities when clearly simpler;
- eliminate repeated business logic;
- centralize genuinely shared logic when doing so reduces total code and conceptual complexity;
- reduce coupling;
- remove premature generalization;
- remove architecture that exists only for hypothetical future requirements.

Do not introduce an abstraction merely to satisfy DRY.

Similar-looking code should only be unified when the resulting abstraction reduces real duplication and overall complexity.

### Architecture review

Explicitly determine whether:

- historical layers are still necessary;
- historical components are still necessary;
- abstractions are disproportionate to the actual problem;
- interfaces exist with only one implementation and no meaningful boundary benefit;
- classes or modules can be safely merged;
- classes or modules can be safely deleted;
- responsibilities are unnecessarily fragmented;
- there is premature generalization;
- there is speculative extensibility;
- infrastructure exists only for hypothetical future features;
- current architecture reflects requirements that no longer exist;
- duplicated state or business logic creates unnecessary coupling;
- implementation complexity is proportional to actual product complexity.

Prefer the simplest architecture that fully supports the current product.

Do not perform a large rewrite merely because another architecture appears cleaner, newer, or more fashionable.

### Performance review

Review performance only where there is practical value.

Look for:

- repeated calculations;
- repeated queries;
- repeated reads;
- unnecessary parsing;
- repeated transformations of unchanged data;
- avoidable allocations;
- unnecessary copies;
- redundant loops;
- multiple passes that can safely become one;
- unnecessary render/re-render/rebuild/recompute work;
- inappropriate data structures for actual access patterns;
- invariant operations performed repeatedly instead of once;
- unnecessary work in frequently executed paths.

Do not introduce micro-optimizations that reduce readability or maintainability without an obvious or measurable benefit.

### Dependency review

Review every production and development dependency.

For each dependency:

- verify that it is actually used;
- verify that its purpose is still required;
- remove unused dependencies;
- remove obsolete dependencies;
- identify multiple libraries serving the same purpose;
- consolidate overlapping dependencies where safe;
- prefer standard language/platform/framework functionality when it clearly replaces a dependency with less total complexity.

A dependency may be replaced by a small local implementation only when doing so clearly reduces overall complexity, risk, maintenance cost, or artifact size.

Do not replace a mature, well-maintained library with custom code merely to reduce the dependency count.

### Non-negotiable behavior-preservation rules

Unless explicitly requested, a repository-wide cleanup or refactor must not intentionally:

- remove user-facing functionality;
- change existing UX;
- change visual behavior;
- change business logic;
- change game rules;
- change public APIs;
- change public contracts;
- change persisted data formats;
- change exchanged data formats;
- change edge-case behavior;
- change platform behavior;
- weaken compatibility;
- weaken accessibility;
- weaken security or privacy controls;
- reduce functionality merely to reduce code size;
- add unrelated functionality;
- introduce new architectural layers only to satisfy generic best practices;
- perform a broad rewrite without a demonstrated need.

Repository-specific invariants defined elsewhere in this file remain mandatory throughout the refactor.

### Required execution workflow

For a repository-wide audit or deep refactor:

1. Inspect the entire repository.

2. Establish the current:
   - architecture;
   - feature set;
   - user-visible behavior;
   - internal contracts;
   - authoritative state;
   - persistence behavior;
   - platform constraints.

3. Collect reliable baseline statistics where practical.

4. Build an internal candidate list grouped into:
   - deletion;
   - consolidation;
   - simplification;
   - architecture reduction;
   - dependency cleanup;
   - practical performance optimization.

5. Validate every removal against both direct and indirect usage.

6. Rank candidates by:
   - confidence;
   - regression risk;
   - complexity reduction;
   - maintenance benefit.

7. Apply changes in small, logically coherent groups rather than as one uncontrolled rewrite.

8. After every meaningful group, run the relevant available checks, such as:
   - unit tests;
   - integration tests;
   - regression tests;
   - lint;
   - formatting checks;
   - type checking;
   - compilation;
   - build;
   - static analysis;
   - dependency/security checks;
   - project-specific validation.

9. If critical behavior lacks sufficient test coverage for a contemplated risky change, first add the minimum regression test required to capture the existing behavior.

10. Keep behavior-preserving refactoring separate from unrelated feature development.

11. When a candidate cannot be proven safe, leave it unchanged and record the reason.

12. Complete the first refactoring pass.

13. Perform a mandatory second full pass over the already-refactored repository.

14. During the second pass, look again for:
   - newly exposed simplification opportunities;
   - remaining dead code;
   - residual duplication;
   - unnecessary abstractions;
   - unnecessary wrappers;
   - redundant checks;
   - unused dependencies;
   - residual legacy;
   - temporary structures made obsolete by the first pass.

15. Finish with the complete available project verification suite.

### Validation requirements

The final verification should include every applicable repository check.

Examples include:

- clean build;
- complete unit-test suite;
- integration tests;
- regression tests;
- lint;
- formatting verification;
- type checking;
- static analysis;
- dependency audit;
- security checks;
- platform-specific builds;
- production build;
- project-specific verification scripts.

Do not claim a check passed unless it was actually executed successfully.

If a check cannot be run because of environment, credentials, hardware, platform, unavailable tooling, or another external limitation, state that explicitly.

### Comments during refactoring

Preserve the repository's comment policy.

As a default:

- keep comments to the minimum necessary;
- keep source-code comments in English;
- remove stale comments;
- remove misleading comments;
- remove redundant comments;
- do not add comments that merely narrate obvious code;
- retain comments that explain a non-obvious reason, constraint, workaround, invariant, compatibility requirement, or important contract.

Do not replace clear code with explanatory comments when the code itself can be made self-explanatory.

### Completion standard

A repository-wide audit/refactoring task is not complete merely because:

- code was formatted;
- static analysis was run;
- recommendations were listed;
- potential improvements were described;
- only recently modified files were reviewed.

Safe and justified improvements must be implemented directly.

The final codebase should be objectively smaller, simpler, less duplicated, less coupled, easier to reason about, or easier to maintain while preserving behavior.

### Required final report

At completion, report:

1. **Removed**
   - dead code;
   - unused files/resources;
   - obsolete compatibility code;
   - unnecessary abstractions;
   - other removed components.

2. **Consolidated**
   - duplicated logic;
   - equivalent components;
   - repeated validation;
   - shared responsibilities.

3. **Simplified**
   - control flow;
   - state;
   - architecture;
   - transformations;
   - hot paths.

4. **Dependencies**
   - dependencies removed;
   - duplicate-purpose dependencies consolidated;
   - dependency changes intentionally not made and why.

5. **Legacy**
   - legacy components found;
   - which were removed;
   - which remain and why.

6. **Intentionally unchanged**
   - candidates reviewed but preserved;
   - reason removal or simplification could not be proven safe.

7. **Verification**
   - tests run;
   - builds run;
   - lint/typecheck/static-analysis/security checks run;
   - their results.

8. **Limitations**
   - areas that could not be safely optimized;
   - missing coverage;
   - unavailable environment/tooling;
   - external constraints.

9. **Before/after statistics**, when they can be measured reliably:
   - file count;
   - source line count;
   - dependency count;
   - test count;
   - production/build artifact size;
   - other project-relevant metrics.

Never invent statistics.

Use the same counting method for before and after values.

### Final principle

When choosing between:

- preserving working code whose necessity is uncertain;
- deleting code because it appears unnecessary;

preserve the working behavior until the code is proven unnecessary.

The final goal is a codebase containing only the complexity required to implement the project's current functionality: as small, clean, understandable, maintainable, and efficient as reasonably possible, without functional regressions.

## Mandatory milestone exit gate (M0 and every later M stage)

After the functional work and planned acceptance activities of **each milestone** (M0, M1, M2, M3, M4, and every future M stage), but **before** declaring the milestone complete or moving to the next milestone:

1. Open or use the milestone-specific exit-audit issue. Every milestone added to the roadmap must have a corresponding audit/review exit task; do not invent issue numbers or claim an issue exists before creating it.
2. Perform a **full, repository-wide audit, safe refactoring, and code review**, following **all** requirements in the protocol above. This is actual implementation work, not only recommendations or a review of changed files.
3. Complete both required **full passes**: the first audit/refactoring pass and a second pass over the already-refactored **entire** repository. Keep behavior-preserving changes separate from unrelated features.
4. Fix demonstrated bugs and implement justified safe simplifications. Record risky/deferred changes and reasons for intentionally unchanged code. Run relevant checks after coherent change groups.
5. Run the complete applicable verification suite on final code: formatting, lint, type checks, unit/integration/regression tests, production build, deterministic seeded match tests, simulation statistics and game-state invariants, save/import/migration tests, browser compatibility (including real Safari where available), dependency/security checks, CI and dataset provenance/license validation. Do not claim checks were run when tooling, data or platforms were unavailable.
6. Record a milestone-specific audit and code-review report with scope, findings, implemented changes, deliberate non-changes, tests/CI evidence, limitations, and reliable before/after metrics. Link the report/PR and successful final-main verification to the exit issue.
7. Only then mark the exit issue and milestone complete. Missing evidence or failing required checks block milestone closure; a separately approved limited-acceptance release does not imply that the milestone exit gate passed.

This rule applies automatically to all future milestones without a repeated owner request. It is triggered by completing milestone work, not by an invented calendar deadline.

## README style and scope

- Preserve the README's established Russian, conversational, lightly ironic football-manager voice. It is an introduction for players, not an engineering changelog.
- Update it for meaningful player-visible capabilities and honest current limitations, using the existing headings and narrative style. Keep the text compact; do not accumulate dated progress diaries, PR numbers, commit hashes, CI reports, internal source-journal versions, or milestone acceptance mechanics there.
- Put detailed history, technical gates, research and architectural decisions in ROADMAP, ADRs, issues and pull requests instead. Never describe a preview feature as a released or fully accepted game.

## Repository workflow and security

- Use short-lived feature branches and reviewed pull requests; do not develop directly on `main`. Keep changes focused and do not introduce unrelated formatting churn.
- Read the relevant roadmap, architecture documents and existing code before modifying an established subsystem. Update durable documentation when interfaces, invariants, persistence or major decisions change.
- Add tests for meaningful behavioral changes and regressions. Never weaken required checks merely to make CI pass. Confirm availability of required checks before declaring success.
- Never commit credentials, tokens, signing material, private data or production saves. Apply least-privilege permissions in CI; pin third-party GitHub Actions to immutable commit SHAs when introducing workflows.
- Browser storage, imported data, URLs and save files are untrusted inputs. Bound computation and memory use and avoid blocking the UI with lengthy simulation; use workers where justified by measurement.
- Browser connectivity may be required by the approved product design; any new network integration still requires explicit threat-model, privacy, source-license, CORS, failure-mode and backup review. **Bank of Russia daily XML** is the sole approved FX source (one immutable quote snapshot per real calendar login date); no Google Finance scraping or fallback. Do not treat internet access as permission to overwrite or lose browser-local career data.
- Do not add platform-specific assumptions to the game simulation core. Keep any future Tauri or hosting adapters separate from authoritative game rules.

## App icon source artwork

- When the project owner provides a new app icon as a PNG and identifies it as the app icon, treat that exact PNG as the canonical source artwork.
- Keep that source as the original raster PNG. Do not trace, vectorize, redraw, restyle, recreate, or convert it to SVG, vector PDF, Android VectorDrawable, SF Symbol, or any other vector representation unless the project owner explicitly requests it.
- Do not overwrite, recompress, optimize in place, or otherwise rewrite the canonical PNG. Keep the uploaded source unchanged.
- Platform-required derivatives may be generated only as raster derivatives of that PNG. Resizing and required raster packaging/container formats such as PNG size variants, ICO, or ICNS are allowed, but the visible artwork must remain unchanged: no cropping, padding, color changes, removed details, or other design edits unless explicitly requested.
- If an older icon in another format is currently canonical, keep it until the project owner explicitly supplies a replacement PNG as the new app icon. Once supplied, that PNG becomes the canonical source and the asset pipeline should derive required icons from it rather than converting it to a vector source.

### CI/CD Continuity Policy

- Pending, queued, or running GitHub Actions workflows are temporary execution states, not terminal development blockers.
- Never terminate an otherwise productive development session solely because CI is running.
- Continue independent high-value implementation, testing, review, or remediation while awaiting CI results.
- Follow the protected auto-merge decision procedure above: arm while enforced CI is pending only after all other gates pass; use protected exact-head squash when clean; diagnose concrete blockers.
- Use event-driven workflows for deterministic downstream integration and release steps where appropriate.
- When no independent work remains, use bounded, resource-efficient waiting where supported by the execution environment.
- Resume from existing workflow results without restarting completed work.
- Do not repeatedly poll unchanged workflow states or unnecessarily restart workflows.
- Preserve all required checks, independent approvals, repository protections, security boundaries, full repository-wide audits, and release acceptance criteria.
- If execution limits prevent further waiting, persist exact workflow IDs, commit SHAs, PR numbers, pending checks, and the next executable action in the canonical checkpoint.
- Distinguish temporary CI dependencies from genuine external blockers requiring owner intervention.
