import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const [executable,output]=process.argv.slice(2);
assert.ok(executable&&output,'browser executable and report path required');
const server=createServer((_,response)=>{
  response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  response.end('<!doctype html><title>Disposable quota probe</title><p>Quota probe</p>');
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const origin='http://127.0.0.1:'+server.address().port+'/';
async function until(fn,label){
  const end=Date.now()+30000;
  do{try{const value=await fn();if(value)return value;}catch{}await delay(250);}while(Date.now()<end);
  throw Error('Timed out: '+label);
}
async function inspect(mode){
  const profile=await mkdtemp(join(tmpdir(),'fcs-quota-'));
  const args=['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--disable-extensions','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
    '--user-data-dir='+profile,...(mode==='bounded'?[
      '--enable-features=StorageQuotaSettings:PoolSizeBytes/2097152/PoolSizeRatio/0.8',
      '--disable-features=StaticStorageQuota']:[]),'about:blank'];
  const browser=spawn(executable,args,{stdio:'ignore',windowsHide:true});
  let socket;
  try{
    const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]),'DevTools port');
    const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    const page=pages.find(p=>p.type==='page'&&p.webSocketDebuggerUrl);
    assert.ok(page);
    socket=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('CDP open timeout')),15000);
      socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
      socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('CDP open failed'));},{once:true});
    });
    let serial=0;
    async function send(method,params={}){
      const id=++serial;
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{socket.removeEventListener('message',receive);reject(Error('CDP '+method+' timeout'));},30000);
        function receive(event){
          const data=JSON.parse(String(event.data));
          if(data.id!==id)return;
          clearTimeout(timer);socket.removeEventListener('message',receive);
          if(data.error)reject(Error(JSON.stringify(data.error)));else resolve(data.result);
        }
        socket.addEventListener('message',receive);
        socket.send(JSON.stringify({id,method,params}));
      });
    }
    async function evaluate(expression){
      const reply=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      if(reply.exceptionDetails)throw Error(JSON.stringify(reply.exceptionDetails));
      return reply.result.value;
    }
    const nav=await send('Page.navigate',{url:origin});
    assert.equal(nav.errorText,undefined,'navigation failed');
    await until(()=>evaluate('document.title==="Disposable quota probe"&&location.origin==='+JSON.stringify(new URL(origin).origin)),'probe page');
    const result=await evaluate('('+async function(){
      const open=()=>new Promise((resolve,reject)=>{
        const request=indexedDB.open('fcs-quota-probe',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('state');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      });
      const write=async(db,large)=>new Promise(resolve=>{
        const tx=db.transaction('state','readwrite'),store=tx.objectStore('state');
        const errors=[];
        tx.oncomplete=()=>resolve({committed:true,errors});
        tx.onabort=()=>resolve({committed:false,errors,transactionError:tx.error?.name??null});
        const put=(value,key)=>{
          const req=store.put(value,key);
          req.onerror=()=>errors.push(req.error?.name??'unknown');
        };
        put(large?'changed':'healthy','marker');
        if(large){
          const payload=new Uint8Array(8*1024*1024);
          for(let i=0;i<payload.length;i+=65536)crypto.getRandomValues(payload.subarray(i,i+65536));
          put(payload,'large');
        }
      });
      const estimate=await navigator.storage.estimate();
      let db=await open();
      const baseline=await write(db,false);
      const attempt=await write(db,true);
      db.close();db=await open();
      const stored=await new Promise((resolve,reject)=>{
        const tx=db.transaction('state','readonly'),store=tx.objectStore('state');
        const marker=store.get('marker'),large=store.get('large');
        tx.oncomplete=()=>resolve({marker:marker.result,largeBytes:large.result?.byteLength??0});
        tx.onabort=()=>reject(tx.error);
      });
      db.close();
      return {userAgent:navigator.userAgent,secureContext:isSecureContext,estimate,baseline,attempt,stored};
    }.toString()+')()');
    return {mode,flags:args.filter(a=>a.startsWith('--enable-features')||a.startsWith('--disable-features')), ...result};
  }finally{
    socket?.close();browser.kill();await delay(800);
    await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:500});
  }
}
const report={platform:process.platform,maxPayloadBytes:8*1024*1024,scope:'primitive IndexedDB transaction; not game or release acceptance'};
try{
  report.control=await inspect('control');
  assert.equal(report.control.baseline.committed,true);
  assert.equal(report.control.attempt.committed,true);
  assert.deepEqual(report.control.stored,{marker:'changed',largeBytes:report.maxPayloadBytes});
  report.bounded=await inspect('bounded');
  assert.equal(report.bounded.baseline.committed,true);
  if(report.bounded.attempt.committed){
    report.status='QUOTA_NOT_REPRODUCED';
    throw Error('Candidate browser feature limit did not reject the bounded write');
  }
  assert.ok(report.bounded.attempt.errors.includes('QuotaExceededError')||
    report.bounded.attempt.transactionError==='QuotaExceededError','actual quota error required');
  assert.deepEqual(report.bounded.stored,{marker:'healthy',largeBytes:0});
  report.status='NATIVE_PRIMITIVE_QUOTA_ROLLBACK_PASS_NOT_GAME_ACCEPTANCE';
}catch(error){
  report.status??='BLOCKED_OR_FAILED';
  report.error=String(error);process.exitCode=1;
}finally{
  server.close();
  await writeFile(output,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}
