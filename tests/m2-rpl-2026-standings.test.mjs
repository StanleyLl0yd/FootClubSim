import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDoubleRoundRobin} from '../dist/core/fixtures.js';
import {deriveM2Rpl2026ResearchStandings as rank}
  from '../dist/core/m2-rpl-2026-standings.js';

const ids=Array.from({length:16},(_,i)=>'club-'+String(i+1).padStart(2,'0'));
const [A,B,C,D,E]=ids;
const fixture=(id,home,away,hg,ag)=>({
  fixtureId:id,homeClubId:home,awayClubId:away,homeGoals:hg,awayGoals:ag,
});
const blankCards=()=>Object.fromEntries(ids.map(id=>[id,0]));

test('empty current table keeps unknown rank unresolved, never ID tie-break',()=>{
  const got=rank({phase:'current',clubIds:ids,played:[]});
  assert.equal(got.ok,true);
  if(!got.ok)return;
  assert.equal(got.resolved,false);
  assert.deepEqual(got.tiers,[{
    position:1,clubIds:[...ids],unresolved:'MISSING_DISCIPLINE',
  }]);
  assert.equal(got.status,'ARTICLE_18_RESEARCH_ONLY_NOT_OFFICIAL');
});

test('Article 18 head-to-head beats better overall goal difference',()=>{
  const played=[
    fixture('a',A,B,1,0), // A and B have 3 points each, A wins H2H
    fixture('b',B,C,4,0), // B has a far better overall GD
    fixture('c',D,A,1,0),
    fixture('d',D,E,1,0), // D is alone above A/B
  ];
  const got=rank({phase:'current',clubIds:ids,played});
  assert.equal(got.ok,true);
  if(!got.ok)return;
  const tierA=got.tiers.find(t=>t.clubIds.includes(A));
  const tierB=got.tiers.find(t=>t.clubIds.includes(B));
  assert.equal(tierA?.position,2);
  assert.equal(tierB?.position,3);
  assert.equal(tierA?.unresolved,null);
  assert.equal(tierB?.unresolved,null);
  const rowA=got.rows.find(r=>r.clubId===A);
  const rowB=got.rows.find(r=>r.clubId===B);
  assert.equal(rowA?.points,rowB?.points);
  assert.ok(rowB.goalDifference>rowA.goalDifference);
});

test('Article 18 current table uses prior season only after discipline',()=>{
  const prior=Object.fromEntries(ids.map((id,i)=>[id,16-i]));
  const got=rank({phase:'current',clubIds:ids,played:[],
    disciplinaryPoints:blankCards(),previousSeasonPositions:prior});
  assert.equal(got.ok,true);
  if(!got.ok)return;
  assert.equal(got.resolved,true);
  assert.equal(got.tiers.length,16);
  assert.deepEqual(got.tiers[0],{position:1,clubIds:[ids[15]],
    unresolved:null});
});

test('final table requires full 240 ordered home/away fixtures',()=>{
  const fixtures=generateDoubleRoundRobin(ids).flatMap(r=>r.fixtures);
  const played=fixtures.map(f=>fixture(f.id,f.homeClubId,f.awayClubId,0,0));
  const incomplete=rank({phase:'final',clubIds:ids,played:played.slice(1)});
  assert.deepEqual(incomplete,{ok:false,error:'INCOMPLETE_FINAL_CALENDAR'});
  const got=rank({phase:'final',clubIds:ids,played,
    disciplinaryPoints:blankCards()});
  assert.equal(got.ok,true);
  if(!got.ok)return;
  assert.equal(got.resolved,false);
  assert.deepEqual(got.tiers,[{position:1,clubIds:[...ids],
    unresolved:'EXTRA_MATCH_REQUIRED'}]);
  assert.ok(got.rows.every(r=>r.played===30&&r.points===30));
});

