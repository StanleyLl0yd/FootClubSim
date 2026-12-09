# M1 P3 v156 — synthetic recovery source mutation regressions

**Historical implementation record.** The status, requirements and evidence below describe this development stage, not the current milestone decision. See the [P3/P5 acceptance matrix](M1_P3_P5_ACCEPTANCE_MATRIX.md) and [ROADMAP](../ROADMAP.md) for the later owner-approved scope, accepted functional gates and remaining M1 exit/release obligations.

This bounded regression selects one replay-validated fictional internal-referee
injury from a fixed seed sweep. The genuine v19 source derives a v118 recovery;
missing, extra, reordered, retagged, retimed or otherwise altered commands do
not. Invalid prematch/policy inputs and non-empty external medical or referee
claims must not manufacture an internal modelled recovery. The original source
and immutable M0 career remain unchanged.

The negative matrix calls the isolated recovery projector directly with
mutated copies of an **already validated source item**. It does not claim that
mutated items can pass v8 journal validation or authenticate GitHub, external
referee, medical staff or KDK origin. No clinical clearance, real injury
frequency, sporting calibration or sealed 2024/25 holdout data is introduced.
P3 #29, P5 #31, M1 and exit audit #3 remain OPEN; P4 #30 deferred; M2 blocked.

Run after `npm ci && npm run build:core`:

```bash
node --test tests/m1-v156-internal-recovery-source-mutations.test.mjs
```
