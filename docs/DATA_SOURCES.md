# Football data provenance and permissions (M0)

**Current scope clarification.** The M0-only inventory was accepted under [ADR-0010](adr/0010-m0-final-acceptance.md). [ADR-0013](adr/0013-m1-game-first-acceptance.md) governs the narrower accepted M1 public aggregate evaluation, not M2 personnel redistribution. The owner closed separate original-brand review [#87](https://github.com/StanleyLl0yd/FootClubSim/issues/87); this is not third-party rights clearance. [ADR-0012](adr/0012-owner-approved-architecture-evolution.md) permits development-only preview save resets; the release-grade pack and save safeguards below remain applicable.

Status: policy and proposed workflow; no third-party dataset has been imported or licensed for redistribution.

**Approved gate allocation:** [ADR-0006](adr/0006-m0-m2-acceptance-boundary.md) requires source/revision/rights contracts and an original-only M0 synthetic pack now, but postpones complete as-of 2026-10-14 RPL personnel registration and playable person data/rights clearance until **M2**. This neither licenses Wikipedia content nor removes the M0 prohibition on third-party data imports without a review.

**M0 synthetic manifest:** [`data/packs/m0-synthetic-manifest.json`](../data/packs/m0-synthetic-manifest.json) declares the authored fictional generator, seed, pack version and absence of third-party records/artwork. `tests/manifest.test.mjs` checks it against actual generated data. This is an auditable **project declaration**, not external license proof or an authorization to redistribute third-party records. A real RPL data pack requires independently verified rights and a separate release review. The M0 fictional-only manifest is now parsed by the pure, strict and bounded `src/core/provenance.ts` validator. It rejects unknown fields, inconsistent seed-derived pack versions, invalid dates, any declared third-party football records/artwork, and any assets not supported by the M0 schema. `tests/provenance.test.mjs` checks real manifest roundtrip, mismatch and malformed cases. This **only validates the author's declaration** and does not independently prove origin, authenticity or permission for real-world databases.

## Owner update: 2026-10-14, parody prototypes and badges

The owner subsequently approved all 16 exact fictional names and original three-ring badges; real 2026/27 squad/staff memberships, ages, nationalities and role/ability **as factual starting-prototype inputs** with fictional person names. See [ADR-0005](adr/0005-liga-prikolov-brand-and-personnel.md). This **changes the intended future fictional roster design**, but does not confer rights to reproduce a third-party club database or authorize unlicensed bulk scraping. Person-level facts and provenance remain unverified. The 46 approved «Надир» names, a 15-club worklist and the separate author-created 15-head-coach identity draft are stored under `data/drafts/` and are not part of the playable M0 data pack. The head-coach draft contains fictional names, club IDs and original reserved person IDs only; no real appointments, biographical facts or rights declarations are imported. A separate [16-player Zelenober identity draft](../data/drafts/zelenober-player-identities-v1.json) reserves IDs 0062–0077 using the existing dated match-participation research as creative leads, not verified registrations; see [roster pack design](ROSTER_PACK_DESIGN.md). No source roster data or rights claims enter the playable catalog.

## Approved «Лига приколов» data scope (2026-10-14)

The initial decision called for independent fictional personnel. It is **superseded for the eventual release** by the later owner approval of source-verified real 2026/27 personnel as recognizable parody prototypes, with independently authored display names and original branding. Real effective RPL/RFU/IFAB sporting rules remain mandatory. See [ADR-0004](adr/0004-liga-prikolov-rpl-rules.md).

This is **not** permission to ship an unlicensed real roster database, real team badges or other protected third-party assets. Keep all game participant IDs independently authored and stable. The source RPL participants are design references for creative naming; source references do not establish permission to reproduce logos, photographs, trade dress or databases. The exact 16 aliases and original badge geometry are approved by the owner, but release rights are not cleared. Full sporting-rule verification, later amendments and source-edition tracking remain **open** under [#15](https://github.com/StanleyLl0yd/FootClubSim/issues/15). Do not represent unverified rules as compliant with official documents.

## Source priority for 2026/27 personnel research

**2026-12-14 owner authorization:** [ADR-0015](adr/0015-practical-realism-and-personnel-sources.md) supplements the earlier Wikipedia-first decision. All seven source families below are approved research references. Use the best available date-relevant eligible public facts, not confidential real-world registration paperwork as a prerequisite for fictional personnel. Separate factual research from authored game-world roles, registration and estimates; never label the latter as verified real-world data. Rights review applies to the actual content and collection method, not a blanket license for a provider's database.

**Wikipedia is the primary discovery and research source** for 2026/27 player, coach, board, medical and other club-personnel prototypes. Start with [specific, pinned Wikipedia revisions](WIKIPEDIA_ROSTER_BASELINE.md) and the [16-club research index](../data/drafts/liga-wikipedia-source-map-2026-10-14.json); capture the article revision, section, observation date, fact type and uncertainty.

**Official RFU/RPL documents, dated match protocols and club announcements are authoritative for formal facts** such as competition registration, actual match participation, transfer effectiveness, coaching appointments and sporting-rule validity. Their legal/evidentiary authority is distinct from discovery order: if an official dated record conflicts with Wikipedia on a formal status, record and investigate the conflict instead of treating Wikipedia as a registration certificate.

**Wikidata is secondary, supplementary research only** for candidate entity reconciliation, birth/citizenship/position cross-checks and P54 relationship diagnostics. A Wikidata QID, open-ended P54 interval, coverage aggregate or CC0 status must not replace the Wikipedia-first research workflow, override a verified official status or establish a complete eligible roster. Store contradictory or missing facts as unresolved, not guessed. See [Wikidata diagnostics and limitations](WIKIDATA_ROSTER_FEASIBILITY.md).

Source priority does **not** grant data-use rights. No bulk import, third-party article prose/table copying, photo reuse or release of real-prototype datasets without permission and an independent review; the M0 synthetic pack and existing careers stay unchanged.

## Data sources

| Candidate | Possible facts | Status for bundling |
| --- | --- | --- |
| Wikipedia (primary personnel research) | Revision-pinned player, coach, management and support-personnel prototype facts and leads | Cite exact revisions; article text is generally CC BY-SA 4.0. Do not copy articles, tables or images into the game or repository without a compatible rights plan. Appearance lists do not prove registration. |
| Wikidata (secondary cross-check only) | Independent entity reconciliation and incomplete structured facts (P54/P569/P27/P413) | CC0 where applicable, but temporal/entity quality and linked-media rights require review. Never treat an open-ended P54 as a verified current registration. |
| [Transfermarkt](https://www.transfermarkt.world/) | Rosters, dates, positions, loan/transfer/contract and valuations context | Owner-approved research; **no prohibited automated extraction or bulk copying**. Do not copy market valuations or roster tables as game data. |
| [WhoScored](https://ru.whoscored.com/) | Playing styles, strengths/weaknesses, tactical context and reported statistics | Owner-approved research; commercial provider data and proprietary ratings are not licensed by this decision. Author independent attributes, no copied tables/ratings or prohibited automation. |
| [FBref](https://fbref.com/) | Publicly available football performance and competition statistics | Owner-approved research; verify season/field coverage and applicable access/reuse terms, no unlicensed statistics dataset or bulk extraction. |
| Official club websites | Player roster, position, appearances, biographies | Review each site's terms and licenses; obtain permission for automated collection and redistribution as appropriate; logos and photos are separately rights-controlled. |
| RFU/RPL official documents | Competition regulations, published schedules and results | Source authority for rule design, but access/redistribution/automation still need rights review. |
| Independent licensed sports-data API | Statistics, player identities, schedules | Use only with written subscription/license terms covering client-side redistribution/offline packs and public GitHub where applicable. |
| Original fictional records | Fictional personnel, game-world registrations, contracts, qualifications, attributes, balancing/test fixtures | Allowed for M0/M1 bootstrap and the new M2 game-world pack under ADR-0015; independently author, validate, and distinguish from real facts. |

Official regulations for season 2026/27 can be located through [RFU official document list](https://www.rfs.ru/subject/1/documents?cat_id=24&subCategoryId=17). The regulations must be checked **before** treating a particular quota, schedule constraint, disciplinary rule or tiebreaker as authoritative.

Relevant Transfermarkt terms: [Terms of Use](https://www.transfermarkt.us/intern/anb), including § 11.1 restricting bots, spiders and automated copying.

Cross-document rule source editions and pending lawful-use decisions are tracked in [M0_RPL_RULES_MATRIX.md](M0_RPL_RULES_MATRIX.md). These citations do **not** license protected player/club data.

## Import process

1. Register potential source, URL, terms/version and rights holder.
2. Classify fields, territory, purpose, permitted collection method, redistribution and refresh rights.
3. Require documented permission or compatible license **before** bulk acquisition or inclusion in public repository/game pack.
4. Acquire only approved fields through permitted means, without proxies or attempts to evade access restrictions.
5. Normalize under our own stable IDs, attach field/source provenance and verify identity matches manually when ambiguous.
6. Run schema validation, deduplication, cross-reference integrity and data-quality reports; quarantine errors.
7. Build a versioned read-only data pack and separate rights manifest; independently review every image, logo and photo.
8. Release a new pack for **new** careers only; never overwrite an existing saved career.

No one should assume public sports statistics or player biography details grant an automatic commercial database license. Keep provider data out of test fixtures and CI logs until rights are established.

## Catalog structure and review checklist

Each source/asset declaration should include:

- `sourceId`, URL/provider, retrieval or verification date, field coverage and license/permission reference;
- allowed processing, publication, redistribution and update methods;
- attribution requirements (when any), obligations and expiry/revocation policy;
- estimated accuracy, ambiguity flags and human reviewer;
- rejection reason if unsuitable.

For a pack release, document `packId`, `schemaVersion`, `asOfDate`, provenance manifest checksum, number of included/declined records, rule-version source, and compatibility with engine/save schema. Counts must be produced by tooling, not estimates presented as facts.

## RPL first and realistic game attributes

For the approved «Лига приколов» initial release, use approved original parody identities with carefully sourced, rights-reviewed real 2026/27 factual prototypes under verified RPL sporting regulations, not a copied proprietary roster. A separately licensed factual pack would require a later owner decision and its own rights review. **Game attributes remain our original design**, not copied ratings from another game or a linear conversion of Transfermarkt market value. Estimating technical/physical/mental scores needs transparent methodology, uncertainty and bias checks, as described in [DATA_MODEL.md](DATA_MODEL.md).

Season 2026/27 data may be incomplete or inconsistent across sources; unresolved identities/contract terms must remain unknown rather than invented facts. Missing fields can receive explicitly labeled **gameplay estimates** where appropriate, but must not be represented as official facts.

The [measured M0 original-content inventory](M0_ORIGINAL_CONTENT_REVIEW.md) records the Git-tracked asset/artwork and synthetic-versus-research-only boundary with source and CI evidence. It does **not** replace independent release-specific rights review.

## Local repository review automation

`python3 scripts/repo_audit.py` checks Git-tracked filenames, declared
assets, suspicious credential patterns and external GitHub Actions pins;
its deterministic inventory figures are recorded in CI. Undeclared
images, logos, archive/database dumps and external datasets cause a
review failure rather than silently shipping in the repository.
Adding a path to the synthetic pack's `assetPaths` list is **not** itself
permission or evidence of ownership. All real-world football facts,
photography, crests and database records still require an independent
documented provenance and redistribution-rights review.

## Repository and privacy boundaries

This repository is public and proprietary. Copyright in our code does **not** transfer rights to external databases, player photos or club branding. Do not commit API credentials, unlicensed datasets or personally sensitive records. Review the handling of minors and publicity/privacy rights before publishing personal data about academy players.

## Wikipedia-first prototype research decision (2026-10-14)

Per the owner's later instruction, use **Wikipedia first** for discovering roster prototypes, biographies, dates, roles, management and coaching, with edition-specific historical citations. [Reviewed Wikipedia revisions and the 16-club section index](WIKIPEDIA_ROSTER_BASELINE.md) establish links and limited affiliation observations, not full 14 October RPL registration lists. The Wikipedia *2026/27 squads* article tracks **players with an RPL appearance**, not the eligible registered denominator. Separately use official dated documents to resolve transfers, loans, registered-team eligibility and acting-coach/appointment changes. Wikipedia prose is generally CC BY-SA 4.0 and media carry their own licensing requirements; avoid copying full article text, tables, pictures or crests into this proprietary repo/game absent a documented rights plan. Limit initial repository artifacts to links, revision metadata, aggregate evidence and carefully selected case notes. The source priority change is **not** an authorization to ingest a Wikipedia dataset or overwrite existing gameplay/saves.
