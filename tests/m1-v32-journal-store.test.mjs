import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createM1V32PersistedJournal, loadM1V32PersistedJournal,
  commitM1V32PersistedBatch, commitM1V76PersistedMedicallyGatedFixture,
} from '../dist/browser/m1-v32-journal-store.js';
import { saveNewInitialCareer, loadInitialCareer }
  from '../dist/browser/initial-career-store.js';
import { createHash } from 'node:crypto';
import { createM1V120PersistedJournal, loadM1V120PersistedJournal,
  commitM1V120PersistedSource } from '../dist/browser/m1-v120-journal-store.js';
import { prepareM1V122DenseOrdinaryMatch } from '../dist/core/m1-v122-dense-ordinary-season.js';
import { exportM1V35Schema6Backup, restoreM1V35Schema6Backup }
  from '../dist/browser/m1-v35-schema6-backup.js';
import { createInitialCareer, exportInitialCareer } from '../dist/core/save.js';
import {
  exportM1V40TwoStoreBackup, restoreM1V40TwoStoreBackup,
} from '../dist/browser/m1-v40-two-store-backup.js';
import { createSyntheticRplScaleCatalog, defaultSyntheticLineup }
  from '../dist/core/synthetic.js';
import { generateDoubleRoundRobin } from '../dist/core/fixtures.js';
import { MATCH_LEDGER_VERSION, M0_RULES_PACK_ID, M0_RULES_PACK_VERSION }
  from '../dist/core/match-contracts.js';
import { M1_ENGINE_VERSION } from '../dist/core/m1-clock.js';
import { RNG_VERSION } from '../dist/core/rng.js';
import { defaultTacticalPlan } from '../dist/core/tactics.js';
import { applyM1V32ExposureBatch }
  from '../dist/core/m1-v32-causal-medical-journal.js';
import { deriveM1V31CausalPhysicalExposure } from '../dist/core/m1-v24-physical-exposure.js';

