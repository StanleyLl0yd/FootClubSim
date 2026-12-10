import type {InitialCareerSave} from './save.js';
import type {M1PrematchInput} from './m1-clock.js';
import type {M1V188Journal,M1V188Entry,M1V188ManagedXI}
  from './m1-v188-league-source-journal.js';
import {validateLineup} from './validation.js';
import {m2DefaultBench} from './m2-matchday-selection.js';

const RULES={starterCount:11,maxBench:12,maxForeignersOnField:7};

/** Previous managed club's verified PREMATCH configuration; never borrow
 * the last opponent fixture. No additional storage/schema is needed.
 */
export function deriveM1V188RememberedXI(
  initial:InitialCareerSave,journal:M1V188Journal,
  upcoming:M1PrematchInput,fullPool?:readonly string[],
):M1V188ManagedXI|null{
  const clubId=initial.selectedClubId;
  if(journal.careerId!==initial.careerId||
      journal.selectedClubId!==clubId||
      upcoming.fixture.homeClubId!==clubId&&
      upcoming.fixture.awayClubId!==clubId)return null;
  let own:M1V188Entry|undefined;
  for(let index=journal.entries.length-1;index>=0;index--){
    const entry=journal.entries[index]!;
    const fixture=(entry.source.prematch as unknown as M1PrematchInput).fixture;
    if(fixture.homeClubId===clubId||fixture.awayClubId===clubId){
      own=entry;break;
    }
  }
  if(!own)return null;
  const previous=own.source.prematch as unknown as M1PrematchInput;
  const atHome=previous.fixture.homeClubId===clubId;
  const lastLineup=atHome?previous.homeLineup:previous.awayLineup;
  const lastTactics=atHome?previous.homeTactics:previous.awayTactics;
  const baseline=upcoming.fixture.homeClubId===clubId?
    upcoming.homeLineup:upcoming.awayLineup;
  const preferred=own.source.managedXI?.starters??lastLineup.starters;
  const tactics=own.source.managedXI?.tactics??lastTactics;
  const playerMap=new Map(initial.catalog.players.map(p=>[p.id,p]));
  const club=initial.catalog.clubs.find(c=>c.id===clubId);
  if(!club)return null;
  const explicit=own.source.managedXI?.schemaVersion===2;
  const eligible=explicit?(fullPool??[...baseline.starters,...baseline.bench]):
    [...baseline.starters,...baseline.bench];
  const allowed=new Set(eligible);
  const goalkeeper=[...preferred,...eligible].find(id=>
    allowed.has(id)&&playerMap.get(id)?.primaryPosition==='GK');
  if(!goalkeeper)return null;
  const chosen=[goalkeeper];
  let foreigners=Number(playerMap.get(goalkeeper)?.foreignerForCompetition);
  for(const id of [...preferred,...eligible]){
    const player=playerMap.get(id);
    if(!allowed.has(id)||chosen.includes(id)||!player||
        player.primaryPosition==='GK'||chosen.length===11)continue;
    if(player.foreignerForCompetition&&foreigners===7)continue;
    chosen.push(id);
    foreigners+=Number(player.foreignerForCompetition);
  }
  const bench=explicit?m2DefaultBench(eligible,chosen,lastLineup.bench,
    lastLineup.bench.length):eligible.filter(id=>!chosen.includes(id));
  if(validateLineup({clubId,starters:chosen,bench},
      club,playerMap,RULES).length)return null;
  return explicit?{schemaVersion:2,clubId,starters:chosen,bench,
    tactics:{...tactics,clubId}}:{schemaVersion:1,clubId,starters:chosen,
    tactics:{...tactics,clubId}};
}
