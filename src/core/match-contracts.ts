import type { Fixture } from './fixtures.js';
import { isStableId } from './identifiers.js';
import {
  FIELD_ATTRIBUTE_KEYS, GOALKEEPER_ATTRIBUTE_KEYS, POSITIONS,
  type Catalog, type MatchLineup, type MatchRosterRules, type Position,
} from './model.js';
import { hasExactDataKeys, isDenseDataArray } from './exact-data-shape.js';
import { isPlainJsonTree } from './plain-json-tree.js';
import { RNG_VERSION } from './rng.js';
import { validateTacticalPlan, type TacticalPlan } from './tactics.js';
import { validateCatalog, validateLineup, type ValidationError } from './validation.js';

/**
 * M0 ledger protocol. Only shots and full time are supported here.
 * Substitutions, cards, own goals, added time and injuries require a
 * future explicitly versioned event contract, not guessed behavior.
 */
export const MATCH_LEDGER_VERSION = 1 as const;
/** M0 derives reports only; engine version 0 explicitly means no match generator. */
export const M0_ENGINE_VERSION = '0' as const;
export const M0_RULES_PACK_ID = 'synthetic-rpl-scale' as const;
export const M0_RULES_PACK_VERSION = '1' as const;
export type ShotOutcome = 'goal' | 'saved' | 'off-target' | 'blocked';

interface EventBase {
  readonly id: string;
  readonly sequence: number;
  /** Seconds of virtual match time; monotonic, never wall-clock time. */
  readonly elapsedSeconds: number;
}
export interface ShotEvent extends EventBase {
  readonly type: 'shot';
  readonly teamId: string;
  readonly playerId: string;
  /** Fixed-point probability, 0..1000, to avoid floating-point summary drift. */
  readonly xgMilli: number;
  readonly outcome: ShotOutcome;
}
export interface FullTimeEvent extends EventBase {
  readonly type: 'full-time';
}
export type MatchLedgerEvent = ShotEvent | FullTimeEvent;

export interface MatchLedgerInput {
  readonly schemaVersion: typeof MATCH_LEDGER_VERSION;
  readonly engineVersion: typeof M0_ENGINE_VERSION;
  readonly rulesPackId: typeof M0_RULES_PACK_ID;
  readonly rulesPackVersion: typeof M0_RULES_PACK_VERSION;
  readonly fixture: Fixture;
  readonly catalog: Catalog;
  readonly homeLineup: MatchLineup;
  readonly awayLineup: MatchLineup;
  readonly homeTactics: TacticalPlan;
  readonly awayTactics: TacticalPlan;
  readonly rosterRules: MatchRosterRules;
  readonly rngAlgorithmVersion: typeof RNG_VERSION;
  readonly rngSeed: number;
  readonly events: readonly MatchLedgerEvent[];
}
export interface MatchTeamReport {
  readonly goals: number;
  readonly shots: number;
  readonly shotsOnTarget: number;
  readonly xgMilli: number;
}
export interface MatchLedgerReport {
  readonly fixtureId: string;
  readonly home: MatchTeamReport;
  readonly away: MatchTeamReport;
}
export type MatchLedgerResult =
  | { readonly ok: true; readonly report: MatchLedgerReport }
  | { readonly ok: false; readonly errors: readonly ValidationError[] };

