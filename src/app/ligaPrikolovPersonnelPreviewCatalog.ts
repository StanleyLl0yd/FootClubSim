import type {Catalog} from '../core/model.js';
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