// Minimal asynchronous IndexedDB model: transactions on the same DB serialize,
// writes are staged and committed only on transaction completion.
function fakeIndexedDB() {
  const spaces = new Map();
  const pending = new Map();
  let quotaPut = false;
  let throwQuotaPut = false;
  let beforeWriteStart = null;
  function space(dbName, storeName) {
    if (!spaces.has(dbName)) spaces.set(dbName, new Map());
    const stores = spaces.get(dbName);
    if (!stores.has(storeName)) stores.set(storeName, new Map());
    return stores.get(storeName);
  }
  function db(name) {
    const stores = spaces.get(name) ?? new Map();
    spaces.set(name, stores);
    return {
      objectStoreNames: { contains(key) { return stores.has(key); } },
      createObjectStore(key) {
        if (stores.has(key)) throw new Error('already exists');
        stores.set(key, new Map());
      },
      close() {},
      transaction(storeName, mode) {
        if (!stores.has(storeName)) throw new Error('store unavailable');
        const queue = pending.get(name) ?? [];
        pending.set(name, queue);
        const operations = [];
        let staged, done = false, aborted = false;
        const tx = {
          error: null, oncomplete: null, onabort: null, onerror: null,
          abort() { if (done) throw new Error('transaction inactive'); aborted = true; },
          objectStore(key) {
            if (key !== storeName) throw new Error('wrong store');
            function request(kind, value, id) {
              if (mode !== 'readwrite' && kind !== 'get') throw new Error('readonly');
              if (kind === 'put' && throwQuotaPut)
                throw new DOMException('storage quota', 'QuotaExceededError');
              const req = { result: undefined, error: null, onsuccess: null, onerror: null };
              operations.push({ kind, value: kind === 'get' ? undefined :
                structuredClone(value), id, req });
              return req;
            }
            return {
              get(id) { return request('get', null, id); },
              add(value, id) { return request('add', value, id); },
              put(value, id) { return request('put', value, id); },
            };
          },
        };
        const context = { start };
        function finish(success) {
          if (done) return;
          done = true;
          if (success) {
            spaces.get(name).set(storeName, staged);
            tx.oncomplete?.();
          } else tx.onabort?.();
          assert.equal(queue.shift(), context);
          if (queue.length) queueMicrotask(queue[0].start);
        }
        function drain() {
          if (aborted) { finish(false); return; }
          const op = operations.shift();
          if (!op) { finish(true); return; }
          let failure = null;
          if (op.kind === 'get') {
            op.req.result = staged.has(op.id) ? structuredClone(staged.get(op.id)) :
              undefined;
          } else if (op.kind === 'add' && staged.has(op.id)) {
            failure = 'ConstraintError';
          } else if ((op.kind === 'put' || op.kind === 'add') && quotaPut) {
            failure = 'QuotaExceededError';
          } else staged.set(op.id, structuredClone(op.value));
          if (failure) {
            op.req.error = { name: failure };
            tx.error = { name: failure };
            op.req.onerror?.();
            aborted = true;
          } else op.req.onsuccess?.();
          queueMicrotask(drain);
        }
        function start() {
          if (mode === 'readwrite' && beforeWriteStart &&
              name === 'footclubsim-m1-v32') {
            const hook = beforeWriteStart;
            beforeWriteStart = null;
            hook(space(name, storeName));
          }
          staged = new Map([...space(name, storeName)].map(([key, value]) =>
            [key, structuredClone(value)]));
          queueMicrotask(drain);
        }
        queue.push(context);
        if (queue.length === 1) queueMicrotask(start);
        return tx;
      },
    };
  }
  return {
    entries(dbName, storeName) { return space(dbName, storeName); },
    setQuotaPut(value) { quotaPut = value; },
    setThrowQuotaPut(value) { throwQuotaPut = value; },
    beforeNextSchema6WriteStart(callback) { beforeWriteStart = callback; },
    indexedDB: { open(name) {
      const request = {
        result: db(name), error: null, onupgradeneeded: null,
        onerror: null, onblocked: null, onsuccess: null,
      };
      queueMicrotask(() => {
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    } },
  };
}
const catalog = createSyntheticRplScaleCatalog(71);
const career = createInitialCareer(catalog, catalog.clubs[0].id, 19, 'm1-v32-persist');
const fixtures = generateDoubleRoundRobin(catalog.clubs.map(c => c.id))
  .flatMap(r => r.fixtures);
const clubs = new Map(catalog.clubs.map(c => [c.id, c]));
const policy = {
  home: { assignedActor: { kind: 'player' }, availableStaffIds: [] },
  away: { assignedActor: { kind: 'player' }, availableStaffIds: [] },
};
const baselineByFixture = new Map();
function matchRequest(fixture, revision, commandId) {
  if (!baselineByFixture.has(fixture.id)) {
    const prematch = {
      schemaVersion: MATCH_LEDGER_VERSION, engineVersion: M1_ENGINE_VERSION,
      rulesPackId: M0_RULES_PACK_ID, rulesPackVersion: M0_RULES_PACK_VERSION,
      fixture, catalog,
      homeLineup: defaultSyntheticLineup(clubs.get(fixture.homeClubId)),
      awayLineup: defaultSyntheticLineup(clubs.get(fixture.awayClubId)),
      homeTactics: defaultTacticalPlan(fixture.homeClubId),
      awayTactics: defaultTacticalPlan(fixture.awayClubId),
      rosterRules: { starterCount: 11, maxBench: 12, maxForeignersOnField: 7 },
      rngAlgorithmVersion: RNG_VERSION, rngSeed: 1,
    };
    let result;
    for (let seed = 1; seed <= 128; seed++) {
      prematch.rngSeed = seed;
      result = deriveM1V31CausalPhysicalExposure(prematch, policy, [], []);
      if (result.ok) break;
    }
    assert.equal(result.ok, true, 'no admissible source for ' + fixture.id);
    baselineByFixture.set(fixture.id, {
      prematch: structuredClone(prematch), result: structuredClone(result),
    });
  }
  const {prematch, result} = structuredClone(baselineByFixture.get(fixture.id));
  return {
    schemaVersion: 6, commandId, careerId: career.careerId,
    expectedRevision: revision, prematch, policy,
    halfTimeCommands: [], inPlayCommands: [], result,
  };
}
async function withStorage(callback) {
  const prior = globalThis.indexedDB;
  const mock = fakeIndexedDB();
  globalThis.indexedDB = mock.indexedDB;
  try {
    await saveNewInitialCareer(career);
    return await callback(mock);
  } finally {
    if (prior === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = prior;
  }
}

test('isolated v32 initialization is add-only; saved result persists after reload', async () => {
  await withStorage(async () => {
    await assert.rejects(loadM1V32PersistedJournal(career.careerId),
      { code: 'NOT_FOUND' });
    const started = await createM1V32PersistedJournal(career.careerId);
    assert.equal(started.revision, 0);
    await assert.rejects(createM1V32PersistedJournal(career.careerId),
      { code: 'ALREADY_EXISTS' });
    const req = matchRequest(fixtures[0], 0, 'persist-1');
    const committed = await commitM1V32PersistedBatch(career.careerId, 0, [req]);
    assert.equal(committed.revision, 1);
    assert.equal(committed.schemaVersion, 6);
    assert.equal(committed.results[0].facts.medicalNeedAuthenticated, false);
    assert.equal(committed.results[0].facts.syntheticMedicalDecisionCount,
      req.result.source.assessments.length);
    assert.deepEqual(committed.results[0].facts.causalAssessments,
      req.result.source.assessments);
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), committed);
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[1], 0, 'persist-stale')]), { code: 'STALE_REVISION' });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), committed);
  });
});

