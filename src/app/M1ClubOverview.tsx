import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {deriveM2ClubParticipation} from '../core/m2-club-participation.js';
import {M2_PERSONNEL_SNAPSHOT_DATE} from '../core/m2-personnel-profiles.js';
import {readM2LeagueRegistration} from '../core/m2-league-personnel.js';
import type {M2FixtureDate} from '../core/m2-fictional-fixture-dates.js';
import {M2FixtureDateLabel} from './M2FixtureDateLabel.js';
import {M2RegistrationPeriods} from './M2RegistrationPeriods.js';
import type {ClubWorkspaceSection} from './ClubWorkspaceNavigation.js';
import type {Fixture} from '../core/fixtures.js';
import type {InitialCareerSave} from '../core/save.js';
import type {M1V188Journal,M1V188FictionalHold,M1V188HoldInspection,M2ExtraCompetitionGate,M2ExtraPrematch} from '../core/m1-v188-league-source-journal.js';
import {FIELD_ATTRIBUTE_KEYS,GOALKEEPER_ATTRIBUTE_KEYS,type AttributeKey,type Position} from '../core/model.js';
import {m1V2PositionGroup} from '../core/m1-v2-formation-fit.js';
import {deriveM1V188ScorerStandings,type M1V188ScorerRow} from '../core/m1-v188-scorers.js';
import {LigaClubLabel} from './LigaClubLabel.js';

const POSITION_LABELS:Readonly<Record<Position,string>>={
  GK:'ВР',DL:'ЛЗ',DC:'ЦЗ',DR:'ПЗ',WBL:'ЛК',WBR:'ПК',
  DM:'ОП',ML:'ЛП',MC:'ЦП',MR:'ПП',AML:'ЛВ',AMC:'АП',
  AMR:'ПВ',ST:'Н',
};

const ATTRIBUTE_LABELS:Readonly<Record<AttributeKey,string>>={
  firstTouch:'Первое касание',shortPassing:'Короткий пас',longPassing:'Длинный пас',
  dribbling:'Дриблинг',finishing:'Завершение атак',tackling:'Отбор мяча',
  marking:'Опека',heading:'Игра головой',crossing:'Навесы',setPieces:'Стандарты',
  decisions:'Принятие решений',anticipation:'Предвидение',composure:'Хладнокровие',
  defensivePositioning:'Выбор позиции в обороне',offBallMovement:'Игра без мяча',
  vision:'Видение поля',workRate:'Работоспособность',teamwork:'Командная игра',
  aggression:'Агрессивность',leadership:'Лидерство',acceleration:'Ускорение',
  sprintSpeed:'Скорость',agility:'Ловкость',balance:'Баланс',stamina:'Выносливость',
  strength:'Сила',jumpingReach:'Прыгучесть',naturalFitness:'Естественная форма',
  handling:'Ловля мяча',reflexes:'Рефлексы',oneOnOnes:'Выходы один на один',
  aerialCommand:'Игра на выходах',distribution:'Ввод мяча в игру',
};
const ATTRIBUTE_GROUPS=[
  {label:'Техника',keys:FIELD_ATTRIBUTE_KEYS.slice(0,10)},
  {label:'Ментальные',keys:FIELD_ATTRIBUTE_KEYS.slice(10,20)},
  {label:'Физические',keys:FIELD_ATTRIBUTE_KEYS.slice(20)},
  {label:'Вратарские',keys:GOALKEEPER_ATTRIBUTE_KEYS},
];

const squadGroup=(position:Position)=>{
  const group=m1V2PositionGroup(position);
  return group===null?'GK':group==='defenders'?'DEF':
    group==='advanced'||group==='strikers'?'ATT':'MID';
};

const HOLD_LABELS:Readonly<Record<M1V188FictionalHold['reason'],string>>={
  'straight-red':'Красная карточка',
  'second-yellow':'Вторая жёлтая карточка',
  'four-cautions':'Накопление жёлтых карточек',
  'fictional-injury':'Травма',
  'unresolved-head-trauma':'Травма без подтверждённого возврата',
  'simple-caution-history':'Предупреждение',
};

