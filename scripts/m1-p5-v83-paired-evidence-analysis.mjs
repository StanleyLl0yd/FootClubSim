import {argv} from 'node:process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import retainedEvidence from '../data/m1-p5-v83-balanced-fixture-evidence.json' with {type:'json'};
import reference from '../data/rpl-2025-26-p5-reference.json' with {type:'json'};

const FIELDS=['attempted','accepted','rejected','homeWins','draws','awayWins',
  'zeroZero','goals','homeGoals','awayGoals','shots','medicalWithdrawals'];
const empty=()=>Object.fromEntries(FIELDS.map(x=>[x,0]));
const add=(target,row)=>{for(const k of FIELDS)target[k]+=row[k];};
const boundedInt=x=>Number.isSafeInteger(x)&&x>=0;
const rate=(n,d)=>n/d;
const percentile=(sorted,q)=>sorted[Math.min(sorted.length-1,Math.max(0,
  Math.floor(q*(sorted.length-1))))];
const pairKey=(a,b)=>[a,b].sort().join('|');

// Independent pins of the retained projection of V81_SHARD_RESULT from
// each original successful job of run 40904920782, in fixture-group order.
// This binds aggregate rows and job ID, not merely the claimed replay digest.
const OBSERVED_SHARD_PINS=Object.freeze([
  '3921261cf7a68bce6e25918ac52a340e0711267a4479f5dcbd8aba4035b934dc',
  '30903910e4a3998ead8e562534026d96c9360e2c81ef1ebb6f8e9e85865f8db7',
  '1765d3d47b12ed356b559ce50fe59f0dbd6ee06dc07a9685e9be18ed9820ef6d',
  '82c2ef66bbf606f8bdbc5f26e61898e5bddf4f8fd4696b9fb6e8f4ff128a1aaa',
  '78191f457192599f127d5096b005ce2fe3a3158be6737fffb5983e26eb45c214',
  '49bbbddf407680ea8da1ec0b79892e44292572597d7429793de71a28d34d2afa',
  '8c0c507ed4ace6984d794eda2926b3a9770866ebcb0e42c7846ac0136e7337e4',
  '84713f2067324c3f5f69b94893d7a5cd049594be8d58cab98df12355d402fc50',
  'ef99d9741983e0d367980323170c16852b20ecfe0a4d5c3816feaab54c775e26',
  '72519a57e28cf1bde824c54ecc80a3cb9bedb42823eca2a29eb3dc7b6c379aaa',
  '2f782fa1ddbb2f60b6008c7534acf20be97b45bd6c43835f95872d02f60914c8',
  '63cd895b743fba5483f7ba5ee98df6943cd990813f4101ddaf139b3f31af2d3c',
  'd0a7b360d3f257743adf91b975bc1a70f30f3487b17428623e7cf99234edf163',
  '4ac77a98226609cc8f93f2dd8786924daff750992228df5cf5ef238506c086b0',
  '995c63200f74ce72ea362b8bae4d816afe5a247d4ce2d81912c2e92379e0880f',
  'a63577f3739939b8bbd8e16220b64dd0ed38fda8a88da2ad9412ed948167ac27',
]);
// Object keys sorted recursively; array order retained. JSON values only.
const canonical=value=>value===null||typeof value!=='object'?
  JSON.stringify(value):Array.isArray(value)?
    '['+value.map(canonical).join(',')+']':
    '{'+Object.keys(value).sort().map(key=>
      JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';

export function verifyM1V83PairedEvidence(evidence=retainedEvidence){
  if(!evidence||evidence.schemaVersion!==1||
      !Array.isArray(evidence.shards)||evidence.shards.length!==16||
      evidence.status!=='SYNTHETIC_V81_REPLAYED_EVIDENCE_NOT_CALIBRATED'||
      evidence.sourceCommit!=='e07b830b48cc36302c58d0e7eb7ca95b7e6bb097'||
      evidence.sourceWorkflowUrl!=='https://github.com/StanleyLl0yd/FootClubSim/actions/runs/40904920782'||
      evidence.sourceCodePath!=='scripts/m1-p5-v81-balanced-final-score-shard.mjs'||
      evidence.syntheticCatalogSeed!==77||
      evidence.reference!=='data/rpl-2025-26-p5-reference.json'||
      evidence.sourceWorkflowRun!==40904920782||
      evidence.matchCount!==3840||evidence.fixtureCount!==240||
      evidence.seedsPerFixture!==16||
      evidence.holdout2024_25Used!==false||
      evidence.modelRngOrSaveChanged!==false)throw Error('V83_BAD_PROVENANCE');
  const names=new Set(),teams=new Map(),pairs=new Map();
  const accumulated=empty(),groupTotals=empty();
  for(let group=0;group<16;group++){
    const shard=evidence.shards[group];
    if(shard.group!==group||shard.perFixture.length!==15||
        !/^[a-f0-9]{64}$/.test(shard.sha256)||
        !boundedInt(shard.jobId))throw Error('V83_BAD_SHARD');
    if(createHash('sha256').update(canonical(shard)).digest('hex')!==
        OBSERVED_SHARD_PINS[group])throw Error('V83_OBSERVED_SHARD_CHANGED');
    const sum=empty();
    for(const row of shard.perFixture){
      if(typeof row.fixtureId!=='string'||names.has(row.fixtureId)||
          typeof row.homeClubId!=='string'||typeof row.awayClubId!=='string'||
          row.homeClubId===row.awayClubId||!boundedInt(row.round)||
          !FIELDS.every(k=>boundedInt(row[k]))||
          row.attempted!==16||row.accepted!==16||row.rejected!==0||
          row.homeWins+row.draws+row.awayWins!==16||
          row.zeroZero>row.draws||
          row.homeGoals+row.awayGoals!==row.goals){
        throw Error('V83_BAD_FIXTURE_ROW');
      }
      names.add(row.fixtureId);
      add(sum,row);add(accumulated,row);
      for(const [team,side] of [[row.homeClubId,'home'],
        [row.awayClubId,'away']]){
        const record=teams.get(team)??{home:0,away:0};
        record[side]++;teams.set(team,record);
      }
      const key=pairKey(row.homeClubId,row.awayClubId);
      const pair=pairs.get(key)??[];
      pair.push(row);pairs.set(key,pair);
    }
    for(const field of FIELDS)if(sum[field]!==shard.synthetic[field])
      throw Error('V83_SHARD_CONSERVATION_'+field);
    add(groupTotals,shard.synthetic);
  }
  if(names.size!==240||teams.size!==16||pairs.size!==120||
      [...teams.values()].some(v=>v.home!==15||v.away!==15)||
      [...pairs.values()].some(rows=>rows.length!==2||
        rows[0].homeClubId!==rows[1].awayClubId||
        rows[0].awayClubId!==rows[1].homeClubId||
        rows[0].round===rows[1].round)){
    throw Error('V83_CALENDAR_NOT_MIRRORED');
  }
  for(const field of FIELDS){
    if(accumulated[field]!==groupTotals[field]||
        accumulated[field]!==evidence.aggregates[field])
      throw Error('V83_GLOBAL_CONSERVATION_'+field);
  }
  if(accumulated.accepted!==3840||accumulated.goals!==4899||
      accumulated.draws!==1704||accumulated.zeroZero!==774||
      accumulated.homeWins!==1088||accumulated.awayWins!==1048||
      accumulated.shots!==24511)throw Error('V83_AGGREGATE_INCONSISTENT');
  const ref=reference.reference;
  if(ref.matches!==240||ref.goalsAllTypes!==609||
      ref.homeWins!==109||ref.awayWins!==64||
      ref.drawnMatches!==67||ref.scorelessFullTimeMatches!==15)
    throw Error('V83_EXTERNAL_REFERENCE_CHANGED');
  return {total:accumulated,pairs:[...pairs.entries()]
    .sort(([a],[b])=>a.localeCompare(b)).map(([key,rows])=>({key,rows}))};
}

// The RNG below is for deterministic statistical resampling only;
// it NEVER runs the game engine and does not modify source seed mapping.
function makeBootstrapRng(seed){
  let x=seed>>>0;
  return ()=>{
    x=(x+0x6D2B79F5)>>>0;
    let t=Math.imul(x^(x>>>15),1|x);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
const indicators=(t)=>({
  finalGoalsPerMatch:rate(t.goals,t.accepted),
  homeWinPercent:rate(100*t.homeWins,t.accepted),
  drawPercent:rate(100*t.draws,t.accepted),
  awayWinPercent:rate(100*t.awayWins,t.accepted),
  finalZeroZeroPercent:rate(100*t.zeroZero,t.accepted),
  sourceShotsPerMatch:rate(t.shots,t.accepted),
  modelGoalPerSourceShot:rate(t.goals,t.shots),
  homeGoalsPerMatch:rate(t.homeGoals,t.accepted),
  awayGoalsPerMatch:rate(t.awayGoals,t.accepted),
  modelWithdrawalRowsPerMatch:rate(t.medicalWithdrawals,t.accepted),
});
const referenceIndicators=()=>({
  finalGoalsPerMatch:reference.reference.goalsAllTypes/reference.reference.matches,
  homeWinPercent:100*reference.reference.homeWins/reference.reference.matches,
  drawPercent:100*reference.reference.drawnMatches/reference.reference.matches,
  awayWinPercent:100*reference.reference.awayWins/reference.reference.matches,
  finalZeroZeroPercent:100*reference.reference.scorelessFullTimeMatches/
    reference.reference.matches,
});
// These are preliminary calibration-target WINDOWS, not approved release gates.
// They must be audited before any engine alteration or validation on holdout.
export const PROVISIONAL_TARGET_WINDOWS=Object.freeze({
  finalGoalsPerMatch:0.35,homeWinPercent:8,drawPercent:7,
  awayWinPercent:8,finalZeroZeroPercent:5,
});
export function analyzeM1V83Evidence(repetitions=2000){
  if(!Number.isSafeInteger(repetitions)||repetitions<100||
      repetitions>10000)throw Error('INVALID_V83_REPETITIONS');
  const verified=verifyM1V83PairedEvidence();
  const observed=indicators(verified.total),real=referenceIndicators();
  const rng=makeBootstrapRng(0x51832026);
  const draws={};
  for(const k of Object.keys(real))draws[k]=[];
  for(let iteration=0;iteration<repetitions;iteration++){
    const selected=empty();
    for(let i=0;i<verified.pairs.length;i++){
      const pair=verified.pairs[Math.floor(rng()*verified.pairs.length)];
      for(const row of pair.rows)add(selected,row);
    }
    const scored=indicators(selected);
    for(const k of Object.keys(real))draws[k].push(scored[k]);
  }
  const comparisons=Object.fromEntries(Object.keys(real).map(k=>{
    draws[k].sort((a,b)=>a-b);
    const difference=observed[k]-real[k];
    return[k,{synthetic:observed[k],reference:real[k],difference,
      illustrativePairedBootstrap95:{
        low:percentile(draws[k],0.025),
        high:percentile(draws[k],0.975),
      },
      provisionalAbsoluteTolerance:PROVISIONAL_TARGET_WINDOWS[k],
      withinProvisionalWindow:Math.abs(difference)<=
        PROVISIONAL_TARGET_WINDOWS[k]}];
  }));
  return{
    schemaVersion:1,
    status:'P5_V83_FULL_CALENDAR_REPLAY_EVIDENCE_NOT_RELEASE_CALIBRATION',
    dataSourceCommit:retainedEvidence.sourceCommit,
    dataSourceRun:retainedEvidence.sourceWorkflowRun,
    sourceReplayedFixtures:240,syntheticOutcomes:3840,
    twoLegClubPairs:verified.pairs.length,
    outcomeSums:verified.total,
    comparisons,
    furtherSyntheticOnlyIndicators:{
      sourceShotsPerMatch:observed.sourceShotsPerMatch,
      modelGoalPerSourceShot:observed.modelGoalPerSourceShot,
      homeGoalsPerMatch:observed.homeGoalsPerMatch,
      awayGoalsPerMatch:observed.awayGoalsPerMatch,
      modelWithdrawalRowsPerMatch:observed.modelWithdrawalRowsPerMatch,
    },
    bootstrap:{resamples:repetitions,analysisSeed:'0x51832026',
      unit:'two-leg club pair, 32 matches (same 16 seeds)',
      caution:'Descriptive sensitivity only: clubs shared between pairs; '+
        'one real reference season; not independent real match samples'},
    preliminaryThresholdsAreReleaseAcceptance:false,
    holdout2024_25Used:false,
    allProductionRngAndSavesUnmodified:true,
    actualRealShotOrXgReferenceAvailable:false,
    actualMedicalOrRefereeAuthorityAuthenticated:false,
    formalCalibrationAccepted:false,
  };
}
if(argv[1]&&resolve(argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(argv.length!==2)throw Error('V83_NO_ARGUMENTS_ACCEPTED');
    process.stdout.write('V83_PAIRED_REPORT='+JSON.stringify(
      analyzeM1V83Evidence())+'\n');
  }catch(error){
    process.stderr.write('V83_ANALYSIS_FAILED:'+
      (error instanceof Error?error.message:'UNKNOWN')+'\n');
    process.exitCode=1;
  }
}