test('a later invalid batch member never commits the earlier valid member', async () => {
  await withStorage(async () => {
    const empty = await createM1V32PersistedJournal(career.careerId);
    const good = matchRequest(fixtures[0], 0, 'batch-good');
    const stale = matchRequest(fixtures[1], 0, 'batch-stale');
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0,
      [good, stale]), { code: 'DOMAIN_REJECTED', domainError: 'STALE_REVISION' });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), empty);
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0, []),
      { code: 'DOMAIN_REJECTED', domainError: 'INVALID_BATCH' });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), empty);
  });
});

test('two browser writers serialize and cannot overwrite each other', async () => {
  await withStorage(async () => {
    await createM1V32PersistedJournal(career.careerId);
    const commands = [
      matchRequest(fixtures[0], 0, 'writer-a'),
      matchRequest(fixtures[1], 0, 'writer-b'),
    ];
    const settled = await Promise.allSettled(commands.map(cmd =>
      commitM1V32PersistedBatch(career.careerId, 0, [cmd])));
    assert.equal(settled.filter(s => s.status === 'fulfilled').length, 1);
    const failed = settled.find(s => s.status === 'rejected');
    assert.equal(failed.reason.code, 'STALE_REVISION');
    const stored = await loadM1V32PersistedJournal(career.careerId);
    assert.equal(stored.revision, 1);
    assert.equal(stored.results.length, 1);
    assert.ok(['writer-a', 'writer-b'].includes(stored.results[0].commandId));
  });
});

test('quota-aborted put rolls back and permits a valid retry', async () => {
  await withStorage(async mock => {
    const before = await createM1V32PersistedJournal(career.careerId);
    const request = matchRequest(fixtures[0], 0, 'quota-retry');
    mock.setQuotaPut(true);
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0, [request]),
      { code: 'QUOTA_EXCEEDED' });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), before);
    mock.setQuotaPut(false);
    const after = await commitM1V32PersistedBatch(career.careerId, 0, [request]);
    assert.equal(after.revision, 1);
  });
});

test('malformed stored data is rejected, never repaired or overwritten', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const entries = mock.entries('footclubsim-m1-v32', 'result-journals');
    const damaged = { ...entries.get(career.careerId), revision: 5 };
    entries.set(career.careerId, damaged);
    await assert.rejects(loadM1V32PersistedJournal(career.careerId),
      { code: 'CORRUPTED' });
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[0], 0, 'untrusted')]), { code: 'CORRUPTED' });
    await assert.rejects(createM1V32PersistedJournal(career.careerId),
      { code: 'ALREADY_EXISTS' });
    assert.deepEqual(entries.get(career.careerId), damaged);
  });
});

test('invalid IDs and unavailable IndexedDB do not alter source careers', async () => {
  await withStorage(async () => {
    await assert.rejects(createM1V32PersistedJournal('  '), { code: 'INVALID_ID' });
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, -1, []),
      { code: 'DOMAIN_REJECTED', domainError: 'INVALID_APPLY_COMMAND' });
    const original = globalThis.indexedDB;
    try {
      delete globalThis.indexedDB;
      await assert.rejects(createM1V32PersistedJournal(career.careerId),
        { code: 'UNAVAILABLE' });
    } finally {
      globalThis.indexedDB = original;
    }
  });
});