test('missing discipline never promoted to zero and input stays immutable',()=>{
  const played=[fixture('x',A,B,0,0)];
  const snapshot=JSON.stringify(played);
  const got=rank({phase:'current',clubIds:ids,played,
    previousSeasonPositions:Object.fromEntries(ids.map((id,i)=>[id,i+1]))});
  assert.equal(got.ok,true);
  if(got.ok)assert.equal(got.tiers.find(t=>t.clubIds.includes(A))?.unresolved,
    'MISSING_DISCIPLINE');
  assert.equal(JSON.stringify(played),snapshot);
  assert.deepEqual(rank({phase:'current',clubIds:ids,played:[...played,...played]}),
    {ok:false,error:'DUPLICATE_FIXTURE'});
  assert.deepEqual(rank({phase:'current',clubIds:ids,played:[
    fixture('bad',A,'not-in-league',0,0)]}),
    {ok:false,error:'INVALID_INPUT'});
  assert.deepEqual(rank({phase:'current',clubIds:ids,played,
    disciplinaryPoints:{[A]:0}}),
    {ok:false,error:'INVALID_INPUT'});
});

test('phase must be a primitive valid enum, never coerced',()=>{
  for(const phase of [['final'],['current'],null,42,
    {toString:'final',valueOf:null}]){
    assert.deepEqual(rank({phase,clubIds:ids,played:[]}),
      {ok:false,error:'INVALID_INPUT'});
  }
});

test('standings rejects sparse arrays and accessor-backed claims without reading them',()=>{
  const sparse=[...ids];
  delete sparse[0];
  const invalid={ok:false,error:'INVALID_INPUT'};
  assert.deepEqual(rank({phase:'current',clubIds:sparse,played:[]}),invalid);
  assert.deepEqual(rank({phase:'current',clubIds:ids,played:Array(1)}),invalid);
  let accessed=false;
  const row=fixture('x',A,B,0,0);
  Object.defineProperty(row,'homeGoals',{enumerable:true,get(){accessed=true;return 0;}});
  assert.deepEqual(rank({phase:'current',clubIds:ids,played:[row]}),invalid);
  const discipline=blankCards();
  Object.defineProperty(discipline,A,{enumerable:true,get(){accessed=true;return 0;}});
  assert.deepEqual(rank({phase:'current',clubIds:ids,played:[],
    disciplinaryPoints:discipline}),invalid);
  const input={phase:'current',clubIds:ids,played:[]};
  Object.defineProperty(input,'played',{enumerable:true,get(){accessed=true;return [];}});
  assert.deepEqual(rank(input),invalid);
  assert.equal(accessed,false);
});

test('unsupported administrative standings claims cannot be silently ignored',()=>{
  const base={phase:'current',clubIds:ids,played:[fixture('x',A,B,1,0)]};
  const invalid={ok:false,error:'INVALID_INPUT'};
  assert.equal(rank(base).ok,true);
  for(const extra of [
    {pointDeductions:{[A]:3}},
    {administrativeResults:[]},
    {annulledFixtureIds:['x']},
    {effectiveDate:'2026-10-14'},
    {unknown:undefined},
  ]){
    assert.deepEqual(rank({...base,...extra}),invalid);
  }
  let read=false;
  const accessor={...base};
  Object.defineProperty(accessor,'pointDeductions',{
    enumerable:true,get(){read=true;return {[A]:3};},
  });
  assert.deepEqual(rank(accessor),invalid);
  assert.equal(read,false);
  assert.equal(rank({...base,disciplinaryPoints:blankCards(),
    previousSeasonPositions:Object.fromEntries(ids.map((id,i)=>[id,i+1]))}).ok,true);
});

