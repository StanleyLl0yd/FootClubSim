import {useEffect,useMemo,useRef,useState} from 'react';
import {type M2ExtraCompetitionGate,
  type M1V188Journal,type M1V188ManagedXI,type M2ExtraPrematch}
  from '../core/m1-v188-league-source-journal.js';
import {commitM2PersistedExtraCompetitionMatch,loadM2PersistedExtraPause,
  startM2PersistedExtraPause,advanceM2PersistedExtraPause,cancelM2PersistedExtraPause,
  discardInvalidM2PersistedExtraPause,M1V188StorageError}
  from '../browser/m1-v188-league-store.js';
import {deriveM1V188CheckpointScore} from '../core/m1-v188-half-time.js';
import {deriveM2PauseAdvice} from '../core/m2-pause-advice.js';
import {inspectM1V188PauseSubstitutions} from '../core/m1-v188-pause-substitutions.js';
import {deriveM1V188PauseTactics,type M1V188RecoveredPause}
  from '../core/m1-v188-pause-draft.js';
import type {M1PrematchInput} from '../core/m1-clock.js';
import type {M1V105Run} from '../core/m1-v105-special-goal-chronology.js';
import {m2DefaultBench} from '../core/m2-matchday-selection.js';
import {validateLineup} from '../core/validation.js';
import type {TacticalPlan} from '../core/tactics.js';
import type {InitialCareerSave} from '../core/save.js';
import {LigaClubLabel} from './LigaClubLabel.js';
import {M1MatchReport} from './M1MatchReport.js';
import {M2StaffDecisionSummary,M2StaffAssignmentControls} from './M2StaffDelegation.js';
import {defaultM2Delegation,type M2DelegationAssignment} from '../core/m2-staff-delegation.js';

type Gate=Extract<M2ExtraCompetitionGate,{ok:true}>;
type Props={readonly career:InitialCareerSave;readonly regular:M1V188Journal;
  readonly gate:Gate;readonly disabled:boolean;readonly prematch:M2ExtraPrematch|null;
  readonly reportId:string;readonly onReportSelect:(fixtureId:string)=>void;
  readonly onReturnCalendar:()=>void;
  readonly onSaved:(gate:Gate)=>void;readonly onReload:()=>void;
  readonly onAssign:(assignment:M2DelegationAssignment)=>void};
const RULES={starterCount:11,maxBench:12,maxForeignersOnField:7} as const;
const PRESETS=[
  {id:'balanced',label:'Баланс',mentality:0,pressing:50,tempo:50},
  {id:'defend',label:'Сдерживать',mentality:-1,pressing:30,tempo:30},
  {id:'attack',label:'Прессинг и атака',mentality:1,pressing:70,tempo:70},
] as const;
const FORMATIONS=['4-2-3-1','4-3-3','4-4-2','3-5-2','5-3-2'];
const TACTICAL_SLIDERS=[
  ['pressing','Прессинг'],['tempo','Темп'],['compactness','Компактность'],
  ['defensiveLine','Высота обороны'],['passingRisk','Риск передач'],
] as const;
type TacticEdits=Partial<Pick<TacticalPlan,'mentality'|'pressing'|'tempo'|
  'compactness'|'defensiveLine'|'passingRisk'>>;
function retainShapeEdits(edits:TacticEdits):TacticEdits{
  const {compactness,defensiveLine,passingRisk}=edits;
  return {...(compactness===undefined?{}:{compactness}),
    ...(defensiveLine===undefined?{}:{defensiveLine}),
    ...(passingRisk===undefined?{}:{passingRisk})};
}
function ExtraTacticalValues({plan,disabled,onChange}:{
  readonly plan:TacticalPlan;readonly disabled:boolean;
  readonly onChange:(edits:TacticEdits)=>void;
}){
  return <div className="season-tactics-grid">
    <label>Ментальность{' '}
      <select value={plan.mentality} disabled={disabled}
        onChange={event=>onChange({mentality:Number(event.target.value)})}>
        <option value={-2}>Осторожный</option><option value={-1}>Сдержанный</option>
        <option value={0}>Сбалансированный</option><option value={1}>Атакующий</option>
        <option value={2}>Всё вперёд</option>
      </select>
    </label>
    {TACTICAL_SLIDERS.map(([key,label])=><label key={key}>{label} · {plan[key]}
      <input type="range" min="0" max="100" step="1" value={plan[key]} disabled={disabled}
        onChange={event=>onChange({[key]:event.currentTarget.valueAsNumber})}/>
    </label>)}
  </div>;
}

