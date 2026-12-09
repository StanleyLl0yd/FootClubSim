import { snapshotReplayPrematch } from './match-contracts.js';
import { sameCanonicalValue } from './canonical-value.js';
import { M1_CLOCK_MAX_EVENTS, M1_CLOCK_STEP_SECONDS,
  M1_CLOCK_END_SECONDS, startM1Clock,
  M1_MODELLED_GOAL_STOP_SECONDS, M1_MODELLED_FOUL_STOP_SECONDS,
  M1_MODELLED_HALF_TIME_STOP_SECONDS, type M1PrematchInput }
  from './m1-clock.js';
import { isPlainJsonTree } from './plain-json-tree.js';
import { SeededRng, RNG_VERSION } from './rng.js';
import type { M1V7TemporaryMedicalAction }
  from './m1-v7-temporary-medical.js';
import { simulateM1V23RefereeWithTreatment,
  type M1V23RefereeRun, type M1V23SourceRejectionTrace,
  type M1V23UnsupportedSubreason }
  from './m1-v23-referee-treatment-source.js';

/**
 * Isolated v23: generated referee foul windows may include synthetic
 * temporary off-field treatment. The ONE v8 physical-XI source replay
 * excludes absent players before later shooter and foul selection.
 * Assessed injury/medical/referee authority remains unverified.
 */
export const M1_V23_COACH_SCHEMA = 1 as const;
export const M1_V23_COACH_RULES =
  'ifab-2026-27-internal-foul-temporary-treatment-subset' as const;
export const M1_V23_COACH_DOMAIN_SALT = 0x7f4a7c15 as const;
export const M1_V23_TREATMENT_DOMAIN_SALT = 0x5b33ab2d as const;
export const M1_V30_PAIRED_MEDICAL_DOMAIN_SALT = 0x6a5c21f9 as const;
export const M1_V35_AUTONOMOUS_COLLISION_SALT = 0x3ec752ab as const;
export const M1_V37_HEAD_TRAUMA_SALT = 0x25ba27c1 as const;
const AUTONOMOUS_COLLISION_TRIGGER=0.13;
const PAIRED_TREATMENT_TRIGGER = 0.2;
const CONDITIONAL_TREATMENT_TRIGGER = 0.28;
const TREATMENT_DRAWS_PER_PHASE = 3 as const;
const FOUL_TRIGGER = 0.2;
const DIRECT_RED_TRIGGER = 0.06;
const SUSPECTED_INJURY_TRIGGER = 0.03;
const REFEREE_DRAWS_PER_PHASE = 5 as const;
const MAX_PREMATCH_BYTES = 10_000_000;
type Side = 'home' | 'away';
type Sanction = 'caution' | 'direct-red' | 'injury-withdrawal';
export interface M1V23GeneratedIncident {
  readonly id: string;
  readonly decisionId: string;
  readonly sourceEventId: string;
  readonly elapsedSeconds: number;
  readonly teamId: string;
  readonly playerId: string;
  readonly offence: 'reckless-challenge' | 'serious-foul-play' |
    'suspected-noncontact-injury';
  readonly sanction: Sanction;
}
export type M1V23CoachError = 'INVALID_SOURCE' |
  'INVALID_HALF_TIME_COMMANDS' | 'INVALID_INPLAY_COMMANDS' |
  'NO_GENERATED_FOUL_STOPPAGE' | 'SOURCE_MATCH_REJECTED' |
  'REFEREE_REPLAY_MISMATCH';
export type M1V23CoachRun =
  | Readonly<{ ok: false; error: M1V23CoachError }>
  | Readonly<{
    ok: true;
    schemaVersion: typeof M1_V23_COACH_SCHEMA;
    rulesId: typeof M1_V23_COACH_RULES;
    status: 'INTERNAL_FOUL_TREATMENT_NOT_CALIBRATED';
    fixtureId: string;
    rngAlgorithmVersion: typeof RNG_VERSION;
    refereeRngSeed: number;
    refereeRngState: number;
    refereeRngDraws: number;
    generatedIncidents: readonly M1V23GeneratedIncident[];
    acceptedHalfTimeCommands: number;
    acceptedInPlayCommands: number;
    syntheticTreatmentActions: readonly M1V7TemporaryMedicalAction[];
    syntheticIntraphaseTreatmentActions?:readonly M1V7TemporaryMedicalAction[];
    syntheticTemporaryExitCount: number;
    syntheticTemporaryReturnCount: number;
    treatmentRngSeed: number;
    treatmentRngState: number;
    treatmentRngDraws: number;
    match: Extract<M1V23RefereeRun, { ok: true }>;
    inGameRefereeGenerated: true;
    externalRefereeAuthorityAuthenticated: false;
    syntheticFoulRatesCalibrated: false;
    specialGoalsGenerated: false;
    syntheticInjuryWithdrawalsGenerated: true;
    injuryDiagnosisAndRecoverySupported: false;
    syntheticTemporaryTreatmentSupported: true;
    externalMedicalAuthorityAuthenticated: false;
    halfTimeMedicalExceptionSupported: false;
    inPlayCoachingAtGeneratedFoulSupported: true;
    lateEntrySupported: false;
    arbitraryRestartSupported: false;
  }>;
/** Source-only v29 medical decisions. They assert no external clinical authority. */
export interface M1V29CausalAssessment {
  readonly incidentId: string;
  readonly offenderSourceEventId: string;
  readonly foulWhistleEventId: string;
  readonly foulRestartEventId: string;
  readonly patientTeamId: string;
  readonly patientPlayerId: string;
  readonly elapsedSeconds: number;
  /** Legacy v29 tag; 2026/27 Law 5 does NOT require quick completion. */
  readonly transition: 'on-field-quick' | 'off-field-return';
  readonly goalkeeperExceptionSource?: true;
  readonly sameWhistleSecondPatient?: true;
  readonly collisionOriginSource?: true;
  readonly collisionEventId?: string;
  readonly medicalExitEventId: string | null;
  readonly medicalReturnEventId: string | null;
  readonly simulatedMedicalNeed: true;
  readonly decisionSource: 'seeded-internal-medical-referee';
  readonly externalMedicalAuthorityAuthenticated: false;
}
export interface M1V35IndependentCollisionWitness {
  readonly id:string;readonly teamId:string;
  readonly firstPlayerId:string;readonly secondPlayerId:string;
  readonly elapsedSeconds:number;readonly whistleEventId:string;
  readonly collisionEventId:string;readonly restartEventId:string;
  readonly modelledNeedsOnFieldAttention:true;
  readonly externalMedicalAuthorityAuthenticated:false;
}
export interface M1V36IndependentKeeperInjuryWitness {
  readonly id:string;readonly teamId:string;readonly playerId:string;
  readonly elapsedSeconds:number;readonly whistleEventId:string;
  readonly injuryEventId:string;readonly restartEventId:string;
  readonly modelledNeedsOnFieldAttention:true;
  readonly externalMedicalAuthorityAuthenticated:false;
}
export interface M1V37HeadTraumaWitness {
  readonly id:string;readonly injuryDecisionId:string;
  readonly teamId:string;readonly playerId:string;
  readonly elapsedSeconds:number;
  readonly whistleEventId:string;readonly injuryEventId:string;
  readonly restartEventId:string;
  readonly modelledDisposition:'unresolved-no-return';
  readonly clinicalDiagnosisAuthenticated:false;
  readonly externalRefereeAuthorityAuthenticated:false;
}
export type M1V29CausalSourceRun =
  | Extract<M1V23CoachRun, {ok:false}>
  | (Extract<M1V23CoachRun, {ok:true}> &
      Readonly<{causalAssessments: readonly M1V29CausalAssessment[];
        autonomousCollisions?:readonly M1V35IndependentCollisionWitness[];
        autonomousSingleKeeperInjuries?:
          readonly M1V36IndependentKeeperInjuryWitness[];
        autonomousHeadTrauma?:readonly M1V37HeadTraumaWitness[]}>);
