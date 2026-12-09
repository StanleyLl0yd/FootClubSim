import type {Player} from './model.js';
import type {M1V188PrematchBrief,M1V188RecentResult}
  from './m1-v188-prematch-brief.js';
import {inspectM1V2FormationFit} from './m1-v2-formation-fit.js';
import {validateTacticalPlan,type TacticalPlan} from './tactics.js';

export const M2_TACTIC_FORMATIONS=['4-2-3-1','4-3-3','4-4-2','4-1-4-1',
  '3-5-2','3-4-3','5-3-2'] as const;
export type M2TacticalAdvice=Readonly<{
  plan:TacticalPlan;skill:number;fit:number;
  ownGames:number;opponentGames:number;
  formGapMilli:number|null;thresholdMilli:number;
  fatigued:boolean;
}>;

function goalDifference(form:readonly M1V188RecentResult[]):number|null{
  if(form.length>5||form.some(row=>
    !Number.isSafeInteger(row.goalsFor)||row.goalsFor<0||row.goalsFor>1000||
    !Number.isSafeInteger(row.goalsAgainst)||row.goalsAgainst<0||
    row.goalsAgainst>1000))return null;
  return form.reduce((total,row)=>total+row.goalsFor-row.goalsAgainst,0);
}

/** Optional human-manager advice, never a simulation, engine bonus or
 * probability forecast. Only the supplied committed form and current
 * selected XI/condition are read. The caller verifies legal eligibility.
 * Keep the current formation on equal fit and preserve other plan sliders.
 */
export function deriveM2TacticalAdvice(
  current:TacticalPlan,starters:readonly string[],
  players:ReadonlyMap<string,Player>,condition:ReadonlyMap<string,number>,
  brief:M1V188PrematchBrief,skill:number,
):M2TacticalAdvice|null{
  if(!Number.isSafeInteger(skill)||skill<1||skill>20||
      current.schemaVersion!==2||validateTacticalPlan(current,current.clubId).length||
      starters.some(id=>{
        const ready=condition.get(id);
        return ready===undefined||!Number.isSafeInteger(ready)||ready<35||ready>100;
      }))return null;
  let fit=inspectM1V2FormationFit(current.formation,starters,players);
  if(!fit)return null;
  let formation=current.formation;
  for(const candidate of M2_TACTIC_FORMATIONS){
    const value=inspectM1V2FormationFit(candidate,starters,players);
    if(value&&value.mismatch<fit.mismatch){formation=candidate;fit=value;}
  }
  const own=goalDifference(brief.ownForm);
  const opponent=goalDifference(brief.opponentForm);
  if(own===null||opponent===null)return null;
  const ownGames=brief.ownForm.length,opponentGames=brief.opponentForm.length;
  const thresholdMilli=2000-75*skill;
  const fatigued=starters.reduce((total,id)=>total+condition.get(id)!,0)<75*11;
  const formGapMilli=ownGames>=3&&opponentGames>=3?
    Math.round(1000*(own*opponentGames-opponent*ownGames)/
      (ownGames*opponentGames)):null;
  // This is a conservative, explainable advice threshold, not calibrated
  // match odds. Stronger tactical skill recognizes a smaller form gap.
  // With insufficient history do not invent an opponent assessment.
  let plan:TacticalPlan={...current,formation};
  if(formGapMilli!==null){
    const mentality=formGapMilli>thresholdMilli?1:
      formGapMilli< -thresholdMilli?-1:0;
    const intensity=fatigued||mentality<0?30:mentality>0?70:50;
    plan={...plan,mentality,pressing:intensity,tempo:intensity};
  }
  return {plan,skill,fit:fit.fit,ownGames,opponentGames,
    formGapMilli,thresholdMilli,fatigued};
}
