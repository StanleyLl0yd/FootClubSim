import { sameCanonicalValue } from './canonical-value.js';
import { M1_CLOCK_END_SECONDS, M1_CLOCK_STEP_SECONDS,
  type M1PrematchInput } from './m1-clock.js';
import {simulateM1V8MedicalPhases,type M1V8Event}
  from './m1-v8-medical-phases.js';
import {simulateM1V103IntraphaseMedical,type M1V103Event}
  from './m1-v103-intraphase-medical.js';
import {M1_V99_SECONDS_PER_SLOT}
  from './m1-v99-intraphase-shots.js';
import { isArrayWithinLimit, isPlainJsonTree, snapshotPlainJson } from './plain-json-tree.js';

/**
 * Isolated v23: goals, halftime, treatment and asserted referee events
 * use source-derived physical-roster replay (v8 or opt-in dense shots).
 * Claimed origin strings are NOT authentication. Old saves stay unchanged.
 */
export const M1_V23_REFEREE_SCHEMA = 1 as const;
export const M1_V23_REFEREE_RULES =
  'ifab-2026-27-internal-foul-coach-treatment-subset' as const;
export const M1_V23_REFEREE_SCHEMA_V2 = 2 as const;
export const M1_V23_REFEREE_RULES_V2 =
  'ifab-2026-27-internal-foul-coach-treatment-wall-chronology-v2' as const;
export type M1V23RefereeError =
  'INVALID_SOURCE' | 'INVALID_INTERVAL' | 'UNSUPPORTED_COMMAND' |
  'SOURCE_MATCH_REJECTED' | 'MISSING_INTERNAL_STOPPAGE' |
  'STOPPAGE_TOO_SHORT' | 'ROSTER_REPLAY_MISMATCH' |
  'SHOT_PARTICIPANT_MISMATCH' | 'UNSUPPORTED_SOURCE_EVENT';
type Kind = 'kickoff' | 'shot' | 'treatment-exit' | 'treatment-return' |
  'caution' | 'second-yellow-dismissal' | 'straight-red-dismissal' |
  'injury-withdrawal' | 'synthetic-foul-whistle' |
  'synthetic-same-team-collision' | 'synthetic-single-keeper-injury' |
  'synthetic-medical-whistle'|'synthetic-medical-restart' |
  'synthetic-foul-restart' | 'goal-whistle' |
  'board-signal' | 'substitution-applied' | 'restart-kickoff' |
  'half-time-whistle' | 'half-time-substitution' |
  'second-half-kickoff' | 'full-time';
export interface M1V23RefereeEvent {
  readonly id: string;
  readonly sequence: number;
  readonly kind: Kind;
  readonly runningSeconds: number;
  readonly wallSeconds: number;
  readonly sourceEventId: string | null;
  readonly teamId: string | null;
  readonly playerId: string | null;
  readonly replacedByPlayerId: string | null;
  readonly collisionPartnerPlayerId?:string;
  readonly onField: Readonly<{home: readonly string[];away: readonly string[]}>;
}
export type M1V23RefereeRun =
  | Readonly<{ok:false;error:M1V23RefereeError}>
  | Readonly<{
    ok:true;
    schemaVersion:typeof M1_V23_REFEREE_SCHEMA;
    rulesId:typeof M1_V23_REFEREE_RULES;
    status:'GOAL_HALFTIME_AND_UNAUTHENTICATED_REFEREE_MEDICAL_CLAIMS';
    fixtureId:string;
    goalPauseWallSeconds:number;
    halfTimeWallSeconds:number;
    foulStoppageWallSeconds:number;
    generatedFoulStoppages:number;
    inPlayOpportunitiesUsed:Readonly<{home:number;away:number}>;
    halfTimeSubstitutions:Readonly<{home:number;away:number}>;
    medicalActionCount:number;
    sourceRefereeEffects:Readonly<{yellow:number;secondYellowRed:number;
      straightRed:number;injuryWithdrawn:number}>;
    offFieldAtFullTime:readonly string[];
    events:readonly M1V23RefereeEvent[];
    finalOnField:Readonly<{home:readonly string[];away:readonly string[]}>;
    finalScore:Readonly<{home:number;away:number}>;
    rngState:number;
    rngDraws:number;
    physicalDepartureTimingAuthenticated:false;
    otherRefereeStoppagesSupported:false;
    lateEntrySupported:false;
    ordinaryMedicalPresenceSupported:true;
    assertedRefereeDecisionsSupported:true;
    refereeAuthorityAuthenticated:false;
    medicalAuthorityAuthenticated:false;
    generatedDisciplineAndPenaltiesSupported:false;
    internallyVerifiedFoulStoppageCoachingSupported:true;
  }>;
export type M1V23RefereeRunV2 =
  | Extract<M1V23RefereeRun,{ok:false}>
  | Readonly<Omit<Extract<M1V23RefereeRun,{ok:true}>,
    'schemaVersion'|'rulesId'>&{
      schemaVersion:typeof M1_V23_REFEREE_SCHEMA_V2;
      rulesId:typeof M1_V23_REFEREE_RULES_V2;
    }>;
const fail=(error:M1V23RefereeError):M1V23RefereeRun=>({ok:false,error});
const record=(v:unknown):v is Record<string,unknown>=>
  v!==null&&typeof v==='object'&&!Array.isArray(v);
const sorted=(v:Iterable<string>):string[]=>[...v].sort();
const interval=(v:unknown,max:number):v is number=>
  typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max;
const cloneRows=(value:unknown,maxItems:number,maxCodeUnits:number):unknown|null=>
  isArrayWithinLimit(value,maxItems)?snapshotPlainJson(value,maxCodeUnits):null;