test('Article 22 standard one-team defeats correct totals without changing played results',()=>{
  const played=[
    fixture('a',A,B,2,1), // home awarded defeat: 0:3
    fixture('b',B,C,1,1), // away awarded defeat: 3:0
    fixture('c',C,D,1,5), // larger actual losing margin retained
    fixture('d',D,E,4,1), // equal losing margin becomes standard 3:0
  ];
  const awards=[
    {decisionId:'ruling-1',fixtureId:'a',losingClubId:A},
    {decisionId:'ruling-2',fixtureId:'b',losingClubId:C},
    {decisionId:'ruling-3',fixtureId:'c',losingClubId:C},
    {decisionId:'ruling-4',fixtureId:'d',losingClubId:E},
  ];
  const input={phase:'current',clubIds:ids,played,disciplinaryPoints:blankCards()};
  input.disciplinaryPoints[C]=7;
  const before=JSON.stringify({input,awards});
  const result=rank(input,awards);
  const expected=rank({...input,played:[
    fixture('a',A,B,0,3),fixture('b',B,C,3,0),
    fixture('c',C,D,1,5),fixture('d',D,E,3,0),
  ]});
  assert.equal(result.ok,true);
  assert.deepEqual(result,expected);
  assert.equal(result.rows.find(row=>row.clubId===B).points,6);
  assert.equal(result.rows.find(row=>row.clubId===B).awayGoals,3);
  assert.equal(result.rows.find(row=>row.clubId===C).goalsFor,1);
  assert.equal(JSON.stringify({input,awards}),before);
  assert.deepEqual(rank(input,awards),result);
  assert.notDeepEqual(rank(input),result);
});

test('Article 22 corrected result controls head-to-head ordering in current and final tables',()=>{
  const played=[
    fixture('a',A,B,4,0),
    fixture('b',B,C,1,0),
    fixture('c',D,A,0,1),
  ];
  const awards=[{decisionId:'ruling-1',fixtureId:'a',losingClubId:A}];
  const current={phase:'current',clubIds:ids,played};
  const corrected=rank(current,awards);
  assert.deepEqual(corrected,rank({...current,played:[
    fixture('a',A,B,0,3),...played.slice(1),
  ]}));
  // A and B finish level on points after the correction in this fixture set.
  const balanced={...current,played:[played[0],played[2]]};
  const ranked=rank(balanced,awards);
  assert.equal(ranked.rows.find(row=>row.clubId===A).points,3);
  assert.equal(ranked.rows.find(row=>row.clubId===B).points,3);
  assert.equal(ranked.tiers.find(tier=>tier.clubIds.includes(B)).position,1);
  assert.equal(ranked.tiers.find(tier=>tier.clubIds.includes(A)).position,2);
  const calendar=generateDoubleRoundRobin(ids).flatMap(r=>r.fixtures);
  const all=calendar.map(f=>fixture(f.id,f.homeClubId,f.awayClubId,0,0));
  const target=all[0];
  const final={phase:'final',clubIds:ids,played:all,disciplinaryPoints:blankCards()};
  const decision={decisionId:'final-ruling',fixtureId:target.fixtureId,losingClubId:target.awayClubId};
  assert.deepEqual(rank(final,[decision]),rank({...final,played:[
    {...target,homeGoals:3,awayGoals:0},...all.slice(1),
  ]}));
});

test('Article 22 only admits explicit effective standard single-team claims for played fixtures',()=>{
  const input={phase:'current',clubIds:ids,played:[fixture('x',A,B,0,0),fixture('y',B,C,0,0)]};
  const award={decisionId:'ruling-1',fixtureId:'x',losingClubId:A};
  const invalid={ok:false,error:'INVALID_INPUT'};
  assert.equal(rank(input,[award]).ok,true);
  for(const bad of [
    null,{},Array(1),[award,award],[award,{...award,decisionId:'ruling-2',losingClubId:B}],
    [award,{...award,fixtureId:'y',losingClubId:B}],
    [{...award,fixtureId:'future'}],[{...award,losingClubId:C}],
    [{...award,decisionId:''}],[{...award,effective:false}],
    [{...award,score:'0:5'}],[{...award,losingClubId:'both'}],
  ])assert.deepEqual(rank(input,bad),invalid);
  let accessed=false;
  const accessor={...award};
  Object.defineProperty(accessor,'decisionId',{
    enumerable:true,get(){accessed=true;return 'ruling-1';},
  });
  assert.deepEqual(rank(input,[accessor]),invalid);
  assert.equal(accessed,false);
  assert.deepEqual(rank({...input,administrativeResults:[award]}),invalid);
});
