import {FIELD_ATTRIBUTE_KEYS,GOALKEEPER_ATTRIBUTE_KEYS,
  type AttributeKey,type Catalog,type Player,type Position} from './model.js';
import {SeededRng} from './rng.js';
import {sameCanonicalValue} from './canonical-value.js';
import {inspectM2Rpl2026RegistrationLimits,
  type M2RegistrationPlayer} from './m2-rpl-registration-limits.js';

export const M2_TWO_CLUB_PACK_VERSION='3';
export const M2_FULL_LEAGUE_PACK_VERSION='4';
export const M2_PERSONNEL_SNAPSHOT_DATE='2026-10-14';
export type M2PersonnelProfile=readonly [string,string,Position,boolean,number];
export type M2PersonnelBioRow=readonly [string,string,string,'3A'|'3B',
  'club'|'association'|'none',boolean];
export type M2PersonnelBiography=Readonly<{
  personId:string;birthDate:string;nationalityCode:string;ageAtSnapshot:number;
  list:'3A'|'3B';training:'club'|'association'|'none';
}>;

const preferred:Partial<Record<Position,readonly AttributeKey[]>>={
  DL:['crossing','stamina','tackling'],DR:['crossing','stamina','tackling'],
  DC:['marking','heading','defensivePositioning'],DM:['tackling','decisions','shortPassing'],
  MC:['shortPassing','vision','workRate'],AMC:['vision','firstTouch','offBallMovement'],
  AMR:['dribbling','crossing','acceleration'],AML:['dribbling','crossing','acceleration'],
  ST:['finishing','offBallMovement','composure'],
};

export function createM2ProfilePlayers(profiles:readonly M2PersonnelProfile[],
  startingOrder:readonly number[],seed:number):Player[]{
  const order=[...startingOrder,...profiles.map((_,i)=>i+1)
    .filter(i=>!startingOrder.some(n=>n===i))];
  return order.map(n=>{
    const [id,displayName,primaryPosition,foreignerForCompetition,level]=profiles[n-1]!;
    const rng=new SeededRng(seed+n*7919);
    const attributes={} as Record<AttributeKey,number>;
    for(const key of FIELD_ATTRIBUTE_KEYS){
      const offset=primaryPosition==='GK'?-22:
        preferred[primaryPosition]?.includes(key)?8:0;
      attributes[key]=Math.max(1,Math.min(100,
        level+offset+Math.floor(rng.nextFloat()*17)-8));
    }
    for(const key of GOALKEEPER_ATTRIBUTE_KEYS)
      attributes[key]=primaryPosition==='GK'?
        Math.min(100,level+Math.floor(rng.nextFloat()*17)-8):
        10+Math.floor(rng.nextFloat()*16);
    return {id,displayName,primaryPosition,foreignerForCompetition,attributes};
  });
}

const ageAtSnapshot=(birthDate:string)=>
  Number(M2_PERSONNEL_SNAPSHOT_DATE.slice(0,4))-Number(birthDate.slice(0,4))-
    Number(M2_PERSONNEL_SNAPSHOT_DATE.slice(5)<birthDate.slice(5));

/** For validated game catalogs; callers select the immutable pack revision. */
export function readM2ProfileRegistration(catalog:Catalog,clubId:string,
  expected:readonly Player[],bio:readonly M2PersonnelBioRow[]){
  const club=catalog.clubs.find(c=>c.id===clubId);
  if(!club||!sameCanonicalValue(club.registeredPlayerIds,expected.map(p=>p.id)))return null;
  const ids=new Set(club.registeredPlayerIds);
  const players=catalog.players.filter(p=>ids.has(p.id));
  const byId=new Map(players.map(p=>[p.id,p]));
  if(players.length!==expected.length||
      !expected.every(p=>sameCanonicalValue(p,byId.get(p.id))))return null;
  const biographies:M2PersonnelBiography[]=[];
  const registration:M2RegistrationPlayer[]=[];
  for(const [personId,birthDate,nationalityCode,list,training,eligible] of bio){
    const player=byId.get(personId);
    if(!player)return null;
    biographies.push({personId,birthDate,nationalityCode,list,training,
      ageAtSnapshot:ageAtSnapshot(birthDate)});
    registration.push({personId,birthDate,list,
      position:player.primaryPosition==='GK'?'GK':'outfield',
      legionnaire:player.foreignerForCompetition,homegrown:training!=='none',
      clubTrained:training==='club',associationTrained:training==='association',
      loanFromRplClub:false,russianNationalTeamEligible:eligible});
  }
  if(biographies.length!==expected.length||
      new Set(biographies.map(p=>p.personId)).size!==expected.length)return null;
  const limits=inspectM2Rpl2026RegistrationLimits({players:registration});
  if(!limits.ok||!limits.numericalLimitsPass)return null;
  return {biographies,registration,counts:limits.counts};
}