test('v32 journal lives in a distinct database from historical v7 and v8 storage', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    assert.equal(mock.entries('footclubsim-m1-v32', 'result-journals').size, 1);
    assert.equal(mock.entries('footclubsim-m1-v7', 'result-journals').size, 0);
    assert.equal(mock.entries('footclubsim-m1-v8', 'result-journals').size, 0);
    assert.equal(mock.entries('footclubsim-m1-v26', 'result-journals').size, 0);
    const req = matchRequest(fixtures[0], 0, 'v32-isolated');
    await commitM1V32PersistedBatch(career.careerId, 0, [req]);
    assert.equal(mock.entries('footclubsim-m1-v7', 'result-journals').size, 0);
    assert.equal(mock.entries('footclubsim-m1-v8', 'result-journals').size, 0);
    assert.equal(mock.entries('footclubsim-m1-v32', 'result-journals')
      .get(career.careerId).revision, 1);
  });
});

test('CAS detects corruption before stale revision and never commits invalid batch', async () => {
  await withStorage(async mock => {
    const started = await createM1V32PersistedJournal(career.careerId);
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 1, []),
      { code: 'STALE_REVISION' });
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0, []),
      { code: 'DOMAIN_REJECTED', domainError: 'INVALID_BATCH' });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), started);
    const request = matchRequest(fixtures[0], 0, 'single-replay');
    const committed = await commitM1V32PersistedBatch(
      career.careerId, 0, [request]);
    assert.equal(committed.revision, 1);
    const entries = mock.entries('footclubsim-m1-v32', 'result-journals');
    const damaged = structuredClone(committed);
    damaged.results[0].facts.refereeRngState ^= 1;
    entries.set(career.careerId, damaged);
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0, []),
      { code: 'CORRUPTED' });
    assert.deepEqual(entries.get(career.careerId), damaged);
  });
});

test('v35 exported schema-6 backup restores only missing journal for existing M0', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const committed = await commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[0], 0, 'backup-one')]);
    const source = await loadInitialCareer(career.careerId);
    const backup = await exportM1V35Schema6Backup(career.careerId);
    const envelope = JSON.parse(backup);
    assert.equal(envelope.format,
      'footclubsim-schema6-existing-m0-career-journal');
    assert.equal(envelope.version, 1);
    assert.equal(envelope.careerId, career.careerId);
    assert.equal(envelope.checksumAlgorithm, 'sha256');
    assert.equal(envelope.journalChecksum,
      createHash('sha256').update(envelope.payload).digest('hex'));
    const entries = mock.entries('footclubsim-m1-v32', 'result-journals');
    entries.delete(career.careerId);
    await assert.rejects(loadM1V32PersistedJournal(career.careerId),
      {code: 'NOT_FOUND'});
    assert.deepEqual(await restoreM1V35Schema6Backup(career.careerId, backup),
      committed);
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId),
      committed);
    assert.deepEqual(await loadInitialCareer(career.careerId), source);
    await assert.rejects(restoreM1V35Schema6Backup(career.careerId, backup),
      {code: 'ALREADY_EXISTS'});
  });
});

test('v35 checksum, initial binding and full source replay reject hostile imports', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    await commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[0], 0, 'backup-tamper')]);
    const backup = await exportM1V35Schema6Backup(career.careerId);
    const entries = mock.entries('footclubsim-m1-v32', 'result-journals');
    entries.delete(career.careerId);
    const changed = JSON.parse(backup);
    changed.journalChecksum = '0'.repeat(64);
    await assert.rejects(restoreM1V35Schema6Backup(
      career.careerId, JSON.stringify(changed)), {code:'INVALID_BACKUP'});
    const wrongInitial = JSON.parse(backup);
    wrongInitial.initialFingerprint = 'f'.repeat(64);
    await assert.rejects(restoreM1V35Schema6Backup(
      career.careerId, JSON.stringify(wrongInitial)), {code:'INVALID_BACKUP'});
    const spoof = JSON.parse(backup);
    const journal = JSON.parse(spoof.payload);
    journal.results[0].facts.medicalAuthorityAuthenticated = true;
    spoof.payload = JSON.stringify(journal);
    // Even a recomputed unkeyed hash MUST NOT bypass source validation.
    spoof.journalChecksum = createHash('sha256')
      .update(spoof.payload).digest('hex');
    await assert.rejects(restoreM1V35Schema6Backup(
      career.careerId, JSON.stringify(spoof)), {code:'INVALID_BACKUP'});
    await assert.rejects(restoreM1V35Schema6Backup(
      career.careerId, '{"format":'), {code:'INVALID_BACKUP'});
    assert.equal(entries.has(career.careerId),false);
    assert.equal((await loadInitialCareer(career.careerId)).careerId,
      career.careerId);
  });
});

