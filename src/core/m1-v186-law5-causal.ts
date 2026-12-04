import {sameCanonicalValue} from './canonical-value.js';
import {isPlainJsonTree} from './plain-json-tree.js';
import {M1_CLOCK_STEP_SECONDS,startM1Clock,
  type M1PrematchInput} from './m1-clock.js';
import type {M1V29CausalSourceRun,M1V37HeadTraumaWitness}
  from './m1-v23-temporary-treatment.js';
import type {M1V23RefereeEvent}
  from './m1-v23-referee-treatment-source.js';
import type {M1V105Run}
  from './m1-v105-special-goal-chronology.js';

/** 2026/27 Law 5: the injured victim of a physical offence for which
 * the opponent is cautioned or sent off may remain on the pitch.
 * This is an internally generated source decision, not clinical authority.
 */
export const M1_V186_LAW5_SCHEMA=186 as const;
export interface M1V186Law5Evidence {
  readonly incidentId:string;
  readonly decisionEventId:string|null;
  readonly whistleEventId:string;
  readonly restartEventId:string;
  readonly offenderTeamId:string|null;
  readonly offenderPlayerId:string|null;
  readonly patientTeamId:string;
  readonly patientPlayerId:string;
  readonly runningSeconds:number;
  readonly exception:'opponent-carded-physical-offence'|
    'goalkeeper-on-field-assessment'|'same-whistle-second-patient'|
    'source-modelled-same-team-collision'|
    'source-modelled-keeper-outfield-collision'|
    'independent-same-team-collision'|
    'independent-keeper-outfield-collision'|
    'independent-single-goalkeeper-injury';
  readonly sameWhistlePairOrdinal?:2;
  readonly sourceCollisionEventId?:string;
  readonly modelledDisposition:'may-remain-after-assessment'|
    'voluntary-extended-off-field-assessment';
  readonly exitEventId:string|null;
  readonly returnEventId:string|null;
  readonly minimumRunningSecondsSatisfied:boolean;
}
export type M1V186Law5Result=
  | Readonly<{ok:false;error:'INVALID_CAUSAL_SOURCE'|
    'UNSUPPORTED_LAW5_ORIGIN'|'INVALID_MEDICAL_CHRONOLOGY'}>
  | Readonly<{ok:true;schemaVersion:186;
    status:'SOURCE_BOUND_LAW5_PHYSICAL_OFFENCE_SUBSET';
    evidence:readonly M1V186Law5Evidence[];
    suspectedHeadTrauma?:readonly M1V37HeadTraumaWitness[];
    physicalOffenceExceptionSourceVerified:true;
    otherLaw5ExceptionsSupported:false;
    bleedingClearanceAuthenticated:false;
    refereeAuthorityAuthenticated:false;
    externalMedicalAuthorityAuthenticated:false}>;

const fail=(error:Extract<M1V186Law5Result,{ok:false}>['error']):
  M1V186Law5Result=>({ok:false,error});

/** This is called on the EXACT seeded v29 and persisted v105 replay.
 * Caller-provided medical/referee labels cannot authorize a return.
 */
