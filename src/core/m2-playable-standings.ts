import type {Fixture} from './fixtures.js';
import type {InitialCareerSave} from './save.js';
import type {M1V188Journal} from './m1-v188-league-source-journal.js';
import type {M1V188TableRow} from './m1-v188-provisional-table.js';
import {deriveM2Rpl2026ResearchStandings}
  from './m2-rpl-2026-standings.js';

export type M2PlayableStanding=M1V188TableRow&Readonly<{
  position:number;positionEnd:number;disciplinaryPoints:number;
  zone:M2StandingZone;
  unresolved:'MISSING_DISCIPLINE'|'MISSING_PREVIOUS_SEASON'|
    'EXTRA_MATCH_REQUIRED'|null;
}>;

export type M2StandingZone='outside'|'playoff'|'relegation'|'undetermined';

/** Article 4.5 sporting zones, not a licensing or promotion decision.
 * A tied tier may occupy several places. Do not invent a zone if the
 * unresolved interval crosses the 12/13 or 14/15 boundary. */
export function m2StandingZone(position:number,positionEnd:number):M2StandingZone{
  if(!Number.isSafeInteger(position)||!Number.isSafeInteger(positionEnd)||
      position<1||positionEnd>16||positionEnd<position)return 'undetermined';
  const zone=(place:number)=>place<=12?'outside':place<=14?'playoff':'relegation';
  return zone(position)===zone(positionEnd)?zone(position):'undetermined';
}

/** Article 18 ordering of the verified fictional career's committed games.
 * No assumed previous-season ranks or external disciplinary rulings.
 * Caller owns the validated journal and its pinned calendar.
 */
export function deriveM2PlayableStandings(
  initial:InitialCareerSave,fixtures:readonly Fixture[],
  journal:M1V188Journal,
):readonly M2PlayableStanding[]|null{
  if(journal.careerId!==initial.careerId||
      journal.selectedClubId!==initial.selectedClubId||
      !Number.isSafeInteger(journal.revision)||journal.revision<0||
      journal.revision!==journal.entries.length||
      fixtures.length!==240||journal.revision>fixtures.length)return null;
  const clubIds=initial.catalog.clubs.map(club=>club.id);
  const discipline=new Map(clubIds.map(id=>[id,0]));
  const playerClub=new Map<string,string>();
  for(const club of initial.catalog.clubs){
    for(const id of club.registeredPlayerIds){
      if(playerClub.has(id))return null;
      playerClub.set(id,club.id);
    }
  }
  const played=[];
  for(const [index,entry] of journal.entries.entries()){
    const fixture=fixtures[index];
    if(!fixture||entry.fixtureId!==fixture.id||
        entry.round!==fixture.round)return null;
    played.push({fixtureId:fixture.id,homeClubId:fixture.homeClubId,
      awayClubId:fixture.awayClubId,homeGoals:entry.result.report.home.goals,
      awayGoals:entry.result.report.away.goals});
    const cautioned=new Set<string>();
    const dismissed=new Set<string>();
    for(const event of entry.result.events){
      if(event.type!=='source'||event.source.type!=='physical-transition'||
          event.source.source.type!=='availability')continue;
      const record=event.source.source.source.entry;
      if(record.effect!=='yellow'&&record.effect!=='second-yellow-red'&&
          record.effect!=='straight-red')continue;
      const action=record.action;
      if(!('playerId' in action))return null;
      const {playerId,teamId}=action;
      const points=discipline.get(teamId);
      if(points===undefined||playerClub.get(playerId)!==teamId||
          teamId!==fixture.homeClubId&&teamId!==fixture.awayClubId||
          dismissed.has(playerId))return null;
      if(record.effect==='yellow'){
        if(cautioned.has(playerId))return null;
        cautioned.add(playerId);
        discipline.set(teamId,points+1);
      }else{
        if(record.effect==='second-yellow-red'&&!cautioned.has(playerId))
          return null;
        dismissed.add(playerId);
        // A second caution resulting in dismissal totals three points,
        // inclusive of the first caution already counted in this match.
        discipline.set(teamId,points+
          (record.effect==='second-yellow-red'?2:3));
      }
    }
  }
  const ranked=deriveM2Rpl2026ResearchStandings({
    phase:journal.revision===240?'final':'current',clubIds,played,
    disciplinaryPoints:Object.fromEntries(discipline),
  });
  if(!ranked.ok)return null;
  const byId=new Map(ranked.rows.map(row=>[row.clubId,row]));
  return ranked.tiers.flatMap(tier=>tier.clubIds.map(id=>{
    const row=byId.get(id)!;
    return {clubId:id,played:row.played,won:row.wins,drawn:row.draws,
      lost:row.losses,goalsFor:row.goalsFor,goalsAgainst:row.goalsAgainst,
      goalDifference:row.goalDifference,points:row.points,
      position:tier.position,positionEnd:tier.position+tier.clubIds.length-1,
      zone:m2StandingZone(tier.position,tier.position+tier.clubIds.length-1),
      unresolved:tier.unresolved,
      disciplinaryPoints:discipline.get(id)!};
  }));
}