const MAX_EVENTS = 4096;
const MAX_SECONDS = 130 * 60;
const SHOT_KEYS = ['id', 'sequence', 'elapsedSeconds', 'type', 'teamId', 'playerId', 'xgMilli', 'outcome'] as const;
const FULL_TIME_KEYS = ['id', 'sequence', 'elapsedSeconds', 'type'] as const;
const SHOT_OUTCOMES = new Set<string>(['goal', 'saved', 'off-target', 'blocked']);
const fail = (code: string, at: string): ValidationError => ({ code, at });
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const MATCH_FIELDS = [
  'schemaVersion', 'engineVersion', 'rulesPackId', 'rulesPackVersion',
  'fixture', 'catalog', 'homeLineup', 'awayLineup', 'homeTactics', 'awayTactics',
  'rosterRules', 'rngAlgorithmVersion', 'rngSeed',
] as const;
const FIXTURE_FIELDS = ['id', 'round', 'homeClubId', 'awayClubId'] as const;
const CATALOG_FIELDS = ['schemaVersion', 'source', 'packId', 'packVersion', 'players', 'clubs'] as const;
const PLAYER_FIELDS = ['id', 'displayName', 'primaryPosition', 'foreignerForCompetition', 'attributes'] as const;
const ATTRIBUTE_FIELDS = [...FIELD_ATTRIBUTE_KEYS, ...GOALKEEPER_ATTRIBUTE_KEYS];
const CLUB_FIELDS = ['id', 'displayName', 'registeredPlayerIds'] as const;
const LINEUP_FIELDS = ['clubId', 'starters', 'bench'] as const;
const TACTICS_FIELDS = [
  'schemaVersion', 'clubId', 'formation', 'mentality', 'pressing', 'compactness',
  'defensiveLine', 'passingRisk', 'tempo',
] as const;
const ROSTER_FIELDS = ['starterCount', 'maxBench', 'maxForeignersOnField'] as const;

