import assert from 'node:assert/strict';
import {createLigaPrikolovFullPersonnelCatalog} from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch} from '../dist/core/m1-v188-league-source-journal.js';
const catalog=createLigaPrikolovFullPersonnelCatalog();
const clubs=[0,5,10,15].map(index=>catalog.clubs[index].id);
const players=new Map(catalog.players.map(p=>[p.id,p]));
const seeds=[11,41,73,113];
const results=[];
const sourceArg=process.argv.find(arg=>arg.startsWith('--source='));
if(sourceArg!==undefined&&!['--source=2','--source=3','--source=4'].includes(sourceArg))
  throw Error('Expected --source=2, --source=3 or --source=4');
for(const source of sourceArg?[Number(sourceArg.at(-1))]:[2,3]){
  const aggregates={};
  const sign=r=>Math.sign(r.own.goals-r.opp.goals);
  const stats=(p,side,other)=>({own:p.request.result.report[side],opp:p.request.result.report[other]});
  const compare=(label,a,b)=>{
    const v=aggregates[label]??={pairs:0,scoreChanged:0,wdlChanged:0,ownGoalsDelta:0,oppGoalsDelta:0,ownXgDeltaMilli:0,oppXgDeltaMilli:0,ownShotsDelta:0,oppShotsDelta:0,maxScoreDelta:0};
    v.pairs++;
    const d=b.own.goals-a.own.goals, o=b.opp.goals-a.opp.goals;
    v.scoreChanged+=Number(d!==0||o!==0);
    v.wdlChanged+=Number(sign(a)!==sign(b));
    v.ownGoalsDelta+=d;v.oppGoalsDelta+=o;
    v.ownXgDeltaMilli+=b.own.xgMilli-a.own.xgMilli;
    v.oppXgDeltaMilli+=b.opp.xgMilli-a.opp.xgMilli;
    v.ownShotsDelta+=b.own.shots-a.own.shots;
    v.oppShotsDelta+=b.opp.shots-a.opp.shots;
    v.maxScoreDelta=Math.max(v.maxScoreDelta,Math.abs(d)+Math.abs(o));
  };
  for(const selected of clubs)for(const seed of seeds){
    const initial=createInitialCareer(catalog,selected,seed,'agency-'+selected+'-'+seed);
    const started=startM1V188LeagueJournal(initial);
    assert.ok(started.ok);
    const journal=started.journal;
    const before=JSON.stringify(journal);
    const prep=(choice)=>prepareM1V188LeagueMatch(initial,journal,[],undefined,5,choice,source,[],2,3,1);
    const base=prep(undefined);
    assert.ok(base?.ok,JSON.stringify(base).slice(0,300));
    const pm=base.request.prematch;
    const side=pm.fixture.homeClubId===selected?'home':'away',other=side==='home'?'away':'home';
    assert.equal(pm.fixture[side+'ClubId'],selected);
    const xi=pm[side+'Lineup'].starters;
    const tactics=pm[side+'Tactics'];
    const evaluate=(plan,starters=xi)=>{
      const p=prep({schemaVersion:1,clubId:selected,starters:[...starters],tactics:plan});
      assert.ok(p?.ok,JSON.stringify(p).slice(0,300));
      const q=p.request.prematch;
      assert.deepEqual(q.fixture,pm.fixture);
      assert.equal(q.rngSeed,pm.rngSeed);
      assert.deepEqual(q[other+'Lineup'],pm[other+'Lineup']);
      assert.deepEqual(q[other+'Tactics'],pm[other+'Tactics']);
      assert.deepEqual(q[side+'Lineup'].starters,starters);
      assert.deepEqual(q[side+'Tactics'],plan);
      return p;
    };
    const neutral={...tactics,schemaVersion:2,mentality:0,pressing:50,compactness:50,defensiveLine:50,passingRisk:50,tempo:50};
    const normal=evaluate(neutral);
    const repeat=evaluate(neutral);
    assert.deepEqual(normal.request.result,repeat.request.result);
    for(const field of ['mentality','pressing','compactness','defensiveLine','passingRisk','tempo']){
      const a=evaluate({...neutral,[field]:field==='mentality'?-1:0});
      const b=evaluate({...neutral,[field]:field==='mentality'?1:100});
      compare(field,stats(a,side,other),stats(b,side,other));
    }
    const alternate=neutral.formation==='5-3-2'?'4-2-3-1':'5-3-2';
    compare('formation-only',stats(normal,side,other),stats(evaluate({...neutral,formation:alternate}),side,other));
    const bench=pm[side+'Lineup'].bench;
    const quality=p=>p.primaryPosition==='GK'?(p.attributes.reflexes+p.attributes.handling+p.attributes.oneOnOnes)/3:(p.attributes.shortPassing+p.attributes.decisions+p.attributes.finishing+p.attributes.marking+p.attributes.offBallMovement)/5;
    const used=new Set(xi);
    let replacements=0;
    const weaker=xi.map(id=>{
      const current=players.get(id);
      const candidate=bench.map(k=>players.get(k)).filter(p=>!used.has(p.id)&&p.primaryPosition===current.primaryPosition&&(!p.foreignerForCompetition||current.foreignerForCompetition)&&quality(p)<quality(current)-5).sort((a,b)=>quality(a)-quality(b))[0];
      if(!candidate)return id;
      used.add(candidate.id);replacements++;return candidate.id;
    });
    if(replacements)compare('legal-weaker-XI',stats(normal,side,other),stats(evaluate(neutral,weaker),side,other));
    assert.equal(JSON.stringify(journal),before);
    console.log('AGENCY_PAIR_SEED '+JSON.stringify({source,selected,seed,fixture:pm.fixture.id,replacements}));
  }
  results.push({source,aggregates});
}
console.log('AGENCY_COMPARISON '+JSON.stringify({packVersion:catalog.packVersion,seeds,clubs,results}));