test('v35 restoration add is atomic under quota and concurrent writers', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const backup = await exportM1V35Schema6Backup(career.careerId);
    const entries = mock.entries('footclubsim-m1-v32', 'result-journals');
    entries.delete(career.careerId);
    mock.setQuotaPut(true);
    await assert.rejects(restoreM1V35Schema6Backup(career.careerId,backup),
      {code:'QUOTA_EXCEEDED'});
    assert.equal(entries.has(career.careerId),false);
    mock.setQuotaPut(false);
    const settled = await Promise.allSettled([
      restoreM1V35Schema6Backup(career.careerId,backup),
      restoreM1V35Schema6Backup(career.careerId,backup),
    ]);
    assert.equal(settled.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(settled.filter(x=>x.status==='rejected').length,1);
    assert.equal(settled.find(x=>x.status==='rejected').reason.code,
      'ALREADY_EXISTS');
    assert.equal((await loadM1V32PersistedJournal(career.careerId)).revision,0);
    // The fake IDB swaps its committed Map after a successful transaction.
    // Re-read the live store instead of mutating a stale pre-commit snapshot.
    const currentEntries=mock.entries('footclubsim-m1-v32','result-journals');
    const corrupted=structuredClone(currentEntries.get(career.careerId));
    corrupted.revision=7;
    currentEntries.set(career.careerId,corrupted);
    await assert.rejects(restoreM1V35Schema6Backup(career.careerId,backup),
      {code:'ALREADY_EXISTS'});
    assert.deepEqual(mock.entries('footclubsim-m1-v32','result-journals')
      .get(career.careerId),corrupted);
  });
});

test('v40 two-store backup recovers lost M0 and schema-6 and is idempotent', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const expected = await commitM1V32PersistedBatch(
      career.careerId, 0, [matchRequest(fixtures[0], 0, 'v40-one')]);
    const initial = await loadInitialCareer(career.careerId);
    const backup = await exportM1V40TwoStoreBackup(career.careerId);
    mock.entries('footclubsim-m0', 'initial-careers').delete(career.careerId);
    mock.entries('footclubsim-m1-v32', 'result-journals').delete(career.careerId);
    await assert.rejects(loadInitialCareer(career.careerId), {code:'NOT_FOUND'});
    const restored = await restoreM1V40TwoStoreBackup(career.careerId, backup);
    assert.deepEqual(restored.initial, initial);
    assert.deepEqual(restored.journal, expected);
    assert.deepEqual(await loadInitialCareer(career.careerId), initial);
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), expected);
    assert.deepEqual(await restoreM1V40TwoStoreBackup(career.careerId, backup),
      restored);
    const again = await Promise.all([
      restoreM1V40TwoStoreBackup(career.careerId, backup),
      restoreM1V40TwoStoreBackup(career.careerId, backup),
    ]);
    assert.deepEqual(again, [restored, restored]);
  });
});

test('v40 preflight rejects corrupted data before recreating either lost store', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    await commitM1V32PersistedBatch(
      career.careerId, 0, [matchRequest(fixtures[0], 0, 'v40-tamper')]);
    const backup = await exportM1V40TwoStoreBackup(career.careerId);
    const m0 = mock.entries('footclubsim-m0', 'initial-careers');
    const journalStore = mock.entries('footclubsim-m1-v32', 'result-journals');
    m0.delete(career.careerId);
    journalStore.delete(career.careerId);
    const changed = JSON.parse(backup);
    changed.m0Checksum = 'a'.repeat(64);
    await assert.rejects(restoreM1V40TwoStoreBackup(
      career.careerId, JSON.stringify(changed)), {code:'INVALID_BACKUP'});
    const malicious = JSON.parse(backup);
    const journal = JSON.parse(malicious.journalPayload);
    journal.results[0].facts.refereeRngState ^= 1;
    malicious.journalPayload = JSON.stringify(journal);
    malicious.journalChecksum = createHash('sha256')
      .update(malicious.journalPayload).digest('hex');
    await assert.rejects(restoreM1V40TwoStoreBackup(
      career.careerId, JSON.stringify(malicious)), {code:'INVALID_BACKUP'});
    await assert.rejects(restoreM1V40TwoStoreBackup(
      career.careerId, '{"format":'), {code:'INVALID_BACKUP'});
    assert.equal(mock.entries('footclubsim-m0','initial-careers')
      .has(career.careerId), false);
    assert.equal(mock.entries('footclubsim-m1-v32','result-journals')
      .has(career.careerId), false);
  });
});