type Side='home'|'away';
interface SyntheticCollision {
  elapsedSeconds:number;teamId:string;
  firstPlayerId:string;secondPlayerId:string;
}
interface SingleKeeperInjury {
  id:string;elapsedSeconds:number;teamId:string;playerId:string;
}
interface HeadTraumaClaim {
  id:string;injuryDecisionId:string;
  elapsedSeconds:number;teamId:string;playerId:string;
}
export interface M1V35IndependentCollision {
  readonly id:string;
  readonly elapsedSeconds:number;readonly teamId:string;
  readonly firstPlayerId:string;readonly secondPlayerId:string;
}
interface Change {
  readonly side:Side;
  readonly teamId:string;
  readonly outPlayerId:string;
  readonly inPlayerId:string;
  readonly sourceId:string;
}
const clockStep=(time:unknown):time is number=>
  typeof time==='number'&&Number.isSafeInteger(time)&&time>=M1_CLOCK_STEP_SECONDS&&
  time<M1_CLOCK_END_SECONDS&&time%M1_CLOCK_STEP_SECONDS===0;

/**
 * All events use one source-derived clock. Goal-restart opportunities require
 * an actual goal at checkpoint-1 from that SAME v8 run. Half-time at 2700
 * is automatic, even when no goal exists. A goal at 2699 cannot create an
 * additional in-play window at 2700: the interval takes precedence.
 *
 * Synthetic stopped-wall durations do not claim measured physical timings.
 */
export type M1V23UnsupportedSubreason =
  'FOUL_STOP_COUNT_OVER_18' | 'FOUL_STOP_INVALID_OR_DUPLICATE' |
  'REFEREE_ACTION_TIME' | 'SUBSTITUTION_RULES' | 'UNKNOWN_ACTION_KIND' |
  'UNORDERED_REFEREE_SUBSTITUTION' | 'GENERATED_FOUL_SOURCE_MISMATCH' |
  'GOAL_RESTART_AND_FOUL_COLLISION';
