import assert from 'node:assert/strict';
import {readFile,writeFile,unlink} from 'node:fs/promises';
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
  const table=()=>run(()=>[...document.querySelectorAll('tr[data-standing-club]')].map(row=>({
    clubId:row.dataset.standingClub,position:row.cells[0].textContent.trim(),
    totals:[...row.cells].slice(2).map(cell=>cell.textContent.trim()),
  })));
  const initial=JSON.parse(JSON.parse(input.initialPayload).payload);
  const ownPlayers=new Map(initial.catalog.players.map(p=>[p.id,p]));
  const snapshot=()=>run(async id=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('footclubsim-m1-v188',1);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('full-league-source-journals','readonly');
      const store=tx.objectStore('full-league-source-journals');
      const regular=store.get(id),extra=store.get([id,'m2-extra-v1']);
      const draft=store.get([id,'m2-extra-pause-v1']);
      tx.oncomplete=()=>{db.close();resolve({regular:regular.result??null,extra:extra.result??null,draft:draft.result??null});};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  }),fixture.careerId);
  const waitButton=label=>until(()=>run((selector,name)=>[...document.querySelectorAll(selector+' button')]
    .some(node=>node.textContent.trim()===name&&!node.disabled&&!node.closest('[hidden]')),stageSelector,label),label);
  const setSelect=(selector,value)=>run((selector,value)=>{
    const element=document.querySelector(selector);
    if(!element||element.disabled)return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(element,value);
    element.dispatchEvent(new Event('change',{bubbles:true}));
    return element.value===value;
  },selector,value);
  const halfText=()=>run(()=>[...document.querySelectorAll('[aria-label="Следующий дополнительный матч"] fieldset')]
    .find(el=>el.querySelector('legend')?.textContent.includes('Перерыв'))?.querySelector('p')?.textContent??'');
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await importArchive({path:inputPath,filename:'regular.json'});
  await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.');
  await start();
  await waitStage(0);
  assert.ok(fixture.plan.fixtures[0].homeClubId===fixture.selectedClubId||
    fixture.plan.fixtures[0].awayClubId===fixture.selectedClubId,'fixture must involve managed club');
  await waitButton('Сыграть до перерыва');
  await click('Сыграть до перерыва',stageSelector);
  const shown=await until(halfText,'actual halftime score');
  const before=await snapshot();
  assert.ok(before.draft);
  assert.equal(before.extra,null);
  assert.deepEqual(before.regular,JSON.parse(input.journalPayload));
  assert.equal(before.draft.expectedRevision,240);
  assert.equal(before.draft.pauseMinute,45);
  assert.ok(before.draft.playedPrefix.length>0);
  assert.ok(before.draft.playedPrefix.every(event=>event.elapsedSeconds<2700));
  assert.equal(Object.hasOwn(before.draft,'result'),false);
  assert.equal(Object.hasOwn(before.draft,'proposal'),false);
  // Restore through the ordinary real UI after actual browser reload.
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await until(()=>run(id=>[...document.querySelector('#career-saved-select').options]
    .some(option=>option.value===id),fixture.careerId),'saved career listed');
  assert.equal(await setSelect('#career-saved-select',fixture.careerId),true);
  await click('Восстановить из браузера');
  await waitPage('Стартовая карьера восстановлена');
  await start();
  assert.equal(await until(halfText,'replayed halftime score'),shown);
  assert.deepEqual(await snapshot(),before,'reload must not rewrite advisory or authoritative data');
  // Select a real legal outfield substitution from the displayed choices.
  assert.equal(await run(()=>{
    const field=[...document.querySelectorAll('[aria-label="Следующий дополнительный матч"] fieldset')]
      .find(el=>el.querySelector('legend')?.textContent.includes('Перерыв'));
    const box=field?.querySelector('input[type=checkbox]');
    if(!box||box.disabled)return false;
    box.click();return true;
  }),true);
  const fieldSelector='[aria-label="Следующий дополнительный матч"] fieldset';
  const options=await run(selector=>{
    const selects=[...document.querySelectorAll(selector+' select')];
    return [...(selects[1]?.options??[])].map(option=>option.value);
  },fieldSelector);
  const out=options.find(id=>ownPlayers.get(id)?.primaryPosition!=='GK');
  assert.ok(out);
  assert.equal(await setSelect(fieldSelector+' select:nth-of-type(1)','attack'),true);
  // Selects are nested in distinct labels, so use indexed DOM selection.
  const selected=await run((selector,id)=>{
    const select=document.querySelectorAll(selector+' select')[1];
    if(!select)return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,id);
    select.dispatchEvent(new Event('change',{bubbles:true}));return select.value===id;
  },fieldSelector,out);
  assert.equal(selected,true);
  const incoming=await run(selector=>document.querySelectorAll(selector+' select')[2]?.value??null,fieldSelector);
  assert.ok(incoming&&ownPlayers.get(incoming)?.primaryPosition!=='GK');
  await waitButton('Продолжить и сохранить дополнительный матч');
  await click('Продолжить и сохранить дополнительный матч',stageSelector);
  await until(async()=>{
    const state=await stageText();
    if(state.includes('Сыграно: 1 из '))return true;
    const failure=await run(()=>[...document.querySelectorAll('[data-extra-competition] [role=alert]')].map(node=>node.textContent).join('; '));
    if(failure)throw Error(failure);
    return null;
  },'committed extra halftime continuation');
  const after=await snapshot();
  assert.equal(after.draft,null,'draft removal must be atomic with committed result');
  assert.deepEqual(after.regular,before.regular);
  assert.equal(after.extra.policyVersion,2);
  assert.equal(after.extra.revision,1);
  const entry=after.extra.entries[0];
  assert.equal(entry.fixtureId,before.draft.fixtureId);
  assert.deepEqual(entry.result.events.filter(event=>event.elapsedSeconds<2700),before.draft.playedPrefix);
  assert.deepEqual(entry.source.plannedCommands.filter(command=>command.elapsedSeconds<2700),before.draft.commandPrefix);
  assert.ok(entry.source.plannedCommands.some(command=>command.kind==='set-tactics'&&
    command.elapsedSeconds===2700&&command.plan.mentality===1));
  assert.ok(entry.source.plannedCommands.some(command=>command.kind==='substitute-normal'&&
    command.elapsedSeconds===2700&&command.outPlayerId===out&&command.inPlayerId===incoming));
  const finalTable=await table();
  const archive=await download({click,waitPage,filename:'footclubsim-'+fixture.careerId+'-full-career.json'});
  const envelope=JSON.parse(archive.json);
  assert.equal(envelope.version,2);
  assert.equal(envelope.journalPayload,input.journalPayload);
  assert.deepEqual(JSON.parse(envelope.extraPayload),after.extra);
  assert.equal(Object.hasOwn(envelope,'pauseDraft'),false);
  await importArchive({...archive,selector:'#verify-full-file'});
  await waitPage('Выбранный полный архив проверен: 240 из 240 матчей.');
  assert.deepEqual(await table(),finalTable);
  // Only test-created stores are removed. Restore actual downloaded archive.
  assert.equal(await evaluate('Promise.all(["footclubsim-m0","footclubsim-m1-v188"].map(name=>new Promise(resolve=>{'+
    'const request=indexedDB.deleteDatabase(name);request.onsuccess=()=>resolve(true);'+
    'request.onerror=request.onblocked=()=>resolve(false)}))).then(result=>result.every(Boolean))'),true);
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await importArchive({...archive});
  await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.');
  await start();
  await until(async()=> (await stageText()).includes('Сыграно: 1 из '),'restored stage revision');
  assert.deepEqual(await snapshot(),after);
  assert.deepEqual(await table(),finalTable);
  // The preceding native witness ended in a draw. Continue the restored
  // archive through its new organizer phase, rather than recalculate
  // another regular season or substitute a new test ranking.
  assert.ok(fixture.controlled&&fixture.controlled.ids.length===2);
  assert.equal(entry.result.report.home.goals,entry.result.report.away.goals);
  assert.ok((await stageText()).includes('Сыграно: 1 из 2'));
  assert.ok((await stageText()).includes('Этап 2'));
  const intermediate=join(directory,'intermediate-v2.json');
  await writeFile(intermediate,archive.json,'utf8');
  assert.equal(await readFile(intermediate,'utf8'),archive.json);
  await unlink(archive.path);
  let current=after;
  const observed=[{id:entry.fixtureId,score:[entry.result.report.home.goals,entry.result.report.away.goals]}];
  for(let phase=2;phase<=3;phase++){
    await waitButton('Сыграть дополнительный матч');
    const calendar=await run(()=>[...document.querySelectorAll('[data-extra-fixture]')].map(node=>({
      id:node.dataset.extraFixture,played:node.dataset.extraPlayed,
    })));
    assert.equal(calendar.length,phase);
    assert.ok(calendar.at(-1).id.startsWith('m2-extra-p'+phase+'-'));
    assert.equal(calendar.at(-1).played,'false');
    await click('Сыграть дополнительный матч',stageSelector);
    await until(async()=>{
      if((await stageText()).includes('Сыграно: '+phase+' из '))return true;
      const failure=await run(()=>[...document.querySelectorAll('[data-extra-competition] [role=alert]')].map(node=>node.textContent).join('; '));
      if(failure)throw Error(failure);
      return null;
    },'committed repeat phase '+phase);
    const next=await snapshot();
    assert.equal(next.draft,null);
    assert.deepEqual(next.regular,current.regular);
    assert.equal(next.extra.revision,phase);
    assert.deepEqual(next.extra.entries.slice(0,phase-1),current.extra.entries);
    const match=next.extra.entries.at(-1);
    assert.equal(match.fixtureId,calendar.at(-1).id);
    const f=match.source.prematch.fixture;
    assert.deepEqual([f.homeClubId,f.awayClubId].sort(),[...fixture.controlled.ids].sort());
    const home=match.result.report.home.goals,away=match.result.report.away.goals;
    observed.push({id:match.fixtureId,score:[home,away]});
    current=next;
    if(home!==away||phase===3)break;
    assert.ok((await stageText()).includes('Сыграно: '+phase+' из '+(phase+1)));
  }
  const lastEntry=current.extra.entries.at(-1);
  const lastFixture=lastEntry.source.prematch.fixture;
  const home=lastEntry.result.report.home.goals,away=lastEntry.result.report.away.goals;
  const resolved=home!==away;
  const rank=fixture.controlled.position;
  const expected=new Map(finalTable.map(row=>[row.clubId,row.position]));
  const winner=home>away?lastFixture.homeClubId:lastFixture.awayClubId;
  for(const id of fixture.controlled.ids)expected.set(id,
    resolved?String(id===winner?rank:rank+1):rank+'–'+(rank+1)+'*');
  const completeTable=await table();
  assert.equal(completeTable.length,16);
  for(const row of completeTable){
    assert.equal(row.position,expected.get(row.clubId));
    assert.deepEqual(row.totals,finalTable.find(prior=>prior.clubId===row.clubId).totals);
  }
  assert.ok((await stageText()).includes(resolved?'Итоговые места определены':
    'требуется новое решение организатора'));
  const podium=await run(()=>[...document.querySelectorAll('[data-podium-place]')].map(node=>({
    rank:Number(node.dataset.podiumPlace),club:node.dataset.podiumClub??null,
  })));
  for(const place of [rank,rank+1].filter(place=>place<=3)){
    assert.equal(podium.find(item=>item.rank===place)?.club,
      resolved?fixture.controlled.ids.find(id=>expected.get(id)===String(place)):null);
  }
  const optionsAfter=await run(()=>[...document.querySelectorAll('[aria-label="Протокол дополнительного матча"] option')].map(node=>node.value));
  assert.deepEqual(optionsAfter,current.extra.entries.map(match=>match.fixtureId));
  const completeArchive=await download({click,waitPage,filename:archive.filename});
  const completeEnvelope=JSON.parse(completeArchive.json);
  assert.equal(completeEnvelope.version,2);
  assert.equal(completeEnvelope.journalPayload,input.journalPayload);
  assert.deepEqual(JSON.parse(completeEnvelope.extraPayload),current.extra);
  assert.equal(await evaluate('Promise.all(["footclubsim-m0","footclubsim-m1-v188"].map(name=>new Promise(resolve=>{'+
    'const request=indexedDB.deleteDatabase(name);request.onsuccess=()=>resolve(true);'+
    'request.onerror=request.onblocked=()=>resolve(false)}))).then(result=>result.every(Boolean))'),true);
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await importArchive({...completeArchive});
  await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.');
  await start();
  await until(async()=> (await stageText()).includes('Сыграно: '+current.extra.revision+' из '+current.extra.revision),'restored final phase');
  assert.deepEqual(await snapshot(),current);
  assert.deepEqual(await table(),completeTable);
  await writeFile(join(directory,'complete-v2.json'),completeArchive.json);
  const report={status:'CONTROLLED_EXTRA_MULTI_PHASE_NATIVE_PASS_NOT_NATURAL',
    browser,regularFixtures:240,extraFixtures:1,controlled:fixture.controlled,
    firstHalfPrefixEvents:before.draft.playedPrefix.length,halfTimeScore:shown,
    substitution:{out,in:incoming},score:[entry.result.report.home.goals,entry.result.report.away.goals],
    durablePauseReload:true,exactPrefixPreserved:true,atomicDraftRemoval:true,nativeArchiveRestore:true,
    regularUnchanged:true,archiveBytes:Buffer.byteLength(archive.json),reusedArtifact:16918204119,
    observed,completeExtraFixtures:current.extra.revision,resolved,
    finalPlacements:completeTable.filter(row=>fixture.controlled.ids.includes(row.clubId)),
    finalArchiveBytes:Buffer.byteLength(completeArchive.json),finalArchiveRestore:true};
  await writeFile(join(directory,'multi-phase-result.json'),JSON.stringify(report,null,2)+'\n');
  console.log('M2_EXTRA_MULTI_PHASE_NATIVE',JSON.stringify(report));
}
