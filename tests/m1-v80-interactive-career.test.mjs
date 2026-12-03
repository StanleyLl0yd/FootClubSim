import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {M1V32PersistenceError} from '../dist/browser/m1-v32-journal-store.js';
import {startM1V32ExposureJournal} from '../dist/core/m1-v32-causal-medical-journal.js';
import {commitM1V75MedicallyGatedFixture} from '../dist/core/m1-v75-medical-admission-commit.js';

export {M1V32PersistenceError, M1V76AdmissionError} from '../dist/browser/m1-v32-journal-store.js';

const html = new URL('../examples/m1-v80-interactive-career.html', import.meta.url);
const source = (await readFile(html, 'utf8')).match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const entry = new URL('?test-inline-module', html).href;
let initial;
let journal;
let beforeCommit;
let afterCommit;
let beforeRead;
let writes = 0;

export const loadInitialCareer = async () => {
  if (!initial) throw new M1V32PersistenceError('NOT_FOUND');
  return initial;
};
export const saveNewInitialCareer = async value => { initial = value; };
export const createM1V32PersistedJournal = async () => {
  const started = startM1V32ExposureJournal(initial);
  assert.equal(started.ok, true);
  journal = started.journal;
  return journal;
};
export const loadM1V32PersistedJournal = async () => {
  await beforeRead?.();
  if (!journal) throw new M1V32PersistenceError('NOT_FOUND');
  return journal;
};
export const commitM1V76PersistedMedicallyGatedFixture = async (_id, revision, request) => {
  beforeCommit?.();
  const committed = commitM1V75MedicallyGatedFixture(initial, journal, request, revision);
  assert.equal(committed.ok, true, JSON.stringify(committed));
  writes++;
  journal = committed.journal;
  afterCommit?.();
  return journal;
};

test('v80 reports read and commit outcomes while serializing journal controls', {timeout: 30_000}, async t => {
  const nodes = new Map();
  for (const id of ['open', 'play', 'reload', 'revision', 'played', 'next', 'result', 'status']) {
    nodes.set(id, {disabled: id !== 'open', textContent: '',
      addEventListener(_type, listener) { this.listener = listener; }});
  }
  const node = id => nodes.get(id);
  const click = async id => {
    node(id).listener();
    while (node('open').disabled) await setImmediate();
  };
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      if (url !== entry) return nextLoad(url, context);
      return {format: 'module', shortCircuit: true, source};
    },
    resolve(specifier, context, nextResolve) {
      if (context.parentURL === entry &&
          ['../dist/browser/initial-career-store.js', '../dist/browser/m1-v32-journal-store.js'].includes(specifier)) {
        return {url: import.meta.url, shortCircuit: true};
      }
      return nextResolve(specifier, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    delete globalThis.document;
    delete globalThis.location;
  });
  globalThis.document = {getElementById: node};
  globalThis.location = {href: html.href};
  await import(entry);
  await click('open');

  beforeRead = () => { throw new M1V32PersistenceError('OPEN_FAILED'); };
  await click('play');
  assert.equal(writes, 0);
  assert.match(node('status').textContent, /^Не удалось прочитать журнал: OPEN_FAILED/);
  assert.equal(node('play').disabled, true);

  const read = Promise.withResolvers();
  beforeRead = () => read.promise;
  const reload = click('reload');
  assert.ok(['open', 'play', 'reload'].every(id => node(id).disabled));
  node('play').listener();
  read.resolve();
  await reload;
  assert.equal(writes, 0);
  assert.equal(node('play').disabled, false);

  beforeCommit = () => { throw new M1V32PersistenceError('STALE_REVISION'); };
  await click('play');
  assert.equal(writes, 0);
  assert.match(node('status').textContent, /^Матч отклонён без записи: STALE_REVISION/);
  beforeCommit = undefined;

  afterCommit = () => {
    beforeRead = () => { throw new M1V32PersistenceError('OPEN_FAILED'); };
  };
  await click('play');
  assert.equal(writes, 1);
  assert.match(node('status').textContent, /сохранён\. Ревизия 1\..*Не удалось прочитать журнал: OPEN_FAILED/);
  assert.equal(node('play').disabled, true);

  beforeRead = undefined;
  await click('reload');
  assert.equal(node('revision').textContent, '1');
  afterCommit = () => { throw new M1V32PersistenceError('STORAGE_FAILED'); };
  await click('play');
  assert.equal(writes, 2);
  assert.match(node('status').textContent, /^Результат сохранения матча неизвестен: STORAGE_FAILED/);
  assert.equal(node('play').disabled, true);
  await click('reload');
  assert.equal(node('revision').textContent, '2');
});
