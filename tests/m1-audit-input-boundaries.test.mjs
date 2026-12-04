import test from 'node:test';
import assert from 'node:assert/strict';
import {validM1V104ResearchParameters} from '../dist/core/m1-phases-v5.js';
import {deriveM1FixtureSeed} from '../dist/core/m1-fixture-seed.js';
import {verifyM1V158CommandShape}
  from '../dist/core/m1-v158-generated-goal-stops.js';
import {deriveM1V186Law5FromCausalSource}
  from '../dist/core/m1-v186-law5-causal.js';

test('research parameter admission never evaluates an accessor',()=>{
  let reads=0;
  const clean={shotOpportunityMultiplier:1,xgMultiplier:1,saveMultiplier:1};
  const bad={...clean};
  Object.defineProperty(bad,'xgMultiplier',{enumerable:true,get(){
    reads++;throw Error('must not evaluate');
  }});
  assert.equal(validM1V104ResearchParameters(clean),true);
  assert.equal(validM1V104ResearchParameters(bad),false);
  assert.equal(reads,0);
});

test('direct v158 command shape rejects malformed times and accessors',()=>{
  const fixture='fixture-1',team='club-1',seed=42;
  const prematch={rngSeed:deriveM1FixtureSeed(seed,fixture)};
  const command={schemaVersion:1,kind:'substitute-normal',
    commandId:'v158-sub-'+fixture+'-0',fixtureId:fixture,teamId:team,
    outPlayerId:'player-1',inPlayerId:'player-2',actor:{kind:'player'},
    elapsedSeconds:300,stoppage:'referee-authorized'};
  const verify=(p,c)=>verifyM1V158CommandShape(p,{},[c],fixture,team,seed);
  assert.equal(verify(prematch,command),true);
  for(const time of ['300',null,301,{toString:null,valueOf:null}]){
    assert.equal(verify(prematch,{...command,elapsedSeconds:time}),false);
  }
  let reads=0;
  const bad={...command};
  Object.defineProperty(bad,'elapsedSeconds',{enumerable:true,get(){
    reads++;throw Error('must not evaluate');
  }});
  assert.equal(verify(prematch,bad),false);
  assert.equal(verify({get rngSeed(){reads++;throw Error('must not evaluate');}},command),false);
  assert.equal(reads,0);
});

test('v186 typed projection fails closed on malformed nested JSON',()=>{
  const source={ok:true,fixtureId:'fixture-1',causalAssessments:[null],
    generatedIncidents:[],syntheticTreatmentActions:[],
    match:{ok:true,events:[]}};
  const result={ok:true,fixtureId:'fixture-1',events:[]};
  const invalid={ok:false,error:'INVALID_CAUSAL_SOURCE'};
  assert.deepEqual(deriveM1V186Law5FromCausalSource(source,result),invalid);
  assert.deepEqual(deriveM1V186Law5FromCausalSource(null,result),invalid);
  assert.deepEqual(deriveM1V186Law5FromCausalSource(source,null),invalid);
});