export interface M1V23SourceRejectionTrace {
  subreason: M1V23UnsupportedSubreason | null;
  // Opt-in model-only metrics from the exact validated v8 physical XI.
  shotXgMilli?: number;
  shotCount?: number;
  shotOnTargetCount?: number;
  openPlayGoals?: number;
}
function simulateRefereeWithTreatment(
  chronologyV2:boolean,prematch:unknown,policy:unknown,commands:unknown=[],
  medicalActions:unknown=[],goalPauseWallSeconds:unknown=0,
  halfTimeWallSeconds:unknown=900,foulStopSeconds:unknown=[],
  foulPauseWallSeconds:unknown=20,
  trace?:M1V23SourceRejectionTrace,
  useDenseShotSource=false,
  collisionSource:unknown=[],
  independentCollisionSource:unknown=[],
  intraphaseMedical:unknown=[],
  allowCheckpointIntraphaseReturn=false,
  singleKeeperInjurySource:unknown=[],
  suspectedHeadTraumaSource:unknown=[],
):M1V23RefereeRun{
  const unsupported=(subreason:M1V23UnsupportedSubreason):M1V23RefereeRun=>{
    if(trace)trace.subreason=subreason;
    return fail('UNSUPPORTED_COMMAND');
  };
  if(!interval(goalPauseWallSeconds,120)||
      !interval(halfTimeWallSeconds,900)||
      !interval(foulPauseWallSeconds,120)||
      foulPauseWallSeconds===0)return fail('INVALID_INTERVAL');
  const input=snapshotPlainJson(prematch,10_000_000);
  const control=snapshotPlainJson(policy,128_000);
  const raw=cloneRows(commands,74,1_000_000);
  const medical=cloneRows(medicalActions,36,1_000_000);
  const authorized=cloneRows(foulStopSeconds,18,1024);
  const collisionClaims=cloneRows(collisionSource,18,2048);
  const independentClaims=cloneRows(independentCollisionSource,1,1024);
  const keeperClaims=cloneRows(singleKeeperInjurySource,1,1024);
  const headClaims=cloneRows(suspectedHeadTraumaSource,1,1024);
  const intraphase=cloneRows(intraphaseMedical,36,1_000_000);
  if(!Array.isArray(intraphase)||intraphase.length>36||
      intraphase.length>0&&!useDenseShotSource)
    return fail('INVALID_SOURCE');
  if(!Array.isArray(independentClaims)||independentClaims.length>1||
      !Array.isArray(keeperClaims)||keeperClaims.length>1||
      independentClaims.length+keeperClaims.length>1||
      !Array.isArray(headClaims)||headClaims.length>1)
    return fail('INVALID_SOURCE');
  if(!Array.isArray(collisionClaims)||collisionClaims.length>18)
    return fail('INVALID_SOURCE');
  if(!Array.isArray(authorized)||authorized.length>18){
    return unsupported('FOUL_STOP_COUNT_OVER_18');
  }
  if(authorized.some(x=>!clockStep(x))||
      new Set(authorized).size!==authorized.length){
    return unsupported('FOUL_STOP_INVALID_OR_DUPLICATE');
  }
  const foulTimes=new Set<number>(authorized as number[]);
  const independentByTime=new Map<number,M1V35IndependentCollision>();
  for(const raw of independentClaims){
    if(!record(raw)||Object.keys(raw).length!==5||
        !['id','elapsedSeconds','teamId',
          'firstPlayerId','secondPlayerId'].every(k=>
            Object.hasOwn(raw,k))||
        typeof raw.id!=='string'||
        !/^m1-v35-autonomous-[0-9]+$/.test(raw.id)||
        typeof raw.elapsedSeconds!=='number'||
        !clockStep(raw.elapsedSeconds)||
        raw.elapsedSeconds===2700||
        foulTimes.has(raw.elapsedSeconds as number)||
        typeof raw.teamId!=='string'||
        typeof raw.firstPlayerId!=='string'||
        typeof raw.secondPlayerId!=='string'||
        raw.firstPlayerId===raw.secondPlayerId||
        independentByTime.has(raw.elapsedSeconds as number))
      return fail('INVALID_SOURCE');
    independentByTime.set(raw.elapsedSeconds as number,
      raw as unknown as M1V35IndependentCollision);
  }
  const keeperByTime=new Map<number,SingleKeeperInjury>();
  for(const rawKeeper of keeperClaims){
    if(!record(rawKeeper)||Object.keys(rawKeeper).length!==4||
        !['id','elapsedSeconds','teamId','playerId'].every(k=>
          Object.hasOwn(rawKeeper,k))||
        typeof rawKeeper.id!=='string'||
        !/^m1-v36-keeper-[0-9]+$/.test(rawKeeper.id)||
        typeof rawKeeper.elapsedSeconds!=='number'||
        !clockStep(rawKeeper.elapsedSeconds)||
        rawKeeper.elapsedSeconds===2700||
        foulTimes.has(rawKeeper.elapsedSeconds)||
        typeof rawKeeper.teamId!=='string'||
        typeof rawKeeper.playerId!=='string'||
        keeperByTime.has(rawKeeper.elapsedSeconds))
      return fail('INVALID_SOURCE');
    keeperByTime.set(rawKeeper.elapsedSeconds,
      rawKeeper as unknown as SingleKeeperInjury);
  }
  const headByDecision=new Map<string,HeadTraumaClaim>();
  for(const head of headClaims){
    if(!record(head)||Object.keys(head).length!==5||
        !['id','injuryDecisionId','elapsedSeconds','teamId',
          'playerId'].every(k=>Object.hasOwn(head,k))||
        typeof head.elapsedSeconds!=='number'||
        !clockStep(head.elapsedSeconds)||
        head.elapsedSeconds===2700||
        head.id!=='m1-v37-head-'+
          (head.elapsedSeconds/M1_CLOCK_STEP_SECONDS+1)||
        head.injuryDecisionId!=='m1-v23-ref-'+
          (head.elapsedSeconds/M1_CLOCK_STEP_SECONDS+1)||
        typeof head.teamId!=='string'||
        typeof head.playerId!=='string'||
        foulTimes.has(head.elapsedSeconds)||
        headByDecision.has(head.injuryDecisionId))
      return fail('INVALID_SOURCE');
    headByDecision.set(head.injuryDecisionId,
      head as unknown as HeadTraumaClaim);
  }
  const collisionByTime=new Map<number,SyntheticCollision>();
  for(const rawPair of collisionClaims){
    if(!record(rawPair)||Object.keys(rawPair).length!==4||
        !['elapsedSeconds','teamId','firstPlayerId','secondPlayerId']
          .every(key=>Object.hasOwn(rawPair,key))||
        !clockStep(rawPair.elapsedSeconds)||
        !foulTimes.has(rawPair.elapsedSeconds)||
        typeof rawPair.teamId!=='string'||
        typeof rawPair.firstPlayerId!=='string'||
        typeof rawPair.secondPlayerId!=='string'||
        rawPair.firstPlayerId===rawPair.secondPlayerId||
        collisionByTime.has(rawPair.elapsedSeconds))
      return fail('INVALID_SOURCE');
    collisionByTime.set(rawPair.elapsedSeconds,
      rawPair as unknown as SyntheticCollision);
  }
  if(!record(input)||!record(input.fixture)||
      !record(input.homeLineup)||!record(input.awayLineup)||
      !Array.isArray(input.homeLineup.starters)||
      !Array.isArray(input.awayLineup.starters)||
      !Array.isArray(raw)||raw.length>74||
      !Array.isArray(medical)||medical.length>36||control===null){
    return fail('INVALID_SOURCE');
  }
  for(const action of raw){
    if(!record(action)||typeof action.elapsedSeconds!=='number'||
        !Number.isSafeInteger(action.elapsedSeconds)||
        action.elapsedSeconds<0||
        action.elapsedSeconds>=M1_CLOCK_END_SECONDS||
        action.elapsedSeconds%M1_CLOCK_STEP_SECONDS!==0){
      return unsupported('REFEREE_ACTION_TIME');
    }
    if(action.kind==='substitute-normal'){
      if(!clockStep(action.elapsedSeconds)||
          (action.elapsedSeconds===2700?
            action.stoppage!=='half-time':
            action.stoppage!=='referee-authorized')){
        return unsupported('SUBSTITUTION_RULES');
      }
    }else if(action.kind!=='caution'&&action.kind!=='direct-red'&&
        action.kind!=='injury-withdrawal'){
      return unsupported('UNKNOWN_ACTION_KIND');
    }
  }
  if(raw.some(x=>record(x)&&x.kind==='substitute-normal'&&
      x.elapsedSeconds===2700)&&
      halfTimeWallSeconds===0)return fail('INVALID_INTERVAL');
  const v8=simulateM1V8MedicalPhases(input,control,raw,[],medical,
    allowCheckpointIntraphaseReturn?intraphase:[]);
  if(!v8.ok)return fail('SOURCE_MATCH_REJECTED');
  const dense=useDenseShotSource?
    simulateM1V103IntraphaseMedical(
      input,control,raw,medical,intraphase,undefined,
      allowCheckpointIntraphaseReturn):null;
  if(useDenseShotSource&&(!dense||!dense.ok||
      dense.fixtureId!==v8.fixtureId))return fail('SOURCE_MATCH_REJECTED');
  if(dense?.ok){
    const causalTransitions=dense.events.filter(e=>
      e.type==='physical-transition').map(e=>e.source);
    const v8Transitions=v8.events.filter(e=>
      e.type==='availability'||e.type==='medical');
    if(!sameCanonicalValue(causalTransitions,v8Transitions))
      return fail('ROSTER_REPLAY_MISMATCH');
  }
  type DenseShot=Extract<M1V103Event,{type:'shot'|'full-time'}>;
  const sourceEvents:(M1V8Event|DenseShot|
    Extract<M1V103Event,{type:'intraphase-medical'}>)[]=[];
  if(dense?.ok){
    for(const event of dense.events){
      if(event.type==='physical-transition')sourceEvents.push(event.source);
      else if(event.type==='shot'||event.type==='full-time'||
          event.type==='intraphase-medical')
        sourceEvents.push(event);
      else return fail('UNSUPPORTED_SOURCE_EVENT');
    }
  }else sourceEvents.push(...v8.events);
  const source={fixtureId:v8.fixtureId,events:sourceEvents,
    report:dense?.ok?dense.report:v8.report,
    offFieldAtFullTime:v8.offFieldAtFullTime,
    onFieldAtFullTime:v8.onFieldAtFullTime,
    rngState:dense?.ok?dense.rngState:v8.rngState,
    rngDraws:dense?.ok?dense.rngDraws:v8.rngDraws};
  const f=input.fixture;
  if(typeof f.id!=='string'||typeof f.homeClubId!=='string'||
      typeof f.awayClubId!=='string'||f.id!==source.fixtureId||
      f.homeClubId===f.awayClubId)return fail('INVALID_SOURCE');
  const home=new Set(input.homeLineup.starters as string[]);
  const away=new Set(input.awayLineup.starters as string[]);
  if(home.size!==11||away.size!==11)return fail('INVALID_SOURCE');
  const teams={home,away};
  const changes=new Map<number,Change[]>();
  const absent=new Set<string>();
  const sourceMedical=source.events.filter(e=>e.type==='medical');
  if(sourceMedical.length!==medical.length)return fail('ROSTER_REPLAY_MISMATCH');
  for(let i=0;i<medical.length;i++){
    const evidence=sourceMedical[i];
    if(!evidence||evidence.type!=='medical'||
        !sameCanonicalValue(evidence.action,medical[i])){
      return fail('ROSTER_REPLAY_MISMATCH');
    }
  }
  const sourceIntraphase=source.events.filter(e=>
    e.type==='intraphase-medical');
  if(sourceIntraphase.length!==intraphase.length||
      sourceIntraphase.some((e,i)=>
        !sameCanonicalValue(e.action,intraphase[i])))
    return fail('ROSTER_REPLAY_MISMATCH');
  const available=source.events.filter(e=>e.type==='availability');
  if(available.length!==raw.length)return fail('ROSTER_REPLAY_MISMATCH');
  for(let i=0;i<raw.length;i++){
    const action=raw[i] as Record<string,unknown>;
    const evidence=available[i]!;
    if(evidence.type!=='availability'||
        !sameCanonicalValue(action,evidence.source.entry.action)||
        typeof action.teamId!=='string'){
      return fail('ROSTER_REPLAY_MISMATCH');
    }
    const side:Side|null=action.teamId===f.homeClubId?'home':
      action.teamId===f.awayClubId?'away':null;
    if(!side)return fail('ROSTER_REPLAY_MISMATCH');
    if(action.kind!=='substitute-normal'){
      if(typeof action.playerId!=='string'){
        return fail('ROSTER_REPLAY_MISMATCH');
      }
      continue;
    }
    if(typeof action.outPlayerId!=='string'||
        typeof action.inPlayerId!=='string'){
      return fail('ROSTER_REPLAY_MISMATCH');
    }
    const time=action.elapsedSeconds as number;
    const group=changes.get(time)??[];
    group.push({side,teamId:action.teamId,
      outPlayerId:action.outPlayerId,inPlayerId:action.inPlayerId,
      sourceId:evidence.id});
    changes.set(time,group);
  }
  // Mixed same-checkpoint referee/substitute procedure ordering lacks
  // a verified whistle and board source, so it must fail closed.
  const refereeTimes=new Set(available.filter(e=>
    e.type==='availability'&&e.source.entry.action.kind!=='substitute-normal')
    .map(e=>e.elapsedSeconds));
  if([...changes.keys()].some(t=>refereeTimes.has(t)&&!foulTimes.has(t))){
    return unsupported('UNORDERED_REFEREE_SUBSTITUTION');
  }
  const generatedFouls=available.filter(e=>
    e.type==='availability'&&
    (e.source.entry.action.kind==='caution'||
     e.source.entry.action.kind==='direct-red'));
  if(generatedFouls.length!==foulTimes.size||
      generatedFouls.some(e=>!foulTimes.has(e.elapsedSeconds))){
    return unsupported('GENERATED_FOUL_SOURCE_MISMATCH');
  }
  const foulOffendingTeam=new Map<number,string>(
    generatedFouls.map(e=>[e.elapsedSeconds,e.source.entry.action.teamId]));
  const shots=source.events.filter(e=>e.type==='shot');
  const goalRestarts=new Set(shots.filter(e=>
    e.type==='shot'&&e.outcome==='goal'&&
    e.elapsedSeconds+1!==2700&&e.elapsedSeconds+1<M1_CLOCK_END_SECONDS)
    .map(e=>e.elapsedSeconds+1));
  // Goal-whistle T-1 and source-derived restart-kickoff T precede any
  // generated foul T, even when coarse running-second timestamps coincide.
  // Same-second ordering must be proved by source event sequence below.
  const orderedSameSecond=new Set(
    [...foulTimes].filter(t=>goalRestarts.has(t)));
  for(const [time,group] of changes){
    if(time!==2700&&!goalRestarts.has(time)&&!foulTimes.has(time)){
      return fail('MISSING_INTERNAL_STOPPAGE');
    }
    if(time!==2700){
      const count={home:0,away:0};
      for(const change of group)count[change.side]++;
      // The goal branch consumes this group before the same-second foul.
      const duration=chronologyV2&&goalRestarts.has(time)?goalPauseWallSeconds:
        foulTimes.has(time)?foulPauseWallSeconds:goalPauseWallSeconds;
      if(Math.max(count.home,count.away)-1>(duration as number)){
        return fail('STOPPAGE_TOO_SHORT');
      }
    }
  }
  const events:M1V23RefereeEvent[]=[];
  let running=0,wall=0,half=false,kickoffPending=false;
  const completedIndependent=new Set<number>();
  const completedKeeper=new Set<number>();
  const completedHead=new Set<string>();
  const foulSeen=new Set<number>();
  let pendingFoulRestart:{
    time:number; beneficiary:string; sourceId:string|null;
    substitutionEndWall:number|null;
  }|null=null;
  const opportunities={home:new Set<number>(),away:new Set<number>()};
  const halfChanges={home:0,away:0};
  const effects={yellow:0,secondYellowRed:0,straightRed:0,
    injuryWithdrawn:0};
  function emit(kind:Kind,time:number,at:number,
    sourceEventId:string|null=null,teamId:string|null=null,
    playerId:string|null=null,replacedByPlayerId:string|null=null,
    collisionPartnerPlayerId?:string):void{
    events.push({id:'m1-v23-'+(events.length+1),
      sequence:events.length+1,kind,runningSeconds:time,wallSeconds:at,
      sourceEventId,teamId,playerId,replacedByPlayerId,
      ...(collisionPartnerPlayerId?{collisionPartnerPlayerId}:{}),
      onField:{home:sorted(home),away:sorted(away)}});
  }
  function advance(time:number):boolean{
    if(time<running)return false;
    wall+=time-running;running=time;
    return true;
  }
  function replace(change:Change,kind:Kind,time:number,at:number):boolean{
    const xi=teams[change.side];
    if(!xi.has(change.outPlayerId)||xi.has(change.inPlayerId))return false;
    // Another starter may already be temporarily off for treatment.
    const physicalCount=xi.size;
    xi.delete(change.outPlayerId);xi.add(change.inPlayerId);
    if(xi.size!==physicalCount||xi.size<7||xi.size>11)return false;
    emit(kind,time,at,change.sourceId,change.teamId,
      change.outPlayerId,change.inPlayerId);
    return true;
  }
  function halfTime():boolean{
    if(!advance(2700))return false;
    emit('half-time-whistle',running,wall);
    for(const change of changes.get(2700)??[]){
      if(!replace(change,'half-time-substitution',running,wall))return false;
      halfChanges[change.side]++;
    }
    changes.delete(2700);
    wall+=halfTimeWallSeconds as number;
    // Treatment returns at 2700 must precede the second-half kick-off.
    // v8 processes all same-checkpoint medical actions before its shot.
    half=true;kickoffPending=true;return true;
  }
  /** Emit autonomous medical stops at their own running-clock second.
   * Flush first-half stops BEFORE halfTime() advances to 2700 and
   * late second-half stops BEFORE full-time; do not rely on shots
   * existing at each 300-second checkpoint.
   */
  function injectIndependentThrough(lastSecond:number):boolean{
    for(const [time,collision] of independentByTime){
      if(completedIndependent.has(time)||time>lastSecond)continue;
      const patientSide:Side|null=collision.teamId===f.homeClubId?
        'home':collision.teamId===f.awayClubId?'away':null;
      if(!patientSide||foulTimes.has(time)||time<running||
          !teams[patientSide].has(collision.firstPlayerId)||
          !teams[patientSide].has(collision.secondPlayerId)||
          absent.has(collision.firstPlayerId)||
          absent.has(collision.secondPlayerId)||
          source.events.some(e=>e.type==='availability'&&
            e.elapsedSeconds===time))
        return false;
      if(!advance(time))return false;
      emit('synthetic-medical-whistle',running,wall,collision.id,
        collision.teamId);
      emit('synthetic-same-team-collision',running,wall,collision.id,
        collision.teamId,collision.firstPlayerId,null,
        collision.secondPlayerId);
      wall+=foulPauseWallSeconds as number;
      emit('synthetic-medical-restart',running,wall,collision.id,
        collision.teamId);
      completedIndependent.add(time);
    }
    for(const [time,keeper] of keeperByTime){
      if(completedKeeper.has(time)||time>lastSecond)continue;
      const side:Side|null=keeper.teamId===f.homeClubId?'home':
        keeper.teamId===f.awayClubId?'away':null;
      if(!side||time<running||foulTimes.has(time)||
          !teams[side].has(keeper.playerId)||
          absent.has(keeper.playerId)||
          !(input as M1PrematchInput).catalog.players.some(p=>
            p.id===keeper.playerId&&p.primaryPosition==='GK')||
          source.events.some(e=>e.type==='availability'&&
            e.elapsedSeconds===time))return false;
      if(!advance(time))return false;
      emit('synthetic-medical-whistle',running,wall,keeper.id,
        keeper.teamId,keeper.playerId);
      emit('synthetic-single-keeper-injury',running,wall,keeper.id,
        keeper.teamId,keeper.playerId);
      wall+=foulPauseWallSeconds as number;
      emit('synthetic-medical-restart',running,wall,keeper.id,
        keeper.teamId,keeper.playerId);
      completedKeeper.add(time);
    }
    return true;
  }
  emit('kickoff',0,0);
  for(const event of source.events){
    // All same-second medical exits/returns are applied before the
    // stoppage ends. A phase without a shot still resolves its pause
    // before the next event / full-time boundary.
    if(pendingFoulRestart!==null&&
        (event.type==='shot'||
         event.elapsedSeconds>pendingFoulRestart.time||
         event.type==='full-time')){
      if(running!==pendingFoulRestart.time){
        return fail('ROSTER_REPLAY_MISMATCH');
      }
      wall+=foulPauseWallSeconds as number;
      emit('synthetic-foul-restart',running,wall,
        pendingFoulRestart.sourceId,pendingFoulRestart.beneficiary);
      pendingFoulRestart=null;
    }
    if(!half&&event.elapsedSeconds>=2700&&
        (!injectIndependentThrough(2699)||!halfTime()))
      return fail('ROSTER_REPLAY_MISMATCH');
    if(kickoffPending&&event.elapsedSeconds>2700){
      emit('second-half-kickoff',2700,wall);
      kickoffPending=false;
    }
    if(!injectIndependentThrough(
        event.type==='full-time'?5399:event.elapsedSeconds))
      return fail('ROSTER_REPLAY_MISMATCH');
    if(event.type==='full-time')continue;
    if(event.type==='availability'&&
        event.source.entry.action.kind==='substitute-normal'){
      const time=event.elapsedSeconds;
      if(!foulTimes.has(time))continue;
      const group=changes.get(time);
      if(!group)continue;
      if(!foulSeen.has(time)||!advance(time)){
        return fail('ROSTER_REPLAY_MISMATCH');
      }
      const counts={home:0,away:0};
      const boards=group.map((change,index)=>({
        change,index,offset:counts[change.side]++,
      })).sort((a,b)=>a.offset-b.offset||a.index-b.index);
      for(const {change,offset} of boards){
        emit('board-signal',running,wall+offset,
          change.sourceId,change.teamId,change.outPlayerId,
          change.inPlayerId);
      }
      for(const change of group){
        if(!replace(change,'substitution-applied',running,
          wall+(foulPauseWallSeconds as number))){
          return fail('ROSTER_REPLAY_MISMATCH');
        }
        opportunities[change.side].add(time);
      }
      changes.delete(time);
      const offender=foulOffendingTeam.get(time);
      if(!offender||pendingFoulRestart===null||
          pendingFoulRestart.time!==time){
        return fail('ROSTER_REPLAY_MISMATCH');
      }
      if(chronologyV2){
        pendingFoulRestart.substitutionEndWall=wall+(foulPauseWallSeconds as number);
      }
      continue;
    }
    if(!advance(event.elapsedSeconds))return fail('ROSTER_REPLAY_MISMATCH');
    if(event.type==='availability'){
      const entry=event.source.entry;
      const action=entry.action;
      if(action.kind==='substitute-normal'){
        return fail('UNSUPPORTED_SOURCE_EVENT');
      }
      const side:Side|null=action.teamId===f.homeClubId?'home':
        action.teamId===f.awayClubId?'away':null;
      if(!side||!teams[side].has(action.playerId)){
        return fail('ROSTER_REPLAY_MISMATCH');
      }
      let kind:Kind;
      if(entry.effect==='yellow'){
        kind='caution';effects.yellow++;
      }else if(entry.effect==='second-yellow-red'){
        kind='second-yellow-dismissal';effects.secondYellowRed++;
      }else if(entry.effect==='straight-red'){
        kind='straight-red-dismissal';effects.straightRed++;
      }else if(entry.effect==='injury-withdrawn'){
        kind='injury-withdrawal';effects.injuryWithdrawn++;
      }else{return fail('UNSUPPORTED_SOURCE_EVENT');}
      if(foulTimes.has(running)){
        if(orderedSameSecond.has(running)){
          const priorKickoff=events.find(e=>
            e.kind==='restart-kickoff'&&
            e.runningSeconds===running&&
            e.sourceEventId!==null);
          if(!priorKickoff)return fail('ROSTER_REPLAY_MISMATCH');
        }
        if(foulSeen.has(running)||
            (kind!=='caution'&&kind!=='second-yellow-dismissal'&&
              kind!=='straight-red-dismissal')){
          return fail('ROSTER_REPLAY_MISMATCH');
        }
        foulSeen.add(running);
        const recipient=side==='home'?f.awayClubId:f.homeClubId;
        emit('synthetic-foul-whistle',running,wall,event.id,
          recipient,action.playerId);
        const collision=collisionByTime.get(running);
        if(collision){
          const patientSide:Side=side==='home'?'away':'home';
          if(collision.teamId!==recipient||
              !teams[patientSide].has(collision.firstPlayerId)||
              !teams[patientSide].has(collision.secondPlayerId)||
              absent.has(collision.firstPlayerId)||
              absent.has(collision.secondPlayerId))
            return fail('ROSTER_REPLAY_MISMATCH');
          emit('synthetic-same-team-collision',running,wall,event.id,
            collision.teamId,collision.firstPlayerId,null,
            collision.secondPlayerId);
        }
      }
      const head=headByDecision.get(action.id);
      if(head){
        if(kind!=='injury-withdrawal'||
            head.elapsedSeconds!==running||
            head.teamId!==action.teamId||
            head.playerId!==action.playerId||
            completedHead.has(action.id))
          return fail('ROSTER_REPLAY_MISMATCH');
        emit('synthetic-medical-whistle',running,wall,event.id,
          action.teamId,action.playerId);
        completedHead.add(action.id);
      }
      if(kind!=='caution')teams[side].delete(action.playerId);
      emit(kind,running,wall,event.id,action.teamId,action.playerId);
      if(head){
        wall+=foulPauseWallSeconds as number;
        emit('synthetic-medical-restart',running,wall,event.id,
          action.teamId,action.playerId);
      }
      if(foulTimes.has(running)){
        if(pendingFoulRestart!==null){
          return fail('ROSTER_REPLAY_MISMATCH');
        }
        pendingFoulRestart={
          time:running,sourceId:event.id,
          beneficiary:side==='home'?f.awayClubId:f.homeClubId,
          substitutionEndWall:null,
        };
      }
      continue;
    }
    if(event.type==='medical'||event.type==='intraphase-medical'){
      const action=event.action;
      const side:Side|null=action.teamId===f.homeClubId?'home':
        action.teamId===f.awayClubId?'away':null;
      if(!side)return fail('ROSTER_REPLAY_MISMATCH');
      const xi=teams[side];
      if(action.kind==='treatment-exit'){
        if(!xi.has(action.playerId)||absent.has(action.playerId)){
          return fail('ROSTER_REPLAY_MISMATCH');
        }
        xi.delete(action.playerId);
        absent.add(action.playerId);
      }else{
        if(!absent.has(action.playerId)||xi.has(action.playerId)){
          return fail('ROSTER_REPLAY_MISMATCH');
        }
        absent.delete(action.playerId);
        xi.add(action.playerId);
        if(xi.size>11)return fail('ROSTER_REPLAY_MISMATCH');
      }
      // Keep the source's availability-before-medical roster order.
      // Same-checkpoint treatment after a replacement is emitted at the
      // end of that foul pause, before the restart at the same wall time.
      const medicalWall=chronologyV2&&pendingFoulRestart?.time===running?
        pendingFoulRestart.substitutionEndWall??wall:wall;
      emit(action.kind,running,medicalWall,event.id,action.teamId,action.playerId);
      continue;
    }
    if(event.type!=='shot')return fail('UNSUPPORTED_SOURCE_EVENT');
    const side:Side|null=event.teamId===f.homeClubId?'home':
      event.teamId===f.awayClubId?'away':null;
    if(!side||!teams[side].has(event.playerId)){
      return fail('SHOT_PARTICIPANT_MISMATCH');
    }
    emit('shot',running,wall,event.id,event.teamId,event.playerId);
    if(event.outcome!=='goal')continue;
    emit('goal-whistle',running,wall,event.id,event.teamId,event.playerId);
    const restart=event.elapsedSeconds+1;
    if(restart===2700||restart===M1_CLOCK_END_SECONDS)continue;
    if(!(useDenseShotSource?
        restart%M1_V99_SECONDS_PER_SLOT===0:clockStep(restart)))
      return fail('ROSTER_REPLAY_MISMATCH');
    const group=changes.get(restart)??[];
    const signals={home:0,away:0};
    const boards=group.map((change,index)=>({
      change,index,offset:signals[change.side]++,
    })).sort((a,b)=>a.offset-b.offset||a.index-b.index);
    for(const {change,offset} of boards){
      emit('board-signal',running,wall+offset,
        change.sourceId,change.teamId,change.outPlayerId,
        change.inPlayerId);
    }
    for(const change of group){
      if(!replace(change,'substitution-applied',running,
        wall+goalPauseWallSeconds))return fail('ROSTER_REPLAY_MISMATCH');
      opportunities[change.side].add(restart);
    }
    changes.delete(restart);
    wall+=goalPauseWallSeconds;
    if(!advance(restart))return fail('ROSTER_REPLAY_MISMATCH');
    const concedingTeamId=event.teamId===f.homeClubId?
      f.awayClubId:f.homeClubId;
    emit('restart-kickoff',running,wall,event.id,concedingTeamId);
  }
  if(!half&&!halfTime())return fail('ROSTER_REPLAY_MISMATCH');
  if(kickoffPending){
    emit('second-half-kickoff',2700,wall);
    kickoffPending=false;
  }
  if(changes.size!==0||pendingFoulRestart!==null||
      !advance(M1_CLOCK_END_SECONDS)){
    return fail('ROSTER_REPLAY_MISMATCH');
  }
  emit('full-time',running,wall);
  const finalOnField={home:sorted(home),away:sorted(away)};
  for(const second of orderedSameSecond){
    const kickoff=events.find(e=>e.kind==='restart-kickoff'&&
      e.runningSeconds===second);
    const whistle=events.find(e=>e.kind==='synthetic-foul-whistle'&&
      e.runningSeconds===second);
    if(!kickoff||!whistle||kickoff.sequence>=whistle.sequence){
      return fail('ROSTER_REPLAY_MISMATCH');
    }
  }
  if(events.length>((independentClaims.length||keeperClaims.length)?341:
        collisionClaims.length?338:320)+intraphase.length+
        headClaims.length*2||
      completedIndependent.size!==independentByTime.size||
      completedKeeper.size!==keeperByTime.size||
      completedHead.size!==headByDecision.size||
      foulSeen.size!==foulTimes.size||
      !sameCanonicalValue(sorted(absent),source.offFieldAtFullTime)||
      !sameCanonicalValue(finalOnField,source.onFieldAtFullTime)||
      opportunities.home.size>3||opportunities.away.size>3){
    return fail('ROSTER_REPLAY_MISMATCH');
  }
  if(chronologyV2&&events.some((event,index)=>{
    const prior=events[index-1];
    return prior!==undefined&&
      (event.runningSeconds<prior.runningSeconds||
        event.wallSeconds<prior.wallSeconds||
        event.wallSeconds-event.runningSeconds<
          prior.wallSeconds-prior.runningSeconds);
  }))return fail('ROSTER_REPLAY_MISMATCH');
  if (trace) {
    // Source v8 has shot xG; legacy v23 timeline intentionally omits it.
    // This opt-in trace does not change any saved game or return schema.
    trace.shotXgMilli=source.report.home.xgMilli+source.report.away.xgMilli;
    trace.shotCount=source.report.home.shots+source.report.away.shots;
    trace.shotOnTargetCount=
      source.report.home.shotsOnTarget+source.report.away.shotsOnTarget;
    trace.openPlayGoals=
      source.report.home.goals+source.report.away.goals;
  }
  return{ok:true,schemaVersion:M1_V23_REFEREE_SCHEMA,
    rulesId:M1_V23_REFEREE_RULES,
    status:'GOAL_HALFTIME_AND_UNAUTHENTICATED_REFEREE_MEDICAL_CLAIMS',
    fixtureId:source.fixtureId,goalPauseWallSeconds,
    halfTimeWallSeconds,foulStoppageWallSeconds:
      foulPauseWallSeconds as number,generatedFoulStoppages:foulSeen.size,
    inPlayOpportunitiesUsed:{home:opportunities.home.size,
      away:opportunities.away.size},
    halfTimeSubstitutions:halfChanges,
    medicalActionCount:medical.length+intraphase.length,
    sourceRefereeEffects:effects,
    offFieldAtFullTime:sorted(absent),events,finalOnField,
    finalScore:{home:source.report.home.goals,away:source.report.away.goals},
    rngState:source.rngState,rngDraws:source.rngDraws,
    physicalDepartureTimingAuthenticated:false,
    otherRefereeStoppagesSupported:false,
    lateEntrySupported:false,ordinaryMedicalPresenceSupported:true,
    assertedRefereeDecisionsSupported:true,
    refereeAuthorityAuthenticated:false,medicalAuthorityAuthenticated:false,
    generatedDisciplineAndPenaltiesSupported:false,
    internallyVerifiedFoulStoppageCoachingSupported:true,
  };
}
type RefereeInputs=Parameters<typeof simulateRefereeWithTreatment> extends
  [boolean,...infer Inputs]?Inputs:never;

