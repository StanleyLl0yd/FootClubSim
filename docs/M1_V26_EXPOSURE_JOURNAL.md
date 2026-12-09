# M1-P4 v26: atomic in-memory source replay of v23/v24 exposure

**Historical implementation record.** The status, requirements and evidence below describe this development stage, not the current milestone decision. See the [P3/P5 acceptance matrix](M1_P3_P5_ACCEPTANCE_MATRIX.md) and [ROADMAP](../ROADMAP.md) for the later owner-approved scope, accepted functional gates and remaining M1 exit/release obligations.

**20 October 2026. Experimental schema-5 domain journal; M1 remains OPEN.**

`src/core/m1-v26-exposure-journal.ts` composes the deterministic **one-match**
v23 result with v24 source-derived physical-seconds/discipline/treatment
projection. The original seed, prematch fixture and lineup, coaching policy,
half-time and in-play commands are retained as a bounded replay source with
the immutable catalog referenced through the initial career only.

Every untrusted prior schema-5 journal is independently JSON-preflighted and
**fully source-replayed**, including all earlier fixtures, before single or
1..16-request in-memory batch application. Each new fixture also replays
from its source and requires a full equal caller-asserted v24 result.
A mismatched seed, player seconds, modelled score, cards, treatment counts,
timeline-derived RNG state or tampered origin fails closed. Duplicate
commands/fixtures, wrong career, revision mismatch, non-calendar fixture,
wrong immutable catalog, forged JSON and partial batches are rejected
without exposing a partial updated journal.

The projected fixture facts include the actual deterministic model score,
physical playing seconds by player/team, shot/goal/card/withdrawal counters,
treatment exits/returns, substitutions, event count and seeded referee and
treatment RNG continuations. They are **not** official career state changes.
No fatigue formula, post-match condition, multi-fixture medical clearance,
KDK sanction, official points, financial posting or referee/medical authority
is inferred. Explicit `false` flags prevent those assumptions. The v23
events are synthetic, not independent evidence of a physical injury.

This is an **isolated pure transaction**, not a durable browser IndexedDB
CAS or upgrade/migration of existing M0/v3–v8 saves. There is no
cross-fixture eligibility continuity yet; a modelled injury/dismissal cannot
be treated as a confirmed future-match ban. Browser crash safety,
external source authenticity, league rules acceptance and two repository-wide
audit passes remain unverified.

Tests: `tests/m1-v26-exposure-journal.test.mjs` cover replay equality,
immutable catalog, malicious JSON, later-fixture atomic rejection, old
journal poisoning, stale/duplicate retries and explicitly untrusted claims.

M1-P3 #29, P4 #30, P5 #31 and exit audit #3 remain OPEN. Do not start M2.

## Journal size closure (2026-12-03)

Successful single or batch admission (including revision-bound CAS) must
fit the existing 16,000,000 UTF-16 code-unit serialized journal read limit.
An oversized otherwise valid proposal returns `JOURNAL_SIZE_LIMIT` without
exposing or persisting any partial batch. The inclusive historical read
limit, per-item limits, schema and replay rules are unchanged. This is not a
storage quota or UTF-8 byte limit.
