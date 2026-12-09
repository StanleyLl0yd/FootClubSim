import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog} from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,inspectM1V188LeagueCalendar}
  from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM2PlayableStandings,m2StandingZone} from '../dist/core/m2-playable-standings.js';

const catalog=createSyntheticRplScaleCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[0].id,15,'m2-table');
const zero=startM1V188LeagueJournal(career);
assert.ok(zero.ok);
const calendar=inspectM1V188LeagueCalendar(career);
assert.ok(calendar.ok);
const fixtures=calendar.fixtures;

test('opening table shows shared places instead of fabricated prior ranks',()=>{
  const rows=deriveM2PlayableStandings(career,fixtures,zero.journal);
  assert.equal(rows?.length,16);
  assert.ok(rows.every(row=>row.position===1&&row.positionEnd===16&&
    row.zone==='undetermined'&&row.points===0&&
    row.disciplinaryPoints===0&&row.unresolved==='MISSING_PREVIOUS_SEASON'));
});

test('Article 18 table projects a real committed fixture and source cards',()=>{
  const prepared=prepareM1V188LeagueMatch(career,zero.journal);
  assert.ok(prepared?.ok);
  const saved=applyM1V188LeagueMatch(career,zero.journal,prepared.request);
  assert.ok(saved.ok);
  const before=JSON.stringify(saved.journal);
  const rows=deriveM2PlayableStandings(career,fixtures,saved.journal);
  assert.equal(rows?.length,16);
  assert.equal(rows.reduce((n,row)=>n+row.played,0),2);
  assert.equal(rows.reduce((n,row)=>n+row.goalsFor,0),
    rows.reduce((n,row)=>n+row.goalsAgainst,0));
  assert.ok(rows.every(row=>row.points===row.won*3+row.drawn));
  assert.equal(JSON.stringify(saved.journal),before);
  assert.equal(deriveM2PlayableStandings(career,fixtures,
    {...saved.journal,careerId:'other'}),null);
  const bad=structuredClone(saved.journal);
  bad.entries[0].fixtureId='foreign-fixture';
  assert.equal(deriveM2PlayableStandings(career,fixtures,bad),null);
});

test('second yellow dismissal totals three; separate direct red totals three',()=>{
  // Projection fixture: the owning storage boundary validates the full
  // source before this read-only reduction. No fake journal is committed.
  const fixture=fixtures[0];
  const home=catalog.clubs.find(c=>c.id===fixture.homeClubId);
  const away=catalog.clubs.find(c=>c.id===fixture.awayClubId);
  const card=(teamId,playerId,effect)=>({type:'source',source:{
    type:'physical-transition',source:{type:'availability',
      source:{entry:{effect,action:{teamId,playerId}}}},
  }});
  const journal={...zero.journal,revision:1,entries:[{
    fixtureId:fixture.id,round:fixture.round,
    result:{report:{home:{goals:0},away:{goals:0}},events:[
      card(home.id,home.registeredPlayerIds[0],'yellow'),
      card(home.id,home.registeredPlayerIds[0],'second-yellow-red'),
      card(home.id,home.registeredPlayerIds[1],'yellow'),
      card(away.id,away.registeredPlayerIds[0],'straight-red'),
    ]},
  }]};
  const rows=deriveM2PlayableStandings(career,fixtures,journal);
  assert.equal(rows.find(row=>row.clubId===home.id).disciplinaryPoints,4);
  assert.equal(rows.find(row=>row.clubId===away.id).disciplinaryPoints,3);
  assert.ok(rows.find(row=>row.clubId===away.id).position<
    rows.find(row=>row.clubId===home.id).position);
  const bad=structuredClone(journal);
  bad.entries[0].result.events.shift();
  assert.equal(deriveM2PlayableStandings(career,fixtures,bad),null);
});

test('Article 4.5 zones classify complete occupied intervals without fictional relegation decisions',()=>{
  assert.equal(m2StandingZone(1,12),'outside');
  assert.equal(m2StandingZone(13,14),'playoff');
  assert.equal(m2StandingZone(15,16),'relegation');
  for(const [first,last] of [[12,13],[14,15],[1,16],[11,15],[0,2],[16,17],[15,14],[1.5,2]])
    assert.equal(m2StandingZone(first,last),'undetermined');
});
