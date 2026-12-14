import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {createLigaPrikolovTwoClubCatalog as oldPack,
  createLigaPrikolovFullPersonnelCatalog as newPack}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {readM2LeagueRegistration,createM2LeagueStaff,matchesM2FullLeaguePersonnel}
  from '../dist/core/m2-league-personnel.js';
import {inspectM2Rpl2026OnFieldLimit} from '../dist/core/m2-rpl-registration-limits.js';
import {createInitialCareer} from '../dist/core/save.js';
import {importSyntheticCatalog} from '../dist/core/import.js';
import {validateLineup} from '../dist/core/validation.js';
import {m2PreviewStaff,readM2Delegation} from '../dist/core/m2-staff-delegation.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch,
  changeM2LeagueDelegation,validateM1V188LeagueJournal,inspectM1V188LeagueCalendar}
  from '../dist/core/m1-v188-league-source-journal.js';
import {encodeM1V188FullCareerBackup,decodeM1V188FullCareerBackup}
  from '../dist/browser/m1-v188-full-career-backup.js';

if(!globalThis.crypto)
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
const old=oldPack(),pack=newPack();
const byId=new Map(pack.players.map(p=>[p.id,p]));
const clubById=new Map(pack.clubs.map(c=>[c.id,c]));
const coaches=JSON.parse(readFileSync(new URL('../data/drafts/liga-head-coach-identities-v1.json',import.meta.url),'utf8'));

test('full original league has 416 players, 140 staff and 16 valid versioned registrations',()=>{
  assert.equal(pack.packVersion,'4');
  assert.equal(pack.players.length,416);
  assert.equal(pack.clubs.length,16);
  assert.deepEqual(newPack(),pack);
  assert.deepEqual(oldPack(),old);
  assert.equal(importSyntheticCatalog(JSON.stringify(pack)).ok,true);
  assert.deepEqual(pack.clubs.map(c=>[c.id,c.displayName]),old.clubs.map(c=>[c.id,c.displayName]));
  const names=new Set(pack.players.map(p=>p.displayName));
  const ids=new Set(byId.keys());
  assert.equal(names.size,416);assert.equal(ids.size,416);
  for(const club of pack.clubs){
    assert.equal(club.registeredPlayerIds.length,26);
    const reg=readM2LeagueRegistration(pack,club.id);
    assert.ok(reg,club.id);
    assert.equal(reg.biographies.length,26);
    assert.equal(reg.counts.form3A,23);
    assert.equal(reg.counts.form3B,3);
    assert.ok(reg.counts.goalkeepers3A3B>=2);
    assert.ok(reg.counts.legionnaires3A3B<=12);
    assert.ok(reg.counts.homegrown3A>=12);
    assert.ok(reg.counts.clubTrained3A>=4);
    assert.ok(reg.counts.associationTrained3A>=8);
    assert.equal(inspectM2Rpl2026OnFieldLimit({players:reg.registration,
      starters:club.registeredPlayerIds.slice(0,11)}).numericalLimitsPass,true);
    const initial=createInitialCareer(pack,club.id,42,'lp-career-full-'+club.id);
    const staff=m2PreviewStaff(initial);
    assert.deepEqual(staff,createM2LeagueStaff(club.id));
    assert.equal(staff.length,club.id==='lp-nadir'?20:8);
    assert.equal(staff.filter(p=>p.areas.length>0).length,3);
    const coach=coaches.proposedHeadCoaches.find(c=>c.clubId===club.id);
    if(coach)assert.deepEqual([staff[0].id,staff[0].name],[coach.personId,coach.displayName]);
    for(const p of staff){
      assert.ok(!ids.has(p.id));ids.add(p.id);
      assert.ok(!names.has(p.name));names.add(p.name);
    }
    if(club.id==='lp-nadir'||club.id==='lp-zelenober'){
      const prior=old.clubs.find(c=>c.id===club.id);
      assert.deepEqual(club,prior);
      assert.deepEqual(club.registeredPlayerIds.map(id=>byId.get(id)),
        prior.registeredPlayerIds.map(id=>old.players.find(p=>p.id===id)));
      assert.deepEqual(reg,readM2LeagueRegistration(old,club.id));
      assert.deepEqual(staff,m2PreviewStaff(createInitialCareer(old,club.id,42,'lp-career-old-'+club.id)));
    }else{
      assert.equal(readM2LeagueRegistration(old,club.id),null);
    }
  }
  assert.equal(ids.size,556);assert.equal(names.size,556);
  const tampered=structuredClone(pack);
  tampered.players.find(p=>p.id==='lp-person-0095').attributes.handling=1;
  assert.equal(readM2LeagueRegistration(tampered,'lp-vagon'),null);
  const duplicate=structuredClone(pack);
  duplicate.players.push(duplicate.players.find(p=>p.id==='lp-person-0095'));
  assert.equal(readM2LeagueRegistration(duplicate,'lp-vagon'),null);
  assert.equal(readM2LeagueRegistration({...pack,packVersion:'unknown'},'lp-vagon'),null);
});

