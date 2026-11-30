# M1 P5-3 independent evaluation execution guard

**Prepared infrastructure only; not a freeze or an acceptance.** The
[controlling ADR-0013](adr/0013-m1-game-first-acceptance.md) and
[preregistered seed plan](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7164014965)
require independent evaluation after P5-2, not another development run.
Historical 2022/23, 2023/24, 2024/25 and 2025/26 aggregate exposure is disclosed.
A metadata-discovery search snippet unexpectedly revealed the 2022/23 aggregate
before freeze; [the incident is recorded in #31](https://github.com/StanleyLl0yd/FootClubSim/issues/31#issuecomment-7276781074).
That season is ineligible. No replacement season has been selected; synthetic
manifest test values do not nominate a real reference.

The new workflow has **no pull-request, schedule or manual-dispatch trigger**.
It runs only on the first protected-main introduction of
`data/research/m1-p5-independent-freeze.json`. That file intentionally does
not exist in this preparation PR. Changes to an existing freeze, deletion/reintroduction and reruns
fail the preflight; every simulation shard repeats admission before installing dependencies or executing the runner, including selective job reruns. Infrastructure failures require separately documented
review, not tuning or silently creating a new evaluation.

Before introducing the freeze, complete P3-4/P5-2 acceptance, review a
genuinely uninspected lawful historical reference and independently attributed
cross-check, and record the source URLs, 240-fixture population, credited-goal
taxonomy, source cutoff, prior-exposure review and rights review. Do not
read its outcome numbers to choose the season or threshold. The reference
metadata is not an automated guarantee of source independence or reuse rights.
If independence or lawful comparability cannot be established, leave P5-3 open.

Freeze schema version 1 contains `engineMainSha` equal to accepted P5-2
exact main, `objects` mapping the fixed engine/build/evaluation paths from
`scripts/m1_p5_independent_evaluation.py` to Git object hashes, `catalog`,
`profile`, all 48 `seeds`, `goalRelativeTolerance: 0.20`,
`previouslyExposedSeasons` and `reference` metadata. See the executable
validator for exact shape; no real target value belongs in the manifest.
The 20% broad relative all-type-goal limit is proposed for the independent
comparison before opening that reference, not a claim of general realism.

The workflow reuses the unchanged v188/v191 runner (catalog seed 2026,
medical 5, goals 2, calendar 2), 12 shards of four full careers,
seeds 200000001 + 30*i for i=0..47. It verifies 11,520 canonical fixtures,
balanced ranks, source/version/seed identity, goal and outcome conservation,
and records whole-career cluster 95% intervals. The existing
`finalTableHash` is a digest of ordered fixture scorelines, **not** a full
journal hash. Raw shard SHA-256, freeze SHA-256 and summary SHA-256, execution commit, engine
pins, seed population and Node version are recorded. Shards and summary
are retained as CI artifacts. Capture durable compact evidence before
artifact expiration.

No external numerical data are retrieved by the workflow. After its one
independent cohort is recorded, separately obtain and cross-check the
preselected reference, hash and attribute permitted aggregate evidence,
compare only credited goals using the frozen threshold, record exclusions
and failures, and do not tune against the evaluation. No P5-3 acceptance
is inferred from synthetic CI alone. The earlier development workflow and
historical saves remain untouched; no M2 or release acceptance.