type AssessmentDraft = Readonly<{
  incidentId: string; patientTeamId: string; patientPlayerId: string;
  elapsedSeconds: number;
  transition: M1V29CausalAssessment['transition'];
  goalkeeperExceptionSource?: true;
  sameWhistleSecondPatient?: true;
  collisionOriginSource?: true;
}>;

const fail = (error: M1V23CoachError):
  M1V23CoachRun => ({ ok: false, error });
const isAction = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A separate, labelled deterministic RNG domain prevents cards/withdrawals
 * from consuming or shifting v8's five open-play draws per checkpoint.
 * These are TWO independent substreams of ONE causally evaluated match,
 * never separately calculated matches or concatenated results.
 */
export function simulateM1V23TemporaryTreatment(
  prematch: unknown, policy: unknown, halfTimeCommands: unknown = [],
  inPlayCommands: unknown = [],
): M1V23CoachRun {
  return simulateTreatmentCore(prematch, policy, halfTimeCommands,
    inPlayCommands, false);
}
export function simulateM1V29CausalMedicalSource(
  prematch: unknown, policy: unknown, halfTimeCommands: unknown = [],
  inPlayCommands: unknown = [], denseShotSource=false,
  goalkeeperOnFieldSource=false,multiPatientSource=false,
  collisionSource=false,autonomousCollisionSource=false,
  minuteReturnSource=false,singleKeeperInjurySource=false,
  headTraumaSource=false,
): M1V29CausalSourceRun {
  return simulateTreatmentCore(prematch, policy, halfTimeCommands,
    inPlayCommands, true, undefined, denseShotSource,
    goalkeeperOnFieldSource,multiPatientSource,collisionSource,
    autonomousCollisionSource,minuteReturnSource,
    singleKeeperInjurySource,headTraumaSource);
}
type M1V29InternalRejectionTrace={
  sourceError:Extract<M1V23RefereeRun,{ok:false}>['error']|null;
  sourceSubreason:M1V23UnsupportedSubreason|null;
  sourceShotXgMilli?:number;
  sourceShotCount?:number;
  sourceShotsOnTarget?:number;
  sourceOpenPlayGoals?:number;
};
/**
 * Research-only diagnostic. The main v29 return schema and seeded engine
 * are unchanged. Only typed internal source rejection codes are exposed.
 */
export function diagnoseM1V29SourceFailure(
  prematch:unknown,policy:unknown,halfTimeCommands:unknown=[],
  inPlayCommands:unknown=[],
): Readonly<{ok:true;error:null;sourceError:null;sourceSubreason:null}> |
  Readonly<{ok:false;error:M1V23CoachError;
    sourceError:M1V29InternalRejectionTrace['sourceError'];
    sourceSubreason:M1V23UnsupportedSubreason|null}> {
  const trace:M1V29InternalRejectionTrace={sourceError:null,sourceSubreason:null};
  const run=simulateTreatmentCore(prematch,policy,
    halfTimeCommands,inPlayCommands,true,trace);
  return run.ok?
    {ok:true,error:null,sourceError:null,sourceSubreason:null}:
    {ok:false,error:run.error,sourceError:trace.sourceError,
      sourceSubreason:trace.sourceSubreason};
}
/**
 * Opt-in internal xG observation, extracted from the EXACT validated v8
 * source used by a single v29 causal match. It never appears in v29 output.
 * NOT independently observed xG, not real football shot data.
 */
export function inspectM1V29SourceOpenPlayXg(
  prematch:unknown,policy:unknown,halfTimeCommands:unknown=[],
  inPlayCommands:unknown=[],
):Readonly<
  {ok:false;error:M1V23CoachError|'SOURCE_MODEL_XG_INVARIANT_FAILED'} |
  {ok:true;schemaVersion:1;status:'INTERNAL_V8_OPEN_PLAY_XG_NOT_CALIBRATED';
    fixtureId:string;sourceShots:number;sourceOpenPlayGoals:number;
    sourceOpenPlayXgMilli:number;fullSourceReplayVerified:true;
    independentRealXgReferenceAvailable:false;modelNotTuned:true}
>{
  const trace:M1V29InternalRejectionTrace={
    sourceError:null,sourceSubreason:null,
  };
  const run=simulateTreatmentCore(prematch,policy,
    halfTimeCommands,inPlayCommands,true,trace);
  if(!run.ok)return {ok:false,error:run.error};
  const shots=run.match.events.filter(x=>x.kind==='shot').length;
  const score=run.match.finalScore.home+run.match.finalScore.away;
  if(!Number.isSafeInteger(trace.sourceShotXgMilli)||
      (trace.sourceShotXgMilli as number)<0||
      trace.sourceShotCount!==shots||
      trace.sourceOpenPlayGoals!==score||
      score>shots) {
    return {ok:false,error:'SOURCE_MODEL_XG_INVARIANT_FAILED'};
  }
  return {
    ok:true,schemaVersion:1,
    status:'INTERNAL_V8_OPEN_PLAY_XG_NOT_CALIBRATED',
    fixtureId:run.fixtureId,sourceShots:shots,
    sourceOpenPlayGoals:score,
    sourceOpenPlayXgMilli:trace.sourceShotXgMilli as number,
    fullSourceReplayVerified:true,
    independentRealXgReferenceAvailable:false,
    modelNotTuned:true,
  };
}
/**
 * Read-only v88 research: count exactly the shots-on-target in the same
 * fully replayed v8 source that v29 already uses. No save or event changes.
 */
