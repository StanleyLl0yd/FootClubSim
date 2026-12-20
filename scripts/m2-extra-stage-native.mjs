import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {createManagerProfile,startingManagerSkills} from '../dist/core/manager-profile.js';
import {m2PreviewStaff,defaultM2Delegation,nextM2Delegation} from '../dist/core/m2-staff-delegation.js';
import {validateM1V188LeagueJournal} from '../dist/core/m1-v188-league-source-journal.js';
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
  // Controlled authority fixture: derive a valid final assignment using the
  // production authority policy, then replay-validate every retained entry.
  // This is not a claim that the UI permits changes after round 30.
  const career=JSON.parse(JSON.parse(initialPayload).payload);
  const originalJournal=JSON.parse(retained.journalPayload);
  const staff=m2PreviewStaff(career);
  const lineup=staff.find(p=>p.areas.includes('lineup'))?.id;
  const tactics=staff.find(p=>p.areas.includes('tactics'))?.id;
  assert.ok(lineup&&tactics);
  let delegated=nextM2Delegation(career,originalJournal.delegation??defaultM2Delegation(),{lineup,tactics});
  assert.ok(delegated);
  const journal={...originalJournal,delegation:delegated};
  const verified=validateM1V188LeagueJournal(career,journal);
  assert.equal(verified.ok,true,'Controlled delegated archive must pass replay');
  assert.deepEqual(verified.journal.entries,originalJournal.entries);
  const journalPayload=JSON.stringify(verified.journal);
  const input={...retained,initialPayload,initialChecksum:createHash('sha256').update(initialPayload).digest('hex'),
    journalPayload,journalChecksum:createHash('sha256').update(journalPayload).digest('hex')};
  const inputPath=join(directory,'regular-with-manager.json');
  await writeFile(inputPath,JSON.stringify(input),'utf8');
  assert.deepEqual(JSON.parse(input.journalPayload).entries,originalJournal.entries);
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
  // The fieldset exists before asynchronous pause recovery finishes.
  // Wait for the actual playable state before testing delegation locks.
  await waitButton('Сыграть до перерыва');
  // Reclaim each responsibility through the actual extra-stage manager UI.
  const changeAssignment=async(area,value)=>{
    const expected=nextM2Delegation(career,delegated,{lineup:delegated.lineup,tactics:delegated.tactics,[area]:value});
    assert.ok(expected);
    assert.equal(await run((id,value)=>{
      const select=document.querySelector(id);
      if(!select||select.matches(':disabled'))return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,value??'');
      select.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    },'#extra-staff-'+area,value),true);
    const persisted=await until(async()=>{
      const saved=await snapshot();
      return saved.regular?.delegation?.revision===expected.revision?saved:null;
    },'saved assignment revision '+expected.revision);
    assert.deepEqual(persisted.regular.delegation,expected);
    assert.deepEqual(persisted.regular.entries,originalJournal.entries);
    assert.equal(persisted.extra,null);
    assert.equal(persisted.draft,null);
    delegated=expected;
    await until(()=>run((area,value)=>{
      const select=document.querySelector('#extra-staff-'+area);
      return select&&!select.matches(':disabled')&&select.value===(value??'');
    },area,value),'reloaded assignment control');
    await waitButton('Сыграть до перерыва');
  };
  await changeAssignment('lineup',null);
  assert.equal(await run(()=>document.querySelector('select[aria-label="Дополнительный матч: игрок 1"]').matches(':disabled')),false);
  assert.equal(await setSlider('Компактность',81),false);
  await changeAssignment('tactics',null);
  assert.equal(await setSlider('Компактность',81),true);
  await changeAssignment('lineup',lineup);
  assert.equal(await run(()=>document.querySelector('select[aria-label="Дополнительный матч: игрок 1"]').matches(':disabled')),true);
  await changeAssignment('tactics',tactics);
  const updatedRegular=(await snapshot()).regular;
  assert.equal(Object.keys(await sliders()).length,5);
  const locks=await run(()=>{
    const stage=document.querySelector('[aria-label="Следующий дополнительный матч"]');
    const prep=[...stage.querySelectorAll('fieldset')].find(e=>
      e.querySelector(':scope > legend')?.textContent==='Состав и тактика вашего клуба');
    if(!prep)return null;
    return {
      lineup:[...prep.querySelectorAll('select[aria-label^="Дополнительный матч: игрок "]')].map(e=>e.matches(':disabled')),
      tactics:[...prep.querySelectorAll('select:not([aria-label]),input[type=range]')].map(e=>e.matches(':disabled')),
      firstPause:[...stage.querySelectorAll('label')].find(e=>e.textContent.startsWith('Первая пауза'))?.querySelector('select')?.matches(':disabled'),
    };
  });
  assert.deepEqual(locks,{lineup:Array(11).fill(true),tactics:Array(8).fill(true),firstPause:false},
    'Only delegated lineup and tactics must be locked; choosing the first pause stays manual');
  const startingSliders=await sliders();
  assert.equal(await setSlider('Компактность',81),false);
  await waitButton('Сыграть до перерыва');
  await click('Сыграть до перерыва',stageSelector);
  const shown=await until(halfText,'actual halftime score');
  const before=await snapshot();
  assert.ok(before.draft);
  assert.equal(before.extra,null);
  assert.deepEqual(before.regular,updatedRegular);
  assert.equal(await run(()=>document.querySelector('#extra-staff-tactics').matches(':disabled')),true);
  assert.equal(await run(()=>document.querySelector('#extra-staff-lineup').matches(':disabled')),true);
  assert.equal(before.draft.expectedRevision,240);
  assert.equal(before.draft.pauseMinute,45);
  const ownPlan=before.draft.prematchWitness.fixture.homeClubId===fixture.selectedClubId?
    before.draft.prematchWitness.homeTactics:before.draft.prematchWitness.awayTactics;
  assert.deepEqual(before.draft.managedXI.authority,delegated);
  assert.equal(ownPlan.compactness,startingSliders.Компактность);
  assert.equal(ownPlan.defensiveLine,startingSliders['Высота обороны']);
  assert.equal(ownPlan.passingRisk,startingSliders['Риск передач']);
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
  assert.equal((await sliders()).Компактность,ownPlan.compactness);
  assert.equal((await sliders())['Высота обороны'],ownPlan.defensiveLine);
  assert.equal((await sliders())['Риск передач'],ownPlan.passingRisk);
  await waitButton('Продолжить и сохранить дополнительный матч');
  const restoredStaff=await run(()=>{
    const details=document.querySelector('[aria-label="Следующий дополнительный матч"] [data-staff-starters]');
    return details?{starters:JSON.parse(details.dataset.staffStarters),tactics:JSON.parse(details.dataset.staffTactics),text:details.textContent}:null;
  });
  assert.deepEqual(restoredStaff?.starters,before.draft.managedXI.starters);
  assert.deepEqual(restoredStaff?.tactics,before.draft.managedXI.tactics);
  for(const id of [lineup,tactics])assert.ok(restoredStaff?.text.includes(staff.find(p=>p.id===id).name));
  // Delegated prematch authority does not lock the manager's actual in-play orders.
  const manual={compactness:ownPlan.compactness===91?92:91,defensiveLine:23,passingRisk:87};
  assert.equal(await setSlider('Компактность',manual.compactness),true);
  assert.equal(await setSlider('Высота обороны',manual.defensiveLine),true);
  assert.equal(await setSlider('Риск передач',manual.passingRisk),true);
  await waitButton('Продолжить и сохранить дополнительный матч');
  await click('Продолжить и сохранить дополнительный матч',stageSelector);
  await until(async()=> (await stageText()).includes('Сыграно: 1 из '),'committed extra match');
  const after=await snapshot();
  assert.equal(await run(()=>document.querySelector('#extra-staff-lineup')===null),true);
  assert.equal(after.draft,null);
  assert.deepEqual(after.regular,before.regular);
  const entry=after.extra.entries[0];
  assert.deepEqual(entry.source.managedXI.authority,delegated);
  assert.deepEqual(entry.result.events.filter(e=>e.elapsedSeconds<2700),before.draft.playedPrefix);
  const orders=entry.source.plannedCommands.filter(c=>c.kind==='set-tactics'&&c.elapsedSeconds===2700);
  assert.equal(orders.length,1);
  for(const [key,value] of Object.entries(manual))assert.equal(orders[0].plan[key],value);
  const keys=['formation','mentality','pressing','tempo','compactness','defensiveLine','passingRisk'];
  const expectedRows=keys.map(k=>[k,String(entry.source.prematch.homeTactics[k]),String(entry.source.prematch.awayTactics[k])]);
  const opened=await run((selector,id)=>{
    const stage=document.querySelector(selector);
    const row=[...stage.querySelectorAll('[data-extra-fixture]')].find(e=>e.dataset.extraFixture===id);
    const report=stage.querySelector('select[aria-label="Протокол дополнительного матча"]').closest('details');
    report.open=false;
    row.closest('details').open=true;
    row.querySelector('button').click();
    return report.open&&document.activeElement===report.querySelector(':scope > summary');
  },stageSelector,entry.fixtureId);
  assert.equal(opened,true,'Calendar result must open and focus the selected report');
  const archivedStaff=await run(selector=>{
    const select=document.querySelector(selector+' select[aria-label="Протокол дополнительного матча"]');
    const details=select.closest('details').querySelector('[data-staff-starters]');
    return details?{id:select.value,starters:JSON.parse(details.dataset.staffStarters),tactics:JSON.parse(details.dataset.staffTactics),text:details.textContent}:null;
  },stageSelector);
  assert.equal(archivedStaff?.id,entry.fixtureId);
  assert.deepEqual(archivedStaff?.starters,entry.source.managedXI.starters);
  assert.deepEqual(archivedStaff?.tactics,entry.source.managedXI.tactics);
  for(const id of [lineup,tactics])assert.ok(archivedStaff?.text.includes(staff.find(p=>p.id===id).name));
  const actualRows=await run(selector=>{
    const report=document.querySelector(selector+' select[aria-label="Протокол дополнительного матча"]')?.closest('details');
    if(!report)return null;
    report.open=true;
    const rows=[...report.querySelectorAll('[data-starting-tactic]')];
    if(rows.length)rows[0].closest('details').open=true;
    return rows.map(row=>[row.dataset.startingTactic,...[...row.querySelectorAll('td')].map(td=>td.textContent.trim())]);
  },stageSelector);
  assert.deepEqual(actualRows,expectedRows);
  const orderText=await run(selector=>{
    const report=document.querySelector(selector+' select[aria-label="Протокол дополнительного матча"]')?.closest('details');
    const order=[...report.querySelectorAll('details')].find(e=>e.querySelector('summary')?.textContent.includes('Решения тренера по ходу игры'));
    if(!order)return null;
    order.open=true;
    return order.textContent;
  },stageSelector);
  const labels=['Схема','Настрой','Прессинг','Темп','Компактность','Высота обороны','Риск передач'];
  assert.ok(orderText?.includes('Тактика: '+keys.map((k,i)=>labels[i]+' '+orders[0].plan[k]).join(', ')));
  const archive=await download({click,waitPage,filename:'footclubsim-'+fixture.careerId+'-full-career.json'});
  const envelope=JSON.parse(archive.json);
  assert.deepEqual(JSON.parse(envelope.journalPayload),updatedRegular);
  assert.deepEqual(JSON.parse(envelope.extraPayload),after.extra);
  assert.equal(Object.hasOwn(envelope,'pauseDraft'),false);
  const result={status:'CONTROLLED_EXTRA_PRESTAGE_REASSIGNMENT_MANUAL_REPORT_PASS_NOT_NATURAL',browser,
    delegated,regularFixtures:240,extraFixtures:1,prematchLocked:true,manualOrder:manual,
    exactReport:true,reload:true,exactPrefix:true,archive:true};
  await writeFile(join(directory,'coaching-result.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}
