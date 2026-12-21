import {sameCanonicalValue} from './canonical-value.js';
import {deriveM2AutomaticDiscipline} from './m2-automatic-discipline.js';
import {deriveM2PlayableStandings} from './m2-playable-standings.js';
import {deriveM2ExtraCompetitionPlan,deriveM2ExtraCompetitionProgress,
  M2_EXTRA_COMPETITION_POLICY_VERSION,M2_EXTRA_MAX_FIXTURES,
  type M2ExtraCompetitionPlan,type M2ExtraPlacement,type M2ExtraCompetitionProgress,
  type M2ExtraCompetitionPolicy} from './m2-extra-competition.js';
import {deriveM2OpponentTactics} from './m2-opponent-tactics.js';
import {m2MatchdayPool} from './m2-matchday-selection.js';
import {defaultM2Delegation,readM2Delegation,nextM2Delegation,
  deriveM2DelegatedXI,type M2Delegation}
  from './m2-staff-delegation.js';
import {admitM1V188CoachOrders,verifyM1V188CoachOrders}
  from './m1-v188-coach-orders.js';
import {advanceM1V188Condition,startM1V188Condition,
  selectM1V188ConditionLineup,recoverM1V188Condition}
  from './m1-v188-condition.js';
import {deriveM1V188ConditionedMatchInput}
  from './m1-v188-conditioned-source.js';
import {generateDoubleRoundRobin,type Fixture} from './fixtures.js';
import {deriveM2FictionalFixtureDates,M2_FIXTURE_DATE_POLICY_VERSION,
  type M2FixtureDate} from './m2-fictional-fixture-dates.js';
import {M2_PERSONNEL_PREVIEW_PACK_ID} from './m2-nadir-personnel.js';
import {M2_FULL_LEAGUE_PACK_VERSION} from './m2-personnel-profiles.js';
import {matchesM2FullLeaguePersonnel} from './m2-league-personnel.js';
import {deriveM1FixtureSeed} from './m1-fixture-seed.js';
import {MATCH_LEDGER_VERSION,M0_RULES_PACK_ID,M0_RULES_PACK_VERSION}
  from './match-contracts.js';
import {M1_ENGINE_VERSION,type M1PrematchInput} from './m1-clock.js';
import {regenerateM1V184CausalSource}
  from './m1-v182-unified-source.js';
import {projectM1V179MatchClock,type M1V179ClockResult}
  from './m1-v179-source-clock.js';
import {simulateM1V190ExperimentalSpecialGoals}
  from './m1-v190-experimental-special-goals.js';
import {verifyM1V158CommandShape}
  from './m1-v158-generated-goal-stops.js';
import {startM1V120Journal} from './m1-v120-playable-journal.js';
import {selectM1V96EligibleRegisteredLineup}
  from './m1-v96-cap-safe-lineup.js';
import {isPlainJsonTree} from './plain-json-tree.js';
import {RNG_VERSION} from './rng.js';
import {defaultTacticalPlan,validateTacticalPlan,
  type TacticalPlan} from './tactics.js';
import {validateLineup} from './validation.js';
import type {InitialCareerSave} from './save.js';
import type {MatchRosterRules} from './model.js';
import type {M1V105Run} from './m1-v105-special-goal-chronology.js';
import type {M1V186Law5Evidence} from './m1-v186-law5-causal.js';
import type {M1V35IndependentCollisionWitness,M1V37HeadTraumaWitness}
  from './m1-v23-temporary-treatment.js';

export const M1_V188_LEAGUE_SCHEMA=188 as const;
const RULES:MatchRosterRules={
  starterCount:11,maxBench:12,maxForeignersOnField:7};
const createPolicy=()=>({
  home:{assignedActor:{kind:'player'},availableStaffIds:[]},
  away:{assignedActor:{kind:'player'},availableStaffIds:[]}});
const POLICY=createPolicy();
const LIMIT=240,MAX_BYTES=100_000_000,MAX_REQUEST=400_000;
type Good=Extract<M1V105Run,{ok:true}>;
type PhysicalClock=Extract<M1V179ClockResult,{ok:true}>;
type Incident=Extract<
  ReturnType<typeof regenerateM1V184CausalSource>,
  {ok:true}>['generatedIncidents'][number];
type HoldReason='straight-red'|'fictional-injury'|'second-yellow'|
  'simple-caution-history'|'four-cautions'|'unresolved-head-trauma';
type Hold={clubId:string;playerId:string;sourceIndex:number;
  missedGames:number|null;reason:HoldReason;serveAfterOwnFixtures?:number};
export type M1V188FictionalHold=Readonly<{
  clubId:string;playerId:string;sourceFixtureId:string;
  sourceIndex:number;reason:HoldReason;missedOwnFixtures:number|null;
  servedOwnFixtures:number;remainingOwnFixtures:number|null;
  lastBlockedFixtureId:string|null;
}>;
export type M2CautionTally=Readonly<{
  clubId:string;playerId:string;countedCautions:number;cautionsUntilBan:number;
}>;
export type M1V188HoldInspection=
  | Readonly<{ok:false;error:'INVALID_INITIAL'|'INVALID_JOURNAL'}>
  | Readonly<{ok:true;schemaVersion:188;journalRevision:number;
    status:'FICTIONAL_SOURCE_ONLY_EXTERNAL_KDK_UNVERIFIED';
    externalKdkAuthenticated:false;officialClearanceAuthenticated:false;
    holds:readonly M1V188FictionalHold[];
    cautionTallies?:readonly M2CautionTally[]}>;
export type M1V188ManagedXI=Readonly<{
  clubId:string;starters:readonly string[];
  tactics:TacticalPlan;authority?:M2Delegation;
}&({schemaVersion:1;bench?:never}|{schemaVersion:2;bench:readonly string[]})>;
type Source={managedXI?:M1V188ManagedXI;
  prematch:Record<string,unknown>;policy:unknown;
  plannedCommands:unknown[];checkpointMedical:unknown[];
  disciplinePolicyVersion?:2|3;medicalPolicyVersion?:2|3|4|5|6|7|8;
  autonomousMedicalOrigin?:readonly M1V35IndependentCollisionWitness[];
  intraphaseMedical?:readonly unknown[];
  autonomousKeeperInjuryOrigin?:readonly unknown[];
  autonomousHeadTraumaOrigin?:readonly M1V37HeadTraumaWitness[];
  specialGoalSourceVersion?:1|2|3|4;conditionPolicyVersion?:1|2;
  fixtureCalendarPolicyVersion?:2;inMatchOrdersVersion?:1;opponentTacticsVersion?:1};
export type M1V188Entry={fixtureId:string;round:number;
  commandId:string;source:Source;result:Good};
export type M1V188Journal={schemaVersion:188;careerId:string;
  selectedClubId:string;basePackId:string;basePackVersion:string;
  revision:number;entries:M1V188Entry[];delegation?:M2Delegation;
  disciplinePolicyVersion?:3;opponentTacticsVersion?:1};
export type M1V188Request={schemaVersion:188;careerId:string;
  expectedRevision:number;commandId:string;prematch:unknown;
  managedXI?:M1V188ManagedXI;
  policy:unknown;plannedCommands:unknown[];
  checkpointMedical:unknown[];result:unknown;disciplinePolicyVersion?:3;
  opponentTacticsVersion?:1;
  medicalPolicyVersion?:2|3|4|5|6|7|8;
  autonomousMedicalOrigin?:readonly M1V35IndependentCollisionWitness[];
  intraphaseMedical?:readonly unknown[];
  autonomousKeeperInjuryOrigin?:readonly unknown[];
  autonomousHeadTraumaOrigin?:readonly M1V37HeadTraumaWitness[];
  specialGoalSourceVersion?:1|2|3|4;conditionPolicyVersion?:1|2;
  fixtureCalendarPolicyVersion?:2;inMatchOrdersVersion?:1};
export type M1V188Error='INVALID_INITIAL'|'INVALID_JOURNAL'|
  'INVALID_REQUEST'|'WRONG_CAREER'|'STALE_REVISION'|
  'WRONG_FIXTURE'|'UNTRUSTED_CATALOG'|'SOURCE_MISMATCH'|
  'NO_LEGAL_LINEUP'|'GENERATOR_REJECTED'|'SEASON_COMPLETE'|
  'UNAUTHORIZED_MANAGER'|'JOURNAL_SIZE_LIMIT'|
  'UNVERIFIED_EXTERNAL_DISCIPLINE';
export type M1V188Gate=
  | Readonly<{ok:false;error:M1V188Error}>
  | Readonly<{ok:true;schemaVersion:188;status:
    'FULL_TWO_TEAM_FICTIONAL_SOURCE_NOT_LEAGUE_ACCEPTED';
    journal:M1V188Journal;scheduledFixtures:240;
    remainingFixtures:number;completeHistory:boolean;
    sourceReplayVerified:true;bothTeamsEligibilityApplied:true;
    externalKdkAuthenticated:false;clinicalAuthorityAuthenticated:false;
    rescheduledFixturesSupported:boolean}>;
export type M1V188Proposal=
  | Readonly<{ok:false;error:M1V188Error;
    stage?:'CONDITION'|'CAUSAL'|'SPECIAL'|'CLOCK';cause?:string}>
  | Readonly<{ok:true;fixture:Fixture;request:M1V188Request;
    clock:PhysicalClock;remainingFixtures:number;
    selectedClubFixture:boolean;
    sourceLaw5Evidence?:readonly M1V186Law5Evidence[];
    externalMedicalAuthorityAuthenticated:false}>;

const rec=(v:unknown):v is Record<string,unknown>=>
  v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>
  Object.keys(v).length===keys.length&&
  keys.every(k=>Object.hasOwn(v,k));
const rootKeys=['schemaVersion','careerId','selectedClubId',
  'basePackId','basePackVersion','revision','entries'];
const entryKeys=['fixtureId','round','commandId','source','result'];
const sourceKeys=['prematch','policy','plannedCommands','checkpointMedical'];
const sourceKeysV2=[...sourceKeys,'disciplinePolicyVersion'];
const versionedDiscipline=(value:unknown)=>value===2||value===3;
const sourceKeysMedical=[...sourceKeysV2,'medicalPolicyVersion'];
const sourceKeysMedicalV5=[...sourceKeysMedical,'autonomousMedicalOrigin'];
const sourceKeysMedicalV6=[...sourceKeysMedicalV5,'intraphaseMedical'];
const sourceKeysMedicalV7=[...sourceKeysMedicalV6,
  'autonomousKeeperInjuryOrigin'];
const sourceKeysMedicalV8=[...sourceKeysMedicalV7,
  'autonomousHeadTraumaOrigin'];