export function deriveM1V186Law5FromCausalSource(
  source:M1V29CausalSourceRun,result:M1V105Run,
  prematch:unknown=undefined,
):M1V186Law5Result {
  try{return projectExactCausalSource(source,result,prematch);}
  catch(error){
    // This typed projection is also a public JS boundary. A plain JSON
    // tree can still contain nulls or missing nested event fields.
    if(error instanceof TypeError)return fail('INVALID_CAUSAL_SOURCE');
    throw error;
  }
}
function projectExactCausalSource(
  source:M1V29CausalSourceRun,result:M1V105Run,prematch:unknown,
):M1V186Law5Result{
  if(!isPlainJsonTree(source)||!isPlainJsonTree(result)||
      !source.ok||!result.ok||
      source.fixtureId!==result.fixtureId||
      !Array.isArray(source.causalAssessments)||
      !Array.isArray(source.generatedIncidents)||
      !Array.isArray(source.syntheticTreatmentActions)||
      (source.syntheticIntraphaseTreatmentActions!==undefined&&
        (!Array.isArray(source.syntheticIntraphaseTreatmentActions)||
          source.syntheticIntraphaseTreatmentActions.some(a=>
            a.kind!=='treatment-return')))||
      !source.match?.ok||!Array.isArray(source.match.events)||
      !Array.isArray(result.events)||
      source.autonomousCollisions!==undefined&&
        (!Array.isArray(source.autonomousCollisions)||
          source.autonomousCollisions.length>1)||
      source.autonomousSingleKeeperInjuries!==undefined&&
        (!Array.isArray(source.autonomousSingleKeeperInjuries)||
          source.autonomousSingleKeeperInjuries.length>1)||
      source.autonomousHeadTrauma!==undefined&&
        (!Array.isArray(source.autonomousHeadTrauma)||
          source.autonomousHeadTrauma.length>1))
    return fail('INVALID_CAUSAL_SOURCE');
  const keeperEvidenceRequired=source.causalAssessments.some(a=>
    a.goalkeeperExceptionSource===true||a.collisionOriginSource===true)||
    (source.autonomousCollisions?.length??0)>0||
    (source.autonomousSingleKeeperInjuries?.length??0)>0;
  let keepers:ReadonlySet<string>=new Set();
  if(keeperEvidenceRequired){
    if(!isPlainJsonTree(prematch)||!startM1Clock(prematch).ok)
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    const input=prematch as M1PrematchInput;
    if(input.fixture.id!==source.fixtureId)
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    keepers=new Set(input.catalog.players.filter(p=>
      p.primaryPosition==='GK').map(p=>p.id));
  }
  const minuteReturn=source.syntheticIntraphaseTreatmentActions!==undefined;
  const medical=[...source.syntheticTreatmentActions,
    ...(source.syntheticIntraphaseTreatmentActions??[])];
  const evidence:M1V186Law5Evidence[]=[];
  const inspectedPatients=new Map<string,readonly string[]>();
  const inspectedCollisions=new Set<string>();
  const collisionEvents=source.match.events.filter(e=>
    e.kind==='synthetic-same-team-collision');
  const exits=medical.filter(a=>a.kind==='treatment-exit');
  const returns=medical.filter(a=>a.kind==='treatment-return');
  const absentEvents=(patientId:string,start:number,end:number)=>
    result.events.some(e=>e.elapsedSeconds>=start&&
      e.elapsedSeconds<end&&(
        e.type==='adjudication'&&e.decision.playerId===patientId||
        e.type==='source'&&e.source.type==='shot'&&
          e.source.playerId===patientId));
  const physicalEvent=(action:typeof medical[number])=>
    result.events.find(e=>e.type==='source'&&
      e.elapsedSeconds===action.elapsedSeconds&&(
        e.source.type==='physical-transition'&&
          e.source.source.type==='medical'&&
          sameCanonicalValue(e.source.source.action,action)||
        e.source.type==='intraphase-medical'&&
          sameCanonicalValue(e.source.action,action)));
  for(const assessment of source.causalAssessments){
    const incident=source.generatedIncidents.find(i=>
      i.id===assessment.incidentId);
    const prior=incident?
      inspectedPatients.get(incident.id)??[]:[];
    const second=assessment.sameWhistleSecondPatient===true;
    if(!incident||
        assessment.simulatedMedicalNeed!==true||
        assessment.decisionSource!=='seeded-internal-medical-referee'||
        assessment.externalMedicalAuthorityAuthenticated!==false||
        (second?prior.length!==1:prior.length!==0)||
        prior.includes(assessment.patientPlayerId)||
        incident.teamId===assessment.patientTeamId||
        !['reckless-challenge','serious-foul-play'].includes(
          incident.offence)||
        !['caution','direct-red'].includes(incident.sanction))
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    inspectedPatients.set(incident.id,[...prior,assessment.patientPlayerId]);
    const decision=source.match.events.find(e=>
      e.id===incident.sourceEventId);
    const whistle:M1V23RefereeEvent|undefined=
      source.match.events.find(e=>
      e.id===assessment.foulWhistleEventId&&
      e.kind==='synthetic-foul-whistle');
    const restart=source.match.events.find(e=>
      e.id===assessment.foulRestartEventId&&
      e.kind==='synthetic-foul-restart');
    if(!decision||!whistle||!restart||
        whistle.teamId!==assessment.patientTeamId||
        restart.teamId!==assessment.patientTeamId||
        decision.id!==assessment.offenderSourceEventId||
        decision.teamId!==incident.teamId||
        decision.playerId!==incident.playerId||
        whistle.sourceEventId!==decision.sourceEventId||
        restart.sourceEventId!==decision.sourceEventId||
        whistle.runningSeconds!==assessment.elapsedSeconds||
        decision.runningSeconds!==assessment.elapsedSeconds||
        restart.runningSeconds!==assessment.elapsedSeconds||
        assessment.elapsedSeconds!==incident.elapsedSeconds||
        !['caution','second-yellow-dismissal',
          'straight-red-dismissal'].includes(decision.kind))
      return fail('INVALID_MEDICAL_CHRONOLOGY');
    let collisionEventId:string|undefined;
    let collisionException:
      'source-modelled-same-team-collision'|
      'source-modelled-keeper-outfield-collision'|undefined;
    if(assessment.collisionOriginSource===true){
      const paired=source.causalAssessments.filter(a=>
        a.incidentId===incident.id);
      const collision:M1V23RefereeEvent|undefined=
        source.match.events.find(e=>
        e.id===assessment.collisionEventId&&
        e.kind==='synthetic-same-team-collision');
      const clubs=(prematch as M1PrematchInput).fixture;
      const collisionSide:'home'|'away'|null=
        collision?.teamId===clubs.homeClubId?'home':
        collision?.teamId===clubs.awayClubId?'away':null;
      const otherSide:'home'|'away'=
        collisionSide==='home'?'away':'home';
      if(paired.length!==2||
          paired.some(a=>a.collisionOriginSource!==true||
            a.collisionEventId!==assessment.collisionEventId)||
          paired[0]!.patientPlayerId===paired[1]!.patientPlayerId||
          !paired[1]!.sameWhistleSecondPatient||
          !collision||collision.teamId!==assessment.patientTeamId||
          collision.playerId!==paired[0]!.patientPlayerId||
          collision.collisionPartnerPlayerId!==paired[1]!.patientPlayerId||
          collision.sourceEventId!==decision.sourceEventId||
          collision.runningSeconds!==assessment.elapsedSeconds||
          collision.sequence<=whistle.sequence||
          collision.sequence>=decision.sequence||
          !collisionSide||
          !Array.isArray(collision.onField[collisionSide])||
          !Array.isArray(collision.onField[otherSide])||
          !collision.onField[collisionSide].includes(
            paired[0]!.patientPlayerId)||
          !collision.onField[collisionSide].includes(
            paired[1]!.patientPlayerId)||
          collision.onField[otherSide].includes(
            paired[0]!.patientPlayerId)||
          collision.onField[otherSide].includes(
            paired[1]!.patientPlayerId))
        return fail('UNSUPPORTED_LAW5_ORIGIN');
      collisionEventId=collision.id;
      inspectedCollisions.add(collision.id);
      collisionException=
        keepers.has(paired[0]!.patientPlayerId)||
        keepers.has(paired[1]!.patientPlayerId)?
          'source-modelled-keeper-outfield-collision':
          'source-modelled-same-team-collision';
    }else if(assessment.collisionEventId!==undefined)
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    const patientSide=whistle.onField.home.includes(
      assessment.patientPlayerId)?'home':
      whistle.onField.away.includes(assessment.patientPlayerId)?'away':null;
    if(!patientSide||
        !whistle.onField[patientSide==='home'?'away':'home']
          .includes(incident.playerId))
      return fail('INVALID_MEDICAL_CHRONOLOGY');
    const savedDecision=result.events.find(e=>{
      if(e.type!=='source'||e.source.type!=='physical-transition'||
          e.source.source.type!=='availability')return false;
      const action=e.source.source.source.entry.action;
      return 'id' in action&&'playerId' in action&&
        action.id===incident.decisionId&&
        action.teamId===incident.teamId&&
        action.playerId===incident.playerId&&
        e.elapsedSeconds===assessment.elapsedSeconds;
    });
    if(!savedDecision)return fail('INVALID_MEDICAL_CHRONOLOGY');
    const leave=exits.filter(e=>
      e.teamId===assessment.patientTeamId&&
      e.playerId===assessment.patientPlayerId&&
      e.elapsedSeconds===assessment.elapsedSeconds);
    const back=returns.filter(e=>
      e.teamId===assessment.patientTeamId&&
      e.playerId===assessment.patientPlayerId&&
      e.elapsedSeconds===assessment.elapsedSeconds+
        (minuteReturn?60:300));
    if(assessment.goalkeeperExceptionSource===true&&
        (!keepers.has(assessment.patientPlayerId)||
          assessment.transition!=='on-field-quick'))
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    if(assessment.transition==='on-field-quick'){
      if(assessment.medicalExitEventId!==null||
          assessment.medicalReturnEventId!==null||
          leave.length!==0||back.length!==0||
          !restart.onField[patientSide].includes(
            assessment.patientPlayerId))
        return fail('INVALID_MEDICAL_CHRONOLOGY');
      evidence.push({incidentId:incident.id,decisionEventId:decision.id,
        whistleEventId:whistle.id,restartEventId:restart.id,
        offenderTeamId:incident.teamId,offenderPlayerId:incident.playerId,
        patientTeamId:assessment.patientTeamId,
        patientPlayerId:assessment.patientPlayerId,
        runningSeconds:assessment.elapsedSeconds,
        exception:collisionException??(assessment.goalkeeperExceptionSource===true?
          'goalkeeper-on-field-assessment':second?
          'same-whistle-second-patient':
          'opponent-carded-physical-offence'),
        ...(second?{sameWhistlePairOrdinal:2 as const}:{}),
        ...(collisionEventId?{sourceCollisionEventId:collisionEventId}:{}),
        modelledDisposition:'may-remain-after-assessment',
        exitEventId:null,returnEventId:null,
        minimumRunningSecondsSatisfied:true});
      continue;
    }
    if(assessment.transition!=='off-field-return'||
        leave.length!==1||back.length!==1)
      return fail('INVALID_MEDICAL_CHRONOLOGY');
    const exit=leave[0]!,entry=back[0]!;
    const exitRef=source.match.events.find(e=>
      e.id===assessment.medicalExitEventId);
    const returnRef=source.match.events.find(e=>
      e.id===assessment.medicalReturnEventId);
    const exitEvent=physicalEvent(exit),returnEvent=physicalEvent(entry);
    if(!exitRef||!returnRef||
        exitRef.kind!=='treatment-exit'||
        returnRef.kind!=='treatment-return'||
        exitRef.sourceEventId!=='m1-v8-med-'+exit.id||
        returnRef.sourceEventId!==(minuteReturn?
          'm1-v103-med-':'m1-v8-med-')+entry.id||
        exitRef.teamId!==assessment.patientTeamId||
        returnRef.teamId!==assessment.patientTeamId||
        exitRef.playerId!==assessment.patientPlayerId||
        returnRef.playerId!==assessment.patientPlayerId||
        exitRef.runningSeconds!==exit.elapsedSeconds||
        returnRef.runningSeconds!==entry.elapsedSeconds||
        !(decision.sequence<exitRef.sequence&&
          exitRef.sequence<restart.sequence&&
          restart.sequence<returnRef.sequence)||
        !exitEvent||!returnEvent||
        savedDecision.sequence>=exitEvent.sequence||
        exitEvent.sequence>=returnEvent.sequence||
        (minuteReturn?
          entry.elapsedSeconds-restart.runningSeconds!==60:
          entry.elapsedSeconds-restart.runningSeconds<60)||
        entry.returnContext!=='running-clock'||
        entry.ballInPlay!==true||entry.entryBoundary!=='touchline'||
        entry.refereeSignalId!==
          'm1-v23-unverified-synthetic-signal'||
        restart.onField[patientSide].includes(
          assessment.patientPlayerId)||
        absentEvents(assessment.patientPlayerId,exit.elapsedSeconds,
          entry.elapsedSeconds))
      return fail('INVALID_MEDICAL_CHRONOLOGY');
    evidence.push({incidentId:incident.id,decisionEventId:decision.id,
      whistleEventId:whistle.id,restartEventId:restart.id,
      offenderTeamId:incident.teamId,offenderPlayerId:incident.playerId,
      patientTeamId:assessment.patientTeamId,
      patientPlayerId:assessment.patientPlayerId,
      runningSeconds:assessment.elapsedSeconds,
      exception:collisionException??(second?'same-whistle-second-patient':
        'opponent-carded-physical-offence'),
      ...(second?{sameWhistlePairOrdinal:2 as const}:{}),
      ...(collisionEventId?{sourceCollisionEventId:collisionEventId}:{}),
      modelledDisposition:'voluntary-extended-off-field-assessment',
      exitEventId:exitEvent.id,returnEventId:returnEvent.id,
      minimumRunningSecondsSatisfied:true});
  }
  const standalone=source.autonomousCollisions??[];
  const seenStandaloneIds=new Set<string>();
  for(const c of standalone){
    if(!c||Object.keys(c).length!==10||
        !['id','teamId','firstPlayerId','secondPlayerId',
          'elapsedSeconds','whistleEventId','collisionEventId',
          'restartEventId','modelledNeedsOnFieldAttention',
          'externalMedicalAuthorityAuthenticated'].every(k=>
            Object.hasOwn(c,k))||
        c.modelledNeedsOnFieldAttention!==true||
        c.externalMedicalAuthorityAuthenticated!==false||
        c.firstPlayerId===c.secondPlayerId||
        seenStandaloneIds.has(c.id))
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    seenStandaloneIds.add(c.id);
    const cards=source.generatedIncidents.filter(i=>
      i.elapsedSeconds===c.elapsedSeconds);
    const triple=source.match.events.filter(e=>e.sourceEventId===c.id);
    const [whistle,collision,restart]=triple;
    const input=prematch as M1PrematchInput;
    const patientSide=c.teamId===input.fixture.homeClubId?'home':
      c.teamId===input.fixture.awayClubId?'away':null;
    const opponent=patientSide==='home'?'away':'home';
    if(cards.length!==0||triple.length!==3||
        !patientSide||!whistle||!collision||!restart||
        whistle.id!==c.whistleEventId||
        collision.id!==c.collisionEventId||
        restart.id!==c.restartEventId||
        whistle.kind!=='synthetic-medical-whistle'||
        collision.kind!=='synthetic-same-team-collision'||
        restart.kind!=='synthetic-medical-restart'||
        whistle.teamId!==c.teamId||collision.teamId!==c.teamId||
        restart.teamId!==c.teamId||
        collision.playerId!==c.firstPlayerId||
        collision.collisionPartnerPlayerId!==c.secondPlayerId||
        !(whistle.sequence<collision.sequence&&
          collision.sequence<restart.sequence)||
        triple.some(e=>e.runningSeconds!==c.elapsedSeconds)||
        restart.wallSeconds-whistle.wallSeconds<1||
        [whistle,collision,restart].some(e=>
          !e.onField[patientSide].includes(c.firstPlayerId)||
          !e.onField[patientSide].includes(c.secondPlayerId)||
          e.onField[opponent].includes(c.firstPlayerId)||
          e.onField[opponent].includes(c.secondPlayerId))||
        inspectedCollisions.has(c.collisionEventId))
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    inspectedCollisions.add(c.collisionEventId);
    const keeper=keepers.has(c.firstPlayerId)||
      keepers.has(c.secondPlayerId);
    const exception=keeper?'independent-keeper-outfield-collision':
      'independent-same-team-collision';
    for(const [index,playerId] of
      [c.firstPlayerId,c.secondPlayerId].entries()){
      evidence.push({
        incidentId:c.id,decisionEventId:null,
        whistleEventId:whistle.id,restartEventId:restart.id,
        offenderTeamId:null,offenderPlayerId:null,
        patientTeamId:c.teamId,patientPlayerId:playerId!,
        runningSeconds:c.elapsedSeconds,exception,
        ...(index===1?{sameWhistlePairOrdinal:2 as const}:{}),
        sourceCollisionEventId:collision.id,
        modelledDisposition:'may-remain-after-assessment',
        exitEventId:null,returnEventId:null,
        minimumRunningSecondsSatisfied:true});
    }
  }
  const singleKeepers=source.autonomousSingleKeeperInjuries??[];
  if(singleKeepers.length>0&&standalone.length>0)
    return fail('UNSUPPORTED_LAW5_ORIGIN');
  for(const keeper of singleKeepers){
    if(!keeper||Object.keys(keeper).length!==9||
        !['id','teamId','playerId','elapsedSeconds',
          'whistleEventId','injuryEventId','restartEventId',
          'modelledNeedsOnFieldAttention',
          'externalMedicalAuthorityAuthenticated'].every(k=>
            Object.hasOwn(keeper,k))||
        keeper.modelledNeedsOnFieldAttention!==true||
        keeper.externalMedicalAuthorityAuthenticated!==false||
        !keepers.has(keeper.playerId)||
        source.generatedIncidents.some(i=>
          i.elapsedSeconds===keeper.elapsedSeconds))
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    const input=prematch as M1PrematchInput;
    const side=keeper.teamId===input.fixture.homeClubId?'home':
      keeper.teamId===input.fixture.awayClubId?'away':null;
    if(!side)return fail('UNSUPPORTED_LAW5_ORIGIN');
    const opponent=side==='home'?'away':'home';
    const triple=source.match.events.filter(e=>
      e.sourceEventId===keeper.id);
    const [whistle,injury,restart]=triple;
    if(triple.length!==3||!whistle||!injury||!restart||
        whistle.id!==keeper.whistleEventId||
        injury.id!==keeper.injuryEventId||
        restart.id!==keeper.restartEventId||
        whistle.kind!=='synthetic-medical-whistle'||
        injury.kind!=='synthetic-single-keeper-injury'||
        restart.kind!=='synthetic-medical-restart'||
        keeper.elapsedSeconds<M1_CLOCK_STEP_SECONDS||
        keeper.elapsedSeconds>=5400||
        keeper.elapsedSeconds===2700||
        keeper.elapsedSeconds%M1_CLOCK_STEP_SECONDS!==0||
        keeper.id!=='m1-v36-keeper-'+
          (keeper.elapsedSeconds/M1_CLOCK_STEP_SECONDS+1)||
        ![whistle,injury,restart].every(e=>
          e.runningSeconds===keeper.elapsedSeconds&&
          e.teamId===keeper.teamId&&e.playerId===keeper.playerId&&
          e.onField[side].includes(keeper.playerId)&&
          !e.onField[opponent].includes(keeper.playerId)&&
          sameCanonicalValue(e.onField,whistle.onField))||
        !(whistle.sequence<injury.sequence&&
          injury.sequence<restart.sequence)||
        whistle.wallSeconds!==injury.wallSeconds||
        restart.wallSeconds-injury.wallSeconds!==
          source.match.foulStoppageWallSeconds)
      return fail('INVALID_MEDICAL_CHRONOLOGY');
    evidence.push({incidentId:keeper.id,decisionEventId:null,
      whistleEventId:whistle.id,restartEventId:restart.id,
      offenderTeamId:null,offenderPlayerId:null,
      patientTeamId:keeper.teamId,patientPlayerId:keeper.playerId,
      runningSeconds:keeper.elapsedSeconds,
      exception:'independent-single-goalkeeper-injury',
      modelledDisposition:'may-remain-after-assessment',
      exitEventId:null,returnEventId:null,
      minimumRunningSecondsSatisfied:true});
  }
  const heads=source.autonomousHeadTrauma??[];
  const headWhistles=source.match.events.filter(e=>
    e.kind==='synthetic-medical-whistle'&&
    source.generatedIncidents.some(i=>
      i.sanction==='injury-withdrawal'&&
      source.match.events.some(decision=>
        decision.id===i.sourceEventId&&
        decision.kind==='injury-withdrawal'&&
        typeof decision.sourceEventId==='string'&&
        decision.sourceEventId===e.sourceEventId)));
  if(headWhistles.length!==heads.length)
    return fail('INVALID_MEDICAL_CHRONOLOGY');
  for(const head of heads){
    if(!head||Object.keys(head).length!==11||
        !['id','injuryDecisionId','teamId','playerId','elapsedSeconds',
          'whistleEventId','injuryEventId','restartEventId',
          'modelledDisposition','clinicalDiagnosisAuthenticated',
          'externalRefereeAuthorityAuthenticated'].every(k=>
            Object.hasOwn(head,k))||
        head.modelledDisposition!=='unresolved-no-return'||
        head.clinicalDiagnosisAuthenticated!==false||
        head.externalRefereeAuthorityAuthenticated!==false||
        head.elapsedSeconds<M1_CLOCK_STEP_SECONDS||
        head.elapsedSeconds>=5400||
        head.elapsedSeconds===2700||
        head.elapsedSeconds%M1_CLOCK_STEP_SECONDS!==0||
        head.id!=='m1-v37-head-'+
          (head.elapsedSeconds/M1_CLOCK_STEP_SECONDS+1)||
        head.injuryDecisionId!=='m1-v23-ref-'+
          (head.elapsedSeconds/M1_CLOCK_STEP_SECONDS+1))
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    if(!isPlainJsonTree(prematch)||!startM1Clock(prematch).ok)
      return fail('UNSUPPORTED_LAW5_ORIGIN');
    const input=prematch as M1PrematchInput;
    const side=head.teamId===input.fixture.homeClubId?'home':
      head.teamId===input.fixture.awayClubId?'away':null;
    if(!side)return fail('UNSUPPORTED_LAW5_ORIGIN');
    const incident=source.generatedIncidents.find(i=>
      i.decisionId===head.injuryDecisionId&&
      i.sanction==='injury-withdrawal'&&
      i.elapsedSeconds===head.elapsedSeconds&&
      i.teamId===head.teamId&&i.playerId===head.playerId);
    if(!incident)return fail('UNSUPPORTED_LAW5_ORIGIN');
    const decision=source.match.events.find(e=>
      e.id===incident.sourceEventId&&e.kind==='injury-withdrawal');
    // Independently bind the medical events to the v105 physical
    // injury transition, never only to their shared source-id string.
    const physicalInjuries=result.events.filter(e=>
      e.type==='source'&&
      e.source.type==='physical-transition'&&
      e.source.source.type==='availability'&&
      e.source.source.id===decision?.sourceEventId&&
      e.elapsedSeconds===head.elapsedSeconds&&
      e.source.source.source.entry.action.kind==='injury-withdrawal'&&
      e.source.source.source.entry.action.id===head.injuryDecisionId&&
      e.source.source.source.entry.action.teamId===head.teamId&&
      e.source.source.source.entry.action.playerId===head.playerId);
    const triple=source.match.events.filter(e=>
      typeof decision?.sourceEventId==='string'&&
      e.sourceEventId===decision.sourceEventId&&
      (e.kind==='synthetic-medical-whistle'||
       e.kind==='injury-withdrawal'||
       e.kind==='synthetic-medical-restart'));
    const [whistle,injury,restart]=triple;
    if(physicalInjuries.length!==1||
        triple.length!==3||!whistle||!injury||!restart||
        whistle.id!==head.whistleEventId||
        injury.id!==head.injuryEventId||
        restart.id!==head.restartEventId||
        whistle.kind!=='synthetic-medical-whistle'||
        injury.kind!=='injury-withdrawal'||
        restart.kind!=='synthetic-medical-restart'||
        !(whistle.sequence<injury.sequence&&
          injury.sequence<restart.sequence)||
        ![whistle,injury,restart].every(e=>
          e.runningSeconds===head.elapsedSeconds&&
          e.teamId===head.teamId&&e.playerId===head.playerId)||
        !whistle.onField[side].includes(head.playerId)||
        source.match.events.some(e=>
          e.sequence>=injury.sequence&&
          e.onField[side].includes(head.playerId))||
        whistle.wallSeconds!==injury.wallSeconds||
        restart.wallSeconds-injury.wallSeconds!==
          source.match.foulStoppageWallSeconds)
      return fail('INVALID_MEDICAL_CHRONOLOGY');
  }
  const departures=evidence.filter(e=>e.exitEventId!==null).length;
  if(departures!==exits.length||departures!==returns.length||
      evidence.length!==source.causalAssessments.length+
        standalone.length*2+singleKeepers.length||
      inspectedCollisions.size!==collisionEvents.length)
    return fail('INVALID_MEDICAL_CHRONOLOGY');
  return {ok:true,schemaVersion:M1_V186_LAW5_SCHEMA,
    status:'SOURCE_BOUND_LAW5_PHYSICAL_OFFENCE_SUBSET',
    evidence,
    ...(source.autonomousHeadTrauma!==undefined?
      {suspectedHeadTrauma:source.autonomousHeadTrauma.map(head=>({...head}))}:{}),
    physicalOffenceExceptionSourceVerified:true,
    otherLaw5ExceptionsSupported:false,
    bleedingClearanceAuthenticated:false,
    refereeAuthorityAuthenticated:false,
    externalMedicalAuthorityAuthenticated:false};
}
