import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createLigaPrikolovFullPersonnelCatalog}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,validateM1V188LeagueJournal}
  from '../dist/core/m1-v188-league-source-journal.js';
import {createM1V188PauseDraft,recoverM1V188PauseDraft,
  prepareM1V188PauseContinuation,deriveM1V188PauseTactics}
  from '../dist/core/m1-v188-pause-draft.js';
import {encodeM1V188FullCareerBackup,decodeM1V188FullCareerBackup}
  from '../dist/browser/m1-v188-full-career-backup.js';

if(!globalThis.crypto)
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const catalog=createLigaPrikolovFullPersonnelCatalog();
const selected=catalog.clubs[0].id;
const setup=seed=>{
  const initial=createInitialCareer(catalog,selected,seed,'m2-agency-'+seed);
  const started=startM1V188LeagueJournal(initial);
  assert.ok(started.ok);
  return{initial,journal:started.journal};
};
const prepare=(initial,journal,source=3,choice=undefined,orders=[])=>
  prepareM1V188LeagueMatch(initial,journal,[],undefined,5,choice,source,orders,2,3,1);

for(const source of [3,4]){
test(`source ${source} is deterministic, pinned, and rejects forged source or scores`,async()=>{
  const {initial,journal}=setup(41);
  const old=prepare(initial,journal,2);
  const first=prepare(initial,journal,source);
  assert.ok(old?.ok&&first?.ok);
  assert.equal(first.request.specialGoalSourceVersion,source);
  assert.equal(first.request.result.rngState,old.request.result.rngState);
  assert.equal(first.request.result.rngDraws,old.request.result.rngDraws);
  assert.deepEqual(prepare(initial,journal,source).request,first.request);
  assert.deepEqual(prepare(initial,journal,2).request,old.request);
  const saved=applyM1V188LeagueMatch(initial,journal,first.request);
  assert.ok(saved.ok,JSON.stringify(saved).slice(0,250));
  assert.ok(validateM1V188LeagueJournal(initial,saved.journal).ok);
  assert.deepEqual(prepare(initial,saved.journal,2),{ok:false,error:'INVALID_REQUEST'});
  assert.deepEqual(prepare(initial,saved.journal,source===3?4:3),{ok:false,error:'INVALID_REQUEST'});
  const next=prepare(initial,saved.journal,source);
  assert.ok(next?.ok);
  const wrong=structuredClone(first.request);
  wrong.specialGoalSourceVersion=2;
  assert.deepEqual(applyM1V188LeagueMatch(initial,journal,wrong),
    {ok:false,error:'SOURCE_MISMATCH'});
  const wrongGoal=structuredClone(first.request);
  wrongGoal.result.report.home.goals++;
  assert.deepEqual(applyM1V188LeagueMatch(initial,journal,wrongGoal),
    {ok:false,error:'SOURCE_MISMATCH'});
  const archive=await encodeM1V188FullCareerBackup(initial,saved.journal);
  const restored=await decodeM1V188FullCareerBackup(archive,[catalog]);
  assert.deepEqual(restored.journal,saved.journal);
  assert.equal(journal.revision,0);
});

test(`source ${source} preserves the played prefix when coaching at a legal pause`,()=>{
  const {initial,journal}=setup(53);
  const first=prepare(initial,journal,source);
  assert.ok(first?.ok&&first.selectedClubFixture);
  const p=first.request.prematch;
  const side=p.fixture.homeClubId===selected?'home':'away';
  const base=p[side+'Tactics'];
  const draft=createM1V188PauseDraft(first,45);
  assert.ok(draft);
  assert.equal(draft.prematchWitness.sourceVersions.specialGoal,source);
  const restored=recoverM1V188PauseDraft(initial,journal,draft);
  assert.ok(restored);
  assert.deepEqual(restored.proposal.request,first.request);
  const orders=[{kind:'team-tactics',elapsedSeconds:2700,
    plan:{...base,schemaVersion:2,pressing:100,compactness:90,
      defensiveLine:20,tempo:100,mentality:2}}];
  const continued=prepareM1V188PauseContinuation(initial,journal,
    restored.proposal,[],orders);
  assert.ok(continued?.ok,JSON.stringify(continued).slice(0,250));
  assert.equal(continued.request.specialGoalSourceVersion,source);
  const played=proposal=>proposal.request.result.events.filter(e=>e.elapsedSeconds<2700);
  assert.deepEqual(played(continued),played(first));
  assert.notDeepEqual(continued.request.result.events,first.request.result.events);
  assert.deepEqual(deriveM1V188PauseTactics(continued,selected,45),base,
    'The order at a checkpoint has not yet been played');
  const later=createM1V188PauseDraft(continued,60,[],orders);
  assert.ok(later);
  const recovered=recoverM1V188PauseDraft(initial,journal,later);
  assert.ok(recovered);
  assert.deepEqual(deriveM1V188PauseTactics(recovered.proposal,selected,60),
    orders[0].plan,'The latest verified plan must survive reload at a later pause');
  const unchanged=prepareM1V188PauseContinuation(initial,journal,
    recovered.proposal,[],orders);
  assert.ok(unchanged?.ok);
  assert.deepEqual(deriveM1V188PauseTactics(unchanged,selected,75),orders[0].plan);
  const committed=applyM1V188LeagueMatch(initial,journal,continued.request);
  assert.ok(committed.ok,JSON.stringify(committed).slice(0,250));
  assert.equal(committed.journal.entries[0].source.specialGoalSourceVersion,source);
});

}

for(const source of [3,4])
test(`source ${source} applies a complete legal tactical plan while preserving its replay`,()=>{
  const {initial,journal}=setup(67);
  const base=prepare(initial,journal,source);
  assert.ok(base?.ok&&base.selectedClubFixture);
  const prematch=base.request.prematch;
  const mine=prematch.fixture.homeClubId===selected?'home':'away';
  const lineup=prematch[mine+'Lineup'];
  const old=prematch[mine+'Tactics'];
  const alternative={
    schemaVersion:2,clubId:selected,starters:[...lineup.starters],
    bench:[...lineup.bench],
    tactics:{...old,schemaVersion:2,compactness:90,
      defensiveLine:20,passingRisk:80},
  };
  const proposal=prepare(initial,journal,source,alternative);
  assert.ok(proposal?.ok,JSON.stringify(proposal).slice(0,200));
  assert.equal(proposal.request.managedXI?.tactics.compactness,90);
  assert.equal(proposal.request.managedXI?.tactics.defensiveLine,20);
  assert.equal(proposal.request.managedXI?.tactics.passingRisk,80);
  assert.deepEqual(prepare(initial,journal,source,alternative).request,proposal.request);
  assert.ok(applyM1V188LeagueMatch(initial,journal,proposal.request).ok);
});
