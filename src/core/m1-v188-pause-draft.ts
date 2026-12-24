import {sameCanonicalValue} from './canonical-value.js';
import {isPlainJsonTree,isPlainJsonItemArray} from './plain-json-tree.js';
import {prepareM1V188LeagueMatch,
  prepareM2ExtraCompetitionMatch,type M2ExtraCompetitionJournal,
  type M1V188Entry,type M1V188Journal,type M1V188ManagedXI,
  type M1V188Proposal} from './m1-v188-league-source-journal.js';
import type {M1V105Run} from './m1-v105-special-goal-chronology.js';
import type {M1PrematchInput} from './m1-clock.js';
import type {TacticalPlan} from './tactics.js';
import type {InitialCareerSave} from './save.js';
import {M2_EXTRA_MAX_FIXTURES} from './m2-extra-competition.js';
import {sameM1V188CheckpointPrefix} from './m1-v188-half-time.js';

type Ready=Extract<M1V188Proposal,{ok:true}>;
type Good=Extract<M1V105Run,{ok:true}>;
export const M1_V188_PAUSE_DRAFT_SCHEMA=1 as const;
// Historical JSON text limit: JavaScript UTF-16 code units, not UTF-8 bytes.
export const M1_V188_PAUSE_DRAFT_MAX_CHARS=1_000_000;
/** @deprecated Historical name; the unit has always been UTF-16 code units. */
export const M1_V188_PAUSE_DRAFT_MAX_BYTES=M1_V188_PAUSE_DRAFT_MAX_CHARS;
export type M1V188PauseDraft=Readonly<{
  schemaVersion:1;careerId:string;fixtureId:string;
  expectedRevision:number;pauseMinute:number;
  managedXI?:M1V188ManagedXI;
  substitutions:readonly unknown[];coachingChoices:readonly unknown[];
  prematchWitness:Readonly<Record<string,unknown>>;
  commandPrefix:readonly unknown[];playedPrefix:readonly unknown[];
}>;
export type M1V188RecoveredPause=Readonly<{
  draft:M1V188PauseDraft;proposal:Ready;
}>;
const record=(x:unknown):x is Record<string,unknown>=>
  x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=['schemaVersion','careerId','fixtureId','expectedRevision',
  'pauseMinute','substitutions','coachingChoices',
  'prematchWitness','commandPrefix','playedPrefix'];
const validMinute=(m:unknown):m is number=>
  Number.isSafeInteger(m)&&(m as number)>=5&&(m as number)<=85&&
  (m as number)%5===0;
const played=(proposal:Ready,second:number)=>
  (proposal.request.result as Good).events.filter(e=>
    e.elapsedSeconds<second);
const sourcePrematch=(proposal:Ready,
  includeVersionWitness=true)=>{
  const input=proposal.request.prematch as M1PrematchInput;
  return {
    fixture:input.fixture,
    homeLineup:input.homeLineup,awayLineup:input.awayLineup,
    homeTactics:input.homeTactics,awayTactics:input.awayTactics,
    rngSeed:input.rngSeed,rngAlgorithmVersion:input.rngAlgorithmVersion,
    engineVersion:input.engineVersion,
    rulesPackId:input.rulesPackId,rulesPackVersion:input.rulesPackVersion,
    rosterRules:input.rosterRules,
    // New pauses bind the precise existing engine-source combination.
    // Older persisted pause drafts did not include this nested witness;
    // absence is handled by strict historical played-prefix replay.
    ...(includeVersionWitness?{sourceVersions:{
      medical:proposal.request.medicalPolicyVersion??null,
      specialGoal:proposal.request.specialGoalSourceVersion??null,
      fixtureCalendar:proposal.request.fixtureCalendarPolicyVersion??null,
      ...(proposal.request.disciplinePolicyVersion===3?{discipline:3}:{}),
      ...(proposal.request.opponentTacticsVersion===1?{opponentTactics:1}:{}),
    }}:{}),
  };
};
const beforeCommands=(proposal:Ready,second:number)=>
  proposal.request.plannedCommands.filter(c=>record(c)&&
    Number.isSafeInteger(c.elapsedSeconds)&&
    (c.elapsedSeconds as number)<second);

