import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {M1ClubOverview} from './M1ClubOverview.js';
import {m2DefaultBench,m2MatchdayPool} from '../core/m2-matchday-selection.js';
import {M2StaffDelegation,M2StaffDecisionSummary} from './M2StaffDelegation.js';
import {defaultM2Delegation,m2PreviewStaff,type M2DelegationAssignment}
  from '../core/m2-staff-delegation.js';
import {CLUB_SECTION_LABELS,ClubWorkspaceNavigation,focusClubSection,
  type ClubWorkspaceSection} from './ClubWorkspaceNavigation.js';
import './club-workspace.css';
import {deriveM1V188ScorerStandings}
  from '../core/m1-v188-scorers.js';
import {deriveM1V188PrematchBrief,type M1V188RecentResult}
  from '../core/m1-v188-prematch-brief.js';
import {deriveM2OpponentHistory} from '../core/m2-opponent-history.js';
import {deriveM2OpponentSquad} from '../core/m2-opponent-squad.js';
import {M2OpponentSquad} from './M2OpponentSquad.js';
import {M2FixtureDateLabel} from './M2FixtureDateLabel.js';
import {M2ExtraCompetitionStage} from './M2ExtraCompetitionStage.js';
import {applyM2ExtraCompetitionPlacements} from '../core/m2-extra-competition.js';
import {M2_PERSONNEL_PREVIEW_PACK_ID} from '../core/m2-nadir-personnel.js';
import {M1MatchReport} from './M1MatchReport.js';
import {LigaClubLabel} from './LigaClubLabel.js';
import {deriveM1V188Champion} from '../core/m1-v188-championship.js';
import {deriveM1V188CheckpointScore,sameM1V188CheckpointPrefix}
  from '../core/m1-v188-half-time.js';
import {inspectM1V188PauseSubstitutions,
  type M1V188PauseSubstitutionChoice}
  from '../core/m1-v188-pause-substitutions.js';
import {createM1V188PauseDraft,recoverM1V188PauseDraft,
  prepareM1V188PauseContinuation,deriveM1V188PauseTactics}
  from '../core/m1-v188-pause-draft.js';
import {saveM1V188PauseDraft,loadM1V188PauseDraft,
  clearM1V188PauseDraft}
  from '../browser/m1-v188-pause-draft-store.js';
import {inspectM1V188ClubCondition}
  from '../core/m1-v188-condition.js';
import {deriveM1V188RememberedXI} from '../core/m1-v188-manager-defaults.js';
import {sameCanonicalValue} from '../core/canonical-value.js';
import {deriveM2PlayableStandings,deriveM2FinalPodium,deriveM2ExtraCompetitionGroups,
  deriveM2ExtraCompetitionHoldPlan,type M2StandingZone,type M2PlayableStanding}
  from '../core/m2-playable-standings.js';
import {planM1V188NextOwnMatch,resolveM1V188CalendarPolicy}
  from '../core/m1-v188-season-navigation.js';
import type {M1PrematchInput} from '../core/m1-clock.js';
import type {TacticalPlan} from '../core/tactics.js';
import {inspectM1V188FictionalHolds,inspectM1V188LeagueCalendar,prepareM1V188LeagueMatch,inspectM2StaffPrematch,
  inspectM2ExtraCompetition,inspectM2ExtraCompetitionPrematch,type M2ExtraCompetitionGate,
  type M1V188Journal,type M1V188Proposal,type M1V188ManagedXI}
  from '../core/m1-v188-league-source-journal.js';
import type {M1V105Run} from '../core/m1-v105-special-goal-chronology.js';
import {validateLineup} from '../core/validation.js';
import {inspectM1V2FormationFit,m1V2PositionGroup}
  from '../core/m1-v2-formation-fit.js';
import {suggestM1V2FormationXI}
  from '../core/m1-v2-lineup-advisor.js';
import {deriveM2TacticalAdvice,M2_TACTIC_FORMATIONS as FORMATIONS}
  from '../core/m2-tactical-advice.js';
import {deriveM2PauseAdvice} from '../core/m2-pause-advice.js';
import type {InitialCareerSave} from '../core/save.js';
import {CareerStorageError,loadInitialCareer,saveNewInitialCareer}
  from '../browser/initial-career-store.js';
import {createM1V188PersistedLeague,loadM1V188PersistedLeague,
  commitM1V188PersistedLeagueMatch,changeM2PersistedLeagueDelegation,
  loadM1V188PersistedCareer,
  M1V188StorageError}
  from '../browser/m1-v188-league-store.js';

type Ready=Extract<M1V188Proposal,{ok:true}>;
type Good=Extract<M1V105Run,{ok:true}>;
type HalfTimeChange=Readonly<{
  outPlayerId:string;inPlayerId:string;elapsedSeconds:2700;
}>;
const MATCHDAY_RULES={starterCount:11,maxBench:12,maxForeignersOnField:7} as const;
const TACTIC_PRESETS=[
  {id:'defend',label:'Сдерживать',mentality:-1,pressing:30,tempo:30},
  {id:'balanced',label:'Баланс',mentality:0,pressing:50,tempo:50},
  {id:'press',label:'Прессинг и атака',mentality:1,pressing:70,tempo:70},
] as const;
const ZONE_LABELS:Readonly<Record<M2StandingZone,string>>={
  outside:'Вне зоны вылета и стыков',playoff:'Зона стыковых матчей',
  relegation:'Зона прямого вылета',undetermined:'Зона пока не определена',
};
const standingPlace=(row:M2PlayableStanding)=>row.position===row.positionEnd?
  String(row.position):row.position+'–'+row.positionEnd+'*';
const errorText=(error:unknown)=>
  error instanceof Error?error.message:String(error);
const recentFormText=(form:readonly M1V188RecentResult[])=>
  form.length?form.map(row=>row.outcome==='win'?'В':
    row.outcome==='draw'?'Н':'П').join(' · '):'пока нет';

/**
 * First player-facing browser season slice. Uses the existing two-team
 * v188 domain and its independent replay/CAS store; no parallel match engine.
 */
