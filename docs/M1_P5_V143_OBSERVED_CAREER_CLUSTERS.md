# M1 P5 v143 — actual observed career-cluster evidence

**Historical development record.** The measurements, source versions and acceptance requirements below belong to this experiment. See the [P3/P5 acceptance matrix](M1_P3_P5_ACCEPTANCE_MATRIX.md) and [ROADMAP](../ROADMAP.md) for the later owner-approved functional scope and remaining M1 exit/release gates.

Eight exact **original** `V141_CAREER_CLUSTERS=` lines from GitHub Actions
[run #41353522380](https://github.com/StanleyLl0yd/FootClubSim/actions/runs/41353522380),
for merged source commit `66c71880e0bddd32f91503f91cff0030a79103ac`, are retained under
`data/m1-p5-v143-observed-careers.jsonl`, with the original job IDs
and SHA-256 digests in `data/m1-p5-v143-observed-manifest.json`.

Each raw JSONL line + final LF has been independently SHA-256 verified
against its corresponding original successful job's `sha256sum`. The test
checks the immutable pinned bytes, 64 unique source-replayed careers,
256/256 accepted fixtures, 12 original v131 metric aggregates, and
v142 approximate cluster-aware intervals. It never reruns model seeds,
does not access 2024/25 holdout, and makes no calibration claim.
The original GitHub logs, not repository metadata alone, remain the
source of truth for run provenance.

**Research only.** Exactly four matches from a seed career are correlated.
The 2.1× sandwich intervals are exploratory, not a formal guarantee of
95% finite-sample coverage. Publisher's real goal, on-target, disciplinary
and injury definitions are not verified equivalent. Source's referee
events and injury withdrawals are fictional. No real historical score
or winner matching is required or attempted; production PRNG, M0/v8
saves, source algorithms and game UI are unchanged. M1, P3 #29, P5 #31
and two exit audits remain OPEN; P4 deferred and M2 forbidden.
