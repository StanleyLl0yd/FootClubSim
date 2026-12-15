import {useMemo,useState} from 'react';
import {inspectM2ExtraCompetitionPrematch,type M2ExtraCompetitionGate,
  type M1V188Journal,type M1V188ManagedXI,type M2ExtraPrematch}
  from '../core/m1-v188-league-source-journal.js';
import {commitM2PersistedExtraCompetitionMatch} from '../browser/m1-v188-league-store.js';
import {m2DefaultBench} from '../core/m2-matchday-selection.js';
import {validateLineup} from '../core/validation.js';
import type {InitialCareerSave} from '../core/save.js';
import {LigaClubLabel} from './LigaClubLabel.js';
import {M1MatchReport} from './M1MatchReport.js';

type Gate=Extract<M2ExtraCompetitionGate,{ok:true}>;
type Props={readonly career:InitialCareerSave;readonly regular:M1V188Journal;
  readonly gate:Gate;readonly disabled:boolean;
  readonly onSaved:(gate:Gate)=>void;readonly onReload:()=>void};
const RULES={starterCount:11,maxBench:12,maxForeignersOnField:7} as const;
const PRESETS=[
  {id:'balanced',label:'Баланс',mentality:0,pressing:50,tempo:50},
  {id:'defend',label:'Сдерживать',mentality:-1,pressing:30,tempo:30},
  {id:'attack',label:'Прессинг и атака',mentality:1,pressing:70,tempo:70},
] as const;
const FORMATIONS=['4-2-3-1','4-3-3','4-4-2','3-5-2','5-3-2'];

function ExtraMatchControls({career,regular,gate,disabled,onSaved,onReload,
  prematch,own}:Props&{readonly prematch:M2ExtraPrematch|null;readonly own:boolean}){
  const [starters,setStarters]=useState<string[]>(()=>[...(prematch?.choice.starters??[])]);
  const [manualBench,setManualBench]=useState<string[]|null>(null);
  const [formation,setFormation]=useState(prematch?.choice.tactics.formation??'4-2-3-1');
  const [preset,setPreset]=useState<string>('staff');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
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
      }:{})})},
  }:undefined;
  const legal=!own||Boolean(choice&&club&&validateLineup({
    clubId:career.selectedClubId,starters:choice.starters,bench:choice.bench??[],
  },club,players,RULES).length===0);
  const name=(id:string)=>players.get(id)?.displayName??id;
  async function play(){
    if(disabled||busy||!legal||own&&!choice)return;
    setBusy(true);setError('');
    try{
      const result=await commitM2PersistedExtraCompetitionMatch(career.careerId,
        gate.journal.revision,regular.delegation?.revision??0,own?choice:undefined);
      onSaved(result);
    }catch(reason){
      setError(reason instanceof Error?reason.message:String(reason));
    }finally{setBusy(false);}
  }
  return <section aria-label="Следующий дополнительный матч">
    {own&&prematch?<fieldset disabled={disabled||busy}>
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
          onChange={event=>setPreset(event.target.value)}>
          <option value="staff">Исходная тактика</option>
          {PRESETS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      {tacticsDelegated&&<p>Тактика определена назначенным сотрудником.</p>}
      {!legal&&<p role="alert">Состав не соответствует ограничениям: проверьте вратаря, лимит легионеров и число игроков.</p>}
    </fieldset>:own?<p role="alert">Не удалось сформировать допустимый состав. Матч не рассчитан.</p>:
      <p>Матч двух других клубов рассчитывается автоматически.</p>}
    <button type="button" disabled={disabled||busy||!legal||own&&!prematch}
      onClick={()=>{void play();}}>{busy?'Сохраняется матч…':'Сыграть дополнительный матч'}</button>
    {error&&<><p role="alert">Результат не подтверждён: {error}. Сохранение не заменено.</p>
      <button type="button" className="secondary-button" disabled={disabled||busy}
        onClick={onReload}>Перечитать сохранение</button></>}
  </section>;
}

/** Extra fixtures use the same source replay, not an alternative score engine. */
export function M2ExtraCompetitionStage(props:Props){
  const {career,regular,gate}=props;
  const next=gate.plan.fixtures[gate.journal.revision];
  const own=Boolean(next&&(next.homeClubId===career.selectedClubId||
    next.awayClubId===career.selectedClubId));
  const prematch=useMemo(()=>own?inspectM2ExtraCompetitionPrematch(
    career,regular,gate.journal):null,[career,regular,gate.journal,own]);
  const clubs=new Map(career.catalog.clubs.map(c=>[c.id,c.displayName]));
  const label=(id:string)=><LigaClubLabel clubId={id} name={clubs.get(id)??id}/>;
  const last=gate.journal.entries.at(-1);
  const [reportId,setReportId]=useState('');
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
            onClick={()=>setReportId(fixture.id)}>{score}</button>:<strong>{score}</strong>}
        </li>;
      })}</ul>
    </details>
    {report&&<details><summary>Протокол дополнительного матча · {report.fixtureId===last?.fixtureId?'последний':'выбранный'}</summary>
      <label>Сыгранный матч{' '}
        <select aria-label="Протокол дополнительного матча"
          value={report.fixtureId} onChange={event=>setReportId(event.target.value)}>
          {gate.plan.fixtures.filter(fixture=>played.has(fixture.id)).map(fixture=>
            <option key={fixture.id} value={fixture.id}>
              {clubs.get(fixture.homeClubId)??fixture.homeClubId} — {clubs.get(fixture.awayClubId)??fixture.awayClubId}
            </option>)}
        </select>
      </label>
      <M1MatchReport entry={report} catalog={career.catalog}/></details>}
  </section>;
}