test('v40 never overwrites conflicting M0 or corrupted schema-6 history', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    await commitM1V32PersistedBatch(
      career.careerId, 0, [matchRequest(fixtures[0], 0, 'v40-conflict')]);
    const backup = await exportM1V40TwoStoreBackup(career.careerId);
    const m0Entries = mock.entries('footclubsim-m0','initial-careers');
    const conflicting = createInitialCareer(
      catalog, catalog.clubs[1].id, 19, career.careerId);
    const conflictingEncoded = await exportInitialCareer(conflicting);
    m0Entries.set(career.careerId, conflictingEncoded);
    await assert.rejects(restoreM1V40TwoStoreBackup(career.careerId, backup),
      {code:'CONFLICT'});
    assert.equal(mock.entries('footclubsim-m0','initial-careers')
      .get(career.careerId), conflictingEncoded);
    mock.entries('footclubsim-m0','initial-careers')
      .set(career.careerId, (JSON.parse(backup)).m0Payload);
    const resultEntries = mock.entries('footclubsim-m1-v32','result-journals');
    const damaged = structuredClone(resultEntries.get(career.careerId));
    damaged.revision += 1;
    resultEntries.set(career.careerId, damaged);
    await assert.rejects(restoreM1V40TwoStoreBackup(career.careerId, backup),
      {code:'CORRUPTED'});
    assert.deepEqual(mock.entries('footclubsim-m1-v32','result-journals')
      .get(career.careerId), damaged);
  });
});

test('v40 retry completes second store after quota-aborted journal add', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const expected = await commitM1V32PersistedBatch(
      career.careerId, 0, [matchRequest(fixtures[0], 0, 'v40-retry')]);
    const backup = await exportM1V40TwoStoreBackup(career.careerId);
    mock.entries('footclubsim-m1-v32', 'result-journals')
      .delete(career.careerId);
    mock.setQuotaPut(true);
    await assert.rejects(restoreM1V40TwoStoreBackup(career.careerId, backup),
      {code:'QUOTA_EXCEEDED'});
    assert.equal(mock.entries('footclubsim-m1-v32','result-journals')
      .has(career.careerId), false);
    mock.setQuotaPut(false);
    const completed = await restoreM1V40TwoStoreBackup(career.careerId, backup);
    assert.deepEqual(completed.journal, expected);
  });
});

test('v42 CAS rejects a valid concurrent update between replay and write-lock', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const entries = mock.entries('footclubsim-m1-v32', 'result-journals');
    const original = structuredClone(entries.get(career.careerId));
    const rival = applyM1V32ExposureBatch(career, original,
      [matchRequest(fixtures[0], 0, 'v42-rival')], 0);
    assert.equal(rival.ok, true);
    mock.beforeNextSchema6WriteStart(store => {
      store.set(career.careerId, structuredClone(rival.journal));
    });
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[1], 0, 'v42-loser')]), {code:'STALE_REVISION'});
    const persisted = await loadM1V32PersistedJournal(career.careerId);
    assert.deepEqual(persisted, rival.journal);
    assert.equal(persisted.results[0].commandId, 'v42-rival');
  });
});

test('v42 CAS fails closed on concurrent same-revision payload mutation', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    mock.beforeNextSchema6WriteStart(store => {
      const corrupted = structuredClone(store.get(career.careerId));
      corrupted.basePackVersion = 'forged-pack-version';
      store.set(career.careerId, corrupted);
    });
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[0], 0, 'v42-same-revision')]), {code:'CORRUPTED'});
    await assert.rejects(loadM1V32PersistedJournal(career.careerId),
      {code:'CORRUPTED'});
    assert.equal(mock.entries('footclubsim-m1-v32','result-journals')
      .get(career.careerId).basePackVersion, 'forged-pack-version');
  });
});

test('v42 malformed preflight still rejects before any write transaction', async () => {
  await withStorage(async mock => {
    await createM1V32PersistedJournal(career.careerId);
    const entries = mock.entries('footclubsim-m1-v32','result-journals');
    const damaged = structuredClone(entries.get(career.careerId));
    damaged.revision = 1;
    entries.set(career.careerId, damaged);
    let writeInvoked = false;
    mock.beforeNextSchema6WriteStart(() => { writeInvoked = true; });
    await assert.rejects(commitM1V32PersistedBatch(career.careerId, 0,
      [matchRequest(fixtures[0], 0, 'v42-corrupted')]), {code:'CORRUPTED'});
    assert.equal(writeInvoked, false);
    assert.deepEqual(entries.get(career.careerId), damaged);
  });
});

