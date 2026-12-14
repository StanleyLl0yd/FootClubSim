import type {Catalog} from '../core/model.js';
import {M2_TWO_CLUB_PACK_VERSION,M2_FULL_LEAGUE_PACK_VERSION} from '../core/m2-personnel-profiles.js';
import {createM2LeagueClubPlayers,readM2LeagueRegistration,createM2LeagueStaff,
  matchesM2FullLeaguePersonnel}
  from '../core/m2-league-personnel.js';
import {validateCatalog,validateLineup} from '../core/validation.js';
import {M2_ZELENOBER_CLUB_ID,createM2ZelenoberPlayers,readM2ZelenoberRegistration}
  from '../core/m2-zelenober-personnel.js';
import {M2_REGISTERED_NADIR_PACK_VERSION,readM2NadirRegistration}
  from '../core/m2-nadir-registration.js';
import {createLigaPrikolovPreviewCatalog} from './ligaPrikolovPreviewCatalog.js';
import {createM2NadirPlayers,M2_PERSONNEL_PREVIEW_PACK_ID,
  M2_PERSONNEL_PREVIEW_PACK_VERSION,M2_PERSONNEL_PREVIEW_CLUB_ID}
  from '../core/m2-nadir-personnel.js';

/** Temporary, separately versioned playable personnel pilot; other clubs
 * retain the existing original synthetic data. Never modify earlier packs.
 */
export function createLigaPrikolovPersonnelPreviewCatalog():Catalog{
  const base=createLigaPrikolovPreviewCatalog(2026);
  const old=base.clubs.find(club=>club.id===M2_PERSONNEL_PREVIEW_CLUB_ID);
  if(!old)throw Error('Missing approved club');
  const previous=new Set(old.registeredPlayerIds);
  const nadir=createM2NadirPlayers();
  return {...base,packId:M2_PERSONNEL_PREVIEW_PACK_ID,
    packVersion:M2_PERSONNEL_PREVIEW_PACK_VERSION,
    clubs:base.clubs.map(club=>club.id===old.id?
      {...club,registeredPlayerIds:nadir.map(player=>player.id)}:club),
    players:[...base.players.filter(player=>!previous.has(player.id)),...nadir]};
}

/** A separate immutable pack revision; the original pilot stays restorable. */
export function createLigaPrikolovRegisteredNadirCatalog():Catalog{
  const catalog={...createLigaPrikolovPersonnelPreviewCatalog(),
    packVersion:M2_REGISTERED_NADIR_PACK_VERSION};
  if(!readM2NadirRegistration(catalog,M2_PERSONNEL_PREVIEW_CLUB_ID))
    throw Error('Invalid fictional Nadir registration');
  return catalog;
}

/** Two fully authored fictional squads, without modifying earlier careers. */
export function createLigaPrikolovTwoClubCatalog():Catalog{
  const base=createLigaPrikolovRegisteredNadirCatalog();
  const club=base.clubs.find(c=>c.id===M2_ZELENOBER_CLUB_ID);
  if(!club)throw Error('Missing approved club');
  const previous=new Set(club.registeredPlayerIds);
  const players=createM2ZelenoberPlayers();
  const catalog={...base,packVersion:M2_TWO_CLUB_PACK_VERSION,
    clubs:base.clubs.map(c=>c.id===club.id?
      {...c,registeredPlayerIds:players.map(p=>p.id)}:c),
    players:[...base.players.filter(p=>!previous.has(p.id)),...players]};
  if(!readM2NadirRegistration(catalog,M2_PERSONNEL_PREVIEW_CLUB_ID)||
      !readM2ZelenoberRegistration(catalog,club.id))
    throw Error('Invalid fictional personnel registration');
  return catalog;
}

/** The first complete original fictional 16-club pack. Old revisions are unchanged. */
export function createLigaPrikolovFullPersonnelCatalog():Catalog{
  const base=createLigaPrikolovTwoClubCatalog();
  const clubs:Catalog['clubs'][number][]=[],players:Catalog['players'][number][]=[];
  const prior=new Map(base.players.map(p=>[p.id,p]));
  for(const club of base.clubs){
    const roster=club.id===M2_PERSONNEL_PREVIEW_CLUB_ID||club.id===M2_ZELENOBER_CLUB_ID?
      club.registeredPlayerIds.map(id=>prior.get(id)!):createM2LeagueClubPlayers(club.id);
    if(roster.length!==26||roster.some(p=>!p))throw Error('Incomplete original roster '+club.id);
    clubs.push({...club,registeredPlayerIds:roster.map(p=>p.id)});
    players.push(...roster);
  }
  const catalog={...base,packVersion:M2_FULL_LEAGUE_PACK_VERSION,clubs,players};
  if(clubs.length!==16||players.length!==416||validateCatalog(catalog).length||
      !matchesM2FullLeaguePersonnel(catalog))
    throw Error('Invalid full fictional catalog');
  const allIds=new Set(players.map(p=>p.id));
  const allNames=new Set(players.map(p=>p.displayName));
  if(allNames.size!==players.length)throw Error('Duplicate original player name');
  const byId=new Map(players.map(p=>[p.id,p]));
  for(const club of clubs){
    if(!readM2LeagueRegistration(catalog,club.id))throw Error('Invalid fictional registration '+club.id);
    if(validateLineup({clubId:club.id,starters:club.registeredPlayerIds.slice(0,11),
        bench:club.registeredPlayerIds.slice(11,23)},club,byId,
        {starterCount:11,maxBench:12,maxForeignersOnField:7}).length)
      throw Error('Invalid opening matchday roster '+club.id);
    const staff=createM2LeagueStaff(club.id);
    if(staff.length!==(club.id===M2_PERSONNEL_PREVIEW_CLUB_ID?20:8)||
        staff.filter(p=>p.areas.length>0).length!==3)
      throw Error('Incomplete original staff '+club.id);
    for(const person of staff){
      if(allIds.has(person.id)||allNames.has(person.name))throw Error('Duplicate personnel '+person.id);
      allIds.add(person.id);allNames.add(person.name);
    }
  }
  return catalog;
}
