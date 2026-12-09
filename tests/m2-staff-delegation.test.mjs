import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createLigaPrikolovPreviewCatalog}
  from '../dist/app/ligaPrikolovPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {defaultM2Delegation,m2PreviewStaff,readM2Delegation}
  from '../dist/core/m2-staff-delegation.js';
import {startM1V188LeagueJournal,changeM2LeagueDelegation,
  prepareM1V188LeagueMatch,applyM1V188LeagueMatch,validateM1V188LeagueJournal,
  inspectM2StaffPrematch}
  from '../dist/core/m1-v188-league-source-journal.js';
import {createM1V188PauseDraft,recoverM1V188PauseDraft,
  prepareM1V188PauseContinuation}
  from '../dist/core/m1-v188-pause-draft.js';
import {encodeM1V188FullCareerBackup,decodeM1V188FullCareerBackup}
  from '../dist/browser/m1-v188-full-career-backup.js';

if(!globalThis.crypto)
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const catalog=createLigaPrikolovPreviewCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[0].id,15,'m2-staff-test');
const staff=m2PreviewStaff(career);
const [assistant,coach,analyst]=staff;
const zero=startM1V188LeagueJournal(career);
assert.ok(zero.ok);
const assign=(journal,lineup,tactics)=>changeM2LeagueDelegation(
  career,journal,journal.revision,journal.delegation?.revision??0,{lineup,tactics});
const prepare=(journal,choice)=>prepareM1V188LeagueMatch(
  career,journal,[],undefined,5,choice,2,[],2);
const own=proposal=>{
  const p=proposal.request.prematch;
  return p.fixture.homeClubId===career.selectedClubId?
    {lineup:p.homeLineup,tactics:p.homeTactics}:
    {lineup:p.awayLineup,tactics:p.awayTactics};
};
function chosen(proposal){
  const {lineup,tactics}=own(proposal);
  return {schemaVersion:1,clubId:career.selectedClubId,
    starters:[...lineup.starters],tactics:{...tactics,schemaVersion:2}};
}

test('staff assignments default to player, enforce role and compare both revisions',()=>{
  assert.equal(zero.journal.delegation,undefined);
  assert.deepEqual(defaultM2Delegation(),{
    schemaVersion:1,revision:0,lineup:null,tactics:null});
  const noChange=assign(zero.journal,null,null);
  assert.ok(noChange.ok);
  assert.deepEqual(noChange.journal,zero.journal);
  assert.equal(staff.length,3);
  assert.ok(assistant.areas.includes('lineup')&&assistant.areas.includes('tactics'));
  const other=createInitialCareer(catalog,catalog.clubs[1].id,15,'m2-staff-other');
  const foreign=m2PreviewStaff(other)[0];
  const before=JSON.stringify(zero.journal);
  for(const [lineup,tactics] of [[analyst.id,null],[null,coach.id],
    [foreign.id,null],[null,'unknown-staff']]){
    assert.deepEqual(assign(zero.journal,lineup,tactics),
      {ok:false,error:'UNAUTHORIZED_MANAGER'});
  }
  const mixed=assign(zero.journal,coach.id,null);
  assert.ok(mixed.ok);
  assert.equal(mixed.journal.revision,0);
  assert.deepEqual(mixed.journal.delegation,{
    schemaVersion:1,revision:1,lineup:coach.id,tactics:null});
  assert.equal(JSON.stringify(zero.journal),before);
  assert.deepEqual(changeM2LeagueDelegation(career,mixed.journal,0,0,
    {lineup:null,tactics:null}),{ok:false,error:'STALE_REVISION'});
  assert.deepEqual(changeM2LeagueDelegation(career,mixed.journal,1,1,
    {lineup:null,tactics:null}),{ok:false,error:'STALE_REVISION'});
  assert.equal(readM2Delegation(career,{...mixed.journal.delegation,revision:0}),null);
  const accessor={schemaVersion:1,revision:1,lineup:null,tactics:null};
  let accessed=false;
  Object.defineProperty(accessor,'lineup',{enumerable:true,get(){accessed=true;return coach.id;}});
  assert.equal(readM2Delegation(career,accessor),null);
  assert.equal(accessed,false);
});

