import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateM1V23RefereeWithTreatment as simulate,
  verifyM1V23RefereeWithTreatment as verify,
  simulateM1V23RefereeWithTreatmentV2 as simulateV2,
  verifyM1V23RefereeWithTreatmentV2 as verifyV2}
  from '../dist/core/m1-v23-referee-treatment-source.js';
import {simulateM1V8MedicalPhases} from '../dist/core/m1-v8-medical-phases.js';
import {createSyntheticRplScaleCatalog,defaultSyntheticLineup}
  from '../dist/core/synthetic.js';
import {generateDoubleRoundRobin} from '../dist/core/fixtures.js';
import {MATCH_LEDGER_VERSION,M0_RULES_PACK_ID,M0_RULES_PACK_VERSION}
  from '../dist/core/match-contracts.js';
import {M1_ENGINE_VERSION} from '../dist/core/m1-clock.js';
import {RNG_VERSION} from '../dist/core/rng.js';
import {defaultTacticalPlan} from '../dist/core/tactics.js';

const catalog=createSyntheticRplScaleCatalog(77);
const fixture=generateDoubleRoundRobin(catalog.clubs.map(c=>c.id))[0].fixtures[0];
const home=defaultSyntheticLineup(catalog.clubs.find(c=>c.id===fixture.homeClubId));
const away=defaultSyntheticLineup(catalog.clubs.find(c=>c.id===fixture.awayClubId));
const positions=new Map(catalog.players.map(p=>[p.id,p.primaryPosition]));
const outfield=ids=>ids.filter(id=>positions.get(id)!=='GK');
const homeOut=outfield(home.starters),homeBench=outfield(home.bench);
const awayOut=outfield(away.starters);
const policy={home:{assignedActor:{kind:'player'},availableStaffIds:[]},
  away:{assignedActor:{kind:'player'},availableStaffIds:[]}};
const prematch=seed=>({schemaVersion:MATCH_LEDGER_VERSION,
  engineVersion:M1_ENGINE_VERSION,rulesPackId:M0_RULES_PACK_ID,
  rulesPackVersion:M0_RULES_PACK_VERSION,fixture,catalog,
  homeLineup:home,awayLineup:away,
  homeTactics:defaultTacticalPlan(fixture.homeClubId),
  awayTactics:defaultTacticalPlan(fixture.awayClubId),
  rosterRules:{starterCount:11,maxBench:12,maxForeignersOnField:7},
  rngAlgorithmVersion:RNG_VERSION,rngSeed:seed});
const caution=time=>({schemaVersion:1,id:'audit-foul-'+time,
  fixtureId:fixture.id,teamId:fixture.awayClubId,playerId:awayOut[0],
  elapsedSeconds:time,kind:'caution',origin:'trusted-referee'});
const sub=(time,index)=>({schemaVersion:1,kind:'substitute-normal',
  fixtureId:fixture.id,commandId:'audit-sub-'+time+'-'+index,
  teamId:fixture.homeClubId,elapsedSeconds:time,actor:{kind:'player'},
  stoppage:'referee-authorized',outPlayerId:homeOut[index],
  inPlayerId:homeBench[index]});
const medical=time=>[
  {schemaVersion:1,id:'audit-exit',fixtureId:fixture.id,
    teamId:fixture.awayClubId,playerId:awayOut[1],elapsedSeconds:time,
    kind:'treatment-exit',reason:'medical-staff-entered',
    restartAtRunningSeconds:time},
  {schemaVersion:1,id:'audit-return',fixtureId:fixture.id,
    teamId:fixture.awayClubId,playerId:awayOut[1],elapsedSeconds:time+300,
    kind:'treatment-return',returnContext:'running-clock',ballInPlay:true,
    entryBoundary:'touchline',refereeSignalId:'audit-referee-signal'},
];
const result=(input,commands,actions,time)=>
  simulate(input,policy,commands,actions,0,900,[time],20);
const verified=(input,commands,actions,time,run)=>
  verify(input,policy,commands,actions,0,900,[time],20,run);
const resultV2=(input,commands,actions,time,goalPause=0)=>
  simulateV2(input,policy,commands,actions,goalPause,900,[time],20);
const verifiedV2=(input,commands,actions,time,run,goalPause=0)=>
  verifyV2(input,policy,commands,actions,goalPause,900,[time],20,run);
function assertMonotonic(run){
  assert.equal(run.ok,true,JSON.stringify(run).slice(0,200));
  assert.equal(run.schemaVersion,2);
  assert.match(run.rulesId,/wall-chronology-v2$/);
  for(let i=1;i<run.events.length;i++){
    const prior=run.events[i-1],next=run.events[i];
    assert.ok(next.runningSeconds>=prior.runningSeconds);
    assert.ok(next.wallSeconds>=prior.wallSeconds);
    assert.ok(next.wallSeconds-next.runningSeconds>=
      prior.wallSeconds-prior.runningSeconds);
  }
}
const goalAt=(v8,time)=>v8.events.some(e=>
  e.type==='shot'&&e.outcome==='goal'&&e.elapsedSeconds+1===time);
