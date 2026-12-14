import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveM2FictionalFixtureDates} from '../dist/core/m2-fictional-fixture-dates.js';
import {generateDoubleRoundRobin} from '../dist/core/fixtures.js';
import {createInitialCareer} from '../dist/core/save.js';
import {inspectM1V188LeagueCalendar,startM1V188LeagueJournal}
  from '../dist/core/m1-v188-league-source-journal.js';
import {createLigaPrikolovFullPersonnelCatalog,
  createLigaPrikolovTwoClubCatalog} from '../dist/app/ligaPrikolovPersonnelPreviewCatalog.js';

const full=createLigaPrikolovFullPersonnelCatalog();
const ids=full.clubs.map(c=>c.id);
const ordinary=generateDoubleRoundRobin(ids).flatMap(r=>r.fixtures);
function check(fixtures,dates){
  assert.equal(dates.length,240);
  assert.deepEqual(dates.map(d=>d.fixtureId),fixtures.map(f=>f.id));
  const last=new Map();
  let previous=0;
  for(let i=0;i<fixtures.length;i++){
    const f=fixtures[i],d=dates[i];
    assert.match(d.kickoff,/^202[67]-\d\d-\d\dT19:00:00\+03:00$/u);
    const ms=Date.parse(d.kickoff);
    assert.ok(ms>=previous);
    assert.ok(ms>=Date.parse('2026-07-24T19:00:00+03:00'));
    assert.ok(ms<=Date.parse('2027-05-31T19:00:00+03:00'));
    for(const id of [f.homeClubId,f.awayClubId]){
      if(last.has(id))assert.ok(ms-last.get(id)>=72*3_600_000);
      last.set(id,ms);
    }
    previous=ms;
  }
}
test('all 1024 possible calendar-v2 postponement offsets and managed clubs preserve chronology and rest',()=>{
  let variants=0;
  for(let a=0;a<8;a++)for(let b=0;b<8;b++)for(const club of ids){
    const fixtures=ordinary.slice();
    for(const [from,to,offset] of [[0,16,a],[120,136,b]]){
      const [m]=fixtures.splice(from,1);fixtures.splice(to+offset,0,m);
    }
    const [opening]=fixtures.splice(fixtures.findIndex(f=>f.homeClubId===club||f.awayClubId===club),1);
    fixtures.unshift(opening);
    check(fixtures,deriveM2FictionalFixtureDates(ids,fixtures));
    variants++;
  }
  assert.equal(variants,1024);
});

test('actual versioned career calendar exposes stable dates without changing older packs or journal state',()=>{
  const clubId='lp-zelenober';
  const initial=createInitialCareer(full,clubId,42,'lp-calendar-full');
  const zero=startM1V188LeagueJournal(initial);
  assert.ok(zero.ok);
  const before=JSON.stringify(zero.journal);
  const a=inspectM1V188LeagueCalendar(initial,zero.journal,2);
  assert.ok(a.ok);
  assert.equal(a.fixtureDatePolicyVersion,1);
  check(a.fixtures,a.fictionalDates);
  assert.deepEqual(inspectM1V188LeagueCalendar(initial,undefined,2),a);
  assert.equal(JSON.stringify(zero.journal),before);
  const old=createInitialCareer(createLigaPrikolovTwoClubCatalog(),clubId,42,'lp-calendar-old');
  const b=inspectM1V188LeagueCalendar(old,undefined,2);
  assert.ok(b.ok);assert.equal(b.fictionalDates,undefined);
  assert.equal(b.fixtureDatePolicyVersion,undefined);
  assert.deepEqual(b.fixtures,a.fixtures);
});

test('invalid, duplicate, incomplete or changed fixtures cannot obtain a fictional date projection',()=>{
  assert.equal(deriveM2FictionalFixtureDates(ids,ordinary.slice(1)),null);
  const duplicate=ordinary.slice();duplicate[1]=duplicate[0];
  assert.equal(deriveM2FictionalFixtureDates(ids,duplicate),null);
  const swapped=ordinary.slice();swapped[0]={...swapped[0],round:2};
  assert.equal(deriveM2FictionalFixtureDates(ids,swapped),null);
  assert.equal(deriveM2FictionalFixtureDates([...ids.slice(0,15),ids[0]],ordinary),null);
  check(ordinary,deriveM2FictionalFixtureDates(ids,ordinary));
});
