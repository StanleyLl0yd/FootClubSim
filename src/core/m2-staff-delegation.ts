import {hasExactDataKeys} from './exact-data-shape.js';
import {createM2NadirStaff,M2_PERSONNEL_PREVIEW_PACK_ID,
  M2_PERSONNEL_PREVIEW_PACK_VERSION,M2_PERSONNEL_PREVIEW_CLUB_ID}
  from './m2-nadir-personnel.js';
import {M2_REGISTERED_NADIR_PACK_VERSION} from './m2-nadir-registration.js';
import {M2_TWO_CLUB_PACK_VERSION,M2_FULL_LEAGUE_PACK_VERSION} from './m2-personnel-profiles.js';
import {createM2LeagueStaff} from './m2-league-personnel.js';
import {M2_ZELENOBER_CLUB_ID,createM2ZelenoberStaff} from './m2-zelenober-personnel.js';
import {m2DefaultBench} from './m2-matchday-selection.js';
import {recoverM1V188Condition} from './m1-v188-condition.js';
import {inspectM1V2FormationFit} from './m1-v2-formation-fit.js';
import {suggestM1V2FormationXI} from './m1-v2-lineup-advisor.js';
import type {M1PrematchInput} from './m1-clock.js';
import type {M1V188ManagedXI} from './m1-v188-league-source-journal.js';
import type {InitialCareerSave} from './save.js';
import {validateTacticalPlan} from './tactics.js';
import {validateLineup} from './validation.js';

export type M2DelegationArea='lineup'|'tactics';
export type M2DelegationAssignment=Readonly<Record<M2DelegationArea,string|null>>;
export type M2Delegation=Readonly<M2DelegationAssignment&{
  schemaVersion:1;revision:number;
}>;
export type M2PreviewStaff=Readonly<{
  id:string;name:string;role:string;areas:readonly M2DelegationArea[];
  preparation:number;tactics:number;
}>;
const NAMES=[
  ['Виталий Лесов','Андрей Снегирёв','Игорь Белов'],
  ['Сергей Боровик','Павел Речной','Михаил Гранов'],
  ['Олег Яровой','Виктор Полянский','Денис Крутов'],
  ['Антон Вершинин','Роман Полевой','Юрий Соснин'],
  ['Алексей Липатов','Фёдор Садов','Илья Озёрный'],
  ['Евгений Каменев','Никита Горин','Тимур Беляев'],
  ['Вадим Рассветов','Арсений Тополь','Георгий Дубов'],
  ['Максим Лучин','Кирилл Веснин','Руслан Кедров'],
  ['Владимир Залесный','Дмитрий Шишкин','Леонид Невский'],
  ['Валерий Светлов','Константин Рябов','Матвей Северин'],
  ['Артём Зорькин','Борис Морозов','Григорий Ольхов'],
  ['Василий Березин','Николай Лисов','Семён Устинов'],
  ['Иван Ветров','Александр Холмов','Захар Громов'],
  ['Анатолий Клёнов','Егор Родников','Глеб Долин'],
  ['Степан Тихов','Ярослав Власов','Пётр Дальнев'],
  ['Филипп Мохов','Тарас Серов','Даниил Лунов'],
] as const;

/** Explicitly fictional preview staff; no real person, license or employment
 * claim. Fixed club-local identities and abilities, not random on reload. */