/** Schema 1 replay only: retain historically admitted source bytes. */
export function simulateM1V23RefereeWithTreatment(
  ...args:RefereeInputs
):M1V23RefereeRun{
  return simulateRefereeWithTreatment(false,...args);
}

/** Explicit new chronology; not a migration or a frozen-source switch. */
export function simulateM1V23RefereeWithTreatmentV2(
  ...args:RefereeInputs
):M1V23RefereeRunV2{
  const result=simulateRefereeWithTreatment(true,...args);
  return result.ok?{...result,schemaVersion:M1_V23_REFEREE_SCHEMA_V2,
    rulesId:M1_V23_REFEREE_RULES_V2}:result;
}

export function verifyM1V23RefereeWithTreatment(
  prematch:unknown,policy:unknown,commands:unknown,
  medicalActions:unknown,goalPauseWallSeconds:unknown,
  halfTimeWallSeconds:unknown,foulStopSeconds:unknown,
  foulPauseWallSeconds:unknown,candidate:unknown,
  useDenseShotSource=false,collisionSource:unknown=[],
  independentCollisionSource:unknown=[],intraphaseMedical:unknown=[],
  allowCheckpointIntraphaseReturn=false,
  singleKeeperInjurySource:unknown=[],
  suspectedHeadTraumaSource:unknown=[],
):boolean{
  if(!isPlainJsonTree(candidate))return false;
  const source=simulateM1V23RefereeWithTreatment(
    prematch,policy,commands,medicalActions,goalPauseWallSeconds,
    halfTimeWallSeconds,foulStopSeconds,foulPauseWallSeconds,
    undefined,useDenseShotSource,collisionSource,independentCollisionSource,
    intraphaseMedical,allowCheckpointIntraphaseReturn,
    singleKeeperInjurySource,suspectedHeadTraumaSource);
  return source.ok&&sameCanonicalValue(source,candidate);
}

/** A schema-1 result must never be treated as a schema-2 chronology. */
export function verifyM1V23RefereeWithTreatmentV2(
  ...[prematch,policy,commands,medicalActions,goalPauseWallSeconds,
    halfTimeWallSeconds,foulStopSeconds,foulPauseWallSeconds,candidate,
    useDenseShotSource,collisionSource,independentCollisionSource,
    intraphaseMedical,allowCheckpointIntraphaseReturn,
    singleKeeperInjurySource,suspectedHeadTraumaSource]:
    Parameters<typeof verifyM1V23RefereeWithTreatment>
):boolean{
  if(!isPlainJsonTree(candidate))return false;
  const source=simulateM1V23RefereeWithTreatmentV2(
    prematch,policy,commands,medicalActions,goalPauseWallSeconds,
    halfTimeWallSeconds,foulStopSeconds,foulPauseWallSeconds,
    undefined,useDenseShotSource,collisionSource,independentCollisionSource,
    intraphaseMedical,allowCheckpointIntraphaseReturn,
    singleKeeperInjurySource,suspectedHeadTraumaSource);
  return source.ok&&sameCanonicalValue(source,candidate);
}
