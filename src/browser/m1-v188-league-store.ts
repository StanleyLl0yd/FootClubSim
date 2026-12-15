import {loadInitialCareer} from './initial-career-store.js';
import {startM1V188LeagueJournal,validateM1V188LeagueJournal,
  applyM1V188LeagueMatch,changeM2LeagueDelegation,type M1V188Journal,
  inspectM2ExtraCompetition,playM2ExtraCompetitionMatch,
  type M1V188Request,type M2ExtraCompetitionJournal,type M2ExtraCompetitionGate}
  from '../core/m1-v188-league-source-journal.js';
import {isStableId} from '../core/identifiers.js';
import {sameCanonicalValue} from '../core/canonical-value.js';

const DATABASE='footclubsim-m1-v188';
const STORE='full-league-source-journals';
export type M1V188StorageCode='UNAVAILABLE'|'OPEN_FAILED'|
  'BLOCKED'|'STORAGE_FAILED'|'QUOTA_EXCEEDED'|'INVALID_ID'|
  'ALREADY_EXISTS'|'NOT_FOUND'|'CORRUPTED'|'STALE_REVISION'|
  'DOMAIN_REJECTED'|'EXTRA_STARTED'|'CONFLICT';
type ExtraError=Extract<M2ExtraCompetitionGate,{ok:false}>['error'];
export class M1V188StorageError extends Error{
  constructor(readonly code:M1V188StorageCode,
    readonly domainError?:ExtraError){
    super(domainError?code+': '+domainError:code);
    this.name='M1V188StorageError';
  }
}
const fail=(code:M1V188StorageCode,domain?:ExtraError)=>
  new M1V188StorageError(code,domain);
const quota=(e:unknown):boolean=>
  typeof e==='object'&&e!==null&&'name' in e&&
  e.name==='QuotaExceededError';
async function open():Promise<IDBDatabase>{
  if(typeof indexedDB==='undefined')throw fail('UNAVAILABLE');
  return new Promise((resolve,reject)=>{
    let req:IDBOpenDBRequest;
    try{req=indexedDB.open(DATABASE,1);}
    catch(error){reject(fail(quota(error)?'QUOTA_EXCEEDED':'UNAVAILABLE'));return;}
    let settled=false;
    const rejectOnce=(code:M1V188StorageCode)=>{
      if(settled)return;
      settled=true;reject(fail(code));
    };
    req.onupgradeneeded=()=>{
      if(!req.result.objectStoreNames.contains(STORE))
        req.result.createObjectStore(STORE);
    };
    req.onerror=()=>rejectOnce(quota(req.error)?'QUOTA_EXCEEDED':
      'OPEN_FAILED');
    req.onblocked=()=>rejectOnce('BLOCKED');
    req.onsuccess=()=>{
      if(settled){req.result.close();return;}
      settled=true;resolve(req.result);
    };
  });
}
async function transact<T>(mode:IDBTransactionMode,
  fn:(store:IDBObjectStore,abort:(e:M1V188StorageError)=>void,
    success:(v:T)=>void,error:(e:M1V188StorageError)=>void)=>void,
):Promise<T>{
  const db=await open();
  try{
    return await new Promise<T>((resolve,reject)=>{
      let tx:IDBTransaction;
      try{tx=db.transaction(STORE,mode);}
      catch(error){reject(fail(quota(error)?'QUOTA_EXCEEDED':
        'STORAGE_FAILED'));return;}
      let result:T|undefined,err:M1V188StorageError|null=null;
      const abort=(e:M1V188StorageError)=>{
        err=e;try{tx.abort();}catch{reject(e);}
      };
      tx.oncomplete=()=>err||result===undefined?
        reject(err??fail('STORAGE_FAILED')):resolve(result);
      tx.onabort=()=>reject(err??fail(quota(tx.error)?
        'QUOTA_EXCEEDED':'STORAGE_FAILED'));
      tx.onerror=()=>{};
      try{
        fn(tx.objectStore(STORE),abort,v=>{result=v;},
          e=>{err=e;});
      }catch(error){abort(fail(quota(error)?'QUOTA_EXCEEDED':
        'STORAGE_FAILED'));}
    });
  }finally{db.close();}
}
export async function createM1V188PersistedLeague(
  careerId:string):Promise<M1V188Journal>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  const initial=await loadInitialCareer(careerId);
  const first=startM1V188LeagueJournal(initial);
  if(!first.ok)throw fail('CORRUPTED');
  return transact('readwrite',(store,_abort,success,error)=>{
    const req=store.add(first.journal,careerId);
    req.onerror=()=>error(fail(req.error?.name==='ConstraintError'?
      'ALREADY_EXISTS':quota(req.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
    success(first.journal);
  });
}
export async function loadM1V188PersistedLeague(
  careerId:string):Promise<M1V188Journal>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  const initial=await loadInitialCareer(careerId);
  return transact('readonly',(store,abort,success,error)=>{
    const req=store.get(careerId);
    req.onsuccess=()=>{
      if(req.result===undefined){abort(fail('NOT_FOUND'));return;}
      const checked=validateM1V188LeagueJournal(initial,req.result);
      if(!checked.ok){abort(fail('CORRUPTED'));return;}
      success(checked.journal);
    };
    req.onerror=()=>error(fail(quota(req.error)?
      'QUOTA_EXCEEDED':'STORAGE_FAILED'));
  });
}
/** Read/replay/revision compare/write stay inside one readwrite IDB tx. */
export async function commitM1V188PersistedLeagueMatch(
  careerId:string,expectedRevision:number,request:M1V188Request,
):Promise<M1V188Journal>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  if(!Number.isSafeInteger(expectedRevision)||
      expectedRevision<0||expectedRevision>240)
    throw fail('DOMAIN_REJECTED');
  const initial=await loadInitialCareer(careerId);
  return transact('readwrite',(store,abort,success,error)=>{
    const read=store.get(careerId);
    read.onerror=()=>error(fail(quota(read.error)?
      'QUOTA_EXCEEDED':'STORAGE_FAILED'));
    read.onsuccess=()=>{
      if(read.result===undefined){abort(fail('NOT_FOUND'));return;}
      const prior=validateM1V188LeagueJournal(initial,read.result);
      if(!prior.ok){abort(fail('CORRUPTED'));return;}
      if(prior.journal.revision!==expectedRevision){
        abort(fail('STALE_REVISION'));return;
      }
      const next=applyM1V188LeagueMatch(
        initial,prior.journal,request);
      if(!next.ok){
        abort(fail('DOMAIN_REJECTED',next.error));return;
      }
      // An IDBObjectStore.put() can throw synchronously (including quota
      // enforcement) from this asynchronous get-success callback. It is
      // outside the transaction-constructor try/catch above: always abort
      // instead of leaving the commit Promise unsettled.
      let put:IDBRequest<IDBValidKey>;
      try{put=store.put(next.journal,careerId);}
      catch(reason){abort(fail(quota(reason)?'QUOTA_EXCEEDED':
        'STORAGE_FAILED'));return;}
      put.onerror=()=>error(fail(quota(put.error)?
        'QUOTA_EXCEEDED':'STORAGE_FAILED'));
      success(next.journal);
    };
  });
}

