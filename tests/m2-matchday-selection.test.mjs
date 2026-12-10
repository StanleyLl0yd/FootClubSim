import test from 'node:test';
import assert from 'node:assert/strict';
import {createLigaPrikolovPreviewCatalog} from '../dist/app/ligaPrikolovPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {m2MatchdayPool,m2DefaultBench} from '../dist/core/m2-matchday-selection.js';
import {deriveM1V188RememberedXI} from '../dist/core/m1-v188-manager-defaults.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch,
  validateM1V188LeagueJournal,changeM2LeagueDelegation,inspectM2StaffPrematch,
  inspectM1V188FictionalHolds} from '../dist/core/m1-v188-league-source-journal.js';
import {m2PreviewStaff} from '../dist/core/m2-staff-delegation.js';
import {createM1V188PauseDraft,recoverM1V188PauseDraft,prepareM1V188PauseContinuation}
  from '../dist/core/m1-v188-pause-draft.js';

const catalog=structuredClone(createLigaPrikolovPreviewCatalog(2026));
const club=catalog.clubs[0];
const extras=Array.from({length:3},(_,n)=>({
  ...structuredClone(catalog.players.find(p=>p.id===club.registeredPlayerIds[1])),
  id:'matchday-extra-'+n,displayName:'Резерв '+n,foreignerForCompetition:false,
}));
catalog.players.push(...extras);
club.registeredPlayerIds.push(...extras.map(p=>p.id));
catalog.packVersion='matchday-test-26';
const career=createInitialCareer(catalog,club.id,77,'m2-matchday-test');
const empty=startM1V188LeagueJournal(career).journal;
const prepare=(journal,choice)=>prepareM1V188LeagueMatch(career,journal,[],undefined,5,choice,2,[],2,3,1);
const own=proposal=>{
  const pm=proposal.request.prematch;
  return pm.fixture.homeClubId===club.id?{lineup:pm.homeLineup,tactics:pm.homeTactics}:
    {lineup:pm.awayLineup,tactics:pm.awayTactics};
};
function explicit(proposal){
  const {lineup,tactics}=own(proposal);
  const pool=m2MatchdayPool(club,lineup,new Set());
  const outside=pool.find(id=>![...lineup.starters,...lineup.bench].includes(id));
  assert.ok(outside,'Need a player outside the old shortlist');
  return {schemaVersion:2,clubId:club.id,starters:[...lineup.starters],
    bench:[outside,...lineup.bench.slice(0,10)],tactics:{...tactics,schemaVersion:2}};
}
test('expanded registered squad admits explicit bench and excludes unlisted or unavailable players',()=>{
  const base=prepare(empty);assert.ok(base?.ok&&base.selectedClubFixture);
  const choice=explicit(base),before=JSON.stringify(empty);
  const proposed=prepare(empty,choice);
  assert.ok(proposed?.ok);
  assert.deepEqual(own(proposed).lineup.bench,choice.bench);
  assert.deepEqual(own(proposed).lineup.starters,choice.starters);
  const extra=choice.bench[0];
  const keeper=id=>catalog.players.find(p=>p.id===id).primaryPosition==='GK';
  const replaced=choice.starters.find(id=>keeper(id)===keeper(extra));
  assert.ok(replaced);
  const promoted={...choice,starters:choice.starters.map(id=>id===replaced?extra:id),
    bench:choice.bench.map(id=>id===extra?replaced:id)};
  const promotedMatch=prepare(empty,promoted);
  assert.ok(promotedMatch?.ok);
  assert.deepEqual(own(promotedMatch).lineup.starters,promoted.starters);
  assert.deepEqual(own(promotedMatch).lineup.bench,promoted.bench);
  const accessor={...choice};let accessed=false;
  Object.defineProperty(accessor,'bench',{enumerable:true,get(){accessed=true;return choice.bench;}});
  assert.equal(prepare(empty,accessor).ok,false);
  assert.equal(accessed,false);
  const {bench,...legacy}=choice;
  assert.ok(prepare(empty,{...legacy,schemaVersion:1})?.ok);
  assert.equal(prepare(empty,{...legacy,schemaVersion:1,bench}).ok,false);
  for(const bad of [{...choice,bench:[...choice.bench,choice.starters[0]]},
    {...choice,bench:[...choice.bench,choice.bench[0]]},
    {...choice,bench:[...choice.bench,catalog.clubs[1].registeredPlayerIds[0]]},
    {...choice,bench:Array(13).fill(choice.bench[0])}]){
    assert.equal(prepare(empty,bad).ok,false);
  }
  assert.equal(JSON.stringify(empty),before);
  const pause=createM1V188PauseDraft(proposed,45);
  const recovered=recoverM1V188PauseDraft(career,empty,pause);
  assert.ok(recovered);
  assert.deepEqual(prepareM1V188PauseContinuation(career,empty,recovered.proposal,[],[]).request,proposed.request);
  const saved=applyM1V188LeagueMatch(career,empty,proposed.request);
  assert.ok(saved.ok);
  assert.equal(validateM1V188LeagueJournal(career,structuredClone(saved.journal)).ok,true);
  const forged=structuredClone(saved.journal);
  forged.entries[0].source.managedXI.bench.reverse();
  assert.equal(validateM1V188LeagueJournal(career,forged).ok,false);
  let journal=saved.journal;
  for(let n=0;n<16;n++){
    const next=prepare(journal);
    assert.ok(next?.ok);
    if(next.selectedClubFixture){
      const pm=next.request.prematch;
      const lineup=own(next).lineup;
      const holds=inspectM1V188FictionalHolds(career,journal);
      const blocked=new Set(holds.holds.filter(h=>h.clubId===club.id&&h.remainingOwnFixtures!==0).map(h=>h.playerId));
      const pool=m2MatchdayPool(club,lineup,blocked);
      assert.ok([...blocked].every(id=>!pool.includes(id)));
      const remembered=deriveM1V188RememberedXI(career,journal,pm,pool);
      assert.equal(remembered.schemaVersion,2);
      assert.equal(remembered.bench.length,Math.min(choice.bench.length,pool.length-11));
      assert.ok(prepare(journal,remembered)?.ok);
      if(blocked.size){
        const invalid={...remembered,bench:[...remembered.bench.slice(0,10),[...blocked][0]]};
        assert.equal(prepare(journal,invalid).ok,false);
      }
      return;
    }
    const result=applyM1V188LeagueMatch(career,journal,next.request);
    assert.ok(result.ok);journal=result.journal;
  }
  assert.fail('No next own match');
});
test('delegated tactics preserve the explicit bench; delegated lineup chooses a legal bench',()=>{
  const base=prepare(empty),choice=explicit(base);
  const [,coach,analyst]=m2PreviewStaff(career);
  const tactics=changeM2LeagueDelegation(career,empty,0,0,{lineup:null,tactics:analyst.id});
  assert.ok(tactics.ok);
  const manual=prepare(tactics.journal,choice);assert.ok(manual?.ok);
  assert.deepEqual(own(manual).lineup.bench,choice.bench);
  assert.deepEqual(inspectM2StaffPrematch(career,tactics.journal,choice,2,1),manual.request.managedXI);
  const lineup=changeM2LeagueDelegation(career,empty,0,0,{lineup:coach.id,tactics:null});
  assert.ok(lineup.ok);
  const auto=prepare(lineup.journal,choice);assert.ok(auto?.ok);
  const altered=prepare(lineup.journal,{...choice,bench:[]});
  assert.deepEqual(auto.request,altered.request,'Delegated lineup must ignore manual bench');
  assert.equal(auto.request.managedXI.schemaVersion,2);
  assert.equal(own(auto).lineup.bench.length,12);
  assert.equal(new Set([...own(auto).lineup.starters,...own(auto).lineup.bench]).size,23);
  assert.ok(applyM1V188LeagueMatch(career,lineup.journal,auto.request).ok);
});
test('automatic bench and full eligible pool are bounded, ordered and exclude duplicates',()=>{
  const base=prepare(empty),lineup=own(base).lineup;
  const blocked=new Set([extras[0].id,lineup.bench[0]]);
  const pool=m2MatchdayPool(club,lineup,blocked);
  assert.equal(pool.length,24);
  assert.ok([...blocked].every(id=>!pool.includes(id)));
  const bench=m2DefaultBench(pool,lineup.starters,[extras[1].id,extras[1].id,extras[0].id],12);
  assert.equal(bench.length,12);
  assert.equal(bench[0],extras[1].id);
  assert.ok(bench.every(id=>pool.includes(id)&&!lineup.starters.includes(id)));
  assert.equal(m2DefaultBench(pool,lineup.starters,bench,0).length,0);
});
