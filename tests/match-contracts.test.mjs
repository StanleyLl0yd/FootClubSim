import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyntheticRplScaleCatalog, defaultSyntheticLineup } from '../dist/core/synthetic.js';
import { generateDoubleRoundRobin } from '../dist/core/fixtures.js';
import { POSITIONS } from '../dist/core/model.js';
import { MATCH_LEDGER_VERSION, M0_ENGINE_VERSION, M0_RULES_PACK_ID, M0_RULES_PACK_VERSION, deriveMatchLedger, snapshotReplayPrematch } from '../dist/core/match-contracts.js';
import { RNG_VERSION } from '../dist/core/rng.js';
import { defaultTacticalPlan } from '../dist/core/tactics.js';

const catalog = createSyntheticRplScaleCatalog(77);
const clubs = new Map(catalog.clubs.map(c => [c.id, c]));
const fixture = generateDoubleRoundRobin(catalog.clubs.map(c => c.id))[0].fixtures[0];
const homeLineup = defaultSyntheticLineup(clubs.get(fixture.homeClubId));
const awayLineup = defaultSyntheticLineup(clubs.get(fixture.awayClubId));
const end = { id: 'end', sequence: 1, elapsedSeconds: 5400, type: 'full-time' };
const base = {
  schemaVersion: MATCH_LEDGER_VERSION,
  engineVersion: M0_ENGINE_VERSION,
  rulesPackId: M0_RULES_PACK_ID,
  rulesPackVersion: M0_RULES_PACK_VERSION,
  fixture, catalog,
  homeLineup, awayLineup,
  homeTactics: defaultTacticalPlan(fixture.homeClubId),
  awayTactics: defaultTacticalPlan(fixture.awayClubId),
  rosterRules: { starterCount: 11, maxBench: 12, maxForeignersOnField: 7 },
  rngAlgorithmVersion: RNG_VERSION, rngSeed: 42,
  events: [end],
};

test('nil-nil match derives all-zero statistics from end-only ledger', () => {
  const result = deriveMatchLedger(base);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.report, {
    fixtureId: fixture.id,
    home: { goals: 0, shots: 0, shotsOnTarget: 0, xgMilli: 0 },
    away: { goals: 0, shots: 0, shotsOnTarget: 0, xgMilli: 0 },
  });
});

test('goals, on-target shots and fixed-point xG follow ordered events only', () => {
  const shots = [
    { id: 's1', sequence: 1, elapsedSeconds: 45, type: 'shot', teamId: fixture.homeClubId,
      playerId: homeLineup.starters[10], xgMilli: 250, outcome: 'goal' },
    { id: 's2', sequence: 2, elapsedSeconds: 2345, type: 'shot', teamId: fixture.awayClubId,
      playerId: awayLineup.starters[10], xgMilli: 130, outcome: 'saved' },
    { id: 's3', sequence: 3, elapsedSeconds: 5201, type: 'shot', teamId: fixture.homeClubId,
      playerId: homeLineup.starters[9], xgMilli: 70, outcome: 'blocked' },
  ];
  const result = deriveMatchLedger({ ...base, events: [...shots, { ...end, sequence: 4 }] });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.report.home, { goals: 1, shots: 2, shotsOnTarget: 1, xgMilli: 320 });
    assert.deepEqual(result.report.away, { goals: 0, shots: 1, shotsOnTarget: 1, xgMilli: 130 });
  }
  assert.deepEqual(deriveMatchLedger({ ...base, events: [...shots, { ...end, sequence: 4 }] }), result);
});

test('all four shot outcomes preserve report arithmetic and invalid outcomes fail', () => {
  const outcomes = ['goal', 'saved', 'off-target', 'blocked'];
  const shots = outcomes.map((outcome, i) => ({
    id: 'outcome-' + i, sequence: i + 1, elapsedSeconds: i * 100,
    type: 'shot', teamId: fixture.homeClubId, playerId: homeLineup.starters[10],
    xgMilli: 100 + i * 10, outcome,
  }));
  const result = deriveMatchLedger({ ...base, events: [...shots, { ...end, sequence: 5 }] });
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.report.home, {
    goals: 1, shots: 4, shotsOnTarget: 2, xgMilli: 460,
  });
  const invalid = deriveMatchLedger({ ...base, events: [
    { ...shots[0], outcome: 'penalty' }, { ...end, sequence: 2 },
  ] });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.ok(invalid.errors.some(e => e.code === 'INVALID_SHOT'));
});