const goalShape=(value:Record<string,unknown>,keys:readonly string[])=>
  hasManagedShape(value,[
    ...keys,
    ...(value.specialGoalSourceVersion===1||
        value.specialGoalSourceVersion===2||value.specialGoalSourceVersion===3||value.specialGoalSourceVersion===4?['specialGoalSourceVersion']:[]),
    ...(value.conditionPolicyVersion===1||
        value.conditionPolicyVersion===2?['conditionPolicyVersion']:[]),
    ...(value.inMatchOrdersVersion===1?['inMatchOrdersVersion']:[]),
    ...(value.opponentTacticsVersion===1?['opponentTacticsVersion']:[]),
    ...(value.fixtureCalendarPolicyVersion===2?
      ['fixtureCalendarPolicyVersion']:[]),
  ]);
const requestShape=(value:Record<string,unknown>,keys:readonly string[])=>
  goalShape(value,[...keys,...(value.disciplinePolicyVersion===3?
    ['disciplinePolicyVersion']:[])]);
const requestKeys=['schemaVersion','careerId','expectedRevision',
  'commandId','prematch','policy','plannedCommands',
  'checkpointMedical','result'];
const requestKeysMedical=[...requestKeys,'medicalPolicyVersion'];
const requestKeysMedicalV5=[...requestKeysMedical,'autonomousMedicalOrigin'];
const requestKeysMedicalV6=[...requestKeysMedicalV5,'intraphaseMedical'];
const requestKeysMedicalV7=[...requestKeysMedicalV6,
  'autonomousKeeperInjuryOrigin'];
const requestKeysMedicalV8=[...requestKeysMedicalV7,
  'autonomousHeadTraumaOrigin'];
const fail=(error:M1V188Error):Extract<M1V188Gate,{ok:false}>=>
  ({ok:false,error});
/** The managed XI must use ONLY already eligible fixture players.
 * The opponent, original catalog, tactics and all exclusions are immutable.
 */
function managedPrematch(
  baseline:M1PrematchInput,selected:string,choice:unknown,
  pool:readonly string[],
):M1PrematchInput|null{
  if(choice===undefined)return baseline;
  const f=baseline.fixture;
  if(!belongs(f,selected)||!rec(choice)||
      !exact(choice,['schemaVersion','clubId','starters','tactics',
        ...(choice.schemaVersion===2?['bench']:[]),
        ...(Object.hasOwn(choice,'authority')?['authority']:[])])||
      (choice.schemaVersion!==1&&choice.schemaVersion!==2)||choice.clubId!==selected||
      (choice.schemaVersion===2&&(!Array.isArray(choice.bench)||
        choice.bench.length>RULES.maxBench||choice.bench.some(id=>typeof id!=='string')))||
      !Array.isArray(choice.starters)||choice.starters.length!==11||
      choice.starters.some(id=>typeof id!=='string')||
      new Set(choice.starters).size!==11||
      !rec(choice.tactics)||!exact(choice.tactics,[
        'schemaVersion','clubId','formation','mentality','pressing',
        'compactness','defensiveLine','passingRisk','tempo'])||
      validateTacticalPlan(choice.tactics as unknown as TacticalPlan,
        selected).length>0)return null;
  const home=f.homeClubId===selected;
  const original=home?baseline.homeLineup:baseline.awayLineup;
  const available=choice.schemaVersion===2?pool:[...original.starters,...original.bench];
  const possible=new Set(available);
  if(choice.starters.some(id=>!possible.has(id)))return null;
  const selectedIds=[...choice.starters] as string[];
  const fielded=new Set(selectedIds);
  const bench=choice.schemaVersion===2?[...(choice.bench as string[])]:
    available.filter(id=>!fielded.has(id));
  if(bench.some(id=>!possible.has(id)))return null;
  const proposed={clubId:selected,starters:selectedIds,bench};
  const club=baseline.catalog.clubs.find(c=>c.id===selected);
  if(!club||validateLineup(proposed,club,new Map(
      baseline.catalog.players.map(p=>[p.id,p])),RULES).length>0)
    return null;
  // Source request also stores the user's versioned choice. The
  // JSON-tree validator forbids aliases between two request paths.
  const tactics={...(choice.tactics as unknown as TacticalPlan)};
  return home?{...baseline,homeLineup:proposed,homeTactics:tactics}:
    {...baseline,awayLineup:proposed,awayTactics:tactics};
}
function hasManagedShape(
  value:Record<string,unknown>,keys:readonly string[],
):boolean{
  const extra=Object.hasOwn(value,'managedXI')?1:0;
  return Object.keys(value).length===keys.length+extra&&
    keys.every(key=>Object.hasOwn(value,key));
}
function copy(value:unknown,cap:number):unknown|null{
  if(!isPlainJsonTree(value))return null;
  try{
    const s=JSON.stringify(value);
    if(s.length>cap)return null;
    const parsed:unknown=JSON.parse(s);
    return sameCanonicalValue(value,parsed)?parsed:null;
  }catch{return null;}
}
function validInitial(value:unknown):value is InitialCareerSave{
  if(!startM1V120Journal(value).ok)return false;
  const initial=value as InitialCareerSave;
  if(initial.catalog.clubs.length!==16)return false;
  return initial.basePackId!==M2_PERSONNEL_PREVIEW_PACK_ID||
    initial.basePackVersion!==M2_FULL_LEAGUE_PACK_VERSION||
    matchesM2FullLeaguePersonnel(initial.catalog);
}
/** Replayable in-game fixture delay, never an external league statement.
 * The opening fixture is always moved: legacy source prefixes cannot be
 * relabelled as deferred calendars after a game has already been played.
 * IDs, original round numbers and all 240 match records stay unchanged.
 */
function calendar(i:InitialCareerSave,version:2|undefined=undefined):Fixture[]{
  const fixtures=[...generateDoubleRoundRobin(
    i.catalog.clubs.map(c=>c.id)).flatMap(round=>round.fixtures)];
  if(version===2){
    for(const [from,to] of [[0,16],[120,136]] as const){
      const [delayed]=fixtures.splice(from,1);
      if(!delayed)throw Error('Missing original fixture');
      fixtures.splice(to+deriveM1FixtureSeed(i.rngState,delayed.id)%8,
        0,delayed);
    }
    // Keep the first fixture playable for whichever club the player chose.
    // Move its earliest remaining match into the opening slot, not a
    // hard-coded first-club match. This is a fictional calendar advance.
    const firstOwn=fixtures.findIndex(f=>belongs(f,i.selectedClubId));
    if(firstOwn<0)throw Error('Missing selected club fixture');
    const [advanced]=fixtures.splice(firstOwn,1);
    if(!advanced)throw Error('Missing replacement opening fixture');
    fixtures.unshift(advanced);
  }
  return fixtures;
}
function belongs(f:Fixture,team:string){
  return f.homeClubId===team||f.awayClubId===team;
}
function missed(fixtureId:string,incidentId:string,playerId:string){
  let hash=0x6a09e667;
  for(const c of [fixtureId,incidentId,playerId].join('/'))
    hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
  return 1+hash%4;
}
function addHolds(holds:Hold[],incidents:readonly Incident[],
  f:Fixture,index:number,version:2|3|undefined,schedule:readonly Fixture[],
  head:readonly M1V37HeadTraumaWitness[]=[]):boolean{
  const cautions=new Map<string,{clubId:string;playerId:string;count:number}>();
  const reds=new Map<string,{clubId:string;playerId:string}>();
  for(const inc of incidents){
    const key=JSON.stringify([inc.teamId,inc.playerId]);
    if(inc.sanction==='caution'){
      const previous=cautions.get(key);
      cautions.set(key,{clubId:inc.teamId,playerId:inc.playerId,
        count:(previous?.count??0)+1});
      continue;
    }
    // Only the internally modelled league durations are applied here.
    // Official KDK orders, cancellations and appeals are not inferred.
    if(inc.sanction==='direct-red'){
      reds.set(key,{clubId:inc.teamId,playerId:inc.playerId});
      if(version!==3)holds.push({clubId:inc.teamId,playerId:inc.playerId,
        sourceIndex:index,missedGames:3,reason:'straight-red'});
    }else if(inc.sanction==='injury-withdrawal'){
      holds.push({clubId:inc.teamId,playerId:inc.playerId,
        sourceIndex:index,missedGames:missed(f.id,inc.decisionId,
          inc.playerId),reason:'fictional-injury'});
    }
  }
  if(version===3){
    const affected=new Map<string,{clubId:string;playerId:string}>(
      [...reds,...cautions]);
    for(const [key,{clubId,playerId}] of affected){
      const ownHolds=holds.filter(h=>h.clubId===clubId&&h.playerId===playerId);
      const prior=ownHolds.filter(h=>h.reason==='simple-caution-history').length;
      const completed=schedule.slice(0,index+1)
        .filter(fixture=>belongs(fixture,clubId)).length;
      const queuedThrough=ownHolds.reduce((end,h)=>h.serveAfterOwnFixtures===undefined?
        end:Math.max(end,h.serveAfterOwnFixtures+1),0);
      const plan=deriveM2AutomaticDiscipline(prior,cautions.get(key)?.count??0,
        reds.has(key),completed,queuedThrough);
      if(!plan)return false;
      if(plan.countedCaution)holds.push({clubId,playerId,
        sourceIndex:index,missedGames:0,reason:'simple-caution-history'});
      for(const ban of plan.bans)holds.push({clubId,playerId,
        sourceIndex:index,missedGames:1,reason:ban.reason,
        serveAfterOwnFixtures:ban.serveAfterOwnFixtures});
    }
  }else for(const [key,warning] of cautions){
    if(warning.count===2){
      holds.push({clubId:warning.clubId,playerId:warning.playerId,
        sourceIndex:index,missedGames:1,reason:'second-yellow'});
      continue;
    }
    if(warning.count!==1||reds.has(key))continue;
    // Zero-duration entries are replay-derived history, never bans.
    // They also recover the earlier simple-card count from legacy v188
    // careers without retroactively changing their legal lineups.
    const previous=holds.filter(h=>h.clubId===warning.clubId&&
      h.playerId===warning.playerId&&h.missedGames===0).length;
    holds.push({clubId:warning.clubId,playerId:warning.playerId,
      sourceIndex:index,missedGames:0,reason:'simple-caution-history'});
    if(version===2&&(previous+1)%4===0){
      holds.push({clubId:warning.clubId,playerId:warning.playerId,
        sourceIndex:index,missedGames:1,reason:'four-cautions'});
    }
  }
  // A modelled head-trauma suspicion is unresolved until an authenticated
  // medical clearance pathway exists. Fictional 1–4 match injury expiry
  // must never silently restore its player's eligibility.
  for(const origin of head){
    holds.push({clubId:origin.teamId,playerId:origin.playerId,
      sourceIndex:index,missedGames:null,reason:'unresolved-head-trauma'});
  }
  return true;
}
function excluded(team:string,index:number,holds:Hold[],
  schedule:readonly Fixture[]){
  const excluded=new Set<string>();
  const completed=schedule.slice(0,index).filter(f=>belongs(f,team)).length;
  for(const h of holds){
    if(h.clubId!==team)continue;
    const passed=h.serveAfterOwnFixtures===undefined?
      schedule.slice(h.sourceIndex+1,index).filter(f=>belongs(f,team)).length:
      Math.max(0,completed-h.serveAfterOwnFixtures);
    if(h.missedGames===null||passed<h.missedGames)
      excluded.add(h.playerId);
  }
  return excluded;
}
function managedPool(i:InitialCareerSave,baseline:M1PrematchInput,index:number,
  holds:Hold[],schedule:readonly Fixture[]):readonly string[]{
  const club=i.catalog.clubs.find(c=>c.id===i.selectedClubId);
  if(!club||!belongs(baseline.fixture,club.id))return [];
  const lineup=baseline.fixture.homeClubId===club.id?baseline.homeLineup:baseline.awayLineup;
  return m2MatchdayPool(club,lineup,excluded(club.id,index,holds,schedule));
}
function canonicalPrematch(i:InitialCareerSave,f:Fixture,
  index:number,holds:Hold[],schedule:readonly Fixture[],
  condition:ReadonlyMap<string,number>,useCondition:boolean,
  opponentTacticsVersion:1|undefined,prefix:readonly M1V188Entry[]):
  M1PrematchInput|null{
  const teams=new Map(i.catalog.clubs.map(c=>[c.id,c]));
  const players=new Map(i.catalog.players.map(p=>[p.id,p]));
  const home=teams.get(f.homeClubId),away=teams.get(f.awayClubId);
  if(!home||!away)return null;
  const lineup=(club:typeof home)=>
    useCondition?
      selectM1V188ConditionLineup(club,players,
        excluded(club.id,index,holds,schedule),RULES,condition):
      selectM1V96EligibleRegisteredLineup(club,players,
        excluded(club.id,index,holds,schedule),RULES);
  const homeLineup=lineup(home);
  const awayLineup=lineup(away);
  if(!homeLineup||!awayLineup)return null;
  const plan=(lineup:typeof homeLineup,opponent:string)=>{
    const base=defaultTacticalPlan(lineup.clubId);
    if(opponentTacticsVersion!==1||lineup.clubId===i.selectedClubId)return base;
    return deriveM2OpponentTactics(base,lineup.starters,players,condition,
      schedule,prefix,opponent);
  };
  const homeTactics=plan(homeLineup,away.id),awayTactics=plan(awayLineup,home.id);
  if(!homeTactics||!awayTactics)return null;
  return{schemaVersion:MATCH_LEDGER_VERSION,
    engineVersion:M1_ENGINE_VERSION,rulesPackId:M0_RULES_PACK_ID,
    rulesPackVersion:M0_RULES_PACK_VERSION,fixture:f,
    catalog:i.catalog,homeLineup,awayLineup,
    homeTactics,awayTactics,rosterRules:{...RULES},
    rngAlgorithmVersion:RNG_VERSION,
    rngSeed:deriveM1FixtureSeed(i.rngState,f.id)};
}

