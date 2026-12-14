# Proposed M2 fictional personnel pack contract (design only)

**2026-12-14 clarification:** [ADR-0015](adr/0015-practical-realism-and-personnel-sources.md) controls current delivery. The earlier real-world completeness requirement below is superseded for the fictional game-world pack: use eligible reliable prototype facts, authored original identities and explicitly modeled unavailable fields. Real research claims remain subject to evidence; game-world registration, qualifications and contracts are simulation state checked against applicable rules, not certificates of real persons. The draft manifest and historical source observations remain unchanged. Deliver a new validated pack, not a renamed M0 seed.

**Scope update.** This remains a proposed future M2 contract, not a released personnel pack. M0 closed under [ADR-0010](adr/0010-m0-final-acceptance.md); development-only preview save flexibility is governed by [ADR-0012](adr/0012-owner-approved-architecture-evolution.md). M2 source, rights, official registration and release-grade persistence requirements remain separate.

**Status:** proposed implementation details; owner has approved the **real prototype + original parody identities** principle but NOT this exact file schema, source rights or playing ratings. Existing M0 `Catalog` and revision-0 saves remain unchanged.

## Data separation

- `fictionalClubId`: stable `lp-*` key in a separately versioned M2 catalog; never derive identity by name or display label.
- `personId`: permanent original `lp-person-*` key, assigned once and retained after transfers, citizenship changes, coaching changes or name edits.
- `fictionalDisplayName`: original author-approved, stable for a started career; names are not identity keys. Optional nickname and abbreviated shirt label are independent presentation fields.
- `personRole`: footballer, coach, management, medical or support; a career can later transition between roles without changing person ID.
- `birthDate`, `nationalityCodes`, `primaryPosition`, `secondaryPositions`, `registrationStatus`: **separately verified source facts**, dated, with explicit missing/uncertain states. Calculate age from date of birth on the game date. Eligibility under rules must not be inferred from a passport alone.
- `affiliations`: dated, validated club/person/role relationships, not embedded permanent team ownership. One individual can move clubs; conflicting simultaneous registrations require review.
- `technical/mental/physical/goalkeeper attributes`: project-authored gameplay values using a documented cross-league calibration method, not transferred ratings from an existing football-management title or directly from market value.
- `rulePackId`/`rulePackVersion`: independent of `catalogPackId`/`catalogPackVersion`. Rules edition and underlying source record snapshot must not silently change mid-career.

## Source provenance and rights fields

Each factual field or internally cross-referenced cluster must retain a `sourceRecordId`, provider name, source URL, verified-at and effective-as-of date, rights/terms URL and human review status. The pack manifest must record whether copying/reproducing fields, redistributing downloadable browser content and derivatives are permitted by an applicable license or grant, with expiry where applicable. A publicly accessible webpage is not sufficient evidence of a license. Keep personally identifying provider identifiers out of player-visible pages. Photos and real crests are excluded unless separately permitted.

Wikidata's original structured records are generally available under CC0, but availability, entity ambiguity, historical memberships and linked assets still require independent checking. Other providers may have significantly more restrictive database, scraping and redistribution terms. No bulk collection is authorized on the basis of this design alone.

## Ingestion and release checklist

1. Freeze intended season snapshot (initial request: **2026-10-14**) and list all 16 genuine competition participants.
2. Review source collection/redistribution rights **before** bulk acquisition and before committing data to the public proprietary repository.
3. Map each verified factual prototype to an original fictional person ID/name; resolve duplicate transliterations, transfers, rentals, different passports and academy minors.
4. Check 16 clubs, unique person IDs, valid birth dates, effective registrations, position sets, staff roles, absence of source image assets, age limits and manifest provenance.
5. Run full baseline regression suite; test pack freeze when a saved career is started, and rejection of a mismatched pack. Do not overwrite the M0 seed pack.
6. Hold external release until rights, effective RFU sporting regulation editions and brand/publicity review pass. M0 completion still requires its separate full-repo two-pass audit.

