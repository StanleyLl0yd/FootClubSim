import { sameCanonicalDataValue } from './canonical-value.js';
import { hasExactDataKeys as own, isDenseDataArray } from './exact-data-shape.js';
import { isPlainJsonTree } from './plain-json-tree.js';
import { generateDoubleRoundRobin, type Fixture } from './fixtures.js';
import { isStableId } from './identifiers.js';
import {
  M1_V5_ENGINE_VERSION, M1_V5_EVENT_SCHEMA_VERSION,
  simulateM1V5Phases, type M1V5Result,
} from './m1-phases-v5.js';
import type { MatchLedgerReport } from './match-contracts.js';
import type { Catalog } from './model.js';
import { readInitialCareer, type InitialCareerSave } from './save.js';

/**
 * Versioned standalone M1 result journal, NOT an upgrade of M0 save v1.
 * A trusted career storage layer must compare-and-swap this whole value.
 */
export const M1_RESULT_JOURNAL_SCHEMA_VERSION = 1 as const;
export const M1_APPLY_COMMAND_SCHEMA_VERSION = 1 as const;
const JOURNAL_KEYS = [
  'schemaVersion', 'careerId', 'controlledClubId', 'basePackId',
  'basePackVersion', 'revision', 'results',
] as const;
const RESULT_KEYS = [
  'commandId', 'fixtureId', 'round', 'homeClubId', 'awayClubId',
  'report', 'engineVersion', 'eventSchemaVersion', 'rngSeed',
  'rngState', 'eventCount',
] as const;
const APPLY_KEYS = [
  'schemaVersion', 'commandId', 'careerId', 'expectedRevision',
  'prematch', 'policy', 'plannedCommands', 'result',
] as const;
export interface M1AppliedFixture {
  readonly commandId: string;
  readonly fixtureId: string;
  readonly round: number;
  readonly homeClubId: string;
  readonly awayClubId: string;
  readonly report: MatchLedgerReport;
  readonly engineVersion: typeof M1_V5_ENGINE_VERSION;
  readonly eventSchemaVersion: typeof M1_V5_EVENT_SCHEMA_VERSION;
  readonly rngSeed: number;
  readonly rngState: number;
  readonly eventCount: number;
}
export interface M1MatchResultJournal {
  readonly schemaVersion: typeof M1_RESULT_JOURNAL_SCHEMA_VERSION;
  readonly careerId: string;
  readonly controlledClubId: string;
  readonly basePackId: string;
  readonly basePackVersion: string;
  readonly revision: number;
  readonly results: readonly M1AppliedFixture[];
}
export interface M1MatchApplyRequest {
  readonly schemaVersion: typeof M1_APPLY_COMMAND_SCHEMA_VERSION;
  readonly commandId: string;
  readonly careerId: string;
  readonly expectedRevision: number;
  readonly prematch: unknown;
  readonly policy: unknown;
  readonly plannedCommands: unknown;
  readonly result: M1V5Result;
}
export type M1MatchJournalError =
  | 'INVALID_INITIAL_CAREER' | 'INVALID_JOURNAL' | 'INVALID_APPLY_COMMAND'
  | 'WRONG_CAREER' | 'STALE_REVISION' | 'DUPLICATE_COMMAND'
  | 'DUPLICATE_FIXTURE' | 'UNKNOWN_FIXTURE' | 'UNTRUSTED_PACK'
  | 'INVALID_MATCH_RESULT' | 'REVISION_LIMIT' | 'INVALID_BATCH';
export type M1MatchJournalResult =
  | Readonly<{ ok: true; journal: M1MatchResultJournal }>
  | Readonly<{ ok: false; error: M1MatchJournalError }>;
