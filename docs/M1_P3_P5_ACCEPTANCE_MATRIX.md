# M1 P3/P5 — nine-block functional closure matrix

**Status: 8/9 ACCEPTED; P3 4/4, P5 4/5. M1 and exit #3 OPEN, M2 prohibited.**
This is a *tracking subdivision* of existing [P3 #29](https://github.com/StanleyLl0yd/FootClubSim/issues/29) and [P5 #31](https://github.com/StanleyLl0yd/FootClubSim/issues/31), with the explicitly owner-approved M1 scope rebaseline in [ADR-0013](adr/0013-m1-game-first-acceptance.md). The revised executable criteria supersede conflicting older M1 requirements only. P1 #27, P2 #28 and P4 #30 are separately ACCEPTED/CLOSED. The two full repository-wide audits in exit #3 remain **additional independent M1 obligations**, not silently included in the nine.

The executable source of the nine records is `data/m1-p3-p5-closure-gates.json`. Every record begins **open**, despite extensive partial implementations and previously successful CI. Only move a gate to `accepted` after its entire current `criteria` list is demonstrated on the integrated playable engine, with exact-main SHA, evidence URLs and written technical acceptance by the owner-delegated engineering agent; no increment from a research-only or regression-only PR.

| Block | Acceptance area | Dependency | Current status |
| --- | --- | --- | --- |
| P3-1 | Unified match authority and physical XI | Independent | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-6603275980) |
| P3-2 | Medical events and exceptions | P3-1 | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-7270291103) |
| P3-3 | Discipline and match-specific suspensions | P3-1 | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-6826198408) |
| P3-4 | Complete two-team career chronology | P3-1, P3-2, P3-3 | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-7272120675) |
| P5-1 | Lawful comparable metric taxonomy | Independent | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-6799941107) |
| P5-2 | Final playable-engine statistical calibration | P3-1, P3-2, P3-3, P3-4, P5-1 | ACCEPTED — [refreshed exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7307014297) |
| P5-3 | Independent-seed game plausibility validation | P5-2 | OPEN |
| P5-4 | Integrated property, fuzz and recovery gates | P3-4 | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7272133436) |
| P5-5 | Accepted real-platform performance budget | P3-4 | ACCEPTED — [exact-main review](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7272133436) |

## Fastest safe execution order

1. **Completed:** earlier gated #430/#431 work and P3-1 source integration #468 are on protected main. Do not reopen closed integration work without a demonstrated regression.
2. **P3-1 through P3-4 ACCEPTED.** Preserve ordinary recovery and rescheduling on the frozen medical v5 default. External clinical/KDK input stays refused. Preserve existing tests and source history.
3. [P3-4 exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-7272120675) additionally verifies rescheduling, ordinary availability, source tamper refusal and native recovery; close #29 only after matrix integration.
4. **P5-1, P5-2, P5-4 and P5-5 ACCEPTED** on the final default engine; only all-type goals externally comparable, other categories explicitly excluded. The sealed holdout was not accessed.
5. **P5-3 remains OPEN.** Freeze exact engine/evaluation inputs, independent seeds, selected season, comparable category and thresholds before the one independent evaluation. Check only a public factual credited-goals scalar after freeze; no external source archive or supplier inquiries. Do not tune on its outcomes.
6. Even after all nine gates are accepted, keep M1 exit #3 open until P1/P2/P4 acceptance and **two genuinely complete repository-wide audit passes**, review, security, source/rights check and exact-main CI are recorded.

## Review and anti-drift contract

- Each functional PR must name one or more block IDs, cite which exact **criterion** it changes and include positive/negative cases. If no complete criterion changes, label it a supporting regression, not closure.
- Keep source/referee event authority, fantasy medical recovery and real clinical/KDK evidence separate. An internally derived deterministic referee may authorize fictional gameplay; it cannot prove real external sports rulings.
- Keep the synthetic outcome and published definitions separate: **open-play-only != all-goal**; generic blocked shots != provider-specific shots on target. No fabricated benchmark pass, invented source rights, external referee signature or approval.
- Maintain original journals/seed determinism, protected squash-only `main`, strict exact-head CI and exact-main rechecks. Historical 2022/23–2025/26 aggregate exposure is disclosed in ADR-0013; do not describe the game-plausibility evaluation as external certification or strictly blind.
- Record a gate's `verification` only after checking its content: `exactMainSha` (40-character SHA), `evidenceUrls` (real GitHub links) and `acceptedBy` (written acceptance source). A successful PR alone is insufficient.

