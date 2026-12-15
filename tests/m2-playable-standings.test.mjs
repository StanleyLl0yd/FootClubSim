import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog} from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {createLigaPrikolovFullPersonnelCatalog,createLigaPrikolovTwoClubCatalog}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,inspectM1V188LeagueCalendar}
  from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM2PlayableStandings,deriveM2FinalPodium,deriveM2ExtraCompetitionGroups,
  deriveM2ExtraCompetitionHoldPlan,m2StandingZone} from '../dist/core/m2-playable-standings.js';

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

test('full personnel current table uses frozen fictional prior positions only as last criterion',()=>{
  const pack=createLigaPrikolovFullPersonnelCatalog();
  const initial=createInitialCareer(pack,'lp-zelenober',42,'lp-prior-order');
  const start=startM1V188LeagueJournal(initial);
  assert.ok(start.ok);
  const calendar=inspectM1V188LeagueCalendar(initial,start.journal,2);
  assert.ok(calendar.ok);
  const order=['lp-nadir','lp-zelenober','lp-ogkm','lp-vagon','lp-patriciy',
    'lp-statika-m1','lp-izumrud','lp-spadov','lp-pacifica','lp-uprek',
    'lp-statika-m2','lp-nizon','lp-korni-zapretov','lp-orendorf',
    'lp-ognetushitel','lp-chuzhbina'];
  const before=JSON.stringify(start.journal);
  const opening=deriveM2PlayableStandings(initial,calendar.fixtures,start.journal);
  assert.deepEqual(opening.map(row=>row.clubId),order);
  assert.ok(opening.every((row,i)=>row.position===i+1&&row.positionEnd===i+1&&
    row.previousSeasonPosition===i+1&&row.unresolved===null&&row.points===0));
  assert.equal(JSON.stringify(start.journal),before);
  // This projection must not apply v4 history to an inconsistent pack.
  for(const catalog of [
    {...initial.catalog,packVersion:'3'},
    {...initial.catalog,clubs:initial.catalog.clubs.slice(0,15)},
    {...initial.catalog,clubs:[...initial.catalog.clubs.slice(0,15),initial.catalog.clubs[0]]},
    {...initial.catalog,clubs:initial.catalog.clubs.map((club,i)=>
      i===15?{...club,id:'unexpected-club'}:club)},
  ]) assert.equal(deriveM2PlayableStandings({...initial,catalog},
    calendar.fixtures,start.journal),null);
  // Read-only witness: a 0:0 draw with a caution for the better prior
  // club must rank the other club first, not apply historical priority.
  const fixture=calendar.fixtures[0];
  const betterPrior=order.indexOf(fixture.homeClubId)<order.indexOf(fixture.awayClubId)?
    fixture.homeClubId:fixture.awayClubId;
  const worsePrior=betterPrior===fixture.homeClubId?fixture.awayClubId:fixture.homeClubId;
  const playerId=initial.catalog.clubs.find(club=>club.id===betterPrior).registeredPlayerIds[0];
  const witness={...start.journal,revision:1,entries:[{
    fixtureId:fixture.id,round:fixture.round,
    result:{report:{home:{goals:0},away:{goals:0}},events:[{
      type:'source',source:{type:'physical-transition',source:{type:'availability',
        source:{entry:{effect:'yellow',action:{teamId:betterPrior,playerId}}}}},
    }]},
  }]};
  const discipline=deriveM2PlayableStandings(initial,calendar.fixtures,witness);
  assert.equal(discipline[0].clubId,worsePrior);
  assert.equal(discipline[1].clubId,betterPrior);
  assert.equal(discipline[1].disciplinaryPoints,1);
  // A real committed first match outranks any prior-season placing.
  const proposal=prepareM1V188LeagueMatch(initial,start.journal,[],undefined,5,undefined,2,[],2);
  assert.ok(proposal?.ok);
  const committed=applyM1V188LeagueMatch(initial,start.journal,proposal.request);
  assert.ok(committed.ok);
  const current=deriveM2PlayableStandings(initial,calendar.fixtures,committed.journal);
  assert.ok(current[0].points>0);
  assert.ok(current.every(row=>row.previousSeasonPosition===order.indexOf(row.clubId)+1));
  assert.equal(current.reduce((n,row)=>n+row.played,0),2);
  // Read-only projection witness, never stored as a real played match:
  // a complete all-draw final season must still require extra competition.
  const equalFinal={...start.journal,revision:240,entries:calendar.fixtures.map(f=>({
    fixtureId:f.id,round:f.round,result:{report:{home:{goals:0},away:{goals:0}},events:[]},
  }))};
  const final=deriveM2PlayableStandings(initial,calendar.fixtures,equalFinal);
  assert.ok(final.every(row=>row.position===1&&row.positionEnd===16&&
    row.unresolved==='EXTRA_MATCH_REQUIRED'&&row.previousSeasonPosition===undefined));
  const old=createInitialCareer(createLigaPrikolovTwoClubCatalog(),'lp-zelenober',42,'lp-prior-old');
  const oldStart=startM1V188LeagueJournal(old);
  assert.ok(oldStart.ok);
  const oldCalendar=inspectM1V188LeagueCalendar(old,oldStart.journal,2);
  assert.ok(oldCalendar.ok);
  const oldRows=deriveM2PlayableStandings(old,oldCalendar.fixtures,oldStart.journal);
  assert.ok(oldRows.every(row=>row.unresolved==='MISSING_PREVIOUS_SEASON'&&
    row.previousSeasonPosition===undefined));
});