test('each of the sixteen clubs plays an opening delegated fixture with both lineups legal',()=>{
  for(const club of pack.clubs){
    const initial=createInitialCareer(pack,club.id,42,'lp-career-opening-'+club.id);
    const staff=m2PreviewStaff(initial);
    const other=pack.clubs.find(c=>c.id!==club.id);
    const foreignStaff=createM2LeagueStaff(other.id).find(p=>p.areas.includes('lineup'));
    assert.equal(readM2Delegation(initial,{schemaVersion:1,revision:1,lineup:foreignStaff.id,tactics:null}),null);
    const zero=startM1V188LeagueJournal(initial);
    assert.ok(zero.ok,club.id);
    const assigned=changeM2LeagueDelegation(initial,zero.journal,0,0,
      {lineup:staff[2].id,tactics:staff[3].id});
    assert.ok(assigned.ok,club.id);
    const ready=prepareM1V188LeagueMatch(initial,assigned.journal,[],undefined,5,undefined,2,[],2);
    assert.ok(ready?.ok,club.id);assert.ok(ready.selectedClubFixture,club.id);
    const prematch=ready.request.prematch;
    for(const lineup of [prematch.homeLineup,prematch.awayLineup]){
      const reg=readM2LeagueRegistration(pack,lineup.clubId);
      assert.deepEqual(validateLineup(lineup,clubById.get(lineup.clubId),byId,prematch.rosterRules),[]);
      assert.equal(inspectM2Rpl2026OnFieldLimit({players:reg.registration,
        starters:lineup.starters}).numericalLimitsPass,true,lineup.clubId);
    }
    assert.equal(ready.request.managedXI.authority.lineup,staff[2].id);
    const committed=applyM1V188LeagueMatch(initial,assigned.journal,ready.request);
    assert.ok(committed.ok,club.id);
    assert.equal(committed.journal.revision,1);
  }
});

test('full league archive restores exact version, registration and staff decisions',async()=>{
  const clubId='lp-vagon';
  const initial=createInitialCareer(pack,clubId,42,'lp-career-full-backup');
  const staff=m2PreviewStaff(initial);
  const zero=startM1V188LeagueJournal(initial);
  assert.ok(zero.ok);
  const assigned=changeM2LeagueDelegation(initial,zero.journal,0,0,
    {lineup:staff[2].id,tactics:staff[3].id});
  assert.ok(assigned.ok);
  const ready=prepareM1V188LeagueMatch(initial,assigned.journal,[],undefined,5,undefined,2,[],2);
  assert.ok(ready?.ok);
  const saved=applyM1V188LeagueMatch(initial,assigned.journal,ready.request);
  assert.ok(saved.ok);
  const archive=await encodeM1V188FullCareerBackup(initial,saved.journal);
  await assert.rejects(decodeM1V188FullCareerBackup(archive,[old]),e=>e.code==='UNKNOWN_PACK');
  const restored=await decodeM1V188FullCareerBackup(archive,[old,pack]);
  assert.deepEqual(restored.initial,initial);
  assert.deepEqual(restored.journal,saved.journal);
  assert.deepEqual(m2PreviewStaff(restored.initial),staff);
  assert.deepEqual(readM2LeagueRegistration(restored.initial.catalog,clubId),
    readM2LeagueRegistration(pack,clubId));
});

test('version 4 personnel is enforced at actual season admission and replay, not only in the UI',()=>{
  const initial=createInitialCareer(pack,'lp-nadir',42,'lp-full-personnel-admission');
  const zero=startM1V188LeagueJournal(initial);
  assert.ok(zero.ok);
  assert.equal(matchesM2FullLeaguePersonnel(initial.catalog),true);
  const variants=[
    c=>{c.clubs[0].displayName='Changed fictional club';},
    c=>{[c.clubs[0],c.clubs[1]]=[c.clubs[1],c.clubs[0]];},
    c=>{[c.players[0],c.players[1]]=[c.players[1],c.players[0]];},
    c=>{c.players.find(p=>p.id==='lp-person-0095').attributes.handling=1;},
    c=>{const p=c.players.find(p=>p.id==='lp-person-0095');p.foreignerForCompetition=!p.foreignerForCompetition;},
    c=>{c.players.find(p=>p.id==='lp-person-0095').displayName='Changed fictional identity';},
    c=>{const ids=c.clubs.find(c=>c.id==='lp-vagon').registeredPlayerIds;
      [ids[0],ids[1]]=[ids[1],ids[0]];},
    c=>{const club=c.clubs.find(c=>c.id==='lp-vagon');
      const id=club.registeredPlayerIds.pop();c.players=c.players.filter(p=>p.id!==id);},
    c=>{const x=c.clubs.find(c=>c.id==='lp-vagon'),y=c.clubs.find(c=>c.id==='lp-patriciy');
      [x.registeredPlayerIds[1],y.registeredPlayerIds[1]]=
        [y.registeredPlayerIds[1],x.registeredPlayerIds[1]];},
  ];
  for(const mutate of variants){
    const candidate=structuredClone(initial);
    mutate(candidate.catalog);
    assert.ok(importSyntheticCatalog(JSON.stringify(candidate.catalog)).ok,
      'Witness must remain a structurally valid synthetic catalog');
    assert.equal(matchesM2FullLeaguePersonnel(candidate.catalog),false);
    assert.deepEqual(startM1V188LeagueJournal(candidate),{ok:false,error:'INVALID_INITIAL'});
    assert.deepEqual(validateM1V188LeagueJournal(candidate,zero.journal),
      {ok:false,error:'INVALID_INITIAL'});
    assert.deepEqual(prepareM1V188LeagueMatch(candidate,zero.journal),
      {ok:false,error:'INVALID_INITIAL'});
    assert.deepEqual(inspectM1V188LeagueCalendar(candidate,zero.journal,2),
      {ok:false,error:'INVALID_INITIAL'});
  }
  // Candidate identity is not a cache key; mutation after a successful check
  // is rejected too, even on the same initial object and career ID.
  const changed=structuredClone(initial);
  assert.ok(startM1V188LeagueJournal(changed).ok);
  changed.catalog.players.find(p=>p.id==='lp-person-0095').attributes.handling=1;
  assert.equal(startM1V188LeagueJournal(changed).ok,false);
  assert.ok(validateM1V188LeagueJournal(initial,zero.journal).ok);
  assert.ok(startM1V188LeagueJournal(createInitialCareer(old,'lp-vagon',42,'lp-old-guard')).ok);
});
