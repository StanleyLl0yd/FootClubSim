import type {Fixture} from './fixtures.js';
import type {M1V188Entry} from './m1-v188-league-source-journal.js';
import {validateTacticalPlan,type TacticalPlan} from './tactics.js';

export type M2OpponentHistoryRow=Readonly<{
  fixtureId:string;round:number;otherClubId:string;home:boolean;
  goalsFor:number;goalsAgainst:number;
  plan:Readonly<Pick<TacticalPlan,'formation'|'mentality'|'pressing'|'tempo'>>|null;
}>;

/** Read-only scouting of the last five committed matches, never a future XI. */
export function deriveM2OpponentHistory(fixtures:readonly Fixture[],
  entries:readonly Pick<M1V188Entry,'fixtureId'|'result'|'source'>[],
  clubId:string):readonly M2OpponentHistoryRow[]|null{
  if(entries.length>fixtures.length)return null;
  const rows:M2OpponentHistoryRow[]=[];
  for(const [index,entry] of entries.entries()){
    const fixture=fixtures[index];
    if(!fixture||fixture.id!==entry.fixtureId)return null;
    const home=fixture.homeClubId===clubId;
    if(!home&&fixture.awayClubId!==clubId)continue;
    const {home:homeReport,away:awayReport}=entry.result.report;
    const goalsFor=home?homeReport.goals:awayReport.goals;
    const goalsAgainst=home?awayReport.goals:homeReport.goals;
    if(!Number.isSafeInteger(goalsFor)||goalsFor<0||
       !Number.isSafeInteger(goalsAgainst)||goalsAgainst<0)return null;
    const raw=entry.source.prematch[home?'homeTactics':'awayTactics'];
    let plan:M2OpponentHistoryRow['plan']=null;
    if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
      const candidate=raw as TacticalPlan;
      if(validateTacticalPlan(candidate,clubId).length===0){
        const {formation,mentality,pressing,tempo}=candidate;
        plan={formation,mentality,pressing,tempo};
      }
    }
    rows.push({fixtureId:fixture.id,round:fixture.round,
      otherClubId:home?fixture.awayClubId:fixture.homeClubId,home,
      goalsFor,goalsAgainst,plan});
  }
  return rows.slice(-5);
}
