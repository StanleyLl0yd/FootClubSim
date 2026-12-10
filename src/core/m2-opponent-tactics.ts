import type {Fixture} from './fixtures.js';
import type {Player} from './model.js';
import type {M1V188Entry} from './m1-v188-league-source-journal.js';
import type {TacticalPlan} from './tactics.js';
import {deriveM1V188PrematchBrief} from './m1-v188-prematch-brief.js';
import {deriveM2TacticalAdvice} from './m2-tactical-advice.js';

/** Policy 1: a deterministic fictional coach of fixed tactical skill 12.
 * The caller supplies only the verified completed prefix and legal XI.
 * No future simulation, opponent human commands, or engine bonus. */
export function deriveM2OpponentTactics(
  base:TacticalPlan,starters:readonly string[],
  players:ReadonlyMap<string,Player>,condition:ReadonlyMap<string,number>,
  schedule:readonly Fixture[],prefix:readonly Pick<M1V188Entry,'fixtureId'|'result'>[],
  opponentClubId:string,
):TacticalPlan|null{
  const brief=deriveM1V188PrematchBrief(schedule,prefix,base.clubId,opponentClubId);
  if(!brief)return null;
  const advice=deriveM2TacticalAdvice({...base,schemaVersion:2},
    starters,players,condition,brief,12);
  if(!advice)return null;
  if(advice.formGapMilli===null&&advice.fatigued)
    return {...advice.plan,pressing:30,tempo:30};
  return advice.plan;
}