/** Read the last admitted team instruction strictly before a verified pause.
 * The proposal must have been prepared or recovered by the source engine. */
export function deriveM1V188PauseTactics(
  proposal:Ready,clubId:string,pauseMinute:number,
):TacticalPlan|null{
  const input=proposal.request.prematch as M1PrematchInput;
  const baseline=input.fixture.homeClubId===clubId?input.homeTactics:
    input.fixture.awayClubId===clubId?input.awayTactics:null;
  if(!baseline||!validMinute(pauseMinute))return null;
  const last=beforeCommands(proposal,pauseMinute*60).filter(command=>
    record(command)&&command.kind==='set-tactics'&&command.teamId===clubId).at(-1);
  return record(last)?last.plan as TacticalPlan:baseline;
}

const validEnvelope=(raw:unknown,minRevision=0,maxRevision=239):raw is M1V188PauseDraft=>{
  if(!isPlainJsonTree(raw)||!record(raw))return false;
  const expected=Object.hasOwn(raw,'managedXI')?
    [...keys,'managedXI']:keys;
  if(Object.keys(raw).length!==expected.length||
      expected.some(k=>!Object.hasOwn(raw,k))||
      raw.schemaVersion!==1||
      typeof raw.careerId!=='string'||!raw.careerId||
      typeof raw.fixtureId!=='string'||!raw.fixtureId||
      !Number.isSafeInteger(raw.expectedRevision)||
      (raw.expectedRevision as number)<minRevision||
      (raw.expectedRevision as number)>maxRevision||
      !validMinute(raw.pauseMinute)||
      !Array.isArray(raw.substitutions)||raw.substitutions.length>5||
      !Array.isArray(raw.coachingChoices)||
      raw.coachingChoices.length>10||
      !record(raw.prematchWitness)||
      !Array.isArray(raw.commandPrefix)||
      raw.commandPrefix.length>1500||
      !Array.isArray(raw.playedPrefix)||
      raw.playedPrefix.length>1500)return false;
  // Assignment metadata is only an ordering witness here. Full role and
  // choice validation still happens through the canonical career replay.
  if(record(raw.managedXI)&&Object.hasOwn(raw.managedXI,'authority')){
    const authority=raw.managedXI.authority;
    if(!record(authority)||Object.keys(authority).length!==4||
        !['schemaVersion','revision','lineup','tactics'].every(k=>Object.hasOwn(authority,k))||
        authority.schemaVersion!==1||typeof authority.revision!=='number'||
        !Number.isSafeInteger(authority.revision)||authority.revision<1||
        authority.revision>1_000_000||
        ![authority.lineup,authority.tactics].every(x=>x===null||typeof x==='string'))
      return false;
  }
  const stop=(raw.pauseMinute as number)*60;
  return raw.substitutions.every(c=>record(c)&&
      Number.isSafeInteger(c.elapsedSeconds)&&
      (c.elapsedSeconds as number)<stop)&&
    raw.coachingChoices.every(c=>record(c)&&
      Number.isSafeInteger(c.elapsedSeconds)&&
      (c.elapsedSeconds as number)<stop);
};
function parsePauseDraft(raw:unknown,minRevision:number,maxRevision:number):M1V188PauseDraft|null{
  if(!validEnvelope(raw,minRevision,maxRevision))return null;
  try{
    const text=JSON.stringify(raw);
    if(text.length>M1_V188_PAUSE_DRAFT_MAX_CHARS)return null;
    const cloned:unknown=JSON.parse(text);
    return validEnvelope(cloned,minRevision,maxRevision)&&sameCanonicalValue(raw,cloned)?
      cloned:null;
  }catch{return null;}
}
export function parseM1V188PauseDraft(raw:unknown):M1V188PauseDraft|null{
  return parsePauseDraft(raw,0,239);
}
/** Extra draft uses the absolute source index and a distinct storage key.
 * Earlier single-halftime drafts retain their exact shape. */