export function M1ClubOverview({
  career,journal,fixtures,fixtureDates,conditionById:regularConditionById,scorerRows,inspection,section,onOpenReport,extraGate,extraPrematch,
}:{
  readonly section?:ClubWorkspaceSection;
  readonly onOpenReport:(fixtureId:string)=>void;
  readonly career:InitialCareerSave;
  readonly journal:M1V188Journal;
  readonly fixtures:readonly Fixture[];
  readonly fixtureDates?:ReadonlyMap<string,M2FixtureDate>;
  readonly conditionById:ReadonlyMap<string,number>;
  readonly scorerRows:readonly M1V188ScorerRow[]|null;
  readonly inspection:M1V188HoldInspection|null;
  readonly extraPrematch:M2ExtraPrematch|null;
  readonly extraGate:Extract<M2ExtraCompetitionGate,{ok:true}>|undefined;
}){
  const [rosterSearch,setRosterSearch]=useState('');
  const [rosterGroup,setRosterGroup]=useState('all');
  const [rosterSort,setRosterSort]=useState('default');
  const [rosterAvailability,setRosterAvailability]=useState('all');
  const [rosterRegistration,setRosterRegistration]=useState('all');
  const [profileId,setProfileId]=useState<string|null>(null);
  const profileHeading=useRef<HTMLHeadingElement>(null);
  const profileOpener=useRef<HTMLButtonElement>(null);
  const rosterSearchInput=useRef<HTMLInputElement>(null);
  useLayoutEffect(()=>{
    if(profileId!==null)profileHeading.current?.focus();
  },[profileId]);
  const participation=useMemo(()=>section===undefined||section==='squad'?
    deriveM2ClubParticipation(career,fixtures,journal.entries):null,
  [career,fixtures,journal,section]);
  const extraPlayed=Boolean(extraGate?.plan.fixtures.slice(0,extraGate.journal.revision)
    .some(f=>f.homeClubId===career.selectedClubId||f.awayClubId===career.selectedClubId));
  const extraStats=useMemo(()=>{
    if(!extraGate||!extraPlayed||section!==undefined&&section!=='squad')return null;
    const participation=deriveM2ClubParticipation(career,extraGate.plan.fixtures,extraGate.journal.entries);
    const scorers=deriveM1V188ScorerStandings(career,extraGate.plan.fixtures,extraGate.journal.entries);
    return participation&&scorers?{participation,scorerById:new Map(scorers.rows.map(row=>[row.playerId,row]))}:null;
  },[career,extraGate,extraPlayed,section]);
  const registration=useMemo(()=>readM2LeagueRegistration(career.catalog,career.selectedClubId),[career]);
  const bioById=useMemo(()=>new Map((registration?.biographies??[])
    .map(row=>[row.personId,row])),[registration]);
  const registrationFilter=registration?rosterRegistration:'all';
  const team=career.catalog.clubs.find(
    club=>club.id===career.selectedClubId);
  if(!team||journal.careerId!==career.careerId||
      journal.revision!==journal.entries.length)return null;
  const playerById=new Map(career.catalog.players.map(player=>
    [player.id,player]));
  const scorerById=new Map((scorerRows??[]).map(row=>
    [row.playerId,row]));
  const nameByClub=new Map(career.catalog.clubs.map(club=>
    [club.id,club.displayName]));
  const nextOwn=fixtures.slice(journal.revision).find(f=>
    f.homeClubId===team.id||f.awayClubId===team.id);
  const currentExtra=extraPrematch&&extraGate?.plan.fixtures[extraGate.journal.revision]?.id===extraPrematch.fixture.id?
    extraPrematch:null;
  const conditionById=nextOwn?regularConditionById:currentExtra?.conditionById??new Map<string,number>();
  const regularAvailabilityKnown=Boolean(nextOwn&&inspection?.ok&&
    inspection.journalRevision===journal.revision);
  const availabilityKnown=regularAvailabilityKnown||currentExtra!==null;
  const extraEligible=currentExtra?new Set(currentExtra.eligible):null;
  const holdsById=new Map<string,M1V188FictionalHold[]>();
  if(regularAvailabilityKnown&&inspection?.ok){
    for(const hold of inspection.holds){
      if(hold.clubId!==team.id||hold.remainingOwnFixtures===0)continue;
      const existing=holdsById.get(hold.playerId)??[];
      existing.push(hold);
      holdsById.set(hold.playerId,existing);
    }
  }
  const blocked=(id:string)=>extraEligible?!extraEligible.has(id):holdsById.has(id);
  const cautionTallies=inspection?.ok&&inspection.journalRevision===journal.revision?
    inspection.cautionTallies:undefined;
  const cautionsById=new Map((cautionTallies??[]).filter(row=>row.clubId===team.id)
    .map(row=>[row.playerId,row]));
  const riskKnown=regularAvailabilityKnown&&cautionTallies!==undefined;
  const atRisk=(id:string)=>cautionsById.get(id)?.cautionsUntilBan===1;
  const availabilityFilter=!availabilityKnown||
    rosterAvailability==='caution-risk'&&!riskKnown?'all':rosterAvailability;
  const unavailable=team.registeredPlayerIds.filter(blocked).length;
  const profile=profileId!==null&&team.registeredPlayerIds.includes(profileId)?
    playerById.get(profileId):undefined;
  const profileBio=profile?registration?.biographies.find(row=>row.personId===profile.id):undefined;
  const profileHolds=profile?holdsById.get(profile.id)??[]:[];
  const profileCondition=profile?conditionById.get(profile.id):undefined;
  const profileScorer=profile?scorerById.get(profile.id):undefined;
  const profileParticipation=profile?participation?.get(profile.id):undefined;
  const profileExtra=profile?extraStats?.participation.get(profile.id):undefined;
  const profileExtraScorer=profile?extraStats?.scorerById.get(profile.id):undefined;
  const profileCautions=profile?cautionsById.get(profile.id):undefined;
  const played=new Map(journal.entries.map(entry=>
    [entry.fixtureId,entry]));
  const ownFixtures=fixtures.filter(f=>
    f.homeClubId===team.id||f.awayClubId===team.id);
  const rows=ownFixtures.map(f=>{
    const home=f.homeClubId===team.id;
    const entry=played.get(f.id);
    const mine=entry?home?
      entry.result.report.home.goals:entry.result.report.away.goals:null;
    const theirs=entry?home?
      entry.result.report.away.goals:entry.result.report.home.goals:null;
    const outcome=mine===null||theirs===null?null:
      mine>theirs?'win':mine<theirs?'loss':'draw';
    return{fixture:f,home,entry,mine,theirs,outcome};
  });
  const extraRows=(extraGate?.plan.fixtures??[]).filter(f=>
    f.homeClubId===team.id||f.awayClubId===team.id).map(f=>{
    const home=f.homeClubId===team.id;
    const entry=extraGate?.journal.entries.find(entry=>entry.fixtureId===f.id);
    const mine=entry?(home?entry.result.report.home.goals:entry.result.report.away.goals):null;
    const theirs=entry?(home?entry.result.report.away.goals:entry.result.report.home.goals):null;
    return {fixture:f,home,mine,theirs};
  });
  const form=rows.filter(r=>r.outcome!==null).slice(-5);
  const query=rosterSearch.trim().toLocaleLowerCase('ru');
  const visibleRoster=team.registeredPlayerIds.filter(id=>{
    const player=playerById.get(id);
    const bio=bioById.get(id);
    const registrationMatch=registrationFilter==='all'||bio&&(
      registrationFilter==='foreign'?player?.foreignerForCompetition:
      registrationFilter==='homegrown'?bio.training!=='none':
      registrationFilter==='club'||registrationFilter==='association'?
        bio.training===registrationFilter:bio.list===registrationFilter);
    return player&&registrationMatch&&(availabilityFilter==='all'||
      (availabilityFilter==='caution-risk'?atRisk(id):
        (availabilityFilter==='blocked')===blocked(id)))&&
      (rosterGroup==='all'||
      squadGroup(player.primaryPosition)===rosterGroup)&&
      (!query||player.displayName.toLocaleLowerCase('ru').includes(query));
  });
  if(rosterSort==='readiness')visibleRoster.sort((a,b)=>
    (conditionById.get(b)??-1)-(conditionById.get(a)??-1));
  if(rosterSort==='goals'&&scorerRows!==null)visibleRoster.sort((a,b)=>
    (scorerById.get(b)?.goals??0)-(scorerById.get(a)?.goals??0));
  if(rosterSort==='minutes'&&participation)visibleRoster.sort((a,b)=>
    (participation.get(b)?.physicalSeconds??0)-(participation.get(a)?.physicalSeconds??0));
  return <div className="season-club-overview" hidden={section!==undefined&&section!=='squad'&&section!=='calendar'}>
    <div className="season-club-summary" hidden={section==='calendar'}>
      <strong>Ваш клуб: {team.displayName}</strong>
      <span className="subtle">Сыграно в 30 турах: {rows.filter(r=>r.entry).length} из 30</span>
      <span className="subtle">Последние результаты 30 туров: {' '}
        {form.length?form.map(r=>r.outcome==='win'?'В':
          r.outcome==='draw'?'Н':'П').join(' · '):'пока нет'}
      </span>
    </div>
    <p className="subtle season-availability-summary" hidden={section==='calendar'}
      data-extra-availability-fixture={currentExtra?.fixture.id}>
      {currentExtra?<>Дополнительный матч: доступны {team.registeredPlayerIds.length-unavailable} из{' '}
        {team.registeredPlayerIds.length}. Не смогут сыграть: {unavailable}.</>:
      availabilityKnown&&nextOwn?
        <>Тур {nextOwn.round}: без индивидуальных ограничений {' '}
          {team.registeredPlayerIds.length-unavailable} из {team.registeredPlayerIds.length}.
          Не смогут сыграть: {unavailable}.
          {riskKnown&&<> До дисквалификации одно предупреждение: {' '}
            {team.registeredPlayerIds.filter(atRisk).length}.</>}</>:
        nextOwn?'Не удалось подтвердить ограничения состава.':
          extraGate?.plan.fixtures.slice(extraGate.journal.revision).some(f=>f.homeClubId===team.id||f.awayClubId===team.id)?
          'Доступность будет подтверждена, когда дополнительный матч клуба станет очередным.':
          'Следующего матча в основных турах нет.'}
    </p>
    <details id="club-calendar" className="season-club-details club-view" tabIndex={-1}
      hidden={section==='squad'}>
      <summary>Календарь вашего клуба · 30 туров{extraRows.length?' + дополнительный этап':''}</summary>
      <p className="subtle">Нажмите на счёт сыгранного матча, чтобы открыть его протокол.
        {fixtureDates?.size?' Даты — оригинальный игровой календарь, не официальный график РПЛ.':''}</p>
      <ol className="season-own-calendar">
        {rows.map(({fixture,home,entry,mine,theirs,outcome})=>
          <li key={fixture.id} className={entry?'season-played':'season-upcoming'}>
            <span className="subtle">Тур {fixture.round}</span>
            <span>{home?'Дома':'В гостях'}: {' '}
              <strong>
                <LigaClubLabel
                  clubId={home?fixture.awayClubId:fixture.homeClubId}
                  name={nameByClub.get(home?
                    fixture.awayClubId:fixture.homeClubId)??''}/>
              </strong>
            </span>
            <strong className={outcome?'season-form-'+outcome:undefined}>
              {entry&&mine!==null&&theirs!==null?
                <button type="button" className="season-calendar-report"
                  data-calendar-report-id={fixture.id}
                  aria-label={'Протокол: тур '+fixture.round+', '+
                    (home?'дома против ':'в гостях против ')+
                    (nameByClub.get(home?fixture.awayClubId:fixture.homeClubId)??'')+
                    ', счёт вашего клуба '+mine+' : '+theirs}
                  title="Открыть протокол матча"
                  onClick={()=>onOpenReport(fixture.id)}>{mine} : {theirs}</button>:'—'}
            </strong>
            <M2FixtureDateLabel row={fixtureDates?.get(fixture.id)}/>
          </li>)}
      </ol>
      {extraRows.length>0&&<>
        <h4>Дополнительные матчи вашего клуба</h4>
        <ol className="season-extra-calendar">
          {extraRows.map(({fixture,home,mine,theirs})=>
            <li key={fixture.id} data-club-extra-fixture={fixture.id}
              className={mine===null?'season-upcoming':'season-played'}>
              <span className="subtle">Доп.</span>
              <span>{home?'Дома':'В гостях'}: {' '}
                <strong><LigaClubLabel
                  clubId={home?fixture.awayClubId:fixture.homeClubId}
                  name={nameByClub.get(home?fixture.awayClubId:fixture.homeClubId)??''}/></strong>
              </span>
              <strong className={mine===null||theirs===null?undefined:
                mine>theirs?'season-form-win':mine<theirs?'season-form-loss':'season-form-draw'}>
                {mine!==null&&theirs!==null?<button type="button" className="season-calendar-report"
                  data-extra-calendar-report-id={fixture.id}
                  aria-label={'Протокол дополнительного матча, '+(home?'дома против ':'в гостях против ')+
                    (nameByClub.get(home?fixture.awayClubId:fixture.homeClubId)??'')+', счёт вашего клуба '+mine+' : '+theirs}
                  onClick={()=>onOpenReport(fixture.id)}>{mine} : {theirs}</button>:'—'}
              </strong>
              <M2FixtureDateLabel row={{fixtureId:fixture.id,kickoff:fixture.kickoff}}/>
            </li>)}
        </ol>
      </>}
    </details>
    <details id="club-squad" className="season-club-details club-view" tabIndex={-1}
      hidden={section==='calendar'}>
      <summary>Состав команды · {team.registeredPlayerIds.length} футболистов</summary>
      {registration&&<p data-club-registration={career.selectedClubId} className="subtle">
        Игровая заявка: 3А {registration.counts.form3A}/25 · 3Б {registration.counts.form3B}/30 ·
        {' '}легионеры {registration.counts.legionnaires3A3B}/12 ·
        {' '}3С {registration.counts.form3C}/50 ·
        {' '}воспитанники {registration.counts.homegrown3A} (минимум 12; клуба {registration.counts.clubTrained3A}/4,
        {' '}ассоциации {registration.counts.associationTrained3A}/8) ·
        {' '}вратари 3А/3Б {registration.counts.goalkeepers3A3B} (минимум 2) ·
        {' '}аренды из клубов лиги {registration.counts.rplLoans}/2.
        {' '}Численные лимиты проверены; это вымышленная заявка, не регистрация РФС.
      </p>}
      {registration&&fixtureDates?.size===240&&
        <M2RegistrationPeriods nextMatch={nextOwn?fixtureDates.get(nextOwn.id):undefined}/>}
      <div className="season-roster-controls">
        <label htmlFor="season-roster-search">Поиск по имени
          <input id="season-roster-search" ref={rosterSearchInput} type="search"
            value={rosterSearch}
            onChange={event=>setRosterSearch(event.target.value)}/>
        </label>
        <label htmlFor="season-roster-group">Амплуа
          <select id="season-roster-group" value={rosterGroup}
            onChange={event=>setRosterGroup(event.target.value)}>
            <option value="all">Все</option>
            <option value="GK">Вратари</option>
            <option value="DEF">Защитники</option>
            <option value="MID">Полузащитники</option>
            <option value="ATT">Нападающие</option>
          </select>
        </label>
        <label htmlFor="season-roster-availability">Доступность
          <select id="season-roster-availability"
            value={availabilityFilter}
            disabled={!availabilityKnown}
            onChange={event=>setRosterAvailability(event.target.value)}>
            <option value="all">Все</option>
            <option value="clear">Без индивидуальных ограничений</option>
            <option value="blocked">Пропускают матч</option>
            {riskKnown&&<option value="caution-risk">Одна жёлтая до дисквалификации</option>}
          </select>
        </label>
        {registration&&<label htmlFor="season-roster-registration">Заявка
          <select id="season-roster-registration" value={registrationFilter}
            onChange={event=>setRosterRegistration(event.target.value)}>
            <option value="all">Все игроки</option>
            <option value="3A">Основной список 3А</option>
            <option value="3B">Дополнительный список 3Б</option>
            <option value="homegrown">Воспитанники</option>
            <option value="club">Воспитанники клуба</option>
            <option value="association">Воспитанники ассоциации</option>
            <option value="foreign">Легионеры</option>
          </select>
        </label>}
        <label htmlFor="season-roster-sort">Сортировка
          <select id="season-roster-sort" value={rosterSort}
            onChange={event=>setRosterSort(event.target.value)}>
            <option value="default">По списку клуба</option>
            <option value="readiness">По готовности</option>
            <option value="goals" disabled={scorerRows===null}>По голам{extraPlayed?' (30 туров)':''}</option>
            <option value="minutes" disabled={!participation}>По игровому времени{extraPlayed?' (30 туров)':''}</option>
          </select>
        </label>
      </div>
      <p className="subtle">Показано: {visibleRoster.length} из{' '}
        {team.registeredPlayerIds.length}</p>
      {profile&&<section id="season-player-profile" className="club-dashboard-card season-player-profile"
        aria-labelledby="season-player-profile-title" data-player-profile-id={profile.id}>
        <div className="season-player-profile-header">
          <h3 id="season-player-profile-title" ref={profileHeading} tabIndex={-1}>{profile.displayName}</h3>
          <button type="button" className="secondary-button" onClick={()=>{
            setProfileId(null);
            const opener=profileOpener.current;
            (opener?.isConnected?opener:rosterSearchInput.current)?.focus();
          }}>Закрыть карточку</button>
        </div>
        <p>Позиция: {POSITION_LABELS[profile.primaryPosition]} · Легионер: {profile.foreignerForCompetition?'да':'нет'}</p>
        {profileBio&&<p data-player-registration={profileBio.list}>
          Возраст на {M2_PERSONNEL_SNAPSHOT_DATE}: {profileBio.ageAtSnapshot} ·
          {' '}Дата рождения: {profileBio.birthDate} · Гражданство: {profileBio.nationalityCode} ·
          {' '}Список: {profileBio.list} · {profileBio.training==='club'?'Воспитанник клуба':
            profileBio.training==='association'?'Воспитанник ассоциации':'Без статуса воспитанника'}.
          {' '}Вымышленные игровые сведения.
        </p>}
        <p>Готовность к следующему матчу: {profileCondition===undefined?'—':profileCondition+'%'}.
          {' '}Доступность: {!availabilityKnown?'не подтверждена':blocked(profile.id)?'пропускает матч':'без индивидуальных ограничений'}.</p>
        {availabilityKnown&&profileHolds.length>0&&<ul>{profileHolds.map((hold,index)=>
          <li key={hold.sourceFixtureId+'-'+hold.reason+'-'+index}>
            {HOLD_LABELS[hold.reason]}: {hold.remainingOwnFixtures===null?'срок не определён':hold.remainingOwnFixtures+' матч.'}
          </li>)}</ul>}
        {cautionTallies!==undefined&&<p>{nextOwn?'Учтено ЖК:':'Учтено ЖК в 30 турах:'} {profileCautions?.countedCautions??0}.
          {riskKnown&&<span className={profile&&atRisk(profile.id)?'season-form-loss':undefined}>
            {' '}До дисквалификации: {profileCautions?.cautionsUntilBan??4}.</span>}</p>}
        <p data-player-participation="true" data-season-appearances={profileParticipation?.appearances}
          data-season-starts={profileParticipation?.starts} data-season-seconds={profileParticipation?.physicalSeconds}>
          {extraPlayed?'30 туров. ':''}Матчи: {profileParticipation?.appearances??'—'}.
          {' '}В основе: {profileParticipation?.starts??'—'}.
          {' '}Игровое время: {profileParticipation?(profileParticipation.physicalSeconds/60).toFixed(1)+' мин.':'—'}.
        </p>
        <p>Голы: {scorerRows===null?'—':profileScorer?.goals??0}.
          {' '}С пенальти: {scorerRows===null?'—':profileScorer?.penaltyGoals??0}.</p>
        {extraPlayed&&<p data-player-extra-participation="true"
          data-extra-appearances={profileExtra?.appearances}
          data-extra-starts={profileExtra?.starts} data-extra-seconds={profileExtra?.physicalSeconds}
          data-extra-goals={extraStats?profileExtraScorer?.goals??0:undefined}
          data-extra-penalty-goals={extraStats?profileExtraScorer?.penaltyGoals??0:undefined}>
          Дополнительный этап: {profileExtra?<>
            Матчи: {profileExtra.appearances}. В основе: {profileExtra.starts}.
            {' '}Игровое время: {(profileExtra.physicalSeconds/60).toFixed(1)} мин.
            {' '}Голы: {profileExtraScorer?.goals??0}. С пенальти: {profileExtraScorer?.penaltyGoals??0}.
          </>:'Статистика не подтверждена.'}
        </p>}
        <p className="subtle">Синтетические игровые характеристики (1–100), не реальные сведения о футболисте.</p>
        <div className="season-player-attribute-groups">
          {ATTRIBUTE_GROUPS.map(group=><div key={group.label}>
            <h4>{group.label}</h4>
            <dl>{group.keys.map(key=><div key={key}>
              <dt>{ATTRIBUTE_LABELS[key]}</dt><dd data-player-attribute={key}>{profile.attributes[key]}</dd>
            </div>)}</dl>
          </div>)}
        </div>
      </section>}
      <div className="season-table-scroll">
        <table className="season-table season-squad">
          <caption className="subtle">
            Синтетические характеристики. Готовность — условная
            игровая нагрузка к следующему матчу, не медицинский допуск.
            Голы и пенальти — только из завершённых матчей;
            автоголы не записываются бомбардиру. Матчи, старты и игровое
            время — из сыгранных встреч, без перерывов и остановок.
            {extraPlayed&&<> Основные колонки — 30 туров. Дополнительный этап показан отдельно. </>}
            Ограничения — из
            игрового журнала к следующему матчу клуба. {journal.disciplinePolicyVersion===3?
              'Автоматические карточные дисквалификации отбываются последовательно; дополнительные решения КДК не моделируются.':
              'Карточные ограничения по прежним условным правилам.'}
            {registration&&<> Возраст на {M2_PERSONNEL_SNAPSHOT_DATE}, гражданство и
              категория подготовки — исходные вымышленные сведения.</>}
            {' '}Это не официальный медицинский допуск или полный регламент РПЛ. Легионер — статус для
            игрового лимита, а не указание гражданства.
          </caption>
          <thead><tr>
            <th scope="col">Футболист</th>
            <th scope="col" title="Амплуа">Поз.</th>
            <th scope="col" title="Игровые ограничения к следующему матчу">Доступность</th>
            <th scope="col" title="Статус для игрового лимита">Легионер</th>
            <th scope="col" title="Игровая готовность к следующему матчу">Гот.</th>
            <th scope="col" title="Короткий пас">Пас</th>
            <th scope="col" title="Завершение атак">Удар</th>
            <th scope="col" title="Отбор мяча">Отб.</th>
            <th scope="col" title="Выносливость">Вын.</th>
            <th scope="col" title="Рефлексы вратаря">Реф.</th>
            <th scope="col" title="Голы в сыгранных матчах">Голы</th>
            <th scope="col" title="Голы с пенальти">Пен.</th>
            <th scope="col" title="Выходы на поле в сыгранных матчах">Матчи</th>
            <th scope="col" title="Выходы в стартовом составе">Старт</th>
            <th scope="col" title="Игровые минуты без остановок">Мин.</th>
            {extraPlayed&&<th scope="col">Доп. этап: матчи / старт / мин. / голы / пен.</th>}
          </tr></thead>
          <tbody>{visibleRoster.map(id=>{
            const player=playerById.get(id);
            const bio=bioById.get(id);
            const condition=conditionById.get(id);
            const holds=holdsById.get(id)??[];
            const tally=cautionsById.get(id);
            const playedStats=participation?.get(id);
            const extraParticipation=extraStats?.participation.get(id);
            const extraScorer=extraStats?.scorerById.get(id);
            const availability=!availabilityKnown?'unknown':
              blocked(id)?'blocked':'clear';
            return player?<tr key={player.id} data-roster-player-id={player.id} data-roster-status={availability} data-roster-condition={condition}
              data-roster-list={bio?.list} data-roster-training={bio?.training}
              data-roster-age={bio?.ageAtSnapshot} data-roster-nationality={bio?.nationalityCode}
              data-season-appearances={playedStats?.appearances} data-season-starts={playedStats?.starts}
              data-season-seconds={playedStats?.physicalSeconds}
              data-extra-appearances={extraParticipation?.appearances}
              data-extra-starts={extraParticipation?.starts} data-extra-seconds={extraParticipation?.physicalSeconds}
              data-extra-goals={extraStats?extraScorer?.goals??0:undefined}
              data-extra-penalty-goals={extraStats?extraScorer?.penaltyGoals??0:undefined}>
              <th scope="row"><button type="button" className="season-player-link"
                aria-expanded={profile?.id===id}
                aria-controls={profile?'season-player-profile':undefined}
                onClick={event=>{
                  profileOpener.current=event.currentTarget;
                  if(profileId===id)profileHeading.current?.focus();
                  else setProfileId(id);
                }}>{player.displayName}</button>
                {bio&&<div className="subtle season-roster-biography">
                  {bio.ageAtSnapshot} лет · {bio.nationalityCode} · {bio.list}
                  {bio.training==='club'?' · воспит. клуба':
                    bio.training==='association'?' · воспит. ассоциации':''}
                </div>}
              </th>
              <td>{POSITION_LABELS[player.primaryPosition]}</td>
              <td className={availability==='blocked'?'season-form-loss':undefined}>
                {!availabilityKnown?'—':holds.length?
                  <ul className="season-roster-holds">{holds.map((hold,index)=>
                    <li key={hold.sourceFixtureId+'-'+hold.reason+'-'+index}>
                      {HOLD_LABELS[hold.reason]}: {hold.remainingOwnFixtures===null?
                        'срок не определён':hold.remainingOwnFixtures+' матч.'}
                    </li>)}</ul>:blocked(id)?'Пропускает матч':'Без ограничений'}
                {cautionTallies!==undefined&&<div className="subtle"
                  data-caution-player-id={id} data-caution-scope="regular" data-counted-cautions={tally?.countedCautions??0}
                  data-cautions-until-ban={riskKnown?tally?.cautionsUntilBan??4:undefined}>
                  {nextOwn?'Учтено ЖК:':'Учтено ЖК в 30 турах:'} {tally?.countedCautions??0}.
                  {riskKnown&&<span className={atRisk(id)?'season-form-loss':undefined}>
                    {' '}До дисквалификации: {tally?.cautionsUntilBan??4}.</span>}
                </div>}
              </td>
              <td>{player.foreignerForCompetition?'Да':'Нет'}</td>
              <td title="Игровая готовность к следующему матчу">
                {condition===undefined?'—':condition+'%'}
              </td>
              <td>{player.attributes.shortPassing}</td>
              <td>{player.attributes.finishing}</td>
              <td>{player.attributes.tackling}</td>
              <td>{player.attributes.stamina}</td>
              <td>{player.primaryPosition==='GK'?
                player.attributes.reflexes:'—'}</td>
              <td>{scorerRows===null?'—':
                (scorerById.get(id)?.goals??0)}</td>
              <td>{scorerRows===null?'—':
                (scorerById.get(id)?.penaltyGoals??0)}</td>
              <td>{playedStats?.appearances??'—'}</td>
              <td>{playedStats?.starts??'—'}</td>
              <td>{playedStats?(playedStats.physicalSeconds/60).toFixed(1):'—'}</td>
              {extraPlayed&&<td>{extraParticipation?
                [extraParticipation.appearances,extraParticipation.starts,
                  (extraParticipation.physicalSeconds/60).toFixed(1),extraScorer?.goals??0,
                  extraScorer?.penaltyGoals??0].join(' / '):'—'}</td>}
            </tr>:null;
          })}
            {!visibleRoster.length&&<tr><td colSpan={extraPlayed?16:15}>
              По заданным условиям футболисты не найдены.
            </td></tr>}
          </tbody>
        </table>
      </div>
    </details>
  </div>;
}
