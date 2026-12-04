# M1 P5-3 independent game-plausibility execution guard

**Historical preparation and retained execution contract.** P5-3 has since been accepted after the first protected-main freeze and one-shot evaluation, as recorded in the [P3/P5 acceptance matrix](M1_P3_P5_ACCEPTANCE_MATRIX.md). The following pre-execution instructions describe that original process; they are not instructions to introduce, replace or rerun the existing freeze. No retuning or new evaluation is authorized. Both repository-wide exit audits remain outstanding.

**Original preparation status: infrastructure only; not itself a freeze or acceptance.**
The owner-approved 2026-11-30 clarification in
[ADR-0013](adr/0013-m1-game-first-acceptance.md) retains the predeclared
independent seeds and broad goal tolerance, while dropping external
source archiving and research-grade provenance certification.

Historical 2022/23, 2023/24, 2024/25 and 2025/26 aggregate exposure is
disclosed. Select 2021/22 by the prior descending metadata rule, before
reading the target value. No candidate-season aggregate exposure was
identified in earlier screening; this is not proof of perfect blindness.
Only the completed 16-team, 240-fixture RPL regular-season credited-goal
total is comparable. No individual score or winner matching.

The workflow has **no pull-request, schedule or manual-dispatch trigger**.
It runs only on the first protected-main introduction of
`data/research/m1-p5-independent-freeze.json`. Changes to an existing
freeze, deletion/reintroduction and reruns fail preflight; every simulation
shard repeats admission before installing dependencies or executing the
runner, including selective job reruns. Infrastructure failures require
separately documented review, not tuning or a silent new evaluation.

Before introducing the freeze, complete P3-4/P5-2 acceptance. Freeze schema
version 2 contains the accepted P5-2 `engineMainSha`, all engine and
evaluation Git object hashes, catalog, profile, all 48 independent seeds,
`goalRelativeTolerance: 0.20`, previously exposed seasons and the exact
reference metadata validated by the script. It does not contain reference
URLs, source lineage claims, provider data, or any target outcome.

The unchanged v188/v191 runner uses catalog seed 2026, medical 5, goals 2,
calendar 2, and 12 shards of four careers, seeds 200000001 + 30*i for
i=0..47. It verifies 11,520 canonical fixtures, balanced ranks,
source/version/seed identity, goal/outcome conservation, and whole-career
cluster 95% intervals. `finalTableHash` is an ordered fixture-scoreline
digest, not a full journal hash. Raw shard, freeze and summary SHA-256,
execution commit, pins, seeds and Node version are recorded. CI artifacts
retain the synthetic results.

The workflow retrieves no external numerical data. After the one
independent cohort is recorded, verify the selected public factual scalar
against two separately published observations with the same population
and metric. Retain only the scalar, season, comparison, exclusions and
technical CI evidence; no new external source archive or inquiries.
Do not use data whose applicable terms require unavailable permission or
attribution that cannot be provided. Do not infer independent upstream
compilation or external certification. If the observations disagree or
cannot be obtained lawfully, keep P5-3 open; do not change the frozen
season or threshold. Compare the credited-goal mean with the frozen
±20% envelope and disclose actual deviation and interval. No tuning on
the evaluation outcomes. Synthetic CI alone is not P5-3 acceptance.
Both full audits, M2 and stable-release gates remain separate.
