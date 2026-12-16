import {isStableId} from './identifiers.js';
import {hasExactDataKeys,isDenseDataArray} from './exact-data-shape.js';

/**
 * Read-only Article 18 ordering arithmetic, also used by the M2 playable
 * projection. It does not modify v188 saves or authenticate external facts.
 * All fixtures, sanctions and prior-season positions must be caller verified.
 */
export const M2_RPL_2026_STANDINGS_VERSION=1 as const;
type Phase='current'|'final';
type Row={clubId:string;played:number;wins:number;draws:number;losses:number;
  goalsFor:number;goalsAgainst:number;goalDifference:number;points:number;
  awayWins:number;awayGoals:number;deductedPoints?:number};
type Played={fixtureId:string;homeClubId:string;awayClubId:string;
  homeGoals:number;awayGoals:number};
type LossScore={goalsFor:number;goalsAgainst:number};
type Award={kind:'single';losingClubId:string;score:LossScore}|
  {kind:'double';losingClubIds:readonly string[]};
type Counted=Played&{doubleLoss?:{home:LossScore;away:LossScore}};
const standardLoss:LossScore={goalsFor:0,goalsAgainst:3};
function effectiveLoss(actual:LossScore,awarded:LossScore):LossScore{
  return actual.goalsAgainst-actual.goalsFor>awarded.goalsAgainst-awarded.goalsFor?
    actual:awarded;
}
type Input={phase:Phase;clubIds:readonly string[];played:readonly Played[];
  disciplinaryPoints?:Readonly<Record<string,number>>;
  previousSeasonPositions?:Readonly<Record<string,number>>};
type Unresolved='MISSING_DISCIPLINE'|'MISSING_PREVIOUS_SEASON'|
  'EXTRA_MATCH_REQUIRED';
export type M2RplStandingTier=Readonly<{position:number;
  clubIds:readonly string[];unresolved:Unresolved|null}>;
export type M2RplStandingResult=
  | Readonly<{ok:false;error:'INVALID_INPUT'|'DUPLICATE_FIXTURE'|
    'INCOMPLETE_FINAL_CALENDAR'}>
  | Readonly<{ok:true;schemaVersion:1;
    status:'ARTICLE_18_RESEARCH_ONLY_NOT_OFFICIAL';
    phase:Phase;resolved:boolean;rows:readonly Readonly<Row>[];
    tiers:readonly M2RplStandingTier[]}>;

const record=(v:unknown):v is Record<string,unknown>=>
  v!==null&&typeof v==='object'&&!Array.isArray(v);
const score=(n:unknown)=>Number.isSafeInteger(n)&&
  typeof n==='number'&&n>=0&&n<=99;
const fail=(error:Extract<M2RplStandingResult,{ok:false}>['error']):
  M2RplStandingResult=>({ok:false,error});
function exactMap(value:unknown,ids:readonly string[],
  min:number,max:number,unique=false):Map<string,number>|null{
  if(!record(value)||!hasExactDataKeys(value,ids))return null;
  const out=new Map<string,number>();
  for(const id of ids){
    const n=value[id];
    if(typeof n!=='number'||!Number.isSafeInteger(n)||
       n<min||n>max)return null;
    out.set(id,n);
  }
  return unique&&new Set(out.values()).size!==ids.length?null:out;
}
function empty(id:string):Row{
  return {clubId:id,played:0,wins:0,draws:0,losses:0,
    goalsFor:0,goalsAgainst:0,goalDifference:0,points:0,
    awayWins:0,awayGoals:0};
}
const compare=(a:readonly number[],b:readonly number[])=>{
  for(let i=0;i<a.length;i++){
    const delta=b[i]!-a[i]!;
    if(delta)return delta;
  }
  return 0;
};

/** Article 22.1–4: completed fixtures with caller-verified effective
 * single-team defeats. Standard claims retain their exact historical shape.
 * An alternate losing score requires a separately verified regulatory basis;
 * the reference is not authenticated here. Standard double defeats are
 * explicit two-club decisions, not an inferred draw. No pending decisions.
 */
