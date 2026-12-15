import type {Fixture} from './fixtures.js';
import type {M1V188Entry} from './m1-v188-league-source-journal.js';
import {deriveM1FixtureSeed} from './m1-fixture-seed.js';
import {deriveM2ExtraCompetitionGroups,m2StandingZone,type M2PlayableStanding,
  type M2ExtraCompetitionGroup} from './m2-playable-standings.js';

export const M2_EXTRA_COMPETITION_POLICY_VERSION=2 as const;
export const M2_EXTRA_MAX_PHASES=3;
export const M2_EXTRA_MAX_FIXTURES=120*M2_EXTRA_MAX_PHASES;
export type M2ExtraCompetitionPolicy=1|typeof M2_EXTRA_COMPETITION_POLICY_VERSION;
export type M2ExtraFixture=Fixture&Readonly<{kickoff:string;groupPosition:number}>;
export type M2ExtraCompetitionPlan=Readonly<{
  policyVersion:M2ExtraCompetitionPolicy;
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
  return groups?phasePlan(groups,lastKickoff,seed,1,31):null;
}
function phasePlan(groups:readonly M2ExtraCompetitionGroup[],lastKickoff:string,
  seed:number,phase:number,firstRound:number):M2ExtraCompetitionPlan|null{
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
      !/^\d{4}-\d{2}-\d{2}T19:00:00\+03:00$/u.test(lastKickoff))return null;
  const last=Date.parse(lastKickoff);
  if(!Number.isFinite(last)||new Date(last+3*3600000).toISOString().slice(0,10)!==
      lastKickoff.slice(0,10))return null;
  const fixtures:M2ExtraFixture[]=[];
  for(const group of groups){
    if(group.clubIds.length<2||group.clubIds.length!==group.positionEnd-group.position+1||
        new Set(group.clubIds).size!==group.clubIds.length)return null;
    const drawPrefix=phase===1?'m2-extra-draw-':'m2-extra-draw-p'+phase+'-';
    const rotation:(string|null)[]=[...group.clubIds].sort((a,b)=>
      deriveM1FixtureSeed(seed,drawPrefix+group.position+'-'+a)-
      deriveM1FixtureSeed(seed,drawPrefix+group.position+'-'+b)||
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
        const prefix=phase===1?'m2-extra-':'m2-extra-p'+phase+'-';
        fixtures.push({id:prefix+group.position+'-'+round+'-'+index,
          round:firstRound+round,homeClubId:flip?b:a,awayClubId:flip?a:b,
          kickoff,groupPosition:group.position});
      }
      rotation.splice(1,0,rotation.pop()!);
    }
  }
  fixtures.sort((a,b)=>a.round-b.round||a.groupPosition-b.groupPosition||
    a.id.localeCompare(b.id));
  return {policyVersion:phase===1?1:M2_EXTRA_COMPETITION_POLICY_VERSION,groups,fixtures};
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
    if(!fixture||!entry||entry.fixtureId!==fixture.id||entry.round!==fixture.round)return null;
    const home=entry.result?.report?.home?.goals,away=entry.result?.report?.away?.goals;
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



export type M2ExtraCompetitionProgress=Readonly<{
  plan:M2ExtraCompetitionPlan;
  phaseCount:number;
  placements:readonly M2ExtraPlacement[]|null;
}>;
/** Policy 2 continues only still-equal groups for up to three phases.
 * Each phase is a distinct points-only competition within its original
 * position interval. All already resolved places remain fixed. Scores
 * used here must be source-replayed by the owning journal before this
 * projection is exposed as an accepted career. Policy 1 is unchanged. */
export function deriveM2ExtraCompetitionProgress(
  first:M2ExtraCompetitionPlan,entries:readonly M1V188Entry[],seed:number,
  policyVersion:M2ExtraCompetitionPolicy,
):M2ExtraCompetitionProgress|null{
  if((policyVersion!==1&&policyVersion!==2)||first.fixtures.length>120||
      entries.length>M2_EXTRA_MAX_FIXTURES)return null;
  let phase=first,offset=0,phaseCount=1;
  let fixtures=[...first.fixtures];
  let placements:readonly M2ExtraPlacement[]|null=null;
  const resolved:M2ExtraPlacement[]=[];
  for(;;){
    const end=offset+phase.fixtures.length;
    const played=entries.slice(offset,end);
    for(const [index,entry] of played.entries()){
      const match=phase.fixtures[index];
      if(!entry||!match||entry.fixtureId!==match.id||entry.round!==match.round)return null;
    }
    const result=()=>({plan:{policyVersion,groups:first.groups,fixtures},phaseCount,placements});
    if(entries.length<end)return result();
    const ranked=deriveM2ExtraCompetitionPlacements(phase,played);
    if(!ranked)return null;
    placements=[...resolved,...ranked].sort((a,b)=>a.position-b.position);
    resolved.push(...ranked.filter(tier=>!tier.unresolved));
    const unresolved=ranked.filter(tier=>tier.unresolved);
    if(policyVersion===1||phaseCount>=M2_EXTRA_MAX_PHASES||unresolved.length===0)
      return entries.length===end?result():null;
    const last=phase.fixtures.at(-1);
    if(!last)return null;
    const groups=unresolved.map(({position,positionEnd,clubIds})=>({position,positionEnd,clubIds}));
    const next=phasePlan(groups,last.kickoff,seed,phaseCount+1,last.round+1);
    if(!next||next.fixtures.length===0||fixtures.length+next.fixtures.length>M2_EXTRA_MAX_FIXTURES)
      return null;
    offset=end;phase=next;phaseCount++;
    fixtures=[...fixtures,...next.fixtures];
  }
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