## Next work (not closure claims)

- **P3-1 ACCEPTED:** [#468](https://github.com/StanleyLl0yd/FootClubSim/pull/468) unified the dense physical source and replayed stopped clock; explicit [3/3 review](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-6603275980) on `1b801aeedb5c3f34dbe3b4c9b624f9335f724fb7`, 9/9 required exact-main PASS. Preserve this contract while implementing P3-2/3/4.
- **P3-2 ACCEPTED:** [all-three-criteria exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-7270291103) on `b075dfac56f02600a2f5ac58b9e8bfe264443c1b`, 9/9 PASS. Frozen medical v5 ordinary injury/return, eligibility, substitution, both-team replay and native CAS verified; retain typed refusals and defer unsupported rare exceptions. P3-4 has since been accepted separately.
- **P3-3 ACCEPTED:** [all-three-criteria exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-6826198408) on `21bfe37906a905f94900c9475e1694fc6a7fc767`, 9/9 PASS. Replay-derived fictional holds and expiry affect both teams; unsupported official KDK/appeal claims are typed-refused, never inferred authenticated. This does not complete P3-4 fixture rescheduling or real external KDK integration.
- **P3-4 ACCEPTED:** [all-three-criteria exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/29#issuecomment-7272120675) on `0eea4e50f35a9dbcbfb52e70799bedece31f644b`, 9/9 PASS. canonical 240-fixture both-team chronology, ordinary eligibility and rescheduling, manual/automatic replay, atomic native recovery.
- **P5-1 ACCEPTED:** [exact-main all-three-criteria review](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-6799941107) on `80171eb86b5caeebf320a3a50e83c05ffbd0245c`, 9/9 PASS. The comparison covers 2025/26 published *all-type goals only*; every incompatible shot/xG/card/penalty/medical/outcome metric is explicitly excluded without claiming external license. Preserve this exact category freeze through later P5-2, not a blanket statistical calibration approval.
- **P5-2 ACCEPTED:** [refreshed all-three-criteria exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7307014297) on `0a8099c17858c9487e7dc25d421d403a8511ced7`, 11/11 PASS, 1230/1230 tests. Fresh [48-career development cohort](https://github.com/StanleyLl0yd/FootClubSim/actions/runs/46592143726) on the identical tree after #567 confirms unchanged results; [previous exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7280084342) and earlier evidence remain [here](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7272133436). 48 independent career clusters, 11,520 matches, all-type goals +6.27% within frozen ±20%; paired tactical and player sensitivity PASS.
- **P5-3:** OPEN; guard #559/#562 integrated. Exclude exposed seasons 2022/23–2025/26. The owner-approved 2026-11-30 simplification selects 2021/22 by the prior descending metadata rule. Execute one-time independent-seed evaluation after freeze, then check the public factual scalar; no provider inquiries, reference URLs or source archive, and no tuning on outcomes. No freeze introduced.
- **P5-4 ACCEPTED:** [all-three-criteria exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7272133436) on `0eea4e50f35a9dbcbfb52e70799bedece31f644b`, 9/9 PASS. 96 source fixtures, 720 independent mutation refusals, 96 stale refusals, 4 future requests, 4 exact pause recoveries, native CAS and full-season recovery.
- **P5-5 ACCEPTED:** [all-three-criteria exact-main signoff](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7272133436) on `0eea4e50f35a9dbcbfb52e70799bedece31f644b`, 9/9 PASS. real Chrome, Edge and Safari 240/240; prospective time/archive/memory budgets PASS, measured runner scope only.

Re-evaluate each gate when a genuinely integrated functional PR lands. Do not default to “nine remain” by habit, but do not decrement without complete and independently verified acceptance.
