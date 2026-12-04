import test from 'node:test';
import assert from 'node:assert/strict';
import {startM1V8MatchJournal,validateM1V8MatchJournal,
  applyM1V8MatchResult,applyM1V8MatchResultBatch,applyM1V8MatchResultBatchAtRevision}
  from '../dist/core/m1-v8-result-journal.js';
import {startM1V26ExposureJournal,validateM1V26ExposureJournal,
  applyM1V26ExposureBatch} from '../dist/core/m1-v26-exposure-journal.js';
import {startM1V32ExposureJournal,validateM1V32ExposureJournal,
  applyM1V32ExposureBatch} from '../dist/core/m1-v32-causal-medical-journal.js';
import {simulateM1V8MedicalPhases} from '../dist/core/m1-v8-medical-phases.js';
import {deriveM1V24PhysicalExposure,deriveM1V31CausalPhysicalExposure}
  from '../dist/core/m1-v24-physical-exposure.js';
import {createSyntheticRplScaleCatalog,defaultSyntheticLineup}
  from '../dist/core/synthetic.js';
import {generateDoubleRoundRobin} from '../dist/core/fixtures.js';
import {createInitialCareer} from '../dist/core/save.js';
import {MATCH_LEDGER_VERSION,M0_RULES_PACK_ID,M0_RULES_PACK_VERSION}
  from '../dist/core/match-contracts.js';
import {M1_ENGINE_VERSION} from '../dist/core/m1-clock.js';
import {RNG_VERSION} from '../dist/core/rng.js';
import {defaultTacticalPlan} from '../dist/core/tactics.js';

const LIMIT=16_000_000;
const catalog=createSyntheticRplScaleCatalog(77);
const clubs=new Map(catalog.clubs.map(c=>[c.id,c]));
const fixtures=generateDoubleRoundRobin(catalog.clubs.map(c=>c.id))
  .flatMap(round=>round.fixtures);
const policy={home:{assignedActor:{kind:'player'},availableStaffIds:[]},
  away:{assignedActor:{kind:'player'},availableStaffIds:[]}};
const length=value=>JSON.stringify(value).length;
function accepted(value,label){
  assert.equal(value.ok,true,label+': '+(value.error??'unknown'));
  return value.journal;
}
function makeCommand(spec,career,index,revision){
  const fixture=fixtures[index];
  const prematch={schemaVersion:MATCH_LEDGER_VERSION,
    engineVersion:M1_ENGINE_VERSION,rulesPackId:M0_RULES_PACK_ID,
    rulesPackVersion:M0_RULES_PACK_VERSION,fixture,catalog,
    homeLineup:defaultSyntheticLineup(clubs.get(fixture.homeClubId)),
    awayLineup:defaultSyntheticLineup(clubs.get(fixture.awayClubId)),
    homeTactics:defaultTacticalPlan(fixture.homeClubId),
    awayTactics:defaultTacticalPlan(fixture.awayClubId),
    rosterRules:{starterCount:11,maxBench:12,maxForeignersOnField:7},
    rngAlgorithmVersion:RNG_VERSION,rngSeed:1};
  let result;
  for(let seed=1;seed<=64;seed++){
    prematch.rngSeed=seed;
    result=spec.derive(prematch,policy);
    if(result.ok)break;
  }
  assert.equal(result.ok,true,spec.name+' fixture '+fixture.id+
    ': '+(result.error??'unknown'));
  const streams=spec.schema===4?
    {plannedCommands:[],trustedDecisions:[],medicalActions:[]}:
    {halfTimeCommands:[],inPlayCommands:[]};
  return {schemaVersion:spec.schema,commandId:'size-witness-'+index,
    careerId:career.careerId,expectedRevision:revision,prematch,policy,
    ...streams,result};
}
const variants=[
  {name:'v8',schema:4,itemLimit:160_000,start:startM1V8MatchJournal,
    validate:validateM1V8MatchJournal,derive:simulateM1V8MedicalPhases,
    append:applyM1V8MatchResult,batch:applyM1V8MatchResultBatch,
    cas:applyM1V8MatchResultBatchAtRevision},
  {name:'v26',schema:5,itemLimit:250_000,start:startM1V26ExposureJournal,
    validate:validateM1V26ExposureJournal,derive:deriveM1V24PhysicalExposure,
    append:(career,journal,command)=>applyM1V26ExposureBatch(
      career,journal,[command],journal.revision),batch:applyM1V26ExposureBatch},
  {name:'v32',schema:6,itemLimit:250_000,start:startM1V32ExposureJournal,
    validate:validateM1V32ExposureJournal,derive:deriveM1V31CausalPhysicalExposure,
    append:(career,journal,command)=>applyM1V32ExposureBatch(
      career,journal,[command],journal.revision),batch:applyM1V32ExposureBatch},
];

