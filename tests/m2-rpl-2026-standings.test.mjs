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


const finalInput=()=>({phase:'final',clubIds:ids,
  played:generateDoubleRoundRobin(ids).flatMap(r=>r.fixtures).map(f=>
    fixture(f.id,f.homeClubId,f.awayClubId,0,0)),
  disciplinaryPoints:blankCards()});
const deduction=(decisionId,clubId,points)=>({decisionId,
  targetCompetitionId:'liga-preview',targetSeasonId:'2026-27',clubId,points});
const scope=decisions=>({competitionId:'liga-preview',seasonId:'2026-27',
  tableStatus:'before-approval',decisions});

test('Article 23 deductions adjust only final net points and ranking, preserving sporting totals',()=>{
  const input=finalInput();
  const claims=scope([deduction('kdk-1',A,3),deduction('kdk-2',A,2),
    deduction('kdk-3',B,31)]);
  const before=JSON.stringify({input,claims});
  const base=rank(input);
  const got=rank(input,[],claims);
  assert.ok(base.ok&&got.ok);
  for(const row of got.rows){
    const original=base.rows.find(r=>r.clubId===row.clubId);
    const expected=row.clubId===A?5:row.clubId===B?31:0;
    assert.equal(row.points,original.points-expected);
    if(expected)assert.equal(row.deductedPoints,expected);
    else assert.equal(Object.hasOwn(row,'deductedPoints'),false);
    const {points,deductedPoints,...sporting}=row;
    const {points:earned,...originalSporting}=original;
    assert.deepEqual(sporting,originalSporting);
  }
  assert.equal(got.rows.find(row=>row.clubId===B).points,-1);
  assert.equal(got.tiers.find(tier=>tier.clubIds.includes(A)).position,15);
  assert.equal(got.tiers.find(tier=>tier.clubIds.includes(B)).position,16);
  assert.deepEqual(rank(input,[],claims),got);
  assert.equal(JSON.stringify({input,claims}),before);
});
test('Article 23 rejects current, post-approval, wrong-season and malformed deduction inputs',()=>{
  const input=finalInput(),valid=deduction('kdk-1',A,3);
  const invalid={ok:false,error:'INVALID_INPUT'};
  assert.deepEqual(rank({...input,phase:'current'},[],scope([valid])),invalid);
  assert.deepEqual(rank({...input,played:input.played.slice(1)},[],scope([valid])),
    {ok:false,error:'INCOMPLETE_FINAL_CALENDAR'});
  for(const bad of [
    null,[],{},scope(Array(1)),{...scope([valid]),tableStatus:'approved'},
    {...scope([valid]),competitionId:'other'}, {...scope([valid]),seasonId:'2027-28'},
    scope([valid,valid]),scope([{...valid,clubId:'unknown'}]),
    scope([{...valid,points:0}]),scope([{...valid,points:-1}]),
    scope([{...valid,points:1.5}]),scope([{...valid,points:Infinity}]),
    scope([{...valid,points:Number.MAX_SAFE_INTEGER+1}]),
    scope([deduction('kdk-a',A,Number.MAX_SAFE_INTEGER),deduction('kdk-b',A,1)]),
    scope([{...valid,effective:false}]),scope([{...valid,targetSeasonId:'2027-28'}]),
  ])assert.deepEqual(rank(input,[],bad),invalid);
  const fixture=input.played[0];
  const award={decisionId:valid.decisionId,fixtureId:fixture.fixtureId,losingClubId:fixture.homeClubId};
  assert.deepEqual(rank(input,[award],scope([valid])),invalid);
  let accessed=false;
  const getter={...valid};
  Object.defineProperty(getter,'points',{enumerable:true,get(){accessed=true;return 3;}});
  assert.deepEqual(rank(input,[],scope([getter])),invalid);
  assert.equal(accessed,false);
  assert.deepEqual(rank(input,[],scope([])),rank(input));
});
test('Article 23 net points regroup teams before existing head-to-head tie-breaks',()=>{
  const input=finalInput();
  // A beats B twice; a six-point deduction ties their net points.
  // A retains head-to-head precedence, while a seven-point deduction reverses it.
  input.played=input.played.map(f=>f.homeClubId===A&&f.awayClubId===B?
    {...f,homeGoals:1}:f.homeClubId===B&&f.awayClubId===A?
      {...f,awayGoals:1}:f);
  const base=rank(input);
  const tied=rank(input,[],scope([deduction('kdk-tie',A,6)]));
  assert.ok(base.ok&&tied.ok);
  assert.equal(base.rows.find(r=>r.clubId===A).points,34);
  assert.equal(base.rows.find(r=>r.clubId===B).points,28);
  assert.equal(tied.rows.find(r=>r.clubId===A).points,28);
  assert.equal(tied.tiers.find(t=>t.clubIds.includes(A)).position,15);
  assert.equal(tied.tiers.find(t=>t.clubIds.includes(B)).position,16);
  const lower=rank(input,[],scope([deduction('kdk-lower',A,7)]));
  assert.equal(lower.tiers.find(t=>t.clubIds.includes(A)).position,16);
  assert.equal(lower.tiers.find(t=>t.clubIds.includes(B)).position,15);
});

