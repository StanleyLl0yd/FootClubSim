# M1 P1: durable replay-checked in-match pauses

[P1 #27](https://github.com/StanleyLl0yd/FootClubSim/issues/27) was subsequently accepted and closed. The checks listed below describe the original proposal. [M1 exit #3](https://github.com/StanleyLl0yd/FootClubSim/issues/3) remains open.

A compact, untrusted pause draft lives in a separate IndexedDB database.
It contains only the immutable initial fixture identity, journal revision,
selected XI, earlier legal coaching/substitution choices, pause minute,
the canonical pre-match witness, accepted command prefix, and events
occurring strictly before that minute. It contains neither
a future score nor authority to commit a match.

The UI must persist a draft before revealing a new pause. On browser reload,
it first loads the canonical source-verified season and regenerates the
entire match using the exact same source policy; the already-played prefix
must match byte-for-byte, including the earlier admitted tactical and
substitution commands even when their effect on a seeded event was null.
Edited, stale, wrong-career, out-of-order and
oversized drafts are refused. The historical serialized pause-draft limit
is 1,000,000 JavaScript UTF-16 code units (JSON string length), not UTF-8
bytes. It is not a browser disk-quota promise. Existing Unicode drafts
retain the same admission limit. Source/journal text limits are likewise
measured in code units where the validator uses `JSON.stringify(...).length`;
transport file-size limits and signed UTF-8 bytes are distinct contracts.
Read/write CAS for confirmed fixtures is
unchanged. Draft writes from an older pause cannot overwrite a later
pause within the same uncommitted match. A successful season commit
invalidates an old draft even if cleanup is interrupted.

This is only P1 recoverable virtual-time match state, not physical
continuous-play clock streaming or source-authoritative external referee
or medical evidence. The proposal required exact-head CI, native
Chrome/Edge/Safari crash/reload checks and final functional acceptance.
The historical 2024/25 holdout is now exposed and excluded from independent evaluation. M2 and release remain blocked.