**Current recorded facts:** the existing blocked personnel manifest contains 46 owner-approved fictional names for «Надир» with stable IDs and zero verified real roster facts. Separately, [the head-coach identity draft](../data/drafts/liga-head-coach-identities-v1.json) preserves the 15 author-created parody names and IDs 0047–0061 recorded in [#91](https://github.com/StanleyLl0yd/FootClubSim/issues/91#issuecomment-7554630098). Together with the existing «Надир» head-coach identity 0027, all 16 clubs now have a proposed fictional head-coach identity. This is not a verified appointment or registration, a rights clearance, or part of the current blocked personnel manifest or playable catalog. Do not report a verified 16-club 2026/27 personnel database.

## «Зеленобер» partial player identity draft

The separate [16-name creative draft](../data/drafts/zelenober-player-identities-v1.json) reserves original person IDs 0062–0077 for candidate player identities inspired by the 10 October 2026 [dated official club match report](https://fckrasnodar.ru/team/news/object/?object_id=154192). This covers a narrow match-participation lead, not the complete registered roster or a verified match between a fictional ID and an as-of registered person. The pinned Wikipedia appearance-section pointer already exists; the frozen revision could not be reopened on 13 December, so its person-level content is not newly verified. No copied source roster, real biographies, positions, registrations, age, citizenship, ratings or rights declarations enter this file. Names are staged for creative review and later individual provenance reconciliation, not for career start. The blocked personnel manifest and M0 remain unchanged; total proposed identities across the three separate drafts are 77 (46 approved Nadir, 15 additional coaches, 16 Zelenober player candidates), not 77 verified personnel facts. Complete roster verification remains 0/16.

## Wikipedia sourcing for future prototype facts (owner instruction 2026-10-14)

Wikipedia is now the **preferred first research/reference source** for real 2026/27 prototype people and roles. Use the [version-pinned 16-club source map](WIKIPEDIA_ROSTER_BASELINE.md) before official date-sensitive crosschecks. This does not change the still-proposed pack shape or approve source-derived playable facts. Any later person-level `birthDate`, `nationalityCodes`, `primaryPosition`, coaching/board role and loan/affiliation must carry the source revision and observation date, a separate effective date if known, and a legal-use review. Wikipedia's season *appearance* list is not a registered-player list. Keep minors and second/youth-team affiliation separate from senior eligibility. The `lp-person-0004` / `lp-person-0018` Nadir prototype placement observations are research-only; approved fictional identities and M0 saves stay unchanged.

## First playable personnel pilot

The new separate `liga-prikolov-personnel-preview` version 1 catalog contains all 26 approved Nadir player IDs and names, 20 approved staff IDs and names with original fictional roles, and the previous synthetic squads for the other 15 clubs. No source fact rows are imported. Positions, attributes, foreign-player flags, staff roles and abilities are authored game-world estimates, not real-person facts. The catalog is selectable explicitly in the career wizard; the old preview remains the default until the complete new personnel pack is ready. Only the implemented lineup/tactics responsibilities are assignable. Both existing catalog versions and their exact-match restore paths remain unchanged. Formal M2 pack acceptance, game-world registration metadata beyond current matchday rules, other clubs and final rights review remain open.

## Registered Nadir pilot (version 2)

The second optional pilot revision preserves version 1 byte-for-byte as a supported catalog. Version 2 uses the same 26 players and 20 staff, with fixed authored game-world birth dates, nationality, eligibility, training history and 3A/3B list membership, keyed by immutable pack version and person ID. The 2026-10-14 snapshot has 23 list-3A and three list-3B players, 11 legionnaires, four goalkeepers and 12 distinct 3A homegrown players (four club-trained and eight association-trained). The existing Article 5.8 arithmetic is checked before constructing the catalog; inconsistent roster membership, identity or eligibility does not receive the projection. The squad and player cards expose the modeled registration and age at snapshot. No real registration, nationality or employment fact is asserted; no 3C, dynamic registration, transfer window, full rules or other-club completion is claimed. Old packs show no invented biography and continue to restore independently.

## Two-club pilot (version 3)

Version 3 preserves the Nadir squad, biographies, and staff from version 2 and adds Zelenober's 26 original fictional players and eight staff. It reuses all 16 staged player names (IDs 0062–0077) and the staged senior coach (0052); IDs 0078–0087 and 0088–0094 are new original player and staff identities. Positions, attributes, birth dates, eligibility, training history, and staff abilities are authored game-world values, not verified real registration records. Zelenober starts with 23 list-3A and three list-3B players, nine legionnaires, four goalkeepers, five club-trained and nine association-trained list-3A players. Both clubs use the same validated profile projection and role-oriented original attribute generator. Other 14 clubs retain previous preview squads. Both earlier personnel revisions remain separately restorable. The Windows Chrome full-season scenario exercises the new pack as Zelenober; Edge and Safari retain the previous baseline scenario. No complete league, dynamic registration, or stable-release acceptance is implied.
