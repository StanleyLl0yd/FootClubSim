import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveM2PauseAdvice} from '../dist/core/m2-pause-advice.js';

const score=(overrides={})=>({fixtureId:'fixture',elapsedSeconds:2700,
  homeGoals:0,awayGoals:0,homeShots:6,awayShots:2,sourceEventCount:20,...overrides});
test('adaptation skill affects how readily a manager reacts to the same prefix',()=>{
  const prefix=score();
  const before=JSON.stringify(prefix);
  const low=deriveM2PauseAdvice(prefix,true,5);
  const high=deriveM2PauseAdvice(prefix,true,15);
  assert.equal(low.reason,'balance');
  assert.equal(low.shotThreshold,6);
  assert.equal(high.reason,'opportunity');
  assert.equal(high.shotThreshold,4);
  assert.deepEqual([high.mentality,high.pressing,high.tempo],[1,70,70]);
  const away=deriveM2PauseAdvice(prefix,false,15);
  assert.equal(away.reason,'pressure');
  assert.deepEqual([away.mentality,away.pressing,away.tempo],[-1,30,30]);
  assert.deepEqual(deriveM2PauseAdvice(prefix,true,15),high);
  assert.equal(JSON.stringify(prefix),before);
});
test('late score and meaningful deficits prompt a response; early shots alone do not',()=>{
  const late=score({elapsedSeconds:3600,homeGoals:1,awayGoals:2});
  assert.equal(deriveM2PauseAdvice(late,true,1).reason,'chase');
  assert.equal(deriveM2PauseAdvice(late,false,1).reason,'protect');
  assert.equal(deriveM2PauseAdvice(score({elapsedSeconds:300,awayGoals:2}),true,1).reason,'chase');
  assert.equal(deriveM2PauseAdvice(score({elapsedSeconds:1500}),true,20).reason,'balance');
  assert.equal(deriveM2PauseAdvice(score({homeGoals:1,homeShots:2,awayShots:10}),true,10).reason,'protect');
  assert.equal(deriveM2PauseAdvice(score({awayGoals:1,homeShots:2,awayShots:10}),true,10).reason,'chase');
});
test('invalid manager skill, invalid pause and malformed shot or goal totals are rejected',()=>{
  for(const skill of [0,21,1.5,NaN])assert.equal(deriveM2PauseAdvice(score(),true,skill),null);
  for(const elapsedSeconds of [0,299,301,5400,Infinity])
    assert.equal(deriveM2PauseAdvice(score({elapsedSeconds}),true,10),null);
  for(const overrides of [{homeGoals:-1},{awayShots:NaN},{homeShots:2.5},{awayGoals:Infinity}])
    assert.equal(deriveM2PauseAdvice(score(overrides),true,10),null);
  assert.equal(deriveM2PauseAdvice(score(),'home',10),null);
});
