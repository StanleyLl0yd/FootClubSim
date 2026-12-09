import test from 'node:test';
import assert from 'node:assert/strict';
import {saveM1V188PauseDraft,loadM1V188PauseDraft,
  clearM1V188PauseDraft} from '../dist/browser/m1-v188-pause-draft-store.js';

const prior={
  schemaVersion:1,careerId:'career-a',fixtureId:'fixture-a',
  expectedRevision:0,pauseMinute:5,substitutions:[],coachingChoices:[],
  prematchWitness:{},commandPrefix:[],playedPrefix:[],
};
const next={...prior,pauseMinute:10};

// Model the transaction lifecycle and browser callback-exception abort.
// No actual storage or game-engine behavior is mocked beyond the IDB boundary.
function fault(t,stage,name='QuotaExceededError',stored=prior){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,'indexedDB',descriptor);
    else delete globalThis.indexedDB;
  });
  const state={closed:false,aborted:false,stored:structuredClone(stored)};
  const error=new DOMException('synthetic IDB failure',name);
  const tx={
    error:null,
    abort(){
      state.aborted=true;
      queueMicrotask(()=>tx.onabort?.());
    },
    objectStore(){return store;},
  };
  let mutating=false;
  const mutation=(kind,value)=>{
    mutating=true;
    if(stage==='success'){
      const req={};
      queueMicrotask(()=>{
        state.stored=kind==='put'?structuredClone(value):undefined;
        req.onsuccess?.();tx.oncomplete?.();
      });
      return req;
    }
    if(stage===kind)throw error;
    if(stage==='async-'+kind){
      queueMicrotask(()=>{tx.error=error;tx.abort();});
      return {};
    }
    throw new Error('unexpected mutation');
  };
  const store={
    get(){
      if(stage==='get')throw error;
      const req={result:structuredClone(state.stored)};
      queueMicrotask(()=>{
        try{req.onsuccess?.();}
        catch{tx.abort();}
        if(!mutating&&!state.aborted)tx.oncomplete?.();
      });
      return req;
    },
    put(value){return mutation('put',value);},
    delete(){return mutation('delete');},
  };
  const db={
    transaction(){
      if(stage==='transaction')throw error;
      return tx;
    },
    close(){state.closed=true;},
  };
  Object.defineProperty(globalThis,'indexedDB',{
    configurable:true,value:{open(){
      const req={result:db};
      queueMicrotask(()=>req.onsuccess?.());
      return req;
    }},
  });
  return state;
}
for(const [stage,operation,expectedAbort] of [
  ['transaction',()=>saveM1V188PauseDraft(next),false],
  ['get',()=>loadM1V188PauseDraft(prior.careerId),true],
  ['put',()=>saveM1V188PauseDraft(next),true],
  ['delete',()=>clearM1V188PauseDraft(prior.careerId,0),true],
  ['async-put',()=>saveM1V188PauseDraft(next),true],
]){
  test('pause draft quota failure: '+stage,async t=>{
    const state=fault(t,stage);
    await assert.rejects(operation,{code:'QUOTA_EXCEEDED'});
    assert.equal(state.closed,true);
    assert.equal(state.aborted,expectedAbort);
    assert.deepEqual(state.stored,prior);
  });
}
test('non-quota callback failure remains storage failure',async t=>{
  const state=fault(t,'put','InvalidStateError');
  await assert.rejects(()=>saveM1V188PauseDraft(next),{code:'STORAGE_FAILED'});
  assert.equal(state.closed,true);
  assert.equal(state.aborted,true);
  assert.deepEqual(state.stored,prior);
});

for(const damaged of [null,{...prior,playedPrefix:null}]){
  test('explicit valid pause repairs malformed advisory storage '+JSON.stringify(damaged),async t=>{
    const state=fault(t,'success','QuotaExceededError',damaged);
    await saveM1V188PauseDraft(next);
    assert.deepEqual(state.stored,next);
    assert.equal(state.closed,true);
    assert.equal(state.aborted,false);
  });
}
test('future schema and valid newer draft remain protected',async t=>{
  await t.test('unknown schema',async t=>{
    const future={...prior,schemaVersion:2};
    const state=fault(t,'success','QuotaExceededError',future);
    await assert.rejects(()=>saveM1V188PauseDraft(next),{code:'CORRUPTED_DRAFT'});
    assert.deepEqual(state.stored,future);
    assert.equal(state.aborted,true);
  });
  await t.test('valid newer minute',async t=>{
    const newer={...prior,pauseMinute:15};
    const state=fault(t,'success','QuotaExceededError',newer);
    await assert.rejects(()=>saveM1V188PauseDraft(next),{code:'STALE_DRAFT'});
    assert.deepEqual(state.stored,newer);
    assert.equal(state.aborted,true);
  });
});

const assigned=(revision,pauseMinute)=>({...prior,pauseMinute,managedXI:{
  schemaVersion:1,clubId:'club-a',starters:[],tactics:{},
  authority:{schemaVersion:1,revision,lineup:'staff-a',tactics:null},
}});
test('newer staff assignment protects a pause against stale tabs',async t=>{
  await t.test('stale later minute rejected',async t=>{
    const newer=assigned(2,5);
    const state=fault(t,'success','QuotaExceededError',newer);
    await assert.rejects(()=>saveM1V188PauseDraft(assigned(1,60)),
      {code:'STALE_DRAFT'});
    assert.deepEqual(state.stored,newer);
  });
  await t.test('new assignment may start a fresh pause',async t=>{
    const state=fault(t,'success','QuotaExceededError',assigned(1,60));
    await saveM1V188PauseDraft(assigned(2,5));
    assert.deepEqual(state.stored,assigned(2,5));
  });
  await t.test('stale cleanup cannot delete newer assignment',async t=>{
    const newer=assigned(2,5);
    const state=fault(t,'success','QuotaExceededError',newer);
    await clearM1V188PauseDraft(prior.careerId,0,85,1);
    assert.deepEqual(state.stored,newer);
    await clearM1V188PauseDraft(prior.careerId,0,5,2);
    assert.equal(state.stored,undefined);
  });
});
