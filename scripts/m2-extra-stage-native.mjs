import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const WAIT=10*60_000;
async function until(read,label){
  const deadline=Date.now()+WAIT;
  do{
    const found=await read();
    if(found)return found;
    await delay(250);
  }while(Date.now()<deadline);
  throw Error('Timed out: '+label);
}

/** Native UI + real IndexedDB + OS-selected files. The controlled
 * projection, if used, is a separate build-time test seam only. */
export async function exerciseM2ExtraStageNative({evaluate,reload,download,importArchive,browser}){
  assert.ok(process.env.FOOTCLUBSIM_EXTRA_FIXTURE_DIR);
  const directory=resolve(process.env.FOOTCLUBSIM_EXTRA_FIXTURE_DIR);
  const fixture=JSON.parse(await readFile(join(directory,'fixture.json'),'utf8'));
  const inputPath=join(directory,'regular.json');
  const input=JSON.parse(await readFile(inputPath,'utf8'));
  assert.equal(input.version,1);
  assert.equal(input.careerId,fixture.careerId);
  const run=(fn,...args)=>evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
  const pageStatus=()=>evaluate('document.querySelector(".shell > .status")?.textContent.trim()??""');
  const waitPage=(prefix)=>until(async()=>{
    const status=await pageStatus();
    if(status.startsWith(prefix))return status;
    if(/^(Ошибка|Импорт .* отклонён|Полный экспорт не выполнен)/u.test(status))throw Error(status);
    return null;
  },prefix);
  async function click(label,region='.shell'){
    assert.equal(await run((name,scope)=>{
      const element=[...document.querySelectorAll(scope+' button')]
        .find(node=>node.textContent.trim()===name&&!node.disabled&&!node.closest('[hidden]'));
      if(!element)return false;
      element.click();return true;
    },label,region),true,'Unavailable '+label);
  }
  async function league(){
    await until(()=>run(()=>{
      const node=document.querySelector('[aria-label="Управление клубом"] a[href="#club-league"]');
      if(!node)return false;
      if(node.getAttribute('aria-current')!=='location')node.click();
      return true;
    }),'league navigation');
    await until(()=>run(()=>!document.querySelector('#club-league')?.hidden&&
      document.querySelector('#club-league')?.getClientRects().length),'visible league');
  }
  const stageSelector='[aria-label="Игровой этап дополнительного соревнования"]';
  const stageText=()=>run(selector=>document.querySelector(selector)?.textContent??'',stageSelector);
  const waitStage=(revision)=>until(async()=>{
    const state=await stageText();
    if(state.includes('Сыграно: '+revision+' из '+fixture.plan.fixtures.length))return state;
    const failure=await run(()=>[...document.querySelectorAll('[data-extra-competition] [role=alert]')]
      .map(node=>node.textContent).join('; '));
    if(failure)throw Error(failure);
    return null;
  },'extra stage revision '+revision);
  async function start(){
    await click('Начать или продолжить сезон','.season-panel');
    await until(()=>run(()=>document.querySelector('.season-panel progress')?.value===240),'regular revision 240');
    await league();
  }
  async function resetAndRestore(path,extraRevision){
    assert.equal(await evaluate('Promise.all(["footclubsim-m0","footclubsim-m1-v188"].map(name=>new Promise(resolve=>{'+
      'const request=indexedDB.deleteDatabase(name);request.onsuccess=()=>resolve(true);'+
      'request.onerror=request.onblocked=()=>resolve(false)}))).then(result=>result.every(Boolean))'),true);
    await reload();
    await waitPage('Создайте тренера, выберите клуб');
    await click('Загрузить карьеру →');
    await importArchive({path,filename:'regular.json'});
    await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.');
    await start();
    await waitStage(extraRevision);
  }
  const table=()=>run(()=>[...document.querySelectorAll('tr[data-standing-club]')].map(row=>({
    clubId:row.dataset.standingClub,position:row.cells[0].textContent.trim(),
    totals:[...row.cells].slice(2).map(cell=>cell.textContent.trim()),
  })));
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await importArchive({path:inputPath,filename:'regular.json'});
  await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.');
  await start();
  await waitStage(0);
  const before=await table();
  assert.equal(before.length,16);
  const choices=[];
  for(const [index,match] of fixture.plan.fixtures.entries()){
    const own=match.homeClubId===fixture.selectedClubId||match.awayClubId===fixture.selectedClubId;
    if(own){
      const choice=await run(()=>{
        const field=document.querySelector('[aria-label="Следующий дополнительный матч"] fieldset');
        if(!field)return null;
        const selectors=[...field.querySelectorAll('ol select')];
        const selects=[...field.querySelectorAll('select')];
        const preset=selects.at(-1);
        if(selectors.length!==11||!preset||preset.disabled)return null;
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(preset,'attack');
        preset.dispatchEvent(new Event('change',{bubbles:true}));
        const benchChoices=[...field.querySelectorAll('.extra-bench-choices input[type=checkbox]')];
        if(!benchChoices.length)return null;
        const selected=benchChoices.find(node=>node.checked&&!node.disabled);
        if(!selected)return null;
        const initialBenchCount=benchChoices.filter(node=>node.checked).length;
        selected.click();
        return {starters:selectors.map(node=>node.value),initialBenchCount};
      });
      assert.equal(choice?.starters.length,11,'Managed XI must be shown for own extra fixture');
      const bench=await run(()=>[...document.querySelectorAll('.extra-bench-choices input[type=checkbox]')]
        .filter(node=>node.checked).map(node=>node.parentElement.textContent.trim()));
      assert.equal(bench.length,choice.initialBenchCount-1,'Manual removal must not silently refill the bench');
      choices.push({fixtureId:match.id,starters:choice.starters,benchCount:bench.length});
    }
    await click('Сыграть дополнительный матч',stageSelector);
    await waitStage(index+1);
  }
  if(fixture.controlled)assert.ok(choices.length>0);
  const visibleCalendar=await run(()=>[...document.querySelectorAll('[data-extra-fixture]')].map(node=>({
    id:node.dataset.extraFixture,played:node.dataset.extraPlayed,
  })));
  assert.deepEqual(visibleCalendar,fixture.plan.fixtures.map(match=>({id:match.id,played:'true'})));
  const reportOptions=await run(()=>[...document.querySelectorAll('[aria-label="Протокол дополнительного матча"] option')].map(node=>node.value));
  assert.deepEqual(reportOptions,fixture.plan.fixtures.map(match=>match.id));
  const final=await table();
  assert.equal(final.length,16);
  for(const row of final){
    assert.deepEqual(row.totals,before.find(item=>item.clubId===row.clubId).totals,
      'Extra stage must not rewrite regular sporting totals');
  }
  const archive=await download({click,waitPage,filename:'footclubsim-'+fixture.careerId+'-full-career.json'});
  const envelope=JSON.parse(archive.json);
  assert.equal(envelope.version,2);
  assert.equal(envelope.initialPayload,input.initialPayload);
  assert.equal(envelope.journalPayload,input.journalPayload);
  const extra=JSON.parse(envelope.extraPayload);
  assert.equal(extra.revision,fixture.plan.fixtures.length);
  assert.deepEqual(extra.entries.map(entry=>entry.fixtureId),fixture.plan.fixtures.map(match=>match.id));
  for(const choice of choices){
    const source=extra.entries.find(entry=>entry.fixtureId===choice.fixtureId).source;
    assert.deepEqual(source.managedXI.starters,choice.starters);
    assert.equal(source.managedXI.tactics.mentality,1);
    assert.equal(source.managedXI.tactics.pressing,70);
    assert.equal(source.managedXI.bench.length,choice.benchCount);
  }
  // Independent points oracle, not the application placement helper.
  const expected=new Map(before.map(row=>[row.clubId,row.position]));
  for(const group of fixture.plan.groups){
    const points=new Map(group.clubIds.map(id=>[id,0]));
    for(const entry of extra.entries){
      const match=fixture.plan.fixtures.find(item=>item.id===entry.fixtureId);
      if(match.groupPosition!==group.position)continue;
      const home=entry.result.report.home.goals,away=entry.result.report.away.goals;
      points.set(match.homeClubId,points.get(match.homeClubId)+(home>away?3:Number(home===away)));
      points.set(match.awayClubId,points.get(match.awayClubId)+(away>home?3:Number(home===away)));
    }
    for(const id of group.clubIds){
      const p=points.get(id),values=[...points.values()];
      const start=group.position+values.filter(value=>value>p).length;
      const end=start+values.filter(value=>value===p).length-1;
      expected.set(id,start===end?String(start):start+'–'+end+'*');
    }
  }
  for(const row of final)assert.equal(row.position,expected.get(row.clubId));
  await importArchive({...archive,selector:'#verify-full-file'});
  await waitPage('Выбранный полный архив проверен: 240 из 240 матчей.');
  assert.deepEqual(await table(),final);
  await resetAndRestore(archive.path,extra.revision);
  assert.deepEqual(await table(),final,'Restored native placements must match saved stage');
  const restored=await run(async id=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('footclubsim-m1-v188',1);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('full-league-source-journals','readonly');
      const store=tx.objectStore('full-league-source-journals');
      const regular=store.get(id),extra=store.get([id,'m2-extra-v1']);
      tx.oncomplete=()=>{db.close();resolve({regular:regular.result,extra:extra.result});};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  }),fixture.careerId);
  assert.deepEqual(restored.regular,JSON.parse(input.journalPayload));
  assert.deepEqual(restored.extra,extra);
  const result={status:fixture.controlled?'CONTROLLED_RANK_GROUP_NATIVE_PASS_NOT_NATURAL':
    'NATURAL_TIED_CAREER_NATIVE_PASS',browser,seed:fixture.seed,
    controlled:fixture.controlled,regularFixtures:240,extraFixtures:extra.revision,
    manualMatches:choices.length,archiveBytes:Buffer.byteLength(archive.json),
    nativeIndexedDB:true,nativeDownload:true,nativeFileRestore:true,regularUnchanged:true};
  await writeFile(join(directory,'restored-v2.json'),archive.json);
  await writeFile(join(directory,'native-result.json'),JSON.stringify(result,null,2)+'\n');
  console.log('M2_EXTRA_NATIVE',JSON.stringify(result));
}