/** User choices are not trusted match commands. Bind each choice to
 * the selected club, fixture, source version and manager actor first.
 */
function managerCommands(raw:unknown,f:Fixture,selected:string){
  if(!isPlainJsonTree(raw)||!Array.isArray(raw)||
      raw.length>5||(raw.length>0&&!belongs(f,selected)))return null;
  const out=new Set<string>(),incoming=new Set<string>();
  const commands:Record<string,unknown>[]=[];
  let prior=-1;
  for(let index=0;index<raw.length;index++){
    const choice=raw[index];
    if(!rec(choice)||!exact(choice,['outPlayerId','inPlayerId',
          'elapsedSeconds'])||
        typeof choice.outPlayerId!=='string'||!choice.outPlayerId||
        typeof choice.inPlayerId!=='string'||!choice.inPlayerId||
        choice.outPlayerId===choice.inPlayerId||
        out.has(choice.outPlayerId)||
        incoming.has(choice.inPlayerId)||
        !Number.isSafeInteger(choice.elapsedSeconds)||
        (choice.elapsedSeconds as number)<300||
        (choice.elapsedSeconds as number)>5100||
        (choice.elapsedSeconds as number)%300!==0||
        (choice.elapsedSeconds as number)<prior)return null;
    const sec=choice.elapsedSeconds as number;
    out.add(choice.outPlayerId);
    incoming.add(choice.inPlayerId);
    prior=sec;
    commands.push({schemaVersion:1,
      commandId:'v184-sub-'+f.id+'-'+index,
      fixtureId:f.id,teamId:selected,
      elapsedSeconds:sec,kind:'substitute-normal',
      actor:{kind:'player'},
      stoppage:sec===2700?'half-time':'referee-authorized',
      outPlayerId:choice.outPlayerId,inPlayerId:choice.inPlayerId});
  }
  return commands;
}
/** v158 performs strict canonical team/actor/command shape validation.
 * The v184 namespace is independently asserted before normalization.
 */
function validManagerCommands(input:M1PrematchInput,
  policy:unknown,manager:unknown,selected:string,seed:number):boolean{
  if(!Array.isArray(manager))return false;
  if(manager.some((c,index)=>!rec(c)||
      c.commandId!=='v184-sub-'+input.fixture.id+'-'+index))
    return false;
  const shaped=manager.map((c,index)=>({
    ...(c as Record<string,unknown>),
    commandId:'v158-sub-'+input.fixture.id+'-'+index,
  }));
  return verifyM1V158CommandShape(input,policy,shaped,
    input.fixture.id,selected,seed);
}

/** Derive authoritative fictional match time from the EXACT physically
 * replayed v105 events. No separate score, roster, referee or wall clock.
 * Unsupported goalkeeper-less shots and unsourced manager stops fail closed.
 * This view is transient; legacy and v188 persisted bytes stay unchanged.
 */
function replayedPhysicalClock(input:M1PrematchInput,result:Good,
  manager:readonly unknown[]):PhysicalClock|null{
  const clock=projectM1V179MatchClock(input,result);
  if(!clock.ok||clock.snapshots.length!==result.events.length)return null;
  const positions=new Map(input.catalog.players.map(p=>
    [p.id,p.primaryPosition]));
  const home=input.fixture.homeClubId,away=input.fixture.awayClubId;
  for(let n=0;n<result.events.length;n++){
    const e=result.events[n]!;
    let attacker:string;
    if(e.type==='adjudication')attacker=e.decision.teamId;
    else if(e.source.type==='shot')attacker=e.source.teamId;
    else continue;
    if(attacker!==home&&attacker!==away)return null;
    const defenders=attacker===home?
      clock.snapshots[n]!.awayPresent:
      clock.snapshots[n]!.homePresent;
    if(defenders.filter(id=>positions.get(id)==='GK').length!==1)
      return null;
  }
  for(const raw of manager){
    if(!rec(raw)||raw.kind!=='substitute-normal'||
        !Number.isSafeInteger(raw.elapsedSeconds)||
        !clock.managerStopsFromSource.includes(
          raw.elapsedSeconds as number))return null;
  }
  return clock;
}

