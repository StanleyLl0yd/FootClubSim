import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog} from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch} from '../dist/core/m1-v188-league-source-journal.js';
import {createM1V188PauseDraft,parseM1V188PauseDraft,
  recoverM1V188PauseDraft,prepareM1V188PauseContinuation,
  M1_V188_PAUSE_DRAFT_MAX_CHARS,
  M1_V188_PAUSE_DRAFT_MAX_BYTES} from '../dist/core/m1-v188-pause-draft.js';

const catalog=createSyntheticRplScaleCatalog(2026);
const selected=catalog.clubs[0].id;
const initial=createInitialCareer(catalog,selected,7070,'pause-draft');
const started=startM1V188LeagueJournal(initial);
assert.ok(started.ok);
const journal=started.journal;
test('restore exact 45-minute source and no future result after reload',()=>{
  const p=prepareM1V188LeagueMatch(initial,journal,
    [],undefined,undefined,undefined,2);
  assert.ok(p?.ok);
  const draft=createM1V188PauseDraft(p,45);
  assert.ok(draft&&draft.playedPrefix.length>0);
  assert.ok(draft.playedPrefix.every(e=>e.elapsedSeconds<2700));
  const saved=structuredClone(draft);
  const restored=recoverM1V188PauseDraft(initial,journal,saved);
  assert.ok(restored);
  assert.deepEqual(restored.draft,draft);
  assert.deepEqual(restored.proposal.request.result,p.request.result);
});
test('forged, malformed, cross-career, stale and backdated drafts fail closed',()=>{
  const p=prepareM1V188LeagueMatch(initial,journal,
    [],undefined,undefined,undefined,2);
  assert.ok(p?.ok);
  const draft=createM1V188PauseDraft(p,45);
  assert.ok(draft);
  const tamper=fn=>{
    const clone=structuredClone(draft);fn(clone);
    assert.equal(recoverM1V188PauseDraft(initial,journal,clone),null);
  };
  tamper(x=>{x.fixtureId='fake';});
  tamper(x=>{x.careerId='fake';});
  tamper(x=>{x.playedPrefix[0].sequence=999;});
  tamper(x=>{x.prematchWitness.rngSeed=999;});
  tamper(x=>{x.commandPrefix=[{kind:'forged',elapsedSeconds:300}];});
  tamper(x=>{x.pauseMinute=50;});
  tamper(x=>{x.expectedRevision=1;});
  tamper(x=>{x.coachingChoices=[{
    kind:'team-tactics',elapsedSeconds:3000,plan:{},
  }];});
  tamper(x=>{x.forged=true;});
  assert.equal(parseM1V188PauseDraft({
    ...draft,playedPrefix:Array(1501).fill({}),
  }),null);
  const committed=applyM1V188LeagueMatch(initial,journal,p.request);
  assert.ok(committed.ok);
  assert.equal(recoverM1V188PauseDraft(
    initial,committed.journal,draft),null);
  assert.equal(journal.revision,0);
});
test('previous coaching changes are preserved but cannot be retroedited',()=>{
  const original=prepareM1V188LeagueMatch(initial,journal,
    [],undefined,undefined,undefined,2);
  assert.ok(original?.ok);
  const tactics=original.request.prematch.fixture.homeClubId===selected?
    original.request.prematch.homeTactics:
    original.request.prematch.awayTactics;
  const orders=[{kind:'team-tactics',elapsedSeconds:900,
    plan:{...tactics,schemaVersion:2,formation:'3-4-3',
      mentality:2,pressing:100,tempo:100}}];
  const p=prepareM1V188LeagueMatch(initial,journal,
    [],undefined,undefined,undefined,2,orders);
  assert.ok(p?.ok);
  const draft=createM1V188PauseDraft(p,45,[],orders);
  assert.ok(draft);
  assert.equal(recoverM1V188PauseDraft(
    initial,journal,draft)?.proposal.request.inMatchOrdersVersion,1);
  const forged=structuredClone(draft);
  forged.coachingChoices[0].plan.mentality=-2;
  assert.equal(recoverM1V188PauseDraft(initial,journal,forged),null,
    'historical coaching commands must match the witnessed source '+
    'even if past event outcomes happen to be numerically identical');
  const forgedCommand=structuredClone(draft);
  assert.ok(forgedCommand.commandPrefix.some(c=>c.kind==='set-tactics'));
  forgedCommand.commandPrefix.find(c=>c.kind==='set-tactics')
    .plan.mentality=-2;
  assert.equal(recoverM1V188PauseDraft(
    initial,journal,forgedCommand),null);
});