test('v76 persisted admission commits once, rejects result forgery and stale CAS',async()=>{
  await withStorage(async()=>{
    const before=await createM1V32PersistedJournal(career.careerId);
    const request=matchRequest(fixtures[0],0,'v76-first');
    const altered=structuredClone(request);
    altered.result.fixtureId='forged-fixture';
    await assert.rejects(commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,0,altered),{
      code:'DOMAIN_REJECTED',domainError:'INVALID_MATCH_RESULT',
    });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId),before);
    const accepted=await commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,0,request);
    assert.equal(accepted.revision,1);
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId),accepted);
    await assert.rejects(commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,0,request),{code:'STALE_REVISION'});
  });
});

test('v76 concurrent admissions serialize and exactly one wins native CAS',async()=>{
  await withStorage(async()=>{
    await createM1V32PersistedJournal(career.careerId);
    const reqA=matchRequest(fixtures[0],0,'v76-writer-a');
    const reqB=matchRequest(fixtures[1],0,'v76-writer-b');
    const settled=await Promise.allSettled([reqA,reqB].map(req=>
      commitM1V76PersistedMedicallyGatedFixture(career.careerId,0,req)));
    assert.equal(settled.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(settled.find(x=>x.status==='rejected').reason.code,
      'STALE_REVISION');
    const saved=await loadM1V32PersistedJournal(career.careerId);
    assert.equal(saved.revision,1);
    assert.equal(saved.results.length,1);
    assert.ok(['v76-writer-a','v76-writer-b'].includes(saved.results[0].commandId));
  });
});

test('v76 same-revision payload tamper and quota abort never alter stored data',async()=>{
  await withStorage(async mock=>{
    const baseline=await createM1V32PersistedJournal(career.careerId);
    const request=matchRequest(fixtures[0],0,'v76-tamper');
    mock.beforeNextSchema6WriteStart(entries=>{
      const changed=structuredClone(entries.get(career.careerId));
      changed.controlledClubId='forged-club';
      entries.set(career.careerId,changed);
    });
    await assert.rejects(commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,0,request),{code:'CORRUPTED'});
    const damaged=mock.entries('footclubsim-m1-v32','result-journals')
      .get(career.careerId);
    assert.equal(damaged.controlledClubId,'forged-club');
    assert.equal(damaged.revision,0);
    mock.entries('footclubsim-m1-v32','result-journals')
      .set(career.careerId,structuredClone(baseline));
    mock.setQuotaPut(true);
    await assert.rejects(commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,0,request),{code:'QUOTA_EXCEEDED'});
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId),baseline);
    mock.setQuotaPut(false);
    assert.equal((await commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,0,request)).revision,1);
  });
});

test('v76 rejects source-replayed medical hold before persistent append',async()=>{
  await withStorage(async()=>{
    await createM1V32PersistedJournal(career.careerId);
    const later=fixtures.find(f=>f.round===2);
    assert.ok(later);
    const previous=fixtures.find(f=>f.round===1&&(
      f.homeClubId===later.homeClubId||f.awayClubId===later.homeClubId));
    assert.ok(previous);
    let past=null;
    for(let seed=1;seed<=128;seed++){
      const req=matchRequest(previous,0,'v76-prior-injury');
      req.prematch.rngSeed=seed;
      req.result=deriveM1V31CausalPhysicalExposure(req.prematch,policy,[],[]);
      if(req.result.ok&&req.result.physical.playerRows.some(row=>
        row.teamId===later.homeClubId&&row.permanentInjuryWithdrawals===1)){
        past=req;break;
      }
    }
    assert.ok(past,'Need source-replayed deterministic medical withdrawal');
    const history=await commitM1V32PersistedBatch(career.careerId,0,[past]);
    assert.equal(history.revision,1);
    const laterReq=matchRequest(later,1,'v76-medically-held');
    await assert.rejects(commitM1V76PersistedMedicallyGatedFixture(
      career.careerId,1,laterReq),{
      code:'ADMISSION_DENIED',gateError:'CURRENT_MODELLED_MEDICAL_HOLD',
    });
    assert.deepEqual(await loadM1V32PersistedJournal(career.careerId),history);
  });
});

