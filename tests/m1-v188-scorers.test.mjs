import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticRplScaleCatalog}
  from '../dist/core/synthetic.js';
import {createInitialCareer} from '../dist/core/save.js';
import {createLigaPrikolovPreviewCatalog}
  from '../dist/app/ligaPrikolovPreviewCatalog.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,inspectM1V188LeagueCalendar,
  validateM1V188LeagueJournal}
  from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM1V188ScorerStandings}
  from '../dist/core/m1-v188-scorers.js';

const catalog=createSyntheticRplScaleCatalog(2026);
const initial=createInitialCareer(catalog,catalog.clubs[0].id,17,
  'source-only-league-scorers');
const [home,away]=catalog.clubs;
const positions=new Map(catalog.players.map(p=>[p.id,p.primaryPosition]));
const [h1]=home.registeredPlayerIds.filter(id=>positions.get(id)!=='GK');
const [a1,a2]=away.registeredPlayerIds.filter(id=>positions.get(id)!=='GK');
const fixture={id:'league-1',round:1,
  homeClubId:home.id,awayClubId:away.id};
const future={id:'league-2',round:2,
  homeClubId:away.id,awayClubId:home.id};
const goal=(teamId,playerId,time)=>({
  type:'source',source:{type:'shot',teamId,playerId,
    outcome:'goal',elapsedSeconds:time},
});
const penalty=(teamId,playerId,time)=>({
  type:'adjudication',elapsedSeconds:time,
  decision:{kind:'penalty-kick',teamId,playerId,outcome:'scored'},
});
const ownGoal=(beneficiary,playerId,time)=>({
  type:'adjudication',elapsedSeconds:time,
  decision:{kind:'own-goal',teamId:beneficiary,playerId},
});
// Minimal projection fixture, not a replay-validated journal entry.
const entry={
  fixtureId:fixture.id,round:fixture.round,
  source:{prematch:{fixture}},
  result:{
    report:{
      home:{goals:3,shots:2,shotsOnTarget:2,penaltiesTaken:1,xgMilli:300},
      away:{goals:1,shots:1,shotsOnTarget:1,penaltiesTaken:0,xgMilli:250},
    },
    events:[
      goal(home.id,h1,300),penalty(home.id,h1,600),
      ownGoal(home.id,a2,1100),goal(away.id,a1,2200),
    ],
  },
};

test('top scorers expose only played goals, excluding own goals',()=>{
  const before=JSON.stringify(entry);
  const blank=deriveM1V188ScorerStandings(initial,
    [fixture,future],[]);
  assert.deepEqual(blank,{matches:0,totalGoals:0,ownGoals:0,rows:[]});
  const current=deriveM1V188ScorerStandings(initial,
    [fixture,future],[entry]);
  assert.deepEqual(current,{
    matches:1,totalGoals:4,ownGoals:1,
    rows:[
      {playerId:h1,clubId:home.id,goals:2,penaltyGoals:1},
      {playerId:a1,clubId:away.id,goals:1,penaltyGoals:0},
    ],
  });
  assert.equal(JSON.stringify(entry),before);
});

test('scorer standings reject inconsistent source and calendar',()=>{
  const fixtures=[fixture,future];
  assert.equal(deriveM1V188ScorerStandings(initial,[],[entry]),null);
  assert.equal(deriveM1V188ScorerStandings(initial,fixtures,
    [{...entry,fixtureId:'not-scheduled'}]),null);
  assert.equal(deriveM1V188ScorerStandings(initial,fixtures,
    [{...entry,result:{...entry.result,report:{
      ...entry.result.report,home:{...entry.result.report.home,goals:4},
    }}}]),null);
  const wrongPlayer=structuredClone(entry);
  wrongPlayer.result.events[0].source.playerId=a1;
  assert.equal(deriveM1V188ScorerStandings(initial,fixtures,
    [wrongPlayer]),null);
  const wrongOwnGoal=structuredClone(entry);
  wrongOwnGoal.result.events[2].decision.playerId=h1;
  assert.equal(deriveM1V188ScorerStandings(initial,fixtures,
    [wrongOwnGoal]),null);
});

test('default playable source credits penalties and excludes own goals from scorers',()=>{
  const preview=createLigaPrikolovPreviewCatalog(2026);
  let penaltyWitness=false,ownGoalWitness=false;
  for(let seed=1;seed<=64&&!(penaltyWitness&&ownGoalWitness);seed++){
    const career=createInitialCareer(preview,preview.clubs[0].id,seed,
      'v188-scorers-default-'+seed);
    const started=startM1V188LeagueJournal(career);
    assert.ok(started.ok);
    const proposal=prepareM1V188LeagueMatch(career,started.journal,
      [],undefined,5,undefined,2,[],2);
    assert.ok(proposal?.ok,'default source must be playable: '+seed);
    const report=proposal.request.result.report;
    const penalties=report.home.penaltyGoals+report.away.penaltyGoals;
    const ownGoals=report.home.ownGoalsFor+report.away.ownGoalsFor;
    if((!penalties||penaltyWitness)&&(!ownGoals||ownGoalWitness))continue;
    const saved=applyM1V188LeagueMatch(career,started.journal,proposal.request);
    assert.ok(saved.ok);
    assert.ok(validateM1V188LeagueJournal(career,
      structuredClone(saved.journal)).ok);
    const calendar=inspectM1V188LeagueCalendar(career,saved.journal);
    assert.ok(calendar.ok);
    const scorers=deriveM1V188ScorerStandings(career,calendar.fixtures,
      saved.journal.entries);
    assert.ok(scorers);
    assert.equal(scorers.matches,1);
    assert.equal(scorers.totalGoals,report.home.goals+report.away.goals);
    assert.equal(scorers.ownGoals,ownGoals);
    assert.equal(scorers.rows.reduce((n,row)=>n+row.goals,0),
      scorers.totalGoals-ownGoals);
    assert.equal(scorers.rows.reduce((n,row)=>n+row.penaltyGoals,0),penalties);
    for(const event of saved.journal.entries[0].result.events){
      if(event.type!=='adjudication'||event.decision.kind!=='penalty-kick'||
          event.decision.outcome!=='scored')continue;
      const row=scorers.rows.find(r=>r.playerId===event.decision.playerId);
      assert.ok(row&&row.clubId===event.decision.teamId&&row.penaltyGoals>0);
    }
    penaltyWitness ||= penalties>0;
    ownGoalWitness ||= ownGoals>0;
  }
  assert.ok(penaltyWitness&&ownGoalWitness,
    'bounded deterministic default-source sample must contain both goal types');
});