export function parseM2ExtraPauseDraft(raw:unknown):M1V188PauseDraft|null{
  return parsePauseDraft(raw,240,240+M2_EXTRA_MAX_FIXTURES-1);
}
/** Only a bounded already-played prefix is persisted; future events,
 * scores and source authority must be independently regenerated.
 */
export function createM1V188PauseDraft(
  proposal:Ready,pauseMinute:number,
  substitutions:readonly unknown[]=[],
  coachingChoices:readonly unknown[]=[],
):M1V188PauseDraft|null{
  if(!validMinute(pauseMinute)||!proposal.selectedClubFixture)return null;
  return parseM1V188PauseDraft(pauseEnvelope(proposal,pauseMinute,substitutions,coachingChoices));
}
function pauseEnvelope(proposal:Ready,pauseMinute:number,
  substitutions:readonly unknown[],coachingChoices:readonly unknown[]){
  return {
    schemaVersion:1,careerId:proposal.request.careerId,
    fixtureId:proposal.fixture.id,
    expectedRevision:proposal.request.expectedRevision,pauseMinute,
    ...(proposal.request.managedXI?
      {managedXI:proposal.request.managedXI}:{}),
    substitutions:[...substitutions],coachingChoices:[...coachingChoices],
    prematchWitness:sourcePrematch(proposal),
    commandPrefix:beforeCommands(proposal,pauseMinute*60),
    playedPrefix:played(proposal,pauseMinute*60),
  };
}
export function createM2ExtraPauseDraft(proposal:Ready,pauseMinute=45,
  substitutions:readonly unknown[]=[],coachingChoices:readonly unknown[]=[],
):M1V188PauseDraft|null{
  return proposal.selectedClubFixture?
    parseM2ExtraPauseDraft(pauseEnvelope(proposal,pauseMinute,substitutions,coachingChoices)):null;
}
/** A staff assignment change invalidates every uncommitted own-match
 * pause, even if the resulting XI, tactics and played prefix are identical.
 * Legacy pauses with no assignment remain valid only in legacy journals. */
const samePauseAuthority=(journal:M1V188Journal,choice:M1V188ManagedXI|undefined)=>
  journal.delegation===undefined?choice?.authority===undefined:
    sameCanonicalValue(choice?.authority,journal.delegation);

/** Continue using the source versions of the independently replayed pause,
 * including absent historical markers on an uncommitted first fixture.
 * The caller still verifies prematch and played-prefix equality before display.
 */
export function prepareM1V188PauseContinuation(
  initial:InitialCareerSave,journal:M1V188Journal,paused:Ready,
  substitutions:readonly unknown[],coachingChoices:readonly unknown[],
):M1V188Proposal|null{
  const source=paused.request;
  if(!samePauseAuthority(journal,source.managedXI))return null;
  return prepareM1V188LeagueMatch(initial,journal,substitutions,
    undefined,source.medicalPolicyVersion,source.managedXI,
    source.specialGoalSourceVersion,coachingChoices,
    source.fixtureCalendarPolicyVersion,source.disciplinePolicyVersion,
    source.opponentTacticsVersion);
}

/** Untrusted drafts never change the canonical v188 journal. They may
 * restore a UI-only pause only after exact source and prefix replay.
 */
