import type {Catalog} from '../core/model.js';
import {M2_TWO_CLUB_PACK_VERSION} from '../core/m2-personnel-profiles.js';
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