/** Assigning staff is a career-state transaction, not a local UI preference.
 * Compare both revisions and preserve every already committed fixture. */
export async function changeM2PersistedLeagueDelegation(
  careerId:string,expectedRevision:number,expectedDelegationRevision:number,
  assignment:unknown,
):Promise<M1V188Journal>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  const initial=await loadInitialCareer(careerId);
  return transact('readwrite',(store,abort,success,error)=>{
    const read=store.get(careerId);
    read.onerror=()=>error(fail(quota(read.error)?
      'QUOTA_EXCEEDED':'STORAGE_FAILED'));
    read.onsuccess=()=>{
      if(read.result===undefined){abort(fail('NOT_FOUND'));return;}
      const next=changeM2LeagueDelegation(initial,read.result,
        expectedRevision,expectedDelegationRevision,assignment);
      if(!next.ok){
        abort(next.error==='STALE_REVISION'?fail('STALE_REVISION'):
          next.error==='INVALID_JOURNAL'?fail('CORRUPTED'):
          fail('DOMAIN_REJECTED',next.error));return;
      }
      const persist=()=>{
        let put:IDBRequest<IDBValidKey>;
        try{put=store.put(next.journal,careerId);}
        catch(reason){abort(fail(quota(reason)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));return;}
        put.onerror=()=>error(fail(quota(put.error)?
          'QUOTA_EXCEEDED':'STORAGE_FAILED'));
        success(next.journal);
      };
      // The separate stage pins the final delegation contract. Until the
      // stage has its own versioned delegation history, freeze it once played.
      if(next.journal.revision!==240){persist();return;}
      const extra=store.get(extraKey(careerId));
      extra.onerror=()=>error(fail(quota(extra.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
      extra.onsuccess=()=>{
        if(extra.result!==undefined)abort(fail('EXTRA_STARTED'));
        else persist();
      };
    };
  });
}

/** Import only a fully source-replayed journal, without replacing another
 * saved season. Exact idempotent retries are handled by backup orchestration.
 */
export async function restoreM1V188PersistedLeague(
  careerId:string,untrusted:unknown,
):Promise<M1V188Journal>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  const initial=await loadInitialCareer(careerId);
  const checked=validateM1V188LeagueJournal(initial,untrusted);
  if(!checked.ok||checked.journal.careerId!==careerId)
    throw fail('CORRUPTED');
  return transact('readwrite',(objectStore,_abort,success,error)=>{
    const req=objectStore.add(checked.journal,careerId);
    req.onerror=()=>error(fail(
      req.error?.name==='ConstraintError'?'ALREADY_EXISTS':
        quota(req.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
    success(checked.journal);
  });
}


/** Array keys cannot collide with any existing string career ID. No
 * database upgrade or rewrite of an ordinary journal is required. */
const extraKey=(careerId:string):IDBValidKey=>[careerId,'m2-extra-v1'];
export type M1V188PersistedCareer=Readonly<{
  journal:M1V188Journal;extra?:M2ExtraCompetitionJournal;
}>;
type Abort=(e:M1V188StorageError)=>void;
function readCareerPair(store:IDBObjectStore,careerId:string,abort:Abort,
  error:Abort,ready:(regular:unknown,extra:unknown)=>void):void{
  const regular=store.get(careerId);
  const extra=store.get(extraKey(careerId));
  let received=0;
  const receive=()=>{
    if(++received!==2)return;
    try{ready(regular.result,extra.result);}
    catch(reason){abort(fail(quota(reason)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));}
  };
  regular.onerror=()=>error(fail(quota(regular.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
  extra.onerror=()=>error(fail(quota(extra.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
  regular.onsuccess=receive;
  extra.onsuccess=receive;
}
function checkedCareer(initial:Awaited<ReturnType<typeof loadInitialCareer>>,
  regular:unknown,extra:unknown):M1V188PersistedCareer|null{
  const checked=validateM1V188LeagueJournal(initial,regular);
  if(!checked.ok)return null;
  if(extra===undefined)return {journal:checked.journal};
  const stage=inspectM2ExtraCompetition(initial,checked.journal,extra);
  if(!stage.ok||stage.journal.revision===0)return null;
  return {journal:checked.journal,extra:stage.journal};
}
/** Both records come from the same readonly transaction snapshot. */
export async function loadM1V188PersistedCareer(
  careerId:string,
):Promise<M1V188PersistedCareer>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  const initial=await loadInitialCareer(careerId);
  return transact('readonly',(store,abort,success,error)=>{
    readCareerPair(store,careerId,abort,error,(regular,extra)=>{
      if(regular===undefined){
        abort(fail(extra===undefined?'NOT_FOUND':'CORRUPTED'));return;
      }
      const checked=checkedCareer(initial,regular,extra);
      if(!checked){abort(fail('CORRUPTED'));return;}
      success(checked);
    });
  });
}
/** Compare stage AND delegation revisions inside the same readwrite
 * transaction as the ordinary journal. Only the extra key is written. */
export async function commitM2PersistedExtraCompetitionMatch(
  careerId:string,expectedRevision:number,expectedDelegationRevision:number,
  managedXI:unknown=undefined,manager:unknown=[],coachingChoices:unknown=[],
):Promise<Extract<M2ExtraCompetitionGate,{ok:true}>>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=120||
      !Number.isSafeInteger(expectedDelegationRevision)||expectedDelegationRevision<0)
    throw fail('DOMAIN_REJECTED');
  const initial=await loadInitialCareer(careerId);
  return transact('readwrite',(store,abort,success,error)=>{
    readCareerPair(store,careerId,abort,error,(regular,extra)=>{
      if(regular===undefined){
        abort(fail(extra===undefined?'NOT_FOUND':'CORRUPTED'));return;
      }
      const checked=checkedCareer(initial,regular,extra);
      if(!checked){abort(fail('CORRUPTED'));return;}
      if((checked.extra?.revision??0)!==expectedRevision||
          (checked.journal.delegation?.revision??0)!==expectedDelegationRevision){
        abort(fail('STALE_REVISION'));return;
      }
      const next=playM2ExtraCompetitionMatch(initial,checked.journal,
        checked.extra,expectedRevision,managedXI,manager,coachingChoices);
      if(!next.ok){
        abort(fail(next.error==='STALE_EXTRA_REVISION'?'STALE_REVISION':'DOMAIN_REJECTED',
          next.error));return;
      }
      const put=store.put(next.journal,extraKey(careerId));
      put.onerror=()=>error(fail(quota(put.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
      success(next);
    });
  });
}
/** Restore the ordinary/extra pair atomically within the existing league
 * store. Identical retries succeed; no partial or conflicting career
 * can be overwritten or silently augmented by a different archive. */
export async function restoreM1V188PersistedCareer(
  careerId:string,regular:unknown,extra:unknown=undefined,
):Promise<M1V188PersistedCareer>{
  if(!isStableId(careerId))throw fail('INVALID_ID');
  const initial=await loadInitialCareer(careerId);
  const wanted=checkedCareer(initial,regular,extra);
  if(!wanted)throw fail('CORRUPTED');
  return transact('readwrite',(store,abort,success,error)=>{
    readCareerPair(store,careerId,abort,error,(oldRegular,oldExtra)=>{
      if(oldRegular!==undefined||oldExtra!==undefined){
        const present=checkedCareer(initial,oldRegular,oldExtra);
        if(!present||!sameCanonicalValue(present,wanted)){
          abort(fail('CONFLICT'));return;
        }
        success(present);return;
      }
      const add=(value:unknown,key:IDBValidKey)=>{
        const req=store.add(value,key);
        req.onerror=()=>error(fail(req.error?.name==='ConstraintError'?'CONFLICT':
          quota(req.error)?'QUOTA_EXCEEDED':'STORAGE_FAILED'));
      };
      add(wanted.journal,careerId);
      if(wanted.extra)add(wanted.extra,extraKey(careerId));
      success(wanted);
    });
  });
}