test('Article 22 alternate regulation-bound score uses its own margin in the table and H2H',()=>{
  const played=[fixture('a',A,B,2,1),fixture('b',B,C,1,5),
    fixture('c',D,A,2,0),fixture('d',D,E,4,1)];
  const input={phase:'current',clubIds:ids,played,disciplinaryPoints:blankCards()};
  const alternate=(id,fixtureId,losingClubId,goalsFor,goalsAgainst)=>({
    decisionId:id,fixtureId,losingClubId,regulationRef:'verified-rule-fixture',
    awardedScore:{goalsFor,goalsAgainst},
  });
  const decisions=[alternate('alt-1','a',A,1,5),
    alternate('alt-2','b',B,0,2),alternate('alt-3','c',A,1,3),
    alternate('alt-4','d',E,0,4)];
  const before=JSON.stringify({input,decisions});
  const expected=rank({...input,played:[
    fixture('a',A,B,1,5),played[1],fixture('c',D,A,3,1),fixture('d',D,E,4,0),
  ]});
  assert.ok(expected.ok);
  assert.deepEqual(rank(input,decisions),expected);
  assert.equal(JSON.stringify({input,decisions}),before);
  const current={phase:'current',clubIds:ids,played:[fixture('x',A,B,4,0),fixture('y',D,A,0,1)]};
  const corrected=rank(current,[alternate('alt-h2h','x',A,0,2)]);
  assert.ok(corrected.ok);
  assert.equal(corrected.tiers.find(t=>t.clubIds.includes(B)).position,1);
  assert.equal(corrected.tiers.find(t=>t.clubIds.includes(A)).position,2);
});

test('Article 22 rejects alternate scores without explicit regulation reference or strict loss',()=>{
  const input={phase:'current',clubIds:ids,played:[fixture('x',A,B,0,0)]};
  const claim={decisionId:'alt',fixtureId:'x',losingClubId:A,regulationRef:'verified-rule',
    awardedScore:{goalsFor:1,goalsAgainst:2}};
  const invalid={ok:false,error:'INVALID_INPUT'};
  assert.equal(rank(input,[claim]).ok,true);
  const {regulationRef,...noRef}=claim;
  const {awardedScore,...noScore}=claim;
  for(const bad of [noRef,noScore,{...claim,regulationRef:''},
    {...claim,awardedScore:{goalsFor:2,goalsAgainst:2}},
    {...claim,awardedScore:{goalsFor:3,goalsAgainst:1}},
    {...claim,awardedScore:{goalsFor:-1,goalsAgainst:2}},
    {...claim,awardedScore:{goalsFor:0,goalsAgainst:100}},
    {...claim,awardedScore:{goalsFor:1.5,goalsAgainst:3}},
    {...claim,awardedScore:{goalsFor:0,goalsAgainst:3,extra:true}},
    {...claim,losingClubId:'both'}])
    assert.deepEqual(rank(input,[bad]),invalid);
  let accessed=false;
  const hostile={...claim,awardedScore:{goalsAgainst:3}};
  Object.defineProperty(hostile.awardedScore,'goalsFor',{enumerable:true,get(){accessed=true;return 0;}});
  assert.deepEqual(rank(input,[hostile]),invalid);
  assert.equal(accessed,false);
});

