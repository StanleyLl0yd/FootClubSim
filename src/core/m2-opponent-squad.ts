import type {AttributeKey,Catalog,Position} from './model.js';
import type {M1V188ScorerRow} from './m1-v188-scorers.js';
import {readM2LeagueRegistration} from './m2-league-personnel.js';

const KEY_SKILLS:Readonly<Record<Position,readonly [AttributeKey,AttributeKey]>>={
  GK:['reflexes','handling'],DL:['tackling','crossing'],DC:['marking','heading'],
  DR:['tackling','crossing'],WBL:['stamina','crossing'],WBR:['stamina','crossing'],
  DM:['tackling','decisions'],ML:['crossing','stamina'],MC:['shortPassing','vision'],
  MR:['crossing','stamina'],AML:['dribbling','acceleration'],
  AMC:['vision','firstTouch'],AMR:['dribbling','acceleration'],
  ST:['finishing','offBallMovement'],
};

export type M2OpponentSquadRow=Readonly<{
  playerId:string;name:string;position:Position;foreign:boolean;
  age:number|null;nationality:string|null;list:'3A'|'3B'|null;
  status:'clear'|'blocked'|'unknown';goals:number|null;
  skills:readonly Readonly<{key:AttributeKey;value:number}>[];
}>;

/** Registered squad, current journal restrictions and past scoring only.
 * Null inputs remain unknown; this never selects or predicts a future XI. */
export function deriveM2OpponentSquad(catalog:Catalog,clubId:string,
  heldIds:ReadonlySet<string>|null,scorers:readonly M1V188ScorerRow[]|null):
  readonly M2OpponentSquadRow[]|null{
  const club=catalog.clubs.find(c=>c.id===clubId);
  if(!club||new Set(club.registeredPlayerIds).size!==club.registeredPlayerIds.length)
    return null;
  const pool=new Set(club.registeredPlayerIds);
  const players=catalog.players.filter(p=>pool.has(p.id));
  const byId=new Map(players.map(p=>[p.id,p]));
  if(players.length!==pool.size||byId.size!==pool.size||
      heldIds!==null&&[...heldIds].some(id=>!pool.has(id)))return null;
  const registration=readM2LeagueRegistration(catalog,clubId);
  const bios=new Map((registration?.biographies??[]).map(b=>[b.personId,b]));
  const goals=new Map<string,number>();
  for(const row of scorers??[]){
    if(row.clubId!==clubId)continue;
    if(!pool.has(row.playerId)||goals.has(row.playerId)||
        !Number.isSafeInteger(row.goals)||row.goals<0)return null;
    goals.set(row.playerId,row.goals);
  }
  const out:M2OpponentSquadRow[]=[];
  for(const id of club.registeredPlayerIds){
    const player=byId.get(id);
    if(!player)return null;
    const keys=KEY_SKILLS[player.primaryPosition];
    if(!keys)return null;
    const skills=keys.map(key=>({key,value:player.attributes[key]}));
    if(skills.some(s=>!Number.isInteger(s.value)||s.value<1||s.value>100))return null;
    const bio=bios.get(id);
    out.push({playerId:id,name:player.displayName,position:player.primaryPosition,
      foreign:player.foreignerForCompetition,age:bio?.ageAtSnapshot??null,
      nationality:bio?.nationalityCode??null,list:bio?.list??null,
      status:heldIds===null?'unknown':heldIds.has(id)?'blocked':'clear',
      goals:scorers===null?null:goals.get(id)??0,skills});
  }
  return out;
}