test('wrong fixture clubs and illegal lineups prevent ledger evaluation', () => {
  const wrong = deriveMatchLedger({ ...base, fixture: { ...fixture, awayClubId: fixture.homeClubId } });
  assert.equal(wrong.ok, false);
  if (!wrong.ok) assert.ok(wrong.errors.some(e => e.code === 'INVALID_FIXTURE'));
  const noKeeper = deriveMatchLedger({ ...base, homeLineup: {
    ...homeLineup, starters: homeLineup.starters.slice(1).concat(homeLineup.bench[0]),
  } });
  assert.equal(noKeeper.ok, false);
  if (!noKeeper.ok) assert.ok(noKeeper.errors.some(e => e.code === 'GOALKEEPER_COUNT'));
});

test('duplicate events, backdating, bad sequences and missing full time are rejected', () => {
  const shot = { id: 'shot', sequence: 1, elapsedSeconds: 4000, type: 'shot',
    teamId: fixture.homeClubId, playerId: homeLineup.starters[10], xgMilli: 100, outcome: 'saved' };
  for (const events of [
    [shot, { ...end, id: 'shot', sequence: 2 }],
    [shot, { ...end, sequence: 2, elapsedSeconds: 3000 }],
    [shot, { ...end, sequence: 3 }],
    [shot],
    [{ ...end, elapsedSeconds: 100 }],
  ]) {
    assert.equal(deriveMatchLedger({ ...base, events }).ok, false);
  }
});

test('invalid event types, shooters, xG and RNG version cannot be accepted', () => {
  const shot = { id: 'shot', sequence: 1, elapsedSeconds: 100, type: 'shot',
    teamId: fixture.homeClubId, playerId: homeLineup.starters[10], xgMilli: 500, outcome: 'goal' };
  for (const changed of [
    { ...shot, teamId: 'unregistered' },
    { ...shot, playerId: awayLineup.starters[10] },
    { ...shot, xgMilli: 1001 },
    { ...shot, outcome: 'unknown' },
    { ...shot, type: 'score' },
  ]) {
    assert.equal(deriveMatchLedger({ ...base, events: [changed, { ...end, sequence: 2 }] }).ok, false);
  }
  assert.equal(deriveMatchLedger({ ...base, rngSeed: 0 }).ok, false);
  assert.equal(deriveMatchLedger({ ...base, rngAlgorithmVersion: 'other' }).ok, false);
});

test('long or empty ledger is rejected before simulation', () => {
  assert.equal(deriveMatchLedger({ ...base, events: [] }).ok, false);
  assert.equal(deriveMatchLedger({ ...base, events: Array(4097).fill(end) }).ok, false);
});

test('both club tactical plans must match the fixture and pass validated ranges', () => {
  for (const change of [
    { ...base.homeTactics, clubId: fixture.awayClubId },
    { ...base.homeTactics, formation: '4-4-4' },
    { ...base.homeTactics, pressing: 101 },
    { ...base.homeTactics, tempo: NaN },
  ]) {
    assert.equal(deriveMatchLedger({ ...base, homeTactics: change }).ok, false);
  }
});

test('match input binds the event ledger to a specific engine and rules version', () => {
  assert.equal(deriveMatchLedger(base).ok, true);
  for (const patch of [
    { schemaVersion: 2 },
    { engineVersion: '1' },
    { rulesPackId: 'rpl-2026-27' },
    { rulesPackVersion: '2' },
  ]) {
    const result = deriveMatchLedger({ ...base, ...patch });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.some(error => error.code === 'INVALID_MATCH_VERSION_OR_SEED'));
    }
  }
});

test('malformed runtime input reports typed errors instead of crashing', () => {
  const invalidShapeCases = [
    null,
    { ...base, fixture: null },
    { ...base, catalog: null },
    { ...base, catalog: { ...catalog, players: [null] } },
    { ...base, catalog: { ...catalog, clubs: [null] } },
    { ...base, homeTactics: null },
    { ...base, homeLineup: { ...homeLineup, starters: null } },
    { ...base, rosterRules: null },
  ];
  for (const candidate of invalidShapeCases) {
    const result = deriveMatchLedger(candidate);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.some(error => error.code === 'INVALID_MATCH_SHAPE'));
    }
  }
  for (const events of [null, 'bad', [], Array(4097).fill(end)]) {
    const result = deriveMatchLedger({ ...base, events });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.some(error => error.code === 'INVALID_EVENT_COUNT'));
    }
  }
  for (const event of [null, false, 42]) {
    const result = deriveMatchLedger({ ...base, events: [event, { ...end, sequence: 2 }] });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.some(error => error.code === 'INVALID_EVENT_SHAPE'));
    }
  }
});

