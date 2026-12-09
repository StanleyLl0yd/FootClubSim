# M1 P3 v168 — shared fictional referee source for automatic and manual entry

**Historical implementation record.** The status, requirements and evidence below describe this development stage, not the current milestone decision. See the [P3/P5 acceptance matrix](M1_P3_P5_ACCEPTANCE_MATRIX.md) and [ROADMAP](../ROADMAP.md) for the later owner-approved scope, accepted functional gates and remaining M1 exit/release obligations.

The v166 combined source now accepts an **explicit empty manager command list**.
The empty path uses the already verified v128 next-fixture proposal, generates
the same v19 referee events as v124 and commits the same v105 physical
chronology through v120 replay and CAS. The nonempty path still requires v158
source-bound manager commands and their generated legal stoppages.

No missing or malformed choice input is treated as permission to auto-play.
A replay check pins fixture identity and career seed on the zero-command path;
a v126 hold review also recognizes the v166 namespace even with no fictional
incidents. The zero-command and manual paths share the same source verifier,
not two different final match engines.

This is a supporting **P3-1 integration regression only**. It is not
automatic season progression, user-controlled live pause/resume, full
two-team medical/disciplinary history, external referee/clinical authority
or an accepted P3 gate. Existing save schemas, v8/M0 and RNG probabilities
remain unchanged. 2024/25 holdout remains sealed; M2 is forbidden.
