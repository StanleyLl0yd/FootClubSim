import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveM2ExtraCompetitionPlan,deriveM2ExtraCompetitionPlacements,applyM2ExtraCompetitionPlacements,
  deriveM2ExtraCompetitionProgress,M2_EXTRA_MAX_FIXTURES}
  from '../dist/core/m2-extra-competition.js';
import {createLigaPrikolovFullPersonnelCatalog}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,inspectM2ExtraCompetition,playM2ExtraCompetitionMatch}
  from '../dist/core/m1-v188-league-source-journal.js';

const ids=Array.from({length:16},(_,i)=>'club-'+(i+1));
const last='2027-05-24T19:00:00+03:00';
function rows(groups){
  let position=1;
  return groups.flatMap(size=>{
    const start=position;position+=size;
    return ids.slice(start-1,position-1).map(clubId=>({clubId,
      played:30,position:start,positionEnd:position-1,
      unresolved:size===1?null:'EXTRA_MATCH_REQUIRED'}));
  });
}
test('fictional organizer uses a single bounded round robin, including odd groups',()=>{
  const table=rows([2,3,11]);
  const before=JSON.stringify(table);
  const plan=deriveM2ExtraCompetitionPlan(table,last,42);
  assert.ok(plan);
  assert.equal(plan.fixtures.length,1+3+55);
  assert.deepEqual(plan,deriveM2ExtraCompetitionPlan(table,last,42));
  assert.equal(JSON.stringify(table),before);
  const pairs=new Set(),lastByClub=new Map();
  for(const fixture of plan.fixtures){
    const pair=[fixture.homeClubId,fixture.awayClubId].sort().join('/');
    assert.ok(!pairs.has(pair));pairs.add(pair);
    const group=plan.groups.find(g=>g.position===fixture.groupPosition);
    assert.ok(group.clubIds.includes(fixture.homeClubId)&&group.clubIds.includes(fixture.awayClubId));
    for(const id of [fixture.homeClubId,fixture.awayClubId]){
      const date=Date.parse(fixture.kickoff);
      assert.ok(date-(lastByClub.get(id)??Date.parse(last))>=72*3600000);
      lastByClub.set(id,date);
    }
  }
  const maximal=deriveM2ExtraCompetitionPlan(rows([16]),last,42);
  assert.equal(maximal.fixtures.length,120);
  assert.equal(Math.max(...maximal.fixtures.map(f=>f.round)),45);
  assert.equal(deriveM2ExtraCompetitionPlan(rows([16]),'2027-02-30T19:00:00+03:00',42),null);
  assert.equal(deriveM2ExtraCompetitionPlan(rows([16]),last,-1),null);
  assert.equal(deriveM2ExtraCompetitionPlan(rows([16]).map(r=>({...r,played:29})),last,42),null);
});
test('extra scores decide only extra places; a draw never assigns a winner',()=>{
  const plan=deriveM2ExtraCompetitionPlan(rows([2,...Array(14).fill(1)]),last,42);
  assert.equal(plan.fixtures.length,1);
  const f=plan.fixtures[0];
  const entry=(home,away)=>({fixtureId:f.id,round:f.round,
    result:{report:{home:{goals:home},away:{goals:away}}}});
  assert.equal(deriveM2ExtraCompetitionPlacements(plan,[]),null);
  const drawn=deriveM2ExtraCompetitionPlacements(plan,[entry(1,1)]);
  assert.deepEqual(drawn,[{position:1,positionEnd:2,clubIds:[...plan.groups[0].clubIds].sort(),points:1,unresolved:true}]);
  const winner=deriveM2ExtraCompetitionPlacements(plan,[entry(2,1)]);
  assert.equal(winner[0].clubIds[0],f.homeClubId);
  assert.equal(winner[1].clubIds[0],f.awayClubId);
  assert.equal(winner[0].position,1);
  assert.equal(winner[1].position,2);
  assert.equal(deriveM2ExtraCompetitionPlacements(plan,[{...entry(2,1),fixtureId:'alien'}]),null);
});
test('extra stage refuses an incomplete genuine career and never changes its journal',()=>{
  const catalog=createLigaPrikolovFullPersonnelCatalog();
  const initial=createInitialCareer(catalog,catalog.clubs[0].id,42,'extra-admission');
  const start=startM1V188LeagueJournal(initial);
  assert.ok(start.ok);
  const before=JSON.stringify(start.journal);
  assert.deepEqual(inspectM2ExtraCompetition(initial,start.journal),{ok:false,error:'INVALID_REGULAR_SEASON'});
  assert.deepEqual(playM2ExtraCompetitionMatch(initial,start.journal,undefined,0),{ok:false,error:'INVALID_REGULAR_SEASON'});
  assert.equal(JSON.stringify(start.journal),before);
});


