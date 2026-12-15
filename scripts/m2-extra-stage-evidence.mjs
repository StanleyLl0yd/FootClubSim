import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';

// Test-only seam: real regular journals, original source generation,
// extra-stage replay, persistence and archive code. A controlled rank
// group is permitted only after the bounded natural witness search.
// Never bundle this script or its mock into the application.
const actual=await import('../dist/core/m2-playable-standings.js');
let controlled=null;
mock.module('../dist/core/m2-playable-standings.js',{namedExports:{
  ...actual,
  deriveM2PlayableStandings(...args){
    const rows=actual.deriveM2PlayableStandings(...args);
    if(!controlled||!rows)return rows;
    return rows.map(row=>controlled.ids.includes(row.clubId)?
      {...row,position:controlled.position,positionEnd:controlled.position+1,
        unresolved:'EXTRA_MATCH_REQUIRED'}:row);
  },
}});
const {createLigaPrikolovFullPersonnelCatalog}=await import('../dist/app/ligaPrikolovPersonnelPreviewCatalog.js');
const {createInitialCareer}=await import('../dist/core/save.js');
const engine=await import('../dist/core/m1-v188-league-source-journal.js');
const store=await import('../dist/browser/m1-v188-league-store.js');
const initialStore=await import('../dist/browser/initial-career-store.js');
const backup=await import('../dist/browser/m1-v188-full-career-backup.js');
const {applyM2ExtraCompetitionPlacements}=await import('../dist/core/m2-extra-competition.js');

function storage(){
  const databases=new Map();
  const keyOf=key=>JSON.stringify(key);
  let quota=false;
  function records(database){
    if(!databases.has(database))databases.set(database,new Map());
    return databases.get(database);
  }
  return {
    entries:records('footclubsim-m1-v188'),keyOf,
    setQuota(value){quota=value;},
    indexedDB:{open(database){
      const data=records(database);
      const req={result:{
        close(){},objectStoreNames:{contains:()=>true},
        transaction(_store,mode){
          const working=new Map(data);
          let pending=0,ended=false;
          const tx={error:null,abort(){
            if(ended)return;
            ended=true;queueMicrotask(()=>tx.onabort?.());
          },objectStore(){
            const request=operation=>{
              const result={result:undefined,error:null};pending++;
              queueMicrotask(()=>{
                if(ended)return;
                try{result.result=operation();}
                catch(error){
                  result.error=error;tx.error=error;
                  result.onerror?.();tx.abort();return;
                }
                result.onsuccess?.();pending--;
                if(!ended&&pending===0){
                  ended=true;
                  if(mode==='readwrite'){data.clear();for(const [k,v] of working)data.set(k,v);}
                  tx.oncomplete?.();
                }
              });
              return result;
            };
            const write=(value,key,add)=>request(()=>{
              assert.equal(mode,'readwrite');
              const encoded=keyOf(key);
              if(quota&&database==='footclubsim-m1-v188'&&Array.isArray(key))
                throw new DOMException('injected test quota','QuotaExceededError');
              if(add&&working.has(encoded))throw new DOMException('duplicate','ConstraintError');
              working.set(encoded,structuredClone(value));return key;
            });
            return {get:key=>request(()=>structuredClone(working.get(keyOf(key)))),
              add:(value,key)=>write(value,key,true),put:(value,key)=>write(value,key,false)};
          }};
          return tx;
        },
      }};
      queueMicrotask(()=>req.onsuccess?.());
      return req;
    }},
  };
}
const catalog=createLigaPrikolovFullPersonnelCatalog();
assert.equal(catalog.packVersion,'4');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const is=code=>error=>error.code===code;
const seeds=[42,72];
const observations=[];
let witness=null,fallback=null;
for(const seed of seeds){
  const career=createInitialCareer(catalog,catalog.clubs[0].id,seed,'m2-extra-evidence-'+seed);
  const started=engine.startM1V188LeagueJournal(career);
  assert.ok(started.ok);
  let journal=started.journal;
  for(let n=0;n<240;n++){
    const proposal=engine.prepareM1V188LeagueMatch(career,journal,[],undefined,5,undefined,2,[],2,3,1);
    assert.ok(proposal?.ok,'regular fixture '+n+' seed '+seed+': '+JSON.stringify(proposal));
    const saved=engine.applyM1V188LeagueMatch(career,journal,proposal.request);
    assert.ok(saved.ok,'regular commit '+n+' seed '+seed);
    journal=saved.journal;
    if((n+1)%60===0)console.log('regular',seed,n+1);
  }
  assert.ok(engine.validateM1V188LeagueJournal(career,journal).ok);
  const calendar=engine.inspectM1V188LeagueCalendar(career,journal);
  assert.ok(calendar.ok);
  const rows=actual.deriveM2PlayableStandings(career,calendar.fixtures,journal);
  const groups=actual.deriveM2ExtraCompetitionGroups(rows);
  assert.ok(groups);
  const record={seed,regularHash:digest(journal),groups};
  observations.push(record);
  console.log('REAL_REGULAR_SEASON',JSON.stringify(record));
  const candidate={career,journal,rows,calendar};
  if(groups.length>0){witness=candidate;break;}
  if(!fallback)fallback=candidate;
}
assert.ok(witness||fallback);
const natural=Boolean(witness);
const {career,journal,rows,calendar}=witness??fallback;
if(!natural){
  const own=rows.findIndex(row=>row.clubId===career.selectedClubId);
  assert.ok(own>=0);
  const start=Math.min(own,rows.length-2);
  controlled={position:rows[start].position,ids:rows.slice(start,start+2).map(row=>row.clubId)};
  console.log('CONTROLLED_RANK_GROUP_NOT_NATURAL',JSON.stringify(controlled));
}
const projected=controlled?rows.map(row=>controlled.ids.includes(row.clubId)?
  {...row,position:controlled.position,positionEnd:controlled.position+1,
    unresolved:'EXTRA_MATCH_REQUIRED'}:row):rows;