export function m2PreviewStaff(initial:InitialCareerSave):readonly M2PreviewStaff[]{
  if(initial.basePackId===M2_PERSONNEL_PREVIEW_PACK_ID&&
      initial.basePackVersion===M2_FULL_LEAGUE_PACK_VERSION)
    return initial.catalog.clubs.length===16&&
      initial.catalog.clubs.some(c=>c.id===initial.selectedClubId)?
      createM2LeagueStaff(initial.selectedClubId):[];
  const personnel=initial.basePackId===M2_PERSONNEL_PREVIEW_PACK_ID&&
    (initial.basePackVersion===M2_PERSONNEL_PREVIEW_PACK_VERSION||
      initial.basePackVersion===M2_REGISTERED_NADIR_PACK_VERSION||
      initial.basePackVersion===M2_TWO_CLUB_PACK_VERSION);
  if((initial.basePackId!=='liga-prikolov-preview'&&!personnel)||
      initial.catalog.clubs.length!==16)return [];
  if(personnel&&initial.selectedClubId===M2_PERSONNEL_PREVIEW_CLUB_ID)
    return createM2NadirStaff();
  if(personnel&&initial.basePackVersion===M2_TWO_CLUB_PACK_VERSION&&
      initial.selectedClubId===M2_ZELENOBER_CLUB_ID)return createM2ZelenoberStaff();
  const index=initial.catalog.clubs.findIndex(c=>c.id===initial.selectedClubId);
  const names=NAMES[index];
  if(!names)return [];
  const id='m2-staff-'+(index+1)+'-';
  return [
    {id:id+'assistant',name:names[0],role:'Помощник тренера',
      areas:['lineup','tactics'],preparation:11+index%4,tactics:11+index%3},
    {id:id+'coach',name:names[1],role:'Тренер первой команды',
      areas:['lineup'],preparation:15+index%3,tactics:7},
    {id:id+'analyst',name:names[2],role:'Тактический аналитик',
      areas:['tactics'],preparation:7,tactics:15+index%3},
  ];
}
export function defaultM2Delegation():M2Delegation{
  return {schemaVersion:1,revision:0,lineup:null,tactics:null};
}
const record=(v:unknown):v is Record<string,unknown>=>
  v!==null&&typeof v==='object'&&!Array.isArray(v);
export function readM2Delegation(
  initial:InitialCareerSave,raw:unknown,
):M2Delegation|null{
  if(!record(raw)||!hasExactDataKeys(raw,
      ['schemaVersion','revision','lineup','tactics'])||
      raw.schemaVersion!==1||typeof raw.revision!=='number'||
      !Number.isSafeInteger(raw.revision)||raw.revision<0||
      raw.revision>1_000_000||
      ![raw.lineup,raw.tactics].every(x=>x===null||typeof x==='string'))
    return null;
  const staff=m2PreviewStaff(initial);
  for(const area of ['lineup','tactics'] as const){
    const value=raw[area];
    if(value!==null&&!staff.some(s=>s.id===value&&s.areas.includes(area)))
      return null;
  }
  if(raw.revision===0&&(raw.lineup!==null||raw.tactics!==null))return null;
  return {schemaVersion:1,revision:raw.revision,
    lineup:raw.lineup as string|null,tactics:raw.tactics as string|null};
}
export function nextM2Delegation(
  initial:InitialCareerSave,current:M2Delegation,raw:unknown,
):M2Delegation|null{
  const verified=readM2Delegation(initial,current);
  if(!verified||!record(raw)||!hasExactDataKeys(raw,['lineup','tactics']))
    return null;
  if(raw.lineup===verified.lineup&&raw.tactics===verified.tactics)
    return verified;
  return readM2Delegation(initial,{schemaVersion:1,revision:verified.revision+1,
    lineup:raw.lineup,tactics:raw.tactics});
}

const FORMATIONS=['4-2-3-1','4-3-3','4-4-2','3-5-2','5-3-2'] as const;
const average=(values:readonly number[])=>values.length?
  values.reduce((n,value)=>n+value,0)/values.length:0;

/** Compute pre-match staff choices from the existing legal pool. Only the
 * assigned area is overwritten. No future match events or new engine model.
 * Caller supplies the replay-derived condition and canonical baseline. */