export function inspectM1V88SourceShotOnTarget(
  prematch:unknown,policy:unknown,halfTimeCommands:unknown=[],
  inPlayCommands:unknown=[],
):Readonly<
  {ok:false;error:M1V23CoachError|'SOURCE_SHOT_TARGET_INVARIANT_FAILED'} |
  {ok:true;schemaVersion:1;
    status:'SOURCE_V88_SHOT_TARGET_TRACE_NOT_INDEPENDENT_CALIBRATION';
    fixtureId:string;sourceShots:number;sourceShotsOnTarget:number;
    sourceOpenPlayGoals:number;sourceOpenPlayXgMilli:number;
    fullyReplayedV8PhysicalXi:true;
    historicalSaveAndRngUnchanged:true;
    realWorldShotDefinitionVerified:false}
>{
  const trace:M1V29InternalRejectionTrace={
    sourceError:null,sourceSubreason:null,
  };
  const run=simulateTreatmentCore(prematch,policy,
    halfTimeCommands,inPlayCommands,true,trace);
  if(!run.ok)return {ok:false,error:run.error};
  const sourceShots=run.match.events.filter(x=>x.kind==='shot').length;
  const sourceOpenPlayGoals=
    run.match.finalScore.home+run.match.finalScore.away;
  const target=trace.sourceShotsOnTarget;
  if(trace.sourceShotCount!==sourceShots||
      !Number.isSafeInteger(target)||
      (target as number)<0||
      (target as number)>sourceShots||
      sourceOpenPlayGoals>(target as number)||
      trace.sourceOpenPlayGoals!==sourceOpenPlayGoals||
      !Number.isSafeInteger(trace.sourceShotXgMilli)||
      (trace.sourceShotXgMilli as number)<0) {
    return {ok:false,error:'SOURCE_SHOT_TARGET_INVARIANT_FAILED'};
  }
  return{
    ok:true,schemaVersion:1,
    status:'SOURCE_V88_SHOT_TARGET_TRACE_NOT_INDEPENDENT_CALIBRATION',
    fixtureId:run.fixtureId,sourceShots,
    sourceShotsOnTarget:target as number,
    sourceOpenPlayGoals,
    sourceOpenPlayXgMilli:trace.sourceShotXgMilli as number,
    fullyReplayedV8PhysicalXi:true,
    historicalSaveAndRngUnchanged:true,
    realWorldShotDefinitionVerified:false,
  };
}
function simulateTreatmentCore(
  prematch: unknown, policy: unknown, halfTimeCommands: unknown,
  inPlayCommands: unknown, causalMode: false,
  trace?:M1V29InternalRejectionTrace,denseShotSource?:boolean,
  goalkeeperOnFieldSource?:boolean,multiPatientSource?:boolean,
  collisionSource?:boolean,autonomousCollisionSource?:boolean,
  minuteReturnSource?:boolean,singleKeeperInjurySource?:boolean,
  headTraumaSource?:boolean,
): M1V23CoachRun;
function simulateTreatmentCore(
  prematch: unknown, policy: unknown, halfTimeCommands: unknown,
  inPlayCommands: unknown, causalMode: true,
  trace?:M1V29InternalRejectionTrace,denseShotSource?:boolean,
  goalkeeperOnFieldSource?:boolean,multiPatientSource?:boolean,
  collisionSource?:boolean,autonomousCollisionSource?:boolean,
  minuteReturnSource?:boolean,singleKeeperInjurySource?:boolean,
  headTraumaSource?:boolean,
): M1V29CausalSourceRun;
function simulateTreatmentCore(
  prematch: unknown, policy: unknown, halfTimeCommands: unknown,
  inPlayCommands: unknown, causalMode: boolean,
  trace?:M1V29InternalRejectionTrace,denseShotSource=false,
  goalkeeperOnFieldSource=false,multiPatientSource=false,
  collisionSource=false,autonomousCollisionSource=false,
  minuteReturnSource=false,singleKeeperInjurySource=false,
  headTraumaSource=false,
): M1V23CoachRun | M1V29CausalSourceRun {
  try {
    if (Array.isArray(halfTimeCommands) && halfTimeCommands.length > 10) {
      return fail('INVALID_HALF_TIME_COMMANDS');
    }
    if (Array.isArray(inPlayCommands) && inPlayCommands.length > 10) {
      return fail('INVALID_INPLAY_COMMANDS');
    }
  } catch {
    return fail('INVALID_SOURCE');
  }
  if (!isPlainJsonTree(prematch) || !isPlainJsonTree(policy) ||
      !isPlainJsonTree(halfTimeCommands) ||
      !isPlainJsonTree(inPlayCommands)) {
    return fail('INVALID_SOURCE');
  }
  let input: M1PrematchInput;
  let requested: unknown;
  let additional: unknown;
  try {
    const encoded = JSON.stringify(prematch);
    const commandText = JSON.stringify(halfTimeCommands);
    const inPlayText = JSON.stringify(inPlayCommands);
    if (encoded.length > MAX_PREMATCH_BYTES ||
        commandText.length > 1_000_000 || inPlayText.length > 1_000_000) {
      return fail('INVALID_SOURCE');
    }
    input = snapshotReplayPrematch(JSON.parse(encoded)) as M1PrematchInput;
    requested = JSON.parse(commandText) as unknown;
    additional = JSON.parse(inPlayText) as unknown;
  } catch {
    return fail('INVALID_SOURCE');
  }
  if((collisionSource&&!multiPatientSource)||
      (autonomousCollisionSource&&(!causalMode||!denseShotSource))||
      (minuteReturnSource&&(!causalMode||!denseShotSource||
        !autonomousCollisionSource))||
      (singleKeeperInjurySource&&(!minuteReturnSource||
        !goalkeeperOnFieldSource))||
      (headTraumaSource&&(!singleKeeperInjurySource||
        !causalMode||!denseShotSource)))
    return fail('INVALID_SOURCE');
  const gate = startM1Clock(input);
  if (!gate.ok) return fail('INVALID_SOURCE');
  if (!Array.isArray(requested) || requested.length > 10 ||
      requested.some(a => !isAction(a) ||
        a.kind !== 'substitute-normal' ||
        a.elapsedSeconds !== 2700 || a.stoppage !== 'half-time')) {
    return fail('INVALID_HALF_TIME_COMMANDS');
  }
  if (!Array.isArray(additional) || additional.length > 10 ||
      additional.some(a => !isAction(a) ||
        a.kind !== 'substitute-normal' ||
        typeof a.elapsedSeconds !== 'number' ||
        !Number.isSafeInteger(a.elapsedSeconds) ||
        a.elapsedSeconds <= 0 ||
        a.elapsedSeconds >= M1_CLOCK_END_SECONDS ||
        a.elapsedSeconds === 2700 ||
        a.elapsedSeconds % M1_CLOCK_STEP_SECONDS !== 0 ||
        a.stoppage !== 'referee-authorized')) {
    return fail('INVALID_INPLAY_COMMANDS');
  }
  const extraByTime = new Map<number, Record<string, unknown>[]>();
  for (const a of additional as Record<string, unknown>[]) {
    const second = a.elapsedSeconds as number;
    const list = extraByTime.get(second) ?? [];
    list.push(a);
    extraByTime.set(second, list);
  }
  const seed = ((gate.state.rngSeed ^ M1_V23_COACH_DOMAIN_SALT) >>> 0)
    || 0x9e3779b9;
  const rng = new SeededRng(seed);
  const treatmentSeed = (
    (gate.state.rngSeed ^ M1_V23_TREATMENT_DOMAIN_SALT) >>> 0
  ) || 0x9e3779b9;
  const treatmentRng = new SeededRng(treatmentSeed);
  const pairedSeed=((gate.state.rngSeed^
    M1_V30_PAIRED_MEDICAL_DOMAIN_SALT)>>>0)||0x9e3779b9;
  const pairedRng=multiPatientSource?new SeededRng(pairedSeed):null;
  const autonomousSeed=((gate.state.rngSeed^
    M1_V35_AUTONOMOUS_COLLISION_SALT)>>>0)||0x9e3779b9;
  const autonomousRng=autonomousCollisionSource?
    new SeededRng(autonomousSeed):null;
  const clubIds = {
    home: input.fixture.homeClubId, away: input.fixture.awayClubId,
  };
  const players = new Map(input.catalog.players.map(p =>
    [p.id, p.primaryPosition]));
  const active = {
    home: new Set(input.homeLineup.starters),
    away: new Set(input.awayLineup.starters),
  };
  // Historical v23/v29 mode has exactly one pending patient. The opt-in
  // multi-patient mode may add one independent second patient per whistle.
  type Pending={side:Side;playerId:string;returnAt:number};
  let pending:Pending|null=null,extraPending:Pending|null=null;
  const treatment: M1V7TemporaryMedicalAction[] = [];
  const intraphaseTreatment:M1V7TemporaryMedicalAction[]=[];
  let treatmentExits = 0;
  let treatmentReturns = 0;
  function completeDueReturn(second: number, phase: number): void {
    // The primary action stays first, preserving every legacy event ID.
    for(const ordinal of [1,2] as const){
      const due=ordinal===1?pending:extraPending;
      if(due===null||
          (minuteReturnSource?due.returnAt>second:due.returnAt!==second))
        continue;
      const at=minuteReturnSource?due.returnAt:second;
      const action:M1V7TemporaryMedicalAction={
        schemaVersion:1,
        id:(ordinal===1?(causalMode?'m1-v29-return-':'m1-v23-return-'):
          'm1-v30-pair-return-')+(phase+1),
        fixtureId:input.fixture.id,teamId:clubIds[due.side],
        playerId:due.playerId,elapsedSeconds:at,
        kind:'treatment-return',returnContext:'running-clock',
        ballInPlay:true,entryBoundary:'touchline',
        refereeSignalId:'m1-v23-unverified-synthetic-signal',
      };
      if(minuteReturnSource)intraphaseTreatment.push(action);
      else treatment.push(action);
      active[due.side].add(due.playerId);
      if(ordinal===1)pending=null;else extraPending=null;
      treatmentReturns++;
    }
  }
  const cautions = new Set<string>();
  const commands: unknown[] = [];
  const incidents: Omit<M1V23GeneratedIncident, 'sourceEventId'>[] = [];
  const foulTimes: number[] = [];
  const drafts: AssessmentDraft[] = [];
  const collisionPairs:{elapsedSeconds:number;teamId:string;
    firstPlayerId:string;secondPlayerId:string}[]=[];
  const autonomousPairs:{
    id:string;elapsedSeconds:number;teamId:string;
    firstPlayerId:string;secondPlayerId:string}[]=[];
  const standaloneKeeperInjuries:{
    id:string;elapsedSeconds:number;teamId:string;playerId:string}[]=[];
  let acceptedInPlayCommands = 0;
  function applyGeneratedStopCommands(second:number):boolean{
    for(const action of extraByTime.get(second)??[]){
      const coachSide:Side|null=action.teamId===clubIds.home?'home':
        action.teamId===clubIds.away?'away':null;
      const leaving=action.outPlayerId,entering=action.inPlayerId;
      if(!coachSide||typeof leaving!=='string'||
          typeof entering!=='string'||
          !active[coachSide].has(leaving)||
          active[coachSide].has(entering))return false;
      active[coachSide].delete(leaving);
      active[coachSide].add(entering);
      commands.push(action);
      acceptedInPlayCommands++;
    }
    return true;
  }
  for (let phase = 0; phase < M1_CLOCK_MAX_EVENTS; phase++) {
    const second = phase * M1_CLOCK_STEP_SECONDS;
    // Return at T+60 before selecting the next checkpoint's actors.
    if(minuteReturnSource)completeDueReturn(second,phase);
    // Fixed draw budget even if there is no offence or an ineligible team.
    const trigger = rng.nextFloat();
    const teamDraw = rng.nextFloat();
    const playerDraw = rng.nextFloat();
    const severity = rng.nextFloat();
    const injuryTrigger = rng.nextFloat();
    // Independent, fixed-budget exploratory medical random substream.
    const treatmentRoll = treatmentRng.nextFloat();
    const treatmentTeamRoll = treatmentRng.nextFloat();
    const treatmentPlayerRoll = treatmentRng.nextFloat();
    // Fixed independent v3 budget: old seeded foul/treatment RNGs unchanged.
    const pairRoll=pairedRng?.nextFloat()??1;
    const pairedPlayerRoll=pairedRng?.nextFloat()??0;
    const independentTrigger=autonomousRng?.nextFloat()??1;
    const independentSide=autonomousRng?.nextFloat()??0;
    const independentFirst=autonomousRng?.nextFloat()??0;
    const independentSecond=autonomousRng?.nextFloat()??0;
    const independentKeeper=autonomousRng?.nextFloat()??0;
    if (second === 2700) {
      // The one approved coach checkpoint is applied BEFORE all later
      // generated sanctions and shots. v17/v8 still performs full team,
      // actor, bench, foreigner and five-substitution admission.
      for (const action of requested as Record<string, unknown>[]) {
        const side: Side | null = action.teamId === clubIds.home ? 'home' :
          action.teamId === clubIds.away ? 'away' : null;
        const leaving = action.outPlayerId;
        const entering = action.inPlayerId;
        if (!side || typeof leaving !== 'string' ||
            typeof entering !== 'string' ||
            !active[side].has(leaving) || active[side].has(entering)) {
          return fail('INVALID_HALF_TIME_COMMANDS');
        }
        active[side].delete(leaving);
        active[side].add(entering);
        commands.push(action);
      }
      completeDueReturn(second, phase);
      continue;
    }
    // No events at kickoff or half-time. Never fabricate physical injury
    // evidence: this is a labelled synthetic withdrawal hypothesis only.
    const injuryIncident = trigger >= FOUL_TRIGGER &&
      injuryTrigger < SUSPECTED_INJURY_TRIGGER;
    if (phase === 0 || second === 2700 ||
        (trigger >= FOUL_TRIGGER && !injuryIncident)) {
      // A normal goal restart is a legal coach checkpoint. Its whistle
      // must be derived from the SAME seeded physical source BEFORE the
      // requested replacement changes any later referee or shot choices.
      // Forecasting is only needed for an explicitly requested in-play
      // command; the automatic match and RNG budget remain unchanged.
      if(phase>0&&second!==2700&&extraByTime.has(second)){
        const prior=simulateM1V23RefereeWithTreatment(
          input,policy,commands,treatment,
          causalMode?M1_MODELLED_GOAL_STOP_SECONDS:0,
          M1_MODELLED_HALF_TIME_STOP_SECONDS,foulTimes,
          M1_MODELLED_FOUL_STOP_SECONDS,undefined,denseShotSource,
          [],[],intraphaseTreatment,minuteReturnSource);
        if(!prior.ok||!prior.events.some(e=>
          e.kind==='goal-whistle'&&e.runningSeconds===second-1))
          return fail('NO_GENERATED_FOUL_STOPPAGE');
        if(!applyGeneratedStopCommands(second))
          return fail('INVALID_INPLAY_COMMANDS');
      }
      if(autonomousCollisionSource&&autonomousPairs.length===0&&
          standaloneKeeperInjuries.length===0&&
          phase>0&&second!==2700&&!injuryIncident&&
          !extraByTime.has(second)&&
          independentTrigger<AUTONOMOUS_COLLISION_TRIGGER){
        const victimSide:Side=independentSide<0.5?'home':'away';
        const playersHere=[...active[victimSide]].sort();
        const outfield=playersHere.filter(id=>players.get(id)!=='GK');
        const goalkeepers=playersHere.filter(id=>players.get(id)==='GK');
        if(singleKeeperInjurySource&&goalkeepers.length===1&&
            independentKeeper<0.25){
          standaloneKeeperInjuries.push({
            id:'m1-v36-keeper-'+(phase+1),
            elapsedSeconds:second,teamId:clubIds[victimSide],
            playerId:goalkeepers[0]!});
        }else if(outfield.length>=2&&goalkeepers.length===1){
          const first=independentKeeper<
            (singleKeeperInjurySource?0.625:0.5)?
            goalkeepers[0]!:
            outfield[Math.floor(independentFirst*outfield.length)]!;
          const rest=outfield.filter(id=>id!==first);
          const secondPlayer=rest[
            Math.floor(independentSecond*rest.length)]!;
          autonomousPairs.push({
            id:'m1-v35-autonomous-'+(phase+1),
            elapsedSeconds:second,teamId:clubIds[victimSide],
            firstPlayerId:first,secondPlayerId:secondPlayer});
        }
      }
      completeDueReturn(second, phase);
      continue;
    }
    const side: Side = teamDraw < 0.5 ? 'home' : 'away';
    const candidates = [...active[side]].filter(id =>
      players.get(id) !== 'GK').sort();
    if (candidates.length === 0) {
      completeDueReturn(second, phase);
      continue;
    }
    const playerId = candidates[Math.floor(playerDraw * candidates.length)]!;
    const victimSide: Side = side === 'home' ? 'away' : 'home';
    const atWhistleOpponents = [...active[victimSide]].sort();
    const kind: Sanction = injuryIncident ? 'injury-withdrawal' :
      severity < DIRECT_RED_TRIGGER && active[side].size > 7 ?
        'direct-red' : 'caution';
    // No kind of irreversible withdrawal may reduce the team below seven.
    if (active[side].size <= 7 &&
        (kind !== 'caution' || cautions.has(playerId))) {
      completeDueReturn(second, phase);
      continue;
    }
    const id = 'm1-v23-ref-' + (phase + 1);
    commands.push({
      schemaVersion: 1, id, fixtureId: input.fixture.id,
      teamId: clubIds[side], playerId, elapsedSeconds: second,
      kind, origin: kind === 'injury-withdrawal' ?
        'trusted-medical' : 'trusted-referee',
    });
    incidents.push({
      id: 'm1-v23-foul-' + (phase + 1), decisionId: id,
      elapsedSeconds: second, teamId: clubIds[side], playerId,
      offence: kind === 'injury-withdrawal' ?
        'suspected-noncontact-injury' : kind === 'direct-red' ?
          'serious-foul-play' : 'reckless-challenge', sanction: kind,
    });
    if (kind !== 'caution' || cautions.has(playerId)) {
      active[side].delete(playerId);
      cautions.delete(playerId);
    } else {
      cautions.add(playerId);
    }
    if (kind !== 'injury-withdrawal') {
      foulTimes.push(second);
      if(!applyGeneratedStopCommands(second))
        return fail('INVALID_INPLAY_COMMANDS');
      if (causalMode) {
        // The offender and patient must be on opposing physical XIs at
        // the SAME whistle. Never infer a patient from the card alone.
        if (pending === null && extraPending === null && treatmentRoll <
            CONDITIONAL_TREATMENT_TRIGGER) {
          const initialStarters = victimSide === 'home' ?
            input.homeLineup.starters : input.awayLineup.starters;
          const eligible = atWhistleOpponents.filter(id =>
            active[victimSide].has(id) &&
            (goalkeeperOnFieldSource || players.get(id) !== 'GK') &&
            initialStarters.includes(id));
          if (eligible.length > 0) {
            const patient = eligible[
              Math.floor(treatmentPlayerRoll * eligible.length)]!;
            // A seeded on-field choice, not an IFAB treatment-time gate.
            const goalkeeperPatient = players.get(patient) === 'GK';
            // New opt-in source: the assessed keeper never leaves play.
            const modelledOnField = goalkeeperPatient ||
              treatmentTeamRoll < 0.5;
            const canLeave = second !== 2400 && second < 5100 &&
              active[victimSide].size > 7;
            if (modelledOnField || canLeave) {
              drafts.push({
                incidentId: 'm1-v23-foul-' + (phase + 1),
                patientTeamId: clubIds[victimSide],
                patientPlayerId: patient, elapsedSeconds: second,
                transition: modelledOnField ? 'on-field-quick' : 'off-field-return',
                ...(goalkeeperPatient ? {goalkeeperExceptionSource: true as const} : {}),
              });
              if (!modelledOnField) {
                treatment.push({
                  schemaVersion: 1, id: 'm1-v29-exit-' + (phase + 1),
                  fixtureId: input.fixture.id,
                  teamId: clubIds[victimSide], playerId: patient,
                  elapsedSeconds: second, kind: 'treatment-exit',
                  reason: 'medical-staff-entered',
                  restartAtRunningSeconds: second,
                });
                active[victimSide].delete(patient);
                pending = {side: victimSide, playerId: patient,
                  returnAt:second+(minuteReturnSource?60:
                    M1_CLOCK_STEP_SECONDS)};
                treatmentExits++;
              }
              // Version-3 hypothetical two-patient *same-whistle* event.
              // No claim that a collision, medical diagnosis or actual
              // referee permission was independently observed.
              if(multiPatientSource&&eligible.length>=2&&
                  pairRoll<PAIRED_TREATMENT_TRIGGER){
                const otherPatients=eligible.filter(id=>id!==patient);
                const nextPatient=otherPatients[
                  Math.floor(pairedPlayerRoll*otherPatients.length)]!;
                const secondKeeper=players.get(nextPatient)==='GK';
                if(collisionSource){
                  const current=drafts.at(-1)!;
                  drafts[drafts.length-1]={
                    ...current,collisionOriginSource:true};
                  collisionPairs.push({
                    elapsedSeconds:second,teamId:clubIds[victimSide],
                    firstPlayerId:patient,secondPlayerId:nextPatient});
                }
                const secondCanLeave=!modelledOnField&&!secondKeeper&&
                  active[victimSide].size>7;
                drafts.push({
                  incidentId:'m1-v23-foul-'+(phase+1),
                  patientTeamId:clubIds[victimSide],
                  patientPlayerId:nextPatient,elapsedSeconds:second,
                  transition:secondCanLeave?'off-field-return':'on-field-quick',
                  sameWhistleSecondPatient:true,
                  ...(collisionSource?{collisionOriginSource:true as const}:{}),
                  ...(secondKeeper?{goalkeeperExceptionSource:true as const}:{}),
                });
                if(secondCanLeave){
                  treatment.push({
                    schemaVersion:1,id:'m1-v30-pair-exit-'+(phase+1),
                    fixtureId:input.fixture.id,teamId:clubIds[victimSide],
                    playerId:nextPatient,elapsedSeconds:second,
                    kind:'treatment-exit',reason:'medical-staff-entered',
                    restartAtRunningSeconds:second,
                  });
                  active[victimSide].delete(nextPatient);
                  extraPending={side:victimSide,playerId:nextPatient,
                    returnAt:second+(minuteReturnSource?60:
                      M1_CLOCK_STEP_SECONDS)};
                  treatmentExits++;
                }
              }
            }
          }
        }
      } else {
      // A new, medically absent outfielder is selected ONLY at an
      // internally generated foul stoppage. A 300-second absence suffices
      // for the narrow IFAB one-minute post-restart test; this is NOT an
      // observed injury, diagnosis, or real referee instruction.
      if (pending === null &&
          treatmentRoll < CONDITIONAL_TREATMENT_TRIGGER &&
          second !== 2400 && second < 5100) {
        const treatmentSide: Side =
          treatmentTeamRoll < 0.5 ? 'home' : 'away';
        const initialStarters = treatmentSide === 'home' ?
          input.homeLineup.starters : input.awayLineup.starters;
        const eligible = [...active[treatmentSide]]
          .filter(id => players.get(id) !== 'GK' &&
            initialStarters.includes(id)).sort();
        if (active[treatmentSide].size > 7 && eligible.length > 0) {
          const player = eligible[
            Math.floor(treatmentPlayerRoll * eligible.length)]!;
          treatment.push({
            schemaVersion: 1, id: 'm1-v23-exit-' + (phase + 1),
            fixtureId: input.fixture.id, teamId: clubIds[treatmentSide],
            playerId: player, elapsedSeconds: second,
            kind: 'treatment-exit', reason: 'medical-staff-entered',
            restartAtRunningSeconds: second,
          });
          active[treatmentSide].delete(player);
          pending = { side: treatmentSide, playerId: player,
            returnAt: second + M1_CLOCK_STEP_SECONDS };
          treatmentExits++;
        }
      }
      }
    }
    completeDueReturn(second, phase);
  }
  if (acceptedInPlayCommands !== additional.length) {
    return fail('NO_GENERATED_FOUL_STOPPAGE');
  }
  // v8 opt-in: independently sampled head-injury SUSPICION, not a diagnosis.
  // Legacy v2-v7 generated incidents and RNG draws remain unchanged.
  const headClaims:{id:string;injuryDecisionId:string;
    elapsedSeconds:number;teamId:string;playerId:string}[]=[];
  if(headTraumaSource){
    const injuries=incidents.filter(i=>i.sanction==='injury-withdrawal');
    if(injuries.length){
      const seed=((gate.state.rngSeed^M1_V37_HEAD_TRAUMA_SALT)>>>0)||
        0x9e3779b9;
      const isolated=new SeededRng(seed);
      if(isolated.nextFloat()<0.8){
        const selected=injuries[Math.floor(isolated.nextFloat()*
          injuries.length)]!;
        headClaims.push({
          id:'m1-v37-head-'+
            (selected.elapsedSeconds/M1_CLOCK_STEP_SECONDS+1),
          injuryDecisionId:selected.decisionId,
          elapsedSeconds:selected.elapsedSeconds,
          teamId:selected.teamId,playerId:selected.playerId});
      }
    }
  }
  // Source v8 evaluates exactly one match with generated decisions
  // and authenticated-internally stoppage-gated coach substitutions.
  const sourceTrace:M1V23SourceRejectionTrace={subreason:null};
  const match = simulateM1V23RefereeWithTreatment(
    input, policy, commands, treatment,
    causalMode?M1_MODELLED_GOAL_STOP_SECONDS:0,
    M1_MODELLED_HALF_TIME_STOP_SECONDS,foulTimes,
    M1_MODELLED_FOUL_STOP_SECONDS,sourceTrace,denseShotSource,
    collisionPairs,autonomousPairs,intraphaseTreatment,
    minuteReturnSource,standaloneKeeperInjuries,headClaims,
  );
  if(trace){
    trace.sourceSubreason=sourceTrace.subreason;
    if(sourceTrace.shotXgMilli!==undefined)
      trace.sourceShotXgMilli=sourceTrace.shotXgMilli;
    if(sourceTrace.shotCount!==undefined)
      trace.sourceShotCount=sourceTrace.shotCount;
    if(sourceTrace.shotOnTargetCount!==undefined)
      trace.sourceShotsOnTarget=sourceTrace.shotOnTargetCount;
    if(sourceTrace.openPlayGoals!==undefined)
      trace.sourceOpenPlayGoals=sourceTrace.openPlayGoals;
  }
  if (!match.ok) {
    if (trace) trace.sourceError=match.error;
    return fail('SOURCE_MATCH_REJECTED');
  }
  const decisions = match.events.filter(e =>
    e.kind === 'caution' || e.kind === 'second-yellow-dismissal' ||
    e.kind === 'straight-red-dismissal' || e.kind === 'injury-withdrawal');
  if (decisions.length !== incidents.length) {
    return fail('REFEREE_REPLAY_MISMATCH');
  }
  const generatedIncidents: M1V23GeneratedIncident[] = [];
  for (let i = 0; i < incidents.length; i++) {
    const incident = incidents[i]!;
    const event = decisions[i]!;
    if (event.runningSeconds !== incident.elapsedSeconds ||
        event.teamId !== incident.teamId ||
        event.playerId !== incident.playerId ||
        (event.kind === 'straight-red-dismissal') !==
          (incident.sanction === 'direct-red') ||
        (event.kind === 'injury-withdrawal') !==
          (incident.sanction === 'injury-withdrawal')) {
      return fail('REFEREE_REPLAY_MISMATCH');
    }
    generatedIncidents.push({ ...incident, sourceEventId: event.id });
  }
  const assessments: M1V29CausalAssessment[] = [];
  if (causalMode) {
    for (const draft of drafts) {
      const incident = generatedIncidents.find(e => e.id === draft.incidentId);
      const decision = match.events.find(e =>
        e.id === incident?.sourceEventId);
      const whistle = match.events.find(e =>
        e.kind === 'synthetic-foul-whistle' &&
        e.sourceEventId === decision?.sourceEventId);
      const restart = match.events.find(e =>
        e.kind === 'synthetic-foul-restart' &&
        e.sourceEventId === decision?.sourceEventId);
      const side = draft.patientTeamId === clubIds.home ? 'home' : 'away';
      const offenderSide = side === 'home' ? 'away' : 'home';
      const collision=draft.collisionOriginSource?
        match.events.find(e=>
          e.kind==='synthetic-same-team-collision'&&
          e.sourceEventId===decision?.sourceEventId&&
          e.runningSeconds===draft.elapsedSeconds&&
          e.teamId===draft.patientTeamId&&
          (e.playerId===draft.patientPlayerId||
            e.collisionPartnerPlayerId===draft.patientPlayerId)):undefined;
      const departure = match.events.find(e =>
        e.kind === 'treatment-exit' &&
        e.runningSeconds === draft.elapsedSeconds &&
        e.playerId === draft.patientPlayerId &&
        e.teamId === draft.patientTeamId);
      const returnEvent = match.events.find(e =>
        e.kind === 'treatment-return' &&
        e.runningSeconds === draft.elapsedSeconds +
          (minuteReturnSource?60:M1_CLOCK_STEP_SECONDS) &&
        e.playerId === draft.patientPlayerId &&
        e.teamId === draft.patientTeamId);
      if (!incident || !decision || !whistle || !restart ||
          (draft.collisionOriginSource&&!collision) ||
          incident.sanction === 'injury-withdrawal' ||
          whistle.runningSeconds !== draft.elapsedSeconds ||
          decision.runningSeconds !== draft.elapsedSeconds ||
          restart.runningSeconds !== draft.elapsedSeconds ||
          !whistle.onField[side].includes(draft.patientPlayerId) ||
          !whistle.onField[offenderSide].includes(incident.playerId) ||
          !(whistle.sequence < decision.sequence &&
            decision.sequence < restart.sequence) ||
          (draft.transition === 'on-field-quick' &&
            (departure !== undefined || returnEvent !== undefined ||
              !restart.onField[side].includes(draft.patientPlayerId))) ||
          (draft.transition === 'off-field-return' &&
            (!departure || !returnEvent ||
              !(decision.sequence < departure.sequence &&
                departure.sequence < restart.sequence &&
                restart.sequence < returnEvent.sequence) ||
              departure.onField[side].includes(draft.patientPlayerId) ||
              !returnEvent.onField[side].includes(draft.patientPlayerId)))) {
        return fail('REFEREE_REPLAY_MISMATCH');
      }
      assessments.push({
        ...draft, offenderSourceEventId: decision.id,
        foulWhistleEventId: whistle.id, foulRestartEventId: restart.id,
        medicalExitEventId: departure?.id ?? null,
        medicalReturnEventId: returnEvent?.id ?? null,
        ...(collision?{collisionEventId:collision.id}:{}),
        simulatedMedicalNeed: true,
        decisionSource: 'seeded-internal-medical-referee',
        externalMedicalAuthorityAuthenticated: false,
      });
    }
  }
  const independentEvidence:M1V35IndependentCollisionWitness[]=[];
  if(causalMode&&autonomousCollisionSource){
    for(const independent of autonomousPairs){
      const triple=match.events.filter(e=>
        e.sourceEventId===independent.id&&
        e.runningSeconds===independent.elapsedSeconds);
      const [whistle,collision,restart]=triple;
      if(triple.length!==3||!whistle||!collision||!restart||
          whistle.kind!=='synthetic-medical-whistle'||
          collision.kind!=='synthetic-same-team-collision'||
          restart.kind!=='synthetic-medical-restart'||
          !(whistle.sequence<collision.sequence&&
            collision.sequence<restart.sequence)||
          collision.teamId!==independent.teamId||
          collision.playerId!==independent.firstPlayerId||
          collision.collisionPartnerPlayerId!==independent.secondPlayerId||
          whistle.teamId!==independent.teamId||
          restart.teamId!==independent.teamId)
        return fail('REFEREE_REPLAY_MISMATCH');
      independentEvidence.push({
        ...independent,whistleEventId:whistle.id,
        collisionEventId:collision.id,restartEventId:restart.id,
        modelledNeedsOnFieldAttention:true,
        externalMedicalAuthorityAuthenticated:false});
    }
  }
  const keeperEvidence:M1V36IndependentKeeperInjuryWitness[]=[];
  if(causalMode&&singleKeeperInjurySource){
    for(const keeper of standaloneKeeperInjuries){
      const triple=match.events.filter(e=>
        e.sourceEventId===keeper.id&&
        e.runningSeconds===keeper.elapsedSeconds);
      const [whistle,injury,restart]=triple;
      const side=keeper.teamId===clubIds.home?'home':'away';
      if(triple.length!==3||!whistle||!injury||!restart||
          whistle.kind!=='synthetic-medical-whistle'||
          injury.kind!=='synthetic-single-keeper-injury'||
          restart.kind!=='synthetic-medical-restart'||
          !(whistle.sequence<injury.sequence&&
            injury.sequence<restart.sequence)||
          [whistle,injury,restart].some(e=>
            e.teamId!==keeper.teamId||
            e.playerId!==keeper.playerId||
            !e.onField[side].includes(keeper.playerId)||
            !sameCanonicalValue(e.onField,whistle.onField)))
        return fail('REFEREE_REPLAY_MISMATCH');
      keeperEvidence.push({...keeper,whistleEventId:whistle.id,
        injuryEventId:injury.id,restartEventId:restart.id,
        modelledNeedsOnFieldAttention:true,
        externalMedicalAuthorityAuthenticated:false});
    }
  }
  const headEvidence:M1V37HeadTraumaWitness[]=[];
  if(causalMode&&headTraumaSource){
    for(const head of headClaims){
      const incident=generatedIncidents.find(i=>
        i.decisionId===head.injuryDecisionId&&
        i.sanction==='injury-withdrawal'&&
        i.elapsedSeconds===head.elapsedSeconds&&
        i.teamId===head.teamId&&i.playerId===head.playerId);
      // Incident sourceEventId identifies the referee decision, whereas
      // the triple shares the underlying physical availability event ID.
      const decision=match.events.find(e=>
        e.id===incident?.sourceEventId&&
        e.kind==='injury-withdrawal');
      const triple=match.events.filter(e=>
        typeof decision?.sourceEventId==='string'&&
        e.sourceEventId===decision.sourceEventId&&
        (e.kind==='synthetic-medical-whistle'||
         e.kind==='injury-withdrawal'||
         e.kind==='synthetic-medical-restart'));
      const [whistle,injury,restart]=triple;
      const side:Side=head.teamId===clubIds.home?'home':'away';
      if(!incident||triple.length!==3||!whistle||!injury||!restart||
          whistle.kind!=='synthetic-medical-whistle'||
          injury.kind!=='injury-withdrawal'||
          restart.kind!=='synthetic-medical-restart'||
          !(whistle.sequence<injury.sequence&&
            injury.sequence<restart.sequence)||
          whistle.runningSeconds!==head.elapsedSeconds||
          injury.runningSeconds!==head.elapsedSeconds||
          restart.runningSeconds!==head.elapsedSeconds||
          !whistle.onField[side].includes(head.playerId)||
          match.events.some(e=>e.sequence>=injury.sequence&&
            e.onField[side].includes(head.playerId))||
          triple.some(e=>e.playerId!==head.playerId||
            e.teamId!==head.teamId))
        return fail('REFEREE_REPLAY_MISMATCH');
      headEvidence.push({...head,whistleEventId:whistle.id,
        injuryEventId:injury.id,restartEventId:restart.id,
        modelledDisposition:'unresolved-no-return',
        clinicalDiagnosisAuthenticated:false,
        externalRefereeAuthorityAuthenticated:false});
    }
  }
  const baseRun: Extract<M1V23CoachRun, {ok:true}> = {
    ok: true, schemaVersion: M1_V23_COACH_SCHEMA,
    rulesId: M1_V23_COACH_RULES,
    status: 'INTERNAL_FOUL_TREATMENT_NOT_CALIBRATED',
    fixtureId: input.fixture.id, rngAlgorithmVersion: RNG_VERSION,
    refereeRngSeed: seed, refereeRngState: rng.snapshot(),
    refereeRngDraws: M1_CLOCK_MAX_EVENTS * REFEREE_DRAWS_PER_PHASE,
    generatedIncidents, acceptedHalfTimeCommands: requested.length,
    acceptedInPlayCommands,
    syntheticTreatmentActions: treatment,
    ...(minuteReturnSource?{
      syntheticIntraphaseTreatmentActions:intraphaseTreatment}:{}),
    syntheticTemporaryExitCount: treatmentExits,
    syntheticTemporaryReturnCount: treatmentReturns,
    treatmentRngSeed: treatmentSeed,
    treatmentRngState: treatmentRng.snapshot(),
    treatmentRngDraws: M1_CLOCK_MAX_EVENTS * TREATMENT_DRAWS_PER_PHASE,
    match, inGameRefereeGenerated: true,
    externalRefereeAuthorityAuthenticated: false,
    syntheticFoulRatesCalibrated: false,
    specialGoalsGenerated: false,syntheticInjuryWithdrawalsGenerated: true,
    injuryDiagnosisAndRecoverySupported: false,
    syntheticTemporaryTreatmentSupported: true,
    externalMedicalAuthorityAuthenticated: false,
    halfTimeMedicalExceptionSupported: false,
    inPlayCoachingAtGeneratedFoulSupported: true,
    lateEntrySupported: false,
    arbitraryRestartSupported: false,
  };
  return causalMode ?
    {...baseRun, causalAssessments: assessments,
      ...(autonomousCollisionSource?
        {autonomousCollisions:independentEvidence}:{}),
      ...(singleKeeperInjurySource?
        {autonomousSingleKeeperInjuries:keeperEvidence}:{}),
      ...(headTraumaSource?{autonomousHeadTrauma:headEvidence}:{})} : baseRun;
}
export function verifyM1V23TemporaryTreatment(
  prematch: unknown, policy: unknown, halfTimeCommands: unknown,
  inPlayCommands: unknown, candidate: unknown,
): boolean {
  if (!isPlainJsonTree(candidate)) return false;
  const replay = simulateM1V23TemporaryTreatment(
    prematch, policy, halfTimeCommands, inPlayCommands);
  return replay.ok && sameCanonicalValue(replay, candidate);
}
