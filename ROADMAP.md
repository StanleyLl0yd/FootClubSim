# FootClubSim roadmap

> Planning document, updated **2026-12-09**. **M0 closed 2026-10-15; M1 closed 2026-12-09. M2 is active; formal exit #4 remains OPEN.** The single-season Playable Preview is publicly accessible on [GitHub Pages](https://stanleyll0yd.github.io/FootClubSim/) as a **test preview**. Owner manual acceptance [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488) is **ACCEPTED / CLOSED** for the single-season product prototype. [Final acceptance ADR-0010](docs/adr/0010-m0-final-acceptance.md). The owner-approved [M0/M2 gate boundary](docs/adr/0006-m0-m2-acceptance-boundary.md) separates M0 source/contracts acceptance from M2 playable rosters and executable authentic rules.

## Controlling development strategy · 2026-12-04

[ADR-0014 — Game-First, Gameplay-Driven, Release-Oriented Development](docs/adr/0014-game-first-development.md) controls ordinary engineering prioritization. ADR-0011–0013 and all approved milestone, security, rights and release obligations remain binding. M1 functional acceptance (P3/P5 9/9), both complete repository audits (964/964 final files), security/source review and final exact-main verification are complete. [M1 final acceptance](https://github.com/StanleyLl0yd/FootClubSim/issues/3#issuecomment-7548951265) closes #3; M2 development is now active. Do not reopen accepted research without a concrete defect or applicable requirement. Keep #155 separate and OPEN until its actual release evidence exists.

**Product delivery order within the approved milestones:** M2: coherent playable 16-club personnel pack, applicable verified competition rules, squad/eligibility/tactics/AI and complete season flow; M3: complete transfers, loans, contracts, finances, staff, training, scouting and granular delegation through canonical career transactions; M4: multi-season transitions, aging/development, retirement, youth, AI recruitment, manager career and applicable promotion/relegation; M5–M6: usability, accessibility, performance, recovery, save-contract freeze, #155 and stable release. Improve Russian UI, club dashboard, actionable inbox and functional management navigation alongside each slice rather than deferring all usability to M5. No empty feature tabs or claims of completed gameplay based solely on internal models.

Measure progress by working player journeys and released playable capabilities. Prefer one default engine; deterministic replay, security and source rights are not optional. Preserve authorized preview save flexibility under ADR-0012 and M1 acceptance under ADR-0013. Earlier roadmap status and preservation wording is historical where superseded by these decisions. No M2 or stable acceptance is inferred from this strategy. See [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4) for the M2 checkpoint.

## Post-M1 product gaps and delivery priorities · 2026-12-09

M1 exit [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3#issuecomment-7548951265) is complete; the actual current M2 state is tracked in [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4). These are explicit product gaps and prioritization guidance under ADR-0014, not new release gates or a reduction of existing gates.

| Gap / risk | Remediation and observable outcome | Scope |
|---|---|---|
| Synthetic preview personnel, incomplete authentic rules | Produce the versioned rights-reviewed fictional personnel pack for all 16 clubs; integrate verified applicable rules, eligibility, AI lineup selection and standings into the actual career; keep unknowns explicit. No research-only rows or fabricated rules in accepted content. | M2: #15, #91, #4 |
| Thin manager decision loop | Give the player meaningful squad and tactics choices, next-match availability, actionable opponent information and match feedback; make manager skills affect relevant decisions and permit manual or independently delegated lineup/tactics control with visible authority. | M2: #76, #58, #4 |
| Limited UI and discoverability | Start the coherent club-manager visual system and workspace in M2: dashboard, compact navigation, active club, squad/tactics, league and match centre; extend with working M3–M4 management sections. Readable tables, keyboard access, responsiveness and actual game-state actions throughout; no dead tabs. | M2 focused redesign and career entry delivered; M3–M4 expansion; M5 final polish |
| No playable club economy or complete delegation | Deliver complete transfer/loan, contract and budget transactions with eligibility, registration, AI and persistence, then staff, training, scouting and granular delegation. Preserve approved RUB-only accounting and CBR FX boundaries. | M3 |
| One-season ceiling and low replayability | Link season transitions, aging, development, youth, retirement, AI recruitment and manager progression into repeatable career play. Test consecutive seasons and invariant preservation, not isolated rollover helpers. | M4 |
| Historical engine complexity, brittle tests, integration debt | One authoritative playable engine; no new legacy support or engine experiments without need. Reuse accepted evidence; use semantic UI regression assertions, coherent PRs, and targeted remediation; preserve mandatory exact-head/main CI and whole-repository milestone audits. | Ongoing |
| Unfinished release-grade save recovery | Keep the supported active format coherent, disclose intentional preview incompatibility; freeze a release contract and verify native lifecycle, recovery, quota/eviction and backup under #155 before applicable release acceptance. | #155; M5–M6 |

**Execution order:** squad availability, explicit matchday selection and focused workspace redesign are deployed to the playable preview; the unified career entry has passed its protected PR gates. Advance personnel and rules prerequisites in parallel with independently executable M2 player journeys, beginning with actionable matchday eligibility feedback. Final exact-main verification is tracked in #4. Use sufficient verified facts within the existing source/rights obligations; do not allow missing optional data or redundant research to halt unrelated work. Complete M2 functional acceptance, both mandatory repository-wide audit passes and final verification, then proceed to M3. Maintain the checkpoint with verified integration/publication evidence and explicit blockers. Do not reopen completed M1 work without cause.

**Product evidence:** track observable capabilities (16/16 playable vetted clubs, coherent 240-fixture season, legal squad/AI choices, actual manager-skill effects and delegation; later complete transfer/contract/finance transactions and consecutive seasons). These indicators complement rather than replace formal acceptance. A ten-season scenario may be useful for M4 validation if proportionate; it is not an additional binding gate.

## Owner-approved architectural freedom · 2026-11-10

The sole active player explicitly approved substantial changes to **gameplay algorithms, rules, data parameters, UI structure and persistence schemas**, including incompatible new versions. [ADR-0012](docs/adr/0012-owner-approved-architecture-evolution.md) supersedes the assumption that v188 and its save schema are permanent constraints. The preferred path is **one improved new playable engine**, not indefinite side-by-side experimental models. **Prototype game saves may be lost, reset or made incompatible without migration during this single-user development phase**, as explicitly authorized by the owner. Keep deterministic gameplay and full-season CI, but do not let legacy v188 career preservation block new algorithms or schema redesign. When approaching final ROADMAP acceptance and any stable release, freeze the save contract and complete real-browser persistence/recovery/quota/eviction tests in #155. See the M1 technical status below for gate acceptance and issue closures.

## Owner-approved M1 acceptance rebaseline · 2026-11-25

[ADR-0013](docs/adr/0013-m1-game-first-acceptance.md) is the controlling M1 acceptance scope. The owner approved all five game-first decisions: medical v5 sufficient subject to evidence, coherent 240-fixture season without external clinical/KDK authority, 10,000+ final-engine games and independent lawful aggregate validation, ordinary browser recovery and measured performance with extreme storage cases deferred to #155, and autonomous evidence-based technical signoff. P3/P5 is now **9/9 ACCEPTED** after [P3-4](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-7272120675), [P5-2/P5-4/P5-5 technical signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7272133436) and [P5-3 independent evaluation](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7337954340). The scope decision alone did not accept any gate. Both full repository audits, security/source review, exact-head and exact-main CI were completed on 2026-12-09. M2 development is active; M2 formal acceptance and stable release remain separately gated.

## M1 technical status · 2026-12-03

P1 [#27](https://github.com/StanleyLl0yd/FootClubSim/issues/27), P2 [#28](https://github.com/StanleyLl0yd/FootClubSim/issues/28), P3 [#29](https://github.com/StanleyLl0yd/FootClubSim/issues/29), P4 [#30](https://github.com/StanleyLl0yd/FootClubSim/issues/30#issuecomment-7280055139) and P5 [#31](https://github.com/StanleyLl0yd/FootClubSim/issues/31) are **ACCEPTED / CLOSED**. P1 recorded 9/9 main checks, 1230/1230 tests and zero AST purity violations across 164 core TypeScript files. [P1 signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/27#issuecomment-7281932351)

P5-2 [refreshed evidence](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7342656138) binds the 11,520-game development cohort to verified protected main `bdd85950efe30679eb999b9b9c04dc71d9dbff4f`. P5-3 [ACCEPTED](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7337954340) on `2b02ce5e9d1737f989b1fdde2b09508ecd32fedc`: first frozen one-shot independent cohort against the 2021/22 regular season (48 careers / 11,520 fixtures), mean 641.333 goals vs 639 factual credited goals in 240 regular-season fixtures, +0.3651%, frozen ±20% PASS. Exposed 2022/23–2025/26 seasons remain excluded. No external inquiries, source archive, retuning or reruns. Both full repository exit audits were subsequently completed (2/2); see [M1 final acceptance](https://github.com/StanleyLl0yd/FootClubSim/issues/3#issuecomment-7548951265). No M2/stable release acceptance.

## Game-first scope freeze · 2026-11-23

**Owner direction:** FootClubSim is a football manager. Stop expanding the medical
model beyond what is required for ordinary, playable football. Keep the current
**medical v5 default** for new careers: injuries, eligibility, substitutions and
persistent results continue to work through the existing replay/CAS path. Do not
expose medical v6-v8 as user-selectable onboarding experiments or build new
concussion, clinical clearance and referee-authentication exceptions absent a
demonstrated game-breaking problem. Existing versions and regression tests remain
in the repository for compatibility; no unverified exception is enabled.

Draft [#544](https://github.com/StanleyLl0yd/FootClubSim/pull/544) and
documentation-only [#542](https://github.com/StanleyLl0yd/FootClubSim/pull/542)
were closed unmerged. Product work now prioritizes useful manager actions and
feedback: squad/tactics, opponent scouting, league season flow, match reports and
the later club-management loop. The first bounded improvement is a read-only,
source-backed pre-match form/head-to-head overview, not another match engine.

P3-1 through P3-4 were subsequently accepted under ADR-0013 and #29 is closed.
M1 exit #3 was subsequently accepted and closed on 2026-12-09. The accepted nine-block matrix remains binding. The two full repository audits,
source/rights checks and final CI were completed, not waived. M2 acceptance and any
stable release are prohibited until their explicit gates are satisfied. The historical 2024/25 holdout is exposed and excluded from independent evaluation; the separate 2021/22 one-shot was subsequently completed and accepted. The separate owner decision was made on 2026-11-25 in ADR-0013; its revised criteria now control M1 while all other gate boundaries remain intact.

## Product-first reorientation · 2026-11-05

The owner directed active development toward a **working game**, not more low-frequency referee, medical, or disciplinary edge cases. [ADR-0011](docs/adr/0011-playable-first.md), [product task #478](https://github.com/StanleyLl0yd/FootClubSim/issues/478).

**Implemented vertical slice (on the existing v188 engine):** create a manager → choose among 16 fictional clubs → choose XI/tactics → play and resume a season → inspect 30 rounds/240 results and provisional table → export/import complete career. The approved playable synthetic pack remains separate from the immutable M0 catalog. [#478](https://github.com/StanleyLl0yd/FootClubSim/issues/478) tracks the initial #479–#486 implementation; [#492–#495](https://github.com/StanleyLl0yd/FootClubSim/pull/495) added owner-driven improvements. Automated evidence does not replace manual product acceptance.

**Deferred until a functioning playable preview:** rare Law 5 returns, clinical authority edge cases, KDK appeals/cancellations, unusual late rescheduling, and research-level statistical calibration. Preserve existing implementation, regression checks, original save formats and rights boundaries; do not merge a failing PR. Open historic P3/P5 gates stay OPEN, not artificially accepted. This decision authorizes **M1 player-facing prototype work** now, without falsely signing off M1 exit #3 or M2 release compliance. Any changed formal milestone gates require an explicit documented re-baseline, not silent checklist edits.

**Owner product acceptance was explicitly granted on 2026-11-09:** [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488#issuecomment-6750231567). Do not claim every manual checkbox was independently run. This product sign-off neither closes M1/M2 nor satisfies real Safari lifecycle/download and quota/eviction checks [#155](https://github.com/StanleyLl0yd/FootClubSim/issues/155).

## Player-facing navigation · 2026-11-09

Two in-page workspaces: **«Тренер и клуб»** for onboarding and club selection, **«Сезон»** for active competition. The canonical v188 season stays mounted while hidden; save/restore and full archive controls are shared in an expandable panel. Creating, loading or importing a career opens the season automatically; starting a new career returns to setup. No browser routes, persistence schema migrations or match-engine changes.

**M2 UI direction (owner requested a current, convenient and visually coherent game interface on 2026-12-09).** Begin the real club-manager workspace in M2, not M5. The existing two-workspace preview is transitional. The supplied owner concept is a visual direction, not a fixed final design: navy/slate surfaces, green accent, persistent left navigation, current club and season, dashboard with actual next match, league position, form, actionable events and Continue. No copied concept numbers or inactive future features. The first M2 workspace slice uses real existing sections, opens the roster/calendar directly, keeps all career controls mounted and uses responsive navigation; separate focused views and a consistent theme are subsequent usability work. First refresh outdated public copy and build presentation; then deliver a shared visual system and working club dashboard, compact management navigation (desktop side navigation with a narrow-screen equivalent), current club identity, next-match/league status, squad, tactics, calendar/table and match-centre views. Show meaningful actions and alerts from actual game state; keep developer/replay diagnostics and archive management secondary. Preserve keyboard access, responsive data tables, readable hierarchy and local career integrity. Use the owner's earlier visual examples when they are available; do not claim a match to unretrieved references. Treat visual layout choices as design proposals until player feedback. Ship usable M2 sections alongside gameplay rather than postponing the redesign until the entire economy is implemented.

Extend the same workspace navigation with dedicated **transfers, finances, contracts and staff** sections as their M3 game functionality becomes available (the M2 lineup/tactics delegation belongs to the existing coaching workspace). M4 adds multi-season career views. M5 is final refinement, accessibility, performance and release UX, not the first visual redesign. Avoid dead tabs or an ever-growing season page. Verify keyboard tab access, responsive layout and an entire v188 season with reload and full archive restore; manual product acceptance [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488) is ACCEPTED for the prior preview baseline.

## Playable Preview: published state and owner-feedback backlog · 2026-11-09

**Published test build:** [GitHub Pages](https://stanleyll0yd.github.io/FootClubSim/). Initial preview [#495](https://github.com/StanleyLl0yd/FootClubSim/pull/495) has since been superseded by [#497](https://github.com/StanleyLl0yd/FootClubSim/pull/497) (club badges and actor teams), [#498](https://github.com/StanleyLl0yd/FootClubSim/pull/498) (measurable versioned formation influence), and [#499](https://github.com/StanleyLl0yd/FootClubSim/pull/499) (final-round leader congratulation). GitHub Actions publication is confirmed for that preview history. Independent HTTP verification is separate; the owner subsequently accepted the single-season preview in #488 without attesting every manual checkbox.

**Implemented after the first owner playthrough; owner retest still required:**

| Owner finding | Integrated change | Evidence / outstanding check |
| --- | --- | --- |
| Starting an unsaved career raised `NOT_FOUND` | Start-season persists the new active career safely | [#492](https://github.com/StanleyLl0yd/FootClubSim/pull/492); owner retest |
| Other clubs' fixtures required manual clicks | Automatically simulate opponents up to the next user's fixture, including the final season tail | [#493](https://github.com/StanleyLl0yd/FootClubSim/pull/493); owner retest |
| Table lacked W/D/L; XI had no formation selector | Show wins/draws/losses; select and persist a formation with a schematic XI field | [#494](https://github.com/StanleyLl0yd/FootClubSim/pull/494); actual match effect subsequently added in [#498](https://github.com/StanleyLl0yd/FootClubSim/pull/498), owner verified |
| No title celebration, limited match history, tactics reset between matches | Read-only mathematically guaranteed title display, event-derived own-match reports, carry forward eligible XI/formation/pressing/tempo | [#495](https://github.com/StanleyLl0yd/FootClubSim/pull/495); owner retest |
| New careers repeated the same league positions; lineup controls overlapped | New-career Web Crypto seed, preserving each stored seed; responsive XI/tactics layout | [#495](https://github.com/StanleyLl0yd/FootClubSim/pull/495); 390/768/1280 px automated checks passed, owner retest |

**Owner-feedback implementation status.** A fixed defect is not formal M1/M2 closure or completion of all nine PP checks. Owner confirmed badge/team labels and formation effects in [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488). Final-round congratulations were corrected in #499 but still await a retest on the owner's archived season. Role-aware XI suggestion in [#500](https://github.com/StanleyLl0yd/FootClubSim/pull/500) is an additional player-facing improvement, not an accepted release gate.

| Priority | Work and owner-visible completion criterion | Existing tracking |
| --- | --- | --- |
| **P0 — tactics (implemented, owner verified #498)** | Trace the selected formation through the UI → versioned tactical plan → canonical v188 match input → chance/position/role evaluation. Verify whether it has a gameplay effect rather than just being stored/displayed. Use paired identical pre-match states and seeds, then a sufficiently sized seed cohort with reproducible aggregate changes in events/xG/chances, meaningful role fit and documented uncertainty. If the current runner ignores formation, implement an explicit versioned, tested gameplay effect **without rewriting existing careers**. A single unchanged score is not proof of no effect, nor must every tactical change force a different score. | [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488), M1-P2 [#28](https://github.com/StanleyLl0yd/FootClubSim/issues/28), M1-P5 [#31](https://github.com/StanleyLl0yd/FootClubSim/issues/31), [ADR-0007](docs/adr/0007-match-tactics-multicurrency.md) |
| **P1 — club badges (implemented, owner verified #497)** | Reuse the **already approved 16 original abstract circular badges** (not real club crests) with stable club IDs. Show both teams' badges in match headers, a player's team badge in each match-event row, and consistent identities in fixtures, tables and club-selection UI. Verify contrast, sizes 16/20/24/32 px, accessibility/alternative labels, and real-browser layout. Club badge designs exist in [ADR-0005](docs/adr/0005-liga-prikolov-brand-and-personnel.md); their use in the main playable match/fixture/table UI is **owner verified**; broader accessibility review remains open. | [#87](https://github.com/StanleyLl0yd/FootClubSim/issues/87), [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488) |
| **P1 — match-event ownership (implemented, owner verified #497)** | For each shown goal, own goal, penalty, card or dismissal, make the actor's club identifiable by badge and accessible team name. Distinguish an own-goal offender's team from the **beneficiary** of the credited goal. Source participant/team/minute/type from the authoritative v188 ledger; do not synthesize possession, corners, fouls or other unavailable statistics. Verify home/away, own-goals, penalties and scorer records against replay. | M1-P4 [#30](https://github.com/StanleyLl0yd/FootClubSim/issues/30), [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488) |
| **P1 — usable lineup and reports (XI adviser implemented #500; owner retest and accessibility review open)** | Retest XI/formation/tempo/pressing controls and report tables with real player input at narrow and wide widths, keyboard and screen-reader navigation; no text overlap, clipped selector or horizontal overflow. Continue to preserve the last legal XI/tactics and show unavailable-player replacements explicitly. Verified UX problems belong in the **current Playable Preview**, not deferred wholesale to M5. | [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488), M5 [#7](https://github.com/StanleyLl0yd/FootClubSim/issues/7) |
| **P1 — season diversity / competitive balance (open)** | Reproduce the former fixed-seed repetition and confirm that **new** careers now use different stored seeds while existing ones replay identically. Analyze multiple independent full-season seeds, mirrored clubs/opponents where appropriate, table-position variability and chances/xG/goal distributions; distinguish true club-strength bias from one or two observed seasons. No forced winners, hand-tuned table positions or retroactive match rewrites. Statistical realism and reference calibration remain separate formal M1-P5 gates. | [#495](https://github.com/StanleyLl0yd/FootClubSim/pull/495), [#31](https://github.com/StanleyLl0yd/FootClubSim/issues/31) |
| **P2 — approved personnel (open M2 gate)** | Replace current preview-generated names only through a **new versioned, vetted M2 catalog** with verified player/staff roles and positional eligibility. The 46 approved «Надир» characters include **26 footballers, 12 coaches, 2 executives and 6 support staff**, not 46 footballers. Do not rename the immutable 23-player synthetic seed or silently migrate prior IndexedDB careers. | [#91](https://github.com/StanleyLl0yd/FootClubSim/issues/91), [ADR-0005](docs/adr/0005-liga-prikolov-brand-and-personnel.md), M2 [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4) |

**Completion policy:** each item needs an attributable source/engine or UI change, relevant reproducible core/browser regression checks, and a new owner observation where user experience is involved. Record owner feedback in [#488](https://github.com/StanleyLl0yd/FootClubSim/issues/488) and link implementation PRs. This backlog **does not silently alter the nine already approved PP-1–PP-9 criteria**, close their manual checklist, re-baseline M1/M2, or waive source rights. Preserve old IndexedDB careers and archive/replay/CAS formats unless an explicit versioned migration is approved. A public Pages test deployment **is not a stable release**; [#155](https://github.com/StanleyLl0yd/FootClubSim/issues/155), M1 [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3) and M2 [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4) remain independent gates.

## Independent acceptance tracks · owner approved 2026-11-09

The [Playable Preview acceptance specification](docs/PLAYABLE_PREVIEW_ACCEPTANCE.md) defines the nine agreed product criteria and owner manual walkthrough. **The preview is ACCEPTED by the owner (#488); the manual checklist records only specifically observed actions.** This product gate does not amend the formal milestone requirements.

| Track | Acceptance basis | Current status |
| --- | --- | --- |
| **M1 technical engine** | All P1–P5 criteria, P3/P5 matrix and two full whole-repository exit audit passes in [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3) | **ACCEPTED / CLOSED #3**; P3/P5 9/9 accepted, exit audits 2/2, final exact-main 9/9 |
| **Playable Preview product** | Coherent single-season manager journey, save/recovery, real-browser evidence and separate owner manual sign-off | **ACCEPTED / CLOSED #488**, independent of M1/M2 and release gate #155 |
| **M2 formal competition** | Verified sporting rules/provenance/rights, league restrictions, full M2 acceptance and two exit audit passes in [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4) | OPEN; not inferred from the prototype |

A Playable Preview may be internally accepted while M1 stays open under ADR-0011, but it does not close M1, M2 or [release/storage gate #155](https://github.com/StanleyLl0yd/FootClubSim/issues/155). No public playable or stable release is authorized by approving preview criteria.

## Product contract

- Browser-first, **internet-connected** Russian-language single-player football **club management** simulation; mandatory offline gameplay is **not** required. Deterministic calculations and local career saves remain separate from network-dependent Bank of Russia rates ([ADR-0008](docs/adr/0008-online-daily-fx-rounding.md)).
- Owner-approved initial playable league: the fictional **«Лига приколов»**, with club display names formed through antonyms/semantic inversions of the 16 current RPL 2026/27 clubs, **but sporting rules, quotas, standings, discipline and limits taken from genuinely verified effective RPL/RFU/IFAB regulations**. All sixteen fictional names and circular badge designs are owner-approved (2026-10-14); factual squad licenses, registration accuracy, full sporting rules and exceptions remain unverified. See ADR-0005. See [ADR-0004](docs/adr/0004-liga-prikolov-rpl-rules.md) and [ADR-0005](docs/adr/0005-liga-prikolov-brand-and-personnel.md). Other competitions may have reduced non-playable representation, with official promotion/relegation rules required if modeled.
- The application computes matches automatically; **no 2D or 3D match visualization** is planned for the initial milestones.
- Prioritize macOS Safari and Windows Chrome/Edge, then compatible desktop browsers. No dedicated Linux application.
- All career calculations take place locally. OCI/backend is optional and never required for single-player gameplay.
- Public source, **all rights reserved**, no open-source license; no third-party football data/assets without verified rights.
- Maintain an independent and reproducible match engine, a versioned starting dataset, and versioned persistent career saves.
- Version numbers, when introduced, are numeric-only (no alpha/beta/rc suffixes).
- Match reality is judged against recorded simulation events and reproducible aggregate measurements, not hand-tuned preferred scores.
- **Configurable responsibility delegation:** the player initially controls all implemented coaching/director duties, but independently chooses who decides each area. Club staff cannot silently take over manual areas. Owner-approved principle: [ADR-0002](docs/adr/0002-configurable-delegation.md); implementation [#58](https://github.com/StanleyLl0yd/FootClubSim/issues/58).
- **Manager identity at career start:** the human chooses an ex-professional, a formally educated/self-taught football theorist with no pro playing career, or a custom **point-allocated** skill profile; the game generates a relevant, believable fictional biography before club selection. Accepted principle: [ADR-0003](docs/adr/0003-manager-origins-biographies.md); implementation [#76](https://github.com/StanleyLl0yd/FootClubSim/issues/76).

## Milestone gates

M1 P3/P5 priorities are tracked in the [nine-block functional closure matrix](docs/M1_P3_P5_ACCEPTANCE_MATRIX.md). Its nine tracked groups are **not** a substitute for P1/P2/P4 or the two mandatory repository-wide M1 exit audits.

**After functional work and acceptance for M0 and every subsequent M stage**, perform a full two-pass whole-repository audit, safe refactor and code review per [AGENTS.md](AGENTS.md). A milestone is not complete until its exit issue contains the report and available CI/test/security evidence. Do not equate a green PR with passing the exit gate.

| Stage | Planned result | Mandatory exit |
| --- | --- | --- |
| M0 (closed 2026-10-15) | Requirements, architecture, data contracts, match specification, provenance policy, tooling and M1 backlog; closed after exact-main CI, with explicit pre-release deferrals under ADR-0010 | [#2](https://github.com/StanleyLl0yd/FootClubSim/issues/2) |
| M1 | Reproducible, headless 11v11 event-driven match engine, tactical input and statistical calibration | [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3) |
| M2 | Formally accept the «Лига приколов» season under verified authentic RPL/RFU/IFAB sporting rules, original fictional clubs, licensed/provenanced data, and durable saves. The playable prototype is tracked separately. | [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4) |
| M3 | Transfers, contracts, finances, training, scouting foundation and AI club choices | [#5](https://github.com/StanleyLl0yd/FootClubSim/issues/5) |
| M4 | Multi-season careers, player aging, academy/regens, promotion/relegation and modeled external market | [#6](https://github.com/StanleyLl0yd/FootClubSim/issues/6) |
| M5 | Refined Russian UI, accessibility, performance, optional PWA install, online update UX and recovery | [#7](https://github.com/StanleyLl0yd/FootClubSim/issues/7) |
| M6 | Stable numbered release and optional macOS/Windows desktop packaging after explicit feasibility review | [#8](https://github.com/StanleyLl0yd/FootClubSim/issues/8) |

## M0: foundation and acceptance

**Closed 2026-10-15** under [ADR-0010](docs/adr/0010-m0-final-acceptance.md), with successful final verification of `f71b7873448b3043a0ab8de463259d3f854e7729` recorded in completed [issue #2](https://github.com/StanleyLl0yd/FootClubSim/issues/2). The explicit limited-browser M0 acceptance preserves **NOT TESTED** pre-release blockers in [#155](https://github.com/StanleyLl0yd/FootClubSim/issues/155); legal/real-roster rights remain in #15/#87/#91. This was not a release sign-off; a **separate explicit M1 authorization was subsequently granted on 2026-10-15**. M1 was subsequently completed; M2 requires its own milestone gates.

See [M0 acceptance checklist](docs/M0_ACCEPTANCE.md).

- [x] Public repository, README and original-derived `AGENTS.md`.
- [x] Create non-optional audit issues for M0–M6.
- [x] **M0-only** product scope, platform and versioned architecture owner-accepted under [ADR-0010](docs/adr/0010-m0-final-acceptance.md). Actual numerical M1 tuning, legally cleared reference baselines, brand clearance and executable real RPL implementation are future separately tracked gates.
- [x] Define and validate the initial **original synthetic** player/club data contract and immutable seeded pack (16 clubs/368 players); M0 sign-off is recorded in [M0 acceptance](docs/M0_ACCEPTANCE.md), with release-specific risks carried forward. **This does not certify 2026/27 rosters.**
- [x] Owner approved **M0-only** deterministic match/fixture/input-output ledger, PRNG and **M1 calibration method**, not a running match generator or numerical targets. Reference baselines and tolerance bands require agreement **before M1 tuning** [#31](https://github.com/StanleyLl0yd/FootClubSim/issues/31).
- [x] M0 provenance/rights **risk inventory** and synthetic artifact boundary owner-accepted under [ADR-0010](docs/adr/0010-m0-final-acceptance.md); Wikipedia-first frozen revisions and official rules-source matrix established. **No legal trademark/data-rights clearance** is claimed; real player registrations, release permissions and executable real-RPL rules remain M2 gates [#15](https://github.com/StanleyLl0yd/FootClubSim/issues/15), [#87](https://github.com/StanleyLl0yd/FootClubSim/issues/87) and [#91](https://github.com/StanleyLl0yd/FootClubSim/issues/91).
- [x] Bootstrap TypeScript/Vite/React shell, locked dependencies and CI for types, ESLint, source formatting, tests and production build. Native Safari and Windows Edge smoke verification is also automated; exceptional storage cases remain tracked.
- [x] Owner explicitly accepted **limited M0-only** browser/storage evidence with ordinary Safari/macOS, Windows Chrome/Edge and Linux Chromium positive cases. Safari **true Private/full-app restart/native-download**, enforced quota and organic eviction are **NOT TESTED** and hard pre-release gate [#155](https://github.com/StanleyLl0yd/FootClubSim/issues/155), **not** passed or waived for the first playable career release.
- [x] Open a [prioritized M1 implementation backlog](docs/M1_BACKLOG.md) with dependencies and preliminary effort/risks.
- [x] M0 architecture accepted; remaining M1 simulation trade-offs, empirical calibration reference baselines and numeric bounds deliberately deferred to M1 backlog [#27](https://github.com/StanleyLl0yd/FootClubSim/issues/27) through [#31](https://github.com/StanleyLl0yd/FootClubSim/issues/31) and require separate owner authorization before any M1 development.
- [x] Two **complete sequential entire-repository audit passes** and justified safe fixes executed and documented in [M0 exit report](docs/M0_EXIT_AUDIT_REPORT.md), [PR #153](https://github.com/StanleyLl0yd/FootClubSim/pull/153) and [PR #154](https://github.com/StanleyLl0yd/FootClubSim/pull/154). Successful final exact-main CI is recorded in completed #2.

Later maintenance does not waive any unverified release task.

**Milestone boundary evidence:** M0 exit #2 completed with all seven exact-main checks. The owner **subsequently authorized M1** on 2026-10-15, and M1 source work now proceeds under #27-#31. M2/M5/M6 release blockers remain OPEN; M1 authorization does not automatically authorize M2 or a playable release.

## M1: simulation engine

**Historical player-facing M1 evidence (2026-11-09; superseded by later paired tactics and gate signoffs):** the canonical v188 browser path completes 240 scheduled matches and restores full career archives in Windows Chrome/Edge and macOS Safari. At that historical observation, the selected formation was stored and displayed but its effect had not yet been demonstrated. #498 and subsequent paired tactical evidence superseded that observation; P2 is accepted/closed. Reproducibility and source replay remain requirements; prototype save evolution follows ADR-0012. M1-P1–P5 and both repository exit audits have since been accepted and closed; final verification passed.

**Historical technical progress (2026-10-16):** M1 had progressed from deterministic clock, tactics and shot replay (#159-#165) to isolated versioned v8 medical/disciplinary/special-goal match events, independently replay-verified dossiers and season statistics, bounded 16-fixture atomic domain batches and a separate browser-local IndexedDB revision-CAS prototype. PR #218 and #219 are merged; all eight PR-head checks passed for each, including a dedicated **240/240 synthetic fixture** full-season workload (not gameplay calibration or production browser acceptance). The second Ubuntu/Node CI sample processed all 240 fixtures in 312.25 seconds using 16-fixture batches, 3,740,301 serialized journal bytes and independent final source/season verification; see [the v8 journal evidence](docs/M1_V8_SOURCE_REPLAY_JOURNAL.md) and [P5 #31](https://github.com/StanleyLl0yd/FootClubSim/issues/31). A late 16-fixture batch still took 28.25 seconds of synchronous Node CPU time; this explicitly **does not** certify main-thread browser responsiveness, durable real-quota/eviction recovery or production throughput.

**M1 exit completed on 2026-12-09:** both full repository audit/review passes, security/source review and final exact-main verification passed under [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3#issuecomment-7548951265). Extreme native-browser quota/eviction and release recovery evidence remain separately mandatory in #155. Protected-main governance was completed separately in [#217](https://github.com/StanleyLl0yd/FootClubSim/issues/217). No inferred third-party referee/medical/KDK authorization, authenticated source claims, official standings or playable RPL compliance is created by the synthetic v8 data. The original M0 pack and v3-v7 stored formats remain separate; **formal M2 acceptance and a stable release are not authorized**. Player-facing prototype work proceeds only within [ADR-0011](docs/adr/0011-playable-first.md).

**M1 START AUTHORIZED BY OWNER 2026-10-15.** The complete [M0 exit #2](https://github.com/StanleyLl0yd/FootClubSim/issues/2) and a subsequent post-M0 whole-repo review #157 are closed. Work started with [M1-P1 #27](https://github.com/StanleyLl0yd/FootClubSim/issues/27) via narrow, versioned, reproducible headless state-machine increments; the subsequently authorized playable-first work does not grant M2 registration/rules compliance or stable-release claims. M1 itself is now **CLOSED** after tasks #27–#31 and both mandatory full whole-repository exit audits under [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3) passed.



- Player match attributes and tactical roles with typed contracts.
- Seeded deterministic, replayable match action/event model independent of React.
- Coherent goals, assists, shots, xG, cards, injuries, substitutions, fatigue and disciplinary records.
- Match report generated from the same event log, including 0–0 and abandoned/error handling policy.
- Statistical calibration over a documented seeded sample against independently sourced reference distributions; record tolerances and variance, do not claim realism before evidence.
- Invariant/property and regression testing, bounded runtime, proper error reports.
- Whole-repository exit gate [#3](https://github.com/StanleyLl0yd/FootClubSim/issues/3).

## M2: «Лига приколов» with real RPL rules

**Owner source authorization, 2026-12-14:** [ADR-0015 — Practical Realism](docs/adr/0015-practical-realism-and-personnel-sources.md) applies the approved use of Wikipedia, Wikidata, Transfermarkt, WhoScored, FBref, RFU/RPL and club websites to a fictional management game. Use reliable eligible public prototype facts, original identities and independently authored gameplay attributes; explicitly model unavailable game-world fields. Deliver a coherent versioned 16-club pack rather than requiring complete confidential real-player registration dossiers. Actual football rules, provenance, source rights, brand screening, persistence, both full audits and protected release gates remain binding. No data or acceptance is implied by approval of sources alone.

**Owner-confirmed UI priority, 2026-12-10:** complete the current caution-risk and explicit matchday-selection slices, then prioritize a cohesive focused-view club-manager redesign before further ordinary feature work. Persistent navigation, working dashboard, separate squad/tactics/calendar/league/staff/match-centre screens, light/dark palette, actionable Continue, keyboard and narrow-screen access; preserve mounted career and uncommitted choices. Technical diagnostics remain secondary. The owner rejected the still form-first entry even after shared theming. Replace first launch with a dedicated game menu, explicit new-game and load actions, and separate manager and club creation steps; keep active career views and save authority unchanged. No dead future tabs, invented data, skipped CI, source/rights or milestone gates. Track actual browser journey verification and preview publication in #4.

**Active since 2026-12-09.** The preview now has a functional club workspace, replay-derived availability and caution risk, three optional manager skill effects, independently delegated lineup/bench and tactics, explicit matchday selection, source-linked automatic discipline for new careers, and adaptive computer-club starting tactics. These are working synthetic-preview slices, not formal competition acceptance; evidence and outstanding checks are tracked in #4. The opponent briefing includes the last five committed match scores, historical starting tactics, scoring leaders and registered opponent squad/role attributes with current known restrictions, never a future XI. The version-4 fictional personnel catalog is the default for new careers: 16 clubs, 416 players, 140 staff, version-bound biographies and numeric registration checks, with original modeled dates and minimum fixture spacing. Older catalogs remain selectable and exactly restorable. The formal source/rights, rule and milestone acceptance gates remain open. The squad and player profile expose accumulated appearances, starts and running match time from the committed physical clock; the club calendar links to exact played match reports. The principal remaining M2 gaps are formal review and acceptance of the date-frozen personnel pack (#91), remaining executable registration and competition rules (#15), and both mandatory full repository exit audits. Full data/rule acceptance and release gate #155 remain open.

- Russian-language desktop-oriented browser interface; **first create a manager profile** (former pro, theorist, or custom point allocation) with a seeded fictional biography to preview/accept, **then** pick a club. See [#76](https://github.com/StanleyLl0yd/FootClubSim/issues/76).
- Versioned **Wikipedia-first, multi-source 2026/27-inspired fictional personnel catalog for all 16 clubs**, with original names/ratings, declared 2026-10-14 game-world snapshot, evidence/estimate distinction, rights/provenance review and save compatibility under [#91](https://github.com/StanleyLl0yd/FootClubSim/issues/91).
- Season fixtures, fixtures chronology, results, standings and all actually verified RPL/RFU/IFAB executable rule data, with real eligibility, substitution, foreign-player, match/interruption and standings constraints, not invented simplifications.
- Computer clubs select legal lineups and adapt tactics; absences and suspensions respected.
- Player's lineup/bench and tactics responsibilities are separately configurable: decide manually by default, or delegate to an eligible named club employee. Show decision authority and support manual takeover ([#58](https://github.com/StanleyLl0yd/FootClubSim/issues/58)).
- Simulate next event/tour rapidly, persist and restore game state, export/import career save. Preserve manager origin, competencies, accepted biography and its generator/template version across saves.
- Deterministic browser-local core with reliable network-error handling (mandatory offline play not required); tested Safari/Chromium compatibility.
- Whole-repository exit gate [#4](https://github.com/StanleyLl0yd/FootClubSim/issues/4).

## M3–M6 scope controls

M3 source decision: **CBR's official daily XML data is the sole approved FX input** (ADR-0009); Google is excluded, and no actual connectivity/rights tests are yet certified.

M3 introduces economy/transfer systems, training, staff and full per-area responsibility delegation (player/staff contracts, recruitment, training), plus practical effects of manager competencies on these real systems. **Owner-approved D07 (latest [ADR-0009](docs/adr/0009-rub-only-ledger-and-cbr-source-option.md))** requires a **RUB-only** internal ledger with all financial amounts posted to nearest **10,000 ₽**, even when contracts/deals use USD or EUR and **automatic currency conversion based on the official Bank of Russia daily XML rates**, using **one immutable daily snapshot** fetched at first game entry, with foreign -> RUB rounded to nearest **10,000 ₽** and any USD/EUR target conversion, **including EUR ↔ USD**, to nearest **1,000** target units, with date-pinned rates, no retroactive career changes and prior verification of Bank of Russia source attribution, applicable commercial reuse terms and actual browser CORS/adapter operation ([ADR-0007](docs/adr/0007-match-tactics-multicurrency.md), [ADR-0008](docs/adr/0008-online-daily-fx-rounding.md), [M3 issue #131](https://github.com/StanleyLl0yd/FootClubSim/issues/131)). The approved manager-profile wizard has been implemented in the authorized Playable Preview; gameplay effects and formal M2 acceptance remain separate in #76 and #4. Neither stage introduces multiplayer. M4 introduces additional modeled divisions/world clubs without promising fully playable foreign leagues. M5 introduces PWA polish, not a required backend. M6 desktop packaging is conditional on real benefit and platform acceptance; no dedicated Linux app is promised.

## Explicit exclusions until a future decision

- Real-time 2D/3D matches, 11v11 physical animation, live human-versus-human multiplayer.
- Mandatory hosted accounts, central game server or remote simulation.
- Scraping Transfermarkt or club/league pages without appropriate authorization.
- Shipping unlicensed crests, photos, player likeness collections, or third-party commercial data.
- Automatic importing of live real-world transfers into existing careers.
- Unverified promises about exact 2026/27 competition regulations: official sporting rules are the approved target for «Лига приколов», and every encoded rule/exception must be article-verified and frozen in a versioned pack before claiming exact compliance.

## Related documents

- [Architecture](ARCHITECTURE.md)
- [Model of data and career state](docs/DATA_MODEL.md)
- [Match simulation design](docs/MATCH_ENGINE.md)
- [Data provenance and rights](docs/DATA_SOURCES.md)
- [M0 exit criteria](docs/M0_ACCEPTANCE.md)
- [Prioritized M1 tasks](docs/M1_BACKLOG.md)
- [M1 calibration and evidence protocol](docs/M1_CALIBRATION_PROTOCOL.md)
- [Independent Playable Preview acceptance](docs/PLAYABLE_PREVIEW_ACCEPTANCE.md)
