import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyntheticRplScaleCatalog } from '../dist/core/synthetic.js';
import { createInitialCareer } from '../dist/core/save.js';
import { saveNewInitialCareer, loadInitialCareer, listStoredInitialCareerPage } from '../dist/browser/initial-career-store.js';
import { createM1V188PersistedLeague, loadM1V188PersistedLeague,
  commitM1V188PersistedLeagueMatch } from '../dist/browser/m1-v188-league-store.js';
import { prepareM1V188LeagueMatch } from '../dist/core/m1-v188-league-source-journal.js';

const catalog = createSyntheticRplScaleCatalog(33);
const career = createInitialCareer(catalog, catalog.clubs[0].id, 12, 'test-career');

function makeDatabaseStub() {
  const entries = new Map();
  let closeCount = 0;
  let quotaOnAdd = false;
  let quotaOnOpen = false;
  let quotaThrowOnAdd = false;
  let quotaThrowOnPut = false;
  let quotaThrowOnTransaction = false;
  const db = {
    objectStoreNames: { contains: () => true },
    close() { closeCount++; },
    transaction(_store, mode) {
      if (quotaThrowOnTransaction)
        throw new DOMException('storage quota', 'QuotaExceededError');
      let pendingReads = 0;
      const tx = { error: null, oncomplete: null, onabort: null, onerror: null,
        abort() { queueMicrotask(() => tx.onabort?.()); }, objectStore() {
        return {
          add(value, key) {
            assert.equal(mode, 'readwrite');
            if (quotaThrowOnAdd)
              throw new DOMException('storage quota', 'QuotaExceededError');
            const request = { error: null, onerror: null };
            queueMicrotask(() => {
              if (quotaOnAdd) {
                request.error = { name: 'QuotaExceededError' };
                tx.error = { name: 'QuotaExceededError' };
                request.onerror?.();
                tx.onabort?.();
              } else if (entries.has(key)) {
                request.error = { name: 'ConstraintError' };
                request.onerror?.();
                tx.onabort?.();
              } else {
                entries.set(key, value);
                tx.oncomplete?.();
              }
            });
            return request;
          },
          get(key) {
            assert.ok(mode === 'readonly' || mode === 'readwrite');
            const request = { result: undefined, onsuccess: null };
            pendingReads++;
            queueMicrotask(() => {
              request.result = entries.get(key);
              request.onsuccess?.();
              pendingReads--;
              if (mode === 'readonly' && pendingReads === 0) tx.oncomplete?.();
            });
            return request;
          },
          getAllKeys(range, limit) {
            assert.equal(mode, 'readonly');
            assert.equal(limit, 65);
            const request = { result: undefined, onsuccess: null };
            queueMicrotask(() => {
              request.result = [...entries.keys()].sort().filter(key =>
                range === undefined || key > range.lower).slice(0, limit);
              request.onsuccess?.();
              tx.oncomplete?.();
            });
            return request;
          },
          put(value, key) {
            assert.equal(mode, 'readwrite');
            if (quotaThrowOnPut)
              throw new DOMException('storage quota', 'QuotaExceededError');
            const request = { error: null, onerror: null };
            queueMicrotask(() => {
              entries.set(key, value);
              tx.oncomplete?.();
            });
            return request;
          },
        };
      } };
      return tx;
    },
  };
  return {
    entries,
    get closeCount() { return closeCount; },
    setQuotaOnAdd(value) { quotaOnAdd = value; },
    setQuotaOnOpen(value) { quotaOnOpen = value; },
    setQuotaThrowOnAdd(value) { quotaThrowOnAdd = value; },
    setQuotaThrowOnPut(value) { quotaThrowOnPut = value; },
    setQuotaThrowOnTransaction(value) { quotaThrowOnTransaction = value; },
    indexedDB: { open() {
      const request = { result: db, error: null, onupgradeneeded: null, onerror: null, onblocked: null, onsuccess: null };
      queueMicrotask(() => {
        if (quotaOnOpen) {
          request.error = { name: 'QuotaExceededError' };
          request.onerror?.();
        } else request.onsuccess?.();
      });
      return request;
    } },
  };
}

