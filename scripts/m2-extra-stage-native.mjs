import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {createManagerProfile,startingManagerSkills} from '../dist/core/manager-profile.js';
import {m2PreviewStaff,defaultM2Delegation,nextM2Delegation} from '../dist/core/m2-staff-delegation.js';
import {validateM1V188LeagueJournal} from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM1V188PhysicalExposure} from '../dist/core/m1-v188-physical-exposure.js';
import {deriveM1V188MatchDetails} from '../dist/core/m1-v188-match-details.js';
import {inspectM1V188ClubCondition} from '../dist/core/m1-v188-condition.js';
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
  const delegated=nextM2Delegation(career,originalJournal.delegation??defaultM2Delegation(),{lineup,tactics});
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
  async function calendar(){
    await until(()=>run(()=>{
      const node=document.querySelector('[aria-label="Управление клубом"] a[href="#club-calendar"]');
      if(!node)return false;
      node.click();return true;
    }),'club calendar navigation');
    await until(()=>run(()=>document.querySelector('#club-calendar')?.open&&
      !document.querySelector('#club-calendar')?.closest('[hidden]')),'visible club calendar');
  }
  const calendarRows=()=>run(()=>[...document.querySelectorAll('[data-club-extra-fixture]')].map(row=>({
    id:row.dataset.clubExtraFixture,date:row.querySelector('time')?.dateTime,
    score:row.querySelector('button')?.textContent.trim()??null,
  })));
  async function squad(){
    await until(()=>run(()=>{
      const node=document.querySelector('[aria-label="Управление клубом"] a[href="#club-squad"]');
      if(!node)return false;
      node.click();return true;
    }),'squad navigation');
    await until(()=>run(()=>document.querySelector('#club-squad')?.open&&
      !document.querySelector('#club-squad')?.closest('[hidden]')&&
      document.querySelector('[data-roster-player-id]')?.hasAttribute('data-season-seconds')),'visible squad statistics');
  }
  const roster=()=>run(()=>[...document.querySelectorAll('.season-squad tr[data-roster-player-id]')]
    .map(row=>({id:row.dataset.rosterPlayerId,
      regular:[row.dataset.seasonAppearances,row.dataset.seasonStarts,row.dataset.seasonSeconds,
        row.cells[10].textContent.trim(),row.cells[11].textContent.trim()],
      extra:[row.dataset.extraAppearances,row.dataset.extraStarts,row.dataset.extraSeconds,
        row.dataset.extraGoals,row.dataset.extraPenaltyGoals],
      extraText:row.cells[15]?.textContent.trim()??null})));
  const currentEligible=()=>run(()=>[...new Set([...document.querySelectorAll(
    'select[aria-label^="Дополнительный матч: игрок "] option')].map(o=>o.value))]);
  async function checkAvailability(eligible,entries){
    const confirmed=eligible.length>0;
    const expected=confirmed?inspectM1V188ClubCondition(career,entries,fixture.selectedClubId):null;
    assert.ok(!confirmed||expected);
    const values=await run(()=>[...document.querySelectorAll('[data-roster-player-id]')].map(row=>({
      id:row.dataset.rosterPlayerId,status:row.dataset.rosterStatus,
      condition:row.dataset.rosterCondition??null,cautions:row.querySelector('[data-caution-player-id]')?.dataset.cautionScope??null,
      historical:row.querySelector('[data-caution-player-id]')?.textContent.includes('Учтено ЖК в 30 турах:')??false,
      currentRisk:row.querySelector('[data-cautions-until-ban]')!==null,
      shown:row.cells[4].textContent.trim(),
    })));
    assert.ok(values.length>11);
    for(const row of values){
      const condition=expected?.players.find(p=>p.playerId===row.id)?.condition;
      assert.equal(row.status,confirmed?(eligible.includes(row.id)?'clear':'blocked'):'unknown');
      assert.equal(row.condition,condition===undefined?null:String(condition));
      assert.equal(row.shown,condition===undefined?'—':condition+'%');
      assert.equal(row.cautions,'regular','historical regular warnings must remain visible');
      assert.equal(row.historical,true);
      assert.equal(row.currentRisk,false,'regular cautions must not be presented as current extra-stage risk');
    }
    const marker=await run(()=>document.querySelector('.season-availability-summary')?.dataset.extraAvailabilityFixture??null);
    assert.equal(Boolean(marker),confirmed);
    const dashboard=await run(()=>document.querySelector('.club-inbox [data-unavailable]')?.dataset.unavailable??null);
    assert.equal(dashboard,confirmed?String(values.filter(row=>row.status==='blocked').length):null);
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
    const next=await until(()=>run(()=>{
      const fixture=document.querySelector('#club-home [data-next-extra-fixture]');
      if(!fixture||fixture.closest('[hidden]'))return null;
      const date=fixture.closest('div').querySelector('time');
      return {id:fixture.dataset.nextExtraFixture,date:date?.dateTime,
        status:document.querySelector('.club-continue .subtle')?.textContent,
        text:document.querySelector('#club-home .season-scoreboard').textContent};
    }),'dashboard next extra fixture');
    assert.equal(next.id,fixture.plan.fixtures[0].id);
    assert.equal(next.date,fixture.plan.fixtures[0].kickoff);
    assert.equal(next.status,'Следующий дополнительный матч');
    assert.ok(!next.text.includes('Все матчи клуба сыграны'));
    await click('Дополнительное соревнование','.club-action-bar');
    await until(()=>run(()=>document.activeElement?.id==='club-extra-stage'&&
      !document.querySelector('#club-league').hidden),'continue focuses extra stage');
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
  await calendar();
  const upcomingCalendar=await calendarRows();
  assert.deepEqual(upcomingCalendar,fixture.plan.fixtures.filter(f=>f.homeClubId===fixture.selectedClubId||
    f.awayClubId===fixture.selectedClubId).map(f=>({id:f.id,date:f.kickoff,score:null})));
  assert.equal(await run(()=>document.querySelectorAll('.season-own-calendar li').length),30);
  await league();
  assert.ok(fixture.plan.fixtures[0].homeClubId===fixture.selectedClubId||
    fixture.plan.fixtures[0].awayClubId===fixture.selectedClubId,'fixture must involve managed club');
  const eligibleBefore=await until(async()=>{
    const ids=await currentEligible();return ids.length>=11?ids:null;
  },'verified extra lineup pool');
  await squad();
  await checkAvailability(eligibleBefore,originalJournal.entries);
  const regularRoster=await roster();
  assert.ok(regularRoster.length>11);
  assert.ok(regularRoster.every(row=>row.extra.every(value=>value===null)&&row.extraText===null));
  await league();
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
  assert.deepEqual(before.regular,JSON.parse(input.journalPayload));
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
  const remaining=await run(()=>document.querySelectorAll('[data-extra-fixture][data-extra-played="false"]').length);
  await until(()=>run(()=>{
    const home=document.querySelector('[aria-label="Управление клубом"] a[href="#club-home"]');
    if(!home)return false;
    home.click();return true;
  }),'home navigation');
  await until(()=>run(()=>!document.querySelector('#club-home').hidden),'visible home after extra match');
  const nextAction=await run(()=>document.querySelector('.club-continue button')?.textContent.trim());
  assert.equal(nextAction,remaining?'Дополнительное соревнование':'Итоги чемпионата');
  await league();
  const archive=await download({click,waitPage,filename:'footclubsim-'+fixture.careerId+'-full-career.json'});
  const envelope=JSON.parse(archive.json);
  assert.equal(envelope.journalPayload,input.journalPayload);
  assert.deepEqual(JSON.parse(envelope.extraPayload),after.extra);
  assert.equal(Object.hasOwn(envelope,'pauseDraft'),false);
  const exposure=deriveM1V188PhysicalExposure(entry);
  const details=deriveM1V188MatchDetails(entry);
  assert.ok(exposure&&details);
  const expected=regularRoster.map(row=>{
    const player=exposure.players.find(p=>p.playerId===row.id&&p.teamId===fixture.selectedClubId);
    const goals=details.incidents.filter(e=>e.playerId===row.id&&e.teamId===fixture.selectedClubId&&
      (e.kind==='goal'||e.kind==='penalty-goal'));
    const values=[Number(Boolean(player)),Number(player?.started??false),player?.physicalSeconds??0,
      goals.length,goals.filter(e=>e.kind==='penalty-goal').length];
    return {...row,extra:values.map(String),extraText:[values[0],values[1],
      (values[2]/60).toFixed(1),values[3],values[4]].join(' / ')};
  });
  assert.equal(expected.filter(row=>row.extra[1]==='1').length,11);
  const playerId=expected.find(row=>Number(row.extra[2])>0).id;
  async function checkCalendar(){
    await calendar();
    const playedFixture=fixture.plan.fixtures.find(f=>f.id===entry.fixtureId);
    const home=playedFixture.homeClubId===fixture.selectedClubId;
    const score=home?entry.result.report.home.goals+' : '+entry.result.report.away.goals:
      entry.result.report.away.goals+' : '+entry.result.report.home.goals;
    const rows=await calendarRows();
    assert.deepEqual(rows.find(row=>row.id===entry.fixtureId),{id:entry.fixtureId,date:playedFixture.kickoff,score});
    assert.ok(rows.filter(row=>row.id!==entry.fixtureId).every(row=>row.score===null));
    assert.equal(await run(()=>document.querySelectorAll('.season-own-calendar li').length),30);
    assert.equal(await run(id=>{
      const button=[...document.querySelectorAll('[data-extra-calendar-report-id]')].find(b=>b.dataset.extraCalendarReportId===id);
      if(!button)return false;button.click();return true;
    },entry.fixtureId),true);
    await until(()=>run(id=>document.querySelector('#club-extra-report')?.open&&
      document.activeElement?.id==='club-extra-report'&&
      document.querySelector('#club-extra-report select')?.value===id&&
      !document.querySelector('#club-league').hidden,entry.fixtureId),'exact extra report focused');
    await click('Вернуться в календарь клуба','#club-extra-report');
    await until(()=>run(()=>document.activeElement?.id==='club-calendar'&&
      document.querySelector('#club-calendar')?.open),'return to club calendar');
    assert.deepEqual(await snapshot(),after,'calendar/report navigation must not mutate career');
    await league();
  }
  async function checkRoster(){
    const eligible=await currentEligible();
    await squad();
    await checkAvailability(eligible,[...after.regular.entries,...after.extra.entries]);
    await until(async()=> (await roster()).every(row=>row.extra[0]!==null),'committed extra player statistics');
    assert.deepEqual(await roster(),expected,'every registered player must match the actual extra report; regular values immutable');
    assert.equal(await run(id=>{
      const row=[...document.querySelectorAll('[data-roster-player-id]')].find(row=>row.dataset.rosterPlayerId===id);
      row.querySelector('button').click();return true;
    },playerId),true);
    const profile=await until(()=>run(()=>{
      const p=document.querySelector('[data-player-extra-participation]');
      return p?[p.dataset.extraAppearances,p.dataset.extraStarts,p.dataset.extraSeconds,
        p.dataset.extraGoals,p.dataset.extraPenaltyGoals]:null;
    }),'extra player profile');
    assert.deepEqual(profile,expected.find(row=>row.id===playerId).extra);
  }
  await checkCalendar();
  await checkRoster();
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await click('Загрузить карьеру →');
  await until(()=>run(id=>[...document.querySelector('#career-saved-select').options]
    .some(option=>option.value===id),fixture.careerId),'saved career listed after commit');
  assert.equal(await setSelect('#career-saved-select',fixture.careerId),true);
  await click('Восстановить из браузера');
  await waitPage('Стартовая карьера восстановлена');
  await click('Начать или продолжить сезон','.season-panel');
  await until(()=>run(()=>document.querySelector('.season-panel progress')?.value===240),'regular revision after reload');
  await league();
  await until(async()=> (await stageText()).includes('Сыграно: 1 из '),'reloaded committed extra match');
  await checkCalendar();
  await checkRoster();
  assert.deepEqual(await snapshot(),after,'no extra stats write or double counting');
  const result={status:'CONTROLLED_EXTRA_CLUB_CALENDAR_PASS_NOT_NATURAL',browser,
    delegated,regularFixtures:240,extraFixtures:1,prematchLocked:true,manualOrder:manual,
    exactReport:true,reload:true,exactPrefix:true,archive:true,extraPlayerStats:true,regularStatsUnchanged:true,readinessAndEligibility:true,clubCalendar:true};
  await writeFile(join(directory,'coaching-result.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}
