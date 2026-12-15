import type {Fixture} from './fixtures.js';
import type {InitialCareerSave} from './save.js';
import type {M1V188Journal,M1V188HoldInspection} from './m1-v188-league-source-journal.js';
import type {M1V188TableRow} from './m1-v188-provisional-table.js';
import {deriveM2Rpl2026ResearchStandings}
  from './m2-rpl-2026-standings.js';
import {M2_PERSONNEL_PREVIEW_PACK_ID} from './m2-nadir-personnel.js';
import {M2_FULL_LEAGUE_PACK_VERSION} from './m2-personnel-profiles.js';

export type M2PlayableStanding=M1V188TableRow&Readonly<{
  position:number;positionEnd:number;disciplinaryPoints:number;
  previousSeasonPosition?:number;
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

// Original authored 2025/26 game-world order, not actual RPL history.
// Bound to full personnel v4, independent of seed and current results.
const FICTIONAL_PREVIOUS_ORDER=[
  'lp-nadir','lp-zelenober','lp-ogkm','lp-vagon','lp-patriciy',
  'lp-statika-m1','lp-izumrud','lp-spadov','lp-pacifica','lp-uprek',
  'lp-statika-m2','lp-nizon','lp-korni-zapretov','lp-orendorf',
  'lp-ognetushitel','lp-chuzhbina',
] as const;

/** Article 18 ordering of the verified fictional career's committed games.
 * The v4 current table has authored previous-season data; no external
 * historical fact or disciplinary ruling is inferred. Older packs do not.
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
  const usesPrevious=journal.revision<240&&
    initial.basePackId===M2_PERSONNEL_PREVIEW_PACK_ID&&
    initial.basePackVersion===M2_FULL_LEAGUE_PACK_VERSION;
  if(usesPrevious&&(initial.catalog.packId!==initial.basePackId||
      initial.catalog.packVersion!==initial.basePackVersion||
      clubIds.length!==16||new Set(clubIds).size!==16||
      FICTIONAL_PREVIOUS_ORDER.some(id=>!clubIds.includes(id))))return null;
  const previous:Readonly<Record<string,number>>|undefined=usesPrevious?
    Object.fromEntries(FICTIONAL_PREVIOUS_ORDER.map((id,index)=>[id,index+1])):
    undefined;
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
    ...(previous?{previousSeasonPositions:previous}:{}),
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
      disciplinaryPoints:discipline.get(id)!,
      ...(previous?{previousSeasonPosition:previous[id]!}:{})};
  }));
}

/** Article 19 sporting podium from the already derived final table.
 * No award is assigned to an unresolved place; no persisted award state. */
export function deriveM2FinalPodium(rows:readonly M2PlayableStanding[]|null):
  readonly (M2PlayableStanding|null)[]|null{
  if(!rows||rows.length!==16||rows.some(row=>row.played!==30||
      row.previousSeasonPosition!==undefined))return null;
  return [1,2,3].map(place=>rows.find(row=>row.position===place&&
    row.positionEnd===place&&row.unresolved===null)??null);
}

export type M2ExtraCompetitionGroup=Readonly<{
  position:number;positionEnd:number;clubIds:readonly string[];
}>;

/** Article 18.5 identifies participants, not organizer decisions or fixtures. */
export function deriveM2ExtraCompetitionGroups(rows:readonly M2PlayableStanding[]|null):
  readonly M2ExtraCompetitionGroup[]|null{
  if(!rows||rows.length!==16||rows.some(row=>row.played!==30||
      row.previousSeasonPosition!==undefined))return null;
  const groups=new Map<number,M2ExtraCompetitionGroup>();
  for(const row of rows){
    if(row.unresolved!=='EXTRA_MATCH_REQUIRED')continue;
    const group=groups.get(row.position);
    groups.set(row.position,{position:row.position,positionEnd:row.positionEnd,
      clubIds:[...(group?.clubIds??[]),row.clubId]});
  }
  return [...groups.values()];
}

/** Article 18.6: accumulated-caution bans do not carry into the extra
 * competition. Other active modelled restrictions remain visible. This is
 * preparation only, never registration, medical clearance or a KDK ruling. */
export function deriveM2ExtraCompetitionHoldPlan(inspection:M1V188HoldInspection|null,
  clubId:string):Readonly<{retainedPlayerIds:readonly string[];
    ignoredCautionBanIds:readonly string[]}>|null{
  if(!inspection?.ok||inspection.journalRevision!==240)return null;
  const retained=new Set<string>(),ignored=new Set<string>();
  for(const hold of inspection.holds){
    if(hold.clubId!==clubId||hold.remainingOwnFixtures===0||
        hold.reason==='simple-caution-history')continue;
    if(hold.reason==='four-cautions')ignored.add(hold.playerId);
    else retained.add(hold.playerId);
  }
  return {retainedPlayerIds:[...retained].sort(),ignoredCautionBanIds:[...ignored].sort()};
}