test('each delegated area overrides only its own choice in the actual match input',()=>{
  const base=prepare(zero.journal);
  assert.ok(base?.ok);
  assert.ok(base.selectedClubFixture);
  const manual=chosen(base);
  manual.tactics={...manual.tactics,formation:'4-4-2',pressing:80,tempo:70};
  const onlyLineup=assign(zero.journal,coach.id,null);
  assert.ok(onlyLineup.ok);
  const planned=prepare(onlyLineup.journal,manual);
  assert.ok(planned?.ok);
  const reviewed=inspectM2StaffPrematch(career,onlyLineup.journal,manual,2);
  assert.deepEqual(reviewed,planned.request.managedXI);
  assert.equal(Object.hasOwn(reviewed,'result'),false);
  assert.equal(inspectM2StaffPrematch(career,zero.journal,manual,2),null);
  assert.deepEqual(own(planned).tactics,manual.tactics);
  assert.deepEqual(planned.request.managedXI.authority,onlyLineup.journal.delegation);
  const order=[...manual.starters];
  [order[1],order[2]]=[order[2],order[1]];
  const changed=prepare(onlyLineup.journal,{...manual,starters:order});
  assert.ok(changed?.ok);
  assert.deepEqual(changed.request,planned.request,
    'Ignored manual lineup must not influence assigned staff choice');
  const onlyTactics=assign(zero.journal,null,analyst.id);
  assert.ok(onlyTactics.ok);
  const tactical=prepare(onlyTactics.journal,manual);
  assert.ok(tactical?.ok);
  assert.deepEqual(own(tactical).lineup.starters,manual.starters);
  const different=prepare(onlyTactics.journal,{...manual,tactics:{
    ...manual.tactics,formation:'5-3-2',mentality:2,pressing:100}});
  assert.ok(different?.ok);
  assert.deepEqual(different.request,tactical.request,
    'Ignored manual tactic must not influence assigned staff choice');
  const both=assign(zero.journal,coach.id,analyst.id);
  assert.ok(both.ok);
  const auto=prepare(both.journal);
  assert.ok(auto?.ok);
  assert.deepEqual(auto.request,prepare(both.journal,manual).request);
  assert.deepEqual(inspectM2StaffPrematch(career,both.journal,manual,2),
    auto.request.managedXI);
  assert.equal(new Set(own(auto).lineup.starters).size,11);
  const players=new Map(catalog.players.map(p=>[p.id,p]));
  assert.equal(own(auto).lineup.starters.filter(id=>
    players.get(id).primaryPosition==='GK').length,1);
  assert.ok(own(auto).lineup.starters.filter(id=>
    players.get(id).foreignerForCompetition).length<=7);
});

test('staff choices are bound to replay, pauses, stale authority and complete backups',async()=>{
  const before=prepare(zero.journal);
  assert.ok(before?.ok);
  const both=assign(zero.journal,coach.id,analyst.id);
  assert.ok(both.ok);
  assert.deepEqual(applyM1V188LeagueMatch(career,both.journal,before.request),
    {ok:false,error:'STALE_REVISION'});
  const auto=prepare(both.journal);
  assert.ok(auto?.ok);
  const pause=createM1V188PauseDraft(auto,45);
  assert.ok(pause);
  const recovered=recoverM1V188PauseDraft(career,both.journal,structuredClone(pause));
  assert.ok(recovered);
  assert.deepEqual(recovered.proposal.request,auto.request);
  assert.deepEqual(prepareM1V188PauseContinuation(
    career,both.journal,recovered.proposal,[],[]).request,auto.request);
  const reclaim=assign(both.journal,null,null);
  assert.ok(reclaim.ok);
  assert.equal(reclaim.journal.delegation.revision,2);
  assert.equal(prepareM1V188PauseContinuation(
    career,reclaim.journal,recovered.proposal,[],[]),null);
  // Assigning and reclaiming before kickoff can produce precisely the same
  // football input as an old manual pause. Its authority is still stale.
  const oldManualPause=createM1V188PauseDraft(before,45);
  assert.ok(oldManualPause);
  assert.deepEqual(prepare(reclaim.journal).request.prematch,before.request.prematch);
  assert.equal(recoverM1V188PauseDraft(career,reclaim.journal,oldManualPause),null);
  assert.equal(prepareM1V188PauseContinuation(
    career,reclaim.journal,before,[],[]),null);
  assert.equal(recoverM1V188PauseDraft(career,reclaim.journal,pause),null);
  assert.deepEqual(applyM1V188LeagueMatch(career,reclaim.journal,auto.request),
    {ok:false,error:'STALE_REVISION'});
  const old=JSON.stringify(both.journal);
  const saved=applyM1V188LeagueMatch(career,both.journal,auto.request);
  assert.ok(saved.ok);
  assert.equal(JSON.stringify(both.journal),old);
  assert.equal(saved.journal.revision,1);
  assert.deepEqual(saved.journal.entries[0].source.managedXI.authority,
    both.journal.delegation);
  const after=assign(saved.journal,null,analyst.id);
  assert.ok(after.ok);
  assert.equal(after.journal.revision,1);
  assert.deepEqual(after.journal.entries,saved.journal.entries);
  assert.equal(validateM1V188LeagueJournal(career,structuredClone(after.journal)).ok,true);
  const archive=await encodeM1V188FullCareerBackup(career,after.journal);
  const decoded=await decodeM1V188FullCareerBackup(archive,[catalog]);
  assert.deepEqual(decoded.journal,after.journal);
  const bad=structuredClone(after.journal);
  bad.entries[0].source.managedXI.authority.lineup=analyst.id;
  assert.equal(validateM1V188LeagueJournal(career,bad).ok,false);
  const missing=structuredClone(after.journal);
  delete missing.delegation;
  assert.equal(validateM1V188LeagueJournal(career,missing).ok,false);
  const forged=structuredClone(auto.request);
  forged.managedXI.tactics.pressing=forged.managedXI.tactics.pressing===0?100:0;
  assert.equal(applyM1V188LeagueMatch(career,both.journal,forged).ok,false);
});