test('unavailable IndexedDB does not silently replace a career', async () => {
  const original = globalThis.indexedDB;
  try {
    delete globalThis.indexedDB;
    await assert.rejects(loadInitialCareer(career.careerId), { code: 'UNAVAILABLE' });
    await assert.rejects(saveNewInitialCareer(career), { code: 'UNAVAILABLE' });
  } finally {
    if (original !== undefined) globalThis.indexedDB = original;
  }
});

test('store resolves only after transaction commit; duplicate save never overwrites', async () => {
  const original = globalThis.indexedDB;
  const stub = makeDatabaseStub();
  globalThis.indexedDB = stub.indexedDB;
  try {
    await saveNewInitialCareer(career);
    const written = stub.entries.get(career.careerId);
    assert.equal(typeof written, 'string');
    assert.deepEqual(await loadInitialCareer(career.careerId), career);
    await assert.rejects(saveNewInitialCareer(career), { code: 'DUPLICATE' });
    assert.equal(stub.entries.get(career.careerId), written);
    assert.equal(stub.closeCount, 3);
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('missing and tampered records are not returned as valid saves', async () => {
  const original = globalThis.indexedDB;
  const stub = makeDatabaseStub();
  globalThis.indexedDB = stub.indexedDB;
  try {
    await assert.rejects(loadInitialCareer(career.careerId), { code: 'NOT_FOUND' });
    await saveNewInitialCareer(career);
    stub.entries.set(career.careerId, 'corrupt');
    await assert.rejects(loadInitialCareer(career.careerId), { code: 'CORRUPTED' });
    await assert.rejects(loadInitialCareer('   '), { code: 'INVALID_ID' });
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('synchronous transaction, object-store and request failures are typed and close the database', async () => {
  const original = globalThis.indexedDB;
  const unchanged = JSON.stringify(career);
  try {
    for (const fault of ['transaction', 'store', 'request']) {
      let closed = 0;
      const db = {
        objectStoreNames: { contains: () => true },
        close() { closed++; },
        transaction() {
          if (fault === 'transaction') throw new Error('transaction rejected');
          return {
            objectStore() {
              if (fault === 'store') throw new Error('object store unavailable');
              return {
                add() { throw new Error('add rejected'); },
                get() { throw new Error('get rejected'); },
              };
            },
          };
        },
      };
      globalThis.indexedDB = {
        open() {
          const request = {
            result: db, onupgradeneeded: null, onerror: null, onblocked: null, onsuccess: null,
          };
          queueMicrotask(() => request.onsuccess?.());
          return request;
        },
      };
      await assert.rejects(saveNewInitialCareer(career), { code: 'STORAGE_FAILED' });
      await assert.rejects(loadInitialCareer(career.careerId), { code: 'STORAGE_FAILED' });
      assert.equal(closed, 2);
      assert.equal(JSON.stringify(career), unchanged);
    }
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('quota failure never commits a partial record or destroys an earlier career', async () => {
  const original = globalThis.indexedDB;
  const stub = makeDatabaseStub();
  globalThis.indexedDB = stub.indexedDB;
  try {
    await saveNewInitialCareer(career);
    const previouslySaved = stub.entries.get(career.careerId);
    const second = createInitialCareer(catalog, catalog.clubs[1].id, 15, 'quota-second');
    stub.setQuotaOnAdd(true);
    await assert.rejects(saveNewInitialCareer(second), { code: 'QUOTA_EXCEEDED' });
    assert.equal(stub.entries.size, 1);
    assert.equal(stub.entries.get(second.careerId), undefined);
    assert.equal(stub.entries.get(career.careerId), previouslySaved);
    assert.deepEqual(await loadInitialCareer(career.careerId), career);
    stub.setQuotaOnOpen(true);
    await assert.rejects(saveNewInitialCareer(second), { code: 'QUOTA_EXCEEDED' });
    await assert.rejects(loadInitialCareer(career.careerId), { code: 'QUOTA_EXCEEDED' });
    stub.setQuotaOnOpen(false);
    assert.deepEqual(await loadInitialCareer(career.careerId), career);
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('quota abort caused by transaction error is reported even without request error', async () => {
  const original = globalThis.indexedDB;
  let closes = 0;
  globalThis.indexedDB = { open() {
    const db = { close() { closes++; }, transaction() {
      const tx = { error: { name: 'QuotaExceededError' }, onabort: null, onerror: null,
        objectStore() { return { add() {
          const request = { onerror: null, error: null };
          queueMicrotask(() => tx.onabort?.());
          return request;
        } }; },
      };
      return tx;
    } };
    const request = { result: db, onupgradeneeded: null, onerror: null, onblocked: null, onsuccess: null };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  } };
  try {
    await assert.rejects(saveNewInitialCareer(career), { code: 'QUOTA_EXCEEDED' });
    assert.equal(closes, 1);
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('an asynchronous save keeps the storage key tied to its validated payload', async () => {
  const original = globalThis.indexedDB;
  const stub = makeDatabaseStub();
  globalThis.indexedDB = stub.indexedDB;
  try {
    const mutable = structuredClone(career);
    const saving = saveNewInitialCareer(mutable);
    mutable.careerId = 'changed-during-export';
    await saving;
    assert.deepEqual(await loadInitialCareer(career.careerId), career);
    assert.equal(stub.entries.has(mutable.careerId), false);
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('P5-4/P5-5: v188 league source commit is atomic on synchronous quota failures', async () => {
  const original = globalThis.indexedDB;
  const initial = makeDatabaseStub();
  const league = makeDatabaseStub();
  const database = { open(name) {
    if (name === 'footclubsim-m0') return initial.indexedDB.open();
    if (name === 'footclubsim-m1-v188') return league.indexedDB.open();
    throw new Error('Unknown test database: ' + name);
  } };
  globalThis.indexedDB = database;
  try {
    await saveNewInitialCareer(career);
    const savedCareer = initial.entries.get(career.careerId);
    league.setQuotaThrowOnAdd(true);
    await assert.rejects(createM1V188PersistedLeague(career.careerId),
      { code: 'QUOTA_EXCEEDED' });
    assert.equal(league.entries.size, 0,
      'Failed league creation must not create an incomplete journal');
    assert.equal(initial.entries.get(career.careerId), savedCareer);

    league.setQuotaThrowOnAdd(false);
    const zero = await createM1V188PersistedLeague(career.careerId);
    assert.equal(zero.revision, 0);
    const prepared = prepareM1V188LeagueMatch(career, zero);
    assert.ok(prepared.ok);

    league.setQuotaThrowOnPut(true);
    await assert.rejects(commitM1V188PersistedLeagueMatch(
      career.careerId, 0, prepared.request), { code: 'QUOTA_EXCEEDED' });
    assert.equal((await loadM1V188PersistedLeague(career.careerId)).revision, 0,
      'Synchronous put quota failure must preserve prior revision');
    assert.equal(initial.entries.get(career.careerId), savedCareer);

    league.setQuotaThrowOnPut(false);
    league.setQuotaThrowOnTransaction(true);
    await assert.rejects(loadM1V188PersistedLeague(career.careerId),
      { code: 'QUOTA_EXCEEDED' });
    league.setQuotaThrowOnTransaction(false);

    globalThis.indexedDB = { open(name) {
      if (name === 'footclubsim-m1-v188')
        throw new DOMException('quota on opening', 'QuotaExceededError');
      return database.open(name);
    } };
    await assert.rejects(loadM1V188PersistedLeague(career.careerId),
      { code: 'QUOTA_EXCEEDED' });
    globalThis.indexedDB = database;

    const committed = await commitM1V188PersistedLeagueMatch(
      career.careerId, 0, prepared.request);
    assert.equal(committed.revision, 1);
    assert.equal((await loadM1V188PersistedLeague(career.careerId)).revision, 1);
    await assert.rejects(commitM1V188PersistedLeagueMatch(
      career.careerId, 0, prepared.request), { code: 'STALE_REVISION' });
    assert.equal((await loadM1V188PersistedLeague(career.careerId)).revision, 1);
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});
test('P5-5: M0 synchronous quota faults are typed and never erase an existing career', async () => {
  const original = globalThis.indexedDB;
  const stub = makeDatabaseStub();
  globalThis.indexedDB = stub.indexedDB;
  try {
    await saveNewInitialCareer(career);
    const saved = stub.entries.get(career.careerId);
    const second = createInitialCareer(
      catalog, catalog.clubs[1].id, 32, 'quota-throw-second');
    stub.setQuotaThrowOnAdd(true);
    await assert.rejects(saveNewInitialCareer(second),
      { code: 'QUOTA_EXCEEDED' });
    assert.equal(stub.entries.size, 1);
    assert.equal(stub.entries.get(career.careerId), saved);
    stub.setQuotaThrowOnAdd(false);

    stub.setQuotaThrowOnTransaction(true);
    await assert.rejects(loadInitialCareer(career.careerId),
      { code: 'QUOTA_EXCEEDED' });
    await assert.rejects(saveNewInitialCareer(second),
      { code: 'QUOTA_EXCEEDED' });
    stub.setQuotaThrowOnTransaction(false);
    assert.deepEqual(await loadInitialCareer(career.careerId), career);

    globalThis.indexedDB = {open() {
      throw new DOMException('quota on open', 'QuotaExceededError');
    }};
    await assert.rejects(loadInitialCareer(career.careerId),
      { code: 'QUOTA_EXCEEDED' });
    globalThis.indexedDB = stub.indexedDB;
    assert.deepEqual(await loadInitialCareer(career.careerId), career);
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
  }
});

test('bounded career discovery reaches every saved ID without reading or replacing payloads', async () => {
  const original = globalThis.indexedDB;
  const originalRange = globalThis.IDBKeyRange;
  const stub = makeDatabaseStub();
  globalThis.indexedDB = stub.indexedDB;
  globalThis.IDBKeyRange = { lowerBound(lower, open) {
    assert.equal(open, true);
    return { lower };
  } };
  try {
    assert.deepEqual(await listStoredInitialCareerPage(), { ids: [], nextAfter: null });
    const ids = Array.from({ length: 130 }, (_, i) =>
      'career-' + String(i).padStart(3, '0'));
    for (const id of ids.slice(0, 64)) stub.entries.set(id, 'untouched');
    assert.deepEqual(await listStoredInitialCareerPage(),
      { ids: ids.slice(0, 64), nextAfter: null });
    for (const id of ids.slice(64).reverse()) stub.entries.set(id, 'untouched');
    const first = await listStoredInitialCareerPage();
    assert.deepEqual(first, { ids: ids.slice(0, 64), nextAfter: ids[63] });
    const second = await listStoredInitialCareerPage(first.nextAfter);
    assert.deepEqual(second, { ids: ids.slice(64, 128), nextAfter: ids[127] });
    const last = await listStoredInitialCareerPage(second.nextAfter);
    assert.deepEqual(last, { ids: ids.slice(128), nextAfter: null });
    assert.equal(stub.entries.size, 130);
    assert.ok([...stub.entries.values()].every(value => value === 'untouched'));
    await assert.rejects(listStoredInitialCareerPage(' '), { code: 'INVALID_ID' });
  } finally {
    if (original === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = original;
    if (originalRange === undefined) delete globalThis.IDBKeyRange;
    else globalThis.IDBKeyRange = originalRange;
  }
});
