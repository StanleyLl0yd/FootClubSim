import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {summarizeM1P5ScorelineOutcomes}
  from './m1-p5-scoreline-outcomes.mjs';
import {createLigaPrikolovPreviewCatalog}
  from '../dist/app/ligaPrikolovPreviewCatalog.js';
import {createLigaPrikolovFullPersonnelCatalog}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,validateM1V188LeagueJournal}
  from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM1V188ProvisionalTable}
  from '../dist/core/m1-v188-provisional-table.js';

const argument=(prefix)=>process.argv.find(s=>s.startsWith(prefix))
  ?.slice(prefix.length);
const seedArg=argument('--seeds=')??'11,41,71,101';
const specialArg=argument('--special-goal-source=');
const medicalArg=argument('--medical-source=');
const calendarArg=argument('--fictional-calendar-source=');
if(calendarArg!==undefined&&calendarArg!=='2')
  throw Error('Only explicit source-replayed fictional calendar v2 is supported');
const fixtureCalendarPolicyVersion=calendarArg==='2'?2:undefined;
if(medicalArg!==undefined&&medicalArg!=='5')
  throw Error('Only existing medical source 5 is supported');
const medicalPolicyVersion=medicalArg==='5'?5:undefined;
if(specialArg!==undefined&&!['1','2','3','4'].includes(specialArg))
  throw Error('Only source versions 1, 2, 3 or 4 are supported');
const specialGoalSourceVersion=specialArg===undefined?undefined:
  Number(specialArg);
const seeds=seedArg.split(',').map(s=>{
  if(!/^[1-9]\d*$/.test(s))throw Error('Bad seed: '+s);
  const n=Number(s);
  if(!Number.isSafeInteger(n)||n>0xffffffff)
    throw Error('Seed is not uint32: '+s);
  return n;
});
if(seeds.length<2||seeds.length>24||new Set(seeds).size!==seeds.length)
  throw Error('Provide 2–24 distinct uint32 seeds');
const agency=specialGoalSourceVersion===3||specialGoalSourceVersion===4;
const fullPersonnel=agency||process.argv.includes('--full-personnel');
const catalog=fullPersonnel?createLigaPrikolovFullPersonnelCatalog():
  createLigaPrikolovPreviewCatalog(2026);
assert.equal(catalog.clubs.length,16);
assert.ok(catalog.clubs.every(c=>
  typeof c.displayName==='string'&&c.displayName.trim().length>0),
  'Every preview club must have a display name');
