import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';

const [root,variant]=process.argv.slice(2);
const load=name=>import(pathToFileURL(resolve(root,'dist/core',name+'.js')).href);
const {createSyntheticRplScaleCatalog,defaultSyntheticLineup}=await load('synthetic');
const {generateDoubleRoundRobin}=await load('fixtures');
const {defaultTacticalPlan}=await load('tactics');
const {MATCH_LEDGER_VERSION,M0_ENGINE_VERSION,M0_RULES_PACK_ID,
  M0_RULES_PACK_VERSION,deriveMatchLedger,snapshotReplayPrematch}=await load('match-contracts');
const {M1_ENGINE_VERSION,startM1Clock}=await load('m1-clock');
const {RNG_VERSION}=await load('rng');
const {createInitialCareer}=await load('save');
const {startM1V188LeagueJournal,prepareM1V188LeagueMatch,
  applyM1V188LeagueMatch,validateM1V188LeagueJournal}=await load('m1-v188-league-source-journal');

const catalog=createSyntheticRplScaleCatalog(2026);
const fixture=generateDoubleRoundRobin(catalog.clubs.map(c=>c.id))[0].fixtures[0];
const clubs=new Map(catalog.clubs.map(c=>[c.id,c]));
const prematch={schemaVersion:MATCH_LEDGER_VERSION,engineVersion:M1_ENGINE_VERSION,
  rulesPackId:M0_RULES_PACK_ID,rulesPackVersion:M0_RULES_PACK_VERSION,
  fixture,catalog,homeLineup:defaultSyntheticLineup(clubs.get(fixture.homeClubId)),
  awayLineup:defaultSyntheticLineup(clubs.get(fixture.awayClubId)),
  homeTactics:defaultTacticalPlan(fixture.homeClubId),
  awayTactics:defaultTacticalPlan(fixture.awayClubId),
  rosterRules:{starterCount:11,maxBench:12,maxForeignersOnField:7},
  rngAlgorithmVersion:RNG_VERSION,rngSeed:11};
const ledger={...prematch,engineVersion:M0_ENGINE_VERSION,
  events:[{id:'profile-end',sequence:1,elapsedSeconds:5400,type:'full-time'}]};
const hash=createHash('sha256');
function sample(fn,iterations,includeDigest=true){
  const first=fn();
  assert.equal(first.ok,true);
  for(let i=0;i<50;i++)assert.equal(fn().ok,true);
  const started=performance.now();
  let result;
  for(let i=0;i<iterations;i++){
    result=fn();
    assert.equal(result.ok,true);
  }
  const elapsed=performance.now()-started;
  assert.deepEqual(result,first);
  if(includeDigest)hash.update(JSON.stringify(result));
  return elapsed;
}
const ledgerMs=sample(()=>deriveMatchLedger(ledger),1000);
const clockMs=sample(()=>startM1Clock(prematch),1000);
const snapshot=snapshotReplayPrematch?.(prematch)??prematch;
const snapshotClockMs=sample(()=>startM1Clock(snapshot),1000,false);
const initial=createInitialCareer(catalog,catalog.clubs[0].id,11,'a05-profile');
const started=startM1V188LeagueJournal(initial);
assert.equal(started.ok,true);
let journal=started.journal,prepareMs=0,applyMs=0;
for(let i=0;i<8;i++){
  let t=performance.now();
  const proposal=prepareM1V188LeagueMatch(initial,journal);
  prepareMs+=performance.now()-t;
  assert.equal(proposal?.ok,true,JSON.stringify(proposal).slice(0,200));
  t=performance.now();
  const result=applyM1V188LeagueMatch(initial,journal,proposal.request);
  applyMs+=performance.now()-t;
  assert.equal(result.ok,true,JSON.stringify(result).slice(0,200));
  journal=result.journal;
  assert.equal(journal.revision,i+1);
}
const t=performance.now();
const replay=validateM1V188LeagueJournal(initial,journal);
const replayMs=performance.now()-t;
assert.equal(replay.ok,true);
assert.deepEqual(replay.journal,journal);
hash.update(JSON.stringify(journal));
console.log(JSON.stringify({variant,node:process.version,revision:journal.revision,
  digest:hash.digest('hex'),ledgerMs,clockMs,snapshotClockMs,prepareMs,applyMs,replayMs}));