test('Article 19 podium derives only resolved final places, without inventing medals for ties',()=>{
  const ids=catalog.clubs.map(c=>c.id);
  const opening=deriveM2PlayableStandings(career,fixtures,zero.journal);
  assert.equal(deriveM2FinalPodium(opening),null);
  assert.equal(deriveM2FinalPodium(null),null);
  // Read-only table witnesses; no fictional result is committed to storage.
  const finalFor=tiers=>deriveM2PlayableStandings(career,fixtures,{
    ...zero.journal,revision:240,entries:fixtures.map(f=>{
      const home=tiers[ids.indexOf(f.homeClubId)];
      const away=tiers[ids.indexOf(f.awayClubId)];
      return {fixtureId:f.id,round:f.round,result:{report:{
        home:{goals:Number(home<away)},away:{goals:Number(away<home)},
      },events:[]}};
    }),
  });
  const ordered=ids.map((_,i)=>i);
  const resolved=finalFor(ordered);
  const before=JSON.stringify(resolved);
  assert.deepEqual(deriveM2FinalPodium(resolved).map(row=>row?.clubId),ids.slice(0,3));
  assert.equal(JSON.stringify(resolved),before);
  const firstTie=finalFor(ordered.map(i=>i===1?0:i));
  assert.deepEqual(deriveM2FinalPodium(firstTie).map(row=>row?.clubId??null),[null,null,ids[2]]);
  const thirdTie=finalFor(ordered.map(i=>i===3?2:i));
  assert.deepEqual(deriveM2FinalPodium(thirdTie).map(row=>row?.clubId??null),[ids[0],ids[1],null]);
  const allTie=finalFor(ordered.map(()=>0));
  assert.deepEqual(deriveM2FinalPodium(allTie),[null,null,null]);
  assert.equal(deriveM2ExtraCompetitionGroups(opening),null);
  assert.deepEqual(deriveM2ExtraCompetitionGroups(resolved),[]);
  assert.deepEqual(deriveM2ExtraCompetitionGroups(firstTie),[
    {position:1,positionEnd:2,clubIds:ids.slice(0,2).sort()},
  ]);
  assert.deepEqual(deriveM2ExtraCompetitionGroups(thirdTie),[
    {position:3,positionEnd:4,clubIds:ids.slice(2,4).sort()},
  ]);
  assert.deepEqual(deriveM2ExtraCompetitionGroups(allTie),[
    {position:1,positionEnd:16,clubIds:[...ids].sort()},
  ]);
});

test('Article 18.6 disregards only active accumulated-caution bans and retains overlapping holds',()=>{
  const [club,other]=catalog.clubs;
  const [a,b,c,d,e]=club.registeredPlayerIds;
  const hold=(playerId,reason,remainingOwnFixtures,clubId=club.id)=>({
    clubId,playerId,reason,remainingOwnFixtures,sourceIndex:239,
    sourceFixtureId:fixtures[239].id,missedOwnFixtures:remainingOwnFixtures,
    servedOwnFixtures:0,lastBlockedFixtureId:null,
  });
  const inspection={ok:true,schemaVersion:188,journalRevision:240,
    status:'FICTIONAL_SOURCE_ONLY_EXTERNAL_KDK_UNVERIFIED',
    externalKdkAuthenticated:false,officialClearanceAuthenticated:false,holds:[
      hold(a,'four-cautions',1),hold(b,'four-cautions',1),
      hold(b,'straight-red',1),hold(c,'second-yellow',1),
      hold(c,'straight-red',1),hold(d,'fictional-injury',2),
      hold(e,'unresolved-head-trauma',null),hold(a,'straight-red',0),
      hold(other.registeredPlayerIds[0],'straight-red',1,other.id),
    ]};
  const before=JSON.stringify(inspection);
  assert.deepEqual(deriveM2ExtraCompetitionHoldPlan(inspection,club.id),{
    retainedPlayerIds:[b,c,d,e].sort(),ignoredCautionBanIds:[a,b].sort(),
  });
  assert.equal(JSON.stringify(inspection),before);
  assert.equal(deriveM2ExtraCompetitionHoldPlan({...inspection,journalRevision:239},club.id),null);
  assert.equal(deriveM2ExtraCompetitionHoldPlan(null,club.id),null);
  assert.deepEqual(deriveM2ExtraCompetitionHoldPlan({...inspection,holds:[]},club.id),{
    retainedPlayerIds:[],ignoredCautionBanIds:[],
  });
});