const clubName=new Map(catalog.clubs.map(c=>[c.id,c.displayName]));
const results=[];
for(const seed of seeds){
  const start=performance.now();
  // The preview catalog intentionally remains fixed: only the stored
  // per-career seed varies. This isolates fixture-outcome randomness
  // from changes in players, club strength, names or roster provenance.
  const career=createInitialCareer(catalog,catalog.clubs[0].id,
    seed,'diversity-career-'+seed);
  const opened=startM1V188LeagueJournal(career);
  assert.equal(opened.ok,true,'Could not start seeded career '+seed);
  let journal=opened.journal;
  for(let played=0;played<240;played++){
    const next=prepareM1V188LeagueMatch(career,journal,[],
      undefined,medicalPolicyVersion,undefined,specialGoalSourceVersion,
      [],fixtureCalendarPolicyVersion,fullPersonnel?3:undefined,fullPersonnel?1:undefined);
    assert.ok(next?.ok,
      'Could not prepare fixture '+(played+1)+' for '+seed+': '+
      JSON.stringify(next));
    const committed=applyM1V188LeagueMatch(career,journal,next.request);
    assert.equal(committed.ok,true,
      'Could not commit fixture '+(played+1)+' for '+seed+': '+
      JSON.stringify(committed).slice(0,220));
    journal=committed.journal;
    if((played+1)%60===0){
      console.log('progress: seed='+seed+', fixtures='+(played+1)+
        '/240, elapsedSeconds='+((performance.now()-start)/1000).toFixed(1));
    }
  }
  assert.equal(journal.revision,240);
  assert.equal(validateM1V188LeagueJournal(career,journal).ok,true);
  assert.ok(journal.entries.every(entry=>
    entry.source.specialGoalSourceVersion===specialGoalSourceVersion),
  'Season silently changed its versioned special-goal source');
  assert.ok(journal.entries.every(entry=>
    entry.source.medicalPolicyVersion===medicalPolicyVersion),
  'Season silently changed its versioned medical source');
  assert.ok(journal.entries.every(entry=>
    entry.source.fixtureCalendarPolicyVersion===fixtureCalendarPolicyVersion),
  'Season silently changed its source-derived fixture chronology');
  if(medicalPolicyVersion===5)assert.ok(journal.entries.some(entry=>
    Array.isArray(entry.source.autonomousMedicalOrigin)&&
    entry.source.autonomousMedicalOrigin.length>0),
  'A full v5 season must have a real source-generated medical collision');
  const table=deriveM1V188ProvisionalTable(career,journal);
  assert.ok(table&&table.length===16,'Missing final table');
  assert.ok(table.every(t=>t.played===30&&
    t.won+t.drawn+t.lost===30),'Invalid full-season standings');
  assert.equal(table.reduce((sum,t)=>sum+t.goalsFor,0),
    table.reduce((sum,t)=>sum+t.goalsAgainst,0),
    'Goals scored/conceded across league must balance');
  assert.equal(table.reduce((sum,t)=>sum+t.won,0),
    table.reduce((sum,t)=>sum+t.lost,0),
    'Every win must correspond to a loss');
  const matchResults=journal.entries.map(e=>
    [e.fixtureId,e.result.report.home.goals,e.result.report.away.goals]);
  const digest=createHash('sha256')
    .update(JSON.stringify(matchResults)).digest('hex');
  const outcomeTotals=summarizeM1P5ScorelineOutcomes(matchResults);
  assert.equal(outcomeTotals.matches,240);
  assert.equal(outcomeTotals.draws,
    table.reduce((sum,t)=>sum+t.drawn,0)/2,
    'Replayed scoreline draws must match independent final standings');
  // This is an observational census of the already replay-verified v188
  // journal, not an external referee, provider or clinical benchmark.
  const eventTotals={goals:0,openPlayGoals:0,penaltiesTaken:0,
    penaltyGoals:0,ownGoalsFor:0,shots:0,shotsOnTarget:0,
    openPlayXgMilli:0,cautions:0,
    straightReds:0,secondYellowDismissals:0,
    fictionalInjuryWithdrawals:0,matchesWithSpecialDecisions:0};
  for(const entry of journal.entries){
    const report=entry.result.report;
    for(const side of ['home','away']){
      const team=report[side];
      assert.equal(team.goals,
        team.openPlayGoals+team.penaltyGoals+team.ownGoalsFor,
        'Every goal must have one source type');
      assert.ok(team.penaltyGoals<=team.penaltiesTaken,
        'Cannot score more penalty goals than attempts');
      eventTotals.goals+=team.goals;
      eventTotals.openPlayGoals+=team.openPlayGoals;
      eventTotals.penaltiesTaken+=team.penaltiesTaken;
      eventTotals.penaltyGoals+=team.penaltyGoals;
      eventTotals.ownGoalsFor+=team.ownGoalsFor;
      eventTotals.shots+=team.shots;
      eventTotals.shotsOnTarget+=team.shotsOnTarget;
      eventTotals.openPlayXgMilli+=team.xgMilli;
    }
    const fromEvents=entry.result.events.filter(event=>
      event.type==='adjudication');
    assert.equal(entry.result.specialDecisionCount,fromEvents.length,
      'Decision counter must match replayed event chronology');
    const openPlayFromEvents=entry.result.events.filter(event=>
      event.type==='source'&&event.source.type==='shot'&&
      event.source.outcome==='goal').length;
    assert.equal(openPlayFromEvents,
      report.home.openPlayGoals+report.away.openPlayGoals,
      'Score must reconcile with generated shots');
    eventTotals.matchesWithSpecialDecisions+=Number(fromEvents.length>0);
    const cards=new Map();
    for(const command of entry.source.plannedCommands){
      if(command.kind==='caution'){
        eventTotals.cautions++;
        const k=JSON.stringify([command.teamId,command.playerId]);
        const count=(cards.get(k)??0)+1;
        cards.set(k,count);
        if(count===2)eventTotals.secondYellowDismissals++;
      }else if(command.kind==='direct-red'){
        eventTotals.straightReds++;
      }else if(command.kind==='injury-withdrawal'){
        eventTotals.fictionalInjuryWithdrawals++;
      }
    }
  }
  assert.equal(eventTotals.goals,
    eventTotals.openPlayGoals+eventTotals.penaltyGoals+
      eventTotals.ownGoalsFor,'League goal type totals must reconcile');
  assert.ok(eventTotals.shotsOnTarget<=eventTotals.shots,
    'Source shots on target cannot exceed open-play shots');
  assert.ok(Number.isSafeInteger(eventTotals.openPlayXgMilli)&&
    eventTotals.openPlayXgMilli>=0,'Source xG must be bounded');
  assert.equal(eventTotals.goals,
    table.reduce((sum,t)=>sum+t.goalsFor,0),
    'League event goals must reconcile with the final standings');
  const ranks=table.map((t,i)=>({
    rank:i+1,clubId:t.clubId,club:clubName.get(t.clubId),
    points:t.points,wins:t.won,draws:t.drawn,losses:t.lost,
    goalDifference:t.goalDifference,goalsFor:t.goalsFor,
  }));
  results.push({seed,fixtureCount:240,finalTableHash:digest,
    ordering:table.map(t=>t.clubId),
    champion:clubName.get(table[0].clubId),
    pointsChampion:table[0].points,
    selectedClubRank:table.findIndex(t=>
      t.clubId===career.selectedClubId)+1,
    totalGoals:table.reduce((sum,t)=>sum+t.goalsFor,0),
    eventTotals,outcomeTotals,
    perMatch:{
      goals:eventTotals.goals/240,
      homeWins:outcomeTotals.homeWins/240,
      draws:outcomeTotals.draws/240,
      awayWins:outcomeTotals.awayWins/240,
      shots:eventTotals.shots/240,
      shotsOnTarget:eventTotals.shotsOnTarget/240,
      openPlayXgMilli:eventTotals.openPlayXgMilli/240,
      cautions:eventTotals.cautions/240,
      dismissals:(eventTotals.straightReds+
        eventTotals.secondYellowDismissals)/240,
    },
    elapsedSeconds:Number(((performance.now()-start)/1000).toFixed(2)),
    ranks});
  console.log('complete: seed='+seed+', champion='+
    clubName.get(table[0].clubId)+', ownRank='+
    results.at(-1).selectedClubRank+', digest='+digest.slice(0,12));
}
const uniqueOrderings=new Set(results.map(r=>r.ordering.join('|'))).size;
const uniqueResultDigests=new Set(results.map(r=>r.finalTableHash)).size;
const rankSpans=catalog.clubs.map(club=>{
  const positions=results.map(r=>r.ordering.indexOf(club.id)+1);
  return{club:club.displayName,minRank:Math.min(...positions),
    maxRank:Math.max(...positions)};
});
const report={
  provenance:agency?
    'FootClubSim v188 journal with versioned manager-agency source '+specialGoalSourceVersion+' and full fictional personnel':
    specialGoalSourceVersion===2?
    'FootClubSim v188 journal with versioned v191 shot and v190 internal special-goal hypotheses':
    specialGoalSourceVersion===1?
      'FootClubSim v188 journal with versioned v190 experimental internal special-goal source':
      'FootClubSim v188 preview, local source-replayed deterministic cohort',
  catalogId:catalog.packId,catalogVersion:catalog.packVersion,
  sampleSize:results.length,seeds,uniqueOrderings,uniqueResultDigests,
  champions:[...new Set(results.map(r=>r.champion))],
  movedClubs:rankSpans.filter(r=>r.minRank!==r.maxRank).length,
  rankSpans,results,
  caveat:'Reproducible prototype smoke, NOT competition realism calibration, '+
    'source rights clearance or owner acceptance.',
  specialGoalDecisionSource:agency?'M2_MANAGER_AGENCY_SOURCE_'+specialGoalSourceVersion+'_PROVISIONAL':
    specialGoalSourceVersion===2?
    'V191_TUNED_SHOTS_AND_V190_SPECIAL_GOALS_NOT_CALIBRATED':
    specialGoalSourceVersion===1?
      'V190_INTERNAL_NEW_CAREER_PROVISIONAL_NOT_CALIBRATED':
      'UNCONNECTED_IN_CURRENT_V188_GENERATOR',
  ...(specialGoalSourceVersion!==undefined?
    {specialGoalSourceVersion}:{}),
  refereeEventAuthorityAuthenticated:false,
  independentExternalRateComparison:false,
  ...(medicalPolicyVersion===5?{medicalPolicyVersion:5}:{}),
  ...(fixtureCalendarPolicyVersion===2?{fixtureCalendarPolicyVersion:2}:{}),
};
assert.ok(uniqueResultDigests>1,
  'Different career seeds must not produce identical entire match journals');
assert.ok(uniqueOrderings>1,
  'All sampled complete seasons had the same final club ordering');
assert.ok(report.movedClubs>0,
  'No sampled club changed its finishing rank');
if(specialGoalSourceVersion!==undefined){
  assert.ok(results.reduce((sum,r)=>sum+r.eventTotals.penaltiesTaken,0)>0,
    'New-career multi-seed cohort contained no verified penalties');
  assert.ok(results.reduce((sum,r)=>sum+r.eventTotals.ownGoalsFor,0)>0,
    'New-career multi-seed cohort contained no verified own goals');
}
const output=argument('--output=');
if(output)writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log('SEASON DIVERSITY PASS: '+JSON.stringify({
  sampleSize:report.sampleSize,uniqueOrderings,uniqueResultDigests,
  distinctChampions:report.champions.length,movedClubs:report.movedClubs,
  selectedClubRanks:results.map(r=>r.selectedClubRank),
  totalGoals:results.map(r=>r.totalGoals),
}));