for(const spec of variants)test(spec.name+' enforces the inclusive read limit on atomic journal append',()=>{
  const career=createInitialCareer(catalog,catalog.clubs[0].id,42,
    spec.name+'-size-witness');
  const empty=accepted(spec.start(career),'start');
  // Generate each distinct row with real source admission from an empty
  // journal, not by manufacturing a result or duplicating a fixture.
  const count=Math.ceil(LIMIT/(spec.itemLimit-2000));
  const results=[];
  for(let i=0;i<count;i++){
    const cmd=makeCommand(spec,career,i,0);
    const row=accepted(spec.append(career,empty,cmd),'row '+i).results[0];
    row.source.prematch.rosterRules.auditPadding='';
    results.push(row);
  }
  const prior={...empty,revision:count,results};
  // Legacy rosterRules accepts additional inert JSON fields. Use actual
  // UTF-16 code units, not disk bytes, and respect each per-item limit.
  let remaining=LIMIT-1-length(prior);
  assert.ok(remaining>0);
  for(const row of results){
    const room=spec.itemLimit-1000-length(row);
    assert.ok(room>=0);
    const padding=Math.min(room,remaining);
    row.source.prematch.rosterRules.auditPadding='я'.repeat(padding);
    remaining-=padding;
  }
  assert.equal(remaining,0);
  assert.equal(length(prior),LIMIT-1);
  assert.ok(results.every(row=>length(row)<=spec.itemLimit));
  assert.equal(spec.validate(career,prior).ok,true,'prior must replay at real limit');
  const command=makeCommand(spec,career,count,count);
  const sizeError={ok:false,error:'JOURNAL_SIZE_LIMIT'};
  assert.deepEqual(spec.append(career,prior,command),sizeError);
  assert.equal(length(prior),LIMIT-1,'rejected append did not mutate prior');

  const nextRow=accepted(spec.append(career,empty,
    {...command,expectedRevision:0}),'next row').results[0];
  const nextLength=length({...prior,revision:count+1,
    results:[...results,nextRow]});
  assert.ok(nextLength>LIMIT);
  let trim=nextLength-LIMIT;
  for(const row of results){
    const text=row.source.prematch.rosterRules.auditPadding;
    const take=Math.min(trim,text.length);
    row.source.prematch.rosterRules.auditPadding=text.slice(0,text.length-take);
    trim-=take;
  }
  assert.equal(trim,0);
  const priorLength=length(prior);
  const proposed=accepted(spec.append(career,prior,command),'exact limit append');
  assert.equal(proposed.revision,count+1);
  assert.equal(length(proposed),LIMIT);
  assert.equal(spec.validate(career,proposed).ok,true,'exact cap must replay');
  const second=makeCommand(spec,career,count+1,count+1);
  const requests=[command,second];
  assert.deepEqual(spec.batch(career,prior,requests,count),sizeError);
  assert.equal(length(prior),priorLength,'failed batch did not mutate prior');
  assert.equal(prior.revision,count);
  if(spec.cas){
    assert.deepEqual(spec.cas(career,prior,count,requests),sizeError);
    assert.equal(length(prior),priorLength,'failed CAS did not mutate prior');
  }
});