export function deriveM2DelegatedXI(
  initial:InitialCareerSave,baseline:M1PrematchInput,
  condition:ReadonlyMap<string,number>,rawAuthority:unknown,
  manual:Pick<M1V188ManagedXI,'starters'|'tactics'>&{
    schemaVersion?:1|2;bench?:readonly string[]},
  fullPool?:readonly string[],
):M1V188ManagedXI|null{
  const authority=readM2Delegation(initial,rawAuthority);
  const clubId=initial.selectedClubId;
  const home=baseline.fixture.homeClubId===clubId;
  if(!authority||!home&&baseline.fixture.awayClubId!==clubId)return null;
  const original=home?baseline.homeLineup:baseline.awayLineup;
  const defaultTactics=home?baseline.homeTactics:baseline.awayTactics;
  const shortlist=[...original.starters,...original.bench];
  const explicit=manual.schemaVersion===2;
  const eligible=explicit?(fullPool??shortlist):shortlist;
  const players=new Map(initial.catalog.players.map(p=>[p.id,p]));
  const club=initial.catalog.clubs.find(c=>c.id===clubId);
  const opponent=initial.catalog.clubs.find(c=>c.id===(
    home?baseline.fixture.awayClubId:baseline.fixture.homeClubId));
  if(!club||!opponent)return null;
  const ready=recoverM1V188Condition(condition,club,players);
  if(!ready)return null;
  const staff=m2PreviewStaff(initial);
  const lineupStaff=staff.find(s=>s.id===authority.lineup);
  const tacticsStaff=staff.find(s=>s.id===authority.tactics);
  let starters=[...(lineupStaff?original.starters:manual.starters)];
  let tactics={...(tacticsStaff?defaultTactics:manual.tactics)};
  const selectedBench=(ids:readonly string[])=>explicit?
    lineupStaff?m2DefaultBench(eligible,ids):[...(manual.bench??[])]:
    eligible.filter(id=>!ids.includes(id));
  if(explicit&&!Array.isArray(manual.bench))return null;
  const legal=(ids:readonly string[])=>ids.every(id=>eligible.includes(id))&&
    selectedBench(ids).every(id=>eligible.includes(id))&&
    validateLineup({clubId,starters:ids,bench:selectedBench(ids)},club,players,
      baseline.rosterRules).length===0;
  if(!legal(starters)||validateTacticalPlan(tactics,clubId).length)return null;
  if(tacticsStaff){
    // Formation uses available starter roles, not an outcome forecast.
    let fit=inspectM1V2FormationFit(tactics.formation,starters,players);
    for(const formation of FORMATIONS){
      const candidate=inspectM1V2FormationFit(formation,starters,players);
      if(candidate&&(!fit||candidate.mismatch<fit.mismatch)){
        tactics={...tactics,formation};fit=candidate;
      }
    }
  }
  if(lineupStaff){
    const advice=suggestM1V2FormationXI(tactics.formation,shortlist,players,
      original.starters,{matchPreparation:lineupStaff.preparation,
        conditionById:ready});
    if(!advice)return null;
    starters=[...advice.starters];
    // Formation advice is meaningful only on the existing v2 tactical
    // kernel; never change a player-controlled tactic discriminator.
  }
  if(tacticsStaff){
    const squadQuality=(ids:readonly string[])=>average(ids.flatMap(id=>{
      const p=players.get(id);
      return p&&p.primaryPosition!=='GK'?[p.attributes.shortPassing,
        p.attributes.decisions,p.attributes.tackling,p.attributes.finishing]:[];
    }));
    const gap=squadQuality(eligible)-squadQuality(opponent.registeredPlayerIds);
    const fresh=average(starters.map(id=>ready.get(id)!));
    const threshold=24-tacticsStaff.tactics;
    const mentality=gap>threshold?1:gap< -threshold?-1:0;
    tactics={...tactics,schemaVersion:2,mentality,
      pressing:fresh<75?30:mentality>0?70:mentality<0?30:50,
      tempo:fresh<75||mentality<0?30:mentality>0?70:50};
  }
  if(!legal(starters)||validateTacticalPlan(tactics,clubId).length)return null;
  return explicit?{schemaVersion:2,clubId,starters,bench:selectedBench(starters),
    tactics,authority:{...authority}}:
    {schemaVersion:1,clubId,starters,tactics,authority:{...authority}};
}
