import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectM2RplRegistrationPeriod as inspect}
  from '../dist/core/m2-rpl-registration-periods.js';

test('ordinary registration periods include the closing minute in Moscow time',()=>{
  const cases=[
    ['2026-06-18T23:59:59+03:00','before'],
    ['2026-06-19T00:00:00+03:00','summer'],
    ['2026-09-10T23:59:59+03:00','summer'],
    ['2026-09-11T00:00:00+03:00','between'],
    ['2027-01-21T23:59:59+03:00','between'],
    ['2027-01-22T00:00:00+03:00','winter'],
    ['2027-02-18T23:59:59+03:00','winter'],
    ['2027-02-19T00:00:00+03:00','after'],
  ];
  for(const [input,expected] of cases)assert.equal(inspect(input),expected,input);
});

test('registration calendar rejects ambiguous timezones and impossible dates',()=>{
  for(const value of [null,42,'2026-09-10','2026-09-10T23:59:59Z',
    '2026-09-10T23:59:59+04:00','2026-02-29T10:00:00+03:00',
    '2026-09-31T10:00:00+03:00','2026-09-10T24:00:00+03:00',
    '2026-09-10T23:60:00+03:00','2028-01-22T00:00:00+03:00'])
    assert.equal(inspect(value),null,String(value));
});
