import type {Fixture} from './fixtures.js';
import type {InitialCareerSave} from './save.js';
import type {M1V188Entry} from './m1-v188-league-source-journal.js';
import {deriveM1V188PhysicalExposure} from './m1-v188-physical-exposure.js';

export type M2PlayerParticipation=Readonly<{
  appearances:number;starts:number;physicalSeconds:number;
}>;

/** Read-only season totals for the managed club from its verified played
 * fixtures, using the same physical clock as match reports. No future
 * fixtures, unused substitutes, injury estimates or new save authority.
 */
export function deriveM2ClubParticipation(
  initial:InitialCareerSave,fixtures:readonly Fixture[],
  entries:readonly M1V188Entry[],
):ReadonlyMap<string,M2PlayerParticipation>|null{
  const club=initial.catalog.clubs.find(c=>c.id===initial.selectedClubId);
  if(!club||entries.length>fixtures.length)return null;
  const rows=new Map(club.registeredPlayerIds.map(id=>[id,
    {appearances:0,starts:0,physicalSeconds:0}]));
  if(rows.size!==club.registeredPlayerIds.length)return null;
  for(const [index,entry] of entries.entries()){
    const fixture=fixtures[index];
    if(!fixture||!entry||fixture.id!==entry.fixtureId||
        fixture.round!==entry.round)return null;
    const home=fixture.homeClubId===club.id;
    if(!home&&fixture.awayClubId!==club.id)continue;
    const source=entry.source.prematch.fixture as Fixture|undefined;
    if(!source||source.id!==fixture.id||source.round!==fixture.round||
        source.homeClubId!==fixture.homeClubId||
        source.awayClubId!==fixture.awayClubId)return null;
    const exposure=deriveM1V188PhysicalExposure(entry);
    if(!exposure)return null;
    const played=exposure.players.filter(p=>p.teamId===club.id);
    if(played.filter(p=>p.started).length!==11||
        new Set(played.map(p=>p.playerId)).size!==played.length||
        played.reduce((sum,p)=>sum+p.physicalSeconds,0)!==
          exposure.teamPhysicalSeconds[home?'home':'away'])return null;
    for(const player of played){
      const row=rows.get(player.playerId);
      if(!row||!Number.isSafeInteger(player.physicalSeconds)||
          player.physicalSeconds<0||player.physicalSeconds>5400)return null;
      row.appearances++;
      row.starts+=Number(player.started);
      row.physicalSeconds+=player.physicalSeconds;
    }
  }
  return rows;
}