export function recoverM1V188PauseDraft(
  initial:InitialCareerSave,journal:M1V188Journal,raw:unknown,
):M1V188RecoveredPause|null{
  const draft=parseM1V188PauseDraft(raw);
  if(!draft||draft.careerId!==initial.careerId||
      draft.expectedRevision!==journal.revision||
      journal.revision>=240||!samePauseAuthority(journal,draft.managedXI))return null;
  // A first-match draft has not committed its source-version markers yet.
  // Try the current playable defaults first, then a fixed, small set of
  // historical versions. NONE of these attempts trusts the draft's label:
  // the whole original physical event and command prefix must replay.
  // After any committed fixture, read versions from the verified journal.
  type Model=readonly [
    2|3|4|5|6|7|8|undefined,1|2|3|4|undefined,2|undefined];
  const oldFirst:readonly (readonly [
    Model[0],Model[1]])[]=[
    [8,2],[7,2],[6,2],[5,2],[undefined,2],[undefined,undefined],
    [2,2],[3,2],[4,2],[5,undefined],[6,undefined],[7,undefined],
    [8,undefined],
    [2,undefined],[3,undefined],[4,undefined],
    [undefined,1],[2,1],[3,1],[4,1],[5,1],[6,1],[7,1],[8,1],
  ];
  const witness=draft.prematchWitness.sourceVersions;
  // Sources 3 and 4 always carry a version witness. Never guess it for an
  // unwitnessed legacy first-match draft that happens to share a prefix.
  const witnessedModels=(goal:3|4):readonly Model[]=>
    ([5,6,7,8,2,3,4,undefined] as const).flatMap(medical=>
      ([2,undefined] as const).map(calendar=>[medical,goal,calendar] as const));
  const models:readonly Model[]=journal.revision===0?
    record(witness)&&(witness.specialGoal===3||witness.specialGoal===4)?witnessedModels(witness.specialGoal):
    [[5,2,2],[6,2,2],[7,2,2],[8,2,2],...oldFirst.map(([medical,goal])=>
      [medical,goal,undefined] as const)]:
    [[journal.entries.at(-1)?.source.medicalPolicyVersion,
      journal.entries[0]?.source.specialGoalSourceVersion,
      journal.entries[0]?.source.fixtureCalendarPolicyVersion]];
  if(journal.disciplinePolicyVersion===3&&
      (!record(witness)||witness.discipline!==3))return null;
  const discipline=journal.revision>0?journal.disciplinePolicyVersion:
    record(witness)&&witness.discipline===3?3:undefined;
  if(journal.opponentTacticsVersion===1&&
      (!record(witness)||witness.opponentTactics!==1))return null;
  const opponentTactics=journal.revision>0?journal.opponentTacticsVersion:
    record(witness)&&witness.opponentTactics===1?1:undefined;
  for(const [medical,goal,calendar] of models){
    const restored=prepareM1V188LeagueMatch(initial,journal,
      draft.substitutions,undefined,medical,draft.managedXI,
      goal,draft.coachingChoices,calendar,discipline,opponentTactics);
    if(!restored?.ok||!restored.selectedClubFixture||
        restored.fixture.id!==draft.fixtureId||
        restored.request.expectedRevision!==draft.expectedRevision||
        !sameCanonicalValue(sourcePrematch(restored,
          Object.hasOwn(draft.prematchWitness,'sourceVersions')),
          draft.prematchWitness)||
        !sameCanonicalValue(beforeCommands(restored,draft.pauseMinute*60),
          draft.commandPrefix)||
        !sameCanonicalValue(
          played(restored,draft.pauseMinute*60),draft.playedPrefix))
      continue;
    return {draft,proposal:restored};
  }
  return null;
}


/** Recreate the extra pause from its actual regular/stage history and
 * matchday choice. A draft can never supply an authoritative score. */
