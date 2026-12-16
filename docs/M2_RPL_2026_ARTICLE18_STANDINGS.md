# M2 rule prototype: RPL 2026/27 Article 18 ranking

**Historical status:** the isolated source-rule adapter was read-only research. The proposed M2 playable integration below uses it for the fictional season table; no M2 acceptance or signed save-format change.

`src/core/m2-rpl-2026-standings.ts` consumes 16 caller-supplied club IDs and bounded, distinct, directed played-fixture results. It computes points, overall wins, difference, goals, away wins/goals and head-to-head mini-tables for each group on equal points. For current standings only, unequal mutual fixture counts disable head-to-head metrics. With trustworthy complete **caller-supplied** inputs it can also compare disciplinary points (fewer is better) and prior-season positions for an unresolved current table.

It does **not** fill missing disciplinary information with zero, use stable IDs as an official last tie-breaker, invent the prior year's ranking or assume a definitive champion when the final standings need an extra match/tournament. The result carries `ARTICLE_18_RESEARCH_ONLY_NOT_OFFICIAL`, separated unresolved rank groups and explicit reasons `MISSING_DISCIPLINE`, `MISSING_PREVIOUS_SEASON` and `EXTRA_MATCH_REQUIRED`. A final-season claim requires 240 distinct home/away games and 30 played games per club. This adapter assumes the caller verified the fixture source and rules edition; a passed tuple is not a signed federation decision.

