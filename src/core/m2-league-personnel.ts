import type {Catalog,Player} from './model.js';
import {LIGA_PRIKOLOV_IDENTITIES} from '../branding/identities.js';
import {sameCanonicalDataValue} from './canonical-value.js';
import {M2_PERSONNEL_PREVIEW_PACK_ID,M2_PERSONNEL_PREVIEW_CLUB_ID,
  createM2NadirPlayers,createM2NadirStaff}
  from './m2-nadir-personnel.js';
import {readM2NadirRegistration} from './m2-nadir-registration.js';
import {M2_ZELENOBER_CLUB_ID,readM2ZelenoberRegistration,createM2ZelenoberPlayers,createM2ZelenoberStaff}
  from './m2-zelenober-personnel.js';
import {M2_FULL_LEAGUE_PACK_VERSION,createM2ProfilePlayers,readM2ProfileRegistration,
  type M2PersonnelProfile,type M2PersonnelBioRow} from './m2-personnel-profiles.js';
import {M2_LEAGUE_CLUB_ROWS} from './m2-league-personnel-data.js';
import type {M2PreviewStaff} from './m2-staff-delegation.js';

const personId=(n:number)=>'lp-person-'+String(n).padStart(4,'0');
const firstXI=[1,2,3,4,5,6,7,8,9,10,11] as const;

export function createM2LeagueClubPlayers(clubId:string):Player[]{
  const rows=M2_LEAGUE_CLUB_ROWS.find(c=>c.clubId===clubId);
  if(!rows)return [];
  const profiles:readonly M2PersonnelProfile[]=rows.players.map(
    ([id,name,position,foreign,level])=>[personId(id),name,position,foreign,level]);
  return createM2ProfilePlayers(profiles,firstXI,rows.seed);
}

/** Earlier pack revisions are still handled by their exact projections. */
export function readM2LeagueRegistration(catalog:Catalog,clubId:string){
  const existing=readM2NadirRegistration(catalog,clubId)??
    readM2ZelenoberRegistration(catalog,clubId);
  if(existing)return existing;
  if(catalog.packId!==M2_PERSONNEL_PREVIEW_PACK_ID||
      catalog.packVersion!==M2_FULL_LEAGUE_PACK_VERSION)return null;
  const rows=M2_LEAGUE_CLUB_ROWS.find(c=>c.clubId===clubId);
  if(!rows)return null;
  const biographies:readonly M2PersonnelBioRow[]=rows.players.map(
    ([id,,,,,date,nationality,list,training,eligible])=>
      [personId(id),date,nationality,list,training,eligible]);
  return readM2ProfileRegistration(catalog,clubId,createM2LeagueClubPlayers(clubId),biographies);
}

export function createM2LeagueStaff(clubId:string):readonly M2PreviewStaff[]{
  if(clubId===M2_PERSONNEL_PREVIEW_CLUB_ID)return createM2NadirStaff();
  if(clubId===M2_ZELENOBER_CLUB_ID)return createM2ZelenoberStaff();
  const rows=M2_LEAGUE_CLUB_ROWS.find(c=>c.clubId===clubId);
  if(!rows)return [];
  const [assistantPreparation,assistantTactics,coachPreparation,analystTactics]=rows.skills;
  const role=['Помощник тренера','Тренер первой команды','Тактический аналитик',
    'Тренер вратарей','Тренер по физподготовке','Врач команды',
    'Руководитель спортивного направления'] as const;
  const staff:M2PreviewStaff[]=rows.staff.map(([id,name],i)=>({
    id:personId(id),name,role:role[i]!,
    areas:i===0?['lineup','tactics']:i===1?['lineup']:i===2?['tactics']:[],
    preparation:i===0?assistantPreparation:i===1?coachPreparation:i===2?8:0,
    tactics:i===0?assistantTactics:i===1?8:i===2?analystTactics:0,
  }));
  return [{id:personId(rows.coach[0]),name:rows.coach[1],role:'Старший тренер',
    areas:[],preparation:0,tactics:0},...staff];
}

/** Compare the complete fixed version-4 catalog, including order.
 * Club order determines the calendar, so even a permutation is not the
 * same immutable pack. Cache only private generated expectations. */
let expectedFullCatalog:Catalog|undefined;
export function matchesM2FullLeaguePersonnel(catalog:Catalog):boolean{
  if(catalog.packId!==M2_PERSONNEL_PREVIEW_PACK_ID||
      catalog.packVersion!==M2_FULL_LEAGUE_PACK_VERSION||
      catalog.clubs.length!==16||catalog.players.length!==416)return false;
  if(!expectedFullCatalog){
    const clubs:Catalog['clubs'][number][]=[],players:Player[]=[];
    for(const identity of LIGA_PRIKOLOV_IDENTITIES){
      const roster=identity.id===M2_PERSONNEL_PREVIEW_CLUB_ID?createM2NadirPlayers():
        identity.id===M2_ZELENOBER_CLUB_ID?createM2ZelenoberPlayers():
          createM2LeagueClubPlayers(identity.id);
      if(roster.length!==26)return false;
      clubs.push({id:identity.id,displayName:identity.name,
        registeredPlayerIds:roster.map(p=>p.id)});
      players.push(...roster);
    }
    if(clubs.length!==16||players.length!==416||
        new Set(clubs.map(c=>c.id)).size!==16||
        new Set(players.map(p=>p.id)).size!==416)return false;
    expectedFullCatalog={schemaVersion:1,source:'synthetic',
      packId:M2_PERSONNEL_PREVIEW_PACK_ID,packVersion:M2_FULL_LEAGUE_PACK_VERSION,
      clubs,players};
  }
  return sameCanonicalDataValue(expectedFullCatalog,catalog);
}