function verifyEntry(i:InitialCareerSave,e:M1V188Entry,
  f:Fixture,index:number,holds:Hold[],schedule:readonly Fixture[],
  condition:ReadonlyMap<string,number>,prefix:readonly M1V188Entry[],allowLegacy=true){
  if(!rec(e)||!exact(e,entryKeys)||
      e.fixtureId!==f.id||e.round!==f.round||
      e.commandId!=='v188-league-'+f.id||
      !rec(e.source)||
      !(goalShape(e.source,sourceKeys)||
        (goalShape(e.source,sourceKeysV2)&&
          versionedDiscipline(e.source.disciplinePolicyVersion))||
        (goalShape(e.source,sourceKeysMedical)&&
          versionedDiscipline(e.source.disciplinePolicyVersion)&&
          (e.source.medicalPolicyVersion===2||
            e.source.medicalPolicyVersion===3||
            e.source.medicalPolicyVersion===4))||
        (goalShape(e.source,sourceKeysMedicalV5)&&
          versionedDiscipline(e.source.disciplinePolicyVersion)&&
          e.source.medicalPolicyVersion===5&&
          Array.isArray(e.source.autonomousMedicalOrigin)&&
          e.source.autonomousMedicalOrigin.length<=1)||
        (goalShape(e.source,sourceKeysMedicalV6)&&
          versionedDiscipline(e.source.disciplinePolicyVersion)&&
          e.source.medicalPolicyVersion===6&&
          Array.isArray(e.source.autonomousMedicalOrigin)&&
          e.source.autonomousMedicalOrigin.length<=1&&
          Array.isArray(e.source.intraphaseMedical)&&
          e.source.intraphaseMedical.length<=36)||
        (goalShape(e.source,sourceKeysMedicalV7)&&
          versionedDiscipline(e.source.disciplinePolicyVersion)&&
          e.source.medicalPolicyVersion===7&&
          Array.isArray(e.source.autonomousMedicalOrigin)&&
          e.source.autonomousMedicalOrigin.length<=1&&
          Array.isArray(e.source.intraphaseMedical)&&
          e.source.intraphaseMedical.length<=36&&
          Array.isArray(e.source.autonomousKeeperInjuryOrigin)&&
          e.source.autonomousKeeperInjuryOrigin.length<=1)||
        (goalShape(e.source,sourceKeysMedicalV8)&&
          versionedDiscipline(e.source.disciplinePolicyVersion)&&
          e.source.medicalPolicyVersion===8&&
          Array.isArray(e.source.autonomousMedicalOrigin)&&
          e.source.autonomousMedicalOrigin.length<=1&&
          Array.isArray(e.source.intraphaseMedical)&&
          e.source.intraphaseMedical.length<=36&&
          Array.isArray(e.source.autonomousKeeperInjuryOrigin)&&
          e.source.autonomousKeeperInjuryOrigin.length<=1&&
          Array.isArray(e.source.autonomousHeadTraumaOrigin)&&
          e.source.autonomousHeadTraumaOrigin.length<=1))||
      !rec(e.source.prematch)||
      Object.hasOwn(e.source.prematch,'catalog')||
      !Array.isArray(e.source.plannedCommands)||
      !Array.isArray(e.source.checkpointMedical)||
      !rec(e.result))return false;
  const baseline=canonicalPrematch(i,f,index,holds,schedule,
    condition,e.source.conditionPolicyVersion!==undefined,
    e.source.opponentTacticsVersion,prefix);
  const choice=e.source.managedXI;
  if(!baseline)return false;
  const pool=managedPool(i,baseline,index,holds,schedule);
  const input=managedPrematch(baseline,i.selectedClubId,choice,pool);
  if(!input)return false;
  if(choice&&Object.hasOwn(choice,'authority')){
    if(e.source.conditionPolicyVersion!==2)return false;
    const checked=deriveM2DelegatedXI(i,baseline,condition,choice.authority,choice,pool);
    if(!checked||!sameCanonicalValue(checked,choice))return false;
  }
  const {catalog:_catalog,...canonical}=input;
  void _catalog;
  if(!sameCanonicalValue(e.source.prematch,canonical)||
      !sameCanonicalValue(e.source.policy,POLICY))return false;
  const simulationInput=e.source.conditionPolicyVersion===2?
    deriveM1V188ConditionedMatchInput(input,condition):input;
  if(!simulationInput)return false;
  const manager=e.source.plannedCommands.filter(c=>
    rec(c)&&c.kind==='substitute-normal');
  const coach=e.source.plannedCommands.filter(c=>
    rec(c)&&(c.kind==='set-tactics'||c.kind==='set-player-focus'));
  if((manager.length||coach.length)&&!belongs(f,i.selectedClubId))
    return false;
  if(!validManagerCommands(input,POLICY,manager,
      i.selectedClubId,i.rngState)||(
      e.source.inMatchOrdersVersion===1?
        !verifyM1V188CoachOrders(input,i.selectedClubId,coach):
        coach.length!==0))return false;
  // Immutable old v188 entries have no shot-source discriminator.
  // Prefer the final dense model, then prove exact legacy source replay.
  const sourceAttempt=(dense:boolean)=>{
    const replay=regenerateM1V184CausalSource(
      simulationInput,POLICY,manager,dense,
      e.source.medicalPolicyVersion===2||
        e.source.medicalPolicyVersion===3||
        e.source.medicalPolicyVersion===4||
        e.source.medicalPolicyVersion===5||
        e.source.medicalPolicyVersion===6||
        (e.source.medicalPolicyVersion===7||e.source.medicalPolicyVersion===8),
      e.source.medicalPolicyVersion===3||
        e.source.medicalPolicyVersion===4||
        e.source.medicalPolicyVersion===5||
        e.source.medicalPolicyVersion===6||
        (e.source.medicalPolicyVersion===7||e.source.medicalPolicyVersion===8),
      e.source.medicalPolicyVersion===4||
        e.source.medicalPolicyVersion===5||
        e.source.medicalPolicyVersion===6||
        (e.source.medicalPolicyVersion===7||e.source.medicalPolicyVersion===8),
      e.source.medicalPolicyVersion===5||
        e.source.medicalPolicyVersion===6||
        (e.source.medicalPolicyVersion===7||e.source.medicalPolicyVersion===8),coach,
      e.source.medicalPolicyVersion===6||
        (e.source.medicalPolicyVersion===7||e.source.medicalPolicyVersion===8),
      (e.source.medicalPolicyVersion===7||e.source.medicalPolicyVersion===8),
      e.source.medicalPolicyVersion===8);
    const version=e.source.specialGoalSourceVersion;
    const special=(version===1||version===2||version===3||version===4)&&replay.ok?
      simulateM1V190ExperimentalSpecialGoals(simulationInput,POLICY,
        replay.plannedCommands,replay.checkpointMedical,version,
        replay.intraphaseMedical??[]):null;
    const result=special?.ok?special.result:replay.ok?replay.result:null;
    return replay.ok&&
      (version===undefined||special?.ok===true)&&
      result!==null&&
      sameCanonicalValue(replay.plannedCommands,
        e.source.plannedCommands)&&
      sameCanonicalValue(replay.checkpointMedical,
        e.source.checkpointMedical)&&
      ((e.source.medicalPolicyVersion!==5&&
          e.source.medicalPolicyVersion!==6&&
          (e.source.medicalPolicyVersion!==7&&e.source.medicalPolicyVersion!==8))||
        sameCanonicalValue(replay.autonomousCollisions??[],
          e.source.autonomousMedicalOrigin))&&
      ((e.source.medicalPolicyVersion!==6&&
          (e.source.medicalPolicyVersion!==7&&e.source.medicalPolicyVersion!==8))||
        sameCanonicalValue(replay.intraphaseMedical??[],
          e.source.intraphaseMedical))&&
      ((e.source.medicalPolicyVersion!==7&&e.source.medicalPolicyVersion!==8)||
        sameCanonicalValue(replay.autonomousSingleKeeperInjuries??[],
          e.source.autonomousKeeperInjuryOrigin))&&
      (e.source.medicalPolicyVersion!==8||
        sameCanonicalValue(replay.autonomousHeadTrauma??[],
          e.source.autonomousHeadTraumaOrigin))&&
      sameCanonicalValue(result,e.result)&&
      replayedPhysicalClock(input,result,manager)?replay:null;
  };
  // Versions 2 and 3 require the dense physical source. Never validate
  // a versioned entry by laundering an older v8 chronology through
  // the historical read-only fallback.
  const replay=sourceAttempt(true)??
    (allowLegacy&&!versionedDiscipline(e.source.disciplinePolicyVersion)?
      sourceAttempt(false):null);
  if(!replay)return false;
  return addHolds(holds,replay.generatedIncidents,f,index,
    e.source.disciplinePolicyVersion,schedule,
    e.source.medicalPolicyVersion===8?
      replay.autonomousHeadTrauma??[]:[]);
}
/** One process only. Match exact serialized input AND immutable M0 initial.
 * The first encounter always performs full source replay; identical bytes
 * already verified in this process reuse only their derived hold state.
 * No checksum or client-supplied attestation can mint authority.
 */
type VerifiedPrefix=Readonly<{initialBytes:string;journalBytes:string;
  holds:readonly Hold[];condition:readonly (readonly [string,number])[]}>;
const VERIFIED_PREFIX_CACHE_LIMIT=2;
const verifiedPrefixes=new Map<string,VerifiedPrefix>();
function rememberVerified(i:InitialCareerSave,j:M1V188Journal,
  holds:readonly Hold[],condition:ReadonlyMap<string,number>):void{
  const initialBytes=JSON.stringify(i);
  const journalBytes=JSON.stringify(j);
  if(initialBytes.length>10_000_000||
      journalBytes.length>MAX_BYTES)return;
  verifiedPrefixes.delete(i.careerId);
  verifiedPrefixes.set(i.careerId,{
    initialBytes,journalBytes,holds:holds.map(h=>({...h})),
    condition:[...condition],
  });
  if(verifiedPrefixes.size>VERIFIED_PREFIX_CACHE_LIMIT){
    const oldest=verifiedPrefixes.keys().next().value;
    if(oldest!==undefined)verifiedPrefixes.delete(oldest);
  }
}

function read(i:InitialCareerSave,value:unknown){
  const raw=copy(value,MAX_BYTES);
  if(!rec(raw)||!exact(raw,[...rootKeys,
      ...(Object.hasOwn(raw,'delegation')?['delegation']:[]),
      ...(raw.disciplinePolicyVersion===3?['disciplinePolicyVersion']:[]),
      ...(raw.opponentTacticsVersion===1?['opponentTacticsVersion']:[])])||
      raw.schemaVersion!==188||raw.careerId!==i.careerId||
      raw.selectedClubId!==i.selectedClubId||
      raw.basePackId!==i.basePackId||
      raw.basePackVersion!==i.basePackVersion||
      !Number.isSafeInteger(raw.revision)||
      (raw.revision as number)<0||(raw.revision as number)>LIMIT||
      !Array.isArray(raw.entries)||
      raw.entries.length!==raw.revision)return null;
  const journal=raw as unknown as M1V188Journal;
  if((journal.disciplinePolicyVersion===3||journal.opponentTacticsVersion===1)&&
      journal.revision===0)return null;
  const authority=journal.delegation===undefined?defaultM2Delegation():
    readM2Delegation(i,journal.delegation);
  if(!authority||journal.delegation!==undefined&&authority.revision===0)
    return null;
  const fixtureCalendarVersion=
    journal.entries[0]?.source?.fixtureCalendarPolicyVersion;
  if(fixtureCalendarVersion!==undefined&&fixtureCalendarVersion!==2)
    return null;
  const cached=verifiedPrefixes.get(i.careerId);
  if(cached&&cached.initialBytes===JSON.stringify(i)&&
      cached.journalBytes===JSON.stringify(journal))
    return{journal,holds:cached.holds.map(h=>({...h})),
      condition:new Map(cached.condition),
      schedule:calendar(i,fixtureCalendarVersion)};
  const schedule=calendar(i,fixtureCalendarVersion),holds:Hold[]=[];
  let condition=startM1V188Condition(i);
  if(schedule.length!==LIMIT)return null;
  let versionedSeen=false,conditionVersion:0|1|2=0,
    medicalVersionSeen:0|2|3|4|5|6|7|8=0;
  let specialGoalVersion:0|1|2|3|4|null=null;
  let previousAuthority=defaultM2Delegation();
  for(let n=0;n<journal.entries.length;n++){
    const entry=journal.entries[n]!;
    if(!rec(entry)||!rec(entry.source))return null;
    const versioned=versionedDiscipline(entry.source?.disciplinePolicyVersion);
    const medical=entry.source?.medicalPolicyVersion??0;
    const special=entry.source?.specialGoalSourceVersion??0;
    const conditioned=entry.source?.conditionPolicyVersion??0;
    if(entry.source.opponentTacticsVersion!==journal.opponentTacticsVersion||
       (entry.source.disciplinePolicyVersion===3)!==(journal.disciplinePolicyVersion===3)||
       specialGoalVersion!==null&&special!==specialGoalVersion||
       versionedSeen&&!versioned||medical<medicalVersionSeen||
       conditioned<conditionVersion||
       entry.source?.fixtureCalendarPolicyVersion!==fixtureCalendarVersion)
      return null;
    if(belongs(schedule[n]!,i.selectedClubId)){
      const recorded=entry.source.managedXI?.authority;
      if(recorded===undefined){
        if(previousAuthority.revision>0)return null;
      }else{
        const checked=readM2Delegation(i,recorded);
        if(!checked||checked.revision===0||
            checked.revision<previousAuthority.revision||
            checked.revision>authority.revision||
            checked.revision===previousAuthority.revision&&
              !sameCanonicalValue(checked,previousAuthority)||
            checked.revision===authority.revision&&
              !sameCanonicalValue(checked,authority))return null;
        previousAuthority=checked;
      }
    }
    if(copy(entry,MAX_REQUEST)===null||
        !verifyEntry(i,entry,schedule[n]!,n,holds,schedule,condition,
          journal.entries.slice(0,n)))
      return null;
    const updated=advanceM1V188Condition(i,condition,entry);
    if(!updated)return null;
    condition=updated;
    if(versioned)versionedSeen=true;
    conditionVersion=conditioned;
    specialGoalVersion=special;
    medicalVersionSeen=medical;
  }
  rememberVerified(i,journal,holds,condition);
  return{journal,holds,schedule,condition};
}
function good(journal:M1V188Journal):M1V188Gate{
  return{ok:true,schemaVersion:188,
    status:'FULL_TWO_TEAM_FICTIONAL_SOURCE_NOT_LEAGUE_ACCEPTED',
    journal,scheduledFixtures:240,
    remainingFixtures:240-journal.revision,
    completeHistory:journal.revision===240,
    sourceReplayVerified:true,bothTeamsEligibilityApplied:true,
    externalKdkAuthenticated:false,
    clinicalAuthorityAuthenticated:false,
    rescheduledFixturesSupported:
      journal.entries[0]?.source?.fixtureCalendarPolicyVersion===2};
}
export function startM1V188LeagueJournal(initial:unknown):M1V188Gate{
  if(!validInitial(initial))return fail('INVALID_INITIAL');
  return good({schemaVersion:188,careerId:initial.careerId,
    selectedClubId:initial.selectedClubId,
    basePackId:initial.basePackId,
    basePackVersion:initial.basePackVersion,revision:0,entries:[]});
}
export function validateM1V188LeagueJournal(
  initial:unknown,value:unknown):M1V188Gate{
  if(!validInitial(initial))return fail('INVALID_INITIAL');
  const accepted=read(initial,value);
  return accepted?good(accepted.journal):fail('INVALID_JOURNAL');
}
/** Assignments are part of the same career journal; no match is advanced.
 * Both match and assignment revisions must match at the storage CAS. */