function awardedDefeats(raw:unknown,decisionIds:Set<string>):Map<string,Award>|null{
  if(!isDenseDataArray(raw,240))return null;
  const byFixture=new Map<string,Award>();
  for(const item of raw){
    const baseKeys=['decisionId','fixtureId','losingClubId'];
    if(!record(item))return null;
    if(hasExactDataKeys(item,['decisionId','fixtureId','losingClubIds'])){
      if(!isStableId(item.decisionId)||!isStableId(item.fixtureId)||
          decisionIds.has(item.decisionId)||byFixture.has(item.fixtureId)||
          !isDenseDataArray(item.losingClubIds,2)||item.losingClubIds.length!==2||
          !item.losingClubIds.every(isStableId)||new Set(item.losingClubIds).size!==2)
        return null;
      decisionIds.add(item.decisionId);
      byFixture.set(item.fixtureId,{kind:'double',losingClubIds:[...item.losingClubIds]});
      continue;
    }
    const alternate=hasExactDataKeys(item,[...baseKeys,'regulationRef','awardedScore']);
    if(!alternate&&!hasExactDataKeys(item,baseKeys)||
        !isStableId(item.decisionId)||!isStableId(item.fixtureId)||
        !isStableId(item.losingClubId)||decisionIds.has(item.decisionId)||
        byFixture.has(item.fixtureId))return null;
    let awarded:LossScore=standardLoss;
    if(alternate){
      const rawScore=item.awardedScore;
      if(!isStableId(item.regulationRef)||!record(rawScore)||
          !hasExactDataKeys(rawScore,['goalsFor','goalsAgainst'])||
          !score(rawScore.goalsFor)||!score(rawScore.goalsAgainst)||
          typeof rawScore.goalsFor!=='number'||typeof rawScore.goalsAgainst!=='number'||
          rawScore.goalsFor>=rawScore.goalsAgainst)return null;
      awarded={goalsFor:rawScore.goalsFor,goalsAgainst:rawScore.goalsAgainst};
    }
    decisionIds.add(item.decisionId);
    byFixture.set(item.fixtureId,{kind:'single',losingClubId:item.losingClubId,score:awarded});
  }
  return byFixture;
}

/** Article 23(2–3): deduct only in the target competition's final
 * standings before approval. The caller must establish effectiveness,
 * authority and the correct season (including any valid carryover).
 * This is not a KDK generator, appeal adjudicator or live-table penalty.
 */
function finalDeductions(raw:unknown,phase:Phase,clubs:readonly string[],
  decisionIds:Set<string>):Map<string,number>|null{
  const totals=new Map<string,number>();
  if(raw===undefined)return totals;
  if(phase!=='final'||!record(raw)||
      !hasExactDataKeys(raw,['competitionId','seasonId','tableStatus','decisions'])||
      !isStableId(raw.competitionId)||!isStableId(raw.seasonId)||
      raw.tableStatus!=='before-approval'||!isDenseDataArray(raw.decisions,240))
    return null;
  const known=new Set(clubs);
  for(const item of raw.decisions){
    if(!record(item)||!hasExactDataKeys(item,
        ['decisionId','targetCompetitionId','targetSeasonId','clubId','points'])||
        !isStableId(item.decisionId)||decisionIds.has(item.decisionId)||
        item.targetCompetitionId!==raw.competitionId||
        item.targetSeasonId!==raw.seasonId||
        !isStableId(item.clubId)||!known.has(item.clubId)||
        typeof item.points!=='number'||!Number.isSafeInteger(item.points)||item.points<=0)
      return null;
    const total=(totals.get(item.clubId)??0)+item.points;
    if(!Number.isSafeInteger(total))return null;
    decisionIds.add(item.decisionId);
    totals.set(item.clubId,total);
  }
  return totals;
}

/** Do not break unresolved ties by club ID or by an invented RPL ruling.
 * Optional separate inputs are research-only table corrections. The
 * caller must establish each decision's scope, effectiveness and authority.
 */