test('only completed extra placements overlay the original tied rank group',()=>{
  const table=rows([2,...Array(14).fill(1)]).map(row=>({...row,points:55}));
  const plan=deriveM2ExtraCompetitionPlan(table,last,42);
  const f=plan.fixtures[0];
  const before=JSON.stringify(table);
  const placement=deriveM2ExtraCompetitionPlacements(plan,[{
    fixtureId:f.id,round:f.round,result:{report:{home:{goals:0},away:{goals:1}}},
  }]);
  assert.equal(applyM2ExtraCompetitionPlacements(table,null),table);
  const final=applyM2ExtraCompetitionPlacements(table,placement);
  assert.equal(final[0].clubId,f.awayClubId);
  assert.equal(final[0].unresolved,null);
  assert.equal(final[1].clubId,f.homeClubId);
  assert.ok(final.every(row=>row.points===55));
  assert.equal(JSON.stringify(table),before);
  assert.equal(applyM2ExtraCompetitionPlacements(table,[placement[0]]),null);
  assert.equal(applyM2ExtraCompetitionPlacements(table,[{...placement[0],clubIds:[ids[3]]},placement[1]]),null);
});


function resultFor(f,home=1,away=1){
  return {fixtureId:f.id,round:f.round,result:{report:{home:{goals:home},away:{goals:away}}}};
}
test('policy 2 schedules a new match only for unresolved clubs after a real scored phase; v1 remains final',()=>{
  const table=rows([2,2,...Array(12).fill(1)]);
  const first=deriveM2ExtraCompetitionPlan(table,last,42);
  const a=first.fixtures[0],b=first.fixtures[1];
  const played=[resultFor(a),resultFor(b,2,0)];
  const old=deriveM2ExtraCompetitionProgress(first,played,42,1);
  assert.equal(old.plan.fixtures.length,2);
  assert.equal(old.placements[0].unresolved,true);
  const repeat=deriveM2ExtraCompetitionProgress(first,played,42,2);
  assert.equal(repeat.phaseCount,2);
  assert.equal(repeat.plan.fixtures.length,3);
  assert.deepEqual(repeat.plan.fixtures.slice(0,2),first.fixtures);
  const next=repeat.plan.fixtures[2];
  assert.ok(next.id.startsWith('m2-extra-p2-'));
  assert.deepEqual([next.homeClubId,next.awayClubId].sort(),[a.homeClubId,a.awayClubId].sort());
  assert.equal(next.round,32);
  assert.ok(Date.parse(next.kickoff)-Date.parse(a.kickoff)>=72*3600000);
  assert.deepEqual(repeat.placements,old.placements);
  const final=deriveM2ExtraCompetitionProgress(first,[...played,resultFor(next,3,1)],42,2);
  assert.equal(final.plan.fixtures.length,3);
  assert.equal(final.placements.every(tier=>!tier.unresolved),true);
  assert.deepEqual(final.placements.slice(2),old.placements.slice(1));
  assert.equal(applyM2ExtraCompetitionPlacements(table,final.placements).length,16);
  assert.equal(deriveM2ExtraCompetitionProgress(first,[...played,resultFor(next)],42,1),null);
  assert.equal(deriveM2ExtraCompetitionProgress(first,[...played,resultFor(a)],42,2),null);
});
test('policy 2 bounds all-draw continuation, keeps fixtures unique and never fabricates places',()=>{
  const first=deriveM2ExtraCompetitionPlan(rows([16]),last,42);
  let entries=[];
  for(let phase=1;phase<=3;phase++){
    const progress=deriveM2ExtraCompetitionProgress(first,entries,42,2);
    assert.equal(progress.phaseCount,phase);
    assert.equal(progress.plan.fixtures.length,phase*120);
    const scheduled=progress.plan.fixtures.slice(entries.length);
    entries=[...entries,...scheduled.map(f=>resultFor(f,0,0))];
  }
  const done=deriveM2ExtraCompetitionProgress(first,entries,42,2);
  assert.equal(done.plan.fixtures.length,M2_EXTRA_MAX_FIXTURES);
  assert.equal(new Set(done.plan.fixtures.map(f=>f.id)).size,M2_EXTRA_MAX_FIXTURES);
  assert.equal(done.placements.length,1);
  assert.equal(done.placements[0].unresolved,true);
  assert.equal(deriveM2ExtraCompetitionProgress(first,[...entries,resultFor(first.fixtures[0])],42,2),null);
  const invalid=entries.slice(0,120);invalid[119]={...invalid[119],result:null};
  assert.equal(deriveM2ExtraCompetitionProgress(first,invalid,42,2),null);
});