function ExtraMatchControls({career,regular,gate,disabled,onSaved,onReload,onAssign,
  prematch,own}:Props&{readonly prematch:M2ExtraPrematch|null;readonly own:boolean}){
  const [starters,setStarters]=useState<string[]>(()=>[...(prematch?.choice.starters??[])]);
  const [manualBench,setManualBench]=useState<string[]|null>(null);
  const [formation,setFormation]=useState(prematch?.choice.tactics.formation??'4-2-3-1');
  const [preset,setPreset]=useState<string>('staff');
  const [prematchEdits,setPrematchEdits]=useState<TacticEdits>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [paused,setPaused]=useState<M1V188RecoveredPause|null>(null);
  const [loadingPause,setLoadingPause]=useState(own);
  const [pauseFailed,setPauseFailed]=useState(false);
  const [invalidPause,setInvalidPause]=useState(false);
  const [halfPreset,setHalfPreset]=useState('unchanged');
  const [halfEdits,setHalfEdits]=useState<TacticEdits>({});
  const [firstMinute,setFirstMinute]=useState(45);
  const [nextMinute,setNextMinute]=useState(60);
  const [halfFormation,setHalfFormation]=useState('unchanged');
  const [focusEnabled,setFocusEnabled]=useState(false);
  const [focusId,setFocusId]=useState('');
  const [focusMode,setFocusMode]=useState('balanced');
  const [substitute,setSubstitute]=useState(false);
  const [outId,setOutId]=useState('');
  const [inId,setInId]=useState('');
  useEffect(()=>{
    if(!own)return;
    let active=true;
    setLoadingPause(true);setPauseFailed(false);setInvalidPause(false);
    void loadM2PersistedExtraPause(career.careerId).then(value=>{
      if(active){setPaused(value);setLoadingPause(false);
        if(value)setNextMinute(Math.min(85,value.draft.pauseMinute+15));}
    }).catch(reason=>{
      if(active){setError(reason instanceof Error?reason.message:String(reason));
        setPauseFailed(true);setInvalidPause(reason instanceof M1V188StorageError&&
          reason.code==='INVALID_EXTRA_PAUSE');setLoadingPause(false);}
    });
    return ()=>{active=false;};
  },[career.careerId,own,gate.journal.revision]);
  const lineupDelegated=regular.delegation?.lineup!=null;
  const tacticsDelegated=regular.delegation?.tactics!=null;
  const players=useMemo(()=>new Map(career.catalog.players.map(p=>[p.id,p])),[career]);
  const club=career.catalog.clubs.find(c=>c.id===career.selectedClubId);
  const bench=prematch?(lineupDelegated?prematch.choice.bench:
    manualBench===null?m2DefaultBench(prematch.eligible,starters,prematch.choice.bench):
      manualBench.filter(id=>prematch.eligible.includes(id)&&!starters.includes(id))):[];
  const tactical=PRESETS.find(item=>item.id===preset);
  const choice:M1V188ManagedXI|undefined=prematch?{
    schemaVersion:2,clubId:career.selectedClubId,starters:[...starters],bench:[...bench],
    tactics:{...prematch.choice.tactics,...(tacticsDelegated?{}:{
      schemaVersion:2,formation,...(tactical?{
        mentality:tactical.mentality,pressing:tactical.pressing,tempo:tactical.tempo,
      }:{}),...prematchEdits})},
  }:undefined;
  const legal=!own||Boolean(choice&&club&&validateLineup({
    clubId:career.selectedClubId,starters:choice.starters,bench:choice.bench??[],
  },club,players,RULES).length===0);
  const name=(id:string)=>players.get(id)?.displayName??id;
  const locked=disabled||busy||loadingPause||pauseFailed;
  const halfInput=paused?.proposal.request.prematch as M1PrematchInput|undefined;
  const pauseMinute=paused?.draft.pauseMinute??45;
  const halfScore=paused&&halfInput?deriveM1V188CheckpointScore(
    halfInput,paused.proposal.request.result as Extract<M1V105Run,{ok:true}>,pauseMinute*60):null;
  const substitutionInfo=paused?inspectM1V188PauseSubstitutions(
    paused.proposal,career.selectedClubId,pauseMinute*60):null;
  const pairs=substitutionInfo?.pairs??[];
  const currentTactics=paused?deriveM1V188PauseTactics(
    paused.proposal,career.selectedClubId,pauseMinute):null;
  const outs=[...new Set(pairs.map(pair=>pair.outPlayerId))];
  const selectedOut=outs.includes(outId)?outId:outs[0]??'';
  const ins=pairs.filter(pair=>pair.outPlayerId===selectedOut).map(pair=>pair.inPlayerId);
  const selectedIn=ins.includes(inId)?inId:ins[0]??'';
  const ownHome=halfInput?.fixture.homeClubId===career.selectedClubId;
  const snapshot=paused?.proposal.clock.snapshots.filter(
    item=>item.runningSeconds<=pauseMinute*60).at(-1);
  const starting=halfInput?(ownHome?halfInput.homeLineup:halfInput.awayLineup).starters:[];
  const active=snapshot?(ownHome?snapshot.homePresent:snapshot.awayPresent):starting;
  const focusCandidates=starting.filter(id=>active.includes(id)&&players.has(id)&&
    players.get(id)?.primaryPosition!=='GK'&&(!substitute||id!==selectedOut));
  const actualFocus=focusCandidates.includes(focusId)?focusId:focusCandidates[0]??'';
  const remainingOrders=8-(paused?.draft.coachingChoices.length??0);
  const chosen=PRESETS.find(item=>item.id===halfPreset);
  const halfPlan:TacticalPlan|null=currentTactics?{
    ...currentTactics,schemaVersion:2,
    ...(halfFormation==='unchanged'?{}:{formation:halfFormation}),
    ...(chosen?{mentality:chosen.mentality,pressing:chosen.pressing,tempo:chosen.tempo}:{}),
    ...halfEdits,
  }:null;
  const teamOrderRequested=halfPreset!=='unchanged'||halfFormation!=='unchanged'||
    Object.keys(halfEdits).length>0;
  const validOrders=Number(teamOrderRequested)+Number(focusEnabled)<=remainingOrders&&
    (!focusEnabled||Boolean(actualFocus));
  const skill=career.managerProfile?.skills.inGameAdaptation;
  const advice=halfScore&&skill!==undefined?deriveM2PauseAdvice(halfScore,ownHome,skill):null;
  function resetOrders(){
    setHalfPreset('unchanged');setHalfFormation('unchanged');setHalfEdits({});setSubstitute(false);
    setOutId('');setInId('');setFocusEnabled(false);setFocusId('');setFocusMode('balanced');
  }
  async function begin(){
    if(locked||!own||!legal||!choice||paused)return;
    setBusy(true);setError('');
    try{
      setPaused(await startM2PersistedExtraPause(career.careerId,
        gate.journal.revision,regular.delegation?.revision??0,choice,firstMinute));
      setNextMinute(Math.min(85,firstMinute+15));
    }catch(reason){setError(reason instanceof Error?reason.message:String(reason));}
    finally{setBusy(false);}
  }
  async function discard(){
    if(locked||!paused)return;
    setBusy(true);setError('');
    try{await cancelM2PersistedExtraPause(career.careerId,paused.draft);
      setPaused(null);resetOrders();}
    catch(reason){setError(reason instanceof Error?reason.message:String(reason));}
    finally{setBusy(false);}
  }
  async function discardInvalid(){
    if(disabled||busy||!invalidPause)return;
    setBusy(true);setError('');
    try{
      await discardInvalidM2PersistedExtraPause(career.careerId,gate.journal.revision,
        regular.delegation?.revision??0);
      setPauseFailed(false);setInvalidPause(false);setPaused(null);
    }catch(reason){setError(reason instanceof Error?reason.message:String(reason));}
    finally{setBusy(false);}
  }
  async function play(stop:number|null=null){
    if(locked||!paused&&(!legal||own&&!choice)||
        paused&&(!halfInput||!halfScore||!validOrders||substitute&&(!selectedOut||!selectedIn))||
        stop!==null&&(!paused||stop<=pauseMinute||stop>85||stop%5!==0))return;
    setBusy(true);setError('');
    try{
      const orders:unknown[]=[...(paused&&halfPlan&&teamOrderRequested?
        [{kind:'team-tactics',elapsedSeconds:pauseMinute*60,plan:halfPlan}]:[]),
        ...(paused&&focusEnabled&&actualFocus?[{kind:'player-focus',elapsedSeconds:pauseMinute*60,
          playerId:actualFocus,focus:focusMode}]:[])];
      const changes=paused&&substitute?[{outPlayerId:selectedOut,
        inPlayerId:selectedIn,elapsedSeconds:pauseMinute*60}]:[];
      if(paused&&stop!==null){
        const continued=await advanceM2PersistedExtraPause(career.careerId,
          gate.journal.revision,regular.delegation?.revision??0,paused.draft,stop,changes,orders);
        setPaused(continued);setNextMinute(Math.min(85,stop+15));
        resetOrders();
        return;
      }
      const result=await commitM2PersistedExtraCompetitionMatch(career.careerId,
        gate.journal.revision,regular.delegation?.revision??0,paused?undefined:own?choice:undefined,
        changes,orders,paused?.draft);
      onSaved(result);
    }catch(reason){
      setError(reason instanceof Error?reason.message:String(reason));
    }finally{setBusy(false);}
  }
  return <section aria-label="Следующий дополнительный матч">
    {loadingPause&&<p role="status">Проверяется сохранённая игровая пауза…</p>}
    {gate.journal.revision===0&&gate.plan.fixtures.some(f=>
      f.homeClubId===career.selectedClubId||f.awayClubId===career.selectedClubId)&&<section
        aria-label="Обязанности перед дополнительным этапом">
      <p>До первого дополнительного матча можно изменить обязанности штаба.
        После начала этапа назначения фиксируются; указания во время матча остаются вашими.</p>
      <M2StaffAssignmentControls career={career} authority={regular.delegation??defaultM2Delegation()}
        disabled={locked||Boolean(paused)} onChange={onAssign} idPrefix="extra-staff"/>
    </section>}
    {paused&&halfScore?<fieldset disabled={locked}>
      <legend>{pauseMinute===45?'Перерыв':'Игровая пауза'} · {pauseMinute}′</legend>
      <p>Счёт: <strong>{halfScore.homeGoals} : {halfScore.awayGoals}</strong>.
        Удары: {halfScore.homeShots} : {halfScore.awayShots}.</p>
      <p>Сыгранный отрезок сохранён. Указания не изменят уже сыгранные события.</p>
      {paused.draft.managedXI?.authority&&
        <M2StaffDecisionSummary career={career} choice={paused.draft.managedXI}/>}
      {advice&&<section aria-label="Совет во время дополнительного матча">
        <strong>Реакция по ходу матча · {advice.skill}/20</strong>
        <p>Совет на основе сыгранного отрезка: {advice.mentality>0?'атака':
          advice.mentality<0?'сдерживание':'баланс'}, прессинг {advice.pressing}, темп {advice.tempo}.</p>
        <button type="button" className="secondary-button" disabled={remainingOrders===0}
          onClick={()=>{
            setHalfPreset(advice.mentality>0?'attack':advice.mentality<0?'defend':'balanced');
            setHalfEdits(values=>({...values,mentality:advice.mentality,
              pressing:advice.pressing,tempo:advice.tempo}));
          }}>
          Применить совет во время матча</button>
      </section>}
      <p>Осталось командных и индивидуальных указаний: {remainingOrders} из 8.</p>
      <label>Тактика продолжения{' '}
        <select value={halfPreset} disabled={remainingOrders===0} onChange={event=>{
          setHalfPreset(event.target.value);
          setHalfEdits(event.target.value==='unchanged'?{}:retainShapeEdits);
        }}>
          <option value="unchanged">Без изменений</option>
          {PRESETS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label>Схема после паузы{' '}
        <select value={halfFormation} disabled={remainingOrders===0} onChange={event=>setHalfFormation(event.target.value)}>
          <option value="unchanged">Без изменений</option>
          {FORMATIONS.map(value=><option key={value}>{value}</option>)}
        </select>
      </label>
      {halfPlan&&<ExtraTacticalValues plan={halfPlan} disabled={remainingOrders===0}
        onChange={edits=>setHalfEdits(values=>({...values,...edits}))}/>}
      {teamOrderRequested&&<button type="button" className="secondary-button"
        onClick={()=>{setHalfPreset('unchanged');setHalfFormation('unchanged');setHalfEdits({});}}>
        Сбросить командное указание
      </button>}
      <label><input type="checkbox" checked={substitute}
        disabled={pairs.length===0} onChange={event=>setSubstitute(event.target.checked)}/>
        {' '}Сделать замену на этой остановке</label>
      {substitute&&pairs.length>0&&<div>
        <label>Заменить{' '}<select value={selectedOut}
          onChange={event=>{setOutId(event.target.value);setInId('');}}>
          {outs.map(id=><option key={id} value={id}>{name(id)}</option>)}
        </select></label>
        <label>Выпустить{' '}<select value={selectedIn}
          onChange={event=>setInId(event.target.value)}>
          {ins.map(id=><option key={id} value={id}>{name(id)}</option>)}
        </select></label>
      </div>}
      <label><input type="checkbox" checked={focusEnabled}
        disabled={remainingOrders===0||!focusEnabled&&focusCandidates.length===0}
        onChange={event=>setFocusEnabled(event.target.checked)}/>{' '}Индивидуальное указание</label>
      {focusEnabled&&<div>
        <p>Указание доступно полевым игрокам стартового состава, которые остаются на поле.</p>
        <label>Игрок для указания{' '}<select value={actualFocus}
          onChange={event=>setFocusId(event.target.value)}>
          {focusCandidates.map(id=><option key={id} value={id}>{name(id)}</option>)}
        </select></label>
        <label>Приоритет игрока{' '}<select value={focusMode}
          onChange={event=>setFocusMode(event.target.value)}>
          <option value="attack">Атака</option><option value="balanced">Баланс</option>
          <option value="defend">Защита</option>
        </select></label>
      </div>}
      {!validOrders&&<p role="alert">Уменьшите число указаний или выберите доступного полевого игрока.</p>}
      {pairs.length===0&&<p>{substitutionInfo?.reason==='NO_REFEREE_STOP'?
        'На этой минуте нет остановки судьи для замены.':'Нет доступной разрешённой замены.'}</p>}
      {substitutionInfo&&<p>Использовано замен: {substitutionInfo.usedSubstitutions} из 5.</p>}
      {pauseMinute<85&&<div>
        <label>Следующая пауза{' '}
          <select value={nextMinute} onChange={event=>setNextMinute(Number(event.target.value))}>
            {Array.from({length:(85-pauseMinute)/5},(_,i)=>pauseMinute+5*(i+1))
              .map(minute=><option key={minute} value={minute}>{minute}′</option>)}
          </select>
        </label>
        <button type="button" disabled={locked||!validOrders||substitute&&(!selectedOut||!selectedIn)}
          onClick={()=>{void play(nextMinute);}}>Продолжить до следующей паузы</button>
      </div>}
      <button type="button" className="secondary-button" onClick={()=>{void discard();}}>
        Отменить несохранённый матч</button>
    </fieldset>:own&&prematch?<fieldset disabled={locked||Boolean(paused)}>
      <legend>Состав и тактика вашего клуба</legend>
      <p>{lineupDelegated?'Состав определён назначенным тренером.':'Выберите стартовый состав из допущенных игроков.'}</p>
      <ol>{starters.map((id,index)=><li key={index}>
        <label>Игрок {index+1}{' '}
          <select aria-label={'Дополнительный матч: игрок '+(index+1)}
            disabled={lineupDelegated} value={id}
            onChange={event=>setStarters(values=>values.map((value,i)=>
              i===index?event.target.value:value))}>
            {prematch.eligible.filter(playerId=>playerId===id||!starters.includes(playerId))
              .map(playerId=><option key={playerId} value={playerId}>
                {name(playerId)} · {players.get(playerId)?.primaryPosition}</option>)}
          </select>
        </label>
      </li>)}</ol>
      <p>Запасные ({bench.length} из 12): {bench.map(name).join(', ')||'нет'}.</p>
      {!lineupDelegated&&<details>
        <summary>Выбрать запасных вручную</summary>
        <p>Только допущенные игроки вне стартового состава.</p>
        <button type="button" className="secondary-button"
          onClick={()=>setManualBench(null)}>Автоподбор запасных</button>
        <button type="button" className="secondary-button"
          onClick={()=>setManualBench([])}>Очистить список запасных</button>
        <ul className="extra-bench-choices">
          {prematch.eligible.filter(id=>!starters.includes(id)).map(id=><li key={id}>
            <label><input type="checkbox" checked={bench.includes(id)}
              disabled={!bench.includes(id)&&bench.length===RULES.maxBench}
              onChange={event=>setManualBench(event.target.checked?
                [...bench,id]:bench.filter(value=>value!==id))}/>
              {' '}{name(id)} · {players.get(id)?.primaryPosition}</label>
          </li>)}
        </ul>
      </details>}
      <label>Схема{' '}
        <select value={formation} disabled={tacticsDelegated}
          onChange={event=>setFormation(event.target.value)}>
          {[...new Set([prematch.choice.tactics.formation,...FORMATIONS])]
            .map(value=><option key={value}>{value}</option>)}
        </select>
      </label>{' '}
      <label>Настрой{' '}
        <select value={preset} disabled={tacticsDelegated}
          onChange={event=>{
            setPreset(event.target.value);
            setPrematchEdits(event.target.value==='staff'?{}:retainShapeEdits);
          }}>
          <option value="staff">Исходная тактика</option>
          {PRESETS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      {choice&&<ExtraTacticalValues plan={choice.tactics} disabled={tacticsDelegated}
        onChange={edits=>setPrematchEdits(values=>({...values,...edits}))}/>}
      {tacticsDelegated&&<p>Тактика определена назначенным сотрудником.</p>}
      {!legal&&<p role="alert">Состав не соответствует ограничениям: проверьте вратаря, лимит легионеров и число игроков.</p>}
    </fieldset>:own?<p role="alert">Не удалось сформировать допустимый состав. Матч не рассчитан.</p>:
      <p>Матч двух других клубов рассчитывается автоматически.</p>}
    {own&&!paused&&<>
      <label>Первая пауза{' '}
        <select value={firstMinute} disabled={locked}
          onChange={event=>setFirstMinute(Number(event.target.value))}>
          {Array.from({length:17},(_,i)=>(i+1)*5).map(minute=>
            <option key={minute} value={minute}>{minute}′</option>)}
        </select>
      </label>
      <button type="button" disabled={locked||!legal||!prematch}
        onClick={()=>{void begin();}}>{firstMinute===45?'Сыграть до перерыва':
          'Сыграть до выбранной паузы'}</button>
    </>}
    <button type="button" disabled={locked||(!paused&&(!legal||own&&!prematch))||
      Boolean(paused&&(!halfScore||!validOrders||substitute&&(!selectedOut||!selectedIn)))}
      onClick={()=>{void play();}}>{busy?'Сохраняется матч…':paused?
        'Продолжить и сохранить дополнительный матч':'Сыграть дополнительный матч'}</button>
    {invalidPause&&<button type="button" className="secondary-button"
      disabled={disabled||busy} onClick={()=>{void discardInvalid();}}>
      Удалить повреждённый черновик (сохранить карьеру)</button>}
    {error&&<><p role="alert">Результат не подтверждён: {error}. Сохранение не заменено.</p>
      <button type="button" className="secondary-button" disabled={disabled||busy}
        onClick={onReload}>Перечитать сохранение</button></>}
  </section>;
}

/** Extra fixtures use the same source replay, not an alternative score engine. */
export function M2ExtraCompetitionStage(props:Props){
  const {career,gate,prematch,reportId,onReportSelect,onReturnCalendar}=props;
  const next=gate.plan.fixtures[gate.journal.revision];
  const own=Boolean(next&&(next.homeClubId===career.selectedClubId||
    next.awayClubId===career.selectedClubId));
  const clubs=new Map(career.catalog.clubs.map(c=>[c.id,c.displayName]));
  const label=(id:string)=><LigaClubLabel clubId={id} name={clubs.get(id)??id}/>;
  const last=gate.journal.entries.at(-1);
  const reportDetails=useRef<HTMLDetailsElement>(null);
  const reportSummary=useRef<HTMLElement>(null);
  const report=gate.journal.entries.find(entry=>entry.fixtureId===reportId)??last;
  const played=new Map(gate.journal.entries.map(entry=>[entry.fixtureId,entry]));
  return <section aria-label="Игровой этап дополнительного соревнования">
    <h4>Дополнительные матчи</h4>
    <p>Сыграно: {gate.journal.revision} из {gate.plan.fixtures.length}. Формат:
      один круг в каждой группе, даты и хозяева определены игровым организатором.</p>
    {gate.journal.policyVersion===2&&<p>Этап {gate.phaseCount} из максимум трёх.
      При повторном равенстве играют только оставшиеся равные команды;
      уже определённые места не меняются.</p>}
    {next?<><p>Следующий матч: {label(next.homeClubId)} — {label(next.awayClubId)} ·
      {' '}{next.kickoff.slice(0,10)} 19:00 МСК</p>
      <ExtraMatchControls key={next.id} {...props} prematch={prematch} own={own}/>
    </>:<p>{gate.placements?.some(tier=>tier.unresolved)?
      'Дополнительный этап завершён, но для оставшегося равенства требуется новое решение организатора.':
      'Дополнительный этап завершён. Итоговые места определены.'}</p>}
    <details>
      <summary>Календарь дополнительного соревнования</summary>
      <ul className="extra-fixture-list">{gate.plan.fixtures.map(fixture=>{
        const entry=played.get(fixture.id);
        const score=entry?entry.result.report.home.goals+' : '+entry.result.report.away.goals:'Не сыгран';
        return <li key={fixture.id} data-extra-fixture={fixture.id}
          data-extra-played={entry?'true':'false'}>
          <span>{fixture.kickoff.slice(0,10)} · {label(fixture.homeClubId)} — {label(fixture.awayClubId)}</span>
          {' '}{entry?<button type="button" className="secondary-button"
            aria-label={'Протокол '+(clubs.get(fixture.homeClubId)??fixture.homeClubId)+' — '+
              (clubs.get(fixture.awayClubId)??fixture.awayClubId)}
            onClick={()=>{
              onReportSelect(fixture.id);
              if(reportDetails.current)reportDetails.current.open=true;
              reportSummary.current?.focus();
            }}>{score}</button>:<strong>{score}</strong>}
        </li>;
      })}</ul>
    </details>
    {report&&<details id="club-extra-report" ref={reportDetails} tabIndex={-1}><summary ref={reportSummary}>Протокол дополнительного матча · {report.fixtureId===last?.fixtureId?'последний':'выбранный'}</summary>
      <label>Сыгранный матч{' '}
        <select aria-label="Протокол дополнительного матча"
          value={report.fixtureId} onChange={event=>onReportSelect(event.target.value)}>
          {gate.plan.fixtures.filter(fixture=>played.has(fixture.id)).map(fixture=>
            <option key={fixture.id} value={fixture.id}>
              {clubs.get(fixture.homeClubId)??fixture.homeClubId} — {clubs.get(fixture.awayClubId)??fixture.awayClubId}
            </option>)}
        </select>
      </label>
      {report.source.managedXI?.authority&&
        <M2StaffDecisionSummary career={career} choice={report.source.managedXI}/>}
      <M1MatchReport entry={report} catalog={career.catalog}/>
      <button type="button" className="secondary-button" onClick={onReturnCalendar}>Вернуться в календарь клуба</button>
    </details>}
  </section>;
}
