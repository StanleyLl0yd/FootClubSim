import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readBoundedLocalFile } from '../scripts/read-bounded-local-file.mjs';

test('bounded local reader preserves exact binary bytes at both admitted limits', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'footclubsim-source-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'source.bin');
  for (const bytes of [Buffer.from([0xff, 0]), Buffer.from([1, 0, 0xfe, 2])]) {
    await writeFile(path, bytes);
    assert.deepEqual(await readBoundedLocalFile(path, 2, 4, 'SIZE'), bytes);
  }
});

test('bounded local reader rejects undersize, oversize and nonregular inputs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'footclubsim-source-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'source.bin');
  for (const size of [0, 1, 5]) {
    await writeFile(path, Buffer.alloc(size));
    await assert.rejects(readBoundedLocalFile(path, 2, 4, 'SIZE'), /^Error: SIZE$/);
  }
  await assert.rejects(readBoundedLocalFile(dir, 2, 4, 'SIZE'), /^Error: SIZE$/);
});
