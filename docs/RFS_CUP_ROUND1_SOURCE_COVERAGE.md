# Dated RFU Cup fixture source coverage: all 16 participants

**Reviewed:** 2026-10-14. **Scope:** links and match dates for eight **completed** 4–5 August 2026 FONBET Cup first-round matches, two distinct teams each, covering all **16/16** approved «Лига приколов» club IDs. This is **not** eight frozen RPL registrations, a full first-team roster or a right to import an external database.

These historical fixture pages on the [RFU's official Cup competition site](https://www.rfs.ru/cup/tournament/matches?TournamentMatchesFilter%5Bdate%5D=before) are a reliable source *discovery path* for independently checking that a named person appeared on a particular date. Each page has a specific fixture, teams and archived match account. The site may serve stale cached "not started" states for an unfiltered link; a reader must confirm the finalized match state, date, teams and source timestamp rather than assume that all response variants are synchronized. In particular, a **completed match page is not a signed club-wide registration certificate**.

## Link-only fixture map

| Played | Club IDs (home / away) | Federation fixture source |
| --- | --- | --- |
| 2026-08-04 | `lp-nizon` / `lp-spadov` | [RFU match 57205](https://www.rfs.ru/cup/tournament/match/57205) |
| 2026-08-04 | `lp-statika-m2` / `lp-korni-zapretov` | [RFU match 57197](https://www.rfs.ru/cup/tournament/match/57197) |
| 2026-08-04 | `lp-chuzhbina` / `lp-izumrud` | [RFU match 57170](https://www.rfs.ru/cup/tournament/match/57170) |
| 2026-08-04 | `lp-vagon` / `lp-ogkm` | [RFU match 57206](https://www.rfs.ru/cup/tournament/match/57206) |
| 2026-08-05 | `lp-patriciy` / `lp-orendorf` | [RFU match 57175](https://www.rfs.ru/cup/tournament/match/57175) |
| 2026-08-05 | `lp-ognetushitel` / `lp-statika-m1` | [RFU match 57191](https://www.rfs.ru/cup/tournament/match/57191) |
| 2026-08-05 | `lp-zelenober` / `lp-uprek` | [RFU match 57186](https://www.rfs.ru/cup/tournament/match/57186) |
| 2026-08-05 | `lp-nadir` / `lp-pacifica` | [RFU match 57198](https://www.rfs.ru/cup/tournament/match/57198) |

The [machine-readable, strictly non-playable register](../data/drafts/liga-cup-round1-match-sources-2026-10-14.json) stores **only these eight pairs/links, dates and scope flags**, and [tests](../tests/cup-round1-source-map.test.mjs) require one-to-one coverage of all 16 registered original fictional club IDs. No player name rows, statistics, lineup tables, staff names, photographs or real crests have been copied. Real-match source URLs remain provider references out of the player-facing UI.

## Critical time and rights distinction

- 4–5 August was **before** the end of the 2026 summer transfer registration window. The match pages are earlier than multiple reported September moves, so they **cannot be reused as 14 October memberships**. Example: the [5 August Zenit / Baltika fixture](https://www.rfs.ru/cup/tournament/match/57198) predates the already recorded August/September departure leads in [Nadir's federation index cross-check](NADIR_RFS_CUP_CROSSCHECK.md).
- Cup and RPL are **different competitions**: Cup eligibility is not automatically RPL registration/foreigner eligibility, and a specific match appearance is not an exhaustive squad denominator.
- No permission is assumed for automatic bulk collection, copying third-party player/club databases, public offline packaging, name/likeness use, statistics, emblems or photos. This document verifies source discovery only.
- Of the 16 clubs, six already have **more recent 2 September, 10 October or 13 October individual dated participation evidence** in [the follow-up case review](DATED_MATCH_APPEARANCE_CROSSCHECK.md), but even that has **0/16** verified complete as-of RPL registrations.

**Next:** for each club, obtain an actual 2026-10-14 dated RFU/RPL registration denominator and authorized underlying fact acquisition/redistribution terms. Use these August protocols only to investigate historical candidate identity/roles or detect moves requiring reconciliation. Hold the full 16-club lineup/personal-fact pack until the legal, dated, staff and sporting-rule gates [#91](https://github.com/StanleyLl0yd/FootClubSim/issues/91), [#15](https://github.com/StanleyLl0yd/FootClubSim/issues/15) pass. M0 [#2](https://github.com/StanleyLl0yd/FootClubSim/issues/2) subsequently closed under [ADR-0010](adr/0010-m0-final-acceptance.md); its closure does not accept the M2 roster or rights gates.

## Official federation post-round youth cross-check

The federation's separate [6 August article](RFS_YOUTH_ROUND1_CROSSCHECK.md) independently corroborates **21 appearances by under-20 players among 10 positively named clubs** during this first round. It names Daniil Kondakov of Zenit, and the 5 August match page confirms his start and credited assist. The six clubs unmentioned in this article are **unknown for this specific youth-summary measure**, not verified as zero. The supporting [aggregate-only draft](../data/drafts/liga-rfs-youth-round1-summary-2026-10-14.json) is non-playable research, not an October RPL registration or license.
