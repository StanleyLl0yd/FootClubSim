import test from 'node:test';
import assert from 'node:assert/strict';
import {createLigaPrikolovPreviewCatalog}
  from '../dist/app/ligaPrikolovPreviewCatalog.js';
import {defaultTacticalPlan,validateTacticalPlan} from '../dist/core/tactics.js';
import {inspectM1V2FormationFit} from '../dist/core/m1-v2-formation-fit.js';
import {suggestM1V2FormationXI} from '../dist/core/m1-v2-lineup-advisor.js';
import {deriveM2TacticalAdvice} from '../dist/core/m2-tactical-advice.js';

const catalog=createLigaPrikolovPreviewCatalog(2026);
const club=catalog.clubs[0];
const players=new Map(catalog.players.map(p=>[p.id,p]));
const starters=suggestM1V2FormationXI('4-4-2',club.registeredPlayerIds,players).starters;
const current={...defaultTacticalPlan(club.id),schemaVersion:2,formation:'4-4-2',
  mentality:2,pressing:80,tempo:90,passingRisk:60};
const ready=new Map(starters.map(id=>[id,100]));
const form=(gf,ga,n=3)=>Array.from({length:n},(_,i)=>({
  round:i+1,opponentClubId:'other',home:true,goalsFor:gf,goalsAgainst:ga,
  outcome:gf>ga?'win':gf<ga?'loss':'draw',
}));
const brief=(ownForm,opponentForm)=>({ownForm,opponentForm,
  headToHead:{played:0,won:0,drawn:0,lost:0}});
const advise=(history,skill=15,condition=ready,plan=current,xi=starters)=>
  deriveM2TacticalAdvice(plan,xi,players,condition,history,skill);

test('tactical knowledge changes the advice threshold, not the player or engine',()=>{
  const history=brief(form(2,1),form(1,1));
  const before=JSON.stringify({current,starters,history,players:[...players]});
  const cautious=advise(history,5);
  const analytical=advise(history,15);
  assert.equal(cautious.formGapMilli,1000);
  assert.equal(cautious.plan.mentality,0);
  assert.equal(analytical.plan.mentality,1);
  assert.equal(analytical.plan.pressing,70);
  assert.equal(analytical.plan.tempo,70);
  assert.equal(analytical.plan.passingRisk,60);
  assert.deepEqual(validateTacticalPlan(analytical.plan,club.id),[]);
  assert.deepEqual(advise(history,15),analytical);
  assert.equal(JSON.stringify({current,starters,history,players:[...players]}),before);
  const reverse=advise(brief(form(1,1),form(2,1)),15);
  assert.equal(reverse.plan.mentality,-1);
  assert.equal(reverse.plan.pressing,30);
});
test('unknown form retains manual intensity, fit is nondecreasing, fatigue bounds intensity',()=>{
  const noHistory=advise(brief([],form(2,0)));
  assert.equal(noHistory.formGapMilli,null);
  assert.equal(noHistory.plan.mentality,current.mentality);
  assert.equal(noHistory.plan.pressing,current.pressing);
  assert.equal(noHistory.plan.tempo,current.tempo);
  assert.ok(noHistory.fit>=inspectM1V2FormationFit(current.formation,starters,players).fit);
  const tied=advise(brief([],[]),10,ready,{...current,formation:noHistory.plan.formation});
  assert.equal(tied.plan.formation,noHistory.plan.formation);
  const tired=advise(brief(form(3,0),form(1,1)),20,
    new Map(starters.map(id=>[id,74])));
  assert.equal(tired.fatigued,true);
  assert.equal(tired.plan.mentality,1);
  assert.equal(tired.plan.pressing,30);
  assert.equal(tired.plan.tempo,30);
});
test('refuse invalid skills, duplicate/incomplete XI, unknown condition and malformed form',()=>{
  const history=brief(form(1,0),form(1,1));
  for(const skill of [0,21,1.5,NaN])assert.equal(advise(history,skill),null);
  assert.equal(advise(history,10,new Map()),null);
  assert.equal(advise(history,10,ready,current,starters.slice(0,10)),null);
  assert.equal(advise(history,10,ready,current,[...starters.slice(0,10),starters[0]]),null);
  assert.equal(advise(brief(form(-1,0),form(1,1))),null);
  assert.equal(advise(brief(form(1,0,6),form(1,1))),null);
  assert.equal(advise(history,10,ready,{...current,schemaVersion:1}),null);
});
