# M0 «Лига приколов»: preliminary parody-brand collision screening (2026-10-14)

**Historical snapshot:** M0 subsequently closed on 2026-10-15 under [ADR-0010](adr/0010-m0-final-acceptance.md) and [exit #2](https://github.com/StanleyLl0yd/FootClubSim/issues/2). Earlier pending M0 approvals below are superseded by that acceptance; M1 was subsequently authorized under the current game-first scope. On November 10 the owner closed [#87](https://github.com/StanleyLl0yd/FootClubSim/issues/87), explicitly requiring no further legal review of the approved original names and badges. The historical proposed brand-screening follow-ups below are not an outstanding #87 task or an independent legal opinion. Third-party roster/data/publicity rights, sporting rules and normal M2 UI accessibility remain separate.

**Status: PRELIMINARY PUBLIC-WEB NAME SEARCH ONLY. NOT LEGAL, TRADEMARK OR RELEASE CLEARANCE.** The owner approved all 16 names and original three-ring badge concepts. Do **not** rename, alter palettes or silently replace an approved identity based on these observations. This file is part of the M0 original-content **risk inventory**, not a change to M0 gameplay, RPL registration, M2 personnel or release rights.

## Method and limitations

- Scope: 16 exact Russian display names from `src/branding/identities.ts` (each prefixed with a football-club query such as `"ФК Изумруд" футбол`), manually inspected in public web search on 2026-10-14. Where a compound multi-name query produced no relevant result, specific-name queries were used. Search results can be absent, unindexed, stale, ambiguous or irrelevant.
- **Not performed:** formal FIPS/Rospatent, TMview/EUIPO, WIPO, territorial company-name or domain clearance, archived trade-name history for every region, phonetic/Latin transliteration similarity, stylized-mark comparison, confusion likelihood assessment or legal opinion. No absence of search hits proves uniqueness, abandonment, registrability or freedom to use a mark.
- Art: the project-authored `ClubBadge.tsx` uses text and three concentric circles driven by local hexadecimal colors, with no downloaded graphics. This is **source-level authorship evidence**, not visual clearance against existing crests, trade dress, club color arrangements or official identity associations. Re-review the actual production artwork and game/website/store presentation before shipping.

## Exact-name research outcomes

| Original club ID | Approved name | Narrow public-search outcome | Release state |
| --- | --- | --- | --- |
| `lp-nadir` | Надир | No independent exact-match club identity substantiated by this limited query | NOT CLEARED |
| `lp-zelenober` | Зеленобер | Inconclusive | NOT CLEARED |
| `lp-vagon` | Вагон | Inconclusive; common noun and intended football parody | NOT CLEARED |
| `lp-patriciy` | Патриций | Inconclusive | NOT CLEARED |
| `lp-ogkm` | ОГКМ | Inconclusive; acronym similarity has not been reviewed | NOT CLEARED |
| `lp-pacifica` | Пацифика | Inconclusive | NOT CLEARED |
| `lp-statika-m1` | Статика М1 | Inconclusive; potential internal differentiation from «Статика М2» is separate UX work | NOT CLEARED |
| `lp-izumrud` | Изумруд | **External football use documented**: historical «Изумруд»/«Изумруд-Нефтяник» in Timashyovsk and a 2026 youth club called «ФК Изумруд» | ELEVATED REVIEW; NOT CLEARED |
| `lp-uprek` | Упрёк | Inconclusive | NOT CLEARED |
| `lp-spadov` | Спадов | Inconclusive | NOT CLEARED |
| `lp-korni-zapretov` | Корни Запретов | Inconclusive | NOT CLEARED |
| `lp-orendorf` | Орендорф | Inconclusive | NOT CLEARED |
| `lp-nizon` | Низон | Inconclusive | NOT CLEARED |
| `lp-statika-m2` | Статика М2 | Inconclusive; same root as «Статика М1» is intentional | NOT CLEARED |
| `lp-chuzhbina` | Чужбина | Inconclusive | NOT CLEARED |
| `lp-ognetushitel` | Огнетушитель | Inconclusive | NOT CLEARED |

**Concrete published leads for «Изумруд» (not legal determinations):**

- [«Изумруд-Нефтяник», historical club record](https://ru.wikipedia.org/wiki/Изумруд-Нефтяник): its historical name was «Изумруд» from 1995 to 1997, according to this article.
- [2026 Din District tournament, ФК «Изумруд» (Timashyovsk) vs «Южный»](https://dinskoyfut.ru/match/izumrud-16-yuzhnyj-16-2/): an unrelated real youth football team used the exact word in a match listing dated April 2026. This tournament listing is not a trademark registry or proof of commercial usage rights.

Neither lead establishes that the owner's distinct creative badge, parody narrative or the name «Изумруд» is infringing or legally unavailable. **It only refutes an assumption of unique use** and triggers a documented pre-release conflict review. No other alias has been adjudicated safe.

## Follow-up gates (all OPEN)

1. Confirm the planned jurisdictions and classes of distribution (game, digital sports entertainment, branding and associated services), then conduct properly scoped identical-and-confusingly-similar word/stylized trademark searches with legal expertise and dated results.
2. Document any conflicting registrations or active earlier use, including the evidence and potential brand/user confusion. For «Изумруд», determine whether relevant earlier uses affect the planned release; do **not** automatically rename or dismiss the risk.
3. Visually compare each actual badge at shipping size, club name/logo pair and league-wide look to the corresponding real club and materially similar third-party marks. Preserve the owner's original approved files unless a specific conflict is verified and an explicit owner decision authorizes a change.
4. Separately screen later M2 player/staff parody names and generated biographies, media and minors; copyright, publicity and database rights are **not** solved by approving an invented surname.
5. Require a signed, versioned release rights decision before publishing. Neither a public-repo scan nor this web search grants trademark approval or completes M0's original-brand rights acceptance.

The existing `fictional-rpl-scale` 16-club/368-player **M0 synthetic pack** remains separate and unchanged, as do revision-0 saves and the 46 approved «Надир» fictional identities. M0 is CLOSED; M1 was subsequently authorized, and the M1/M2 exit gates remain OPEN.