test('sparse catalog arrays and oversized roster references never crash match derivation', () => {
  const cases = [
    { ...base, catalog: { ...catalog, players: Array(1) } },
    { ...base, catalog: { ...catalog, clubs: Array(1) } },
    { ...base, catalog: { ...catalog, clubs: [
      { ...catalog.clubs[0], registeredPlayerIds: Array(1) },
      ...catalog.clubs.slice(1),
    ] } },
    { ...base, catalog: { ...catalog, clubs: [
      { ...catalog.clubs[0], registeredPlayerIds: Array(129).fill(catalog.players[0].id) },
      ...catalog.clubs.slice(1),
    ] } },
  ];
  for (const input of cases) {
    assert.doesNotThrow(() => deriveMatchLedger(input));
    const result = deriveMatchLedger(input);
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.some(e => e.code === 'INVALID_MATCH_SHAPE'));
  }
});

test('malformed competition foreigner flags cannot bypass match eligibility validation', () => {
  const first = catalog.players[0];
  for (const invalid of ['false', null, 1]) {
    const altered = {
      ...base,
      catalog: {
        ...catalog,
        players: [{ ...first, foreignerForCompetition: invalid }, ...catalog.players.slice(1)],
      },
    };
    const result = deriveMatchLedger(altered);
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.some(error => error.code === 'INVALID_PLAYER'));
  }
});

test('versioned match events reject undeclared fields and missing required fields', () => {
  const shot = {
    id: 's1', sequence: 1, elapsedSeconds: 200,
    type: 'shot', teamId: fixture.homeClubId,
    playerId: homeLineup.starters[10], xgMilli: 100, outcome: 'saved',
  };
  const malformed = [
    [{ ...end, debug: 'unexpected' }],
    [{ ...shot, debug: 'unexpected' }, { ...end, sequence: 2 }],
    [{ id: shot.id, sequence: shot.sequence, elapsedSeconds: shot.elapsedSeconds,
      type: shot.type, teamId: shot.teamId, xgMilli: shot.xgMilli, outcome: shot.outcome },
    { ...end, sequence: 2 }],
    [{ id: shot.id, sequence: shot.sequence, elapsedSeconds: shot.elapsedSeconds,
      type: shot.type, teamId: shot.teamId, playerId: shot.playerId, xgMilli: shot.xgMilli },
    { ...end, sequence: 2 }],
  ];
  for (const events of malformed) {
    const result = deriveMatchLedger({ ...base, events });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.some(e => e.code === 'INVALID_EVENT_SHAPE'));
  }
});

test('frozen M0 ledger refuses version-2 tactical plans', () => {
  const v2 = { ...base.homeTactics, schemaVersion: 2, formation: '4-3-3' };
  const result = deriveMatchLedger({ ...base, homeTactics: v2 });
  assert.equal(result.ok, false);
  if (!result.ok) assert.ok(result.errors.some(e =>
    e.code === 'INVALID_TACTICS_ID'));
  assert.equal(deriveMatchLedger(base).ok, true);
});