export function changeM2LeagueDelegation(
  initial:unknown,value:unknown,expectedRevision:number,
  expectedDelegationRevision:number,assignment:unknown,
):M1V188Gate{
  if(!validInitial(initial))return fail('INVALID_INITIAL');
  const accepted=read(initial,value);
  if(!accepted)return fail('INVALID_JOURNAL');
  const current=accepted.journal.delegation??defaultM2Delegation();
  if(accepted.journal.revision!==expectedRevision||
      current.revision!==expectedDelegationRevision)
    return fail('STALE_REVISION');
  if(accepted.journal.revision===LIMIT){
    // The browser transaction refuses an existing extra journal or pause.
    // Before the stage begins, the final regular assignment may still change.
    const stage=inspectM2ExtraCompetition(initial,accepted.journal);
    if(!stage.ok||!stage.plan.fixtures.some(f=>belongs(f,initial.selectedClubId)))
      return fail('SEASON_COMPLETE');
  }
  const next=nextM2Delegation(initial,current,assignment);
  if(!next)return fail('UNAUTHORIZED_MANAGER');
  if(sameCanonicalValue(current,next))return good(accepted.journal);
  const journal={...accepted.journal,delegation:next};
  if(JSON.stringify(journal).length>MAX_BYTES)return fail('JOURNAL_SIZE_LIMIT');
  rememberVerified(initial,journal,accepted.holds,accepted.condition);
  return good(journal);
}
/** Shared selection authority for both the read-only staff preview and
 * the actual match. The preview never runs the event generator. */
function resolveManagedSelection(
  initial:InitialCareerSave,baseline:M1PrematchInput,
  condition:ReadonlyMap<string,number>,authority:M2Delegation|undefined,
  managedXI:unknown,pool:readonly string[],
):{prematch:M1PrematchInput;selection:unknown}|null{
  let selection=managedXI===undefined?undefined:copy(managedXI,MAX_REQUEST);
  if(managedXI!==undefined&&!rec(selection))return null;
  if(authority&&belongs(baseline.fixture,initial.selectedClubId)){
    const raw=selection;
    if(selection!==undefined&&
        !managedPrematch(baseline,initial.selectedClubId,raw,pool))
      return null;
    const home=baseline.fixture.homeClubId===initial.selectedClubId;
    const manual=raw as M1V188ManagedXI|undefined;
    const requested=manual??{
      starters:(home?baseline.homeLineup:baseline.awayLineup).starters,
      tactics:home?baseline.homeTactics:baseline.awayTactics};
    const delegated=deriveM2DelegatedXI(initial,baseline,condition,
      authority,requested,pool);
    if(!delegated||manual&&Object.hasOwn(manual,'authority')&&
        !sameCanonicalValue(delegated,manual))
      return null;
    selection=delegated;
  }else if(rec(selection)&&Object.hasOwn(selection,'authority')){
    return null;
  }
  const prematch=managedPrematch(baseline,
    initial.selectedClubId,selection,pool);
  if(!prematch)return null;
  return {prematch,selection};
}
/** Preview the exact staff decision for the next own fixture, without
 * returning any future score, event, or simulation result. */
export function inspectM2StaffPrematch(
  initial:unknown,value:unknown,manual:unknown=undefined,
  newCareerCalendarPolicy:unknown=undefined,
  newCareerOpponentTactics:unknown=undefined,
):M1V188ManagedXI|null{
  if(!validInitial(initial)||
      newCareerCalendarPolicy!==undefined&&newCareerCalendarPolicy!==2||
      newCareerOpponentTactics!==undefined&&newCareerOpponentTactics!==1)
    return null;
  const accepted=read(initial,value);
  if(!accepted)return null;
  const {journal,condition,holds}=accepted;
  if(journal.revision>0&&newCareerOpponentTactics===1&&
      journal.opponentTacticsVersion!==1)return null;
  const opponentTactics=journal.opponentTacticsVersion??
    (newCareerOpponentTactics===1?1:undefined);
  const authority=journal.delegation;
  if(!authority||authority.lineup===null&&authority.tactics===null)
    return null;
  const pinned=journal.entries[0]?.source.fixtureCalendarPolicyVersion;
  if(journal.revision>0&&newCareerCalendarPolicy!==undefined&&
      pinned!==newCareerCalendarPolicy)return null;
  const schedule=calendar(initial,journal.revision===0&&
    newCareerCalendarPolicy===2?2:pinned);
  const fixture=schedule[journal.revision];
  if(!fixture||!belongs(fixture,initial.selectedClubId))return null;
  const baseline=canonicalPrematch(initial,fixture,journal.revision,
    holds,schedule,condition,true,opponentTactics,journal.entries);
  if(!baseline)return null;
  const resolved=resolveManagedSelection(initial,baseline,condition,authority,manual,
    managedPool(initial,baseline,journal.revision,holds,schedule));
  return resolved?resolved.selection as M1V188ManagedXI:null;
}
export function prepareM1V188LeagueMatch(
  initial:unknown,value:unknown,manager:unknown=[],
  externalDiscipline:unknown=undefined,
  medicalPolicyVersion:unknown=undefined,
  managedXI:unknown=undefined,
  specialGoalSourceVersion:unknown=undefined,
  coachingChoices:unknown=[],
  fixtureCalendarPolicyVersion:unknown=undefined,
  newCareerDisciplinePolicy:unknown=undefined,
  newCareerOpponentTactics:unknown=undefined,
):M1V188Proposal|null{
  if(!validInitial(initial))return {ok:false,error:'INVALID_INITIAL'};
  // No complete authenticated external KDK feed exists in this game.
  // Even an empty caller-supplied list is not proof of official clearance.
  if(externalDiscipline!==undefined)
    return {ok:false,error:'UNVERIFIED_EXTERNAL_DISCIPLINE'};
  if(specialGoalSourceVersion!==undefined&&
      specialGoalSourceVersion!==1&&specialGoalSourceVersion!==2&&specialGoalSourceVersion!==3&&specialGoalSourceVersion!==4)
    return {ok:false,error:'INVALID_REQUEST'};
  if(medicalPolicyVersion!==undefined&&medicalPolicyVersion!==2&&
      medicalPolicyVersion!==3&&medicalPolicyVersion!==4&&
      medicalPolicyVersion!==5&&medicalPolicyVersion!==6&&
      medicalPolicyVersion!==7&&medicalPolicyVersion!==8)
    return {ok:false,error:'INVALID_REQUEST'};
  if(fixtureCalendarPolicyVersion!==undefined&&
      fixtureCalendarPolicyVersion!==2)
    return {ok:false,error:'INVALID_REQUEST'};
  const accepted=read(initial,value);
  if(!accepted)return {ok:false,error:'INVALID_JOURNAL'};
  if(newCareerDisciplinePolicy!==undefined&&newCareerDisciplinePolicy!==3||
      accepted.journal.revision>0&&newCareerDisciplinePolicy===3&&
        accepted.journal.disciplinePolicyVersion!==3)
    return {ok:false,error:'INVALID_REQUEST'};
  const discipline=accepted.journal.disciplinePolicyVersion??
    (newCareerDisciplinePolicy===3?3:undefined);
  if(newCareerOpponentTactics!==undefined&&newCareerOpponentTactics!==1||
      accepted.journal.revision>0&&newCareerOpponentTactics===1&&
        accepted.journal.opponentTacticsVersion!==1)
    return {ok:false,error:'INVALID_REQUEST'};
  const opponentTactics=accepted.journal.opponentTacticsVersion??
    (newCareerOpponentTactics===1?1:undefined);
  const previous=accepted.journal.entries.at(-1)?.source.medicalPolicyVersion;
  const firstCalendar=accepted.journal.entries[0]?.
    source.fixtureCalendarPolicyVersion;
  const effectiveCalendar=fixtureCalendarPolicyVersion===2?2:firstCalendar;
  if(accepted.journal.revision>0&&
      fixtureCalendarPolicyVersion!==undefined&&
      fixtureCalendarPolicyVersion!==firstCalendar)
    return {ok:false,error:'INVALID_REQUEST'};
  const firstGoal=accepted.journal.entries[0]?.source.specialGoalSourceVersion;
  if(accepted.journal.revision>0&&
     firstGoal!==specialGoalSourceVersion)
    return {ok:false,error:'INVALID_REQUEST'};
  if(previous===8&&medicalPolicyVersion!==undefined&&
      medicalPolicyVersion!==8||
      previous===7&&medicalPolicyVersion!==undefined&&
      medicalPolicyVersion!==7&&medicalPolicyVersion!==8||
      previous===6&&medicalPolicyVersion!==undefined&&
      medicalPolicyVersion!==6&&medicalPolicyVersion!==7&&
      medicalPolicyVersion!==8||
      previous===5&&(medicalPolicyVersion===2||
      medicalPolicyVersion===3||medicalPolicyVersion===4)||
      previous===4&&(medicalPolicyVersion===2||
      medicalPolicyVersion===3)||
      previous===3&&medicalPolicyVersion===2)
    return {ok:false,error:'INVALID_REQUEST'};
  const effective:2|3|4|5|6|7|8|undefined=
    medicalPolicyVersion===8||previous===8?8:
    medicalPolicyVersion===7||previous===7?7:
    medicalPolicyVersion===6||previous===6?6:
    medicalPolicyVersion===5||previous===5?5:
    medicalPolicyVersion===4||previous===4?4:
    medicalPolicyVersion===3||previous===3?3:
    medicalPolicyVersion===2||previous===2?2:undefined;
  const schedule=calendar(initial,effectiveCalendar);
  return prepareForSchedule(initial,accepted,schedule,manager,managedXI,
    coachingChoices,discipline,opponentTactics,effectiveCalendar,
    specialGoalSourceVersion,effective);
}

