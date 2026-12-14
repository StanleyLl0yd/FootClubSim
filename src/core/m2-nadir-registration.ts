import type {Catalog} from './model.js';
import {sameCanonicalValue} from './canonical-value.js';
import {createM2NadirPlayers,M2_PERSONNEL_PREVIEW_PACK_ID,
  M2_PERSONNEL_PREVIEW_CLUB_ID} from './m2-nadir-personnel.js';
import {inspectM2Rpl2026RegistrationLimits,
  type M2RegistrationPlayer} from './m2-rpl-registration-limits.js';

export const M2_REGISTERED_NADIR_PACK_VERSION='2';
export const M2_PERSONNEL_SNAPSHOT_DATE='2026-10-14';

// Original fictional birth dates, nationality and training histories.
// Competition eligibility is independently modeled, never inferred from nationality.
const BIO:readonly (readonly [string,string,string,'3A'|'3B',
  'club'|'association'|'none',boolean])[]=[
  ['lp-person-0001','1997-04-16','RU','3A','club',true],
  ['lp-person-0002','1994-11-08','RU','3A','association',true],
  ['lp-person-0003','2002-03-19','RU','3A','club',true],
  ['lp-person-0004','2007-08-21','RU','3B','club',true],
  ['lp-person-0005','1995-09-12','BR','3A','none',false],
  ['lp-person-0006','1998-06-07','RU','3A','association',true],
  ['lp-person-0007','1999-02-13','CO','3A','none',false],
  ['lp-person-0008','1998-12-05','UZ','3A','none',false],
  ['lp-person-0009','2001-07-14','BR','3A','none',false],
  ['lp-person-0010','2000-01-26','BR','3A','none',false],
  ['lp-person-0011','1999-10-23','RU','3A','association',true],
  ['lp-person-0012','1997-08-30','RU','3A','association',true],
  ['lp-person-0013','2003-05-17','RU','3A','club',true],
  ['lp-person-0014','1996-11-11','CO','3A','none',false],
  ['lp-person-0015','1998-03-03','BR','3A','none',false],
  ['lp-person-0016','1999-04-27','PE','3A','none',false],
  ['lp-person-0017','2001-10-08','RU','3A','association',true],
  ['lp-person-0018','2006-02-24','RU','3B','club',true],
  ['lp-person-0019','2005-09-09','RU','3B','club',true],
  ['lp-person-0020','2000-01-15','RU','3A','association',true],
  ['lp-person-0021','1995-06-24','RU','3A','association',true],
  ['lp-person-0022','1997-10-30','BR','3A','none',false],
  ['lp-person-0023','1999-07-02','RU','3A','association',true],
  ['lp-person-0024','1998-12-18','BR','3A','none',false],
  ['lp-person-0025','2003-03-12','BR','3A','none',false],
  ['lp-person-0026','2004-10-22','RU','3A','club',true],
];

export type M2NadirBiography=Readonly<{
  personId:string;birthDate:string;nationalityCode:string;ageAtSnapshot:number;
  list:'3A'|'3B';training:'club'|'association'|'none';
}>;
const ageAtSnapshot=(birthDate:string)=>
  Number(M2_PERSONNEL_SNAPSHOT_DATE.slice(0,4))-Number(birthDate.slice(0,4))-
    Number(M2_PERSONNEL_SNAPSHOT_DATE.slice(5)<birthDate.slice(5));

/** A fixed, version-bound game-world projection. It never authenticates real registrations. */
export function readM2NadirRegistration(catalog:Catalog,clubId:string){
  if(catalog.packId!==M2_PERSONNEL_PREVIEW_PACK_ID||
      catalog.packVersion!==M2_REGISTERED_NADIR_PACK_VERSION||
      clubId!==M2_PERSONNEL_PREVIEW_CLUB_ID)return null;
  const expected=createM2NadirPlayers();
  const club=catalog.clubs.find(c=>c.id===clubId);
  if(!club||!sameCanonicalValue(club.registeredPlayerIds,expected.map(p=>p.id)))return null;
  const ids=new Set(club.registeredPlayerIds);
  const players=catalog.players.filter(p=>ids.has(p.id));
  const byId=new Map(players.map(p=>[p.id,p]));
  if(players.length!==expected.length||
      !expected.every(p=>sameCanonicalValue(p,byId.get(p.id))))return null;
  const biographies:M2NadirBiography[]=[];
  const registration:M2RegistrationPlayer[]=[];
  for(const [personId,birthDate,nationalityCode,list,training,eligible] of BIO){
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
