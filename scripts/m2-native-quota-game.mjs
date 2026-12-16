import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function exerciseM2QuotaGame({evaluate,waitText,click,clickSeason,setupManager,send,until,profile}){
  const report={scope:'native Chrome actual game CAS, export and recovery; not full release acceptance',
    browserFlags:['StorageQuotaSettings:PoolSizeBytes/2097152/PoolSizeRatio/0.8','disable StaticStorageQuota']};
  const run=(fn,...args)=>evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
  const snapshot=()=>run(async()=>{
    const read=async(name,store)=>new Promise((resolve,reject)=>{
      const request=indexedDB.open(name,1);
      request.onupgradeneeded=()=>{request.transaction.abort();reject(Error('Expected existing database '+name));};
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction(store,'readonly'),obj=tx.objectStore(store);
        const keys=obj.getAllKeys(),values=obj.getAll();
        tx.oncomplete=()=>{db.close();resolve({keys:keys.result,values:values.result});};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    });
    return {initial:await read('footclubsim-m0','initial-careers'),
      league:await read('footclubsim-m1-v188','full-league-source-journals')};
  });
  const writeReport=()=>writeFile(process.env.FOOTCLUBSIM_QUOTA_GAME_REPORT,JSON.stringify(report,null,2)+'\n');
  try{
    await waitText('Начните свою карьеру');
    await setupManager('Тренер проверки места');
    assert.equal(await evaluate("document.querySelector('#pack-select').value"),'registered-league');
    await click('Создать стартовую карьеру');
    await waitText('Карьера создана. При запуске сезона она автоматически сохранится в браузере.');
    await click('Сохранить в браузере');
    await waitText('Начальная карьера записана в IndexedDB');
    await clickSeason('Начать или продолжить сезон');
    await waitText('Сезон проверен и загружен. Сыграно матчей: 0 из 240.');
    const before=await snapshot();
    assert.equal(before.initial.keys.length,1);
    const id=before.initial.keys[0];
    assert.deepEqual(before.league.keys,[id]);
    assert.equal(before.league.values[0].revision,0);
    await clickSeason('Рассчитать матч');
    await waitText('Результат рассчитан. Подтвердите запись');
    // Observe only real transaction aborts; no fault injection, no modification of error or result.
    report.initialQuota=await run(async()=>{
      const original=IDBDatabase.prototype.transaction;
      window.fcsQuotaAborts=[];
      IDBDatabase.prototype.transaction=function(...args){
        const tx=Reflect.apply(original,this,args);
        if(this.name==='footclubsim-m1-v188'&&tx.mode==='readwrite')
          tx.addEventListener('abort',()=>window.fcsQuotaAborts.push({db:this.name,error:tx.error?.name??null}),{once:true});
        return tx;
      };
      return navigator.storage.estimate();
    });
    report.filler=await run(async()=>{
      const db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('fcs-disposable-quota-filler',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('chunks');
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      let bytes=0,index=0,coarseError=null,fineError=null;
      async function add(size){
        const payload=new Uint8Array(size);crypto.getRandomValues(payload);
        return new Promise(resolve=>{
          const tx=db.transaction('chunks','readwrite');
          let requestError=null;
          const req=tx.objectStore('chunks').add(payload,index);
          req.onerror=()=>{requestError=req.error?.name??null;};
          tx.oncomplete=()=>resolve(null);
          tx.onabort=()=>resolve(tx.error?.name??requestError??'unknown');
        });
      }
      try{
        for(const size of [65536,1024]){
          let failed=null;
          while(bytes+size<=2*1024*1024&&index<2048){
            const error=await add(size);
            if(error){failed=error;break;}
            bytes+=size;index++;
          }
          if(size===65536)coarseError=failed;else fineError=failed;
        }
        return {bytes,records:index,coarseError,fineError,estimate:await navigator.storage.estimate()};
      }finally{db.close();}
    });
    assert.equal(report.filler.coarseError,'QuotaExceededError');
    assert.equal(report.filler.fineError,'QuotaExceededError');
    await clickSeason('Подтвердить и сохранить');
    await waitText('Запись не подтверждена: QUOTA_EXCEEDED');
    report.failure=await evaluate("document.querySelector('.season-panel > p[role=status]').textContent");
    assert.ok(report.failure.includes('Показано актуальное сохранение, без перезаписи'));
    report.nativeAborts=await evaluate('window.fcsQuotaAborts');
    assert.ok(report.nativeAborts.some(event=>event.db==='footclubsim-m1-v188'&&event.error==='QuotaExceededError'));
    assert.deepEqual(await snapshot(),before,'failed actual match transaction must not change either store');
    assert.equal(await evaluate("Number(document.querySelector('.season-progress').value)"),0);
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:profile,eventsEnabled:true});
    await click('Скачать полную карьеру');
    await waitText('Полный архив создан: стартовая карьера');
    const archive=await until(async()=>{
      const json=await readFile(join(profile,'footclubsim-'+id+'-full-career.json'),'utf8');
      return json.endsWith('}')?json:null;
    },'native archive download despite quota');
    const envelope=JSON.parse(archive);
    assert.equal(envelope.careerId,id);
    assert.equal(envelope.initialPayload,before.initial.values[0]);
    assert.deepEqual(JSON.parse(envelope.journalPayload),before.league.values[0]);
    report.archive={bytes:Buffer.byteLength(archive),sha256:createHash('sha256').update(archive).digest('hex'),
      exactStoredCareer:true};
    // Free only our isolated filler database, never any actual game records.
    assert.equal(await run(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.deleteDatabase('fcs-disposable-quota-filler');
      req.onsuccess=()=>resolve(true);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('filler blocked'));
    })),true);
    assert.deepEqual(await snapshot(),before);
    await clickSeason('Рассчитать матч');
    await waitText('Результат рассчитан. Подтвердите запись');
    await clickSeason('Подтвердить и сохранить');
    const revision=await until(async()=>{
      const result=await evaluate("({revision:Number(document.querySelector('.season-progress').value),status:document.querySelector('.season-panel > p[role=status]').textContent})");
      return result.revision>0&&result.status.startsWith('Теперь очередь вашего клуба')?result.revision:null;
    },'actual match retry and opponents commit',120000);
    const after=await snapshot();
    assert.deepEqual(after.initial,before.initial);
    assert.deepEqual(after.league.keys,[id]);
    assert.equal(after.league.values[0].revision,revision);
    await send('Page.reload',{ignoreCache:true});
    await waitText('Создайте тренера, выберите клуб');
    await click('Загрузить карьеру →');
    await until(()=>run(id=>[...document.querySelector('#career-saved-select').options]
      .some(option=>option.value===id),id),'exact saved career listed after quota retry');
    assert.equal(await run(id=>{
      const select=document.querySelector('#career-saved-select');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,id);
      select.dispatchEvent(new Event('change',{bubbles:true}));
      return select.value===id;
    },id),true);
    await click('Восстановить из браузера');
    await until(async()=>{
      const status=await evaluate("document.querySelector('.shell > .status')?.textContent??''");
      if(status.startsWith('Восстановление отклонено'))throw Error(status);
      return status.startsWith('Стартовая карьера восстановлена и проверена по SHA-256')?status:null;
    },'exact saved career restored after quota retry');
    await clickSeason('Начать или продолжить сезон');
    await waitText('Сезон проверен и загружен. Сыграно матчей: '+revision+' из 240.');
    assert.deepEqual(await snapshot(),after);
    report.status='NATIVE_GAME_QUOTA_ROLLBACK_EXPORT_RETRY_PASS';
    report.revisionBefore=0;report.revisionAfter=revision;report.reloaded=true;
  }catch(error){
    report.status='BLOCKED_OR_FAILED';report.error=String(error);throw error;
  }finally{
    await writeReport();console.log('M2_NATIVE_GAME_QUOTA',JSON.stringify(report));
  }
}