/** Shared canonical source generation for the regular and extra competition. */
function prepareForSchedule(initial:InitialCareerSave,
  accepted:NonNullable<ReturnType<typeof read>>,schedule:readonly Fixture[],
  manager:unknown,managedXI:unknown,coachingChoices:unknown,
  discipline:3|undefined,opponentTactics:1|undefined,effectiveCalendar:2|undefined,
  specialGoalSourceVersion:1|2|3|4|undefined,effective:2|3|4|5|6|7|8|undefined,
):M1V188Proposal|null{
  const medicalSource=effective!==undefined;
  const index=accepted.journal.revision,f=schedule[index];
  if(!f)return null;
  const managerCommandsForFixture=managerCommands(manager,f,
    initial.selectedClubId);
  if(managerCommandsForFixture===null)
    return {ok:false,error:'UNAUTHORIZED_MANAGER'};
  const baseline=canonicalPrematch(initial,f,index,
    accepted.holds,schedule,accepted.condition,true,opponentTactics,
    accepted.journal.entries);
  if(!baseline)return {ok:false,error:'NO_LEGAL_LINEUP'};
  const resolved=resolveManagedSelection(initial,baseline,accepted.condition,
    accepted.journal.delegation,managedXI,
    managedPool(initial,baseline,index,accepted.holds,schedule));
  if(!resolved)return {ok:false,error:'UNAUTHORIZED_MANAGER'};
  const {prematch,selection}=resolved;
  if(!validManagerCommands(prematch,POLICY,
      managerCommandsForFixture,initial.selectedClubId,
      initial.rngState))
    return {ok:false,error:'UNAUTHORIZED_MANAGER'};
  const coachOrders=admitM1V188CoachOrders(
    prematch,initial.selectedClubId,coachingChoices);
  if(coachOrders===null)
    return {ok:false,error:'UNAUTHORIZED_MANAGER'};
  const simulationInput=deriveM1V188ConditionedMatchInput(
    prematch,accepted.condition);
  if(!simulationInput)
    return {ok:false,error:'GENERATOR_REJECTED',stage:'CONDITION'};
  const generated=regenerateM1V184CausalSource(
    simulationInput,POLICY,managerCommandsForFixture,true,medicalSource,
    effective===3||effective===4||effective===5||effective===6||
      effective===7||effective===8,
    effective===4||effective===5||effective===6||effective===7||effective===8,
    effective===5||effective===6||effective===7||effective===8,coachOrders,
    effective===6||effective===7||effective===8,effective===7||effective===8,effective===8);
  if(!generated.ok)return {ok:false,error:'GENERATOR_REJECTED',
    stage:'CAUSAL',cause:generated.error};
  const special=(specialGoalSourceVersion===1||
      specialGoalSourceVersion===2||specialGoalSourceVersion===3||specialGoalSourceVersion===4)?
    simulateM1V190ExperimentalSpecialGoals(simulationInput,POLICY,
      generated.plannedCommands,generated.checkpointMedical,
      specialGoalSourceVersion,generated.intraphaseMedical??[]):null;
  if(specialGoalSourceVersion!==undefined&&!special?.ok)
    return {ok:false,error:'GENERATOR_REJECTED',
      stage:'SPECIAL',cause:special?.error??'NO_RESULT'};
  const result=special?.ok?special.result:generated.result;
  const clock=replayedPhysicalClock(
    prematch,result,managerCommandsForFixture);
  if(!clock)return {ok:false,error:'GENERATOR_REJECTED',stage:'CLOCK'};
  return{ok:true,fixture:f,clock,request:{schemaVersion:188,
    careerId:initial.careerId,expectedRevision:index,
    commandId:'v188-league-'+f.id,prematch,policy:createPolicy(),
    ...(selection!==undefined?{managedXI:selection as M1V188ManagedXI}:{}),
    plannedCommands:generated.plannedCommands,
    checkpointMedical:generated.checkpointMedical,
    result,conditionPolicyVersion:2,
    ...(discipline===3?{disciplinePolicyVersion:3 as const}:{}),
    ...(opponentTactics===1?{opponentTacticsVersion:1 as const}:{}),
    ...(coachOrders.length?{inMatchOrdersVersion:1 as const}:{}),
    ...(effectiveCalendar===2?{fixtureCalendarPolicyVersion:2 as const}:{}),
    ...(specialGoalSourceVersion===1||specialGoalSourceVersion===2||specialGoalSourceVersion===3||specialGoalSourceVersion===4?
      {specialGoalSourceVersion}:{}),
    ...(effective?{medicalPolicyVersion:effective}:{}),
    ...(effective===5||effective===6||effective===7||effective===8?{
      autonomousMedicalOrigin:generated.autonomousCollisions??[]}: {}),
    ...(effective===6||effective===7||effective===8?{
      intraphaseMedical:generated.intraphaseMedical??[]}: {}),
    ...(effective===7||effective===8?{
      autonomousKeeperInjuryOrigin:
        generated.autonomousSingleKeeperInjuries??[]}: {}),
    ...(effective===8?{
      autonomousHeadTraumaOrigin:
        generated.autonomousHeadTrauma??[]}: {})},
    ...(medicalSource?{sourceLaw5Evidence:generated.law5Evidence}:{}),
    externalMedicalAuthorityAuthenticated:false,
    remainingFixtures:schedule.length-index-1,
    selectedClubFixture:belongs(f,initial.selectedClubId)};
}
/** Caller must already have validated the request shape or generated it locally. */
function entryFromRequest(raw:Record<string,unknown>,f:Fixture):M1V188Entry{
  const {catalog:_catalog,...prematch}=raw.prematch as Record<string,unknown>;
  void _catalog;
  return {fixtureId:f.id,round:f.round,
    commandId:raw.commandId as string,source:{prematch,policy:raw.policy,
      ...(Object.hasOwn(raw,'managedXI')?{
        managedXI:raw.managedXI as M1V188ManagedXI}:{}),
      plannedCommands:raw.plannedCommands as unknown[],
      checkpointMedical:raw.checkpointMedical as unknown[],
      disciplinePolicyVersion:raw.disciplinePolicyVersion===3?3:2,
      ...(raw.opponentTacticsVersion===1?{opponentTacticsVersion:1 as const}:{}),
      ...(raw.inMatchOrdersVersion===1?
        {inMatchOrdersVersion:1 as const}:{}),
      ...(raw.fixtureCalendarPolicyVersion===2?
        {fixtureCalendarPolicyVersion:2 as const}:{}),
      ...(raw.conditionPolicyVersion===2?
        {conditionPolicyVersion:2 as const}:
        raw.conditionPolicyVersion===1?
          {conditionPolicyVersion:1 as const}:{}),
      ...(raw.specialGoalSourceVersion===1?
        {specialGoalSourceVersion:1 as const}:
        raw.specialGoalSourceVersion===2?
          {specialGoalSourceVersion:2 as const}:raw.specialGoalSourceVersion===3?
          {specialGoalSourceVersion:3 as const}:raw.specialGoalSourceVersion===4?
          {specialGoalSourceVersion:4 as const}:{}),
      ...(raw.medicalPolicyVersion===2?{medicalPolicyVersion:2 as const}:
        raw.medicalPolicyVersion===3?{medicalPolicyVersion:3 as const}:
        raw.medicalPolicyVersion===4?{medicalPolicyVersion:4 as const}:
        raw.medicalPolicyVersion===5?{medicalPolicyVersion:5 as const}:
        raw.medicalPolicyVersion===6?{medicalPolicyVersion:6 as const}:
        raw.medicalPolicyVersion===7?{medicalPolicyVersion:7 as const}:
        raw.medicalPolicyVersion===8?{medicalPolicyVersion:8 as const}:{}),
      ...(raw.medicalPolicyVersion===5||raw.medicalPolicyVersion===6||
        raw.medicalPolicyVersion===7||raw.medicalPolicyVersion===8?{
        autonomousMedicalOrigin:raw.autonomousMedicalOrigin as
          M1V35IndependentCollisionWitness[]}: {}),
      ...(raw.medicalPolicyVersion===6||raw.medicalPolicyVersion===7||
        raw.medicalPolicyVersion===8?{
        intraphaseMedical:raw.intraphaseMedical as unknown[]}: {}),
      ...(raw.medicalPolicyVersion===7||raw.medicalPolicyVersion===8?{
        autonomousKeeperInjuryOrigin:
          raw.autonomousKeeperInjuryOrigin as unknown[]}: {}),
      ...(raw.medicalPolicyVersion===8?{
        autonomousHeadTraumaOrigin:
          raw.autonomousHeadTraumaOrigin as M1V37HeadTraumaWitness[]}: {})},
    result:raw.result as Good};
}