// Check consumed fields without reading accessors or imposing new keys on historical records.
function hasDataFields(value: unknown, fields: readonly string[]): boolean {
  if (!isRecord(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  return fields.every(key => {
    const property = Object.getOwnPropertyDescriptor(value, key);
    return property?.enumerable === true && Object.hasOwn(property, 'value');
  });
}

const ownedReplayCatalogs = new WeakMap<Catalog, readonly Position[]>();

function hasCatalogShape(catalog: Catalog): boolean {
  if (!hasDataFields(catalog, CATALOG_FIELDS) ||
      !isDenseDataArray(catalog.players, 2048) ||
      !isDenseDataArray(catalog.clubs, 64)) return false;
  for (const player of catalog.players) {
    if (!hasDataFields(player, PLAYER_FIELDS) || typeof player.id !== 'string' ||
        typeof player.displayName !== 'string' ||
        !hasDataFields(player.attributes, ATTRIBUTE_FIELDS)) return false;
  }
  for (const club of catalog.clubs) {
    if (!hasDataFields(club, CLUB_FIELDS) || typeof club.id !== 'string' ||
        typeof club.displayName !== 'string' ||
        !isDenseDataArray(club.registeredPlayerIds, 128)) return false;
    for (const id of club.registeredPlayerIds) {
      if (!isStableId(id)) return false;
    }
  }
  return true;
}

/** Optimization only: normal admission remains authoritative when no snapshot is made. */
export function snapshotReplayPrematch(input: unknown): unknown {
  if (!isRecord(input) || !hasExactDataKeys(input, MATCH_FIELDS)) return input;
  const catalog = input.catalog as Catalog;
  if (ownedReplayCatalogs.has(catalog)) return input;
  if (!hasCatalogShape(catalog) || !isPlainJsonTree(catalog)) return input;
  try {
    const encoded = JSON.stringify(catalog);
    if (encoded.length > 10_000_000) return input;
    const owned = JSON.parse(encoded) as Catalog;
    if (!hasCatalogShape(owned) || validateCatalog(owned).length) return input;
    // The frozen catalog can reuse validation of its own fields.
    for (const player of owned.players) {
      Object.freeze(player.attributes);
      Object.freeze(player);
    }
    for (const club of owned.clubs) {
      Object.freeze(club.registeredPlayerIds);
      Object.freeze(club);
    }
    Object.freeze(owned.players);
    Object.freeze(owned.clubs);
    Object.freeze(owned);
    ownedReplayCatalogs.set(owned, [...new Set(owned.players.map(player => player.primaryPosition))]);
    return { ...input, catalog: owned };
  } catch {
    return input;
  }
}

/** Bound collection work and reject unsafe data descriptors before typed validators. */
function hasBasicMatchShape(input: MatchLedgerInput): boolean {
  if (!hasDataFields(input, MATCH_FIELDS)) return false;
  const { fixture, catalog, homeLineup, awayLineup, homeTactics, awayTactics, rosterRules } = input;
  if (!hasDataFields(fixture, FIXTURE_FIELDS) ||
      (!ownedReplayCatalogs.has(catalog) && !hasCatalogShape(catalog)) ||
      !hasDataFields(homeLineup, LINEUP_FIELDS) || !hasDataFields(awayLineup, LINEUP_FIELDS) ||
      !hasDataFields(homeTactics, TACTICS_FIELDS) || !hasDataFields(awayTactics, TACTICS_FIELDS) ||
      !hasDataFields(rosterRules, ROSTER_FIELDS) ||
      !isDenseDataArray(homeLineup.starters, 11) || !isDenseDataArray(homeLineup.bench, 128) ||
      !isDenseDataArray(awayLineup.starters, 11) || !isDenseDataArray(awayLineup.bench, 128)) return false;
  for (const lineup of [homeLineup, awayLineup]) {
    for (const ids of [lineup.starters, lineup.bench]) {
      for (const id of ids) if (typeof id !== 'string') return false;
    }
  }
  return true;
}

function emptyStats(): { goals: number; shots: number; shotsOnTarget: number; xgMilli: number } {
  return { goals: 0, shots: 0, shotsOnTarget: 0, xgMilli: 0 };
}

/**
 * Pure and bounded ledger validation/derivation; does not simulate any events,
 * read external state, or mutate the source catalog/lineups.
 */
export function deriveMatchLedger(input: MatchLedgerInput): MatchLedgerResult {
  if (!isRecord(input) || !hasBasicMatchShape(input)) {
    return { ok: false, errors: [fail('INVALID_MATCH_SHAPE', 'input')] };
  }
  const errors: ValidationError[] = [];
  const { fixture, catalog, homeLineup, awayLineup, rosterRules } = input;
  const eventList = Object.getOwnPropertyDescriptor(input, 'events');
  const events: unknown = eventList?.enumerable && Object.hasOwn(eventList, 'value')
    ? eventList.value : null;

  if (!isStableId(fixture.id) || !Number.isInteger(fixture.round) || fixture.round < 1 ||
      fixture.homeClubId === fixture.awayClubId ||
      !isStableId(fixture.homeClubId) || !isStableId(fixture.awayClubId)) {
    errors.push(fail('INVALID_FIXTURE', 'fixture'));
  }
  if (input.schemaVersion !== MATCH_LEDGER_VERSION ||
      input.engineVersion !== M0_ENGINE_VERSION ||
      input.rulesPackId !== M0_RULES_PACK_ID ||
      input.rulesPackVersion !== M0_RULES_PACK_VERSION ||
      input.rngAlgorithmVersion !== RNG_VERSION ||
      !Number.isInteger(input.rngSeed) || input.rngSeed < 1 || input.rngSeed > 0xffffffff) {
    errors.push(fail('INVALID_MATCH_VERSION_OR_SEED', 'input'));
  }
  if (!Array.isArray(events) || Object.getPrototypeOf(events) !== Array.prototype ||
      events.length < 1 || events.length > MAX_EVENTS ||
      Reflect.ownKeys(events).length !== events.length + 1) {
    return { ok: false, errors: [...errors, fail('INVALID_EVENT_COUNT', 'events')] };
  }

  // M0 ledger remains a frozen v1 contract. A v2 tactical plan is valid
  // only in its explicitly versioned M1 simulation, never as M0 evidence.
  if (input.homeTactics.schemaVersion !== 1 || input.awayTactics.schemaVersion !== 1) {
    errors.push(fail('INVALID_TACTICS_ID', 'tactics.schemaVersion'));
  }
  errors.push(...validateTacticalPlan(input.homeTactics, fixture.homeClubId));
  errors.push(...validateTacticalPlan(input.awayTactics, fixture.awayClubId));
  // The exported position list is outside the frozen catalog.
  if (!ownedReplayCatalogs.get(catalog)?.every(position => POSITIONS.includes(position))) {
    errors.push(...validateCatalog(catalog));
  }
  const homeClub = catalog.clubs.find(club => club.id === fixture.homeClubId);
  const awayClub = catalog.clubs.find(club => club.id === fixture.awayClubId);
  if (!homeClub || !awayClub) errors.push(fail('UNKNOWN_FIXTURE_CLUB', 'fixture'));
  const players = new Map(catalog.players.map(player => [player.id, player]));
  if (homeClub) errors.push(...validateLineup(homeLineup, homeClub, players, rosterRules));
  if (awayClub) errors.push(...validateLineup(awayLineup, awayClub, players, rosterRules));
  if (errors.length) return { ok: false, errors };

  const home = emptyStats(), away = emptyStats();
  const activeHome = new Set(homeLineup.starters), activeAway = new Set(awayLineup.starters);
  const seenIds = new Set<string>();
  let previousSecond = 0;
  let hasFullTime = false;
  for (let index = 0; index < events.length; index++) {
    const at = 'events[' + index + ']';
    const item = Object.getOwnPropertyDescriptor(events, index);
    const candidate: unknown = item?.enumerable && Object.hasOwn(item, 'value')
      ? item.value : null;
    if (!isRecord(candidate) ||
        (Object.getPrototypeOf(candidate) !== Object.prototype &&
         Object.getPrototypeOf(candidate) !== null)) {
      errors.push(fail('INVALID_EVENT_SHAPE', at));
      continue;
    }
    const type = Object.getOwnPropertyDescriptor(candidate, 'type');
    if (!type?.enumerable || !Object.hasOwn(type, 'value')) {
      errors.push(fail('INVALID_EVENT_SHAPE', at));
      continue;
    }
    const fields = type.value === 'shot' ? SHOT_KEYS :
      type.value === 'full-time' ? FULL_TIME_KEYS : null;
    if (!fields) {
      errors.push(fail('UNSUPPORTED_EVENT', at));
      continue;
    }
    if (Reflect.ownKeys(candidate).length !== fields.length ||
        fields.some(key => {
          const property = Object.getOwnPropertyDescriptor(candidate, key);
          return !property?.enumerable || !Object.hasOwn(property, 'value');
        })) {
      errors.push(fail('INVALID_EVENT_SHAPE', at));
      continue;
    }
    const event = candidate as unknown as MatchLedgerEvent;
    if (!isStableId(event.id) || seenIds.has(event.id)) errors.push(fail('INVALID_EVENT_ID', at));
    seenIds.add(event.id);
    if (!Number.isInteger(event.sequence) || event.sequence !== index + 1 ||
        !Number.isInteger(event.elapsedSeconds) ||
        event.elapsedSeconds < previousSecond || event.elapsedSeconds < 0 ||
        event.elapsedSeconds > MAX_SECONDS) errors.push(fail('INVALID_EVENT_ORDER', at));
    if (Number.isInteger(event.elapsedSeconds)) previousSecond = event.elapsedSeconds;

    if (event.type === 'full-time') {
      if (hasFullTime || index !== events.length - 1 ||
          !Number.isInteger(event.elapsedSeconds) ||
          event.elapsedSeconds < 90 * 60) errors.push(fail('INVALID_FULL_TIME', at));
      hasFullTime = true;
    } else if (event.type === 'shot') {
      const team = event.teamId === fixture.homeClubId ? home :
        event.teamId === fixture.awayClubId ? away : null;
      const active = event.teamId === fixture.homeClubId ? activeHome :
        event.teamId === fixture.awayClubId ? activeAway : null;
      if (!team || !active?.has(event.playerId)) errors.push(fail('INVALID_SHOOTER', at));
      const validShot = Number.isInteger(event.xgMilli) &&
        event.xgMilli >= 0 && event.xgMilli <= 1000 && SHOT_OUTCOMES.has(event.outcome);
      if (!validShot) errors.push(fail('INVALID_SHOT', at));
      if (team && validShot) {
        team.shots++;
        team.xgMilli += event.xgMilli;
        if (event.outcome === 'goal' || event.outcome === 'saved') team.shotsOnTarget++;
        if (event.outcome === 'goal') team.goals++;
      }
    } else {
      errors.push(fail('UNSUPPORTED_EVENT', at));
    }
  }
  if (!hasFullTime) errors.push(fail('MISSING_FULL_TIME', 'events'));
  return errors.length ? { ok: false, errors } :
    { ok: true, report: { fixtureId: fixture.id, home, away } };
}
