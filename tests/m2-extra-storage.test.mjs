import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog} from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch}
  from '../dist/core/m1-v188-league-source-journal.js';
import {saveNewInitialCareer} from '../dist/browser/initial-career-store.js';
import {loadM1V188PersistedCareer,restoreM1V188PersistedCareer,
  createM1V188PersistedLeague,loadM1V188PersistedLeague,restoreM1V188PersistedLeague,
  commitM1V188PersistedLeagueMatch,changeM2PersistedLeagueDelegation,
  commitM2PersistedExtraCompetitionMatch,loadM2PersistedExtraPause,
  startM2PersistedExtraPause,advanceM2PersistedExtraPause,cancelM2PersistedExtraPause,discardInvalidM2PersistedExtraPause}
  from '../dist/browser/m1-v188-league-store.js';

// Transactional test double: requests may enqueue more requests, and
// writes become visible only on completion. Native IDB remains a separate gate.
function storage(){
  const databases=new Map();
  const keyOf=key=>JSON.stringify(key);
  function records(database){
    if(!databases.has(database))databases.set(database,new Map());
    return databases.get(database);
  }
  return {
    entries:records('footclubsim-m1-v188'),keyOf,
    indexedDB:{open(database){
      const data=records(database);
      const req={result:{
        close(){},
        objectStoreNames:{contains:()=>true},
        transaction(_store,mode){
          const working=new Map(data);
          let pending=0,ended=false;
          const tx={error:null,abort(){
            if(ended)return;
            ended=true;queueMicrotask(()=>tx.onabort?.());
          },objectStore(){
            const request=operation=>{
              const result={result:undefined,error:null};
              pending++;
              queueMicrotask(()=>{
                if(ended)return;
                try{result.result=operation();}
                catch(error){
                  result.error=error;tx.error=error;result.onerror?.();tx.abort();return;
                }
                result.onsuccess?.();
                pending--;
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
              if(add&&working.has(encoded))throw new DOMException('duplicate','ConstraintError');
              working.set(encoded,structuredClone(value));return key;
            });
            return {get:key=>request(()=>structuredClone(working.get(keyOf(key)))),
              add:(value,key)=>write(value,key,true),put:(value,key)=>write(value,key,false),
              delete:key=>request(()=>{assert.equal(mode,'readwrite');working.delete(keyOf(key));})};
          }};
          return tx;
        },
      }};
      queueMicrotask(()=>req.onsuccess?.());
      return req;
    }},
  };
}
const catalog=createSyntheticRplScaleCatalog(2026);
const career=createInitialCareer(catalog,catalog.clubs[0].id,42,'extra-storage-pair');
const zero=startM1V188LeagueJournal(career);
assert.ok(zero.ok);
const is=code=>error=>error.code===code;

test('paired store accepts exact ordinary restore retries, rejects conflict and incomplete extra commit',async()=>{
  const original=globalThis.indexedDB,stub=storage();
  globalThis.indexedDB=stub.indexedDB;
  try{
    await saveNewInitialCareer(career);
    await assert.rejects(()=>loadM1V188PersistedCareer(career.careerId),is('NOT_FOUND'));
    const restored=await restoreM1V188PersistedCareer(career.careerId,zero.journal);
    assert.deepEqual(restored,{journal:zero.journal});
    assert.deepEqual(await loadM1V188PersistedCareer(career.careerId),restored);
    assert.deepEqual(await restoreM1V188PersistedCareer(career.careerId,zero.journal),restored);
    const proposed=prepareM1V188LeagueMatch(career,zero.journal);
    assert.ok(proposed?.ok);
    const advanced=applyM1V188LeagueMatch(career,zero.journal,proposed.request);
    assert.ok(advanced.ok);
    await assert.rejects(()=>restoreM1V188PersistedCareer(career.careerId,advanced.journal),is('CONFLICT'));
    await assert.rejects(()=>commitM2PersistedExtraCompetitionMatch(career.careerId,1,0),is('STALE_REVISION'));
    await assert.rejects(()=>commitM2PersistedExtraCompetitionMatch(career.careerId,0,0),error=>
      error.code==='DOMAIN_REJECTED'&&error.domainError==='INVALID_REGULAR_SEASON');
    assert.equal(stub.entries.size,1);
    assert.deepEqual(await loadM1V188PersistedCareer(career.careerId),restored);
  }finally{if(original===undefined)delete globalThis.indexedDB;else globalThis.indexedDB=original;}
});

test('orphan or invalid extra data fail closed and cannot be overwritten by ordinary restore',async()=>{
  const original=globalThis.indexedDB,stub=storage();
  globalThis.indexedDB=stub.indexedDB;
  const extraKey=stub.keyOf([career.careerId,'m2-extra-v1']);
  const corrupt={schemaVersion:1,careerId:career.careerId,policyVersion:1,revision:1,entries:[{}]};
  try{
    await saveNewInitialCareer(career);
    stub.entries.set(extraKey,corrupt);
    await assert.rejects(()=>loadM1V188PersistedCareer(career.careerId),is('CORRUPTED'));
    await assert.rejects(()=>restoreM1V188PersistedCareer(career.careerId,zero.journal),is('CONFLICT'));
    await assert.rejects(()=>createM1V188PersistedLeague(career.careerId),is('CORRUPTED'));
    await assert.rejects(()=>restoreM1V188PersistedLeague(career.careerId,zero.journal),is('CORRUPTED'));
    await assert.rejects(()=>loadM1V188PersistedLeague(career.careerId),is('CORRUPTED'));
    assert.equal(stub.entries.size,1);
    stub.entries.set(stub.keyOf(career.careerId),zero.journal);
    await assert.rejects(()=>loadM1V188PersistedCareer(career.careerId),is('CORRUPTED'));
    await assert.rejects(()=>restoreM1V188PersistedCareer(career.careerId,zero.journal),is('CONFLICT'));
    await assert.rejects(()=>loadM1V188PersistedLeague(career.careerId),is('CORRUPTED'));
    const proposal=prepareM1V188LeagueMatch(career,zero.journal);
    assert.ok(proposal?.ok);
    await assert.rejects(()=>commitM1V188PersistedLeagueMatch(
      career.careerId,0,proposal.request),is('CORRUPTED'));
    await assert.rejects(()=>changeM2PersistedLeagueDelegation(
      career.careerId,0,0,{lineup:null,tactics:null}),is('CORRUPTED'));
    assert.deepEqual(stub.entries.get(extraKey),corrupt);
    assert.deepEqual(stub.entries.get(stub.keyOf(career.careerId)),zero.journal);
  }finally{if(original===undefined)delete globalThis.indexedDB;else globalThis.indexedDB=original;}
});


test('advisory extra pause rejects unfinished season and safely discards only invalid draft at current revisions',async()=>{
  const original=globalThis.indexedDB,stub=storage();
  globalThis.indexedDB=stub.indexedDB;
  const key=stub.keyOf([career.careerId,'m2-extra-pause-v1']);
  try{
    await saveNewInitialCareer(career);
    await restoreM1V188PersistedCareer(career.careerId,zero.journal);
    assert.equal(await loadM2PersistedExtraPause(career.careerId),null);
    await assert.rejects(()=>startM2PersistedExtraPause(career.careerId,0,0,undefined),is('DOMAIN_REJECTED'));
    assert.equal(stub.entries.has(key),false);
    const bad={schemaVersion:1,careerId:career.careerId,expectedRevision:240};
    stub.entries.set(key,bad);
    await assert.rejects(()=>loadM2PersistedExtraPause(career.careerId),is('INVALID_EXTRA_PAUSE'));
    await assert.rejects(()=>cancelM2PersistedExtraPause(career.careerId,{...bad,expectedRevision:241}),is('STALE_REVISION'));
    await assert.rejects(()=>discardInvalidM2PersistedExtraPause(career.careerId,1,0),is('STALE_REVISION'));
    assert.deepEqual(stub.entries.get(key),bad);
    await assert.rejects(()=>advanceM2PersistedExtraPause(career.careerId,0,0,
      {...bad,expectedRevision:241},60),is('STALE_REVISION'));
    await assert.rejects(()=>advanceM2PersistedExtraPause(career.careerId,0,0,
      bad,60),is('INVALID_EXTRA_PAUSE'));
    let read=false;
    const accessor={...bad};
    Object.defineProperty(accessor,'expectedRevision',{enumerable:true,get(){read=true;return 240;}});
    await assert.rejects(()=>advanceM2PersistedExtraPause(career.careerId,0,0,
      accessor,60),is('STALE_REVISION'));
    assert.equal(read,false);
    await assert.rejects(()=>commitM2PersistedExtraCompetitionMatch(career.careerId,0,0,
      undefined,[],[],undefined),is('STALE_REVISION'));
    await assert.rejects(()=>commitM2PersistedExtraCompetitionMatch(career.careerId,0,0,
      undefined,[],[],bad),is('INVALID_EXTRA_PAUSE'));
    assert.deepEqual(stub.entries.get(key),bad);
    await discardInvalidM2PersistedExtraPause(career.careerId,0,0);
    assert.equal(stub.entries.has(key),false);
    assert.deepEqual(await loadM1V188PersistedCareer(career.careerId),{journal:zero.journal});
  }finally{if(original===undefined)delete globalThis.indexedDB;else globalThis.indexedDB=original;}
});


test('extra checkpoint choice accumulation admits only new orders at the visible minute',async()=>{
  const {appendM2ExtraPauseChoices}=await import('../dist/core/m1-v188-pause-draft.js');
  const earlier={outPlayerId:'a',inPlayerId:'b',elapsedSeconds:2700};
  const draft={pauseMinute:60,substitutions:[earlier],coachingChoices:[]};
  const next={outPlayerId:'c',inPlayerId:'d',elapsedSeconds:3600};
  const snapshot=JSON.stringify(draft);
  assert.deepEqual(appendM2ExtraPauseChoices(draft,[next],[]),
    {substitutions:[earlier,next],coachingChoices:[]});
  for(const invalid of [{...next,elapsedSeconds:2700},{...next,elapsedSeconds:4200},null])
    assert.equal(appendM2ExtraPauseChoices(draft,[invalid],[]),null);
  assert.equal(appendM2ExtraPauseChoices(draft,Array(1),[]),null);
  assert.equal(appendM2ExtraPauseChoices({...draft,substitutions:Array(5).fill(earlier)},[next],[]),null);
  assert.equal(JSON.stringify(draft),snapshot);
});

test('extra pauses accumulate full tactical plans within the shared order budget',async()=>{
  const {appendM2ExtraPauseChoices}=await import('../dist/core/m1-v188-pause-draft.js');
  const {defaultTacticalPlan}=await import('../dist/core/tactics.js');
  const base=defaultTacticalPlan(career.selectedClubId);
  const first={kind:'team-tactics',elapsedSeconds:2700,plan:{
    ...base,schemaVersion:2,compactness:60,defensiveLine:25,passingRisk:75}};
  const next={kind:'team-tactics',elapsedSeconds:3600,plan:{
    ...first.plan,formation:'4-4-2',mentality:-1,pressing:30,tempo:30,
    compactness:90,defensiveLine:15,passingRisk:40}};
  const draft={pauseMinute:60,substitutions:[],coachingChoices:[first]};
  assert.deepEqual(appendM2ExtraPauseChoices(draft,[],[next]),{
    substitutions:[],coachingChoices:[first,next]});
  assert.deepEqual(draft.coachingChoices,[first]);
  assert.equal(appendM2ExtraPauseChoices(draft,[],[{...next,elapsedSeconds:2700}]),null);
  const nearlyFull={...draft,coachingChoices:Array(7).fill(first)};
  assert.equal(appendM2ExtraPauseChoices(nearlyFull,[],[next]).coachingChoices.length,8);
  assert.equal(appendM2ExtraPauseChoices(nearlyFull,[],[next,next]),null);
});
