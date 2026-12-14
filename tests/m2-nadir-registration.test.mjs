import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createLigaPrikolovPersonnelPreviewCatalog as pilot,
  createLigaPrikolovRegisteredNadirCatalog as registered}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {readM2NadirRegistration} from '../dist/core/m2-nadir-registration.js';
import {inspectM2Rpl2026RegistrationLimits,inspectM2Rpl2026OnFieldLimit}
  from '../dist/core/m2-rpl-registration-limits.js';
import {createInitialCareer} from '../dist/core/save.js';
import {m2PreviewStaff} from '../dist/core/m2-staff-delegation.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch}
  from '../dist/core/m1-v188-league-source-journal.js';
import {encodeM1V188FullCareerBackup,decodeM1V188FullCareerBackup}
  from '../dist/browser/m1-v188-full-career-backup.js';

if(!globalThis.crypto)
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const old=pilot(),pack=registered(),clubId='lp-nadir';
const data=readM2NadirRegistration(pack,clubId);

test('version-bound fictional registration covers the exact 26-person Nadir roster',()=>{
  assert.equal(pack.packVersion,'2');
  assert.deepEqual({...pack,packVersion:'1'},old);
  assert.deepEqual(registered(),pack);
  assert.equal(readM2NadirRegistration(old,clubId),null);
  assert.equal(readM2NadirRegistration(pack,'lp-zelenober'),null);
  assert.equal(data.biographies.length,26);
  assert.deepEqual(data.counts,{form3A:23,form3B:3,form3C:0,
    legionnaires3A3B:11,goalkeepers3A3B:4,homegrown3A:12,
    clubTrained3A:4,associationTrained3A:8,rplLoans:0});
  assert.deepEqual(data.biographies.map(p=>p.personId).sort(),
    pack.clubs.find(c=>c.id===clubId).registeredPlayerIds.slice().sort());
  assert.equal(data.biographies.find(p=>p.personId==='lp-person-0026').ageAtSnapshot,21);
  const limits=inspectM2Rpl2026RegistrationLimits({players:data.registration});
  assert.equal(limits.numericalLimitsPass,true);
  assert.equal(limits.registrationAuthenticated,false);
  const wrong=structuredClone(pack);
  wrong.players.find(p=>p.id==='lp-person-0005').foreignerForCompetition=false;
  assert.equal(readM2NadirRegistration(wrong,clubId),null);
  const duplicate=structuredClone(pack);
  duplicate.players.push(duplicate.players.find(p=>p.id==='lp-person-0001'));
  assert.equal(readM2NadirRegistration(duplicate,clubId),null);
});

test('registered pilot preserves staff, legal opening XI and full-career replay',async()=>{
  const initial=createInitialCareer(pack,clubId,42,'lp-career-nadir-registered-test');
  const legacy=createInitialCareer(old,clubId,42,'lp-career-nadir-old-test');
  assert.deepEqual(m2PreviewStaff(initial),m2PreviewStaff(legacy));
  const zero=startM1V188LeagueJournal(initial);
  assert.ok(zero.ok);
  const ready=prepareM1V188LeagueMatch(initial,zero.journal,[],undefined,5,undefined,2,[],2);
  assert.ok(ready?.ok);
  assert.ok(ready.selectedClubFixture);
  const prematch=ready.request.prematch;
  const lineup=prematch.fixture.homeClubId===clubId?prematch.homeLineup:prematch.awayLineup;
  const check=inspectM2Rpl2026OnFieldLimit({players:data.registration,starters:lineup.starters});
  assert.equal(check.numericalLimitsPass,true);
  assert.equal(check.matchEligibilityAuthenticated,false);
  const committed=applyM1V188LeagueMatch(initial,zero.journal,ready.request);
  assert.ok(committed.ok);
  const archive=await encodeM1V188FullCareerBackup(initial,committed.journal);
  await assert.rejects(decodeM1V188FullCareerBackup(archive,[old]),e=>e.code==='UNKNOWN_PACK');
  const restored=await decodeM1V188FullCareerBackup(archive,[old,pack]);
  assert.deepEqual(restored.initial,initial);
  assert.deepEqual(restored.journal,committed.journal);
  assert.deepEqual(readM2NadirRegistration(restored.initial.catalog,clubId),data);
});
