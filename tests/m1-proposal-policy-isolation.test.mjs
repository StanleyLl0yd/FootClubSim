import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyntheticRplScaleCatalog } from '../dist/core/synthetic.js';
import { createInitialCareer } from '../dist/core/save.js';
import { startM1V8MatchJournal, applyM1V8MatchResult }
  from '../dist/core/m1-v8-result-journal.js';
import { prepareM1V113PlayableMatch }
  from '../dist/core/m1-v113-browser-playtest.js';
import { startM1V120Journal, applyM1V120Source }
  from '../dist/core/m1-v120-playable-journal.js';
import { prepareM1V122DenseOrdinaryMatch }
  from '../dist/core/m1-v122-dense-ordinary-season.js';
import { startM1V188LeagueJournal, prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch, validateM1V188LeagueJournal }
  from '../dist/core/m1-v188-league-source-journal.js';

const catalog = createSyntheticRplScaleCatalog(2026);
const career = createInitialCareer(catalog, catalog.clubs[0].id, 42,
  'proposal-policy-isolation');

function verifyIsolation(start, prepare, apply) {
  const zero = start(career);
  assert.equal(zero.ok, true);
  const a = prepare(career, zero.journal);
  assert.equal(a?.ok, true, JSON.stringify(a).slice(0, 400));
  const baseline = structuredClone(a.request);
  a.request.prematch.rosterRules.maxForeignersOnField = 0;
  a.request.policy.home.assignedActor.kind = 'staff';
  a.request.policy.away.availableStaffIds.push('unexpected-staff');
  const fresh = prepare(career, zero.journal);
  assert.equal(fresh?.ok, true, JSON.stringify(fresh).slice(0, 400));
  assert.deepEqual(fresh.request.prematch.rosterRules, baseline.prematch.rosterRules);
  assert.deepEqual(fresh.request.policy, baseline.policy);
  assert.deepEqual(fresh.request.result, baseline.result);
  const accepted = apply(career, zero.journal, baseline);
  assert.equal(accepted.ok, true, JSON.stringify(accepted).slice(0, 400));
  return accepted.journal;
}

test('v113 proposals cannot mutate later roster rules or coach policy', () => {
  verifyIsolation(startM1V8MatchJournal,
    (initial, journal) => prepareM1V113PlayableMatch(initial, journal, 'ordinary'),
    applyM1V8MatchResult);
});

test('v122 proposals cannot mutate later roster rules or coach policy', () => {
  verifyIsolation(startM1V120Journal, prepareM1V122DenseOrdinaryMatch, applyM1V120Source);
});

test('v188 proposals cannot mutate canonical replay rules or coach policy', () => {
  const journal = verifyIsolation(startM1V188LeagueJournal,
    prepareM1V188LeagueMatch, applyM1V188LeagueMatch);
  assert.equal(validateM1V188LeagueJournal(career, journal).ok, true);
});
