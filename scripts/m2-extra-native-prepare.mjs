import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createLigaPrikolovFullPersonnelCatalog}
  from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';
import {createInitialCareer} from '../dist/core/save.js';
import {startM1V188LeagueJournal,prepareM1V188LeagueMatch,applyM1V188LeagueMatch,
  validateM1V188LeagueJournal,inspectM1V188LeagueCalendar}
  from '../dist/core/m1-v188-league-source-journal.js';
import {deriveM2PlayableStandings,deriveM2ExtraCompetitionGroups}
  from '../dist/core/m2-playable-standings.js';
import {deriveM2ExtraCompetitionPlan} from '../dist/core/m2-extra-competition.js';
import {encodeM1V188FullCareerBackup} from '../dist/browser/m1-v188-full-career-backup.js';

const directory=process.env.FOOTCLUBSIM_EXTRA_FIXTURE_DIR;
assert.ok(directory,'Set a dedicated test fixture directory outside shipping output');
const target=resolve(directory);
const seedArg=process.argv.find(arg=>arg.startsWith('--seed='))?.slice(7)??'42';
assert.match(seedArg,/^[1-9]\d*$/u);
const seed=Number(seedArg);
assert.ok(Number.isSafeInteger(seed)&&seed<=0xffffffff);
const catalog=createLigaPrikolovFullPersonnelCatalog();
assert.equal(catalog.packVersion,'4');
const career=createInitialCareer(catalog,catalog.clubs[0].id,seed,'lp-career-m2-native-evidence-'+seed);
const opened=startM1V188LeagueJournal(career);
assert.ok(opened.ok);
let journal=opened.journal;
for(let n=0;n<240;n++){
  const proposal=prepareM1V188LeagueMatch(career,journal,[],undefined,5,undefined,2,[],2,3,1);
  assert.ok(proposal?.ok,'Could not prepare fixture '+(n+1));
  const next=applyM1V188LeagueMatch(career,journal,proposal.request);
  assert.ok(next.ok,'Could not commit fixture '+(n+1));
  journal=next.journal;
  if((n+1)%60===0)console.log('regular source',seed,n+1);
}
assert.ok(validateM1V188LeagueJournal(career,journal).ok);
const calendar=inspectM1V188LeagueCalendar(career,journal);
assert.ok(calendar.ok);
const rows=deriveM2PlayableStandings(career,calendar.fixtures,journal);
const natural=deriveM2ExtraCompetitionGroups(rows);
assert.ok(rows&&natural);
let controlled=null;
let projected=rows;
// Never silently replace natural evidence. Explicit opt-in is required
// for the isolated build when no natural tie occurs in this fixed seed.
if(natural.length===0){
  assert.ok(process.argv.includes('--allow-controlled'),
    'No natural tie. Explicitly opt into the controlled rank-projection test.');
  const own=rows.findIndex(row=>row.clubId===career.selectedClubId);
  assert.ok(own>=0);
  const start=Math.min(own,rows.length-2);
  controlled={position:rows[start].position,ids:rows.slice(start,start+2).map(row=>row.clubId)};
  projected=rows.map(row=>controlled.ids.includes(row.clubId)?
    {...row,position:controlled.position,positionEnd:controlled.position+1,
      unresolved:'EXTRA_MATCH_REQUIRED'}:row);
}
const plan=deriveM2ExtraCompetitionPlan(projected,calendar.fictionalDates.at(-1).kickoff,career.rngState);
assert.ok(plan&&plan.fixtures.length>0);
const encoded=await encodeM1V188FullCareerBackup(career,journal);
assert.equal(JSON.parse(encoded).version,1);
mkdirSync(target,{recursive:true});
writeFileSync(join(target,'regular.json'),encoded);
const meta={careerId:career.careerId,seed,selectedClubId:career.selectedClubId,
  controlled,naturalGroups:natural,plan,rows};
writeFileSync(join(target,'fixture.json'),JSON.stringify(meta,null,2)+'\n');
console.log('M2_NATIVE_FIXTURE',JSON.stringify({seed,careerId:career.careerId,
  controlled,naturalGroups:natural,fixtures:plan.fixtures.length,regularRevision:240}));
