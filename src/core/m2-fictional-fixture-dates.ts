import {generateDoubleRoundRobin,type Fixture} from './fixtures.js';
import {isStableId} from './identifiers.js';

export const M2_FIXTURE_DATE_POLICY_VERSION=1 as const;
export type M2FixtureDate=Readonly<{fixtureId:string;kickoff:string}>;
const DAY_MS=86_400_000;
const FIRST_DAY=Date.UTC(2026,6,24)/DAY_MS;
const SPRING_DAY=Date.UTC(2027,1,26)/DAY_MS;
const LAST_DAY=Date.UTC(2027,4,31)/DAY_MS;
// Art. 6.1 requires at least 48 hours between official club fixtures.
// A modeled 72-hour kickoff gap also leaves time for the match itself.
const MIN_GAP_DAYS=3;

/** Original fictional dates for the actual pinned chronological league order.
 * Neither official fixture dates nor external rescheduling authority.
 * The calendar is independent of scores, lineups, wall time and timezone. */
export function deriveM2FictionalFixtureDates(
  clubIds:readonly string[],fixtures:readonly Fixture[],
):readonly M2FixtureDate[]|null{
  if(clubIds.length!==16||new Set(clubIds).size!==16||
      !clubIds.every(isStableId)||fixtures.length!==240)return null;
  const expected=new Map(generateDoubleRoundRobin(clubIds)
    .flatMap(round=>round.fixtures).map(f=>[f.id,f]));
  const lastDay=new Map<string,number>(),seen=new Set<string>();
  const out:M2FixtureDate[]=[];
  let previous=FIRST_DAY;
  for(const f of fixtures){
    const original=expected.get(f.id);
    if(!original||seen.has(f.id)||original.round!==f.round||
        original.homeClubId!==f.homeClubId||original.awayClubId!==f.awayClubId)
      return null;
    seen.add(f.id);
    const nominal=f.round<=17?FIRST_DAY+(f.round-1)*7:
      SPRING_DAY+(f.round-18)*7;
    const day=Math.max(nominal,previous,
      (lastDay.get(f.homeClubId)??FIRST_DAY-MIN_GAP_DAYS)+MIN_GAP_DAYS,
      (lastDay.get(f.awayClubId)??FIRST_DAY-MIN_GAP_DAYS)+MIN_GAP_DAYS);
    if(day>LAST_DAY)return null;
    const date=new Date(day*DAY_MS).toISOString().slice(0,10);
    out.push({fixtureId:f.id,kickoff:date+'T19:00:00+03:00'});
    previous=day;lastDay.set(f.homeClubId,day);lastDay.set(f.awayClubId,day);
  }
  return seen.size===expected.size?out:null;
}
