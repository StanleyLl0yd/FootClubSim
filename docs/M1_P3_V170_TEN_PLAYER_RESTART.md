# M1 P3 v170 — ten-player restart and post-dismissal shot provenance

**Historical implementation record.** The status, requirements and evidence below describe this development stage, not the current milestone decision. See the [P3/P5 acceptance matrix](M1_P3_P5_ACCEPTANCE_MATRIX.md) and [ROADMAP](../ROADMAP.md) for the later owner-approved scope, accepted functional gates and remaining M1 exit/release obligations.

A fixed-seed synthetic source test reads the same v166/v105 chronology that
is submitted through the v120 career journal. It independently reconstructs
both teams' active player sets from replayed physical transitions and checks
shot participants against those sets after every 100-second phase.

The test selects an internally generated direct red that leaves ten players,
requires a later shot by that affected team, proves that the dismissed player
cannot shoot again, persists/replays the actual request and rejects a forged
red-card identity. It never substitutes external referee authority for the
synthetic source.

P3-1 **supporting regression only**: no live stopped-clock interactions,
full exception authority, real KDK/medical provenance or two-team career
history. P3 0/4; P5 0/5; 2024/25 holdout sealed, M2 prohibited.