const fail = (error: M1MatchJournalError): M1MatchJournalResult => ({ ok: false, error });
const rec = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const int = (value: unknown, min: number, max: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;

export function readM1JournalInitialCareer(candidate: unknown): InitialCareerSave | null {
  if (!isPlainJsonTree(candidate)) return null;
  const canonical = readInitialCareer(candidate);
  // A valid M0 snapshot need not represent a schedulable competition.
  // All M1 result journals require the even-club calendar before replay.
  if (!canonical || canonical.catalog.clubs.length < 2 ||
      canonical.catalog.clubs.length % 2 !== 0) return null;
  return sameCanonicalDataValue(canonical, candidate) ? canonical : null;
}
function fixtureMap(catalog: Catalog): ReadonlyMap<string, Fixture> {
  return new Map(generateDoubleRoundRobin(catalog.clubs.map(club => club.id))
    .flatMap(round => round.fixtures).map(fixture => [fixture.id, fixture]));
}
function readScore(value: unknown, fixtureId: string): MatchLedgerReport | null {
  if (!rec(value) || !own(value, ['fixtureId', 'home', 'away']) ||
      value.fixtureId !== fixtureId || !rec(value.home) || !rec(value.away)) return null;
  for (const side of ['home', 'away'] as const) {
    const stats = value[side] as Record<string, unknown>;
    if (!own(stats, ['goals', 'shots', 'shotsOnTarget', 'xgMilli']) ||
        !int(stats.goals, 0, 18) || !int(stats.shots, 0, 18) ||
        !int(stats.shotsOnTarget, 0, 18) ||
        !int(stats.xgMilli, 0, 18000) ||
        stats.goals > stats.shotsOnTarget || stats.shotsOnTarget > stats.shots) return null;
  }
  return value as unknown as MatchLedgerReport;
}
function readJournal(candidate: unknown, original: InitialCareerSave):
  M1MatchResultJournal | null {
  if (!rec(candidate) || !own(candidate, JOURNAL_KEYS) ||
      candidate.schemaVersion !== M1_RESULT_JOURNAL_SCHEMA_VERSION ||
      candidate.careerId !== original.careerId ||
      candidate.controlledClubId !== original.selectedClubId ||
      candidate.basePackId !== original.basePackId ||
      candidate.basePackVersion !== original.basePackVersion ||
      !isDenseDataArray(candidate.results, 240) ||
      !int(candidate.revision, 0, 240) ||
      candidate.results.length !== candidate.revision) return null;
  const fixtures = fixtureMap(original.catalog);
  const ids = new Set<string>(), commands = new Set<string>();
  const copied: M1AppliedFixture[] = [];
  for (const item of candidate.results) {
    if (!rec(item) || !own(item, RESULT_KEYS) ||
        !isStableId(item.commandId) || !isStableId(item.fixtureId) ||
        commands.has(item.commandId) || ids.has(item.fixtureId) ||
        !int(item.round, 1, 30) ||
        !int(item.rngSeed, 1, 0xffffffff) ||
        !int(item.rngState, 1, 0xffffffff) ||
        !int(item.eventCount, 1, 29) ||
        item.engineVersion !== M1_V5_ENGINE_VERSION ||
        item.eventSchemaVersion !== M1_V5_EVENT_SCHEMA_VERSION) return null;
    const fixture = fixtures.get(item.fixtureId);
    if (!fixture || fixture.round !== item.round ||
        fixture.homeClubId !== item.homeClubId ||
        fixture.awayClubId !== item.awayClubId) return null;
    const report = readScore(item.report, fixture.id);
    if (!report) return null;
    ids.add(fixture.id);
    commands.add(item.commandId);
    copied.push({
      commandId: item.commandId,
      fixtureId: fixture.id, round: fixture.round,
      homeClubId: fixture.homeClubId, awayClubId: fixture.awayClubId,
      report: {
        fixtureId: fixture.id,
        home: { ...report.home }, away: { ...report.away },
      },
      engineVersion: M1_V5_ENGINE_VERSION,
      eventSchemaVersion: M1_V5_EVENT_SCHEMA_VERSION,
      rngSeed: item.rngSeed, rngState: item.rngState, eventCount: item.eventCount,
    });
  }
  return {
    schemaVersion: M1_RESULT_JOURNAL_SCHEMA_VERSION,
    careerId: original.careerId, controlledClubId: original.selectedClubId,
    basePackId: original.basePackId, basePackVersion: original.basePackVersion,
    revision: candidate.revision as number, results: copied,
  };
}

/** Validate a saved journal against the unchanged trusted source before deriving views. */
export function validateM1MatchResultJournal(
  initialCareer: unknown, journalCandidate: unknown,
): M1MatchJournalResult {
  const original = readM1JournalInitialCareer(initialCareer);
  if (!original) return fail('INVALID_INITIAL_CAREER');
  const validated = readJournal(journalCandidate, original);
  return validated ? { ok: true, journal: validated } : fail('INVALID_JOURNAL');
}

/** Initialize a distinct M1 prototype journal without migrating M0 bytes. */
export function startM1MatchResultJournal(initialCareer: unknown): M1MatchJournalResult {
  const original = readM1JournalInitialCareer(initialCareer);
  if (!original) return fail('INVALID_INITIAL_CAREER');
  return { ok: true, journal: {
    schemaVersion: M1_RESULT_JOURNAL_SCHEMA_VERSION,
    careerId: original.careerId, controlledClubId: original.selectedClubId,
    basePackId: original.basePackId, basePackVersion: original.basePackVersion,
    revision: 0, results: [],
  } };
}

/**
 * Pure transaction proposal. No storage write is performed.
 * External persistence MUST atomically CAS revision+careerId or a second
 * concurrent writer could lose data despite these local checks.
 */
export function applyM1MatchResult(
  initialCareer: unknown, journalCandidate: unknown, candidate: unknown,
): M1MatchJournalResult {
  const original = readM1JournalInitialCareer(initialCareer);
  if (!original) return fail('INVALID_INITIAL_CAREER');
  const current = readJournal(journalCandidate, original);
  if (!current) return fail('INVALID_JOURNAL');
  if (!rec(candidate) || !own(candidate, APPLY_KEYS) ||
      candidate.schemaVersion !== M1_APPLY_COMMAND_SCHEMA_VERSION ||
      !isStableId(candidate.commandId) || !isStableId(candidate.careerId) ||
      !int(candidate.expectedRevision, 0, 240) ||
      !rec(candidate.prematch) || !isDenseDataArray(candidate.plannedCommands, 138) || !rec(candidate.result)) {
    return fail('INVALID_APPLY_COMMAND');
  }
  if (candidate.careerId !== current.careerId) return fail('WRONG_CAREER');
  if (current.results.some(item => item.commandId === candidate.commandId)) {
    return fail('DUPLICATE_COMMAND');
  }
  const fixture: unknown = Object.getOwnPropertyDescriptor(candidate.prematch, 'fixture')?.value;
  if (!rec(fixture) || !isPlainJsonTree(fixture) || !isStableId(fixture.id)) {
    return fail('INVALID_APPLY_COMMAND');
  }
  if (current.results.some(item => item.fixtureId === fixture.id)) {
    return fail('DUPLICATE_FIXTURE');
  }
  if (candidate.expectedRevision !== current.revision) return fail('STALE_REVISION');
  if (current.revision >= 240) return fail('REVISION_LIMIT');
  const canon = fixtureMap(original.catalog).get(fixture.id);
  if (!canon || !sameCanonicalDataValue(canon, fixture)) return fail('UNKNOWN_FIXTURE');
  if (!sameCanonicalDataValue(original.catalog,
    Object.getOwnPropertyDescriptor(candidate.prematch, 'catalog')?.value)) {
    return fail('UNTRUSTED_PACK');
  }
  const simulated = simulateM1V5Phases(
    candidate.prematch, candidate.policy, candidate.plannedCommands,
  );
  if (!simulated.ok || !sameCanonicalDataValue(simulated, candidate.result)) {
    return fail('INVALID_MATCH_RESULT');
  }
  const result: M1AppliedFixture = {
    commandId: candidate.commandId,
    fixtureId: canon.id, round: canon.round,
    homeClubId: canon.homeClubId, awayClubId: canon.awayClubId,
    report: {
      fixtureId: canon.id,
      home: { ...simulated.report.home },
      away: { ...simulated.report.away },
    },
    engineVersion: M1_V5_ENGINE_VERSION,
    eventSchemaVersion: M1_V5_EVENT_SCHEMA_VERSION,
    rngSeed: simulated.rngSeed, rngState: simulated.rngState,
    eventCount: simulated.events.length,
  };
  return { ok: true, journal: {
    ...current, revision: current.revision + 1,
    results: [...current.results, result],
  } };
}

/**
 * Multi-fixture proposal: either every command validates in order or the
 * caller receives an error and NO intermediate journal. The original input
 * is never mutated. Persist only the final successful CAS revision.
 */
export function applyM1MatchResultBatch(
  initialCareer: unknown, journalCandidate: unknown, requests: unknown,
): M1MatchJournalResult {
  if (!isDenseDataArray(requests, 16) || requests.length < 1) {
    return fail('INVALID_BATCH');
  }
  let staged: unknown = journalCandidate;
  for (const request of requests) {
    const next = applyM1MatchResult(initialCareer, staged, request);
    if (!next.ok) return next;
    staged = next.journal;
  }
  return { ok: true, journal: staged as M1MatchResultJournal };
}