export function deriveM2Rpl2026ResearchStandings(
  raw:unknown,effectiveDefeats:unknown=[],effectiveFinalDeductions?:unknown,
):M2RplStandingResult{
  if(!record(raw))return fail('INVALID_INPUT');
  const keys=['phase','clubIds','played',
    ...['disciplinaryPoints','previousSeasonPositions'].filter(key=>Object.hasOwn(raw,key))];
  if(!hasExactDataKeys(raw,keys)||
     (raw.phase!=='current'&&raw.phase!=='final')||
     !isDenseDataArray(raw.clubIds,16)||raw.clubIds.length!==16||
     !raw.clubIds.every((x:unknown)=>typeof x==='string'&&isStableId(x))||
     new Set(raw.clubIds).size!==16||
     !isDenseDataArray(raw.played,240))
    return fail('INVALID_INPUT');
  const input=raw as unknown as Input;
  const phase=input.phase;
  const ids=input.clubIds;
  const discipline=input.disciplinaryPoints===undefined?null:
    exactMap(input.disciplinaryPoints,ids,0,1000);
  const previous=input.previousSeasonPositions===undefined?null:
    exactMap(input.previousSeasonPositions,ids,1,16,true);
  if(input.disciplinaryPoints!==undefined&&!discipline||
     input.previousSeasonPositions!==undefined&&!previous)
    return fail('INVALID_INPUT');
  const decisionIds=new Set<string>();
  const awards=awardedDefeats(effectiveDefeats,decisionIds);
  const deductions=finalDeductions(effectiveFinalDeductions,phase,ids,decisionIds);
  if(!awards||!deductions)return fail('INVALID_INPUT');
  const byId=new Map(ids.map(id=>[id,empty(id)]));
  const knownFixtures=new Set<string>(),directed=new Set<string>();
  const countedFixtures:Counted[]=[];
  for(const candidate of input.played){
    if(!record(candidate)||!hasExactDataKeys(candidate,
         ['fixtureId','homeClubId','awayClubId','homeGoals','awayGoals'])||
       typeof candidate.fixtureId!=='string'||
       !isStableId(candidate.fixtureId)||
       typeof candidate.homeClubId!=='string'||
       typeof candidate.awayClubId!=='string'||
       candidate.homeClubId===candidate.awayClubId||
       !byId.has(candidate.homeClubId)||!byId.has(candidate.awayClubId)||
       !score(candidate.homeGoals)||!score(candidate.awayGoals))
      return fail('INVALID_INPUT');
    let f=candidate as Counted;
    const pair=JSON.stringify([f.homeClubId,f.awayClubId]);
    if(knownFixtures.has(f.fixtureId)||directed.has(pair))
      return fail('DUPLICATE_FIXTURE');
    knownFixtures.add(f.fixtureId);directed.add(pair);
    const award=awards.get(f.fixtureId);
    if(award!==undefined){
      const actualHome={goalsFor:f.homeGoals,goalsAgainst:f.awayGoals};
      const actualAway={goalsFor:f.awayGoals,goalsAgainst:f.homeGoals};
      if(award.kind==='double'){
        if(!award.losingClubIds.includes(f.homeClubId)||!award.losingClubIds.includes(f.awayClubId))
          return fail('INVALID_INPUT');
        f={...f,doubleLoss:{home:effectiveLoss(actualHome,standardLoss),
          away:effectiveLoss(actualAway,standardLoss)}};
      }else{
        if(award.losingClubId!==f.homeClubId&&award.losingClubId!==f.awayClubId)
          return fail('INVALID_INPUT');
        const homeLoses=award.losingClubId===f.homeClubId;
        const {goalsFor,goalsAgainst}=effectiveLoss(homeLoses?actualHome:actualAway,award.score);
        f={...f,homeGoals:homeLoses?goalsFor:goalsAgainst,
          awayGoals:homeLoses?goalsAgainst:goalsFor};
      }
      awards.delete(f.fixtureId);
    }
    countedFixtures.push(f);
    const home=byId.get(f.homeClubId)!,away=byId.get(f.awayClubId)!;
    home.played++;away.played++;
    if(f.doubleLoss){
      // Article 22.2: neither club wins or draws. Each has its own
      // administrative losing score; no symmetric physical score is fabricated.
      const h=f.doubleLoss.home,a=f.doubleLoss.away;
      home.losses++;away.losses++;
      home.goalsFor+=h.goalsFor;home.goalsAgainst+=h.goalsAgainst;
      away.goalsFor+=a.goalsFor;away.goalsAgainst+=a.goalsAgainst;
      away.awayGoals+=a.goalsFor;
      continue;
    }
    home.goalsFor+=f.homeGoals;home.goalsAgainst+=f.awayGoals;
    away.goalsFor+=f.awayGoals;away.goalsAgainst+=f.homeGoals;
    away.awayGoals+=f.awayGoals;
    if(f.homeGoals===f.awayGoals){
      home.draws++;away.draws++;home.points++;away.points++;
    }else if(f.homeGoals>f.awayGoals){
      home.wins++;away.losses++;home.points+=3;
    }else{
      away.wins++;home.losses++;away.points+=3;away.awayWins++;
    }
  }
  if(awards.size!==0)return fail('INVALID_INPUT');
  if(phase==='final'&&(input.played.length!==240||
      [...byId.values()].some(r=>r.played!==30)))
    return fail('INCOMPLETE_FINAL_CALENDAR');
  for(const row of byId.values()){
    row.goalDifference=row.goalsFor-row.goalsAgainst;
    const deduction=deductions.get(row.clubId);
    if(deduction!==undefined){
      row.points-=deduction;
      row.deductedPoints=deduction;
    }
  }
  const byPoints=[...byId.values()].sort((a,b)=>
    a.points===b.points?0:a.points>b.points?-1:1);
  const tiers:M2RplStandingTier[]=[];
  for(let i=0;i<byPoints.length;){
    let end=i+1;
    while(end<byPoints.length&&
          byPoints[end]!.points===byPoints[i]!.points)end++;
    const tied=byPoints.slice(i,end);
    const tiedIds=new Set(tied.map(t=>t.clubId));
    const head=new Map(tied.map(t=>[t.clubId,
      {games:0,points:0,wins:0,diff:0,goals:0}]));
    for(const fixture of countedFixtures){
      if(!tiedIds.has(fixture.homeClubId)||
         !tiedIds.has(fixture.awayClubId))continue;
      const home=head.get(fixture.homeClubId)!;
      const away=head.get(fixture.awayClubId)!;
      home.games++;away.games++;
      if(fixture.doubleLoss){
        const h=fixture.doubleLoss.home,a=fixture.doubleLoss.away;
        home.goals+=h.goalsFor;away.goals+=a.goalsFor;
        home.diff+=h.goalsFor-h.goalsAgainst;away.diff+=a.goalsFor-a.goalsAgainst;
        continue;
      }
      home.goals+=fixture.homeGoals;away.goals+=fixture.awayGoals;
      home.diff+=fixture.homeGoals-fixture.awayGoals;
      away.diff+=fixture.awayGoals-fixture.homeGoals;
      if(fixture.homeGoals===fixture.awayGoals){
        home.points++;away.points++;
      }else if(fixture.homeGoals>fixture.awayGoals){
        home.wins++;home.points+=3;
      }else{away.wins++;away.points+=3;}
    }
    // Article 18.3: do not compare head-to-head in a current table when
    // tied clubs have played unequal numbers of mutual fixtures.
    const useHead=phase==='final'||new Set(
      [...head.values()].map(h=>h.games)).size===1;
    const metric=(r:Row):number[]=>{
      const h=head.get(r.clubId)!;
      return [
        ...(useHead?[h.points,h.wins,h.diff,h.goals]:[]),
        r.wins,r.goalDifference,r.goalsFor,r.awayWins,r.awayGoals,
        ...(discipline?[-discipline.get(r.clubId)!]:[]),
        ...(discipline&&phase==='current'&&previous?
          [-previous.get(r.clubId)!]:[]),
      ];
    };
    tied.sort((a,b)=>compare(metric(a),metric(b)));
    for(let j=0;j<tied.length;){
      let k=j+1;
      while(k<tied.length&&
            compare(metric(tied[j]!),metric(tied[k]!))===0)k++;
      const equal=tied.slice(j,k);
      const unresolved:Unresolved|null=equal.length===1?null:
        !discipline?'MISSING_DISCIPLINE':
        phase==='final'?'EXTRA_MATCH_REQUIRED':
        'MISSING_PREVIOUS_SEASON';
      tiers.push({position:i+j+1,clubIds:equal.map(x=>x.clubId).sort(),
        unresolved});
      j=k;
    }
    i=end;
  }
  return {ok:true,schemaVersion:M2_RPL_2026_STANDINGS_VERSION,
    status:'ARTICLE_18_RESEARCH_ONLY_NOT_OFFICIAL',
    phase,resolved:tiers.every(t=>t.unresolved===null),
    rows:[...byId.values()].map(r=>({...r})),tiers};
}
