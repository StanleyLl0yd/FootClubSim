import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const directory=process.env.FOOTCLUBSIM_EXTRA_FIXTURE_DIR;
assert.ok(directory);
const fixture=JSON.parse(readFileSync(join(directory,'fixture.json'),'utf8'));
const controlled=fixture.controlled;
const actual=await import('../dist/core/m2-playable-standings.js');
if(controlled){
  mock.module('../dist/core/m2-playable-standings.js',{namedExports:{
    ...actual,
    deriveM2PlayableStandings(...args){
      const rows=actual.deriveM2PlayableStandings(...args);
      if(!rows||args[0].careerId!==fixture.careerId||args[2].revision!==240)return rows;
      return rows.map(row=>controlled.ids.includes(row.clubId)?
        {...row,position:controlled.position,positionEnd:controlled.position+1,
          unresolved:'EXTRA_MATCH_REQUIRED'}:row);
    },
  }});
}
const {createLigaPrikolovFullPersonnelCatalog}=await import('../dist/app/ligaPrikolovPersonnelPreviewCatalog.js');
const {decodeM1V188FullCareerBackup,encodeM1V188FullCareerBackup}=
  await import('../dist/browser/m1-v188-full-career-backup.js');
const {inspectM2ExtraCompetition,inspectM2ExtraCompetitionPrematch,playM2ExtraCompetitionMatch}=
  await import('../dist/core/m1-v188-league-source-journal.js');
const catalog=createLigaPrikolovFullPersonnelCatalog();
const ordinary=readFileSync(join(directory,'regular.json'),'utf8');
const previous=readFileSync(join(directory,'restored-v2.json'),'utf8');
const {initial,journal}=await decodeM1V188FullCareerBackup(ordinary,[catalog]);
const legacy=await decodeM1V188FullCareerBackup(previous,[catalog]);
assert.equal(legacy.extra.policyVersion,1);
assert.deepEqual(legacy.journal,journal);
const old=inspectM2ExtraCompetition(initial,journal,legacy.extra);
assert.ok(old.ok&&old.remainingFixtures===0);
assert.deepEqual(playM2ExtraCompetitionMatch(initial,journal,legacy.extra,legacy.extra.revision),{ok:false,error:'EXTRA_COMPLETE'});
const regularHash=createHash('sha256').update(JSON.stringify(journal)).digest('hex');
let gate=inspectM2ExtraCompetition(initial,journal);
assert.ok(gate.ok);
assert.equal(gate.journal.policyVersion,2);
assert.deepEqual(gate.plan.fixtures,fixture.plan.fixtures);
const observed=[];
while(gate.remainingFixtures>0){
  const next=gate.plan.fixtures[gate.journal.revision];
  const prematch=inspectM2ExtraCompetitionPrematch(initial,journal,gate.journal);
  // Same fixed attack preset and full default XI as the prior headless
  // evidence; no outcome-based selection of seed, lineup or tactic.
  const choice=prematch?{...prematch.choice,tactics:{...prematch.choice.tactics,
    schemaVersion:2,mentality:1,pressing:70,tempo:70}}:undefined;
  const before=gate.journal;
  const saved=playM2ExtraCompetitionMatch(initial,journal,before,before.revision,choice);
  assert.ok(saved.ok,JSON.stringify(saved));
  assert.equal(saved.journal.revision,before.revision+1);
  assert.deepEqual(saved.journal.entries.slice(0,before.revision),before.entries);
  assert.deepEqual(inspectM2ExtraCompetition(initial,journal,saved.journal),saved);
  assert.deepEqual(playM2ExtraCompetitionMatch(initial,journal,saved.journal,before.revision,choice),{ok:false,error:'STALE_EXTRA_REVISION'});
  const committed=saved.journal.entries.at(-1);
  observed.push({id:next.id,phase:saved.phaseCount,round:next.round,
    score:[committed.result.report.home.goals,committed.result.report.away.goals],
    scheduled:saved.plan.fixtures.length,remaining:saved.remainingFixtures});
  console.log('EXTRA_CONTINUATION',JSON.stringify(observed.at(-1)));
  const archive=await encodeM1V188FullCareerBackup(initial,journal,saved.journal);
  const reopened=await decodeM1V188FullCareerBackup(archive,[catalog]);
  assert.deepEqual(reopened.journal,journal);
  assert.deepEqual(reopened.extra,saved.journal);
  assert.deepEqual(inspectM2ExtraCompetition(reopened.initial,reopened.journal,reopened.extra),saved);
  if(saved.plan.fixtures.length>gate.plan.fixtures.length){
    assert.deepEqual(saved.plan.fixtures.slice(0,gate.plan.fixtures.length),gate.plan.fixtures);
    const newFixtures=saved.plan.fixtures.slice(gate.plan.fixtures.length);
    assert.ok(newFixtures.every(f=>Date.parse(f.kickoff)-Date.parse(gate.plan.fixtures.at(-1).kickoff)>=72*3600000));
  }
  gate=saved;
}
assert.ok(gate.phaseCount>1,'The fixed archived controlled witness did not exercise repeat equality');
assert.equal(new Set(gate.plan.fixtures.map(f=>f.id)).size,gate.plan.fixtures.length);
assert.ok(gate.phaseCount<=3&&gate.plan.fixtures.length<=360);
assert.ok(gate.placements);
assert.equal(createHash('sha256').update(JSON.stringify(journal)).digest('hex'),regularHash);
assert.deepEqual(playM2ExtraCompetitionMatch(initial,journal,gate.journal,gate.journal.revision),{ok:false,error:'EXTRA_COMPLETE'});
const broken=structuredClone(gate.journal);
broken.entries.at(-1).result.report.home.goals++;
assert.equal(inspectM2ExtraCompetition(initial,journal,broken).ok,false);
const result={status:controlled?'CONTROLLED_REPEAT_STAGE_HEADLESS_PASS_NOT_NATURAL':'NATURAL_REPEAT_STAGE_HEADLESS_PASS',
  reusedNativeArtifact:16918204119,controlled,regularHash,observed,
  phaseCount:gate.phaseCount,placements:gate.placements,legacyPolicy1Retained:true,
  archiveRoundTrips:true,regularUnchanged:true,tamperedRejected:true};
writeFileSync('m2-extra-repeat-evidence.json',JSON.stringify(result,null,2)+'\n');
console.log('M2_EXTRA_REPEAT_EVIDENCE',JSON.stringify(result));
mock.restoreAll();