const priorSource=input=>simulateM1V8MedicalPhases(input,policy);

test('v23 schema 2 repairs foul substitution and treatment wall order; schema 1 replays unchanged',()=>{
  let found=null;
  const time=300;
  for(let seed=1;seed<=64;seed++){
    const input=prematch(seed),base=priorSource(input);
    if(!base.ok||goalAt(base,time))continue;
    const commands=[caution(time),sub(time,0)],actions=medical(time);
    const run=result(input,commands,actions,time);
    if(!run.ok)continue;
    found={input,commands,actions,time,run};break;
  }
  assert.ok(found,'no admitted deterministic foul + medical + substitution case');
  const {input,commands,actions,run}=found;
  const events=run.events;
  const applied=events.findIndex(e=>
    e.kind==='substitution-applied'&&e.runningSeconds===time);
  const departure=events.findIndex(e=>
    e.kind==='treatment-exit'&&e.runningSeconds===time);
  assert.ok(applied>=0&&departure>applied);
  assert.ok(events[departure].wallSeconds<events[applied].wallSeconds,
    'baseline must reproduce backwards wall time');
  assert.equal(verified(input,commands,actions,time,run),true);
  const corrected=resultV2(input,commands,actions,time);
  assertMonotonic(corrected);
  assert.equal(corrected.events[departure].wallSeconds,
    corrected.events[applied].wallSeconds);
  const restart=corrected.events.find(e=>
    e.kind==='synthetic-foul-restart'&&e.runningSeconds===time);
  assert.ok(restart.sequence>corrected.events[departure].sequence);
  assert.equal(restart.wallSeconds,corrected.events[departure].wallSeconds);
  const withoutWall=({wallSeconds,...event})=>event;
  assert.deepEqual(corrected.events.map(withoutWall),run.events.map(withoutWall));
  assert.deepEqual(corrected.finalOnField,run.finalOnField);
  assert.deepEqual(corrected.finalScore,run.finalScore);
  assert.equal(corrected.rngState,run.rngState);
  assert.equal(corrected.rngDraws,run.rngDraws);
  assert.equal(verifiedV2(input,commands,actions,time,corrected),true);
  assert.equal(verifiedV2(input,commands,actions,time,run),false);
  assert.equal(verified(input,commands,actions,time,corrected),false);
});

test('v23 schema 2 binds mixed goal/foul boards to the actual goal pause',()=>{
  let found=null;
  for(let seed=1;seed<=64&&!found;seed++){
    const input=prematch(seed),base=priorSource(input);
    if(!base.ok)continue;
    for(const goal of base.events.filter(e=>e.type==='shot'&&e.outcome==='goal')){
      const time=goal.elapsedSeconds+1;
      if(time===2700||time>=5400||time%300!==0)continue;
      const commands=[caution(time),sub(time,0),sub(time,1)];
      const run=result(input,commands,[],time);
      if(!run.ok)continue;
      found={input,commands,time,run};break;
    }
  }
  assert.ok(found,'no admitted deterministic mixed goal/foul board case');
  const {input,commands,time,run}=found;
  const events=run.events;
  const boards=events.filter(e=>
    e.kind==='board-signal'&&e.runningSeconds===time-1);
  const applied=events.filter(e=>
    e.kind==='substitution-applied'&&e.runningSeconds===time-1);
  assert.equal(boards.length,2);
  assert.equal(applied.length,2);
  assert.ok(boards[1].wallSeconds>applied[0].wallSeconds,
    'baseline must reproduce a board scheduled beyond goal pause');
  assert.equal(verified(input,commands,[],time,run),true);
  assert.deepEqual(resultV2(input,commands,[],time),
    {ok:false,error:'STOPPAGE_TOO_SHORT'});
  const corrected=resultV2(input,commands,[],time,1);
  assertMonotonic(corrected);
  const newBoards=corrected.events.filter(e=>
    e.kind==='board-signal'&&e.runningSeconds===time-1);
  const newApplied=corrected.events.filter(e=>
    e.kind==='substitution-applied'&&e.runningSeconds===time-1);
  assert.equal(newBoards.length,2);
  assert.equal(newApplied.length,2);
  assert.equal(newBoards[1].wallSeconds,newApplied[0].wallSeconds);
  const kickoff=corrected.events.find(e=>
    e.kind==='restart-kickoff'&&e.runningSeconds===time);
  const foul=corrected.events.find(e=>
    e.kind==='synthetic-foul-whistle'&&e.runningSeconds===time);
  assert.ok(kickoff.sequence<foul.sequence);
  assert.deepEqual(corrected.finalScore,run.finalScore);
  assert.equal(corrected.rngState,run.rngState);
  assert.equal(verifiedV2(input,commands,[],time,corrected,1),true);
  assert.equal(verifiedV2(input,commands,[],time,run),false);
});