const regularHash=digest(journal);
let checked=engine.inspectM2ExtraCompetition(career,journal);
assert.ok(checked.ok,JSON.stringify(checked));
assert.ok(checked.plan.fixtures.length>0);
const firstStore=storage();
globalThis.indexedDB=firstStore.indexedDB;
await initialStore.saveNewInitialCareer(career);
await store.restoreM1V188PersistedCareer(career.careerId,journal);
const delegationRevision=journal.delegation?.revision??0;
const fixtures=[];
let manualCount=0;
for(let n=0;n<checked.plan.fixtures.length;n++){
  const fixture=checked.plan.fixtures[n];
  const own=fixture.homeClubId===career.selectedClubId||fixture.awayClubId===career.selectedClubId;
  const prematch=engine.inspectM2ExtraCompetitionPrematch(career,journal,checked.journal);
  assert.equal(Boolean(prematch),own);
  const choice=prematch?{...prematch.choice,
    tactics:{...prematch.choice.tactics,schemaVersion:2,mentality:1,pressing:70,tempo:70}}:undefined;
  if(own)manualCount++;
  if(n===0){
    await assert.rejects(()=>store.commitM2PersistedExtraCompetitionMatch(career.careerId,n+1,delegationRevision,choice),is('STALE_REVISION'));
    firstStore.setQuota(true);
    await assert.rejects(()=>store.commitM2PersistedExtraCompetitionMatch(career.careerId,n,delegationRevision,choice),is('QUOTA_EXCEEDED'));
    firstStore.setQuota(false);
    assert.deepEqual(await store.loadM1V188PersistedCareer(career.careerId),{journal});
  }
  const next=await store.commitM2PersistedExtraCompetitionMatch(career.careerId,n,delegationRevision,choice);
  assert.equal(next.journal.revision,n+1);
  assert.equal(next.journal.entries.at(-1).fixtureId,fixture.id);
  if(choice){
    const saved=next.journal.entries.at(-1).source.managedXI;
    assert.deepEqual(saved.starters,choice.starters);
    assert.equal(saved.tactics.mentality,choice.tactics.mentality);
  }
  await assert.rejects(()=>store.commitM2PersistedExtraCompetitionMatch(career.careerId,n,delegationRevision,choice),is('STALE_REVISION'));
  const replay=engine.inspectM2ExtraCompetition(career,journal,next.journal);
  assert.ok(replay.ok);
  assert.deepEqual(replay,next);
  const tampered=structuredClone(next.journal);
  tampered.entries.at(-1).result.report.home.goals+=1;
  assert.equal(engine.inspectM2ExtraCompetition(career,journal,tampered).ok,false);
  const pair=await store.loadM1V188PersistedCareer(career.careerId);
  assert.equal(digest(pair.journal),regularHash);
  assert.deepEqual(pair.extra,next.journal);
  fixtures.push({id:fixture.id,own,score:[next.journal.entries.at(-1).result.report.home.goals,
    next.journal.entries.at(-1).result.report.away.goals]});
  checked=next;
}
assert.equal(checked.remainingFixtures,0);
assert.ok(checked.placements);
assert.equal(digest(journal),regularHash);
if(!natural)assert.ok(manualCount>0);
const final=applyM2ExtraCompetitionPlacements(projected,checked.placements);
assert.ok(final&&final.length===16);
for(const row of final){
  const original=rows.find(item=>item.clubId===row.clubId);
  assert.equal(row.points,original.points);
  assert.equal(row.goalsFor,original.goalsFor);
  assert.equal(row.goalsAgainst,original.goalsAgainst);
  assert.equal(row.played,original.played);
}
const encoded=await backup.exportM1V188FullCareerBackup(career.careerId);
const envelope=JSON.parse(encoded);
assert.equal(envelope.version,2);
const decoded=await backup.decodeM1V188FullCareerBackup(encoded,[catalog]);
assert.deepEqual(decoded.journal,journal);
assert.deepEqual(decoded.extra,checked.journal);
const broken=JSON.parse(encoded);
const bad=JSON.parse(broken.extraPayload);
bad.entries[0].result.report.home.goals+=1;
broken.extraPayload=JSON.stringify(bad);
broken.extraChecksum=createHash('sha256').update(broken.extraPayload).digest('hex');
await assert.rejects(()=>backup.decodeM1V188FullCareerBackup(JSON.stringify(broken),[catalog]),is('INVALID_BACKUP'));
const secondStore=storage();
globalThis.indexedDB=secondStore.indexedDB;
await backup.restoreM1V188FullCareerBackup(encoded,[catalog]);
await backup.restoreM1V188FullCareerBackup(encoded,[catalog]);
const restored=await store.loadM1V188PersistedCareer(career.careerId);
assert.deepEqual(restored,{journal,extra:checked.journal});
const oldArchive=await backup.encodeM1V188FullCareerBackup(career,journal);
assert.equal(JSON.parse(oldArchive).version,1);
await assert.rejects(()=>backup.restoreM1V188FullCareerBackup(oldArchive,[catalog]),is('CONFLICT'));
assert.deepEqual(await store.loadM1V188PersistedCareer(career.careerId),restored);
const report={status:natural?'NATURAL_TIED_CAREER_HEADLESS_PASS':'CONTROLLED_RANK_GROUP_HEADLESS_PASS_NOT_NATURAL',
  observations,controlled,regularHash,extraHash:digest(checked.journal),
  fixtures,manualCount,placements:checked.placements,archiveBytes:Buffer.byteLength(encoded),
  storage:'transactional test double; injected quota only, not native IndexedDB',
  naturalTie:natural,regularSourceReplay:true,extraSourceReplay:true,
  staleRejected:true,tamperedRejected:true,archiveV2Restored:true,ordinaryJournalUnchanged:true};
writeFileSync('m2-extra-stage-evidence.json',JSON.stringify(report,null,2)+'\n');
console.log('M2_EXTRA_STAGE_EVIDENCE',JSON.stringify(report));
mock.restoreAll();
