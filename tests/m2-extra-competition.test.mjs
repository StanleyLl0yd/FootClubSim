import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveM2ExtraCompetitionPlan,deriveM2ExtraCompetitionPlacements,applyM2ExtraCompetitionPlacements}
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
