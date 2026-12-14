import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {createLigaPrikolovPersonnelPreviewCatalog as createPack}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {createLigaPrikolovPreviewCatalog}
  from '../dist/app/ligaPrikolovPreviewCatalog.js';
import {createInitialCareer}
  from '../dist/core/save.js';
import {importSyntheticCatalog}
  from '../dist/core/import.js';
import {validateLineup} from '../dist/core/validation.js';
import {m2PreviewStaff,readM2Delegation}
  from '../dist/core/m2-staff-delegation.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,changeM2LeagueDelegation}
  from '../dist/core/m1-v188-league-source-journal.js';
import {encodeM1V188FullCareerBackup,decodeM1V188FullCareerBackup}
  from '../dist/browser/m1-v188-full-career-backup.js';

if(!globalThis.crypto)
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const draft=JSON.parse(readFileSync(new URL('../data/drafts/nadir-personnel-v1.json',import.meta.url),'utf8'));
const legacy=createLigaPrikolovPreviewCatalog(2026);
const pack=createPack();
const club=pack.clubs.find(club=>club.id==='lp-nadir');
const players=new Map(pack.players.map(player=>[player.id,player]));
const initial=createInitialCareer(pack,club.id,42,'lp-career-nadir-personnel-test');

test('new personnel pilot preserves all 46 approved identities without rewriting the previous pack',()=>{
  assert.equal(pack.packId,'liga-prikolov-personnel-preview');
  assert.equal(pack.packVersion,'1');
  assert.equal(pack.clubs.length,16);
  assert.equal(pack.players.length,371);
  assert.deepEqual(createPack(),pack);
  assert.equal(importSyntheticCatalog(JSON.stringify(pack)).ok,true);
  assert.deepEqual(pack.clubs.filter(c=>c.id!==club.id),legacy.clubs.filter(c=>c.id!==club.id));
  const otherIds=new Set(legacy.clubs.filter(c=>c.id!==club.id).flatMap(c=>c.registeredPlayerIds));
  assert.deepEqual(pack.players.filter(p=>otherIds.has(p.id)),legacy.players.filter(p=>otherIds.has(p.id)));
  const expected=['goalkeepers','defenders','midfielders','attackers'].flatMap(key=>draft.groups[key]);
  assert.deepEqual(club.registeredPlayerIds.map(id=>({personId:id,displayName:players.get(id).displayName}))
    .sort((a,b)=>a.personId.localeCompare(b.personId)),expected);
  assert.equal(club.registeredPlayerIds.filter(id=>players.get(id).primaryPosition==='GK').length,4);
  assert.equal(club.registeredPlayerIds.filter(id=>players.get(id).foreignerForCompetition).length,11);
  const staff=m2PreviewStaff(initial);
  assert.deepEqual(staff.map(p=>({personId:p.id,displayName:p.name})),
    ['coaches','board','support'].flatMap(key=>draft.groups[key]));
  assert.equal(staff.filter(p=>p.areas.length).length,3);
  assert.equal(readM2Delegation(initial,{schemaVersion:1,revision:1,lineup:staff[0].id,tactics:null}),null);
  assert.equal(m2PreviewStaff(createInitialCareer(legacy,club.id,42,'lp-career-old-test')).length,3);
  assert.equal(new Set([...club.registeredPlayerIds,...staff.map(p=>p.id)]).size,46);
  assert.deepEqual(createLigaPrikolovPreviewCatalog(2026),legacy);
});

test('personnel pilot plays a legal delegated fixture and survives exact full-career replay',async()=>{
  const zero=startM1V188LeagueJournal(initial);
  assert.ok(zero.ok);
  const staff=m2PreviewStaff(initial);
  const assignment=changeM2LeagueDelegation(initial,zero.journal,0,0,
    {lineup:staff[2].id,tactics:staff[3].id});
  assert.ok(assignment.ok);
  const ready=prepareM1V188LeagueMatch(initial,assignment.journal,[],undefined,5,undefined,2,[],2);
  assert.ok(ready?.ok);
  assert.ok(ready.selectedClubFixture);
  const prematch=ready.request.prematch;
  const lineup=prematch.fixture.homeClubId===club.id?prematch.homeLineup:prematch.awayLineup;
  assert.equal(lineup.starters.length,11);
  assert.ok(lineup.bench.length<=12);
  assert.deepEqual(validateLineup(lineup,club,players,prematch.rosterRules),[]);
  assert.equal(ready.request.managedXI.authority.lineup,staff[2].id);
  const saved=applyM1V188LeagueMatch(initial,assignment.journal,ready.request);
  assert.ok(saved.ok);
  assert.equal(saved.journal.revision,1);
  const archive=await encodeM1V188FullCareerBackup(initial,saved.journal);
  await assert.rejects(decodeM1V188FullCareerBackup(archive,[legacy]),error=>error.code==='UNKNOWN_PACK');
  const restored=await decodeM1V188FullCareerBackup(archive,[legacy,pack]);
  assert.deepEqual(restored.initial,initial);
  assert.deepEqual(restored.journal,saved.journal);
  assert.deepEqual(m2PreviewStaff(restored.initial),staff);
});