test('direct M0 prematch boundary rejects consumed accessors and malformed arrays', () => {
  let reads = 0;
  const getter = () => { reads++; throw new Error('Untrusted getter invoked'); };
  const accessed = (object, key) => Object.defineProperty(object, key, {
    enumerable: true, get: getter,
  });
  const first = catalog.players[0];
  const club = catalog.clubs[0];
  const withPlayer = player => ({ ...base, catalog: {
    ...catalog, players: [player, ...catalog.players.slice(1)],
  } });
  const withClub = value => ({ ...base, catalog: {
    ...catalog, clubs: [value, ...catalog.clubs.slice(1)],
  } });
  const cases = [
    accessed({ ...base }, 'catalog'),
    accessed({ ...base }, 'rngSeed'),
    { ...base, fixture: accessed({ ...fixture }, 'id') },
    { ...base, catalog: accessed({ ...catalog }, 'players') },
    { ...base, catalog: { ...catalog, players: accessed([...catalog.players], 0) } },
    { ...base, catalog: { ...catalog, clubs: accessed([...catalog.clubs], 'find') } },
    withPlayer(accessed({ ...first }, 'id')),
    withPlayer(accessed({ ...first }, 'attributes')),
    withPlayer({ ...first, attributes: accessed({ ...first.attributes }, 'finishing') }),
    withPlayer({ ...first, attributes: Object.defineProperty(
      { ...first.attributes }, 'finishing', { enumerable: false },
    ) }),
    withClub(accessed({ ...club }, 'registeredPlayerIds')),
    withClub({ ...club, registeredPlayerIds: accessed([...club.registeredPlayerIds], 0) }),
    { ...base, homeLineup: accessed({ ...homeLineup }, 'starters') },
    { ...base, homeLineup: { ...homeLineup, starters: accessed([...homeLineup.starters], 0) } },
    { ...base, awayLineup: { ...awayLineup, bench: Array(1) } },
    { ...base, homeTactics: accessed({ ...base.homeTactics }, 'formation') },
    { ...base, rosterRules: accessed({ ...base.rosterRules }, 'maxBench') },
    { ...base, fixture: Object.assign(Object.create({ id: fixture.id }), {
      round: fixture.round, homeClubId: fixture.homeClubId, awayClubId: fixture.awayClubId,
    }) },
  ];
  for (const candidate of cases) {
    const result = deriveMatchLedger(candidate);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.code === 'INVALID_MATCH_SHAPE'));
  }
  assert.equal(reads, 0);
  assert.equal(deriveMatchLedger(base).ok, true);
  assert.deepEqual(deriveMatchLedger({
    ...base, fixture: Object.freeze(Object.assign(Object.create(null), fixture)),
    catalog: { ...catalog, historicalMetadata: 'ignored' },
  }), deriveMatchLedger(base));
});

test('replay catalog proof belongs only to a validated immutable owned copy', () => {
  const { events, ...source } = structuredClone(base);
  const snapshot = snapshotReplayPrematch(source);
  assert.notStrictEqual(snapshot, source);
  assert.notStrictEqual(snapshot.catalog, source.catalog);
  assert.deepEqual(snapshot, source);
  assert.strictEqual(snapshotReplayPrematch(snapshot), snapshot);
  for (const object of [snapshot.catalog, snapshot.catalog.players,
    snapshot.catalog.clubs, snapshot.catalog.players[0],
    snapshot.catalog.players[0].attributes, snapshot.catalog.clubs[0],
    snapshot.catalog.clubs[0].registeredPlayerIds]) {
    assert.equal(Object.isFrozen(object), true);
  }
  assert.equal(Object.isFrozen(source.catalog), false);
  assert.equal(Object.isFrozen(source.catalog.players[0].attributes), false);
  assert.throws(() => { snapshot.catalog.players[0].attributes.finishing = 0; }, TypeError);
  assert.throws(() => { snapshot.catalog.clubs[0].registeredPlayerIds[0] = 'other'; }, TypeError);
  assert.deepEqual(deriveMatchLedger({ ...snapshot, events }), deriveMatchLedger(base));
  source.catalog.players[0].attributes.finishing = 0;
  assert.equal(deriveMatchLedger({ ...source, events }).ok, false);
  assert.strictEqual(snapshotReplayPrematch(source), source);
  assert.deepEqual(deriveMatchLedger({ ...snapshot, events }), deriveMatchLedger(base));
  const shallow = structuredClone(base);
  Object.freeze(shallow.catalog);
  assert.equal(deriveMatchLedger(shallow).ok, true);
  shallow.catalog.players[0].attributes.finishing = 0;
  assert.equal(deriveMatchLedger(shallow).ok, false);
  assert.equal(deriveMatchLedger({ ...snapshot, events, rngSeed: 0 }).ok, false);
  assert.equal(deriveMatchLedger({ ...snapshot, events,
    homeLineup: { ...snapshot.homeLineup, starters: [] } }).ok, false);
});

test('snapshot fallback never invokes a getter or blesses invalid catalog shapes', () => {
  const { events, ...source } = structuredClone(base);
  let reads = 0;
  const hostile = structuredClone(source);
  Object.defineProperty(hostile.catalog.players[0].attributes, 'finishing', {
    enumerable: true, get() { reads++; throw new Error('Untrusted getter invoked'); },
  });
  assert.strictEqual(snapshotReplayPrematch(hostile), hostile);
  assert.equal(deriveMatchLedger({ ...hostile, events }).ok, false);
  const metadata = structuredClone(source);
  Object.defineProperty(metadata.catalog, 'unused', {
    enumerable: true, get() { reads++; throw new Error('Ignored getter invoked'); },
  });
  assert.strictEqual(snapshotReplayPrematch(metadata), metadata);
  assert.equal(deriveMatchLedger({ ...metadata, events }).ok, true);
  assert.equal(reads, 0);
  const alias = structuredClone(source);
  alias.catalog.players[1].attributes = alias.catalog.players[0].attributes;
  assert.strictEqual(snapshotReplayPrematch(alias), alias);
  assert.equal(deriveMatchLedger({ ...alias, events }).ok, true);
  const bad = structuredClone(source);
  bad.catalog.players[0].id = { toString: null, valueOf: null };
  assert.strictEqual(snapshotReplayPrematch(bad), bad);
  assert.equal(deriveMatchLedger({ ...bad, events }).ok, false);
});

