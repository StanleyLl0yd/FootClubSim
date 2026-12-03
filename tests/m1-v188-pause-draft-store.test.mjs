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
function fault(t,stage,name='QuotaExceededError'){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,'indexedDB',descriptor);
    else delete globalThis.indexedDB;
  });
  const state={closed:false,aborted:false,stored:structuredClone(prior)};
  const error=new DOMException('synthetic IDB failure',name);
  const tx={
    error:null,
    abort(){
      state.aborted=true;
      queueMicrotask(()=>tx.onabort?.());
    },
    objectStore(){return store;},
  };
  const mutation=kind=>{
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
      });
      return req;
    },
    put(){return mutation('put');},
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