**Rules reference:** [RPL 2026/27 primary RFU document no. 2164, art. 18.1, 18.3–18.7](https://www.rfs.ru/subject/1/documents/preview?documentId=2164), extracted/veracity caveats in [project's source review](RPL_2026_27_RULES.md). The project has not verified later amendments, official KDK appeals, authoritative card/disciplinary feed, valid club registrations, last-season position evidence, or extra-match adjudication. Therefore this is a concrete stepping stone, **not an executable complete M2 competition rules pack**.

**Tests:** H2H precedence over total goal difference, unresolved all-equal and incomplete tables, prior-season fallback only after known disciplinary scores, exact 240-match full-season completeness, unknown or duplicate fixture refusal, no input mutation. Next: feed this adapter only from a versioned, source-validated M2 rules/roster pack, complete official sanctions/restarts and legal eligibility, then integrate under separate migration-safe rules version. Keep the exposed 2024/25 season excluded from independent evaluation under [ADR-0013](adr/0013-m1-game-first-acceptance.md), and preserve all v188 historical replay.

## Proposed playable integration · 2026-12-09

Rechecked the first-party RFU document no. 2164, article 18.1–18.7 (printed page 47), including the exact sequence and card weights. The new read-only `m2-playable-standings.ts` projects committed fictional fixtures and physical availability-card transitions into the existing ranking adapter. A second-yellow dismissal contributes three points in total; an independent straight red contributes three, ordinary cautions one. The UI shows discipline points and shared unresolved places, uses the same table in opponent brief and final title decision, and does not invent prior-season standings or an extra match. The existing points-only early clinch remains valid. No journal rewrite, new engine or official registration/discipline certification. Amendment verification, complete rules and extra-match/tournament play remain in #15/#4; this slice is not complete M2 compliance. Full native season test reconstructs final table independently from the archived match events.

## Sporting zones in the playable table (2026-12-09)

RFU document 2164, printed pp. 14–15, arts. 4.5.1 and 4.5.3: ordinary direct relegation positions 15–16, transition matches positions 13–14. The preview displays these sporting zones and a manager-facing current/final standing summary. Unresolved equal-place tiers retain their full occupied position interval; tiers crossing a zone boundary are undetermined rather than assigned to a zone by club ID. Arts. 4.5.3.1–4.5.5 and related licensing, participant withdrawal, play-offs and actual season rotation are not simulated by this display; no automatic next-season membership or legal clearance is inferred. The native season archive oracle checks positions and zone classifications independently. Source: https://www.rfs.ru/subject/1/documents/preview?documentId=2164 .

## Modeled prior-season positions for the complete original pack

Article 18.4 already verified in the primary document applies only as the last
criterion in the current table. For full fictional personnel version 4, a
fixed original game-world 2025/26 ranking of the same sixteen fictional clubs
is authored in `m2-playable-standings.ts`. This is not a copy or assertion of
the real prior RPL season or its promoted clubs. It models missing fictional
history under ADR-0015, without changing immutable player data, results, RNG,
career schema or saved match source. The UI explicitly identifies this history
as fictional and does not apply it to final standings. Earlier packs retain
unresolved ranks when prior information is absent. A full equal final tier
still requires an additional match/tournament; no extra-match authority,
fixture or result is invented. Current ranking remains below points, the
other Article 18 criteria and actual disciplinary events. The native opening
table regression checks all sixteen positions and retains the independent
final-table oracle.

## Additional competition preparation · 2026-12-15

Rechecked RFU document2164, printed page47 (PDF index46), articles18.5–18.6. A completely equal final group requires an extra match or tournament; the league leadership determines its time, venue and conditions. Accumulated-caution bans and warnings do not transfer into that competition; other unserved disqualifications and jurisdictional decisions do. The playable table identifies all unresolved groups and exact participants, and for the managed club projects the existing final journal holds: ignore the modeled accumulated-caution ban, retain other active modeled restrictions (including overlapping bans and injuries). This does not mutate the regular-season journal, clear a player medically, invent an external decision or schedule an extra fixture. The remaining authoritative game-world scheduling, separate match execution and result/discipline integration are still required under #15/#4. No M2 acceptance is inferred.

## Extra competition source engine candidate

The modeled organizer decision under Art.18.5 uses one single round robin per unresolved group (one match for two clubs), seeded host-role draw, 72-hour minimum kickoff separation from the final regular fixture and between extra fixtures. This is an explicitly fictional organizer choice, not a mandatory RFU format. Extra-only points determine places within each group; equal points remain unresolved and require a subsequent organizer decision. The regular 240-match journal stays immutable. A separate bounded stage can generate and verify individual matches using the same canonical source engine, matchday selection, conditions, manager choices and pinned default v4 policies; it replays every supplied extra entry and rejects stale revisions. Under Art.18.6, ordinary cautions and accumulated-caution bans are dropped only from the extra-stage projection, while retained unserved sanctions are re-queued without artificial gaps and modeled injuries remain. This paragraph records the original core policy-1 design; #681 subsequently integrated the separate browser CAS, full-career archive and UI execution after controlled complete-stage evidence. The following sections describe the successor policy-2 and halftime candidate. No external authority or M2 acceptance is claimed.

## Extra stage persistence candidate

The existing league IndexedDB store can hold the separate played stage under a compound array key distinct from every ordinary string career key. Load/export reads both records from one transaction snapshot; commits compare stage and delegation revisions, write only the extra record, and freeze ordinary delegation after the first extra fixture until a separate versioned delegation history exists. Archive version 1 remains unchanged when no extra game has been played. Version 2 contains a separately checksummed extra journal, fully replayed against the validated regular journal before any write. The ordinary/extra pair is restored atomically and add-only in the league store; the initial career database still uses the established retryable two-database boundary. Conflicting or partial existing pairs are rejected, never overwritten. The existing total archive size bound remains. These are staged persistence changes; actual tied-career transactions, browser lifecycle and UI execution still require verification and integration before publication.

## Staged player journey

The extra-stage UI loads the validated regular/extra pair, previews the legal own XI without calculating a future score, permits manual eligible starters and formation/tactical presets in non-delegated areas, and commits each fixture through the separate CAS. Other clubs use the same automatic source generation. Completed extra placements overlay only the original tied group, preserving regular goals/points and unaffected clubs; repeat equality remains explicit. The calendar exposes every played report, and manual bench choices are available. This policy-1 UI and persistence slice was integrated in #681 after 10/10 candidate checks and controlled native Chrome evidence. No natural tied-career witness or stable release is claimed.

The pending playable-stage UI also offers explicit manual bench choice (up to 12 eligible non-starters, with automatic selection available) and a complete additional-fixture calendar with access to every committed report, rather than only the last match. Existing lineup/source validation remains authoritative; no new match data or persisted UI preference is introduced. Native evidence remains required.

## Repeated equality candidate (fictional organizer policy 2)

The observed controlled extra match ended 2:2. New extra journals use policy 2: up to three phases, each a single round robin solely among still-equal teams within their previously unresolved interval. After a phase, resolved places remain fixed, while tied groups receive unique new fixtures at least 72 hours after the last stage kickoff. Points restart within each new group; regular totals never change. The original source, condition and discipline history continues across phases (no second caution reset). If equality persists after three phases, places remain explicitly unresolved; no arbitrary winner, unsupported shootout or external ruling is invented. The bound is 360 extra fixtures, with existing journal/archive byte limits. Policy 1 archives retain their original single-phase replay behavior. Fresh positive continuation, domain and native acceptance remain required; this staged candidate is not yet published.

## Additional match halftime candidate

The next managed extra fixture can be played to halftime, with a durable advisory prefix in the league IndexedDB store under a separate compound key. The regular and extra journal revisions and staff delegation are checked before saving; the draft contains only the already-played event/command prefix and prematch witness. Reload regenerates it from both verified journals. The manager may choose one legal halftime substitution and a team-tactics preset; commit regenerates the canonical match, compares its immutable first-half prefix and starting choices, and atomically commits the extra result and removes the draft. Explicit cancellation removes only that exact advisory draft. It is not part of an authoritative archive, consistent with ordinary uncommitted pauses. Quick play remains available before pausing. Further multi-pause/in-match controls and native evidence are not inferred from this candidate. No production acceptance before actual tests.

**Scoped verification (2026-12-16):** repeated phase source replay [49627994433](https://github.com/StanleyLl0yd/FootClubSim/actions/runs/49627994433) passed six focused tests and a 2:2 then 0:3 continuation from a retained real regular season. Native halftime [49629365879](https://github.com/StanleyLl0yd/FootClubSim/actions/runs/49629365879) passed nine focused tests and real Chrome pause/reload, one substitution, tactical change, exact first-half prefix, atomic commit/removal and archive restore. The standings projection in both tests is controlled and test-only. New production source matches the tested production files; final candidate checks and publication are separate.
