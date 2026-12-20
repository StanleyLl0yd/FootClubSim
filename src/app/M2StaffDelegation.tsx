import {m2PreviewStaff,type M2Delegation,
  type M2DelegationArea,type M2DelegationAssignment}
  from '../core/m2-staff-delegation.js';
import type {InitialCareerSave} from '../core/save.js';
import type {M1V188ManagedXI} from '../core/m1-v188-league-source-journal.js';

export function M2StaffDelegation({career,authority,disabled,onChange,hidden}:{
  readonly hidden?:boolean;
  readonly career:InitialCareerSave;readonly authority:M2Delegation;
  readonly disabled:boolean;
  readonly onChange:(value:M2DelegationAssignment)=>void;
}){
  const staff=m2PreviewStaff(career);
  if(!staff.length)return null;
  const labels={lineup:'Стартовый состав и запасные',tactics:'Схема и тактика до матча'};
  return <details id="club-staff" tabIndex={-1} hidden={hidden} className="season-club-details club-view"
    data-assignment-revision={authority.revision}>
    <summary>Обязанности тренерского штаба</summary>
    <p className="subtle">Сотрудники вымышленные. Назначения сохраняются в
      карьере и применяются к следующему матчу. Вы можете вернуть любую
      обязанность себе. При делегировании состава сотрудник также выбирает запасных.
      Замены и указания во время матча остаются вашими.</p>
    <p className="subtle">Пока недоступны: тренировки, развитие игроков,
      скаутинг, трансферы, контракты, найм сотрудников, молодёжная команда
      и административные обязанности. Их нельзя назначить сотруднику,
      пока соответствующие игровые функции не реализованы.</p>
    <div className="club-staff-cards">
      {staff.map(person=><article key={person.id} className="club-dashboard-card"
        data-staff-person-id={person.id}>
        <h3>{person.name}</h3><p className="subtle">{person.role}</p>
        {person.areas.length>0?<><p>Подготовка: {person.preparation}/20 · Тактика: {person.tactics}/20</p>
          <p className="subtle">{person.areas.map(area=>labels[area]).join(' · ')}</p></>:
          <p className="subtle">Обязанности пока недоступны.</p>}
      </article>)}
    </div>
    <M2StaffAssignmentControls career={career} authority={authority}
      disabled={disabled} onChange={onChange} idPrefix="staff"/>
    <p className="subtle">Обновление обязанностей: {authority.revision}.
      Навыки сотрудников определяют подбор по готовности и выбор установок.</p>
  </details>;
}
export function M2StaffAssignmentControls({career,authority,disabled,onChange,idPrefix}:{
  readonly career:InitialCareerSave;readonly authority:M2Delegation;
  readonly disabled:boolean;readonly idPrefix:string;
  readonly onChange:(value:M2DelegationAssignment)=>void;
}){
  const staff=m2PreviewStaff(career);
  if(!staff.length)return null;
  const labels={lineup:'Стартовый состав и запасные',tactics:'Схема и тактика до матча'};
  return <div className="staff-delegation-grid">
      {(['lineup','tactics'] as const).map((area:M2DelegationArea)=>
        <label key={area} htmlFor={idPrefix+'-'+area}>{labels[area]}
          <select id={idPrefix+'-'+area} value={authority[area]??''}
            disabled={disabled}
            onChange={event=>onChange({lineup:authority.lineup,
              tactics:authority.tactics,[area]:event.target.value||null})}>
            <option value="">Вы (тренер)</option>
            {staff.filter(person=>person.areas.includes(area)).map(person=>
              <option key={person.id} value={person.id}>
                {person.name} — {person.role} ({area==='lineup'?
                  person.preparation:person.tactics}/20)
              </option>)}
          </select>
        </label>)}
    </div>;
}
export function M2StaffDecisionSummary({career,choice}:{
  readonly career:InitialCareerSave;readonly choice:M1V188ManagedXI;
}){
  const authority=choice.authority;
  if(!authority)return null;
  const staff=m2PreviewStaff(career);
  const actor=(id:string|null)=>id===null?'Вы (тренер)':
    staff.find(person=>person.id===id)?.name??'Неизвестный сотрудник';
  const names=new Map(career.catalog.players.map(p=>[p.id,p.displayName]));
  return <details className="season-club-details"
    data-staff-starters={JSON.stringify(choice.starters)}
    data-staff-tactics={JSON.stringify(choice.tactics)}>
    <summary>Решения штаба · состав: {actor(authority.lineup)}
      {' · '}тактика: {actor(authority.tactics)}</summary>
    <p>Схема {choice.tactics.formation} · настрой {choice.tactics.mentality}
      {' · '}прессинг {choice.tactics.pressing} · темп {choice.tactics.tempo}
      {' · '}компактность {choice.tactics.compactness} · высота обороны {choice.tactics.defensiveLine}
      {' · '}риск передач {choice.tactics.passingRisk}</p>
    <p>Стартовые игроки: {choice.starters.map(id=>names.get(id)??id).join(', ')}.</p>
    {choice.schemaVersion===2&&<p>Запасные: {choice.bench.length?
      choice.bench.map(id=>names.get(id)??id).join(', '):'нет'}.</p>}
    <p className="subtle">Версия назначения {authority.revision}; решения
      входят в проверяемый протокол матча.</p>
  </details>;
}