export function applyM1V188LeagueMatch(
  initial:unknown,value:unknown,request:unknown,
  externalDiscipline:unknown=undefined,
):M1V188Gate{
  if(!validInitial(initial))return fail('INVALID_INITIAL');
  if(externalDiscipline!==undefined)
    return fail('UNVERIFIED_EXTERNAL_DISCIPLINE');
  const accepted=read(initial,value);
  if(!accepted)return fail('INVALID_JOURNAL');
  const raw=copy(request,MAX_REQUEST);
  if(!rec(raw)||!(requestShape(raw,requestKeys)||
      requestShape(raw,requestKeysMedical)&&
        (raw.medicalPolicyVersion===2||raw.medicalPolicyVersion===3||
          raw.medicalPolicyVersion===4)||
      requestShape(raw,requestKeysMedicalV5)&&
        raw.medicalPolicyVersion===5&&
        Array.isArray(raw.autonomousMedicalOrigin)&&
        raw.autonomousMedicalOrigin.length<=1||
      requestShape(raw,requestKeysMedicalV6)&&
        raw.medicalPolicyVersion===6&&
        Array.isArray(raw.autonomousMedicalOrigin)&&
        raw.autonomousMedicalOrigin.length<=1&&
        Array.isArray(raw.intraphaseMedical)&&
        raw.intraphaseMedical.length<=36||
      requestShape(raw,requestKeysMedicalV7)&&
        raw.medicalPolicyVersion===7&&
        Array.isArray(raw.autonomousMedicalOrigin)&&
        raw.autonomousMedicalOrigin.length<=1&&
        Array.isArray(raw.intraphaseMedical)&&
        raw.intraphaseMedical.length<=36&&
        Array.isArray(raw.autonomousKeeperInjuryOrigin)&&
        raw.autonomousKeeperInjuryOrigin.length<=1||
      requestShape(raw,requestKeysMedicalV8)&&
        raw.medicalPolicyVersion===8&&
        Array.isArray(raw.autonomousMedicalOrigin)&&
        raw.autonomousMedicalOrigin.length<=1&&
        Array.isArray(raw.intraphaseMedical)&&
        raw.intraphaseMedical.length<=36&&
        Array.isArray(raw.autonomousKeeperInjuryOrigin)&&
        raw.autonomousKeeperInjuryOrigin.length<=1&&
        Array.isArray(raw.autonomousHeadTraumaOrigin)&&
        raw.autonomousHeadTraumaOrigin.length<=1)||
      raw.schemaVersion!==188||
      !Number.isSafeInteger(raw.expectedRevision)||
      typeof raw.commandId!=='string'||!rec(raw.prematch)||
      !rec(raw.policy)||!rec(raw.result)||
      !Array.isArray(raw.plannedCommands)||
      !Array.isArray(raw.checkpointMedical))
    return fail('INVALID_REQUEST');
  if(raw.careerId!==initial.careerId)return fail('WRONG_CAREER');
  if(accepted.journal.revision>0&&
      ((raw.disciplinePolicyVersion===3)!==(accepted.journal.disciplinePolicyVersion===3)||
       raw.opponentTacticsVersion!==accepted.journal.opponentTacticsVersion))
    return fail('SOURCE_MISMATCH');
  const firstGoal=accepted.journal.entries[0]?.source.specialGoalSourceVersion;
  if(accepted.journal.revision>0&&
     firstGoal!==raw.specialGoalSourceVersion)
    return fail('SOURCE_MISMATCH');
  const priorCalendar=accepted.journal.entries[0]?.
    source.fixtureCalendarPolicyVersion;
  if(accepted.journal.revision>0&&
      raw.fixtureCalendarPolicyVersion!==priorCalendar)
    return fail('SOURCE_MISMATCH');
  const schedule=calendar(initial,
    raw.fixtureCalendarPolicyVersion===2?2:undefined);
  const priorMedical=accepted.journal.entries.at(-1)?.
    source.medicalPolicyVersion;
  const priorCondition=accepted.journal.entries.at(-1)?.
    source.conditionPolicyVersion??0;
  const incomingCondition=raw.conditionPolicyVersion===2?2:
    raw.conditionPolicyVersion===1?1:0;
  if(incomingCondition<priorCondition)
    return fail('SOURCE_MISMATCH');
  if(priorMedical===8&&raw.medicalPolicyVersion!==8||
      priorMedical===7&&raw.medicalPolicyVersion!==7&&
        raw.medicalPolicyVersion!==8||
      priorMedical===6&&raw.medicalPolicyVersion!==6&&
        raw.medicalPolicyVersion!==7&&
        raw.medicalPolicyVersion!==8||
      priorMedical===5&&raw.medicalPolicyVersion!==5&&
        raw.medicalPolicyVersion!==6&&
        raw.medicalPolicyVersion!==7&&
        raw.medicalPolicyVersion!==8||
      priorMedical===4&&raw.medicalPolicyVersion!==4&&
        raw.medicalPolicyVersion!==5&&
        raw.medicalPolicyVersion!==6&&
        raw.medicalPolicyVersion!==7&&
        raw.medicalPolicyVersion!==8||
      priorMedical===3&&raw.medicalPolicyVersion!==3&&
        raw.medicalPolicyVersion!==4&&
        raw.medicalPolicyVersion!==5&&
        raw.medicalPolicyVersion!==6&&
        raw.medicalPolicyVersion!==7&&
        raw.medicalPolicyVersion!==8||
      priorMedical===2&&raw.medicalPolicyVersion!==2&&
        raw.medicalPolicyVersion!==3&&raw.medicalPolicyVersion!==4&&
        raw.medicalPolicyVersion!==5&&
        raw.medicalPolicyVersion!==6&&
        raw.medicalPolicyVersion!==7&&
        raw.medicalPolicyVersion!==8)
    return fail('SOURCE_MISMATCH');
  if(raw.expectedRevision!==accepted.journal.revision)
    return fail('STALE_REVISION');
  const n=accepted.journal.revision,f=schedule[n];
  if(!f)return fail('SEASON_COMPLETE');
  if(raw.commandId!=='v188-league-'+f.id||
      !sameCanonicalValue(raw.prematch.fixture,f))
    return fail('WRONG_FIXTURE');
  if(!sameCanonicalValue(raw.prematch.catalog,initial.catalog))
    return fail('UNTRUSTED_CATALOG');
  const authority=accepted.journal.delegation;
  const choice=raw.managedXI;
  const recorded=rec(choice)?choice.authority:undefined;
  if(belongs(f,initial.selectedClubId)&&authority?
      !sameCanonicalValue(recorded,authority):recorded!==undefined)
    return fail('STALE_REVISION');
  const entry=entryFromRequest(raw,f);
  const holds=[...accepted.holds];
  // New commits cannot claim the legacy shot/referee authority.
  if(!verifyEntry(initial,entry,f,n,holds,
      schedule,accepted.condition,accepted.journal.entries,false))return fail('SOURCE_MISMATCH');
  const condition=advanceM1V188Condition(initial,accepted.condition,entry);
  if(!condition)return fail('SOURCE_MISMATCH');
  const next:M1V188Journal={...accepted.journal,revision:n+1,
    ...(raw.disciplinePolicyVersion===3?{disciplinePolicyVersion:3 as const}:{}),
    ...(raw.opponentTacticsVersion===1?{opponentTacticsVersion:1 as const}:{}),
    entries:[...accepted.journal.entries,entry]};
  if(JSON.stringify(next).length>MAX_BYTES)
    return fail('JOURNAL_SIZE_LIMIT');
  rememberVerified(initial,next,holds,condition);
  return good(next);
}
/** A replay-derived, read-only audit of the EXACT playable journal.
 * No inferred expiry grants external KDK clearance or clinical permission.
 */
export function inspectM1V188FictionalHolds(
  initial:unknown,value:unknown,
):M1V188HoldInspection {
  if(!validInitial(initial))
    return {ok:false,error:'INVALID_INITIAL'};
  const accepted=read(initial,value);
  if(!accepted)return {ok:false,error:'INVALID_JOURNAL'};
  const holds=accepted.holds.filter(h=>h.missedGames!==0).map(h=>{
    const following=h.serveAfterOwnFixtures===undefined?
      accepted.schedule.slice(h.sourceIndex+1).filter(f=>belongs(f,h.clubId)):
      accepted.schedule.filter(f=>belongs(f,h.clubId)).slice(h.serveAfterOwnFixtures);
    const served=h.serveAfterOwnFixtures===undefined?
      accepted.schedule.slice(h.sourceIndex+1,accepted.journal.revision)
        .filter(f=>belongs(f,h.clubId)).length:
      Math.max(0,accepted.schedule.slice(0,accepted.journal.revision)
        .filter(f=>belongs(f,h.clubId)).length-h.serveAfterOwnFixtures);
    const missed=h.missedGames;
    return {clubId:h.clubId,playerId:h.playerId,
      sourceFixtureId:accepted.schedule[h.sourceIndex]!.id,
      sourceIndex:h.sourceIndex,reason:h.reason,
      missedOwnFixtures:missed,
      servedOwnFixtures:missed===null?served:Math.min(served,missed),
      remainingOwnFixtures:missed===null?null:Math.max(0,missed-served),
      lastBlockedFixtureId:missed===null?null:
        following[missed-1]?.id??null};
  });
  const tallies=new Map<string,M2CautionTally>();
  if(accepted.journal.disciplinePolicyVersion===3){
    for(const hold of accepted.holds){
      if(hold.reason!=='simple-caution-history')continue;
      const key=JSON.stringify([hold.clubId,hold.playerId]);
      const count=(tallies.get(key)?.countedCautions??0)+1;
      tallies.set(key,{clubId:hold.clubId,playerId:hold.playerId,
        countedCautions:count,cautionsUntilBan:4-count%4});
    }
  }
  return {ok:true,schemaVersion:188,
    journalRevision:accepted.journal.revision,
    status:'FICTIONAL_SOURCE_ONLY_EXTERNAL_KDK_UNVERIFIED',
    externalKdkAuthenticated:false,
    officialClearanceAuthenticated:false,holds,
    ...(accepted.journal.disciplinePolicyVersion===3?
      {cautionTallies:[...tallies.values()]}:{})};
}
export function inspectM1V188LeagueCalendar(
  initial:unknown,journal:unknown=undefined,
  newCareerCalendarPolicy:unknown=undefined,
):{ok:false;error:'INVALID_INITIAL'|'INVALID_JOURNAL'|'INVALID_REQUEST'}|
  {ok:true;fixtures:readonly Fixture[];fixtureCount:240;
    roundCount:30;selectedClubFixtures:30;
    internalFictionalPostponements:readonly string[];
    fictionalDates?:readonly M2FixtureDate[];
    fixtureDatePolicyVersion?:typeof M2_FIXTURE_DATE_POLICY_VERSION;
    externalLeagueReschedulingAuthenticated:false}{
  if(!validInitial(initial))return {ok:false,error:'INVALID_INITIAL'};
  if(newCareerCalendarPolicy!==undefined&&newCareerCalendarPolicy!==2)
    return {ok:false,error:'INVALID_REQUEST'};
  const accepted=journal===undefined?null:read(initial,journal);
  if(journal!==undefined&&!accepted)
    return {ok:false,error:'INVALID_JOURNAL'};
  const source=accepted?.journal.entries[0]?.
    source.fixtureCalendarPolicyVersion;
  const version=source===2||accepted?.journal.revision===0&&
    newCareerCalendarPolicy===2||journal===undefined&&
    newCareerCalendarPolicy===2?2:undefined;
  const fixtures=calendar(initial,version);
  const original=version===2?calendar(initial):[];
  const dated=initial.basePackId===M2_PERSONNEL_PREVIEW_PACK_ID&&
    initial.basePackVersion===M2_FULL_LEAGUE_PACK_VERSION;
  const fictionalDates=dated?deriveM2FictionalFixtureDates(
    initial.catalog.clubs.map(c=>c.id),fixtures):undefined;
  if(dated&&!fictionalDates)return {ok:false,error:'INVALID_REQUEST'};
  return{ok:true,fixtures,fixtureCount:240,roundCount:30,
    ...(fictionalDates?{fictionalDates,fixtureDatePolicyVersion:M2_FIXTURE_DATE_POLICY_VERSION}:{}),
    selectedClubFixtures:30,
    internalFictionalPostponements:version===2?
      [original[0]!.id,original[120]!.id]:[],
    externalLeagueReschedulingAuthenticated:false};
}


/** Separate extra-stage contract. The 240-entry regular journal stays immutable.
 * Policy 1 archives preserve their original single-phase behavior. */
export type M2ExtraCompetitionJournal=Readonly<{
  schemaVersion:1;careerId:string;policyVersion:M2ExtraCompetitionPolicy;
  revision:number;entries:readonly M1V188Entry[];
}>;
export type M2ExtraCompetitionGate=
  | Readonly<{ok:false;error:'INVALID_REGULAR_SEASON'|'UNSUPPORTED_SOURCE'|
      'INVALID_EXTRA_JOURNAL'|'STALE_EXTRA_REVISION'|'EXTRA_COMPLETE'|M1V188Error}>
  | Readonly<{ok:true;plan:M2ExtraCompetitionPlan;journal:M2ExtraCompetitionJournal;
      remainingFixtures:number;phaseCount:number;placements:readonly M2ExtraPlacement[]|null}>;

/** Remove ordinary caution history and bans under Art.18.6. A later
 * queued red ban must start at the first extra fixture, not inherit a
 * gap created by dropping an earlier accumulated-caution ban. */
