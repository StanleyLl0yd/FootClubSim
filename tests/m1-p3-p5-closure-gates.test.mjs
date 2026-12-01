import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = JSON.parse(readFileSync(
  new URL('../data/m1-p3-p5-closure-gates.json', import.meta.url), 'utf8'));
const doc = readFileSync(
  new URL('../docs/M1_P3_P5_ACCEPTANCE_MATRIX.md', import.meta.url), 'utf8');
const roadmap = readFileSync(
  new URL('../ROADMAP.md', import.meta.url), 'utf8');
const expected = ['P3-1','P3-2','P3-3','P3-4',
  'P5-1','P5-2','P5-3','P5-4','P5-5'];
test('M1 P3/P5 nine gates are complete, nonduplicated and evidence-bound', () => {
  assert.equal(source.schemaVersion, 1);
  assert.equal(source.milestone, 'M1');
  assert.equal(source.blocks.length, 9);
  assert.deepEqual(source.blocks.map(g => g.id), expected);
  assert.equal(source.policy.holdout2024_25,
    'SEALED_UNTIL_PREDECLARED_FREEZE');
  assert.equal(source.policy.historicalScoreMatchingRequired, false);
  assert.equal(source.policy.m2Permitted, false);
  assert.equal(source.policy.fullRepositoryExitAuditsRequired, 2);
  assert.equal(source.policy.acceptanceBaseline, 'ADR-0013');
  assert.equal(source.policy.technicalAcceptance, 'OWNER_DELEGATED_EVIDENCE_ONLY');
  assert.equal(source.policy.medicalDefaultVersion, 5);
  assert.equal(source.policy.minimumCalibrationGames, 10000);
  assert.equal(source.policy.p5IndependentReferenceMode,
    'PUBLIC_FACTUAL_AGGREGATE_GAME_PLAUSIBILITY');
  assert.equal(source.policy.externalMetricExclusionsBlockM1, false);
  assert.equal(source.policy.extremeStorageReleaseGate, 155);
  assert.equal(source.policy.holdout2024_25PriorAggregateExposure, true);
  const acceptedCount = source.blocks.filter(g => g.state === 'accepted').length;
  assert.ok(doc.includes(acceptedCount + '/9 ACCEPTED'));
  assert.ok(roadmap.includes('P3/P5 ' + acceptedCount + '/9 accepted'));
  const ids = new Set(expected);
  for (const gate of source.blocks) {
    assert.equal(gate.issue, gate.id.startsWith('P3') ? 29 : 31);
    assert.equal(typeof gate.title, 'string');
    assert.ok(gate.title.length > 8);
    assert.ok(Array.isArray(gate.criteria) && gate.criteria.length >= 3);
    assert.ok(gate.criteria.every(c => typeof c === 'string' && c.length > 30));
    assert.ok(Array.isArray(gate.dependsOn));
    assert.ok(gate.dependsOn.every(d => ids.has(d) && d !== gate.id));
    assert.ok(['open', 'in_progress', 'accepted'].includes(gate.state));
    assert.match(doc, new RegExp('\\| '+gate.id.replace('-', '\\-')+' \\|'));
    if (gate.state === 'accepted') {
      assert.ok(gate.dependsOn.every(id =>
        source.blocks.find(x => x.id === id)?.state === 'accepted'));
      assert.match(gate.verification?.exactMainSha ?? '', /^[a-f0-9]{40}$/);
      assert.ok(Array.isArray(gate.verification?.evidenceUrls) &&
        gate.verification.evidenceUrls.length >= 2);
      assert.ok(gate.verification.evidenceUrls.every(s =>
        typeof s === 'string' &&
        /^https:\/\/github\.com\/StanleyLl0yd\/FootClubSim\//.test(s)));
      assert.match(gate.verification?.acceptedBy ?? '', /^https:\/\/github\.com\//);
    } else {
      assert.equal(gate.verification, null);
    }
  }
});