test('v32 and v76 CAS reject non-JSON array properties introduced after preflight', async () => {
  for (const commit of [
    (id, request) => commitM1V32PersistedBatch(id, 0, [request]),
    (id, request) => commitM1V76PersistedMedicallyGatedFixture(id, 0, request),
  ]) {
    await withStorage(async mock => {
      await createM1V32PersistedJournal(career.careerId);
      mock.beforeNextSchema6WriteStart(store => {
        const changed = structuredClone(store.get(career.careerId));
        changed.results.extra = 'not a canonical journal';
        store.set(career.careerId, changed);
      });
      const request = matchRequest(fixtures[0], 0, 'noncanonical-cas');
      await assert.rejects(commit(career.careerId, request), { code: 'CORRUPTED' });
      const damaged = mock.entries('footclubsim-m1-v32', 'result-journals').get(career.careerId);
      assert.equal(damaged.revision, 0);
      assert.equal(damaged.results.extra, 'not a canonical journal');
      await assert.rejects(loadM1V32PersistedJournal(career.careerId), { code: 'CORRUPTED' });
    });
  }
});

test('synchronous v32 and v76 put quota failures abort without changing the prior snapshot', async () => {
  for (const commit of [
    (id, request) => commitM1V32PersistedBatch(id, 0, [request]),
    (id, request) => commitM1V76PersistedMedicallyGatedFixture(id, 0, request),
  ]) {
    await withStorage(async mock => {
      const baseline = await createM1V32PersistedJournal(career.careerId);
      const request = matchRequest(fixtures[0], 0, 'sync-quota-cas');
      mock.setThrowQuotaPut(true);
      await assert.rejects(commit(career.careerId, request), { code: 'QUOTA_EXCEEDED' });
      assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), baseline);
      mock.setThrowQuotaPut(false);
      assert.equal((await commit(career.careerId, request)).revision, 1);
    });
  }
});

test('v120 callback quota failure preserves the dense journal and permits retry', async () => {
  await withStorage(async mock => {
    const denseCatalog = createSyntheticRplScaleCatalog(2026);
    const dense = createInitialCareer(denseCatalog, denseCatalog.clubs[0].id, 42,
      'v120-sync-quota');
    await saveNewInitialCareer(dense);
    const before = await createM1V120PersistedJournal(dense.careerId);
    const next = prepareM1V122DenseOrdinaryMatch(dense, before);
    assert.equal(next?.ok, true);
    mock.setThrowQuotaPut(true);
    await assert.rejects(commitM1V120PersistedSource(dense.careerId, 0, next.request),
      { code: 'QUOTA_EXCEEDED' });
    assert.deepEqual(await loadM1V120PersistedJournal(dense.careerId), before);
    mock.setThrowQuotaPut(false);
    assert.equal((await commitM1V120PersistedSource(dense.careerId, 0, next.request)).revision, 1);
  });
});


test('v32 and v76 bind call-time input before asynchronous storage reads', async () => {
  for (const commit of [
    (id, request) => commitM1V32PersistedBatch(id, 0, [request]),
    (id, request) => commitM1V76PersistedMedicallyGatedFixture(id, 0, request),
  ]) {
    await withStorage(async () => {
      await createM1V32PersistedJournal(career.careerId);
      const request = matchRequest(fixtures[0], 0, 'call-time-original');
      const pending = commit(career.careerId, request);
      request.commandId = 'mutated-after-call';
      request.result.fixtureId = 'mutated-fixture';
      const result = await pending;
      assert.equal(result.results[0].commandId, 'call-time-original');
      assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), result);
    });
    await withStorage(async () => {
      const empty = await createM1V32PersistedJournal(career.careerId);
      const request = matchRequest(fixtures[0], 0, 'getter-request');
      let reads = 0;
      Object.defineProperty(request, 'commandId', {
        configurable: true, enumerable: true, get() { reads++; return 'getter-request'; },
      });
      const pending = commit(career.careerId, request);
      Object.defineProperty(request, 'commandId', { value: 'later-valid', enumerable: true });
      await assert.rejects(pending, { code: 'DOMAIN_REJECTED', domainError: 'INVALID_APPLY_COMMAND' });
      assert.equal(reads, 0);
      assert.deepEqual(await loadM1V32PersistedJournal(career.careerId), empty);
    });
  }
});
