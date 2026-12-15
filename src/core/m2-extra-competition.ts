import type {Fixture} from './fixtures.js';
import type {M1V188Entry} from './m1-v188-league-source-journal.js';
import {deriveM1FixtureSeed} from './m1-fixture-seed.js';
import {deriveM2ExtraCompetitionGroups,m2StandingZone,type M2PlayableStanding,
  type M2ExtraCompetitionGroup} from './m2-playable-standings.js';

export const M2_EXTRA_COMPETITION_POLICY_VERSION=1 as const;
export type M2ExtraFixture=Fixture&Readonly<{kickoff:string;groupPosition:number}>;
export type M2ExtraCompetitionPlan=Readonly<{
  policyVersion:typeof M2_EXTRA_COMPETITION_POLICY_VERSION;
  groups:readonly M2ExtraCompetitionGroup[];
  fixtures:readonly M2ExtraFixture[];
}>;
export type M2ExtraPlacement=Readonly<{
  position:number;positionEnd:number;clubIds:readonly string[];
  points:number;unresolved:boolean;
}>;

/** Fictional organizer decision under Article 18.5, not a prescribed
 * federation format: each tied group plays one single round robin.
 * A two-club group plays once. Home roles are drawn from the career seed;
 * no ID-based tie-break is used. At least 72 hours separate kickoffs.
 * A tied extra table remains unresolved, never invent a winner. */
export function deriveM2ExtraCompetitionPlan(
  rows:readonly M2PlayableStanding[]|null,lastKickoff:string,seed:number,
):M2ExtraCompetitionPlan|null{
  const groups=deriveM2ExtraCompetitionGroups(rows);
  if(!groups||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
      !/^\d{4}-\d{2}-\d{2}T19:00:00\+03:00$/u.test(lastKickoff))return null;
  const last=Date.parse(lastKickoff);
  if(!Number.isFinite(last)||new Date(last+3*3600000).toISOString().slice(0,10)!==
      lastKickoff.slice(0,10))return null;
  const fixtures:M2ExtraFixture[]=[];
  for(const group of groups){
    if(group.clubIds.length<2||group.clubIds.length!==group.positionEnd-group.position+1||
        new Set(group.clubIds).size!==group.clubIds.length)return null;
    const rotation:(string|null)[]=[...group.clubIds].sort((a,b)=>
      deriveM1FixtureSeed(seed,'m2-extra-draw-'+group.position+'-'+a)-
      deriveM1FixtureSeed(seed,'m2-extra-draw-'+group.position+'-'+b)||
      a.localeCompare(b));
    if(rotation.length%2)rotation.push(null);
    const count=rotation.length;
    for(let round=0;round<count-1;round++){
      const kickoff=new Date(last+3*3600000+(round+1)*3*86400000)
        .toISOString().slice(0,10)+'T19:00:00+03:00';
      for(let index=0;index<count/2;index++){
        const a=rotation[index],b=rotation[count-1-index];
        if(!a||!b)continue;
        const flip=(index+round)%2===1;
        fixtures.push({id:'m2-extra-'+group.position+'-'+round+'-'+index,
          round:31+round,homeClubId:flip?b:a,awayClubId:flip?a:b,
          kickoff,groupPosition:group.position});
      }
      rotation.splice(1,0,rotation.pop()!);
    }
  }
  fixtures.sort((a,b)=>a.round-b.round||a.groupPosition-b.groupPosition||
    a.id.localeCompare(b.id));
  return {policyVersion:M2_EXTRA_COMPETITION_POLICY_VERSION,groups,fixtures};
}

/** Points-only fictional extra-stage decision. No regular-season score
 * is rewritten. Equal points still require another organizer decision. */
export function deriveM2ExtraCompetitionPlacements(
  plan:M2ExtraCompetitionPlan,entries:readonly M1V188Entry[],
):readonly M2ExtraPlacement[]|null{
  if(entries.length!==plan.fixtures.length)return null;
  const points=new Map<string,number>(plan.groups.flatMap(group=>group.clubIds.map(id=>[id,0] as const)));
  for(const [index,entry] of entries.entries()){
    const fixture=plan.fixtures[index];
    if(!fixture||entry.fixtureId!==fixture.id||entry.round!==fixture.round)return null;
    const home=entry.result.report.home.goals,away=entry.result.report.away.goals;
    const hp=points.get(fixture.homeClubId),ap=points.get(fixture.awayClubId);
    if(hp===undefined||ap===undefined||!Number.isSafeInteger(home)||
        !Number.isSafeInteger(away)||home<0||away<0)return null;
    points.set(fixture.homeClubId,hp+(home>away?3:Number(home===away)));
    points.set(fixture.awayClubId,ap+(away>home?3:Number(home===away)));
  }
  const placements:M2ExtraPlacement[]=[];
  for(const group of plan.groups){
    const sorted=[...group.clubIds].sort((a,b)=>points.get(b)!-points.get(a)!);
    for(let start=0;start<sorted.length;){
      const score=points.get(sorted[start]!)!;
      let end=start+1;
      while(end<sorted.length&&points.get(sorted[end]!)===score)end++;
      placements.push({position:group.position+start,positionEnd:group.position+end-1,
        clubIds:sorted.slice(start,end).sort(),points:score,unresolved:end-start>1});
      start=end;
    }
  }
  return placements;
}


/** Overlay only complete, verified extra-stage placements. Ordinary
 * played/goals/points remain the regular-season sporting totals. */
export function applyM2ExtraCompetitionPlacements(
  rows:readonly M2PlayableStanding[]|null,placements:readonly M2ExtraPlacement[]|null,
):readonly M2PlayableStanding[]|null{
  if(!rows||placements===null)return rows;
  const groups=deriveM2ExtraCompetitionGroups(rows);
  if(!groups)return null;
  const assigned=new Map<string,M2ExtraPlacement>();
  for(const group of groups){
    const members=new Set(group.clubIds);
    const tiers=placements.filter(tier=>tier.position>=group.position&&tier.position<=group.positionEnd);
    let next=group.position;
    for(const tier of tiers){
      if(tier.position!==next||tier.positionEnd!==next+tier.clubIds.length-1||
          tier.positionEnd>group.positionEnd||tier.clubIds.length===0||
          tier.unresolved!==(tier.clubIds.length>1))return null;
      for(const id of tier.clubIds){
        if(!members.delete(id)||assigned.has(id))return null;
        assigned.set(id,tier);
      }
      next=tier.positionEnd+1;
    }
    if(members.size!==0||next!==group.positionEnd+1)return null;
  }
  if(placements.reduce((n,tier)=>n+tier.clubIds.length,0)!==assigned.size)return null;
  return rows.map(row=>{
    const tier=assigned.get(row.clubId);
    return tier?{...row,position:tier.position,positionEnd:tier.positionEnd,
      zone:m2StandingZone(tier.position,tier.positionEnd),
      unresolved:tier.unresolved?'EXTRA_MATCH_REQUIRED' as const:null}:row;
  }).sort((a,b)=>a.position-b.position);
}
