import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {createLigaPrikolovRegisteredNadirCatalog as oldPack,
  createLigaPrikolovTwoClubCatalog as newPack}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {readM2NadirRegistration} from '../dist/core/m2-nadir-registration.js';
import {readM2ZelenoberRegistration,createM2ZelenoberStaff}
  from '../dist/core/m2-zelenober-personnel.js';
import {inspectM2Rpl2026OnFieldLimit} from '../dist/core/m2-rpl-registration-limits.js';
import {createInitialCareer} from '../dist/core/save.js';
import {importSyntheticCatalog} from '../dist/core/import.js';
import {validateLineup} from '../dist/core/validation.js';
import {m2PreviewStaff,readM2Delegation} from '../dist/core/m2-staff-delegation.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch,
  changeM2LeagueDelegation} from '../dist/core/m1-v188-league-source-journal.js';
import {encodeM1V188FullCareerBackup,decodeM1V188FullCareerBackup}
  from '../dist/browser/m1-v188-full-career-backup.js';

if(!globalThis.crypto)
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const old=oldPack(),pack=newPack(),clubId='lp-zelenober';
const club=pack.clubs.find(c=>c.id===clubId);
const byId=new Map(pack.players.map(p=>[p.id,p]));
const registration=readM2ZelenoberRegistration(pack,clubId);
const initial=createInitialCareer(pack,clubId,42,'lp-career-zelenober-test');
const staff=m2PreviewStaff(initial);

test('two-club pack preserves prior squads, stable identities and fictional registration',()=>{
  const draft=JSON.parse(readFileSync(new URL('../data/drafts/zelenober-player-identities-v1.json',import.meta.url),'utf8'));
  const coaches=JSON.parse(readFileSync(new URL('../data/drafts/liga-head-coach-identities-v1.json',import.meta.url),'utf8'));
  assert.equal(pack.packVersion,'3');
  assert.equal(pack.players.length,374);
  assert.equal(new Set(pack.players.map(p=>p.id)).size,374);
  assert.equal(pack.clubs.length,16);
  assert.deepEqual(newPack(),pack);
  assert.equal(importSyntheticCatalog(JSON.stringify(pack)).ok,true);
  assert.deepEqual(pack.clubs.filter(c=>c.id!==clubId),old.clubs.filter(c=>c.id!==clubId));
  const otherIds=new Set(old.clubs.filter(c=>c.id!==clubId).flatMap(c=>c.registeredPlayerIds));
  assert.deepEqual(pack.players.filter(p=>otherIds.has(p.id)),old.players.filter(p=>otherIds.has(p.id)));
  assert.deepEqual(readM2NadirRegistration(pack,'lp-nadir'),readM2NadirRegistration(old,'lp-nadir'));
  assert.equal(readM2ZelenoberRegistration(old,clubId),null);
  assert.equal(readM2ZelenoberRegistration(pack,'lp-nadir'),null);
  assert.deepEqual(draft.proposedPlayers.map(p=>({personId:p.personId,displayName:byId.get(p.personId)?.displayName})),
    draft.proposedPlayers);
  const proposedCoach=coaches.proposedHeadCoaches.find(p=>p.clubId===clubId);
  assert.equal(staff[0].id,proposedCoach.personId);
  assert.equal(staff[0].name,proposedCoach.displayName);
  assert.deepEqual(staff,createM2ZelenoberStaff());
  assert.equal(staff.length,8);
  assert.equal(staff.filter(p=>p.areas.length>0).length,3);
  assert.equal(new Set([...club.registeredPlayerIds,...staff.map(p=>p.id)]).size,34);
  assert.equal(readM2Delegation(initial,{schemaVersion:1,revision:1,lineup:staff[0].id,tactics:null}),null);
  assert.deepEqual(registration.counts,{form3A:23,form3B:3,form3C:0,
    legionnaires3A3B:9,goalkeepers3A3B:4,homegrown3A:14,clubTrained3A:5,
    associationTrained3A:9,rplLoans:0});
  assert.equal(registration.biographies.length,26);
  assert.equal(registration.biographies.find(p=>p.personId==='lp-person-0078').ageAtSnapshot,19);
  const mutated=structuredClone(pack);
  mutated.players.find(p=>p.id==='lp-person-0063').foreignerForCompetition=false;
  assert.equal(readM2ZelenoberRegistration(mutated,clubId),null);
  assert.deepEqual(oldPack(),old);
});

test('Zelenober delegated match uses legal roster and restores the exact career',async()=>{
  const zero=startM1V188LeagueJournal(initial);
  assert.ok(zero.ok);
  const assigned=changeM2LeagueDelegation(initial,zero.journal,0,0,
    {lineup:staff[2].id,tactics:staff[3].id});
  assert.ok(assigned.ok);
  const ready=prepareM1V188LeagueMatch(initial,assigned.journal,[],undefined,5,undefined,2,[],2);
  assert.ok(ready?.ok);
  assert.ok(ready.selectedClubFixture);
  const prematch=ready.request.prematch;
  const lineup=prematch.fixture.homeClubId===clubId?prematch.homeLineup:prematch.awayLineup;
  assert.deepEqual(validateLineup(lineup,club,byId,prematch.rosterRules),[]);
  assert.equal(inspectM2Rpl2026OnFieldLimit({players:registration.registration,
    starters:lineup.starters}).numericalLimitsPass,true);
  assert.equal(ready.request.managedXI.authority.lineup,staff[2].id);
  const saved=applyM1V188LeagueMatch(initial,assigned.journal,ready.request);
  assert.ok(saved.ok);
  const archive=await encodeM1V188FullCareerBackup(initial,saved.journal);
  await assert.rejects(decodeM1V188FullCareerBackup(archive,[old]),e=>e.code==='UNKNOWN_PACK');
  const restored=await decodeM1V188FullCareerBackup(archive,[old,pack]);
  assert.deepEqual(restored.initial,initial);
  assert.deepEqual(restored.journal,saved.journal);
  assert.deepEqual(m2PreviewStaff(restored.initial),staff);
  assert.deepEqual(readM2ZelenoberRegistration(restored.initial.catalog,clubId),registration);
});