export function recoverM2ExtraPauseDraft(initial:InitialCareerSave,
  regular:M1V188Journal,stage:M2ExtraCompetitionJournal|undefined,
  raw:unknown):M1V188RecoveredPause|null{
  const draft=parseM2ExtraPauseDraft(raw);
  const revision=stage?.revision??0;
  if(!draft||draft.careerId!==initial.careerId||
      draft.expectedRevision!==240+revision||
      !samePauseAuthority(regular,draft.managedXI))return null;
  const proposal=prepareM2ExtraCompetitionMatch(initial,regular,stage,revision,draft.managedXI,
    draft.substitutions,draft.coachingChoices);
  if(!proposal?.ok||!proposal.selectedClubFixture||
      proposal.fixture.id!==draft.fixtureId||
      proposal.request.expectedRevision!==draft.expectedRevision||
      !sameCanonicalValue(sourcePrematch(proposal),draft.prematchWitness)||
      !sameCanonicalValue(beforeCommands(proposal,draft.pauseMinute*60),draft.commandPrefix)||
      !sameCanonicalValue(played(proposal,draft.pauseMinute*60),draft.playedPrefix))return null;
  return {draft,proposal};
}
/** Append only new choices at the currently recovered checkpoint.
 * The original orders are retained; the source engine admits the combined choices. */
export function appendM2ExtraPauseChoices(draft:M1V188PauseDraft,
  substitutions:unknown,coachingChoices:unknown):Readonly<{
  substitutions:readonly unknown[];coachingChoices:readonly unknown[];
}>|null{
  if(!isPlainJsonItemArray(substitutions,5-draft.substitutions.length)||
      !isPlainJsonItemArray(coachingChoices,8-draft.coachingChoices.length)||
      ![...substitutions,...coachingChoices].every(choice=>record(choice)&&
        choice.elapsedSeconds===draft.pauseMinute*60))return null;
  return {substitutions:[...draft.substitutions,...substitutions],
    coachingChoices:[...draft.coachingChoices,...coachingChoices]};
}
export function advanceM2ExtraPauseDraft(initial:InitialCareerSave,
  regular:M1V188Journal,stage:M2ExtraCompetitionJournal|undefined,
  recovered:M1V188RecoveredPause,nextMinute:number,
  substitutions:unknown,coachingChoices:unknown):M1V188RecoveredPause|null{
  const old=recovered.draft;
  if(!validMinute(nextMinute)||nextMinute<=old.pauseMinute)return null;
  const choices=appendM2ExtraPauseChoices(old,substitutions,coachingChoices);
  if(!choices)return null;
  const proposal=prepareM2ExtraCompetitionMatch(initial,regular,stage,stage?.revision??0,
    old.managedXI,choices.substitutions,choices.coachingChoices);
  if(!proposal?.ok||!proposal.selectedClubFixture||
      proposal.request.expectedRevision!==old.expectedRevision||
      !sameCanonicalValue(sourcePrematch(proposal),old.prematchWitness)||
      !sameCanonicalValue(proposal.request.managedXI,old.managedXI)||
      !sameCanonicalValue(beforeCommands(proposal,old.pauseMinute*60),old.commandPrefix)||
      !sameM1V188CheckpointPrefix(recovered.proposal.request.result as Good,
        proposal.request.result as Good,old.pauseMinute*60))return null;
  const draft=createM2ExtraPauseDraft(proposal,nextMinute,choices.substitutions,choices.coachingChoices);
  return draft?{draft,proposal}:null;
}
/** The accepted entry must preserve the recovered played source,
 * exact starting lineups/tactics and every earlier manager command. */
export function verifyM2ExtraPauseContinuation(
  recovered:M1V188RecoveredPause,entry:M1V188Entry,
):boolean{
  const {catalog:_catalog,...prematch}=recovered.proposal.request.prematch as M1PrematchInput;
  void _catalog;
  return entry.fixtureId===recovered.draft.fixtureId&&
    sameCanonicalValue(prematch,entry.source.prematch)&&
    sameCanonicalValue(recovered.draft.managedXI,entry.source.managedXI)&&
    sameCanonicalValue(recovered.draft.commandPrefix,entry.source.plannedCommands.filter(c=>
      record(c)&&Number.isSafeInteger(c.elapsedSeconds)&&
      (c.elapsedSeconds as number)<recovered.draft.pauseMinute*60))&&
    sameM1V188CheckpointPrefix(recovered.proposal.request.result as Good,
      entry.result,recovered.draft.pauseMinute*60);
}
