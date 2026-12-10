import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveM2AutomaticDiscipline} from '../dist/core/m2-automatic-discipline.js';
import {createSyntheticRplScaleCatalog} from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch,
  validateM1V188LeagueJournal,inspectM1V188FictionalHolds}
  from '../dist/core/m1-v188-league-source-journal.js';
import {createM1V188PauseDraft,recoverM1V188PauseDraft,prepareM1V188PauseContinuation}
  from '../dist/core/m1-v188-pause-draft.js';

const derive=deriveM2AutomaticDiscipline;
test('RFU automatic discipline retains caution before direct red and orders independent bans',()=>{
  assert.deepEqual(derive(3,1,true,9,0),{countedCaution:true,bans:[
    {reason:'four-cautions',serveAfterOwnFixtures:9},
    {reason:'straight-red',serveAfterOwnFixtures:10}]});
  assert.deepEqual(derive(3,2,false,9,0),{countedCaution:false,bans:[
    {reason:'second-yellow',serveAfterOwnFixtures:9}]});
  assert.deepEqual(derive(0,0,true,9,0),{countedCaution:false,bans:[
    {reason:'straight-red',serveAfterOwnFixtures:9}]});
  assert.deepEqual(derive(1,1,true,9,0),{countedCaution:true,bans:[
    {reason:'straight-red',serveAfterOwnFixtures:9}]});
  assert.deepEqual(derive(7,1,false,9,11),{countedCaution:true,bans:[
    {reason:'four-cautions',serveAfterOwnFixtures:11}]});
  assert.deepEqual(derive(2,1,false,9,0),{countedCaution:true,bans:[]});
  assert.deepEqual(derive(3,0,false,9,0),{countedCaution:false,bans:[]});
  assert.equal(derive(3,2,true,9,0),null);
  assert.equal(derive(3,1,true,0,0),null);
  assert.equal(derive(-1,1,true,9,0),null);
  assert.equal(derive(3,1,true,9,-1),null);
  assert.equal(derive(3,3,false,9,0),null);
});

const catalog=createSyntheticRplScaleCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[0].id,77,'m2-automatic-discipline');
const start=startM1V188LeagueJournal(career).journal;
const prepare=(journal,version)=>prepareM1V188LeagueMatch(
  career,journal,[],undefined,undefined,undefined,undefined,[],undefined,version);

test('v3 is pinned on first commit, recovered at pauses and never silently switches a legacy career',()=>{
  const first=prepare(start,3);
  assert.ok(first?.ok);
  assert.equal(first.request.disciplinePolicyVersion,3);
  const draft=createM1V188PauseDraft(first,45);
  assert.ok(draft);
  assert.equal(draft.prematchWitness.sourceVersions.discipline,3);
  const recovered=recoverM1V188PauseDraft(career,start,draft);
  assert.ok(recovered);
  assert.equal(recovered.proposal.request.disciplinePolicyVersion,3);
  assert.deepEqual(prepareM1V188PauseContinuation(career,start,recovered.proposal,[],[]).request,
    first.request);
  const saved=applyM1V188LeagueMatch(career,start,first.request);
  assert.ok(saved.ok);
  assert.equal(saved.journal.disciplinePolicyVersion,3);
  assert.equal(saved.journal.entries[0].source.disciplinePolicyVersion,3);
  assert.equal(validateM1V188LeagueJournal(career,structuredClone(saved.journal)).ok,true);
  const next=prepare(saved.journal);
  assert.ok(next?.ok);
  assert.equal(next.request.disciplinePolicyVersion,3);
  const tampered=structuredClone(next.request);
  delete tampered.disciplinePolicyVersion;
  assert.deepEqual(applyM1V188LeagueMatch(career,saved.journal,tampered),
    {ok:false,error:'SOURCE_MISMATCH'});
  const switched=structuredClone(saved.journal);
  switched.entries[0].source.disciplinePolicyVersion=2;
  assert.equal(validateM1V188LeagueJournal(career,switched).ok,false);
  const missingPin=structuredClone(saved.journal);
  delete missingPin.disciplinePolicyVersion;
  assert.equal(validateM1V188LeagueJournal(career,missingPin).ok,false);
  const old=prepare(start);
  assert.ok(old?.ok);
  assert.equal(old.request.disciplinePolicyVersion,undefined);
  const legacy=applyM1V188LeagueMatch(career,start,old.request);
  assert.ok(legacy.ok);
  assert.deepEqual(prepare(legacy.journal,3),{ok:false,error:'INVALID_REQUEST'});
  assert.equal(legacy.journal.entries[0].source.disciplinePolicyVersion,2);
  assert.equal(prepare(legacy.journal).request.disciplinePolicyVersion,undefined);
});

test('v3 actual source suspensions exclude both teams and expire only with own committed fixtures',()=>{
  let journal=start,served=0,redWitness=0;
  const counted=new Map();
  for(let index=0;index<64;index++){
    const inspected=inspectM1V188FictionalHolds(career,journal);
    assert.ok(inspected.ok);
    if(index===0)assert.equal(inspected.cautionTallies,undefined);
    else assert.deepEqual(new Map(inspected.cautionTallies.map(row=>[
      JSON.stringify([row.clubId,row.playerId]),row.countedCautions])),counted);
    const proposed=prepare(journal,index===0?3:undefined);
    assert.ok(proposed?.ok,'fixture '+index);
    const {fixture,request}=proposed;
    const {homeLineup,awayLineup}=request.prematch;
    for(const hold of inspected.holds){
      if(!['straight-red','second-yellow','four-cautions'].includes(hold.reason))continue;
      assert.equal(hold.missedOwnFixtures,1);
      const lineup=hold.clubId===fixture.homeClubId?homeLineup:
        hold.clubId===fixture.awayClubId?awayLineup:null;
      if(!lineup||hold.remainingOwnFixtures===0)continue;
      assert.ok(!lineup.starters.includes(hold.playerId)&&!lineup.bench.includes(hold.playerId));
      served++;
      if(hold.reason==='straight-red')redWitness++;
    }
    const warnings=new Map();
    for(const command of request.plannedCommands){
      if(command.kind!=='caution')continue;
      const key=JSON.stringify([command.teamId,command.playerId]);
      warnings.set(key,(warnings.get(key)??0)+1);
    }
    for(const [key,n] of warnings){
      if(n===1)counted.set(key,(counted.get(key)??0)+1);
    }
    const saved=applyM1V188LeagueMatch(career,journal,request);
    assert.ok(saved.ok);
    journal=saved.journal;
    if(served>0&&redWitness>0)break;
  }
  assert.ok(served>0&&redWitness>0,'Need actual source sanction and service witnesses');
  const fresh=createInitialCareer(catalog,catalog.clubs[0].id,77,'m2-automatic-discipline');
  assert.equal(validateM1V188LeagueJournal(fresh,structuredClone(journal)).ok,true);
  const final=inspectM1V188FictionalHolds(fresh,journal);
  assert.ok(final.holds.some(h=>h.reason==='straight-red'&&h.remainingOwnFixtures===0));
  assert.ok(counted.size>0,'Need actual counted cautions');
  assert.deepEqual(new Map(final.cautionTallies.map(row=>[
    JSON.stringify([row.clubId,row.playerId]),row.countedCautions])),counted);
  for(const row of final.cautionTallies)
    assert.equal(row.cautionsUntilBan,4-row.countedCautions%4);
  assert.equal(inspectM1V188FictionalHolds(career,
    applyM1V188LeagueMatch(career,start,prepare(start).request).journal).cautionTallies,undefined);
});
