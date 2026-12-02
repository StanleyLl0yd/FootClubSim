// Audit-only witness: DO NOT MERGE before compatibility and the invariant
// are resolved. Bounded synthetic inputs, no historical experiment.
import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateM1V23RefereeWithTreatment as simulate,
  verifyM1V23RefereeWithTreatment as verify}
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
const goalAt=(v8,time)=>v8.events.some(e=>
  e.type==='shot'&&e.outcome==='goal'&&e.elapsedSeconds+1===time);
const priorSource=input=>simulateM1V8MedicalPhases(input,policy);

test('v23 audit witness: accepted foul substitution precedes an earlier medical wall time',()=>{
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
  console.log('V23_MEDICAL_WITNESS',JSON.stringify({seed:input.rngSeed,time,
    applied:events[applied].wallSeconds,departure:events[departure].wallSeconds}));
});

test('v23 audit witness: mixed goal/foul restart uses foul duration for zero-duration goal boards',()=>{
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
  console.log('V23_GOAL_FOUL_WITNESS',JSON.stringify({seed:input.rngSeed,time,
    lastBoard:boards[1].wallSeconds,firstApplied:applied[0].wallSeconds}));
});
