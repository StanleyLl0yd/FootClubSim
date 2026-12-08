import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog}
  from '../dist/core/synthetic.js';
import {createInitialCareer}
  from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,inspectM1V188LeagueCalendar}
  from '../dist/core/m1-v188-league-source-journal.js';
import {planM1V188NextOwnMatch,resolveM1V188CalendarPolicy}
  from '../dist/core/m1-v188-season-navigation.js';
import {generateDoubleRoundRobin} from '../dist/core/fixtures.js';

const catalog=createSyntheticRplScaleCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[1].id,42,
  'next-own-fixture-control');
const start=startM1V188LeagueJournal(career);
if(!start.ok)throw Error(start.error);

test('navigation never simulates the next managed fixture',()=>{
  const plan=planM1V188NextOwnMatch(career,start.journal);
  assert.ok(plan);
  assert.equal(plan.targetRevision,1);
  assert.equal(plan.automaticMatches,1);
  let current=start.journal;
  for(let i=0;i<plan.automaticMatches;i++){
    const ready=prepareM1V188LeagueMatch(career,current);
    assert.equal(ready?.ok,true);
    assert.equal(ready.selectedClubFixture,false);
    const saved=applyM1V188LeagueMatch(career,current,ready.request);
    assert.equal(saved.ok,true);
    current=saved.journal;
  }
  assert.equal(current.revision,plan.targetRevision);
  const waiting=planM1V188NextOwnMatch(career,current);
  assert.equal(waiting.automaticMatches,0);
  assert.equal(waiting.fixtureId,plan.fixtureId);
  const next=prepareM1V188LeagueMatch(career,current);
  assert.equal(next?.ok,true);
  assert.equal(next.selectedClubFixture,true);
});

test('navigation rejects mismatched career and invalid revision',()=>{
  assert.equal(planM1V188NextOwnMatch(
    {...career,careerId:'alien'},start.journal),null);
  assert.equal(planM1V188NextOwnMatch(
    {...career,selectedClubId:'alien'},start.journal),null);
  assert.equal(planM1V188NextOwnMatch(
    career,{...start.journal,revision:1}),null);
});

test('after last managed match, finish every remaining opponent fixture',()=>{
  const another=createInitialCareer(catalog,catalog.clubs[0].id,42,
    'season-tail-automatic');
  const first=startM1V188LeagueJournal(another);
  assert.equal(first.ok,true);
  const fixtures=generateDoubleRoundRobin(catalog.clubs.map(c=>c.id))
    .flatMap(round=>round.fixtures);
  const lastOwn=fixtures.findLastIndex(f=>f.homeClubId===another.selectedClubId||
    f.awayClubId===another.selectedClubId);
  assert.ok(lastOwn<239);
  const afterOwn={...first.journal,revision:lastOwn+1,
    entries:Array.from({length:lastOwn+1},()=>null)};
  const tail=planM1V188NextOwnMatch(another,afterOwn);
  assert.equal(tail?.targetRevision,240);
  assert.equal(tail?.fixtureId,null);
  assert.equal(tail?.automaticMatches,239-lastOwn);
});

test('loaded calendar takes precedence over current render defaults',()=>{
  assert.equal(resolveM1V188CalendarPolicy(null,2),2);
  assert.equal(resolveM1V188CalendarPolicy(start.journal,undefined),undefined);
  assert.equal(resolveM1V188CalendarPolicy(start.journal,2),2);
  for(const version of [undefined,2]){
    const ready=prepareM1V188LeagueMatch(career,start.journal,
      [],undefined,undefined,undefined,undefined,[],version);
    assert.ok(ready?.ok);
    const saved=applyM1V188LeagueMatch(career,start.journal,ready.request);
    assert.ok(saved.ok);
    const chosen=resolveM1V188CalendarPolicy(saved.journal,2);
    assert.equal(chosen,version);
    const inspected=inspectM1V188LeagueCalendar(career,undefined,chosen);
    assert.ok(inspected.ok);
    assert.equal(inspected.fixtures[0].id,ready.fixture.id);
    const next=prepareM1V188LeagueMatch(career,saved.journal);
    assert.ok(next?.ok);
    assert.equal(inspected.fixtures[1].id,next.fixture.id);
    const plan=planM1V188NextOwnMatch(career,saved.journal,2);
    assert.ok(plan);
    assert.equal(inspected.fixtures[plan.targetRevision].id,plan.fixtureId);
  }
});
