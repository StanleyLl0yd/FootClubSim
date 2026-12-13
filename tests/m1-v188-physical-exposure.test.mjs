import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog}
  from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch}
  from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM1V188PhysicalExposure}
  from '../dist/core/m1-v188-physical-exposure.js';

import {deriveM2ClubParticipation}
  from '../dist/core/m2-club-participation.js';

const catalog=createSyntheticRplScaleCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[0].id,
  11,'v188-exposure-source');
const zero=startM1V188LeagueJournal(career);
if(!zero.ok)throw Error(zero.error);
const proposal=prepareM1V188LeagueMatch(career,zero.journal);
if(!proposal?.ok)throw Error('No source-replayed fixture');
const applied=applyM1V188LeagueMatch(career,zero.journal,
  proposal.request);
if(!applied.ok)throw Error('No source-replayed applied fixture');
const entry=applied.journal.entries[0];

test('exact source clock yields bounded two-team physical exposure',()=>{
  const original=JSON.stringify(entry);
  const first=deriveM1V188PhysicalExposure(entry);
  assert.ok(first);
  assert.equal(first.fixtureId,entry.fixtureId);
  assert.equal(first.fatigueAndConditionApplied,false);
  assert.equal(first.runningMatchSeconds,5400);
  assert.ok(first.players.length>=22);
  assert.equal(new Set(first.players.map(p=>p.playerId)).size,
    first.players.length);
  for(const side of ['home','away']){
    const id=proposal.fixture[side+'ClubId'];
    const rows=first.players.filter(p=>p.teamId===id);
    const sum=rows.reduce((n,p)=>n+p.physicalSeconds,0);
    assert.ok(rows.length>=11&&rows.length<=23);
    assert.ok(rows.every(p=>Number.isSafeInteger(p.physicalSeconds)&&
      p.physicalSeconds>=0&&p.physicalSeconds<=5400));
    assert.equal(sum,first.teamPhysicalSeconds[side]);
    assert.ok(sum>0&&sum<=59400);
  }
  assert.deepEqual(deriveM1V188PhysicalExposure(entry),first);
  assert.equal(JSON.stringify(entry),original,
    'physical projection cannot change the trusted source');
});

test('halftime substitution moves only subsequent physical seconds',()=>{
  const base=proposal.request.prematch;
  const selected=career.selectedClubId;
  const own=proposal.fixture.homeClubId===selected?
    base.homeLineup:base.awayLineup;
  const positions=new Map(catalog.players.map(p=>[p.id,p.primaryPosition]));
  let accepted=null;
  for(const outgoing of own.starters.filter(id=>positions.get(id)!=='GK')){
    for(const incoming of own.bench.filter(id=>positions.get(id)!=='GK')){
      const prepared=prepareM1V188LeagueMatch(career,zero.journal,[{
        outPlayerId:outgoing,inPlayerId:incoming,elapsedSeconds:2700,
      }]);
      if(!prepared?.ok)continue;
      const updated=applyM1V188LeagueMatch(career,zero.journal,
        prepared.request);
      if(!updated.ok)continue;
      accepted={outgoing,incoming,entry:updated.journal.entries[0]};
      break;
    }
    if(accepted)break;
  }
  assert.ok(accepted,'No legal source-replayed halftime substitution');
  const exposure=deriveM1V188PhysicalExposure(accepted.entry);
  assert.ok(exposure);
  const former=exposure.players.find(p=>p.playerId===accepted.outgoing);
  const incoming=exposure.players.find(p=>p.playerId===accepted.incoming);
  assert.ok(former&&incoming);
  assert.equal(former.started,true);
  assert.equal(incoming.started,false);
  assert.ok(former.physicalSeconds<=2700);
  assert.ok(incoming.physicalSeconds<=2700);
  assert.equal(former.presentAtFullTime,false);
  const season=deriveM2ClubParticipation(career,[proposal.fixture],[accepted.entry]);
  assert.ok(season);
  assert.deepEqual(season.get(accepted.outgoing),{appearances:1,starts:1,
    physicalSeconds:former.physicalSeconds});
  assert.deepEqual(season.get(accepted.incoming),{appearances:1,starts:0,
    physicalSeconds:incoming.physicalSeconds});
});

test('broken source event chronology cannot produce exposure',()=>{
  const forged=structuredClone(entry);
  forged.result.events[0].sequence=999;
  assert.equal(deriveM1V188PhysicalExposure(forged),null);
  const another=structuredClone(entry);
  another.source.prematch.fixture.id='wrong';
  assert.equal(deriveM1V188PhysicalExposure(another),null);
});

test('season participation totals come from the committed physical clock, not the bench list',()=>{
  const club=catalog.clubs.find(c=>c.id===career.selectedClubId);
  const empty=deriveM2ClubParticipation(career,[proposal.fixture],[]);
  assert.equal(empty.size,club.registeredPlayerIds.length);
  assert.ok([...empty.values()].every(row=>row.appearances===0&&
    row.starts===0&&row.physicalSeconds===0));
  const before=JSON.stringify(entry);
  const actual=deriveM2ClubParticipation(career,[proposal.fixture],[entry]);
  const exposure=deriveM1V188PhysicalExposure(entry);
  assert.ok(actual&&exposure);
  const played=new Map(exposure.players.filter(row=>row.teamId===club.id)
    .map(row=>[row.playerId,row]));
  assert.equal([...actual.values()].reduce((sum,row)=>sum+row.starts,0),11);
  for(const id of club.registeredPlayerIds){
    const row=played.get(id);
    assert.deepEqual(actual.get(id),{appearances:Number(Boolean(row)),
      starts:Number(row?.started??false),physicalSeconds:row?.physicalSeconds??0});
  }
  assert.ok([...actual.values()].some(row=>row.appearances===0));
  assert.equal(JSON.stringify(entry),before);
  const unrelated=catalog.clubs.find(c=>c.id!==proposal.fixture.homeClubId&&
    c.id!==proposal.fixture.awayClubId);
  const other=deriveM2ClubParticipation({...career,selectedClubId:unrelated.id},
    [proposal.fixture],[entry]);
  assert.ok([...other.values()].every(row=>row.appearances===0));
  assert.equal(deriveM2ClubParticipation(career,[{...proposal.fixture,id:'wrong'}],[entry]),null);
  const broken=structuredClone(entry);
  broken.result.events[0].sequence=999;
  assert.equal(deriveM2ClubParticipation(career,[proposal.fixture],[broken]),null);
});
