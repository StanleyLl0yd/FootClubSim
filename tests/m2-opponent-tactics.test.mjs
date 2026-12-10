import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog} from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch,
  validateM1V188LeagueJournal,inspectM1V188LeagueCalendar}
  from '../dist/core/m1-v188-league-source-journal.js';
import {createM1V188PauseDraft,recoverM1V188PauseDraft,prepareM1V188PauseContinuation}
  from '../dist/core/m1-v188-pause-draft.js';
import {deriveM2OpponentTactics} from '../dist/core/m2-opponent-tactics.js';
import {startM1V188Condition} from '../dist/core/m1-v188-condition.js';
import {defaultTacticalPlan} from '../dist/core/tactics.js';

const catalog=createSyntheticRplScaleCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[0].id,77,'m2-opponent-tactics');
const empty=startM1V188LeagueJournal(career).journal;
const prepare=(journal,ai,xi)=>prepareM1V188LeagueMatch(
  career,journal,[],undefined,undefined,xi,undefined,[],undefined,undefined,ai);

test('adaptive opponent policy uses only legal lineup, condition and committed form',()=>{
  const legacy=prepare(empty);
  assert.ok(legacy?.ok);
  const input=legacy.request.prematch;
  const own=input.fixture.homeClubId===career.selectedClubId;
  const opponent=own?input.awayLineup:input.homeLineup;
  const players=new Map(catalog.players.map(p=>[p.id,p]));
  const condition=startM1V188Condition(career);
  const schedule=inspectM1V188LeagueCalendar(career).fixtures;
  const base=defaultTacticalPlan(opponent.clubId);
  const fresh=deriveM2OpponentTactics(base,opponent.starters,players,condition,schedule,[],career.selectedClubId);
  assert.ok(fresh);
  assert.equal(fresh.schemaVersion,2);
  assert.equal(fresh.mentality,0);
  assert.equal(fresh.pressing,50);
  const tired=new Map(condition);
  for(const id of opponent.starters)tired.set(id,60);
  const low=deriveM2OpponentTactics(base,opponent.starters,players,tired,schedule,[],career.selectedClubId);
  assert.equal(low.pressing,30);
  assert.equal(low.tempo,30);
  assert.deepEqual(deriveM2OpponentTactics(base,opponent.starters,players,condition,schedule,[],career.selectedClubId),fresh);
  assert.equal(base.schemaVersion,1);
});

test('adaptive AI is pinned, cannot change a human plan, and survives pause replay',()=>{
  const first=prepare(empty,1);
  assert.ok(first?.ok&&first.selectedClubFixture);
  const input=first.request.prematch;
  const home=input.fixture.homeClubId===career.selectedClubId;
  const own=home?input.homeTactics:input.awayTactics;
  const other=home?input.awayTactics:input.homeTactics;
  assert.deepEqual(own,defaultTacticalPlan(career.selectedClubId));
  assert.equal(other.schemaVersion,2);
  const lineup=home?input.homeLineup:input.awayLineup;
  const manual={schemaVersion:1,clubId:career.selectedClubId,
    starters:lineup.starters,tactics:{...own,schemaVersion:2,mentality:2}};
  const changed=prepare(empty,1,manual);
  assert.ok(changed?.ok);
  assert.deepEqual(home?changed.request.prematch.homeTactics:changed.request.prematch.awayTactics,manual.tactics);
  assert.deepEqual(home?changed.request.prematch.awayTactics:changed.request.prematch.homeTactics,other);
  const draft=createM1V188PauseDraft(first,45);
  assert.ok(draft);
  assert.equal(draft.prematchWitness.sourceVersions.opponentTactics,1);
  const restored=recoverM1V188PauseDraft(career,empty,draft);
  assert.ok(restored);
  assert.deepEqual(prepareM1V188PauseContinuation(career,empty,restored.proposal,[],[]).request,first.request);
  const saved=applyM1V188LeagueMatch(career,empty,first.request);
  assert.ok(saved.ok);
  assert.equal(saved.journal.opponentTacticsVersion,1);
  assert.equal(saved.journal.entries[0].source.opponentTacticsVersion,1);
  assert.equal(validateM1V188LeagueJournal(career,structuredClone(saved.journal)).ok,true);
  const next=prepare(saved.journal);
  assert.ok(next?.ok);
  assert.equal(next.request.opponentTacticsVersion,1);
  const missing=structuredClone(next.request);
  delete missing.opponentTacticsVersion;
  assert.deepEqual(applyM1V188LeagueMatch(career,saved.journal,missing),{ok:false,error:'SOURCE_MISMATCH'});
  const forged=structuredClone(next.request);
  const f=forged.prematch.fixture;
  const target=f.homeClubId===career.selectedClubId?'awayTactics':'homeTactics';
  forged.prematch[target].mentality=2;
  assert.equal(applyM1V188LeagueMatch(career,saved.journal,forged).ok,false);
  const old=prepare(empty);
  const oldSaved=applyM1V188LeagueMatch(career,empty,old.request);
  assert.ok(oldSaved.ok);
  assert.deepEqual(prepare(oldSaved.journal,1),{ok:false,error:'INVALID_REQUEST'});
  assert.equal(prepare(oldSaved.journal).request.opponentTacticsVersion,undefined);
});

test('both computer clubs adapt across actual committed fixtures',()=>{
  let journal=empty,aiSides=0;
  const mentalities=new Set();
  for(let n=0;n<40;n++){
    const proposal=prepare(journal,n===0?1:undefined);
    assert.ok(proposal?.ok,'fixture '+n);
    const pm=proposal.request.prematch;
    for(const plan of [pm.homeTactics,pm.awayTactics]){
      if(plan.clubId===career.selectedClubId)continue;
      assert.equal(plan.schemaVersion,2);
      mentalities.add(plan.mentality);aiSides++;
    }
    const result=applyM1V188LeagueMatch(career,journal,proposal.request);
    assert.ok(result.ok,'commit '+n);
    journal=result.journal;
  }
  assert.ok(aiSides>40&&mentalities.size>1);
  const reloaded=createInitialCareer(catalog,catalog.clubs[0].id,77,'m2-opponent-tactics');
  assert.equal(validateM1V188LeagueJournal(reloaded,structuredClone(journal)).ok,true);
});
