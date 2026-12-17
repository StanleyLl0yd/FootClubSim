import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {createManagerProfile,startingManagerSkills} from '../dist/core/manager-profile.js';
import {exportInitialCareer} from '../dist/core/save.js';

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
  const retained=JSON.parse(await readFile(join(directory,'regular.json'),'utf8'));
  assert.equal(retained.version,1);
  assert.equal(retained.careerId,fixture.careerId);
  const initialOriginal=JSON.parse(JSON.parse(retained.initialPayload).payload);
  // This is a derived controlled fixture, not a natural manager career.
  // Preserve the retained match journal byte-for-byte; import must replay it.
  const managerProfile=createManagerProfile('Тренер проверки','former-player',
    startingManagerSkills('former-player'),2026);
  const initialPayload=await exportInitialCareer({...initialOriginal,saveSchemaVersion:2,managerProfile});
  const input={...retained,initialPayload,initialChecksum:createHash('sha256').update(initialPayload).digest('hex')};
  const inputPath=join(directory,'regular-with-manager.json');
  await writeFile(inputPath,JSON.stringify(input),'utf8');
  assert.equal(input.journalPayload,retained.journalPayload);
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
    .find(el=>/Перерыв|Игровая пауза/u.test(el.querySelector('legend')?.textContent??''))?.querySelector('p')?.textContent??'');
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await importArchive({path:inputPath,filename:'regular.json'});
  await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.');
  await start();
  await waitStage(0);
  assert.ok(fixture.plan.fixtures[0].homeClubId===fixture.selectedClubId||
    fixture.plan.fixtures[0].awayClubId===fixture.selectedClubId,'fixture must involve managed club');
  const sliders=()=>run(()=>Object.fromEntries([...document.querySelectorAll(
    '[aria-label="Следующий дополнительный матч"] fieldset input[type=range]')]
    .map(node=>[node.closest('label').textContent.split(' · ')[0],Number(node.value)])));
  const setSlider=(label,value)=>run((label,value)=>{
    const node=[...document.querySelectorAll('[aria-label="Следующий дополнительный матч"] fieldset input[type=range]')]
      .find(node=>node.closest('label').textContent.startsWith(label+' · '));
    if(!node||node.disabled)return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,String(value));
    node.dispatchEvent(new Event('input',{bubbles:true}));
    node.dispatchEvent(new Event('change',{bubbles:true}));
    return Number(node.value)===value;
  },label,value);
  assert.equal(Object.keys(await sliders()).length,5);
  assert.equal(await setSlider('Компактность',80),true);
  assert.equal(await setSlider('Высота обороны',35),true);
  assert.equal(await setSlider('Риск передач',65),true);
  await waitButton('Сыграть до перерыва');
  await click('Сыграть до перерыва',stageSelector);
  const shown=await until(halfText,'actual halftime score');
  const before=await snapshot();
  assert.ok(before.draft);
  assert.equal(before.extra,null);
  assert.deepEqual(before.regular,JSON.parse(input.journalPayload));
  assert.equal(before.draft.expectedRevision,240);
  assert.equal(before.draft.pauseMinute,45);
  const ownPlan=before.draft.prematchWitness.fixture.homeClubId===fixture.selectedClubId?
    before.draft.prematchWitness.homeTactics:before.draft.prematchWitness.awayTactics;
  assert.equal(ownPlan.compactness,80);
  assert.equal(ownPlan.defensiveLine,35);
  assert.equal(ownPlan.passingRisk,65);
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
  assert.equal((await sliders()).Компактность,80);
  assert.equal((await sliders())['Высота обороны'],35);
  assert.equal((await sliders())['Риск передач'],65);
  // Select a real legal outfield substitution from the displayed choices.
  assert.equal(await run(()=>{
    const field=[...document.querySelectorAll('[aria-label="Следующий дополнительный матч"] fieldset')]
      .find(el=>el.querySelector('legend')?.textContent.includes('Перерыв'));
    const box=field?.querySelector('input[type=checkbox]');
    if(!box||box.disabled)return false;
    box.click();return true;
  }),true);
  const fieldSelector='[aria-label="Следующий дополнительный матч"] fieldset';
  const labelSelect=(label,value)=>run((selector,label,value)=>{
    const select=[...document.querySelectorAll(selector+' label')]
      .find(node=>node.textContent.trim().startsWith(label))?.querySelector('select');
    if(!select||select.disabled)return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,value);
    select.dispatchEvent(new Event('change',{bubbles:true}));
    return select.value===value;
  },fieldSelector,label,value);
  const options=await run(selector=>[...([...document.querySelectorAll(selector+' label')]
    .find(node=>node.textContent.trim().startsWith('Заменить'))?.querySelector('select')?.options??[])]
    .map(option=>option.value),fieldSelector);
  const out=options.find(id=>ownPlayers.get(id)?.primaryPosition!=='GK');
  assert.ok(out);
  const advice=await run(()=>document.querySelector('[aria-label="Совет во время дополнительного матча"]')?.textContent??'');
  assert.ok(advice.includes(managerProfile.skills.inGameAdaptation+'/20'));
  const expected=advice.includes('отрезка: атака')?{preset:'attack',mentality:1,intensity:70}:
    advice.includes('отрезка: сдерживание')?{preset:'defend',mentality:-1,intensity:30}:
    advice.includes('отрезка: баланс')?{preset:'balanced',mentality:0,intensity:50}:null;
  assert.ok(expected&&advice.includes('прессинг '+expected.intensity+', темп '+expected.intensity));
  await click('Применить совет во время матча',stageSelector);
  const advised=await run(selector=>[...document.querySelectorAll(selector+' label')]
    .find(node=>node.textContent.trim().startsWith('Тактика продолжения'))?.querySelector('select')?.value,fieldSelector);
  assert.equal(advised,expected.preset);
  assert.equal(await setSlider('Компактность',60),true);
  assert.equal(await setSlider('Высота обороны',25),true);
  assert.equal(await setSlider('Риск передач',75),true);
  assert.equal(await labelSelect('Заменить',out),true);
  const incoming=await run(selector=>[...document.querySelectorAll(selector+' label')]
    .find(node=>node.textContent.trim().startsWith('Выпустить'))?.querySelector('select')?.value??null,fieldSelector);
  assert.ok(incoming&&ownPlayers.get(incoming)?.primaryPosition!=='GK');
  assert.equal(await labelSelect('Следующая пауза','60'),true);
  await click('Продолжить до следующей паузы',stageSelector);
  await until(()=>run(()=>[...document.querySelectorAll('[aria-label="Следующий дополнительный матч"] legend')]
    .some(el=>el.textContent.includes('60′'))),'second checkpoint');
  const later=await snapshot();
  assert.equal(later.extra,null);
  assert.deepEqual(later.regular,before.regular);
  assert.equal(later.draft.pauseMinute,60);
  assert.equal(later.draft.expectedRevision,before.draft.expectedRevision);
  assert.deepEqual(later.draft.playedPrefix.filter(e=>e.elapsedSeconds<2700),before.draft.playedPrefix);
  assert.deepEqual(later.draft.commandPrefix.filter(e=>e.elapsedSeconds<2700),before.draft.commandPrefix);
  assert.equal(later.draft.substitutions.length,1);
  assert.equal(later.draft.coachingChoices.length,1);
  assert.equal(later.draft.coachingChoices[0].plan.compactness,60);
  assert.equal(later.draft.coachingChoices[0].plan.defensiveLine,25);
  assert.equal(later.draft.coachingChoices[0].plan.passingRisk,75);
  const laterShown=await halfText();
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await until(()=>run(id=>[...document.querySelector('#career-saved-select').options]
    .some(option=>option.value===id),fixture.careerId),'saved career listed again');
  assert.equal(await setSelect('#career-saved-select',fixture.careerId),true);
  await click('Восстановить из браузера');
  await waitPage('Стартовая карьера восстановлена');
  await start();
  assert.equal(await until(halfText,'replayed second checkpoint'),laterShown);
  assert.deepEqual(await snapshot(),later);
  assert.equal((await sliders()).Компактность,60);
  assert.equal((await sliders())['Высота обороны'],25);
  assert.equal((await sliders())['Риск передач'],75);
  assert.equal(await labelSelect('Схема после паузы','4-4-2'),true);
  assert.equal(await setSlider('Компактность',90),true);
  assert.equal(await setSlider('Высота обороны',15),true);
  assert.equal(await setSlider('Риск передач',40),true);
  assert.equal(await labelSelect('Тактика продолжения','defend'),true);
  assert.equal((await sliders()).Компактность,90);
  assert.equal((await sliders())['Высота обороны'],15);
  assert.equal((await sliders())['Риск передач'],40);
  assert.equal(await run(selector=>{
    const box=[...document.querySelectorAll(selector+' label')]
      .find(node=>node.textContent.trim()==='Индивидуальное указание')?.querySelector('input');
    if(!box||box.disabled)return false;
    box.click();return true;
  },fieldSelector),true);
  const focusOptions=await run(selector=>[...([...document.querySelectorAll(selector+' label')]
    .find(node=>node.textContent.trim().startsWith('Игрок для указания'))?.querySelector('select')?.options??[])]
    .map(option=>option.value),fieldSelector);
  const prematch=later.draft.prematchWitness;
  const starters=(prematch.fixture.homeClubId===fixture.selectedClubId?
    prematch.homeLineup:prematch.awayLineup).starters;
  assert.ok(focusOptions.length>0&&!focusOptions.includes(out)&&!focusOptions.includes(incoming));
  assert.ok(focusOptions.every(id=>starters.includes(id)&&ownPlayers.has(id)&&ownPlayers.get(id).primaryPosition!=='GK'));
  const focus=focusOptions[0];
  assert.equal(await labelSelect('Игрок для указания',focus),true);
  assert.equal(await labelSelect('Приоритет игрока','attack'),true);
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
    command.elapsedSeconds===2700&&command.plan.mentality===expected.mentality&&
    command.plan.pressing===expected.intensity&&command.plan.tempo===expected.intensity&&
    command.plan.compactness===60&&command.plan.defensiveLine===25&&command.plan.passingRisk===75));
  assert.ok(entry.source.plannedCommands.some(command=>command.kind==='substitute-normal'&&
    command.elapsedSeconds===2700&&command.outPlayerId===out&&command.inPlayerId===incoming));
  assert.deepEqual(entry.result.events.filter(event=>event.elapsedSeconds<3600),later.draft.playedPrefix);
  assert.deepEqual(entry.source.plannedCommands.filter(command=>command.elapsedSeconds<3600),later.draft.commandPrefix);
  assert.ok(entry.source.plannedCommands.some(command=>command.kind==='set-tactics'&&
    command.elapsedSeconds===3600&&command.plan.formation==='4-4-2'&&command.plan.mentality===-1&&
    command.plan.compactness===90&&command.plan.defensiveLine===15&&command.plan.passingRisk===40));
  assert.ok(entry.source.plannedCommands.some(command=>command.kind==='set-player-focus'&&
    command.elapsedSeconds===3600&&command.playerId===focus&&command.focus==='attack'));
  const finalTable=await table();
  const archive=await download({click,waitPage,filename:'footclubsim-'+fixture.careerId+'-full-career.json'});
  const envelope=JSON.parse(archive.json);
  assert.equal(envelope.version,2);
  assert.equal(envelope.journalPayload,input.journalPayload);
  assert.deepEqual(JSON.parse(JSON.parse(envelope.initialPayload).payload).managerProfile,managerProfile);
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
  const report={status:fixture.controlled?'CONTROLLED_EXTRA_CHECKPOINTS_NATIVE_PASS_NOT_NATURAL':'NATURAL_EXTRA_CHECKPOINTS_NATIVE_PASS',
    browser,regularFixtures:240,extraFixtures:1,controlled:fixture.controlled,
    firstHalfPrefixEvents:before.draft.playedPrefix.length,halfTimeScore:shown,
    substitution:{out,in:incoming},score:[entry.result.report.home.goals,entry.result.report.away.goals],
    durablePauseReload:true,exactPrefixPreserved:true,atomicDraftRemoval:true,nativeArchiveRestore:true,
    regularUnchanged:true,archiveBytes:Buffer.byteLength(archive.json),reusedArtifact:16918204119,
    secondCheckpoint:60,secondPrefixEvents:later.draft.playedPrefix.length,secondReload:true,
    bothPrefixesPreserved:true,secondTacticalChange:true,individualFocus:focus,
    adviceExercised:true,controlledManagerProfile:true,adviceApplied:expected,fullTacticalControls:true};
  await writeFile(join(directory,'coaching-result.json'),JSON.stringify(report,null,2)+'\n');
  console.log('M2_EXTRA_CHECKPOINTS_NATIVE',JSON.stringify(report));
}
