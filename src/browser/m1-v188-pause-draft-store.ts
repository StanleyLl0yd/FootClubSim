import {isStableId} from '../core/identifiers.js';
import {parseM1V188PauseDraft,M1_V188_PAUSE_DRAFT_SCHEMA,
  type M1V188PauseDraft} from '../core/m1-v188-pause-draft.js';

/** Advisory pause drafts live in their own DB, never in the
 * authoritative v188 journal and its readwrite CAS transaction.
 */
const DB='footclubsim-m1-v188-pause-drafts',STORE='pause-checkpoints';
export type M1V188PauseStoreCode='UNAVAILABLE'|'OPEN_FAILED'|
  'BLOCKED'|'STORAGE_FAILED'|'QUOTA_EXCEEDED'|'INVALID_DRAFT'|
  'CORRUPTED_DRAFT'|'STALE_DRAFT';
export class M1V188PauseStoreError extends Error{
  constructor(readonly code:M1V188PauseStoreCode){
    super(code);this.name='M1V188PauseStoreError';
  }
}
const fail=(code:M1V188PauseStoreCode)=>new M1V188PauseStoreError(code);
const storageCode=(e:unknown):M1V188PauseStoreCode=>
  e instanceof DOMException&&e.name==='QuotaExceededError'?
    'QUOTA_EXCEEDED':'STORAGE_FAILED';
async function open():Promise<IDBDatabase>{
  if(typeof indexedDB==='undefined')throw fail('UNAVAILABLE');
  return new Promise((resolve,reject)=>{
    let request:IDBOpenDBRequest;
    try{request=indexedDB.open(DB,1);}
    catch{reject(fail('UNAVAILABLE'));return;}
    let settled=false;
    const rejectOnce=(code:M1V188PauseStoreCode)=>{
      if(settled)return;settled=true;reject(fail(code));
    };
    request.onupgradeneeded=()=>{
      if(!request.result.objectStoreNames.contains(STORE))
        request.result.createObjectStore(STORE);
    };
    request.onerror=()=>rejectOnce('OPEN_FAILED');
    request.onblocked=()=>rejectOnce('BLOCKED');
    request.onsuccess=()=>{
      if(settled){request.result.close();return;}
      settled=true;resolve(request.result);
    };
  });
}
async function transact<T>(mode:IDBTransactionMode,
  work:(store:IDBObjectStore,done:(result:T)=>void,
    abort:(code:M1V188PauseStoreCode)=>void)=>void):Promise<T>{
  const db=await open();
  try{
    return await new Promise<T>((resolve,reject)=>{
      let tx:IDBTransaction;
      try{tx=db.transaction(STORE,mode);}
      catch(e){reject(fail(storageCode(e)));return;}
      let result:T|undefined,code:M1V188PauseStoreCode|null=null;
      const abort=(why:M1V188PauseStoreCode)=>{
        code=why;try{tx.abort();}catch{reject(fail(why));}
      };
      tx.oncomplete=()=>result===undefined?
        reject(fail('STORAGE_FAILED')):resolve(result);
      tx.onabort=()=>reject(fail(code??storageCode(tx.error)));
      tx.onerror=()=>{};
      try{work(tx.objectStore(STORE),v=>{result=v;},abort);}
      catch(e){abort(storageCode(e));}
    });
  }finally{db.close();}
}
/** Order only parsed advisory drafts. A changed assignment invalidates
 * the older uncommitted preparation, even at the same match revision. */
const authorityRevision=(draft:M1V188PauseDraft)=>draft.managedXI?.authority?.revision??0;
const compare=(a:M1V188PauseDraft,b:M1V188PauseDraft)=>
  a.expectedRevision-b.expectedRevision||
  authorityRevision(a)-authorityRevision(b)||a.pauseMinute-b.pauseMinute;
/** Reject older pauses or conflicting same-position snapshots, even when
 * a second tab tries to overwrite them. Compare+write is one IDB tx.
 */
export async function saveM1V188PauseDraft(
  raw:M1V188PauseDraft):Promise<void>{
  const draft=parseM1V188PauseDraft(raw);
  if(!draft||!isStableId(draft.careerId))throw fail('INVALID_DRAFT');
  await transact('readwrite',(store,done,abort)=>{
    const req=store.get(draft.careerId);
    req.onsuccess=()=>{
      const rawPrior:unknown=req.result;
      const prior=rawPrior===undefined?null:
        parseM1V188PauseDraft(rawPrior);
      // A new explicit pause may replace an unrecoverable advisory draft.
      // Do not overwrite an unknown schema (for example after downgrade),
      // or bypass the revision/minute comparison for any valid draft.
      if(!prior&&typeof rawPrior==='object'&&rawPrior!==null&&
          'schemaVersion' in rawPrior&&
          rawPrior.schemaVersion!==M1_V188_PAUSE_DRAFT_SCHEMA){
        abort('CORRUPTED_DRAFT');return;
      }
      if(prior&&compare(prior,draft)>0){
        abort('STALE_DRAFT');return;
      }
      if(prior&&compare(prior,draft)===0){
        // Idempotent retry is safe; conflicting same-minute writes are not.
        if(JSON.stringify(prior)!==JSON.stringify(draft)){
          abort('STALE_DRAFT');return;
        }
        done(true);return;
      }
      try{
        const put=store.put(draft,draft.careerId);
        put.onsuccess=()=>done(true);
      }catch(e){abort(storageCode(e));}
    };
  });
}
/** Return RAW data for independent replay and tamper detection. */
export async function loadM1V188PauseDraft(
  careerId:string):Promise<unknown|null>{
  if(!isStableId(careerId))throw fail('INVALID_DRAFT');
  return transact('readonly',(store,done)=>{
    const req=store.get(careerId);
    req.onsuccess=()=>done(req.result===undefined?null:req.result);
  });
}
/** Cleanup is best-effort. Never delete a newer pause at a later
 * revision or minute that another tab saved concurrently.
 */
export async function clearM1V188PauseDraft(
  careerId:string,revision:number,minute:number=85,
  assignmentRevision:number=0):Promise<void>{
  if(!isStableId(careerId)||!Number.isSafeInteger(revision)||
      !Number.isSafeInteger(minute)||!Number.isSafeInteger(assignmentRevision)||
      assignmentRevision<0||assignmentRevision>1_000_000)throw fail('INVALID_DRAFT');
  await transact('readwrite',(store,done,abort)=>{
    const req=store.get(careerId);
    req.onsuccess=()=>{
      if(req.result===undefined){done(true);return;}
      const prior=parseM1V188PauseDraft(req.result);
      if(!prior){abort('CORRUPTED_DRAFT');return;}
      if(prior.expectedRevision>revision||
          prior.expectedRevision===revision&&(authorityRevision(prior)>assignmentRevision||
            authorityRevision(prior)===assignmentRevision&&prior.pauseMinute>minute)){
        done(true);return;
      }
      try{
        const del=store.delete(careerId);
        del.onsuccess=()=>done(true);
      }catch(e){abort(storageCode(e));}
    };
  });
}