export function M1LeagueSeason({career,disabled,onCareerStored}:{
  readonly career:InitialCareerSave;readonly disabled:boolean;
  readonly onCareerStored:()=>void;
}){
  const [journal,setJournal]=useState<M1V188Journal|null>(null);
  const authority=journal?.delegation??defaultM2Delegation();
  const delegatedLineup=authority.lineup!==null;
  const delegatedTactics=authority.tactics!==null;
  const [workspaceSection,setWorkspaceSection]=useState<ClubWorkspaceSection>('home');
  const pendingSectionFocus=useRef<string|null>(null);
  useLayoutEffect(()=>{
    const target=pendingSectionFocus.current;
    if(target&&focusClubSection(workspaceSection,target))pendingSectionFocus.current=null;
  },[workspaceSection]);
  // New careers start on medical v5 and manager-agency source 3.
  // Medical policy upgrades are monotonic: use the most recently verified
  // fixture. Goal source and calendar stay pinned to the first fixture.
  const prepareSource=(saved:M1V188Journal,manager:unknown=[],
    selection:unknown=undefined,coaching:unknown[]=[])=>
    prepareM1V188LeagueMatch(career,saved,manager,
      undefined,saved.revision===0?
        5:saved.entries.at(-1)?.source.medicalPolicyVersion,
      selection,saved.revision===0?
        3:saved.entries[0]?.source.specialGoalSourceVersion,coaching,
      saved.revision===0?
        2:saved.entries[0]?.source.fixtureCalendarPolicyVersion,
      saved.revision===0?3:saved.disciplinePolicyVersion,
      saved.revision===0?1:saved.opponentTacticsVersion);
  const [preview,setPreview]=useState<Ready|null>(null);
  const [halfTime,setHalfTime]=useState<Ready|null>(null);
  const [pauseMinute,setPauseMinute]=useState(45);
  const [nextPauseMinute,setNextPauseMinute]=useState(60);
  const [inGameChoices,setInGameChoices]=useState<unknown[]>([]);
  const [inGameSubstitutions,setInGameSubstitutions]=
    useState<M1V188PauseSubstitutionChoice[]>([]);
  const [pauseSubEnabled,setPauseSubEnabled]=useState(false);
  const [pauseOutId,setPauseOutId]=useState('');
  const [pauseInId,setPauseInId]=useState('');
  const [busy,setBusy]=useState(false);
  const [advancing,setAdvancing]=useState(false);
  const [managerSetup,setManagerSetup]=useState<Ready|null>(null);
  const [xiSetup,setXiSetup]=useState<Ready|null>(null);
  const [starterIds,setStarterIds]=useState<string[]>([]);
  const [benchIds,setBenchIds]=useState<string[]|null>(null);
  const [staffReview,setStaffReview]=useState<Readonly<{
    revision:number;assignmentRevision:number;fixtureId:string;
    manual:M1V188ManagedXI;choice:M1V188ManagedXI;
  }>|null>(null);
  const [forceAutoXI,setForceAutoXI]=useState(false);
  const [matchInspectId,setMatchInspectId]=useState('');
  const [extraReportId,setExtraReportId]=useState('');
  const [calendarReportId,setCalendarReportId]=useState('');
  const leagueReportRef=useRef<HTMLElement>(null);
  const [calendarRound,setCalendarRound]=useState<number|null>(null);
  const [xiFormation,setXiFormation]=useState('4-2-3-1');
  const [xiFilter,setXiFilter]=useState('all');
  const [xiMentality,setXiMentality]=useState(0);
  const [xiPressing,setXiPressing]=useState(50);
  const [xiTempo,setXiTempo]=useState(50);
  const [xiCompactness,setXiCompactness]=useState(50);
  const [xiDefensiveLine,setXiDefensiveLine]=useState(50);
  const [xiPassingRisk,setXiPassingRisk]=useState(50);
  const [coachEnabled,setCoachEnabled]=useState(false);
  const [coachMinute,setCoachMinute]=useState(45);
  const [coachFormation,setCoachFormation]=useState('4-2-3-1');
  const [coachMentality,setCoachMentality]=useState(0);
  const [coachPressing,setCoachPressing]=useState(50);
  const [coachTempo,setCoachTempo]=useState(50);
  const [coachCompactness,setCoachCompactness]=useState(50);
  const [coachDefensiveLine,setCoachDefensiveLine]=useState(50);
  const [coachPassingRisk,setCoachPassingRisk]=useState(50);
  const [focusEnabled,setFocusEnabled]=useState(false);
  const [focusId,setFocusId]=useState('');
  const [focusMode,setFocusMode]=useState('attack');
  const [outId,setOutId]=useState('');
  const [inId,setInId]=useState('');
  const mounted=useRef(false);
  const stopRequested=useRef(false);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;stopRequested.current=true;};
  },[]);
  const [status,setStatus]=useState(
    'Нажмите «Начать или продолжить сезон». Начальная карьера сохранится автоматически.');
  // Journals loaded from IndexedDB have already passed source replay.
  // Recomputing that full replay on each UI commit would be quadratic.
  // A recovered first-fixture pause may predate the current calendar.
  const pendingCalendar=halfTime?halfTime.request.fixtureCalendarPolicyVersion:
    preview?preview.request.fixtureCalendarPolicyVersion:2;
  const activeDiscipline=(halfTime??preview)?
    (halfTime??preview)?.request.disciplinePolicyVersion:
    journal?.revision===0?3:journal?.disciplinePolicyVersion;
  const activeOpponentTactics=(halfTime??preview)?
    (halfTime??preview)?.request.opponentTacticsVersion:
    journal?.revision===0?1:journal?.opponentTacticsVersion;
  const calendarVersion=resolveM1V188CalendarPolicy(journal,pendingCalendar);
  const calendar=useMemo(()=>inspectM1V188LeagueCalendar(
    career,undefined,calendarVersion),[career,calendarVersion]);
  const fixtures=useMemo(()=>calendar.ok?calendar.fixtures:[],[calendar]);
  const fixtureDates=useMemo(()=>new Map((calendar.ok?calendar.fictionalDates??[]:[])
    .map(row=>[row.fixtureId,row])),[calendar]);
  const postponed=new Set(calendar.ok?
    calendar.internalFictionalPostponements:[]);
  const clubs=useMemo(()=>new Map(
    career.catalog.clubs.map(club=>[club.id,club.displayName])),[career]);
  const regularTable=useMemo(()=>journal?
    deriveM2PlayableStandings(career,fixtures,journal):null,
  [career,fixtures,journal]);
  const extraGroups=journal?.revision===240?deriveM2ExtraCompetitionGroups(regularTable):null;
  const needsExtra=Boolean(extraGroups?.length);
  const [extraState,setExtraState]=useState<Readonly<{
    regular:M1V188Journal;gate:M2ExtraCompetitionGate|null;error?:string;
  }>|null>(null);
  const [extraReload,setExtraReload]=useState(0);
  const extraGate=extraState?.regular===journal?extraState.gate:null;
  const extraError=extraState?.regular===journal?extraState.error:undefined;
  useEffect(()=>{
    if(!journal||journal.revision!==240||!needsExtra)return;
    let active=true;
    void loadM1V188PersistedCareer(career.careerId).then(saved=>{
      if(!active)return;
      if(!sameCanonicalValue(saved.journal,journal)){
        setExtraState({regular:journal,gate:null,error:'Основной журнал изменился. Откройте сезон заново.'});
        return;
      }
      setExtraState({regular:journal,gate:inspectM2ExtraCompetition(career,journal,saved.extra)});
    }).catch(error=>{
      if(active)setExtraState({regular:journal,gate:null,error:errorText(error)});
    });
    return ()=>{active=false;};
  },[career,journal,needsExtra,extraReload]);
  const table=useMemo(()=>extraGate?.ok&&extraGate.placements!==null?
    applyM2ExtraCompetitionPlacements(regularTable,extraGate.placements):regularTable,
  [regularTable,extraGate]);
  const pendingExtra=journal?.revision===240?deriveM2ExtraCompetitionGroups(table):null;
  const podium=journal?.revision===240?deriveM2FinalPodium(table):null;
  const ownExtra=extraGroups?.some(group=>group.clubIds.includes(career.selectedClubId))??false;
  const extraNext=extraGate?.ok?extraGate.plan.fixtures[extraGate.journal.revision]:undefined;
  const ownExtraNext=extraGate?.ok?extraGate.plan.fixtures.slice(extraGate.journal.revision)
    .find(f=>f.homeClubId===career.selectedClubId||f.awayClubId===career.selectedClubId):undefined;
  const extraPrematch=useMemo(()=>journal&&extraGate?.ok&&extraNext&&
    extraNext.id===ownExtraNext?.id?inspectM2ExtraCompetitionPrematch(career,journal,extraGate.journal):null,
  [career,journal,extraGate,extraNext,ownExtraNext]);
  const extraUnresolved=Boolean(pendingExtra?.length);
  const extraStatus=extraError||extraGate&&!extraGate.ok?'Дополнительный этап не подтверждён':
    extraNext?'Следующий дополнительный матч':
    extraGate?.ok?'Требуется новое решение организатора':'Проверяется дополнительный этап';
  const scorers=useMemo(()=>journal?
    deriveM1V188ScorerStandings(career,fixtures,journal.entries):null,
  [career,fixtures,journal]);
  const champion=useMemo(()=>{
    if(!journal||!table)return null;
    const guaranteed=deriveM1V188Champion(career,journal);
    if(guaranteed&&!guaranteed.provisionalTieBreak)
      return {...guaranteed,ruleTieBreak:false};
    const first=table[0];
    return journal.revision===240&&first&&!first.unresolved?
      {clubId:first.clubId,clinchedRound:30,remainingRounds:0,
        seasonComplete:true,points:first.points,ruleTieBreak:true}:null;
  },[career,journal,table]);
  const saved=useMemo(()=>new Map(
    (journal?.entries??[]).map(entry=>[entry.fixtureId,entry])),
  [journal]);
  // The loaded v188 journal is already source-validated by its store.
  // Readiness is a fictional per-fixture workload estimate, not medical
  // clearance and never a mutation of a persisted player attribute.
  const availabilityInspection=useMemo(()=>journal?
    inspectM1V188FictionalHolds(career,journal):null,[career,journal]);
  const extraHoldPlan=ownExtra?
    deriveM2ExtraCompetitionHoldPlan(availabilityInspection,career.selectedClubId):null;
  const ownCautionTallies=availabilityInspection?.ok&&
    availabilityInspection.journalRevision===journal?.revision?
    availabilityInspection.cautionTallies:undefined;
  const ownCautionById=new Map((ownCautionTallies??[]).filter(row=>
    row.clubId===career.selectedClubId).map(row=>[row.playerId,row]));
  const readiness=useMemo(()=>journal?
    inspectM1V188ClubCondition(career,journal.entries,
      career.selectedClubId):null,[career,journal]);
  const readinessById=new Map((readiness?.players??[]).map(
    player=>[player.playerId,player.condition]));
  const navigation=useMemo(()=>journal?
    planM1V188NextOwnMatch(career,journal,2):null,[career,journal]);
  const ownReports=fixtures.filter(f=>
    f.homeClubId===career.selectedClubId||
    f.awayClubId===career.selectedClubId).flatMap(f=>{
      const entry=saved.get(f.id);return entry?[{fixture:f,entry}]:[];
    });
  const selectedReport=ownReports.find(row=>
    row.fixture.id===matchInspectId)??ownReports.at(-1);
  const playerNames=useMemo(()=>new Map(
    career.catalog.players.map(player=>[player.id,player.displayName])),[career]);
  const playersById=useMemo(()=>new Map(
    career.catalog.players.map(player=>[player.id,player])),[career]);
  const next=journal?fixtures[journal.revision]:null;
  const ownNext=journal?fixtures.slice(journal.revision).find(f=>
    f.homeClubId===career.selectedClubId||
    f.awayClubId===career.selectedClubId):null;
  // Keep the scorecard focused on the club the manager actually controls.
  // The final committed league fixture may belong to two other teams.
  const lastOwnPlayed=ownReports.at(-1);
  const opponentId=ownNext?ownNext.homeClubId===career.selectedClubId?
    ownNext.awayClubId:ownNext.homeClubId:null;
  const prematchBrief=journal&&opponentId?
    deriveM1V188PrematchBrief(
      fixtures,journal.entries,career.selectedClubId,opponentId):null;
  const opponentHistory=useMemo(()=>journal&&opponentId?
    deriveM2OpponentHistory(fixtures,journal.entries,opponentId):null,
  [fixtures,journal,opponentId]);
  const ownStanding=table?.find(row=>row.clubId===career.selectedClubId);
  const opponentStanding=table?.find(row=>row.clubId===opponentId);
  const opponentScorers=scorers?.rows.filter(row=>row.clubId===opponentId)
    .slice(0,5)??null;
  const opponentHeldIds=availabilityInspection?.ok&&
    availabilityInspection.journalRevision===journal?.revision?
      new Set(availabilityInspection.holds.filter(hold=>
        hold.clubId===opponentId&&hold.remainingOwnFixtures!==0)
        .map(hold=>hold.playerId)):null;
  const opponentSquad=opponentId&&next&&
    (next.homeClubId===career.selectedClubId||next.awayClubId===career.selectedClubId)?
    deriveM2OpponentSquad(career.catalog,opponentId,opponentHeldIds,scorers?.rows??null):null;
  const currentRound=next?.round??30;
  const visibleRound=calendarRound??currentRound;
  const roundFixtures=journal?fixtures.filter(f=>f.round===visibleRound):[];
  const completedInRound=roundFixtures.filter(f=>saved.has(f.id)).length;
  const selectedLeagueFixture=roundFixtures.find(f=>f.id===calendarReportId);
  const selectedLeagueEntry=selectedLeagueFixture?
    saved.get(selectedLeagueFixture.id):null;
  useEffect(()=>{
    if(calendarReportId)leagueReportRef.current?.focus();
  },[calendarReportId]);
  const previewResult=preview?.request.result as Good|undefined;
  const ownNextNow=Boolean(next&&(
    next.homeClubId===career.selectedClubId||
    next.awayClubId===career.selectedClubId));
  // Halftime choices must come from the actual source replay, not the
  // original XI/bench: a starter may have been sent off or withdrawn
  // before minute 45, and an incoming player may breach the foreigner cap.
  // This inspector is advisory only; calculate()/CAS still reverify.
  const managerHalfTimeOptions=managerSetup?
    inspectM1V188PauseSubstitutions(
      managerSetup,career.selectedClubId,2700):null;
  const managerHalfTimePairs=(managerHalfTimeOptions?.pairs??[])
    .filter(pair=>
      playersById.get(pair.outPlayerId)?.primaryPosition!=='GK'&&
      playersById.get(pair.inPlayerId)?.primaryPosition!=='GK');
  const outOptions=[...new Set(
    managerHalfTimePairs.map(pair=>pair.outPlayerId))];
  const actualOut=outOptions.includes(outId)?outId:outOptions[0]??'';
  const inOptions=managerHalfTimePairs
    .filter(pair=>pair.outPlayerId===actualOut)
    .map(pair=>pair.inPlayerId);
  const actualIn=inOptions.includes(inId)?inId:inOptions[0]??'';
  const xiPrematch=xiSetup?.request.prematch as M1PrematchInput|undefined;
  const xiBase=xiPrematch?(
    xiPrematch.fixture.homeClubId===career.selectedClubId?
      xiPrematch.homeLineup:xiPrematch.awayLineup):null;
  function matchdayPool(input:M1PrematchInput):readonly string[]{
    const club=career.catalog.clubs.find(c=>c.id===career.selectedClubId);
    if(!club||input.fixture.homeClubId!==club.id&&input.fixture.awayClubId!==club.id)return [];
    const lineup=input.fixture.homeClubId===club.id?input.homeLineup:input.awayLineup;
    if(!availabilityInspection?.ok||availabilityInspection.journalRevision!==journal?.revision)
      return [...lineup.starters,...lineup.bench];
    const blocked=new Set(availabilityInspection.holds.filter(hold=>
      hold.clubId===club.id&&hold.remainingOwnFixtures!==0).map(hold=>hold.playerId));
    return m2MatchdayPool(club,lineup,blocked);
  }
  const xiAvailable=xiPrematch?matchdayPool(xiPrematch):[];
  const xiBench=benchIds===null?m2DefaultBench(xiAvailable,starterIds):
    benchIds.filter(id=>xiAvailable.includes(id)&&!starterIds.includes(id));
  const xiBaseTactics=xiPrematch?(
    xiPrematch.fixture.homeClubId===career.selectedClubId?
      xiPrematch.homeTactics:xiPrematch.awayTactics):null;
  const xiChoice:M1V188ManagedXI|undefined=xiSetup&&xiBaseTactics?{
    schemaVersion:2,clubId:career.selectedClubId,starters:starterIds,bench:xiBench,
    tactics:{...xiBaseTactics,schemaVersion:2 as const,formation:xiFormation,
      mentality:xiMentality,pressing:xiPressing,tempo:xiTempo,
      compactness:xiCompactness,defensiveLine:xiDefensiveLine,
      passingRisk:xiPassingRisk},
  }:undefined;
  const reviewedStaff=staffReview&&journal&&xiChoice&&
    staffReview.revision===journal.revision&&
    staffReview.assignmentRevision===authority.revision&&
    staffReview.fixtureId===next?.id&&
    sameCanonicalValue(staffReview.manual,xiChoice)?staffReview.choice:null;
  const xiPlayers=new Set(starterIds);
  const xiVisible=xiAvailable.filter(id=>{
    if(xiFilter==='all')return true;
    if(xiFilter==='selected')return xiPlayers.has(id);
    if(xiFilter==='foreign')return playersById.get(id)?.foreignerForCompetition===true;
    const position=playersById.get(id)?.primaryPosition;
    if(!position)return false;
    if(xiFilter==='GK')return position==='GK';
    const group=m1V2PositionGroup(position);
    if(xiFilter==='DEF')return group==='defenders';
    if(xiFilter==='MID')return group==='holding'||group==='midfield';
    return xiFilter==='ATT'&&
      (group==='advanced'||group==='strikers');
  });
  const halfTimeInput=halfTime?.request.prematch as
    M1PrematchInput|undefined;
  const halfTimeOwn=halfTimeInput?(
    halfTimeInput.fixture.homeClubId===career.selectedClubId?
      halfTimeInput.homeLineup:halfTimeInput.awayLineup):null;
  const halfTimeTactics=halfTime?deriveM1V188PauseTactics(
    halfTime,career.selectedClubId,pauseMinute):null;
  const pauseSubOptions=halfTime?inspectM1V188PauseSubstitutions(
    halfTime,career.selectedClubId,pauseMinute*60):null;
  const pauseOutOptions=[...new Set((pauseSubOptions?.pairs??[])
    .map(pair=>pair.outPlayerId))];
  const actualPauseOut=pauseOutOptions.includes(pauseOutId)?
    pauseOutId:pauseOutOptions[0]??'';
  const pauseInOptions=(pauseSubOptions?.pairs??[])
    .filter(pair=>pair.outPlayerId===actualPauseOut)
    .map(pair=>pair.inPlayerId);
  const actualPauseIn=pauseInOptions.includes(pauseInId)?
    pauseInId:pauseInOptions[0]??'';
  const pauseSnapshot=halfTime?.clock.snapshots.filter(
    snapshot=>snapshot.runningSeconds<=pauseMinute*60).at(-1);
  const physicallyPresent=pauseSnapshot?(halfTimeInput?.fixture.homeClubId===career.selectedClubId?
    pauseSnapshot.homePresent:pauseSnapshot.awayPresent):halfTimeOwn?.starters;
  const focusCandidates=(halfTimeOwn?.starters??reviewedStaff?.starters??
    (delegatedLineup?[]:starterIds)).filter(id=>
    playersById.get(id)?.primaryPosition!=='GK'&&
    (!halfTime||Boolean(physicallyPresent?.includes(id))&&
      (!pauseSubEnabled||id!==actualPauseOut)));
  const actualFocusId=focusCandidates.includes(focusId)?
    focusId:focusCandidates[0]??'';
  const coachedPlan=halfTimeTactics??reviewedStaff?.tactics??xiChoice?.tactics;
  const coachingChoices=coachEnabled&&coachedPlan?[{
    kind:'team-tactics',elapsedSeconds:(halfTime?pauseMinute:coachMinute)*60,
    plan:{...coachedPlan,schemaVersion:2 as const,
      formation:coachFormation,mentality:coachMentality,
      pressing:coachPressing,tempo:coachTempo,
      compactness:coachCompactness,defensiveLine:coachDefensiveLine,
      passingRisk:coachPassingRisk},
  },...(focusEnabled&&actualFocusId?[{
    kind:'player-focus',elapsedSeconds:(halfTime?pauseMinute:coachMinute)*60,
    playerId:actualFocusId,focus:focusMode,
  }]:[])]:[];
  const remainingPauseOrders=Math.max(0,8-inGameChoices.length);
  const validPauseOrders=coachingChoices.length<=remainingPauseOrders;
  const halfTimeScore=halfTime&&halfTimeInput?
    deriveM1V188CheckpointScore(halfTimeInput,
      halfTime.request.result as Good,pauseMinute*60):null;
  const adaptationSkill=career.managerProfile?.skills.inGameAdaptation;
  const pauseAdvice=halfTimeScore&&halfTimeInput&&adaptationSkill!==undefined?
    deriveM2PauseAdvice(halfTimeScore,
      halfTimeInput.fixture.homeClubId===career.selectedClubId,adaptationSkill):null;
  function resetPauseEditor(tactics:TacticalPlan|null,minute:number):void{
    setCoachMinute(minute);setCoachEnabled(false);setFocusEnabled(false);
    setPauseSubEnabled(false);setPauseOutId('');setPauseInId('');
    if(!tactics)return;
    setCoachFormation(tactics.formation);setCoachMentality(tactics.mentality);
    setCoachPressing(tactics.pressing);setCoachTempo(tactics.tempo);
    setCoachCompactness(tactics.compactness);
    setCoachDefensiveLine(tactics.defensiveLine);setCoachPassingRisk(tactics.passingRisk);
  }
  function applyPauseAdvice():void{
    if(!halfTime||!pauseAdvice||busy||disabled||remainingPauseOrders===0)return;
    setCoachEnabled(true);setCoachMentality(pauseAdvice.mentality);
    setCoachPressing(pauseAdvice.pressing);setCoachTempo(pauseAdvice.tempo);
  }
  // A read-only pitch preview. The tactical formation is persisted in v188,
  // while individual player-to-slot assignments are not yet modelled.
  const boardGoalkeeper=starterIds.find(id=>
    playersById.get(id)?.primaryPosition==='GK')??null;
  const groupRank={defenders:0,holding:1,midfield:2,
    advanced:3,strikers:4};
  const boardRank=(id:string)=>{
    const pos=playersById.get(id)?.primaryPosition;
    const group=pos?m1V2PositionGroup(pos):null;
    return group===null?5:groupRank[group];
  };
  const boardOutfield=starterIds.filter(id=>
    playersById.get(id)?.primaryPosition!=='GK').sort(
      (a,b)=>boardRank(a)-boardRank(b));
  let boardOffset=0;
  const boardLines=xiFormation.split('-').map(part=>{
    const size=Number(part);
    const line=Array.from({length:size},(_,index)=>
      boardOutfield[boardOffset+index]??null);
    boardOffset+=size;
    return line;
  });
  const xiClub=career.catalog.clubs.find(c=>c.id===career.selectedClubId);
  const xiErrors=xiBase&&xiClub?validateLineup({
    clubId:career.selectedClubId,starters:starterIds,
    bench:xiBench,
  },xiClub,playersById,MATCHDAY_RULES):[];
  const xiLegal=!xiSetup||xiErrors.length===0;
  const xiGoalkeepers=starterIds.filter(id=>playersById.get(id)?.primaryPosition==='GK').length;
  const xiForeigners=starterIds.filter(id=>playersById.get(id)?.foreignerForCompetition).length;
  const xiMessages=[...new Set(xiErrors.map(error=>{
    switch(error.code){
      case 'STARTER_COUNT':return 'Выберите ровно '+MATCHDAY_RULES.starterCount+' стартовых игроков.';
      case 'GOALKEEPER_COUNT':return 'В стартовом составе должен быть ровно один вратарь.';
      case 'FOREIGN_LIMIT':return 'Уберите лишних легионеров из стартового состава (максимум '+MATCHDAY_RULES.maxForeignersOnField+').';
      case 'BENCH_TOO_LARGE':return 'Сократите скамейку до '+MATCHDAY_RULES.maxBench+' игроков.';
      case 'DUPLICATE_LINEUP':return 'Один футболист не может быть указан дважды.';
      case 'INELIGIBLE_PLAYER':return 'Проверьте принадлежность игроков клубу.';
      default:return 'Не удалось подтвердить ограничения заявки. Обновите сохранение.';
    }
  }))];
  const xiFit=xiSetup&&starterIds.length===11?
    inspectM1V2FormationFit(xiFormation,starterIds,playersById):null;
  const tacticalSkill=career.managerProfile?.skills.tacticalKnowledge;
  const tacticalAdvice=xiChoice&&xiLegal&&prematchBrief&&ownNextNow&&
    !delegatedLineup&&!delegatedTactics&&tacticalSkill!==undefined?
    deriveM2TacticalAdvice(xiChoice.tactics,starterIds,playersById,
      readinessById,prematchBrief,tacticalSkill):null;
  function applyTacticalAdvice():void{
    if(!tacticalAdvice||busy||disabled||preview||halfTime||
        delegatedLineup||delegatedTactics)return;
    const plan=tacticalAdvice.plan;
    setXiFormation(plan.formation);setXiMentality(plan.mentality);
    setXiPressing(plan.pressing);setXiTempo(plan.tempo);
    setXiCompactness(plan.compactness);
    setXiDefensiveLine(plan.defensiveLine);setXiPassingRisk(plan.passingRisk);
    setManagerSetup(null);
    setStatus('Применён тактический совет. Состав не изменён; проверьте установки.');
  }

  async function connect():Promise<void>{
    if(busy||disabled)return;
    setBusy(true);setPreview(null);setHalfTime(null);
    pendingSectionFocus.current=null;setWorkspaceSection('home');
    setInGameChoices([]);setInGameSubstitutions([]);
    setPauseSubEnabled(false);setManagerSetup(null);
    setXiSetup(null);setStarterIds([]);
    setCoachEnabled(false);setFocusEnabled(false);
    setForceAutoXI(false);setMatchInspectId('');
    setCalendarReportId('');setCalendarRound(null);
    try{
      let stored:InitialCareerSave;
      try{stored=await loadInitialCareer(career.careerId);}
      catch(error){
        if(!(error instanceof CareerStorageError)||
            error.code!=='NOT_FOUND')throw error;
        // An unsaved new or imported career must be persisted before starting.
        // Add-only storage protects existing careers even across multiple tabs.
        try{await saveNewInitialCareer(career);}
        catch(saveError){
          if(!(saveError instanceof CareerStorageError)||
              saveError.code!=='DUPLICATE')throw saveError;
        }
        stored=await loadInitialCareer(career.careerId);
        onCareerStored();
      }
      if(!sameCanonicalValue(stored,career)){
        setJournal(null);
        setStatus('Начальная карьера в браузере отличается от выбранной. '+
          'Восстановите сохранение, чтобы не смешивать два сезона.');
        return;
      }
      let loaded:M1V188Journal;
      try{loaded=await loadM1V188PersistedLeague(career.careerId);}
      catch(error){
        if(!(error instanceof M1V188StorageError)||
            error.code!=='NOT_FOUND')throw error;
        try{loaded=await createM1V188PersistedLeague(career.careerId);}
        catch(created){
          if(!(created instanceof M1V188StorageError)||
              created.code!=='ALREADY_EXISTS')throw created;
          loaded=await loadM1V188PersistedLeague(career.careerId);
        }
      }
      setJournal(loaded);
      // An untrusted pause is NOT a journal entry. It can only restore
      // an exact replayed event prefix at the current journal revision.
      let savedDraft:unknown=null;
      try{savedDraft=await loadM1V188PauseDraft(career.careerId);}
      catch(error){
        setStatus('Сезон проверен; черновик паузы недоступен: '+
          errorText(error));
      }
      const resumed=savedDraft===null?null:
        recoverM1V188PauseDraft(career,loaded,savedDraft);
      if(resumed){
        const {draft,proposal}=resumed;
        setHalfTime(proposal);setPauseMinute(draft.pauseMinute);
        setWorkspaceSection('match');
        setNextPauseMinute(Math.min(85,draft.pauseMinute+15));
        setInGameChoices([...draft.coachingChoices]);
        setInGameSubstitutions(
          [...draft.substitutions] as M1V188PauseSubstitutionChoice[]);
        resetPauseEditor(deriveM1V188PauseTactics(
          proposal,career.selectedClubId,draft.pauseMinute),draft.pauseMinute);
        setStatus('Восстановлена пауза матча · '+draft.pauseMinute+
          '-я минута. Уже сыгранные события проверены и неизменны.');
        return;
      }
      if(savedDraft!==null){
        // A stale, invalid or previously committed draft is nonauthoritative.
        // Cleanup failure must not interfere with a verified league journal.
        try{await clearM1V188PauseDraft(career.careerId,loaded.revision,85,
          loaded.delegation?.revision??0);}
        catch{/* Source journal remains authoritative. */}
      }
      setStatus('Сезон проверен и загружен. Сыграно матчей: '+
        loaded.revision+' из 240.'+(savedDraft!==null?
          ' Незавершённый расчёт устарел или не прошёл проверку; сохранённые матчи не изменены.':''));
      await advanceOpponents(loaded);
    }catch(error){
      setJournal(null);
      setStatus('Не удалось открыть сезон: '+errorText(error)+
        '. Уже сохранённые данные не изменены.');
    }finally{setBusy(false);}
  }

  async function assignStaff(assignment:M2DelegationAssignment):Promise<void>{
    if(busy||disabled||advancing||!journal||preview||halfTime||
        journal.revision===240&&(!extraGate?.ok||extraGate.journal.revision!==0))return;
    setBusy(true);setStatus('Сохраняются назначения тренерского штаба.');
    try{
      const updated=await changeM2PersistedLeagueDelegation(
        career.careerId,journal.revision,authority.revision,assignment);
      setJournal(updated);
      setXiSetup(null);setStarterIds([]);setManagerSetup(null);
      setCoachEnabled(false);setFocusEnabled(false);setForceAutoXI(false);
      setStatus('Обязанности сохранены. Новые назначения действуют со следующего матча.');
    }catch(error){
      try{
        const reloaded=await loadM1V188PersistedLeague(career.careerId);
        setJournal(reloaded);setXiSetup(null);setManagerSetup(null);
        setStatus('Назначение не подтверждено: '+errorText(error)+
          '. Показано актуальное сохранение.');
      }catch(reloadError){
        setJournal(null);setStatus('Назначение не подтверждено: '+
          errorText(error)+'. Проверка сохранения: '+errorText(reloadError));
      }
    }finally{setBusy(false);}
  }

  function calculate(changes:readonly HalfTimeChange[]=[]):void{
    if(busy||disabled||!journal||preview||halfTime||!xiLegal)return;
    try{
      const base=prepareSource(journal,changes,undefined,coachingChoices);
      const remembered=!xiChoice&&!forceAutoXI&&base?.ok?
        deriveM1V188RememberedXI(
          career,journal,base.request.prematch as M1PrematchInput,
          matchdayPool(base.request.prematch as M1PrematchInput)):null;
      const prepared=xiChoice||remembered?
        prepareSource(journal,changes,xiChoice??remembered,
          coachingChoices):base;
      if(prepared===null){
        setStatus('Сезон завершён. Все 240 матчей уже сохранены.');
      }else if(!prepared.ok){
        setStatus('Матч пока невозможно провести: '+prepared.error+
          (prepared.stage?' ['+prepared.stage+
            (prepared.cause?':'+prepared.cause:'')+']':''));
      }else{
        setPreview(prepared);
        setStatus('Результат рассчитан. Подтвердите запись или отмените просмотр.');
      }
    }catch(error){
      setStatus('Не удалось рассчитать матч: '+errorText(error));
    }
  }

  async function startHalfTime():Promise<void>{
    if(busy||disabled||!journal||preview||halfTime||
        !ownNextNow||!xiLegal)return;
    setBusy(true);
    try{
      const base=prepareSource(journal);
      const remembered=!xiChoice&&!forceAutoXI&&base?.ok?
        deriveM1V188RememberedXI(career,journal,
          base.request.prematch as M1PrematchInput,
          matchdayPool(base.request.prematch as M1PrematchInput)):null;
      const prepared=xiChoice||remembered?
        prepareSource(journal,[],xiChoice??remembered):base;
      if(!prepared?.ok){
        setStatus('Первый тайм не рассчитан: '+
          (prepared?.error??'SEASON_COMPLETE'));
        return;
      }
      const draft=createM1V188PauseDraft(prepared,pauseMinute);
      if(!draft){
        setStatus('Первый тайм не рассчитан: неверная игровая пауза.');
        return;
      }
      // Do not reveal a pause as resumable until its source prefix is durable.
      await saveM1V188PauseDraft(draft);
      resetPauseEditor(deriveM1V188PauseTactics(
        prepared,career.selectedClubId,pauseMinute),pauseMinute);
      setHalfTime(prepared);setInGameChoices([]);
      setInGameSubstitutions([]);
      setNextPauseMinute(Math.min(85,pauseMinute+15));
      setManagerSetup(null);
      setStatus('Матч рассчитан до выбранной паузы. '+
        'Выберите указания на оставшуюся часть игры.');
    }catch(error){
      setStatus('Первый тайм не рассчитан: '+errorText(error));
    }finally{setBusy(false);}
  }
  async function finishHalfTime(nextMinute:number|null):Promise<void>{
    if(busy||disabled||!journal||!halfTime||!halfTimeInput)return;
    if(!validPauseOrders){
      setStatus('Превышен лимит указаний на матч. Сохранение не изменено.');
      return;
    }
    if(nextMinute!==null&&(nextMinute<=pauseMinute||nextMinute>85||
        nextMinute%5!==0)){
      setStatus('Следующая пауза должна быть позже текущей и кратна 5 минутам.');
      return;
    }
    setBusy(true);
    try{
      const choices=[...inGameChoices,...coachingChoices];
      if(pauseSubEnabled&&(!pauseSubOptions?.canSubstitute||
          !actualPauseOut||!actualPauseIn||
          !pauseSubOptions.pairs.some(p=>
            p.outPlayerId===actualPauseOut&&
            p.inPlayerId===actualPauseIn))){
        setStatus('Замена не разрешена на этой остановке. '+
          'Сохранение не изменено.');
        return;
      }
      const changes:M1V188PauseSubstitutionChoice[]=[
        ...inGameSubstitutions,
        ...(pauseSubEnabled?[{outPlayerId:actualPauseOut,
          inPlayerId:actualPauseIn,elapsedSeconds:pauseMinute*60}]:[]),
      ];
      const prepared=prepareM1V188PauseContinuation(
        career,journal,halfTime,changes,choices);
      if(!prepared?.ok){
        setStatus('Продолжение матча отклонено: '+
          (prepared?.error??'SEASON_COMPLETE'));
        return;
      }
      if(prepared.request.expectedRevision!==
          halfTime.request.expectedRevision||
          !sameCanonicalValue(prepared.request.prematch,
            halfTime.request.prematch)||
          !sameM1V188CheckpointPrefix(
            halfTime.request.result as Good,
            prepared.request.result as Good,pauseMinute*60)){
        setStatus('Продолжение запрещено: уже сыгранные события '+
          'отличаются от проверенного источника.');
        return;
      }
      if(nextMinute!==null){
        const draft=createM1V188PauseDraft(
          prepared,nextMinute,changes,choices);
        if(!draft){
          setStatus('Не удалось подготовить проверяемую игровую паузу.');
          return;
        }
        await saveM1V188PauseDraft(draft);
        setInGameChoices(choices);setInGameSubstitutions(changes);
        setHalfTime(prepared);
        setPauseMinute(nextMinute);
        setNextPauseMinute(Math.min(85,nextMinute+15));
        resetPauseEditor(deriveM1V188PauseTactics(
          prepared,career.selectedClubId,nextMinute),nextMinute);
        setStatus('Игра продолжена до '+nextMinute+'-й минуты. '+
          'Предыдущие события не изменены. Можно дать новый приказ.');
      }else{
        setInGameChoices([]);setInGameSubstitutions([]);
        setPauseSubEnabled(false);setHalfTime(null);setPreview(prepared);
        setStatus('Матч завершён без изменения сыгранного отрезка. '+
          'Проверьте результат перед сохранением.');
      }
    }catch(error){
      setStatus('Не удалось продолжить матч: '+errorText(error));
    }finally{setBusy(false);}
  }
  async function cancelPausedMatch():Promise<void>{
    if(busy||disabled||!journal||!halfTime)return;
    setBusy(true);
    try{
      await clearM1V188PauseDraft(career.careerId,
        journal.revision,pauseMinute,halfTime.request.managedXI?.authority?.revision??0);
      setHalfTime(null);setInGameChoices([]);
      setInGameSubstitutions([]);setPauseSubEnabled(false);
      setCoachEnabled(false);setFocusEnabled(false);
      setStatus('Перерыв отменён. Сохранение не изменено.');
    }catch(error){
      setStatus('Не удалось удалить черновик паузы: '+
        errorText(error)+'. Текущий матч не изменён.');
    }finally{setBusy(false);}
  }
  async function commit():Promise<void>{
    if(busy||disabled||!journal||!preview)return;
    const expected=journal.revision;
    const request=preview.request;
    setBusy(true);setPreview(null);setInGameChoices([]);
    setInGameSubstitutions([]);setPauseSubEnabled(false);
    try{
      const updated=await commitM1V188PersistedLeagueMatch(
        career.careerId,expected,request);
      setJournal(updated);
      setManagerSetup(null);setXiSetup(null);setStarterIds([]);
      setCoachEnabled(false);setFocusEnabled(false);
      setForceAutoXI(false);
      setStatus('Матч №'+updated.revision+
        ' записан в браузер. Результат и таблица обновлены.');
      try{await clearM1V188PauseDraft(career.careerId,expected,85,
        request.managedXI?.authority?.revision??0);}
      catch{/* A stale pause cannot survive revision-bound replay. */}
      await advanceOpponents(updated);
    }catch(error){
      try{
        const reloaded=await loadM1V188PersistedLeague(career.careerId);
        setJournal(reloaded);
        setStatus('Запись не подтверждена: '+errorText(error)+
          '. Показано актуальное сохранение, без перезаписи.');
      }catch(reloadError){
        setJournal(null);
        setStatus('Запись не подтверждена: '+errorText(error)+
          '. Проверка сохранения не удалась: '+errorText(reloadError));
      }
    }finally{setBusy(false);}
  }

  function configureXI():void{
    if(busy||disabled||!journal||!ownNextNow||preview||halfTime)return;
    const prepared=prepareSource(journal);
    if(!prepared?.ok){
      setStatus('Не удалось открыть состав: '+
        (prepared?.error??'SEASON_COMPLETE'));
      return;
    }
    const prematch=prepared.request.prematch as M1PrematchInput;
    const own=prematch.fixture.homeClubId===career.selectedClubId?
      prematch.homeLineup:prematch.awayLineup;
    const remembered=!forceAutoXI?
      deriveM1V188RememberedXI(career,journal,prematch,matchdayPool(prematch)):null;
    setXiSetup(prepared);
    setStarterIds([...(delegatedLineup?own.starters:
      remembered?.starters??own.starters)]);
    setBenchIds(!delegatedLineup&&remembered?.schemaVersion===2?
      [...remembered.bench]:null);
    const tactics=(!delegatedTactics?remembered?.tactics:undefined)??(
      prematch.fixture.homeClubId===career.selectedClubId?
        prematch.homeTactics:prematch.awayTactics);
    setXiFormation(tactics.formation);
    setXiFilter('all');
    setXiMentality(tactics.mentality);
    setXiPressing(tactics.pressing);
    setXiTempo(tactics.tempo);
    setXiCompactness(tactics.compactness);
    setXiDefensiveLine(tactics.defensiveLine);
    setXiPassingRisk(tactics.passingRisk);setForceAutoXI(false);
    setCoachEnabled(false);setFocusEnabled(false);
    setCoachFormation(tactics.formation);
    setCoachMentality(tactics.mentality);
    setCoachPressing(tactics.pressing);
    setCoachTempo(tactics.tempo);
    setCoachCompactness(tactics.compactness);
    setCoachDefensiveLine(tactics.defensiveLine);
    setCoachPassingRisk(tactics.passingRisk);
    setManagerSetup(null);
    setStatus(remembered?
      'Восстановлены состав и тактика прошлого матча. Проверьте доступность игроков.':
      'Выберите 11 игроков для ближайшего матча своего клуба.');
  }
  function reviewStaffChoice():void{
    if(busy||disabled||!journal||!xiChoice||!next||!xiLegal||
        !ownNextNow||preview||halfTime)return;
    setManagerSetup(null);
    const choice=inspectM2StaffPrematch(career,journal,xiChoice,calendarVersion,
      journal.revision===0?1:journal.opponentTacticsVersion);
    if(!choice){
      setStaffReview(null);
      setStatus('Не удалось подготовить решение штаба. Проверьте состав и назначения.');
      return;
    }
    setStaffReview({revision:journal.revision,assignmentRevision:authority.revision,
      fixtureId:next.id,manual:xiChoice,choice});
    setStatus('Решение штаба подготовлено без расчёта результата матча.');
  }
  function autoChooseXI(usePreparation=false):void{
    if(busy||disabled||!xiSetup||!xiBase||preview||delegatedLineup)return;
    const skill=career.managerProfile?.skills.matchPreparation;
    if(usePreparation&&(skill===undefined||
        xiAvailable.some(id=>!readinessById.has(id)))){
      setStatus('Данные подготовки к матчу недоступны.');
      return;
    }
    const suggested=suggestM1V2FormationXI(
      xiFormation,[...xiBase.starters,...xiBase.bench],playersById,starterIds,
      usePreparation&&skill!==undefined?
        {matchPreparation:skill,conditionById:readinessById}:undefined);
    if(!suggested){
      setStatus('Нет доступного законного состава для выбранной схемы. '+
        'Проверьте вратаря и лимит легионеров.');
      return;
    }
    setStarterIds([...suggested.starters]);
    setManagerSetup(null);
    setStatus('Подобраны 11 доступных футболистов под схему '+xiFormation+
      '. Совпадение линий с амплуа: '+
      Math.round(suggested.fit.fit*100)+'%.'+
      (usePreparation?' Учтена готовность игроков и навык подготовки '+skill+'/20.':'')+
      ' Проверьте состав перед матчем.');
  }
  function clearXI():void{
    setXiSetup(null);setStarterIds([]);setBenchIds(null);setManagerSetup(null);
    setCoachEnabled(false);setFocusEnabled(false);
    setForceAutoXI(true);
    setStatus('Для этого матча выбран автоматический стартовый состав.');
  }

  function configureHalfTime():void{
    if(busy||disabled||!journal||!ownNextNow||preview||halfTime)return;
    setManagerSetup(null);
    try{
      if(!xiLegal)return;
      const base=prepareSource(journal,[],undefined,coachingChoices);
      const remembered=!xiChoice&&!forceAutoXI&&base?.ok?
        deriveM1V188RememberedXI(
          career,journal,base.request.prematch as M1PrematchInput,
          matchdayPool(base.request.prematch as M1PrematchInput)):null;
      const prepared=xiChoice||remembered?
        prepareSource(journal,[],xiChoice??remembered,
          coachingChoices):base;
      if(!prepared?.ok){
        setStatus('Подготовка состава отклонена: '+
          (prepared?.error??'SEASON_COMPLETE'));
        return;
      }
      setManagerSetup(prepared);
      setOutId('');setInId('');
      setStatus('Выберите футболистов для замены в перерыве.');
    }catch(error){
      setStatus('Подготовка состава отклонена: '+errorText(error));
    }
  }

  /** Continue durably until the next user-managed fixture (or season end).
   * Only a confirmed user match or explicit season load starts this task.
   * Never rely on an effect to commit twice under React StrictMode.
   */
  async function advanceOpponents(start:M1V188Journal):Promise<void>{
    // A previous connect/commit can finish after the career is unmounted.
    // Never resurrect its automatic writes by resetting the manual stop flag.
    if(!mounted.current)return;
    const plan=planM1V188NextOwnMatch(career,start,2);
    if(!plan||plan.automaticMatches===0)return;
    setAdvancing(true);setPreview(null);setHalfTime(null);
    setInGameChoices([]);setInGameSubstitutions([]);
    setPauseSubEnabled(false);setManagerSetup(null);setXiSetup(null);
    setStatus('Автоматически рассчитываются матчи остальных клубов.');
    stopRequested.current=false;
    try{
      const stored=await loadInitialCareer(career.careerId);
      if(!mounted.current)return;
      if(!sameCanonicalValue(stored,career))
        throw Error('Начальное сохранение изменено; продолжение отменено.');
      let current=await loadM1V188PersistedLeague(career.careerId);
      if(!mounted.current)return;
      if(!sameCanonicalValue(current,start))
        throw Error('Сезон изменён в другом окне; требуется обновление.');
      // connect() and commit() can precede the React render carrying the
      // loaded journal. Never use a calendar from that older render.
      const activeCalendar=inspectM1V188LeagueCalendar(career,undefined,
        resolveM1V188CalendarPolicy(current,2));
      if(!activeCalendar.ok)throw Error('Календарь сезона не подтверждён.');
      const target=plan.targetRevision;
      while(current.revision<target&&mounted.current&&!stopRequested.current){
        const expectedFixture=activeCalendar.fixtures[current.revision];
        const proposal=prepareSource(current);
        if(!proposal?.ok)
          throw Error('Невозможно рассчитать матч: '+
            (proposal?.error??'SEASON_COMPLETE'));
        if(!expectedFixture||proposal.fixture.id!==expectedFixture.id||
            proposal.selectedClubFixture)
          throw Error('Переход заблокирован: матч вашего клуба нельзя пропускать.');
        const updated=await commitM1V188PersistedLeagueMatch(
          career.careerId,current.revision,proposal.request);
        current=updated;
        // A submitted CAS may finish; no subsequent automatic write may start.
        if(!mounted.current)return;
        setJournal(updated);
        setStatus('Автоматически сохранён матч '+updated.revision+
          ' из '+target+'.');
        // Allow progress repaint and the stop button between atomic writes.
        await new Promise<void>(resolve=>window.setTimeout(resolve,0));
      }
      if(!mounted.current)return;
      setStatus(stopRequested.current?
        'Автоматический расчёт остановлен. Все завершённые матчи сохранены.':
        target===240?
          'Сезон завершён. Все 240 матчей сохранены.':
          'Теперь очередь вашего клуба. Остальные матчи сохранены.');
    }catch(error){
      if(!mounted.current)return;
      try{
        const current=await loadM1V188PersistedLeague(career.careerId);
        if(!mounted.current)return;
        setJournal(current);
        setStatus('Автоматический расчёт не завершён: '+errorText(error)+
          '. Показано проверенное сохранение.');
      }catch(reloadError){
        if(!mounted.current)return;
        setJournal(null);
        setStatus('Автоматический расчёт не завершён: '+errorText(error)+
          '. Невозможно подтвердить сохранение: '+errorText(reloadError));
      }
    }finally{
      if(mounted.current){setAdvancing(false);stopRequested.current=false;}
    }
  }

  /** Recovery-only control after a deliberate stop or interrupted write. */
  async function resumeOpponents():Promise<void>{
    if(busy||disabled||!journal||preview)return;
    setBusy(true);
    try{await advanceOpponents(journal);}
    finally{setBusy(false);}
  }

  const goToSection=(section:ClubWorkspaceSection,targetId?:string)=>{
    if(!journal||section==='reports'&&!selectedReport||
        section==='staff'&&!m2PreviewStaff(career).length)return;
    const target=targetId??'club-'+section;
    if(section===workspaceSection){focusClubSection(section,target);return;}
    pendingSectionFocus.current=target;
    setWorkspaceSection(section);
  };
  const form=ownReports.slice(-5).map(({fixture,entry})=>{
    const home=fixture.homeClubId===career.selectedClubId;
    const mine=home?entry.result.report.home.goals:entry.result.report.away.goals;
    const theirs=home?entry.result.report.away.goals:entry.result.report.home.goals;
    return {id:fixture.id,round:fixture.round,mine,theirs,
      outcome:mine>theirs?'win':mine===theirs?'draw':'loss'};
  });
  const unavailableIds=new Set(availabilityInspection?.ok?
    availabilityInspection.holds.filter(hold=>hold.clubId===career.selectedClubId&&
      hold.remainingOwnFixtures!==0).map(hold=>hold.playerId):[]);
  const dashboardUnavailable=ownNext&&journal&&xiClub&&availabilityInspection?.ok&&
    availabilityInspection.journalRevision===journal.revision?
    xiClub.registeredPlayerIds.filter(id=>unavailableIds.has(id)).length:
    extraPrematch&&xiClub?xiClub.registeredPlayerIds.filter(id=>!extraPrematch.eligible.includes(id)).length:null;
  const continueLabel=halfTime?'Матч приостановлен':
    preview?'Результат ожидает подтверждения':
    advancing?'Рассчитываются матчи других клубов':
    !next?(extraUnresolved?extraStatus:!table?'Итоговые места не подтверждены':'Сезон завершён'):
    ownNextNow?'Подготовьтесь к матчу своего клуба':
    'Продолжите переход к следующему матчу';
  const continueCareer=()=>{
    if(!journal)return;
    if(halfTime||preview){
      goToSection('match','club-current-result');
    }else if(ownNextNow){
      goToSection('match');
    }else if(!next){
      goToSection('league',extraUnresolved?'club-extra-stage':undefined);
    }else if(!advancing&&!busy&&!disabled){
      goToSection('match');void resumeOpponents();
    }
  };

  const leagueName=career.basePackId==='liga-prikolov-preview'||
    career.basePackId===M2_PERSONNEL_PREVIEW_PACK_ID?'Лига приколов':'Учебная лига';
  return <section className="panel season-panel club-workspace" aria-labelledby="season-title"
    data-club-view={journal?workspaceSection:undefined}>
    <ClubWorkspaceNavigation selected={workspaceSection} opened={!!journal}
      hasReport={!!selectedReport} hasStaff={m2PreviewStaff(career).length>0}
      clubId={career.selectedClubId} clubName={clubs.get(career.selectedClubId)??career.selectedClubId}
      managerName={career.managerProfile?.displayName} onSelect={goToSection}/>
    <div className="club-workspace-main">
    <div className="season-heading">
      <div>
        <p className="eyebrow">Клуб · Сезон 1</p>
        <h2 id="season-title">{journal?CLUB_SECTION_LABELS[workspaceSection]:'Центр управления клубом'}</h2>
        <p className="subtle">
          <LigaClubLabel clubId={career.selectedClubId}
            name={clubs.get(career.selectedClubId)??career.selectedClubId} size={28}/>
          {' · '+leagueName+' · 30 туров'}
        </p>
      </div>
      <span className="season-counter">{journal?
        journal.revision+' / 240 матчей':'Сезон не открыт'}</span>
    </div>
    {journal&&journal.revision>0&&journal.entries[0]?.source.specialGoalSourceVersion!==3&&
      <p className="subtle" role="status">Эта карьера сохраняет прежнюю модель матча. Улучшенное влияние состава и тактики действует в новых карьерах; уже сыгранные матчи не пересчитываются.</p>}
    <details className="club-rules-note" open={!journal||undefined}>
    <summary>О тестовой версии и правилах</summary>
    <p className="subtle">
      Управляйте своей командой и подтверждайте результаты матчей.
      Прогресс сохраняется в браузере. Составы вымышленные; таблица учитывает
      реализованные критерии статьи 18, но полный регламент ещё не реализован.
    </p>
    {journal&&<p className="subtle" data-match-source={journal.revision===0?
      (halfTime??preview)?.request.specialGoalSourceVersion??3:
      journal.entries[0]?.source.specialGoalSourceVersion??0}>
      {(journal.revision===0?(halfTime??preview)?.request.specialGoalSourceVersion??3:
        journal.entries[0]?.source.specialGoalSourceVersion)===3?
        'Модель матча 3: сила линий, состав и противодействие тактик.':
        'Прежняя модель матча: сохранено исходное воспроизведение карьеры.'}
    </p>}
    {journal&&<p className="subtle" data-discipline-policy={activeDiscipline===3?3:2}>
      {activeDiscipline===3?
        'Автоматические дисквалификации: правила РФС (ст. 15–17). Дополнительные решения КДК не моделируются.':
        'В этой ранее начатой карьере действуют прежние условные дисквалификации.'}
    </p>}
    {journal&&<p className="subtle">{activeOpponentTactics===1?
      'Компьютерные клубы подбирают стартовую схему по доступному XI, меняют настрой и интенсивность по форме и готовности.':
      'В этой ранее начатой карьере компьютерные клубы сохраняют прежнюю стандартную тактику.'}</p>}
    </details>
    {!journal?
      <button type="button" disabled={busy||disabled}
        onClick={()=>void connect()}>Начать или продолжить сезон</button>:
      <>
        <div className="club-action-bar">
          <progress className="season-progress" max={240} value={journal.revision}
            aria-label="Прогресс сезона" />
          <div className="club-continue">
            <span className="subtle">{continueLabel}</span>
            {advancing?<button type="button" className="secondary-button"
              onClick={()=>{stopRequested.current=true;}}>Остановить переход</button>:
              <button type="button" disabled={busy||disabled} onClick={continueCareer}>
                {!next&&!halfTime&&!preview?(extraUnresolved?'Дополнительное соревнование':'Итоги чемпионата'):'Продолжить'}
              </button>}
          </div>
        </div>
        <section id="club-home" className="club-dashboard club-view" tabIndex={-1}
          aria-label="Главная клуба" hidden={workspaceSection!=='home'}>
        {champion&&(champion.clubId===career.selectedClubId||journal.revision===240)&&
          <section className="season-champion" aria-label="Чемпионство"
            data-champion-club={champion.clubId}>
            <h3>{champion.clubId===career.selectedClubId?
              <>🏆 Поздравляем! {clubs.get(champion.clubId)}
                {' '}— чемпион «Лиги приколов»!</>:
              <>Чемпион «Лиги приколов»: {clubs.get(champion.clubId)}</>}</h3>
            <p>{champion.ruleTieBreak?
              'Первое место определено по реализованным критериям статьи 18.':
              champion.remainingRounds>0?
                'Титул гарантирован досрочно в '+champion.clinchedRound+
                  '-м туре, за '+champion.remainingRounds+' туров до конца.':
                'Победа подтверждена по очкам после 30 туров.'}</p>
            {champion.seasonComplete&&
              <p>{extraUnresolved?'Основной календарь завершён':'Сезон завершён'}: {champion.points} очков.
                {champion.clubId===career.selectedClubId?' Кубок ваш!':''}</p>}
          </section>}
        {journal.revision===240&&!champion&&
          table?.some(row=>row.position===1&&row.unresolved)&&
          <section className="season-champion"
            aria-label="Равенство лидеров">
            <h3>Равенство лидеров</h3>
            <p>Все реализованные критерии совпали. Для определения
              чемпиона нужен дополнительный матч или турнир.
              {extraStatus}.</p>
            <button type="button" className="secondary-button"
              onClick={()=>goToSection('league','club-extra-stage')}>Открыть дополнительное соревнование</button>
          </section>}
        {podium&&<section className="club-dashboard-card" aria-label="Призёры чемпионата"
          data-season-podium="true">
          <h3>Призёры чемпионата</h3>
          <ol>{podium.map((row,index)=><li key={index}
            data-podium-place={index+1} data-podium-club={row?.clubId}
            data-podium-points={row?.points}>
            <strong>{['Золото','Серебро','Бронза'][index]}: </strong>
            {row?<><LigaClubLabel clubId={row.clubId}
              name={clubs.get(row.clubId)??row.clubId}/>{' · '+row.points+' очков'}
              {row.clubId===career.selectedClubId?' · Ваш клуб':''}</>:
              'Место не определено'}</li>)}</ol>
          {podium.some(row=>row===null)&&<p className="subtle">
            Неопределённые места требуют дополнительного матча или турнира.</p>}
        </section>}
        {ownStanding&&<section className="season-standing-summary"
          data-zone={ownStanding.zone} aria-label="Положение вашего клуба">
          <strong>{journal.revision===240&&!ownStanding.unresolved?'Итог сезона':'Ваше место'}:{' '}
            {standingPlace(ownStanding)} · {ownStanding.points} очков</strong>
          <p>{ownStanding.played} из 30 матчей · {ZONE_LABELS[ownStanding.zone]}.
            {ownStanding.unresolved?' Места внутри группы ещё не определены.':''}
            {ownStanding.played===0&&ownStanding.previousSeasonPosition!==undefined?
              ' Стартовая таблица учитывает вымышленные места прошлого игрового сезона.':''}</p>
          <div className="club-standing-stats">
            <div><strong>{ownStanding.won}</strong><span>Победы</span></div>
            <div><strong>{ownStanding.drawn}</strong><span>Ничьи</span></div>
            <div><strong>{ownStanding.lost}</strong><span>Поражения</span></div>
            <div><strong>{ownStanding.goalsFor} : {ownStanding.goalsAgainst}</strong><span>Мячи</span></div>
          </div>
          <button type="button" className="secondary-button" onClick={()=>goToSection('league')}>
            Открыть турнирную таблицу</button>
          {journal.revision===240&&<p className="subtle">
            Это спортивный итог текущего сезона. Стыковые матчи,
            лицензирование и переход в следующий сезон ещё не реализованы.
          </p>}
        </section>}
        <div className="season-scoreboard">
          <div>
            <span className="subtle">Ваш следующий матч</span>
            <strong>{ownNext?<span className="season-club-pair">
              Тур {ownNext.round}:
              <LigaClubLabel clubId={ownNext.homeClubId}
                name={clubs.get(ownNext.homeClubId)??ownNext.homeClubId}/>
              {' — '}
              <LigaClubLabel clubId={ownNext.awayClubId}
                name={clubs.get(ownNext.awayClubId)??ownNext.awayClubId}/>
            </span>:ownExtraNext?<span className="season-club-pair" data-next-extra-fixture={ownExtraNext.id}>
              Дополнительный матч:
              <LigaClubLabel clubId={ownExtraNext.homeClubId}
                name={clubs.get(ownExtraNext.homeClubId)??ownExtraNext.homeClubId}/>
              {' — '}
              <LigaClubLabel clubId={ownExtraNext.awayClubId}
                name={clubs.get(ownExtraNext.awayClubId)??ownExtraNext.awayClubId}/>
            </span>:extraUnresolved?(extraNext?'В текущем этапе нет оставшихся матчей вашего клуба':extraStatus):'Все матчи клуба сыграны'}</strong>
            {ownNext&&<M2FixtureDateLabel row={fixtureDates.get(ownNext.id)}/>}
            {ownExtraNext&&<M2FixtureDateLabel row={{fixtureId:ownExtraNext.id,kickoff:ownExtraNext.kickoff}}/>}
            {!ownNext&&extraUnresolved&&<button type="button" className="secondary-button"
              onClick={()=>goToSection('league','club-extra-stage')}>К дополнительным матчам</button>}
            {ownNext&&<button type="button" className="secondary-button"
              onClick={()=>goToSection('match')}>Подготовка к матчу</button>}
          </div>
          {lastOwnPlayed&&<div>
            <span className="subtle">
              Последний матч {needsExtra?'основного чемпионата вашего клуба':'вашего клуба'} · тур {lastOwnPlayed.fixture.round}
            </span>
            <strong className="season-club-pair">
              <LigaClubLabel clubId={lastOwnPlayed.fixture.homeClubId}
                name={clubs.get(lastOwnPlayed.fixture.homeClubId)??
                  lastOwnPlayed.fixture.homeClubId}/>
              {' '}{lastOwnPlayed.entry.result.report.home.goals} :{' '}
              {lastOwnPlayed.entry.result.report.away.goals}{' '}
              <LigaClubLabel clubId={lastOwnPlayed.fixture.awayClubId}
                name={clubs.get(lastOwnPlayed.fixture.awayClubId)??
                  lastOwnPlayed.fixture.awayClubId}/>
            </strong>
            <button type="button" className="secondary-button" onClick={()=>{
              setMatchInspectId(lastOwnPlayed.fixture.id);goToSection('reports');
            }}>{needsExtra?'Протокол последнего матча чемпионата':'Протокол последнего матча'}</button>
          </div>}
        </div>
        <section className="club-dashboard-card club-form" aria-label="Форма команды">
          <h3>Форма команды</h3>
          <div className="club-form-results">
            {form.length?form.map(row=><span key={row.id}
              className={'club-form-token club-form-'+row.outcome}
              title={'Тур '+row.round+': '+row.mine+' : '+row.theirs}
              aria-label={'Тур '+row.round+': '+(row.outcome==='win'?'победа':
                row.outcome==='draw'?'ничья':'поражение')+' '+row.mine+' : '+row.theirs}>
              {row.outcome==='win'?'В':row.outcome==='draw'?'Н':'П'}
            </span>):<span className="subtle">Матчей пока нет</span>}
          </div>
          <p className="subtle">До пяти последних сыгранных матчей {needsExtra?'основного чемпионата клуба':'клуба'}.</p>
        </section>
        <section className="club-dashboard-card club-inbox" aria-label="События клуба">
          <h3>События клуба</h3>
          <p>{continueLabel}</p>
          <p className="subtle" data-unavailable={dashboardUnavailable??undefined}>
            {ownNext||ownExtraNext?dashboardUnavailable===null?
              'Не удалось подтвердить ограничения состава.':
              dashboardUnavailable===0?'Нет индивидуальных ограничений к ближайшему матчу.':
              'Пропускают ближайший матч: '+dashboardUnavailable+'.':
              extraUnresolved?'Основной календарь завершён. Проверьте дополнительный этап.':'Все матчи клуба сыграны.'}
          </p>
          {ownNext&&ownCautionTallies!==undefined&&<p className="subtle">
            До дисквалификации одно предупреждение: {' '}
            {[...ownCautionById.values()].filter(row=>row.cautionsUntilBan===1).length}.
          </p>}
          <button type="button" className="secondary-button"
            onClick={()=>goToSection('squad')}>Проверить состав команды</button>
        </section>
        </section>
        <M2StaffDelegation career={career} authority={authority}
          hidden={workspaceSection!=='staff'}
          disabled={busy||disabled||advancing||!!preview||!!halfTime||
            journal.revision===240} onChange={assignment=>void assignStaff(assignment)}/>
        <section id="club-match" className="club-workspace-section club-view"
          aria-label="Тактика и матч" tabIndex={-1} hidden={workspaceSection!=='match'}>
        <h3 className="club-section-title">Подготовка и управление матчем</h3>
        {m2PreviewStaff(career).length>0&&<button type="button" className="secondary-button"
          onClick={()=>goToSection('staff')}>Обязанности штаба</button>}
        {!next&&!halfTime&&!preview&&<p className="subtle">Все матчи сезона сыграны.</p>}
        {next&&navigation&&navigation.automaticMatches>0&&
          <div className="season-advance">
            <div>
              <strong>{navigation.targetRevision===240?
                'Завершение сезона':'До следующего матча вашего клуба'}</strong>
              <p className="subtle">{advancing?
                'Идёт автоматический расчёт и сохранение матчей других клубов.':
                'Осталось матчей других клубов: '+navigation.automaticMatches+
                  '. Вы можете возобновить расчёт.'}</p>
            </div>
            <div className="button-stack">
              {!advancing&&<button type="button" disabled={busy||disabled||!!preview}
                onClick={()=>void resumeOpponents()}>
                Продолжить автоматический расчёт
              </button>}
            </div>
          </div>}
        {next&&ownNextNow&&<div className="season-next">
          <span className="subtle">Следующая игра · тур {next.round}
            {postponed.has(next.id)?' · перенесённый матч':''}
          </span>
          <M2FixtureDateLabel row={fixtureDates.get(next.id)}/>
          <strong className="season-club-pair">
            <LigaClubLabel clubId={next.homeClubId}
              name={clubs.get(next.homeClubId)??next.homeClubId}/>
            {' — '}
            <LigaClubLabel clubId={next.awayClubId}
              name={clubs.get(next.awayClubId)??next.awayClubId}/>
          </strong>
          {prematchBrief&&opponentId&&
            <details className="season-club-details season-opponent-brief">
              <summary>Предматчевый обзор · форма и очные встречи</summary>
              <div className="season-scoreboard">
                <div>
                  <strong>Ваш клуб</strong>
                  <p className="subtle">
                    {ownStanding&&(ownStanding.played>0||ownStanding.previousSeasonPosition!==undefined)?
                      'Место: '+standingPlace(ownStanding)+(ownStanding.unresolved?' (равенство)':''):
                      'Место пока не определено'}
                    {' · '}{ownStanding?.points??0} очков
                    {' · '}{ownStanding?.played??0} матчей
                  </p>
                  <p>Последние результаты: {' '}
                    <strong>{recentFormText(prematchBrief.ownForm)}</strong>
                  </p>
                </div>
                <div>
                  <strong>Соперник: {clubs.get(opponentId)??opponentId}</strong>
                  <p className="subtle">
                    {opponentStanding&&(opponentStanding.played>0||opponentStanding.previousSeasonPosition!==undefined)?
                      'Место: '+standingPlace(opponentStanding)+(opponentStanding.unresolved?' (равенство)':''):
                      'Место пока не определено'}
                    {' · '}{opponentStanding?.points??0} очков
                    {' · '}{opponentStanding?.played??0} матчей
                  </p>
                  <p>Последние результаты: {' '}
                    <strong>{recentFormText(prematchBrief.opponentForm)}</strong>
                  </p>
                </div>
              </div>
              <p className="subtle">
                Очные встречи в этом сезоне: {' '}
                {prematchBrief.headToHead.played?
                  prematchBrief.headToHead.played+' · побед вашего клуба: '+
                  prematchBrief.headToHead.won+' · ничьих: '+
                  prematchBrief.headToHead.drawn+' · побед соперника: '+
                  prematchBrief.headToHead.lost:
                  'пока не встречались'}.
              </p>
              <section className="season-opponent-history" aria-label="Последние матчи соперника"
                data-opponent-history={opponentId}>
                <h4>Последние матчи соперника</h4>
                {opponentHistory===null?<p className="subtle">История недоступна.</p>:
                  !opponentHistory.length?<p className="subtle">Сыгранных матчей пока нет.</p>:
                    <div className="season-table-scroll">
                      <table className="season-table">
                        <caption className="subtle">Счёт со стороны соперника. Тактика на начало
                          прошлых матчей, не прогноз следующего состава или схемы.</caption>
                        <thead><tr>
                          <th scope="col">Тур</th><th scope="col">Против кого</th>
                          <th scope="col">Поле</th><th scope="col">Счёт</th>
                          <th scope="col">Схема</th><th scope="col">Настрой</th>
                          <th scope="col">Прессинг</th><th scope="col">Темп</th>
                        </tr></thead>
                        <tbody>{opponentHistory.map(row=>
                          <tr key={row.fixtureId} data-opponent-history-fixture={row.fixtureId}>
                            <td>{row.round}</td>
                            <th scope="row">{clubs.get(row.otherClubId)??row.otherClubId}</th>
                            <td>{row.home?'Дома':'В гостях'}</td>
                            <td>{row.goalsFor}:{row.goalsAgainst}</td>
                            <td>{row.plan?.formation??'—'}</td>
                            <td>{row.plan?row.plan.mentality:'—'}</td>
                            <td>{row.plan?.pressing??'—'}</td>
                            <td>{row.plan?.tempo??'—'}</td>
                          </tr>)}</tbody>
                      </table>
                    </div>}
                <p className="subtle">Настрой: от −2 (оборона) до +2 (атака). Прессинг и темп: 0–100.</p>
              </section>
              <section className="season-opponent-history" aria-label="Бомбардиры соперника"
                data-opponent-scorers={opponentId}>
                <h4>Бомбардиры соперника</h4>
                {opponentScorers===null?<p className="subtle">Статистика недоступна.</p>:
                  !opponentScorers.length?<p className="subtle">Голов у футболистов соперника ещё нет.</p>:
                    <div className="season-table-scroll">
                      <table className="season-table">
                        <caption className="subtle">До пяти лучших по голам за сезон.
                          Пенальти входят в общее число голов. Ограничения из игрового
                          журнала к этой встрече, не прогноз стартового состава.</caption>
                        <thead><tr>
                          <th scope="col">Футболист</th>
                          <th scope="col">Голы</th>
                          <th scope="col">Пен.</th>
                          <th scope="col">Доступность</th>
                        </tr></thead>
                        <tbody>{opponentScorers.map(row=>{
                          const status=opponentHeldIds===null?'unknown':
                            opponentHeldIds.has(row.playerId)?'blocked':'clear';
                          return <tr key={row.playerId} data-opponent-scorer-id={row.playerId}
                            data-opponent-scorer-status={status}>
                            <th scope="row">{playerNames.get(row.playerId)??row.playerId}</th>
                            <td>{row.goals}</td><td>{row.penaltyGoals}</td>
                            <td className={status==='blocked'?'season-form-loss':undefined}>
                              {status==='unknown'?'Не подтверждена':status==='blocked'?
                                'Пропускает матч':'Без известных ограничений'}
                            </td>
                          </tr>;
                        })}</tbody>
                      </table>
                    </div>}
              </section>
              <M2OpponentSquad key={opponentId} clubId={opponentId} rows={opponentSquad}/>
              <p className="subtle">
                Форма — до пяти завершённых матчей, от старого к новому.
                В: победа, Н: ничья, П: поражение. Только сохранённые
                результаты, без прогноза исхода.
              </p>
            </details>}
          <div className="button-stack">
            <button type="button" disabled={busy||disabled||!!preview||!!halfTime||!xiLegal}
              onClick={()=>calculate()}>Рассчитать матч</button>
            <label>Остановить матч на минуте
              <select value={pauseMinute} disabled={busy||disabled||
                !!preview||!!halfTime}
                onChange={e=>setPauseMinute(Number(e.target.value))}>
                {Array.from({length:17},(_,i)=>(i+1)*5).map(minute=>
                  <option value={minute} key={minute}>{minute}-я</option>)}
              </select>
            </label>
            <button type="button" className="secondary-button"
              disabled={busy||disabled||!!preview||!!halfTime||!xiLegal}
              onClick={()=>void startHalfTime()}>Играть до паузы</button>
            {ownNextNow&&<button type="button" className="secondary-button"
              disabled={busy||disabled||!!preview||!!halfTime}
              onClick={xiSetup?clearXI:configureXI}>
              {xiSetup?'Вернуть автосостав':'Настроить стартовый состав'}
            </button>}
            {ownNextNow&&<button type="button" className="secondary-button"
              disabled={busy||disabled||!!preview}
              onClick={configureXI}>Настроить тактику по ходу матча</button>}
            {ownNextNow&&<button type="button" className="secondary-button"
              disabled={busy||disabled||!!preview||!xiLegal}
              onClick={configureHalfTime}>Настроить замену</button>}
            <button type="button" disabled={busy||disabled||!!preview}
              className="secondary-button"
              onClick={()=>void connect()}>Обновить сохранение</button>
            <p className="subtle">После изменения состава или тактики настройте замену заново.</p>
          </div>
        </div>}
        {xiSetup&&ownNextNow&&!preview&&!halfTime&&<fieldset
          className="season-substitution" disabled={busy||disabled}>
          <legend>Стартовый состав · {starterIds.length} из 11</legend>
          <div className="matchday-check" aria-live="polite" data-matchday-valid={xiLegal}>
            <div className="matchday-check-counts">
              <span data-xi-count={starterIds.length}>Старт: <strong>{starterIds.length}/{MATCHDAY_RULES.starterCount}</strong></span>
              <span data-xi-goalkeepers={xiGoalkeepers} data-invalid={xiGoalkeepers!==1}>Вратари: <strong>{xiGoalkeepers}/1</strong></span>
              <span data-xi-foreigners={xiForeigners} data-invalid={xiForeigners>MATCHDAY_RULES.maxForeignersOnField}>Легионеры: <strong>{xiForeigners}/{MATCHDAY_RULES.maxForeignersOnField}</strong></span>
              <span data-xi-bench-count={xiBench.length}>Запасные: <strong>{xiBench.length}/{MATCHDAY_RULES.maxBench}</strong></span>
            </div>
            {xiLegal?<p className="subtle">{delegatedLineup?'Предварительный состав соответствует численным ограничениям. Окончательный выбор — за штабом.':'Выбранный состав соответствует численным ограничениям матча.'}</p>:
              <ul className="matchday-errors" role="alert">{xiMessages.map(message=><li key={message}>{message}</li>)}</ul>}
            <p className="subtle">Это проверка игровой заявки, а не подтверждение регистрации в РФС.</p>
          </div>
          <p className="subtle">{delegatedLineup?
            'Стартовый состав выбирает назначенный сотрудник при расчёте. Здесь показан предварительный XI; изменение вашей схемы может повлиять на выбор.':
            'Выберите 11 игроков, включая ровно одного вратаря.'}
            {' '}Дисквалифицированные и недоступные футболисты исключены.</p>
          {xiAvailable.length>23&&<p className="subtle">Все доступные игроки
            могут быть выбраны вручную. Автоподбор использует проверенный
            список из не более 23 кандидатов.</p>}
          <div className="season-xi-advice">
            <label htmlFor="season-xi-filter">Показать
              <select id="season-xi-filter" value={xiFilter}
                onChange={event=>setXiFilter(event.target.value)}>
                <option value="all">Весь состав</option>
                <option value="selected">Выбранные 11</option>
                <option value="foreign">Легионеры</option>
                <option value="GK">Вратари</option>
                <option value="DEF">Защитники</option>
                <option value="MID">Полузащитники</option>
                <option value="ATT">Нападающие</option>
              </select>
            </label>
            <button type="button" className="secondary-button"
              disabled={delegatedLineup}
              onClick={()=>autoChooseXI()}>Подобрать XI под схему</button>
            {career.managerProfile&&<button type="button" className="secondary-button"
              disabled={delegatedLineup||xiAvailable.some(id=>!readinessById.has(id))}
              onClick={()=>autoChooseXI(true)}>Подобрать с учётом готовности</button>}
            <p aria-live="polite" className="subtle">
              {xiFit?
                'Совпадение линий с амплуа: '+
                  Math.round(xiFit.fit*100)+'%'+
                  (xiFit.mismatch?
                    ' · есть позиционные несоответствия':
                    ' · амплуа подходят выбранным линиям'):
                'Выберите 11 игроков, чтобы увидеть соответствие схеме.'}
              {' '}Это не вероятность победы и не назначение точных ролей.
              {career.managerProfile&&<>
                {' '}Подготовка к матчам ({career.managerProfile.skills.matchPreparation}/20):
                чем выше навык, тем больше учитывается усталость при подборе
                состава с учётом готовности. Выбор можно изменить вручную.
              </>}
            </p>
          </div>
          <div className="season-xi-layout">
            <div className="season-xi-grid">
            {xiVisible.map(id=><label key={id}>
              <input type="checkbox" value={id} checked={xiPlayers.has(id)}
                disabled={delegatedLineup}
                onChange={event=>{
                  setStarterIds(current=>event.target.checked?
                    current.length<11?[...current,id]:current:
                    current.filter(player=>player!==id));
                  setManagerSetup(null);
                }} />
              <span>{playerNames.get(id)??id} ·
                {' '}{playersById.get(id)?.primaryPosition}
                {playersById.get(id)?.foreignerForCompetition&&<span data-foreign-player="true"> · Легионер</span>}
                {readinessById.has(id)?' · готовность '+
                  readinessById.get(id)+'%':''}
                {ownCautionTallies!==undefined&&<span
                  data-xi-cautions-until-ban={ownCautionById.get(id)?.cautionsUntilBan??4}
                  className={ownCautionById.get(id)?.cautionsUntilBan===1?'season-form-loss':undefined}>
                  {' · ЖК до дисквалификации: '+(ownCautionById.get(id)?.cautionsUntilBan??4)}
                </span>}</span>
            </label>)}
            </div>
          <figure className="season-formation-board"
            aria-label={'Предварительная расстановка '+xiFormation}>
            <figcaption>Расстановка · {xiFormation}</figcaption>
            <div className="season-formation-pitch">
              {[...boardLines].reverse().map((line,lineIndex)=>
                <div className="season-formation-line" key={lineIndex}>
                  {line.map((id,slotIndex)=>
                    <span className={id?'season-formation-player':
                      'season-formation-empty'} key={slotIndex}
                      title={id?playerNames.get(id)??id:'Позиция не выбрана'}>
                      {id?playerNames.get(id)??id:'Свободно'}
                    </span>)}
                </div>)}
              <div className="season-formation-line">
                <span className={boardGoalkeeper?
                  'season-formation-player':'season-formation-empty'}
                  title={boardGoalkeeper?
                    playerNames.get(boardGoalkeeper)??boardGoalkeeper:
                    'Выберите вратаря'}>
                  {boardGoalkeeper?
                    playerNames.get(boardGoalkeeper)??boardGoalkeeper:
                    'Вратарь'}
                </span>
              </div>
            </div>
            <p className="subtle">Игроки группируются по основному амплуа.
              Их расположение на схеме условное: точные роли и
              персональные места на поле пока не назначаются.</p>
          </figure>
          </div>
          <fieldset className="season-substitution" aria-label="Запасные на матч"
            data-matchday-bench={JSON.stringify(xiBench)}>
            <legend>Запасные · {xiBench.length} из 12</legend>
            <p className="subtle">{delegatedLineup?
              'Скамейку определяет назначенный сотрудник.':
              'Выберите до 12 запасных. Не включённые в заявку игроки не смогут выйти на замену.'}</p>
            <button type="button" className="secondary-button" disabled={delegatedLineup}
              onClick={()=>{setBenchIds(null);setManagerSetup(null);}}>Заполнить скамейку автоматически</button>
            <div className="season-bench-grid">
              {xiAvailable.filter(id=>!xiPlayers.has(id)).map(id=><label key={id}>
                <input type="checkbox" value={id} checked={xiBench.includes(id)}
                  disabled={delegatedLineup||!xiBench.includes(id)&&xiBench.length>=12}
                  onChange={event=>{
                    setBenchIds(event.target.checked?[...xiBench,id]:xiBench.filter(player=>player!==id));
                    setManagerSetup(null);
                  }}/>
                <span>{playerNames.get(id)??id} · {playersById.get(id)?.primaryPosition}
                  {playersById.get(id)?.foreignerForCompetition&&<span data-foreign-player="true"> · Легионер</span>}</span>
              </label>)}
            </div>
          </fieldset>
          <h4 className="season-editor-title">Тактика на матч</h4>
          {tacticalAdvice&&<section className="season-club-details"
            aria-label="Тактический совет" data-advice-plan={JSON.stringify(tacticalAdvice.plan)}>
            <strong>Тактический совет · мышление {tacticalAdvice.skill}/20</strong>
            <p>Схема {tacticalAdvice.plan.formation} · совпадение линий {Math.round(tacticalAdvice.fit*100)}% ·
              {' '}настрой {tacticalAdvice.plan.mentality>0?'атакующий':
              tacticalAdvice.plan.mentality<0?'сдержанный':'сбалансированный'}
              {tacticalAdvice.formGapMilli===null?' (сохраняются текущие установки)':''} ·
              {' '}прессинг {tacticalAdvice.plan.pressing} · темп {tacticalAdvice.plan.tempo}.</p>
            <p className="subtle">
              {tacticalAdvice.formGapMilli===null?
                'Недостаточно сыгранных матчей для сравнения формы. Совет касается схемы.':
                'Разница средней результативности по забитым и пропущенным: '+
                (tacticalAdvice.formGapMilli/1000).toFixed(2)+
                ' гола за матч; порог решения '+(tacticalAdvice.thresholdMilli/1000).toFixed(2)+
                '. Матчи: '+tacticalAdvice.ownGames+' / '+tacticalAdvice.opponentGames+'.'+
                (tacticalAdvice.fatigued?' Низкая готовность: снижена интенсивность.':'')}
              {' '}Это рекомендация по сыгранным встречам, не прогноз результата.
            </p>
            <button type="button" className="secondary-button"
              onClick={applyTacticalAdvice}>Применить тактический совет</button>
          </section>}
          {tacticalSkill!==undefined&&(delegatedLineup||delegatedTactics)&&
            <p className="subtle">Личный тактический совет доступен при ручном
              управлении составом и тактикой; назначения штаба не меняются.</p>}
          <div className="season-tactic-presets" role="group"
            aria-label="Быстрые установки тактики на матч">
            {TACTIC_PRESETS.map(preset=>
              <button key={preset.id} type="button"
                className="secondary-button" disabled={delegatedTactics}
                aria-pressed={xiMentality===preset.mentality&&
                  xiPressing===preset.pressing&&xiTempo===preset.tempo}
                onClick={()=>{
                  setXiMentality(preset.mentality);
                  setXiPressing(preset.pressing);
                  setXiTempo(preset.tempo);
                  setManagerSetup(null);
                }}>{preset.label}</button>)}
          </div>
          <p className="subtle">{delegatedTactics?
            'Предматчевую схему и тактику выбирает назначенный сотрудник. Указания по ходу матча остаются под вашим контролем.':
            'Быстрая установка меняет только настрой, прессинг и темп. Параметры можно изменить вручную.'}</p>
          <div className="season-tactics-grid">
            <label>Настрой
              <select value={xiMentality} disabled={delegatedTactics}
                onChange={event=>{setXiMentality(Number(event.target.value));setManagerSetup(null);}}>
                <option value={-2}>Осторожный</option>
                <option value={-1}>Сдержанный</option>
                <option value={0}>Сбалансированный</option>
                <option value={1}>Атакующий</option>
                <option value={2}>Всё вперёд</option>
              </select>
            </label>
            <label htmlFor="season-formation">Схема
              <select id="season-formation" value={xiFormation} disabled={delegatedTactics}
                onChange={event=>{
                  setXiFormation(event.target.value);
                  setManagerSetup(null);
                }}>
                {FORMATIONS.map(formation=>
                  <option value={formation} key={formation}>{formation}</option>)}
              </select>
            </label>
            <label>Прессинг · {xiPressing}
              <input id="season-pressing" type="range" min="0" max="100" step="1"
                value={xiPressing} disabled={delegatedTactics}
                onChange={event=>{setXiPressing(Number(event.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Темп · {xiTempo}
              <input id="season-tempo" type="range" min="0" max="100" step="1"
                value={xiTempo} disabled={delegatedTactics}
                onChange={event=>{setXiTempo(Number(event.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Компактность · {xiCompactness}
              <input id="season-compactness" type="range" min="0" max="100" step="1"
                value={xiCompactness} disabled={delegatedTactics}
                onChange={event=>{setXiCompactness(Number(event.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Высота обороны · {xiDefensiveLine}
              <input id="season-defensive-line" type="range" min="0" max="100" step="1"
                value={xiDefensiveLine} disabled={delegatedTactics}
                onChange={event=>{setXiDefensiveLine(Number(event.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Риск передач · {xiPassingRisk}
              <input id="season-passing-risk" type="range" min="0" max="100" step="1"
                value={xiPassingRisk} disabled={delegatedTactics}
                onChange={event=>{setXiPassingRisk(Number(event.target.value));setManagerSetup(null);}}/>
            </label>
          </div>

          {(delegatedLineup||delegatedTactics)&&<section
            aria-label="Решение штаба перед матчем">
            <button type="button" className="secondary-button"
              disabled={!xiLegal} onClick={reviewStaffChoice}>Проверить решение штаба</button>
            {reviewedStaff?
              <M2StaffDecisionSummary career={career} choice={reviewedStaff}/>:
              <p className="subtle">Проверьте фактический состав и установки
                после изменения своих решений. Результат матча не рассчитывается.</p>}
          </section>}
          <h4 className="season-editor-title">Изменение тактики в игре</h4>
          <label>
            <input id="season-plan-coaching" type="checkbox" checked={coachEnabled}
              onChange={e=>{setCoachEnabled(e.target.checked);setManagerSetup(null);}}/>
            {' '}Запланировать тактический приказ на пятиминутной границе
          </label>
          {coachEnabled&&<div className="season-tactics-grid">
            <label>Минута изменения
              <select value={coachMinute}
                onChange={e=>{setCoachMinute(Number(e.target.value));setManagerSetup(null);}}>
                {[15,30,45,60,75,85].map(minute=>
                  <option key={minute} value={minute}>{minute}-я</option>)}
              </select>
            </label>
            <label>Новая схема
              <select value={coachFormation}
                onChange={e=>{setCoachFormation(e.target.value);setManagerSetup(null);}}>
                {FORMATIONS.map(v=><option key={v} value={v}>{v}</option>)}
              </select>
            </label>
            <label>Новый настрой
              <select value={coachMentality}
                onChange={e=>{setCoachMentality(Number(e.target.value));setManagerSetup(null);}}>
                <option value={-2}>Осторожный</option>
                <option value={-1}>Сдержанный</option>
                <option value={0}>Сбалансированный</option>
                <option value={1}>Атакующий</option>
                <option value={2}>Всё вперёд</option>
              </select>
            </label>
            <label>Новый прессинг · {coachPressing}
              <input type="range" min="0" max="100" step="1"
                value={coachPressing}
                onChange={e=>{setCoachPressing(Number(e.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Новый темп · {coachTempo}
              <input type="range" min="0" max="100" step="1"
                value={coachTempo}
                onChange={e=>{setCoachTempo(Number(e.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Новая компактность · {coachCompactness}
              <input type="range" min="0" max="100" step="1"
                value={coachCompactness}
                onChange={e=>{setCoachCompactness(Number(e.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Новая высота обороны · {coachDefensiveLine}
              <input type="range" min="0" max="100" step="1"
                value={coachDefensiveLine}
                onChange={e=>{setCoachDefensiveLine(Number(e.target.value));setManagerSetup(null);}}/>
            </label>
            <label>Новый риск передач · {coachPassingRisk}
              <input type="range" min="0" max="100" step="1"
                value={coachPassingRisk}
                onChange={e=>{setCoachPassingRisk(Number(e.target.value));setManagerSetup(null);}}/>
            </label>
            <label>
              <input type="checkbox" checked={focusEnabled&&focusCandidates.length>0}
                disabled={focusCandidates.length===0}
                onChange={e=>{setFocusEnabled(e.target.checked);setManagerSetup(null);}}/>
              {' '}Индивидуальное указание
            </label>
            {focusCandidates.length===0&&<p className="subtle">
              Для индивидуального указания сначала проверьте решение штаба
              или выберите игрока во время паузы матча.</p>}
            {focusEnabled&&focusCandidates.length>0&&<>
              <label>Игрок
                <select value={actualFocusId}
                  onChange={e=>{setFocusId(e.target.value);setManagerSetup(null);}}>
                  {focusCandidates.map(id=><option key={id} value={id}>
                    {playerNames.get(id)??id}</option>)}
                </select>
              </label>
              <label>Приоритет
                <select value={focusMode}
                  onChange={e=>{setFocusMode(e.target.value);setManagerSetup(null);}}>
                  <option value="attack">Атака</option>
                  <option value="balanced">Баланс</option>
                  <option value="defend">Защита</option>
                </select>
              </label>
            </>}
          </div>}
          {coachEnabled&&<p className="subtle">Приказ вступает в силу
            только с выбранной минуты и влияет на последующие эпизоды.
            Если футболист к этому моменту удалён или недоступен,
            индивидуальный приказ будет отклонён.</p>}
          <p className="subtle">Готовность рассчитана по реальным игровым
            минутам предыдущих матчей, с условным восстановлением перед
            следующим туром. Усталость влияет на автоматическую ротацию
            соперников и вашего состава при автоматическом выборе.
            Это не медицинское заключение.</p>
        </fieldset>}
        {managerSetup&&ownNextNow&&!preview&&!halfTime&&<fieldset
          className="season-substitution" disabled={busy||disabled}>
          <legend>Замена в перерыве вашего матча</legend>
          {managerHalfTimePairs.length===0&&<p className="subtle" role="status">
            По фактическому протоколу матча нет допустимой замены
            в перерыве. Исходный стартовый состав мог измениться
            из-за удаления или травмы.
          </p>}
          <div className="season-sub-fields">
            <label htmlFor="season-sub-out">Уходит с поля
              <select id="season-sub-out" value={actualOut}
                onChange={event=>{setOutId(event.target.value);setInId('');}}>
                {outOptions.map(id=><option value={id} key={id}>
                  {playerNames.get(id)??id}</option>)}
              </select>
            </label>
            <label htmlFor="season-sub-in">Выходит на поле
              <select id="season-sub-in" value={actualIn}
                onChange={event=>setInId(event.target.value)}>
                {inOptions.map(id=><option value={id} key={id}>
                  {playerNames.get(id)??id}</option>)}
              </select>
            </label>
          </div>
          <div className="button-stack">
            <button type="button" disabled={!actualOut||!actualIn||!xiLegal}
              onClick={()=>calculate([{
                outPlayerId:actualOut,inPlayerId:actualIn,
                elapsedSeconds:2700,
              }])}>Рассчитать с заменой</button>
            <button type="button" className="secondary-button"
              onClick={()=>setManagerSetup(null)}>Отмена настройки</button>
          </div>
        </fieldset>}
        {halfTime&&halfTimeScore&&<section className="season-preview"
          id="club-current-result" tabIndex={-1} aria-label="Пауза матча">
          <h3>Пауза · {pauseMinute}′</h3>
          {halfTime.request.opponentTacticsVersion===1&&
            <M2OpponentPlan input={halfTime.request.prematch as M1PrematchInput}
              ownClubId={career.selectedClubId}/>}
          {halfTime.request.managedXI?.authority&&
            <M2StaffDecisionSummary career={career} choice={halfTime.request.managedXI}/>}
          <p className="season-preview-score season-report-score">
            <LigaClubLabel clubId={halfTime.fixture.homeClubId}
              name={clubs.get(halfTime.fixture.homeClubId)??halfTime.fixture.homeClubId}/>
            {' '}<strong>{halfTimeScore.homeGoals} : {halfTimeScore.awayGoals}</strong>{' '}
            <LigaClubLabel clubId={halfTime.fixture.awayClubId}
              name={clubs.get(halfTime.fixture.awayClubId)??halfTime.fixture.awayClubId}/>
          </p>
          <p className="subtle">Удары до паузы:
            {' '}{halfTimeScore.homeShots} : {halfTimeScore.awayShots}.
            События после паузы пока не раскрываются.</p>
          <fieldset disabled={busy||disabled}>
            <legend>Указания тренера на оставшуюся часть матча</legend>
            <p aria-label="Остаток указаний на матч">Осталось командных и индивидуальных указаний: {remainingPauseOrders} из 8.</p>
            {!validPauseOrders&&<p role="alert">Уменьшите число новых указаний до доступного остатка.</p>}
            {pauseAdvice&&<section aria-label="Совет во время матча"
              className="season-club-details" data-pause-advice={JSON.stringify(pauseAdvice)}>
              <strong>Реакция по ходу матча · {pauseAdvice.skill}/20</strong>
              <p>{pauseAdvice.reason==='chase'?'Нужно отыгрываться.':
                pauseAdvice.reason==='protect'?'Стоит сохранить преимущество.':
                pauseAdvice.reason==='pressure'?'Соперник чаще бьёт по воротам.':
                pauseAdvice.reason==='opportunity'?'Ваша команда чаще бьёт по воротам.':
                'Пока нет достаточных оснований для рискованного решения.'}
                {' '}Совет: {pauseAdvice.mentality>0?'атака':
                  pauseAdvice.mentality<0?'сдерживание':'баланс'},
                прессинг {pauseAdvice.pressing}, темп {pauseAdvice.tempo}.</p>
              <p className="subtle">Разница голов: {pauseAdvice.goalGap};
                {' '}разница ударов: {pauseAdvice.shotGap};
                {' '}порог реакции на удары: {pauseAdvice.shotThreshold}.
                Совет основан только на уже сыгранном отрезке, не на прогнозе.
                Схема и индивидуальные указания не меняются.</p>
              <button type="button" className="secondary-button" disabled={remainingPauseOrders===0}
                onClick={applyPauseAdvice}>Применить совет во время матча</button>
            </section>}
            <label><input type="checkbox" checked={coachEnabled}
              disabled={remainingPauseOrders===0&&!coachEnabled}
              onChange={e=>setCoachEnabled(e.target.checked)}/>
              {' '}Изменить тактику</label>
            {coachEnabled&&<div className="season-tactics-grid">
              <label>Схема
                <select value={coachFormation}
                  onChange={e=>setCoachFormation(e.target.value)}>
                  {FORMATIONS.map(v=><option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label>Настрой
                <select value={coachMentality}
                  onChange={e=>setCoachMentality(Number(e.target.value))}>
                  <option value={-2}>Осторожный</option>
                  <option value={-1}>Сдержанный</option>
                  <option value={0}>Сбалансированный</option>
                  <option value={1}>Атакующий</option>
                  <option value={2}>Всё вперёд</option>
                </select>
              </label>
              <label>Прессинг · {coachPressing}
                <input type="range" min="0" max="100" step="1"
                  value={coachPressing}
                  onChange={e=>setCoachPressing(Number(e.target.value))}/>
              </label>
              <label>Темп · {coachTempo}
                <input type="range" min="0" max="100" step="1"
                  value={coachTempo}
                  onChange={e=>setCoachTempo(Number(e.target.value))}/>
              </label>
              <label>Компактность · {coachCompactness}
                <input type="range" min="0" max="100" step="1"
                  aria-label="Компактность" value={coachCompactness}
                  onChange={e=>setCoachCompactness(Number(e.target.value))}/>
              </label>
              <label>Высота обороны · {coachDefensiveLine}
                <input type="range" min="0" max="100" step="1"
                  aria-label="Высота обороны" value={coachDefensiveLine}
                  onChange={e=>setCoachDefensiveLine(Number(e.target.value))}/>
              </label>
              <label>Риск передач · {coachPassingRisk}
                <input type="range" min="0" max="100" step="1"
                  aria-label="Риск передач" value={coachPassingRisk}
                  onChange={e=>setCoachPassingRisk(Number(e.target.value))}/>
              </label>
              <label><input type="checkbox" checked={focusEnabled&&focusCandidates.length>0}
                disabled={focusCandidates.length===0||remainingPauseOrders<2&&!focusEnabled}
                onChange={e=>setFocusEnabled(e.target.checked)}/>
                {' '}Индивидуальное указание</label>
              {focusCandidates.length===0&&<p className="subtle">Нет доступного полевого игрока стартового состава.</p>}
              {focusEnabled&&focusCandidates.length>0&&<>
                <label>Игрок
                  <select aria-label="Игрок для указания на паузе" value={actualFocusId}
                    onChange={e=>setFocusId(e.target.value)}>
                    {focusCandidates.map(id=><option key={id} value={id}>
                      {playerNames.get(id)??id}</option>)}
                  </select>
                </label>
                <label>Приоритет
                  <select value={focusMode}
                    onChange={e=>setFocusMode(e.target.value)}>
                    <option value="attack">Атака</option>
                    <option value="balanced">Баланс</option>
                    <option value="defend">Защита</option>
                  </select>
                </label>
              </>}
            </div>}
            <div className="season-substitution">
              <label><input id="season-pause-replace" type="checkbox"
                checked={pauseSubEnabled}
                disabled={!pauseSubOptions?.canSubstitute}
                onChange={e=>setPauseSubEnabled(e.target.checked)}/>
                {' '}Заменить игрока на этой остановке</label>
              {pauseSubOptions?.canSubstitute&&pauseSubEnabled&&
                <div className="season-sub-fields">
                  <label htmlFor="season-pause-out">Уходит с поля
                    <select id="season-pause-out" value={actualPauseOut}
                      onChange={e=>{setPauseOutId(e.target.value);
                        setPauseInId('');}}>
                      {pauseOutOptions.map(id=><option key={id} value={id}>
                        {playerNames.get(id)??id}</option>)}
                    </select>
                  </label>
                  <label htmlFor="season-pause-in">Выходит на поле
                    <select id="season-pause-in" value={actualPauseIn}
                      onChange={e=>setPauseInId(e.target.value)}>
                      {pauseInOptions.map(id=><option key={id} value={id}>
                        {playerNames.get(id)??id}</option>)}
                    </select>
                  </label>
                </div>}
              {!pauseSubOptions?.canSubstitute&&
                <p className="subtle" role="status">
                  {pauseSubOptions?.reason==='NO_REFEREE_STOP'?
                    'На этой минуте нет подтверждённой остановки судьи. '+
                    'Тактические указания доступны без замены.':
                    'На этой остановке больше нет допустимых замен.'}
                </p>}
              {pauseSubOptions?.canSubstitute&&<p className="subtle">
                Использовано замен: {pauseSubOptions.usedSubstitutions} из 5.
                Замена допускается только после проверки игрового протокола.
              </p>}
            </div>
            <p className="subtle">Изменения вступают в силу на
              {' '}{pauseMinute}-й минуте. Уже сыгранные эпизоды
              остаются неизменными.</p>
            <div className="button-stack">
              {pauseMinute<85&&<>
                <label>Следующая пауза
                  <select value={nextPauseMinute}
                    onChange={e=>setNextPauseMinute(Number(e.target.value))}>
                    {Array.from({length:17},(_,i)=>(i+1)*5)
                      .filter(minute=>minute>pauseMinute)
                      .map(minute=><option key={minute} value={minute}>
                        {minute}-я минута</option>)}
                  </select>
                </label>
                <button type="button" disabled={busy||disabled||!validPauseOrders}
                  onClick={()=>void finishHalfTime(nextPauseMinute)}>
                  Продолжить до следующей паузы
                </button>
              </>}
              <button type="button" disabled={busy||disabled||!validPauseOrders}
                onClick={()=>void finishHalfTime(null)}>До финального свистка</button>
              <button type="button" className="secondary-button"
                onClick={()=>void cancelPausedMatch()}>
                Отменить просмотр
              </button>
            </div>
          </fieldset>
        </section>}
        {preview&&previewResult&&<div className="season-preview"
          id="club-current-result" tabIndex={-1} aria-label="Предварительный результат">
          <span className="subtle">Результат · тур {preview.fixture.round}</span>
          <p className="season-preview-score season-report-score">
            <LigaClubLabel clubId={preview.fixture.homeClubId}
              name={clubs.get(preview.fixture.homeClubId)??preview.fixture.homeClubId}
              size={28}/>{' '}
            <strong>{previewResult.report.home.goals} :{' '}
              {previewResult.report.away.goals}</strong>{' '}
            <LigaClubLabel clubId={preview.fixture.awayClubId}
              name={clubs.get(preview.fixture.awayClubId)??preview.fixture.awayClubId}
              size={28}/>
          </p>
          <p className="subtle">
            Удары {previewResult.report.home.shots} :{' '}
            {previewResult.report.away.shots}.
            В створ {previewResult.report.home.shotsOnTarget} :{' '}
            {previewResult.report.away.shotsOnTarget}.
          </p>
          {preview.request.opponentTacticsVersion===1&&preview.selectedClubFixture&&
            <M2OpponentPlan input={preview.request.prematch as M1PrematchInput}
              ownClubId={career.selectedClubId}/>}
          {preview.request.managedXI?.authority?
            <M2StaffDecisionSummary career={career} choice={preview.request.managedXI}/>:
            preview.request.managedXI&&
              <p className="subtle">Стартовый состав и тактика выбраны тренером
                и включены в проверяемый расчёт.</p>}
          {preview.request.inMatchOrdersVersion===1&&
            <p className="subtle">Изменение тактики и индивидуальное указание
              включены в проверяемый протокол по ходу матча.</p>}
          {preview.request.plannedCommands.some(command=>
            command!==null&&typeof command==='object'&&
            'kind' in command&&command.kind==='substitute-normal')&&
            <p className="subtle">{preview.request.plannedCommands.some(
              command=>command!==null&&typeof command==='object'&&
                'kind' in command&&command.kind==='substitute-normal'&&
                'elapsedSeconds' in command&&command.elapsedSeconds!==2700)?
                'Замена по ходу матча включена в проверяемый протокол.':
                'Замена в перерыве включена в расчёт матча.'}</p>}
          <div className="button-stack">
            <button type="button" disabled={busy||disabled}
              onClick={()=>void commit()}>Подтвердить и сохранить</button>
            <button type="button" className="secondary-button"
              disabled={busy||disabled}
              onClick={()=>{setPreview(null);setStatus('Расчёт отменён. Сохранение не изменено.');}}>
              Отменить
            </button>
          </div>
        </div>}
        </section>
        {selectedReport&&<section id="club-reports" tabIndex={-1}
          hidden={workspaceSection!=='reports'}
          className="season-match-centre club-workspace-section club-view">
          <div className="season-match-centre-heading">
            <h3>Протокол сыгранного матча</h3>
            <label>Матч вашего клуба
              <select aria-label="Выбрать сыгранный матч"
                value={selectedReport.fixture.id}
                onChange={event=>setMatchInspectId(event.target.value)}>
                {ownReports.map(row=><option key={row.fixture.id}
                  value={row.fixture.id}>
                  Тур {row.fixture.round}: {clubs.get(row.fixture.homeClubId)}
                  {' — '}{clubs.get(row.fixture.awayClubId)}
                </option>)}
              </select>
            </label>
          </div>
          {selectedReport.entry.source.opponentTacticsVersion===1&&
            <M2OpponentPlan input={selectedReport.entry.source.prematch as unknown as M1PrematchInput}
              ownClubId={career.selectedClubId}/>}
          {selectedReport.entry.source.managedXI?.authority&&
            <M2StaffDecisionSummary career={career}
              choice={selectedReport.entry.source.managedXI}/>}
          <M1MatchReport entry={selectedReport.entry}
            catalog={career.catalog}/>
          <button type="button" className="secondary-button"
            onClick={()=>goToSection('calendar')}>Вернуться в календарь</button>
        </section>}
        {!next&&<p className="season-complete">
          {!table?'Все 240 результатов сохранены; итоговые места не подтверждены.':
            extraUnresolved?'Все 240 результатов сохранены. '+extraStatus+'.':
            'Сезон завершён. Все 240 результатов находятся в локальном журнале.'}
        </p>}
        <section id="club-league" className="club-workspace-section club-view"
          tabIndex={-1} aria-label="Турниры" hidden={workspaceSection!=='league'}>
        <h3 className="club-section-title">Турниры · {leagueName}</h3>
        {extraGroups&&extraGroups.length>0&&<section id="club-extra-stage" tabIndex={-1} className="club-dashboard-card"
          aria-label="Дополнительное соревнование" data-extra-competition="true">
          <h3>Дополнительное соревнование</h3>
          <p>Основной календарь завершён. По п. 18.5 для следующих мест
            предусмотрено отдельное соревнование.</p>
          {extraGroups.map(group=><div key={group.position}
            data-extra-competition-group={group.position} data-extra-position-end={group.positionEnd}>
            <strong>Места {group.position}–{group.positionEnd}</strong>
            <ul>{group.clubIds.map(id=><li key={id} data-extra-club={id}>
              <LigaClubLabel clubId={id} name={clubs.get(id)??id}/>
              {id===career.selectedClubId?' · Ваш клуб':''}</li>)}</ul>
          </div>)}
          {ownExtra&&(!extraGate?.ok||extraGate.journal.revision===0)&&<section aria-label="Ограничения вашего состава">
            <h4>Подготовка вашего состава</h4>
            <p>По п. 18.6 автоматические дисквалификации за накопленные предупреждения
              не переносятся на дополнительное соревнование. Другие неотбытые
              дисквалификации сохраняются; действующие модельные травмы не отменяются.</p>
            {extraHoldPlan?<>
              <p>Игроки с сохраняющимися известными ограничениями: {extraHoldPlan.retainedPlayerIds.length}.</p>
              {extraHoldPlan.retainedPlayerIds.length>0&&<ul>
                {extraHoldPlan.retainedPlayerIds.map(id=><li key={id} data-extra-held-player={id}>
                  {playerNames.get(id)??id}</li>)}</ul>}
              <p>Игроки, чьи автоматические дисквалификации за предупреждения не учитываются:
                {' '}{extraHoldPlan.ignoredCautionBanIds.length}.</p>
              {extraHoldPlan.ignoredCautionBanIds.length>0&&<ul>
                {extraHoldPlan.ignoredCautionBanIds.map(id=><li key={id} data-extra-caution-player={id}>
                  {playerNames.get(id)??id}
                  {extraHoldPlan.retainedPlayerIds.includes(id)?' · Есть другое ограничение':''}</li>)}</ul>}
            </>:<p>Ограничения состава не подтверждены.</p>}
            <p className="subtle">Справка по игровому журналу, не подтверждение допуска
              и не решение дисциплинарного органа.</p>
          </section>}
          {extraGate?.ok&&extraGate.placements!==null&&<p className="subtle">
            В таблице сохранены очки, голы и матчи основного чемпионата;
            дополнительные результаты определяют только места равных команд.</p>}
          {extraError?<p role="alert">Дополнительный этап не загружен: {extraError}</p>:
            extraGate&&!extraGate.ok?<p role="alert">Дополнительный этап недоступен: {extraGate.error}</p>:
            extraGate?.ok?<M2ExtraCompetitionStage career={career} regular={journal}
              gate={extraGate} prematch={extraPrematch} disabled={disabled||busy||advancing}
              reportId={extraReportId} onReportSelect={setExtraReportId}
              onReturnCalendar={()=>goToSection('calendar')}
              onSaved={gate=>setExtraState({regular:journal,gate})}
              onAssign={assignment=>void assignStaff(assignment)}
              onReload={()=>setExtraReload(value=>value+1)}/>:
              <p role="status">Проверяется сохранение дополнительного этапа.</p>}
          {extraError&&<button type="button" className="secondary-button"
            disabled={disabled||busy} onClick={()=>setExtraReload(value=>value+1)}>
            Повторить проверку</button>}
        </section>}
        <div className="season-columns">
          <div>
            <div className="season-calendar-toolbar">
              <h3>Календарь · тур {visibleRound}</h3>
              <div className="season-calendar-controls">
                <button type="button" className="secondary-button"
                  aria-label="Предыдущий тур"
                  disabled={visibleRound===1}
                  onClick={()=>{setCalendarReportId('');
                    setCalendarRound(visibleRound-1);}}>←</button>
                <label htmlFor="season-calendar-round">Тур
                  <select id="season-calendar-round" value={visibleRound}
                    onChange={event=>{setCalendarReportId('');
                      setCalendarRound(Number(event.target.value));}}>
                    {Array.from({length:30},(_,index)=>index+1).map(value=>
                      <option key={value} value={value}>{value} из 30</option>)}
                  </select>
                </label>
                <button type="button" className="secondary-button"
                  aria-label="Следующий тур"
                  disabled={visibleRound===30}
                  onClick={()=>{setCalendarReportId('');
                    setCalendarRound(visibleRound+1);}}>→</button>
                {calendarRound!==null&&
                  <button type="button" className="secondary-button"
                    onClick={()=>{setCalendarReportId('');
                      setCalendarRound(null);}}>К текущему туру</button>}
              </div>
            </div>
            <p className="subtle season-calendar-progress">
              Сыграно матчей тура: {completedInRound} из {roundFixtures.length}.
              {' '}Будущие результаты не раскрываются.
            </p>
            {fixtureDates.size>0&&<p className="subtle">Оригинальный игровой календарь,
              не официальный график РПЛ. Даты учитывают переносы и отдых команд.</p>}
            <ol className={'season-fixtures'+(fixtureDates.size?' has-dates':'')}>
              {roundFixtures.map(f=>{
                const entry=saved.get(f.id);
                return <li key={f.id}>
                  <span className={f.homeClubId===career.selectedClubId||
                    f.awayClubId===career.selectedClubId?'my-club-fixture':''}>
                    <span className="season-club-pair">
                      <LigaClubLabel clubId={f.homeClubId}
                        name={clubs.get(f.homeClubId)??f.homeClubId}/>
                      {' — '}
                      <LigaClubLabel clubId={f.awayClubId}
                        name={clubs.get(f.awayClubId)??f.awayClubId}/>
                    </span>
                    {postponed.has(f.id)&&
                      <span className="subtle"> · перенесённый</span>}
                  </span>
                  <strong>{entry?
                    entry.result.report.home.goals+' : '+
                    entry.result.report.away.goals:'—'}</strong>
                  {entry&&<button type="button" className="secondary-button"
                    aria-label={'Показать протокол: '+
                      (clubs.get(f.homeClubId)??f.homeClubId)+' — '+
                      (clubs.get(f.awayClubId)??f.awayClubId)}
                    aria-expanded={selectedLeagueFixture?.id===f.id}
                    onClick={()=>setCalendarReportId(
                      calendarReportId===f.id?'':f.id)}>Протокол</button>}
                  <M2FixtureDateLabel row={fixtureDates.get(f.id)}/>
                </li>;
              })}
            </ol>
          </div>
          <div className="season-table-scroll">
            <h3>Таблица</h3>
            {table?
              <table className="season-table">
                <caption className="subtle">
                  Критерии статьи 18 регламента РПЛ 2026/27,
                  игровые данные. * — равенство не разрешено:
                  нет мест прошлого сезона или нужен дополнительный матч.
                  {table.some(row=>row.previousSeasonPosition!==undefined)&&
                    <> При полном равенстве в текущей таблице учитываются
                      вымышленные места прошлого игрового сезона (п. 18.4).
                      В итоговой таблице этот критерий не применяется.</>}
                  {' '}13–14 — зона стыков, 15–16 — вылета (ст. 4.5,
                  без моделирования лицензионных исключений).
                </caption>
                <thead><tr>
                  <th scope="col">#</th><th scope="col">Клуб</th>
                  <th scope="col" title="Матчи">И</th>
                  <th scope="col" title="Победы">В</th>
                  <th scope="col" title="Ничьи">Н</th>
                  <th scope="col" title="Поражения">П</th>
                  <th scope="col" title="Забитые мячи">ЗМ</th>
                  <th scope="col" title="Пропущенные мячи">ПМ</th>
                  <th scope="col" title="Разница голов">РМ</th>
                  <th scope="col" title="Очки">О</th>
                  <th scope="col" title="Дисциплинарные очки">ДО</th>
                </tr></thead>
                <tbody>{table.map(row=>
                  <tr key={row.clubId} data-standing-club={row.clubId}
                    data-previous-season-position={row.previousSeasonPosition}
                    className={row.clubId===career.selectedClubId?
                      'season-my-row':undefined}>
                    <td data-zone={row.zone} title={ZONE_LABELS[row.zone]+
                      (row.previousSeasonPosition===undefined?'':'; место прошлого игрового сезона: '+
                        row.previousSeasonPosition)}>
                      {standingPlace(row)}
                    </td>
                    <th scope="row">
                      <LigaClubLabel clubId={row.clubId}
                        name={clubs.get(row.clubId)??row.clubId}/>
                    </th>
                    <td>{row.played}</td>
                    <td>{row.won}</td>
                    <td>{row.drawn}</td>
                    <td>{row.lost}</td>
                    <td>{row.goalsFor}</td>
                    <td>{row.goalsAgainst}</td>
                    <td>{row.goalDifference>0?'+':''}{row.goalDifference}</td>
                    <td><strong>{row.points}</strong></td>
                    <td>{row.disciplinaryPoints}</td>
                  </tr>)}</tbody>
              </table>:
              <p role="alert">Таблица недоступна: журнал не соответствует календарю.</p>}
          </div>
        </div>
        {selectedLeagueFixture&&selectedLeagueEntry&&
          <section className="season-match-centre season-league-match-report"
            aria-label="Протокол матча из календаря"
            tabIndex={-1} ref={leagueReportRef}>
            <div className="season-match-centre-heading">
              <h3>Протокол матча · тур {selectedLeagueFixture.round}</h3>
              <button type="button" className="secondary-button"
                onClick={()=>setCalendarReportId('')}>Закрыть протокол</button>
            </div>
            <M1MatchReport entry={selectedLeagueEntry}
              catalog={career.catalog}/>
          </section>}
        <section className="season-scorers" aria-label="Бомбардиры лиги">
          <h3>Бомбардиры лиги</h3>
          <p className="subtle">Только завершённые матчи из игрового журнала.
            Автоголы не засчитываются футболистам.</p>
          {scorers?scorers.rows.length?
            <div className="season-table-scroll">
              <table className="season-table season-scorers-table">
                <caption className="subtle">Десять лучших бомбардиров.
                  Пен. — голы с пенальти, входят в общее число голов.</caption>
                <thead><tr>
                  <th scope="col">#</th>
                  <th scope="col">Футболист</th>
                  <th scope="col">Клуб</th>
                  <th scope="col">Голы</th>
                  <th scope="col">Пен.</th>
                </tr></thead>
                <tbody>{scorers.rows.slice(0,10).map((row,index)=>
                  <tr key={row.playerId}
                    className={row.clubId===career.selectedClubId?
                      'season-my-row':undefined}>
                    <td>{index+1}</td>
                    <th scope="row">{playerNames.get(row.playerId)??row.playerId}</th>
                    <td><LigaClubLabel clubId={row.clubId}
                      name={clubs.get(row.clubId)??row.clubId} size={20}/></td>
                    <td><strong>{row.goals}</strong></td>
                    <td>{row.penaltyGoals}</td>
                  </tr>)}</tbody>
              </table>
            </div>:
            <p className="subtle">В сыгранных матчах голов пока нет.</p>:
            <p role="alert">Статистика бомбардиров недоступна:
              журнал не соответствует календарю.</p>}
        </section>
        </section>
        <M1ClubOverview career={career} journal={journal} fixtures={fixtures}
          fixtureDates={fixtureDates} section={workspaceSection} conditionById={readinessById} inspection={availabilityInspection} extraPrematch={extraPrematch}
          scorerRows={scorers?.rows??null} extraGate={extraGate?.ok?extraGate:undefined} onOpenReport={fixtureId=>{
            if(ownReports.some(row=>row.fixture.id===fixtureId)){
              setMatchInspectId(fixtureId);
              goToSection('reports');
            }else if(extraGate?.ok&&extraGate.plan.fixtures.some(f=>f.id===fixtureId&&
                (f.homeClubId===career.selectedClubId||f.awayClubId===career.selectedClubId))&&
                extraGate.journal.entries.some(entry=>entry.fixtureId===fixtureId)){
              setExtraReportId(fixtureId);
              goToSection('league','club-extra-report');
            }
          }}/>
      </>}
    </div>
    <p className="subtle club-workspace-status" role="status" aria-live="polite">{status}</p>
  </section>;
}

function M2OpponentPlan({input,ownClubId}:{input:Pick<M1PrematchInput,'fixture'|'homeTactics'|'awayTactics'>;ownClubId:string}){
  const plan=input.fixture.homeClubId===ownClubId?input.awayTactics:input.homeTactics;
  const mentality=plan.mentality<0?'Сдержанный':plan.mentality>0?'Атакующий':'Сбалансированный';
  return <p className="subtle" data-opponent-plan={JSON.stringify(plan)}>
    Стартовые установки соперника: {plan.formation} · {mentality} · прессинг {plan.pressing} · темп {plan.tempo}.
  </p>;
}