function extraInitialHolds(holds:readonly Hold[],schedule:readonly Fixture[]):Hold[]{
  const retained:Hold[]=[];
  const queued=new Map<string,number>();
  for(const h of holds){
    if(h.reason==='simple-caution-history'||h.reason==='four-cautions')continue;
    const completed=schedule.filter(f=>belongs(f,h.clubId)).length;
    if(h.serveAfterOwnFixtures===undefined){
      const passed=schedule.slice(h.sourceIndex+1).filter(f=>belongs(f,h.clubId)).length;
      if(h.missedGames===null||passed<h.missedGames)retained.push({...h});
      continue;
    }
    const remaining=h.missedGames===null?null:
      h.missedGames-Math.max(0,completed-h.serveAfterOwnFixtures);
    if(remaining===null||remaining<=0)continue;
    const key=JSON.stringify([h.clubId,h.playerId]);
    const start=queued.get(key)??completed;
    retained.push({...h,missedGames:remaining,serveAfterOwnFixtures:start});
    queued.set(key,start+remaining);
  }
  return retained;
}
function extraContext(initial:unknown,regular:unknown,stage:unknown){
  if(!validInitial(initial))return {ok:false,error:'INVALID_REGULAR_SEASON'} as const;
  const accepted=read(initial,regular);
  if(!accepted||accepted.journal.revision!==LIMIT)
    return {ok:false,error:'INVALID_REGULAR_SEASON'} as const;
  const first=accepted.journal.entries[0]!,last=accepted.journal.entries.at(-1)!;
  // Policy 1 targets the current v4 default. Never silently upgrade
  // an old season's medical, tactical, discipline or source contract.
  if(initial.basePackId!==M2_PERSONNEL_PREVIEW_PACK_ID||
      initial.basePackVersion!==M2_FULL_LEAGUE_PACK_VERSION||
      accepted.journal.disciplinePolicyVersion!==3||
      accepted.journal.opponentTacticsVersion!==1||
      first.source.fixtureCalendarPolicyVersion!==2||
      (first.source.specialGoalSourceVersion!==2&&first.source.specialGoalSourceVersion!==3&&first.source.specialGoalSourceVersion!==4)||
      last.source.medicalPolicyVersion!==5||last.source.conditionPolicyVersion!==2)
    return {ok:false,error:'UNSUPPORTED_SOURCE'} as const;
  const dates=deriveM2FictionalFixtureDates(initial.catalog.clubs.map(c=>c.id),accepted.schedule);
  const lastDate=dates?.at(-1)?.kickoff;
  const table=deriveM2PlayableStandings(initial,accepted.schedule,accepted.journal);
  const firstPlan=lastDate?deriveM2ExtraCompetitionPlan(table,lastDate,initial.rngState):null;
  if(!firstPlan)return {ok:false,error:'INVALID_REGULAR_SEASON'} as const;
  const raw=stage===undefined?{schemaVersion:1,careerId:initial.careerId,
    policyVersion:M2_EXTRA_COMPETITION_POLICY_VERSION,revision:0,entries:[]}:copy(stage,MAX_BYTES);
  if(!rec(raw)||!exact(raw,['schemaVersion','careerId','policyVersion','revision','entries'])||
      raw.schemaVersion!==1||raw.careerId!==initial.careerId||
      (raw.policyVersion!==1&&raw.policyVersion!==M2_EXTRA_COMPETITION_POLICY_VERSION)||
      !Number.isSafeInteger(raw.revision)||!Array.isArray(raw.entries)||
      raw.entries.length!==raw.revision||raw.entries.length>M2_EXTRA_MAX_FIXTURES)
    return {ok:false,error:'INVALID_EXTRA_JOURNAL'} as const;
  const extra=raw as unknown as M2ExtraCompetitionJournal;
  // Plan derivation from the candidate scores does not authenticate them.
  // Every entry below must still pass full source replay before exposure.
  const progress=deriveM2ExtraCompetitionProgress(firstPlan,extra.entries,
    initial.rngState,extra.policyVersion);
  if(!progress)return {ok:false,error:'INVALID_EXTRA_JOURNAL'} as const;
  const {plan}=progress;
  // Match source accepts only the original Fixture fields, not display dates.
  const schedule=[...accepted.schedule,...plan.fixtures.map(f=>({
    id:f.id,round:f.round,homeClubId:f.homeClubId,awayClubId:f.awayClubId,
  }))];
  const holds=extraInitialHolds(accepted.holds,accepted.schedule);
  let condition=accepted.condition;
  const prefix=[...accepted.journal.entries];
  for(const [index,entry] of extra.entries.entries()){
    const f=schedule[LIMIT+index]!;
    if(!rec(entry)||!rec(entry.source)||copy(entry,MAX_REQUEST)===null||
        entry.source.disciplinePolicyVersion!==3||
        entry.source.opponentTacticsVersion!==1||
        entry.source.conditionPolicyVersion!==2||
        entry.source.fixtureCalendarPolicyVersion!==2||
        entry.source.medicalPolicyVersion!==5||
        entry.source.specialGoalSourceVersion!==first.source.specialGoalSourceVersion)
      return {ok:false,error:'INVALID_EXTRA_JOURNAL'} as const;
    const authority=entry.source.managedXI?.authority;
    if(belongs(f,initial.selectedClubId)?
      !sameCanonicalValue(authority,accepted.journal.delegation):authority!==undefined)
      return {ok:false,error:'INVALID_EXTRA_JOURNAL'} as const;
    if(!verifyEntry(initial,entry,f,LIMIT+index,holds,schedule,condition,prefix,false))
      return {ok:false,error:'INVALID_EXTRA_JOURNAL'} as const;
    const next=advanceM1V188Condition(initial,condition,entry);
    if(!next)return {ok:false,error:'INVALID_EXTRA_JOURNAL'} as const;
    condition=next;prefix.push(entry);
  }
  return {ok:true,initial,firstPlan,progress,plan,extra,schedule,holds,condition,
    goalSourceVersion:first.source.specialGoalSourceVersion,journal:{
    ...accepted.journal,revision:prefix.length,entries:prefix,
  }} as const;
}
function extraResult(progress:M2ExtraCompetitionProgress,journal:M2ExtraCompetitionJournal):
  M2ExtraCompetitionGate{
  return {ok:true,plan:progress.plan,journal,
    remainingFixtures:progress.plan.fixtures.length-journal.revision,
    phaseCount:progress.phaseCount,placements:progress.placements};
}
export function inspectM2ExtraCompetition(
  initial:unknown,regular:unknown,stage:unknown=undefined,
):M2ExtraCompetitionGate{
  const context=extraContext(initial,regular,stage);
  return context.ok?extraResult(context.progress,context.extra):context;
}


export type M2ExtraPrematch=Readonly<{
  fixture:Fixture;choice:M1V188ManagedXI&{schemaVersion:2};
  eligible:readonly string[];conditionById:ReadonlyMap<string,number>;
}>;
/** Read-only legal lineup and staff proposal. Never calculate a future score. */
export function inspectM2ExtraCompetitionPrematch(initial:unknown,regular:unknown,
  stage:unknown):M2ExtraPrematch|null{
  const context=extraContext(initial,regular,stage);
  if(!context.ok)return null;
  const {initial:career,journal,holds,schedule,condition}=context;
  const index=journal.revision,fixture=schedule[index];
  if(!fixture||!belongs(fixture,career.selectedClubId))return null;
  const baseline=canonicalPrematch(career,fixture,index,holds,schedule,condition,true,1,journal.entries);
  if(!baseline)return null;
  const home=fixture.homeClubId===career.selectedClubId;
  const lineup=home?baseline.homeLineup:baseline.awayLineup;
  const tactics=home?baseline.homeTactics:baseline.awayTactics;
  const eligible=managedPool(career,baseline,index,holds,schedule);
  const manual:M1V188ManagedXI={schemaVersion:2,clubId:career.selectedClubId,
    starters:[...lineup.starters],bench:[...lineup.bench],tactics:{...tactics}};
  const resolved=resolveManagedSelection(career,baseline,condition,journal.delegation,manual,eligible);
  const choice=resolved?.selection as M1V188ManagedXI|undefined;
  const club=career.catalog.clubs.find(c=>c.id===career.selectedClubId);
  const conditionById=club?recoverM1V188Condition(condition,club,
    new Map(career.catalog.players.map(p=>[p.id,p]))):null;
  return choice?.schemaVersion===2&&conditionById?{fixture,choice,eligible,conditionById}:null;
}

/** Prepare an extra-stage match using the exact same replay context as
 * its eventual commit. UI callers expose only a played checkpoint. */
export function prepareM2ExtraCompetitionMatch(initial:unknown,regular:unknown,
  stage:unknown,expectedRevision:unknown,managedXI:unknown=undefined,
  manager:unknown=[],coachingChoices:unknown=[],
):M1V188Proposal|null{
  const context=extraContext(initial,regular,stage);
  if(!context.ok||context.extra.revision!==expectedRevision||
      context.extra.revision===context.plan.fixtures.length)return null;
  return prepareForSchedule(context.initial,context,context.schedule,
    manager,managedXI,coachingChoices,3,1,2,context.goalSourceVersion,5);
}

/** One source-replayed game transaction. Accept manager choices, not a
 * submitted score. No browser write occurs here; the caller must commit
 * the resulting stage through a separate CAS and archive contract. */
export function playM2ExtraCompetitionMatch(initial:unknown,regular:unknown,
  stage:unknown,expectedRevision:unknown,managedXI:unknown=undefined,
  manager:unknown=[],coachingChoices:unknown=[],
):M2ExtraCompetitionGate{
  const context=extraContext(initial,regular,stage);
  if(!context.ok)return context;
  if(expectedRevision!==context.extra.revision)
    return {ok:false,error:'STALE_EXTRA_REVISION'};
  if(context.extra.revision===context.plan.fixtures.length)
    return {ok:false,error:'EXTRA_COMPLETE'};
  const proposal=prepareForSchedule(context.initial,context,context.schedule,
    manager,managedXI,coachingChoices,3,1,2,context.goalSourceVersion,5);
  if(!proposal?.ok)return {ok:false,error:proposal?.error??'GENERATOR_REJECTED'};
  const entry=entryFromRequest(proposal.request as unknown as Record<string,unknown>,
    proposal.fixture);
  if(copy(entry,MAX_REQUEST)===null||!verifyEntry(context.initial,entry,proposal.fixture,
      context.journal.revision,context.holds,context.schedule,context.condition,
      context.journal.entries,false)||
      !advanceM1V188Condition(context.initial,context.condition,entry))
    return {ok:false,error:'SOURCE_MISMATCH'};
  const next:M2ExtraCompetitionJournal={...context.extra,
    revision:context.extra.revision+1,entries:[...context.extra.entries,entry]};
  if(JSON.stringify(next).length>MAX_BYTES)return {ok:false,error:'JOURNAL_SIZE_LIMIT'};
  const progress=deriveM2ExtraCompetitionProgress(context.firstPlan,next.entries,
    context.initial.rngState,next.policyVersion);
  return progress?extraResult(progress,next):{ok:false,error:'SOURCE_MISMATCH'};
}