test('P3-4: first-fixture paused medical-v5/calendar-v2 source survives exact reload',()=>{
  const p=prepareM1V188LeagueMatch(initial,journal,
    [],undefined,5,undefined,2,[],2);
  assert.ok(p?.ok,'new default source must be playable');
  assert.equal(p.selectedClubFixture,true);
  assert.equal(p.request.medicalPolicyVersion,5);
  assert.equal(p.request.fixtureCalendarPolicyVersion,2);
  assert.equal(p.request.specialGoalSourceVersion,2);
  const original=createM1V188PauseDraft(p,45);
  assert.ok(original?.playedPrefix.length>0);
  assert.deepEqual(original.prematchWitness.sourceVersions,{
    medical:5,specialGoal:2,fixtureCalendar:2,
  },'New draft must bind the exact medical, goal and calendar source');
  const draft=structuredClone(original);
  const recovered=recoverM1V188PauseDraft(initial,journal,draft);
  assert.ok(recovered,'new medical/calendar-v2 pause must be recoverable');
  assert.deepEqual(recovered.proposal.request,p.request);
  assert.deepEqual(recovered.draft,original);
  const forgedVersion=structuredClone(draft);
  forgedVersion.prematchWitness.sourceVersions.fixtureCalendar=null;
  assert.equal(recoverM1V188PauseDraft(initial,journal,
    forgedVersion),null,'Cannot forge the calendar provenance of a pause');
  const untrusted=structuredClone(draft);
  untrusted.playedPrefix[0].sequence=999;
  assert.equal(recoverM1V188PauseDraft(initial,journal,untrusted),null,
    'source calendar marker must not launder a forged played prefix');
  const older=prepareM1V188LeagueMatch(initial,journal,
    [],undefined,5,undefined,2);
  assert.ok(older?.ok);
  const oldDraft=createM1V188PauseDraft(older,45);
  assert.ok(oldDraft);
  const oldRecovered=recoverM1V188PauseDraft(
    initial,journal,structuredClone(oldDraft));
  assert.ok(oldRecovered,'existing medical-v5 flat-calendar pauses survive');
  assert.deepEqual(oldRecovered.proposal.request,older.request);
  const legacyDraft=structuredClone(oldDraft);
  delete legacyDraft.prematchWitness.sourceVersions;
  const olderSource=recoverM1V188PauseDraft(initial,journal,legacyDraft);
  assert.ok(olderSource,'Unversioned historical pause remains recoverable');
  assert.deepEqual(olderSource.draft,legacyDraft);
});

test('recovered first-fixture pauses continue on their original source',()=>{
  for(const [medical,goal,calendar] of [
    [undefined,undefined,undefined],[undefined,2,undefined],
    [5,2,undefined],[5,2,2],[5,3,2],
  ]){
    const original=prepareM1V188LeagueMatch(initial,journal,
      [],undefined,medical,undefined,goal,[],calendar);
    assert.ok(original?.ok);
    const draft=createM1V188PauseDraft(original,45);
    assert.ok(draft);
    const recovered=recoverM1V188PauseDraft(initial,journal,draft);
    assert.ok(recovered);
    const continued=prepareM1V188PauseContinuation(initial,journal,
      recovered.proposal,draft.substitutions,draft.coachingChoices);
    assert.ok(continued?.ok);
    assert.deepEqual(continued.request,original.request);
    const committed=applyM1V188LeagueMatch(initial,journal,continued.request);
    assert.ok(committed.ok);
    assert.equal(committed.journal.entries[0].source.fixtureCalendarPolicyVersion,calendar);
    assert.equal(committed.journal.entries[0].source.specialGoalSourceVersion,goal);
    assert.equal(committed.journal.entries[0].source.medicalPolicyVersion,medical);
  }
});

test('historical pause-draft text limit preserves Unicode code units',()=>{
  const base={schemaVersion:1,careerId:'pause-draft',fixtureId:'fixture-1',
    expectedRevision:0,pauseMinute:45,substitutions:[],coachingChoices:[],
    prematchWitness:{label:''},commandPrefix:[],playedPrefix:[]};
  const limit=M1_V188_PAUSE_DRAFT_MAX_CHARS;
  assert.equal(M1_V188_PAUSE_DRAFT_MAX_BYTES,limit);
  const remaining=limit-JSON.stringify(base).length;
  base.prematchWitness.label='я'.repeat(remaining);
  const encoded=JSON.stringify(base);
  assert.equal(encoded.length,limit);
  assert.ok(Buffer.byteLength(encoded,'utf8')>limit);
  assert.deepEqual(parseM1V188PauseDraft(base),base);
  base.prematchWitness.label+='я';
  assert.equal(parseM1V188PauseDraft(base),null);
});