test('owned replay catalogs still use the current position vocabulary', () => {
  const { events, ...source } = structuredClone(base);
  const snapshot = snapshotReplayPrematch(source);
  assert.notStrictEqual(snapshot.catalog, source.catalog);
  const positions = [...POSITIONS];
  try {
    const position = source.catalog.players[0].primaryPosition;
    POSITIONS.splice(POSITIONS.indexOf(position), 1);
    const invalid = deriveMatchLedger({ ...source, events });
    assert.equal(invalid.ok, false);
    assert.deepEqual(deriveMatchLedger({ ...snapshot, events }), invalid);
  } finally {
    POSITIONS.splice(0, POSITIONS.length, ...positions);
  }
  assert.deepEqual(deriveMatchLedger({ ...snapshot, events }), deriveMatchLedger(base));
});

test('direct M0 event boundary rejects accessors, hidden fields and custom arrays', () => {
  let reads = 0;
  const getter = () => { reads++; throw new Error('Untrusted getter invoked'); };
  const accessed = (object, key) => Object.defineProperty(object, key, {
    enumerable: true, get: getter,
  });
  const hidden = Object.defineProperty({ ...end }, 'id', { enumerable: false });
  const extra = Object.defineProperty({ ...end }, 'extra', { value: 1 });
  const symbol = { ...end, [Symbol('extra')]: 1 };
  const custom = Object.setPrototypeOf([{ ...end }], Object.create(Array.prototype));
  const unknown = accessed({ ...end, type: 'unsupported' }, 'id');
  const cases = [
    accessed({ ...base }, 'events'),
    { ...base, events: accessed([{ ...end }], 0) },
    { ...base, events: [accessed({ ...end }, 'type')] },
    { ...base, events: [accessed({ ...end }, 'elapsedSeconds')] },
    { ...base, events: [hidden] },
    { ...base, events: [extra] },
    { ...base, events: [symbol] },
    { ...base, events: [Object.assign(Object.create({}), end)] },
    { ...base, events: custom },
    { ...base, events: accessed([{ ...end }], 'entries') },
    { ...base, events: [unknown] },
    { ...base, events: Array(1) },
  ];
  for (const candidate of cases) {
    const result = deriveMatchLedger(candidate);
    assert.equal(result.ok, false);
  }
  assert.equal(reads, 0);
  assert.equal(deriveMatchLedger({ ...base, events: [
    Object.freeze(Object.assign(Object.create(null), end)),
  ] }).ok, true);
  assert.equal(deriveMatchLedger(base).ok, true);
});

test('nonprimitive JSON IDs and full-time values refuse without object coercion', () => {
  const malformed = JSON.parse('{"toString":null,"valueOf":null}');
  const cases = [
    { ...base, catalog: { ...catalog, players: [
      { ...catalog.players[0], id: malformed }, ...catalog.players.slice(1),
    ] } },
    { ...base, catalog: { ...catalog, clubs: [
      { ...catalog.clubs[0], id: malformed }, ...catalog.clubs.slice(1),
    ] } },
    { ...base, homeLineup: { ...homeLineup,
      starters: [malformed, ...homeLineup.starters.slice(1)],
    } },
    { ...base, awayLineup: { ...awayLineup,
      bench: [malformed, ...awayLineup.bench.slice(1)],
    } },
  ];
  for (const candidate of cases) {
    const result = deriveMatchLedger(JSON.parse(JSON.stringify(candidate)));
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.code === 'INVALID_MATCH_SHAPE'));
  }
  const clock = deriveMatchLedger({ ...base,
    events: [{ ...end, elapsedSeconds: malformed }],
  });
  assert.equal(clock.ok, false);
  assert.ok(clock.errors.some(e => e.code === 'INVALID_EVENT_ORDER'));
  assert.ok(clock.errors.some(e => e.code === 'INVALID_FULL_TIME'));
  assert.equal(deriveMatchLedger(base).ok, true);
});
