import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveM2OpponentHistory} from '../dist/core/m2-opponent-history.js';
import {defaultTacticalPlan} from '../dist/core/tactics.js';

const fixtures=Array.from({length:8},(_,index)=>({
  id:'f'+index,round:index+1,homeClubId:index%2?'b':'a',awayClubId:index%2?'a':'b',
}));
const entries=fixtures.map((fixture,index)=>({
  fixtureId:fixture.id,result:{report:{home:{goals:index},away:{goals:1}}},
  source:{prematch:{
    homeTactics:{...defaultTacticalPlan(fixture.homeClubId),pressing:30+index,formation:'4-4-2'},
    awayTactics:{...defaultTacticalPlan(fixture.awayClubId),tempo:70+index,formation:'4-3-3'},
  }},
}));

test('opponent history uses only the committed prefix, correct team orientation and five games',()=>{
  assert.deepEqual(deriveM2OpponentHistory(fixtures,[],'b'),[]);
  const prefix=entries.slice(0,7);
  const original=JSON.stringify(prefix);
  const rows=deriveM2OpponentHistory(fixtures,prefix,'b');
  assert.deepEqual(rows.map(row=>row.fixtureId),['f2','f3','f4','f5','f6']);
  assert.deepEqual(rows[0],{fixtureId:'f2',round:3,otherClubId:'a',home:false,
    goalsFor:1,goalsAgainst:2,plan:{formation:'4-3-3',mentality:0,pressing:50,tempo:72}});
  assert.deepEqual(rows[1],{fixtureId:'f3',round:4,otherClubId:'a',home:true,
    goalsFor:3,goalsAgainst:1,plan:{formation:'4-4-2',mentality:0,pressing:33,tempo:50}});
  assert.equal(JSON.stringify(prefix),original);
  assert.deepEqual(deriveM2OpponentHistory(fixtures,prefix,'c'),[]);
});

test('missing or mismatched historical tactics remain unknown, not invented',()=>{
  const entry=structuredClone(entries[0]);
  delete entry.source.prematch.awayTactics;
  assert.equal(deriveM2OpponentHistory(fixtures,[entry],'b')[0].plan,null);
  entry.source.prematch.awayTactics=defaultTacticalPlan('a');
  assert.equal(deriveM2OpponentHistory(fixtures,[entry],'b')[0].plan,null);
  entry.source.prematch.awayTactics={...defaultTacticalPlan('b'),tempo:101};
  assert.equal(deriveM2OpponentHistory(fixtures,[entry],'b')[0].plan,null);
  assert.equal(deriveM2OpponentHistory(fixtures,[entries[1]],'b'),null);
  entry.result.report.away.goals=-1;
  assert.equal(deriveM2OpponentHistory(fixtures,[entry],'b'),null);
});
