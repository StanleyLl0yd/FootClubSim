import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyntheticRplScaleCatalog } from '../dist/core/synthetic.js';
import { createInitialCareer, exportInitialCareer, importInitialCareer }
  from '../dist/core/save.js';
import { startM1MatchResultJournal, validateM1MatchResultJournal }
  from '../dist/core/m1-result-journal.js';
import { startM1V6MatchJournal } from '../dist/core/m1-v6-result-journal.js';
import { startM1V7MatchJournal } from '../dist/core/m1-v7-result-journal.js';
import { startM1V8MatchJournal } from '../dist/core/m1-v8-result-journal.js';
import { startM1V26ExposureJournal } from '../dist/core/m1-v26-exposure-journal.js';
import { startM1V32ExposureJournal } from '../dist/core/m1-v32-causal-medical-journal.js';
import { startM1V109SignedJournal } from '../dist/core/m1-v109-signed-journal.js';
import { startM1V120Journal, validateM1V120Journal } from '../dist/core/m1-v120-playable-journal.js';
import { startM1V188LeagueJournal } from '../dist/core/m1-v188-league-source-journal.js';

const catalog = createSyntheticRplScaleCatalog(2026);
const career = count => createInitialCareer(
  { ...catalog, clubs: catalog.clubs.slice(0, count) },
  catalog.clubs[0].id, 42, 'calendar-admission');
const starts = [startM1MatchResultJournal, startM1V6MatchJournal,
  startM1V7MatchJournal, startM1V8MatchJournal, startM1V26ExposureJournal,
  startM1V32ExposureJournal, initial => startM1V109SignedJournal(initial, 'test-key'),
  startM1V120Journal];

test('valid unschedulable M0 snapshots round-trip but cannot open an M1 journal', async () => {
  for (const count of [1, 3, 15]) {
    const initial = career(count);
    assert.deepEqual(await importInitialCareer(await exportInitialCareer(initial)),
      { ok: true, value: initial });
    for (const start of starts) assert.equal(start(initial).ok, false);
    assert.deepEqual(startM1MatchResultJournal(initial),
      { ok: false, error: 'INVALID_INITIAL_CAREER' });
    assert.deepEqual(startM1V120Journal(initial), { ok: false, error: 'INVALID_INITIAL' });
    assert.deepEqual(startM1V188LeagueJournal(initial), { ok: false, error: 'INVALID_INITIAL' });
    const good = career(2);
    assert.deepEqual(validateM1MatchResultJournal(initial, startM1MatchResultJournal(good).journal),
      { ok: false, error: 'INVALID_INITIAL_CAREER' });
    assert.deepEqual(validateM1V120Journal(initial, startM1V120Journal(good).journal),
      { ok: false, error: 'INVALID_INITIAL' });
  }
});

test('historical M1 admits small even calendars; v188 retains its sixteen-club gate', () => {
  for (const count of [2, 4, 16]) {
    const initial = career(count);
    for (const start of starts) assert.equal(start(initial).ok, true);
    assert.equal(startM1V188LeagueJournal(initial).ok, count === 16);
  }
});
