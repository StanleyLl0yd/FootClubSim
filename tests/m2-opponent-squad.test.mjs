import test from 'node:test';
import assert from 'node:assert/strict';
import {createLigaPrikolovFullPersonnelCatalog,
  createLigaPrikolovTwoClubCatalog} from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {deriveM2OpponentSquad} from '../dist/core/m2-opponent-squad.js';
import {readM2LeagueRegistration} from '../dist/core/m2-league-personnel.js';

const full=createLigaPrikolovFullPersonnelCatalog();
const old=createLigaPrikolovTwoClubCatalog(),clubId='lp-vagon';
const club=full.clubs.find(c=>c.id===clubId);
const [keeper,...rest]=club.registeredPlayerIds;
const scorer=rest.find(id=>full.players.find(p=>p.id===id).primaryPosition==='ST');

test('opponent scout shows exact registered squad, biography, restrictions and committed goals',()=>{
  const before=JSON.stringify(full);
  const rows=deriveM2OpponentSquad(full,clubId,new Set([keeper]),[
    {clubId,playerId:scorer,goals:4,penaltyGoals:1},
    {clubId:'lp-nadir',playerId:'lp-person-0021',goals:8,penaltyGoals:2},
  ]);
  assert.equal(rows.length,26);
  assert.deepEqual(rows.map(p=>p.playerId),club.registeredPlayerIds);
  const bio=new Map(readM2LeagueRegistration(full,clubId).biographies.map(b=>[b.personId,b]));
  for(const row of rows){
    const p=full.players.find(p=>p.id===row.playerId);
    assert.equal(row.name,p.displayName);assert.equal(row.position,p.primaryPosition);
    assert.equal(row.foreign,p.foreignerForCompetition);
    assert.equal(row.age,bio.get(p.id).ageAtSnapshot);
    assert.equal(row.nationality,bio.get(p.id).nationalityCode);
    assert.equal(row.list,bio.get(p.id).list);
    assert.equal(row.status,p.id===keeper?'blocked':'clear');
    assert.equal(row.goals,p.id===scorer?4:0);
    assert.equal(row.skills.length,2);
    for(const s of row.skills)assert.equal(s.value,p.attributes[s.key]);
  }
  assert.deepEqual(rows[0].skills.map(s=>s.key),['reflexes','handling']);
  assert.deepEqual(rows.find(r=>r.playerId===scorer).skills.map(s=>s.key),
    ['finishing','offBallMovement']);
  assert.equal(JSON.stringify(full),before);
});

test('scouting does not invent old biographies, availability or statistics; invalid projections fail closed',()=>{
  const rows=deriveM2OpponentSquad(old,clubId,null,null);
  assert.equal(rows.length,23);
  assert.ok(rows.every(row=>row.age===null&&row.nationality===null&&row.list===null&&
    row.status==='unknown'&&row.goals===null));
  assert.equal(deriveM2OpponentSquad(full,'missing',null,[]),null);
  assert.equal(deriveM2OpponentSquad(full,clubId,new Set(['lp-person-0001']),[]),null);
  const bad={clubId,playerId:'lp-person-0001',goals:1,penaltyGoals:0};
  assert.equal(deriveM2OpponentSquad(full,clubId,null,[bad]),null);
  const row={clubId,playerId:scorer,goals:1,penaltyGoals:0};
  assert.equal(deriveM2OpponentSquad(full,clubId,null,[row,row]),null);
  const duplicate=structuredClone(full);
  duplicate.players.push(duplicate.players.find(p=>p.id===keeper));
  assert.equal(deriveM2OpponentSquad(duplicate,clubId,null,[]),null);
});