const doubleDefeat=(decisionId,fixtureId,losingClubIds)=>({decisionId,fixtureId,losingClubIds});
test('Article 22 double defeat counts two losses, not a draw or a fabricated winner',()=>{
  const input={phase:'current',clubIds:ids,played:[fixture('x',A,B,1,1)],
    disciplinaryPoints:blankCards()};
  input.disciplinaryPoints[A]=2;
  const claims=[doubleDefeat('double','x',[A,B])];
  const before=JSON.stringify({input,claims});
  const got=rank(input,claims);
  assert.ok(got.ok);
  for(const clubId of [A,B]){
    const row=got.rows.find(r=>r.clubId===clubId);
    assert.deepEqual(row,{clubId,played:1,wins:0,draws:0,losses:1,
      goalsFor:0,goalsAgainst:3,goalDifference:-3,points:0,awayWins:0,awayGoals:0});
  }
  assert.deepEqual(rank(input,[doubleDefeat('double','x',[B,A])]),got);
  assert.equal(JSON.stringify({input,claims}),before);
});
test('Article 22 double defeat retains larger actual losing margin separately and in head-to-head',()=>{
  const input={phase:'current',clubIds:ids,played:[fixture('x',A,B,6,1)]};
  const got=rank(input,[doubleDefeat('double','x',[A,B])]);
  assert.ok(got.ok);
  assert.equal(got.rows.find(r=>r.clubId===A).goalsAgainst,3);
  assert.equal(got.rows.find(r=>r.clubId===B).goalsFor,1);
  assert.equal(got.rows.find(r=>r.clubId===B).goalsAgainst,6);
  assert.equal(got.rows.find(r=>r.clubId===B).awayGoals,1);
  assert.equal(got.rows.find(r=>r.clubId===B).awayWins,0);
  // Only A/B are tied at three points; H2H administrative difference
  // takes precedence over B's much better overall difference.
  const contested={phase:'current',clubIds:ids,played:[
    fixture('x',A,B,6,1),fixture('y',A,C,1,0),fixture('z',B,D,9,0),
  ]};
  const corrected=rank(contested,[doubleDefeat('double','x',[A,B])]);
  assert.ok(corrected.ok);
  assert.equal(corrected.tiers.find(t=>t.clubIds.includes(A)).position,1);
  assert.equal(corrected.tiers.find(t=>t.clubIds.includes(B)).position,2);
});
test('Article 22 double defeat remains a single counted fixture in a complete final table',()=>{
  const input=finalInput(),f=input.played[0];
  const got=rank(input,[doubleDefeat('double',f.fixtureId,[f.homeClubId,f.awayClubId])]);
  assert.ok(got.ok);
  assert.equal(got.rows.reduce((n,r)=>n+r.played,0),480);
  for(const clubId of [f.homeClubId,f.awayClubId]){
    const row=got.rows.find(r=>r.clubId===clubId);
    assert.equal(row.played,30);assert.equal(row.points,29);
    assert.equal(row.draws,29);assert.equal(row.losses,1);
  }
});
test('Article 22 double defeat rejects malformed, unrelated, duplicate or conflicting decisions',()=>{
  const input={phase:'current',clubIds:ids,played:[fixture('x',A,B,0,0)]};
  const claim=doubleDefeat('double','x',[A,B]),invalid={ok:false,error:'INVALID_INPUT'};
  for(const bad of [[doubleDefeat('double','x',[A,A])],[doubleDefeat('double','x',[A,C])],
    [doubleDefeat('double','x',[A])],[doubleDefeat('double','x',[A,B,C])],
    [doubleDefeat('double','x',Array(2))],[doubleDefeat('double','future',[A,B])],
    [claim,claim],[claim,{decisionId:'single',fixtureId:'x',losingClubId:A}],
    [{...claim,losingClubId:A}],[{...claim,awardedScore:{goalsFor:0,goalsAgainst:2}}]])
    assert.deepEqual(rank(input,bad),invalid);
  let accessed=false;
  const getter={...claim};
  Object.defineProperty(getter,'losingClubIds',{enumerable:true,get(){accessed=true;return [A,B];}});
  assert.deepEqual(rank(input,[getter]),invalid);assert.equal(accessed,false);
});
