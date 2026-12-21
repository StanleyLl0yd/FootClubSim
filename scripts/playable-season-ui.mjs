import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const managerName = 'Тренер полного сезона';
const fullPersonnelSeason=process.env.FOOTCLUBSIM_PERSONNEL_SEASON==='2';
const personnelSeason=fullPersonnelSeason||process.env.FOOTCLUBSIM_PERSONNEL_SEASON==='1';
const clubId=personnelSeason?'lp-zelenober':'lp-vagon';
const rosterSize=personnelSeason?26:23;
const foreignCount=personnelSeason?9:6;
const TOTAL = 240;
const OWN = 30;
const COLD_REPLAY_TIMEOUT = 10 * 60_000;

async function waitFor(read, label, timeout = 75_000) {
  const deadline = Date.now() + timeout;
  let last;
  do {
    last = await read();
    if (last) return last;
    await sleep(250);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + label);
}

// Evaluated in the real application page by CDP or Safari WebDriver.
function seasonState() {
  const panel = document.querySelector('.season-panel');
  if (!panel) return null;
  const buttons = [...panel.querySelectorAll('button')];
  return {
    revision: panel.querySelector('progress')?.value ?? null,
    own: panel.querySelectorAll('.season-own-calendar .season-played').length,
    ownNext: buttons.some(button => button.textContent.trim() === 'Настроить стартовый состав'),
    automatic: Boolean(panel.querySelector('.season-advance')),
    stopping: buttons.some(button => button.textContent.trim() === 'Остановить переход'),
    status: panel.querySelector(':scope > [role=status]')?.textContent.trim() ?? '',
  };
}

function finalSnapshot() {
  const text = node => {
    // Original SVG badge glyphs are artwork, not part of table cell text.
    const clone=node.cloneNode(true);
    clone.querySelectorAll('svg').forEach(svg=>svg.remove());
    return clone.textContent.trim().replace(/\s+/g, ' ');
  };
  const rows = (selector, cells) => [...document.querySelectorAll(selector)]
    .map(row => [...row.querySelectorAll(cells)].map(text));
  return {
    manager: text(document.querySelector('.manager-saved summary')),
    biography: [...document.querySelectorAll('.manager-saved .manager-timeline li')].map(text),
    club: document.querySelector('#club-select').value,
    table: rows('.season-columns .season-table tbody tr', 'td, th'),
    zones: [...document.querySelectorAll('.season-columns .season-table tbody tr td[data-zone]')]
      .map(cell=>cell.dataset.zone),
    ownZone:document.querySelector('.season-standing-summary')?.dataset.zone,
    form:[...document.querySelectorAll('.club-form-token')].map(node=>node.textContent.trim()),
    own: rows('.season-own-calendar li', ':scope > span, :scope > strong'),
    finalRound: rows('.season-fixtures li', ':scope > span, :scope > strong'),
    lastOwnScoreboard: text(document.querySelector(
      '.season-scoreboard > div:nth-child(2)')),
    tableBadges:document.querySelectorAll(
      '.season-columns .season-table tbody tr svg[role=img]').length,
    fixtureBadges:document.querySelectorAll(
      '.season-fixtures li svg[role=img]').length,
    complete: Boolean(document.querySelector('.season-complete')),
    title: document.querySelector('.season-champion')?.textContent.trim()??null,
    championClub:document.querySelector('.season-champion')?.dataset.championClub??null,
    extraGroups:[...document.querySelectorAll('[data-extra-competition-group]')].map(group=>({
      position:Number(group.dataset.extraCompetitionGroup),positionEnd:Number(group.dataset.extraPositionEnd),
      clubIds:[...group.querySelectorAll('[data-extra-club]')].map(row=>row.dataset.extraClub),
    })),
    podium:[...document.querySelectorAll('[data-podium-place]')].map(row=>({
      place:Number(row.dataset.podiumPlace),club:row.dataset.podiumClub??null,
      points:row.dataset.podiumPoints===undefined?null:Number(row.dataset.podiumPoints),
      text:text(row),
    })),
    report: {
      options:document.querySelectorAll('.season-match-centre select option').length,
      score:text(document.querySelector('.season-match-centre .season-preview-score')),
      clubBadges:[...document.querySelectorAll(
        '.season-match-centre .season-report-score svg[role=img]')]
        .map(svg=>svg.getAttribute('aria-label')),
      actorBadges:[...document.querySelectorAll(
        '.season-report-events li .season-event-player svg[role=img]')]
        .map(svg=>svg.getAttribute('aria-label')),
      actorTeams:[...document.querySelectorAll(
        '.season-report-events li .season-event-player .liga-club-label')]
        .map(node=>text(node)),
      rows:rows('.season-report-stat','strong, span'),
      startingTactics:[...document.querySelectorAll(
        '#club-reports [data-starting-tactic]')].map(row=>[
          row.dataset.startingTactic,...[...row.querySelectorAll('td')].map(td=>td.textContent.trim()),
        ]),
      events:[...document.querySelectorAll('.season-report-events li')]
        .map(node=>node.textContent.trim().replace(/\s+/g,' ')),
    },
  };
}

function managerWizardSnapshot() {
  const root = document.querySelector('.manager-setup');
  if (!root) return null;
  const skills = [...root.querySelectorAll('.manager-skills li strong')]
    .map(node => Number(node.textContent.trim()));
  const show = [...root.querySelectorAll('button')]
    .find(button => button.textContent.trim() === 'Показать биографию');
  return {
    skills,
    remaining: root.querySelector('[aria-live="polite"]')?.textContent.trim() ?? null,
    canPreview: Boolean(show && !show.disabled),
    biography: [...root.querySelectorAll('.m1-preview .manager-timeline li')]
      .map(node => node.textContent.trim().replace(/\s+/gu, ' ')),
  };
}

function verifyArchive(json, careerId, snapshot, expectedPreparationXI, expectedStaffId, expectedAdvicePlan, expectedPauseAdvice, displayedCautions, expectedBench) {
  const envelope = JSON.parse(json);
  const initial = JSON.parse(JSON.parse(envelope.initialPayload).payload);
  const journal = JSON.parse(envelope.journalPayload);
  assert.equal(envelope.format, 'footclubsim-v188-full-career');
  assert.equal(envelope.careerId, careerId);
  assert.equal(initial.careerId, careerId);
  assert.equal(initial.selectedClubId, clubId);
  assert.equal(initial.basePackId,personnelSeason?'liga-prikolov-personnel-preview':'liga-prikolov-preview');
  assert.equal(initial.basePackVersion,fullPersonnelSeason?'4':personnelSeason?'3':'1-seed-2026');
  if(fullPersonnelSeason){
    assert.equal(initial.catalog.players.length,416);
    assert.equal(initial.catalog.clubs.length,16);
    assert.ok(initial.catalog.clubs.every(c=>c.registeredPlayerIds.length===26));
    assert.equal(new Set(initial.catalog.players.map(p=>p.id)).size,416);
    assert.ok(initial.catalog.players.every(p=>/^lp-person-\d{4}$/u.test(p.id)));
  }
  if(personnelSeason){
    const expected=Array.from({length:26},(_,i)=>'lp-person-'+String(62+i).padStart(4,'0'));
    assert.deepEqual(initial.catalog.clubs.find(c=>c.id===clubId).registeredPlayerIds.slice().sort(),expected);
    assert.equal(initial.catalog.clubs.find(c=>c.id==='lp-nadir').registeredPlayerIds.length,26);
  }
  assert.equal(initial.managerProfile.displayName, managerName);
  assert.equal(initial.managerProfile.origin, 'custom');
  assert.equal(initial.managerProfile.skills.tacticalKnowledge, 15);
  assert.equal(initial.managerProfile.skills.mediaCommunication, 5);
  assert.equal(journal.revision, TOTAL);
  assert.equal(journal.entries.length, TOTAL);
  assert.deepEqual(journal.delegation,{schemaVersion:1,revision:6,lineup:null,tactics:null},
    'Reclaimed authority must survive complete career backup');
  assert.equal(new Set(journal.entries.map(entry => entry.fixtureId)).size, TOTAL);

  // New single-user preview careers must truly use the new source across
  // every fixture. The accepted speculative decisions are validated inside
  // both the source result and the full downloaded career archive.
  assert.equal(journal.opponentTacticsVersion,1,'New career must pin adaptive AI');
  assert.ok(journal.entries.every(entry=>entry.source.opponentTacticsVersion===1));
  assert.equal(journal.disciplinePolicyVersion,3,'New career must pin automatic discipline');
  assert.ok(journal.entries.every(entry=>entry.source.disciplinePolicyVersion===3),
    'Every fixture must keep the original discipline rules');
  assert.ok(journal.entries.every(entry=>
    entry.source.specialGoalSourceVersion===3),
  'New career silently fell back from manager-agency source 3');
  assert.ok(journal.entries.every(entry=>
    entry.source.medicalPolicyVersion===5 &&
    Array.isArray(entry.source.autonomousMedicalOrigin)),
  'New career silently fell back from the existing medical v5 source');
  const medicalCollisions=journal.entries.reduce((n,entry)=>
    n+entry.source.autonomousMedicalOrigin.length,0);
  assert.ok(medicalCollisions>0,
    'Full playable career contains no verified v5 medical collision');
  console.log('PLAYABLE_MEDICAL_V5_CENSUS '+JSON.stringify({
    matches:TOTAL,modelledIndependentCollisions:medicalCollisions,
    externalClinicalAuthorityAuthenticated:false,
  }));
  let penalties=0,ownGoals=0,scoredPenalties=0;
  for(const entry of journal.entries){
    const accepted=entry.result.events.filter(event=>
      event.type==='adjudication');
    assert.equal(entry.result.specialDecisionCount,accepted.length,
      'Recorded special events must reconcile with replay report');
    for(const side of ['home','away']){
      const report=entry.result.report[side];
      assert.equal(report.goals,
        report.openPlayGoals+report.penaltyGoals+report.ownGoalsFor,
        'No unaccounted goals in a versioned source match');
      assert.ok(report.penaltyGoals<=report.penaltiesTaken,
        'Scored penalties cannot exceed penalty attempts');
      penalties+=report.penaltiesTaken;
      ownGoals+=report.ownGoalsFor;
      scoredPenalties+=report.penaltyGoals;
    }
  }
  assert.ok(penalties>0,
    '240-match experimental source never produced a valid penalty');
  assert.ok(ownGoals>0,
    '240-match experimental source never produced a valid own goal');
  console.log('NEW_CAREER_SPECIAL_GOALS_CENSUS '+JSON.stringify({
    matches:TOTAL,penalties,scoredPenalties,ownGoals,
    rules:'manager-agency source 3 and synthetic special goals, not calibrated',
  }));

  const clubs = new Map(initial.catalog.clubs.map(club => [club.id, {
    id: club.id, name: club.displayName, played: 0,won: 0,drawn: 0,lost: 0,
    goals: 0, conceded: 0, difference: 0, points: 0,
    awayWins:0,awayGoals:0,discipline:0,
  }]));
  const calendar = [];
  const results = [];
  const finalRound = [];
  let ownWithTactics = 0;
  let ownWithFormation = 0;
  let ownWithHalfTime = 0;
  let ownWithCoachOrders = 0;
  let ownWithPauseSubstitution = 0;
  let ownWithRememberedPlan = 0;
  let lastOwn=null;
  const cautionCount=new Map(),blockedThrough=new Map();
  let automaticBans=0,servedBans=0;
  const aiFormations=new Set(),aiMentalities=new Set();
  let aiSides=0;
  const aiHistory=new Map();
  for (const entry of journal.entries) {
    const fixture = entry.source.prematch.fixture;
    const home = clubs.get(fixture.homeClubId);
    const away = clubs.get(fixture.awayClubId);
    // Independent automatic-sanction oracle on the actual committed schedule.
    for(const [club,lineup] of [[home,entry.source.prematch.homeLineup],
      [away,entry.source.prematch.awayLineup]]){
      const registered=initial.catalog.clubs.find(c=>c.id===club.id).registeredPlayerIds;
      for(const id of registered){
        if((blockedThrough.get(id)??0)<=club.played)continue;
        servedBans++;
        assert.ok(!lineup.starters.includes(id)&&!lineup.bench.includes(id),
          'Automatic ban must exclude both XI and bench');
      }
    }
    const warnings=new Map(),reds=new Map();
    for(const command of entry.source.plannedCommands){
      if(command.kind==='caution')warnings.set(command.playerId,
        {teamId:command.teamId,count:(warnings.get(command.playerId)?.count??0)+1});
      if(command.kind==='direct-red')reds.set(command.playerId,command.teamId);
    }
    for(const id of new Set([...warnings.keys(),...reds.keys()])){
      const warning=warnings.get(id);
      let bans=Number(reds.has(id))+Number(warning?.count===2);
      if(warning?.count===1){
        const count=(cautionCount.get(id)??0)+1;
        cautionCount.set(id,count);
        if(count%4===0)bans++;
      }
      if(bans){
        const club=clubs.get(warning?.teamId??reds.get(id));
        blockedThrough.set(id,Math.max(club.played+1,blockedThrough.get(id)??0)+bans);
        automaticBans+=bans;
      }
    }
    const hg = entry.result.report.home.goals;
    const ag = entry.result.report.away.goals;
    for(const [club,opponent,plan] of [[home,away,entry.source.prematch.homeTactics],
      [away,home,entry.source.prematch.awayTactics]]){
      if(club.id===initial.selectedClubId)continue;
      assert.equal(plan.schemaVersion,2,'AI formation must use existing formation-aware kernel');
      const mine=aiHistory.get(club.id)??[],theirs=aiHistory.get(opponent.id)??[];
      const sum=rows=>rows.reduce((n,value)=>n+value,0);
      const gap=mine.length>=3&&theirs.length>=3?
        Math.round(1000*(sum(mine)*theirs.length-sum(theirs)*mine.length)/(mine.length*theirs.length)):null;
      assert.equal(plan.mentality,gap===null?0:gap>1100?1:gap< -1100?-1:0,
        'AI mentality must derive only from committed recent form');
      aiSides++;aiFormations.add(plan.formation);aiMentalities.add(plan.mentality);
    }
    for(const [club,gap] of [[home,hg-ag],[away,ag-hg]]){
      aiHistory.set(club.id,[...(aiHistory.get(club.id)??[]),gap].slice(-5));
    }
    results.push({home:home.id,away:away.id,hg,ag});
    away.awayGoals+=ag;
    if(ag>hg)away.awayWins++;
    for(const event of entry.result.events){
      if(event.type!=='source'||event.source.type!=='physical-transition'||
          event.source.source.type!=='availability')continue;
      const record=event.source.source.source.entry;
      const value=record.effect==='yellow'?1:
        record.effect==='straight-red'?3:record.effect==='second-yellow-red'?2:0;
      if(value)clubs.get(record.action.teamId).discipline+=value;
    }
    home.played++;
    away.played++;
    home.goals += hg;
    away.goals += ag;
    home.conceded += ag;
    away.conceded += hg;
    home.difference += hg - ag;
    away.difference += ag - hg;
    home.points += hg > ag ? 3 : Number(hg === ag);
    away.points += ag > hg ? 3 : Number(hg === ag);
    if(hg>ag){home.won++;away.lost++;}
    else if(hg<ag){away.won++;home.lost++;}
    else{home.drawn++;away.drawn++;}
    if (fixture.homeClubId === clubId || fixture.awayClubId === clubId) {
      const atHome = fixture.homeClubId === clubId;
      calendar.push(['Тур ' + entry.round,
        atHome ? 'Дома: ' + away.name : 'В гостях: ' + home.name,
        (atHome ? hg + ' : ' + ag : ag + ' : ' + hg)]);
      lastOwn=entry;
      if(calendar.length===2){
        assert.ok(entry.source.managedXI,'Preparation choice must be canonical');
        assert.deepEqual([...entry.source.managedXI.starters].sort(),expectedPreparationXI,
          'Readiness-aware XI must survive pause, reload, commit and export');
      }
      if(calendar.length===4){
        assert.deepEqual(entry.source.managedXI.tactics,expectedAdvicePlan,
          'Applied tactical advice must survive the canonical match and archive');
        assert.equal(entry.source.managedXI.schemaVersion,2);
        assert.deepEqual(entry.source.managedXI.bench,expectedBench,'Explicit bench must survive archive');
        assert.deepEqual(atHome?entry.source.prematch.homeLineup.bench:entry.source.prematch.awayLineup.bench,
          expectedBench,'Only selected substitutes belong to the matchday lineup');
      }
      if(calendar.length===3){
        assert.deepEqual(entry.source.managedXI.authority,
          {schemaVersion:1,revision:5,lineup:expectedStaffId,tactics:null},
          'Committed third managed fixture must identify actual lineup staff');
      }else{
        assert.equal(entry.source.managedXI.authority.lineup,null);
        assert.equal(entry.source.managedXI.authority.tactics,null);
      }
      const expectedTactics=calendar.length<4?
        {formation:'4-4-2',mentality:1,pressing:73,tempo:84}:expectedAdvicePlan;
      const actualTactics=entry.source.managedXI.tactics;
      if(actualTactics.mentality===expectedTactics.mentality)ownWithTactics++;
      if(actualTactics.pressing===expectedTactics.pressing&&
         actualTactics.tempo===expectedTactics.tempo)ownWithRememberedPlan++;
      if(actualTactics.formation===expectedTactics.formation)ownWithFormation++;
      if (entry.source.plannedCommands.some(command => command?.kind === 'substitute-normal' &&
        command.actor?.kind === 'player' && command.teamId === clubId &&
        command.elapsedSeconds === 2700)) ownWithHalfTime++;
      if (entry.source.inMatchOrdersVersion === 1) {
        const replacements=entry.source.plannedCommands.filter(c=>
          c.kind==='substitute-normal'&&c.teamId===clubId);
        assert.equal(replacements.length,1,
          'The interactive match must save its one actual replacement');
        assert.equal(replacements[0].elapsedSeconds,2700,
          'The interactive replacement must happen at the verified pause');
        ownWithPauseSubstitution++;
        const actual = entry.source.plannedCommands.filter(c=>c.kind==='set-tactics');
        assert.deepEqual(actual.map(c=>c.elapsedSeconds),[2700,3600],
          'Paused match must retain both verified in-play tactical changes');
        assert.equal(actual[0].plan.formation,'3-4-3');
        assert.equal(actual[0].plan.mentality,2);
        for(const [key,value] of Object.entries({compactness:91,defensiveLine:23,passingRisk:87})){
          assert.equal(actual[0].plan[key],value,'First live instruction must persist the complete plan');
          assert.equal(actual[1].plan[key],value,'Pause advice must retain unrelated tactical choices');
        }
        assert.equal(actual[1].plan.formation,expectedPauseAdvice.formation);
        assert.equal(actual[1].plan.mentality,expectedPauseAdvice.mentality);
        assert.equal(actual[1].plan.pressing,expectedPauseAdvice.pressing);
        assert.equal(actual[1].plan.tempo,expectedPauseAdvice.tempo);
        ownWithCoachOrders++;
      }
    }
    if (entry.round === 30) finalRound.push([home.name + ' — ' + away.name, hg + ' : ' + ag]);
  }
  const ownRegistered=initial.catalog.clubs.find(c=>c.id===initial.selectedClubId).registeredPlayerIds;
  assert.equal(displayedCautions.length,ownRegistered.length);
  assert.deepEqual(new Map(displayedCautions),new Map(ownRegistered.map(id=>[id,cautionCount.get(id)??0])),
    'Final roster counted warnings must match independent archive oracle');
  assert.equal(aiSides,2*TOTAL-OWN);
  assert.ok(aiMentalities.size>1,'Need positive adaptive AI mentality witness');
  console.log('ADAPTIVE_AI_CENSUS '+JSON.stringify({aiSides,formations:[...aiFormations],mentalities:[...aiMentalities]}));
  assert.ok(automaticBans>0&&servedBans>0,'Need actual automatic sanction and service witnesses');
  assert.equal(calendar.length, OWN);
  assert.equal(ownWithTactics, OWN,'Manual and subsequently advised mentality must persist');
  assert.equal(ownWithFormation,OWN,'Manual and subsequently advised formation must persist');
  assert.equal(ownWithRememberedPlan,OWN,
    'Manual and subsequently advised pressing/tempo must persist');
  assert.equal(ownWithHalfTime,2,
    'Both standalone and interactive half-time replacements must persist');
  assert.equal(ownWithPauseSubstitution,1,
    'Live pause replacement must share the two-order canonical match');
  assert.equal(ownWithCoachOrders,1,
    'Two-pause coach commands not saved in the canonical career');
  assert.equal(finalRound.length, 8);
  assert.equal(clubs.size, 16);
  assert.ok([...clubs.values()].every(row => row.played === OWN));
  // Independently reconstruct Article 18 final ranking from the archive.
  // All equal-point clubs have completed both mutual fixtures at revision 240.
  const tiedPoints=new Map();
  for(const row of clubs.values()){
    const group=tiedPoints.get(row.points)??[];
    group.push(row);tiedPoints.set(row.points,group);
  }
  const ranking=[];
  const compare=(a,b)=>a.reduce((d,value,i)=>d||b[i]-value,0);
  for(const points of [...tiedPoints.keys()].sort((a,b)=>b-a)){
    const group=tiedPoints.get(points),ids=new Set(group.map(row=>row.id));
    const metrics=row=>{
      let p=0,w=0,gf=0,ga=0;
      for(const match of results){
        if(!ids.has(match.home)||!ids.has(match.away))continue;
        if(match.home!==row.id&&match.away!==row.id)continue;
        const own=match.home===row.id?match.hg:match.ag;
        const other=match.home===row.id?match.ag:match.hg;
        gf+=own;ga+=other;w+=Number(own>other);
        p+=own>other?3:Number(own===other);
      }
      return [p,w,gf-ga,gf,row.won,row.difference,row.goals,
        row.awayWins,row.awayGoals,-row.discipline];
    };
    group.sort((a,b)=>compare(metrics(a),metrics(b))||a.id.localeCompare(b.id));
    for(let i=0;i<group.length;){
      let end=i+1;
      while(end<group.length&&compare(metrics(group[i]),metrics(group[end]))===0)end++;
      const position=ranking.length+1,unresolved=end-i>1;
      for(const row of group.slice(i,end))ranking.push({row,position,
        positionEnd:position+end-i-1,unresolved});
      i=end;
    }
  }
  const table=ranking.map(({row,position,positionEnd,unresolved})=>[
    unresolved?position+'–'+positionEnd+'*':String(position),row.name,String(row.played),String(row.won),
    String(row.drawn),String(row.lost),String(row.goals),String(row.conceded),
    (row.difference>0?'+':'')+row.difference,String(row.points),String(row.discipline),
  ]);
  assert.deepEqual(snapshot.table, table);
  const zoneFor=p=>p<=12?'outside':p<=14?'playoff':'relegation';
  const zones=ranking.map(({position,positionEnd})=>
    zoneFor(position)===zoneFor(positionEnd)?zoneFor(position):'undetermined');
  assert.deepEqual(snapshot.zones,zones,'Sporting zones must respect all tied places');
  assert.equal(snapshot.ownZone,zones[ranking.findIndex(value=>value.row.id===clubId)]);
  assert.deepEqual(snapshot.own, calendar);
  assert.deepEqual(snapshot.form,calendar.slice(-5).map(row=>{
    const [mine,theirs]=row[2].split(' : ').map(Number);
    return mine>theirs?'В':mine===theirs?'Н':'П';
  }),'Dashboard form must match the last five archived club results');
  assert.deepEqual(snapshot.finalRound, finalRound);
  assert.equal(snapshot.tableBadges,16,
    'The standings must use all approved fictional club badges');
  assert.equal(snapshot.fixtureBadges,16,
    'Each final-round fixture must show both clubs');
  assert.equal(snapshot.report.options,OWN);
  const lastPrematch=lastOwn.source.prematch.fixture;
  const lastResult=lastOwn.result.report;
  assert.ok(snapshot.lastOwnScoreboard.includes(
    (ranking.some(row=>row.unresolved)?'Последний матч основного чемпионата вашего клуба · тур ':
      'Последний матч вашего клуба · тур ')+lastOwn.round),
    'Scoreboard must identify the most recently played own-club fixture');
  assert.ok(snapshot.lastOwnScoreboard.includes(
    clubs.get(lastPrematch.homeClubId).name));
  assert.ok(snapshot.lastOwnScoreboard.includes(
    clubs.get(lastPrematch.awayClubId).name));
  assert.ok(snapshot.lastOwnScoreboard.includes(
    lastResult.home.goals+' : '+lastResult.away.goals),
    'Scoreboard cannot show another club’s most recent league fixture');
  const expectedScore=[lastPrematch.homeClubId,lastPrematch.awayClubId].map(id=>
    clubs.get(id).name);
  assert.ok(snapshot.report.score.includes(expectedScore[0])&&
    snapshot.report.score.includes(expectedScore[1]));
  assert.ok(snapshot.report.score.includes(
    lastResult.home.goals+' : '+lastResult.away.goals));
  assert.deepEqual(snapshot.report.clubBadges,
    expectedScore.map(name=>'Эмблема: '+name),
    'Match centre must identify both clubs');
  assert.equal(snapshot.report.actorBadges.length,snapshot.report.events.length);
  assert.equal(snapshot.report.actorTeams.length,snapshot.report.events.length);
  assert.ok(snapshot.report.actorTeams.every(name=>expectedScore.includes(name)),
    'Every event actor must have an identifiable club');
  assert.ok(snapshot.report.actorBadges.every(label=>
    expectedScore.some(name=>label==='Эмблема: '+name)),
  'Every event actor must have an approved club badge');
  assert.deepEqual(snapshot.report.rows[0],[
    String(lastResult.home.shots),'Удары',String(lastResult.away.shots)]);
  assert.deepEqual(snapshot.report.rows[1],[
    String(lastResult.home.shotsOnTarget),'В створ',
    String(lastResult.away.shotsOnTarget)]);
  assert.deepEqual(snapshot.report.startingTactics,
    ['formation','mentality','pressing','tempo','compactness','defensiveLine','passingRisk']
      .map(key=>[key,String(lastOwn.source.prematch.homeTactics[key]),
        String(lastOwn.source.prematch.awayTactics[key])]),
    'Match report starting tactics must match the exact archived plans for both clubs');
  const players=new Map(initial.catalog.players.map(p=>[p.id,p.displayName]));
  for(const event of lastOwn.result.events){
    if(event.type==='source'&&event.source.type==='shot'&&
       event.source.outcome==='goal')
      assert.ok(snapshot.report.events.some(text=>
        text.includes(players.get(event.source.playerId))),
      'Scorer name missing from match timeline');
  }
  assert.deepEqual(snapshot.podium.map(({place,club,points})=>({place,club,points})),
    [1,2,3].map(place=>{
      const winner=ranking.find(value=>value.position===place&&!value.unresolved);
      return {place,club:winner?.row.id??null,points:winner?.row.points??null};
    }),'Final podium must follow the independently ranked archive');
  for(const slot of snapshot.podium){
    assert.ok(slot.text.includes(['Золото','Серебро','Бронза'][slot.place-1]));
    if(slot.club===null)assert.ok(slot.text.includes('Место не определено'));
    else{
      assert.ok(slot.text.includes(clubs.get(slot.club).name));
      assert.ok(slot.text.includes(slot.points+' очков'));
      assert.equal(slot.text.includes('Ваш клуб'),slot.club===clubId);
    }
  }
  const expectedExtraGroups=new Map();
  for(const item of ranking){
    if(!item.unresolved)continue;
    const group=expectedExtraGroups.get(item.position)??{
      position:item.position,positionEnd:item.positionEnd,clubIds:[],
    };
    group.clubIds.push(item.row.id);
    expectedExtraGroups.set(item.position,group);
  }
  assert.deepEqual(snapshot.extraGroups,[...expectedExtraGroups.values()],
    'All unresolved final tiers must identify exactly their actual participants');
  const leader=ranking[0];
  if(leader.unresolved){
    assert.equal(snapshot.championClub,null,'Unresolved final tie must not invent a champion');
    assert.ok(snapshot.title?.includes('Равенство лидеров'),
      'Unresolved final tie must be visible to every club');
  }else{
    assert.equal(snapshot.championClub,leader.row.id,
      'Final title must match the independently ranked archive');
    assert.ok(snapshot.title?.includes(leader.row.name));
    assert.ok(snapshot.title?.includes(leader.row.points+' очков'));
    if(leader.row.id===clubId){
      assert.ok(snapshot.title?.includes('чемпион'),'No resolved title celebration');
      assert.ok(snapshot.title?.includes('Кубок ваш!'));
    }else{
      assert.ok(snapshot.title?.includes('Чемпион «Лиги приколов»:'),
        'The winner must be visible even when the managed club loses');
      assert.ok(!snapshot.title?.includes('Кубок ваш!'));
    }
  }
}

export async function exercisePlayableSeason({ evaluate, reload, download, importArchive, browser, readMemoryEvidence }) {
  const run = (fn, ...args) => evaluate('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')');
  const state = () => run(seasonState);
  const pageStatus = () => evaluate('document.querySelector(".shell > .status")?.textContent.trim() ?? ""');
  const waitPage = (prefix, timeout, previousStatus) => waitFor(async () => {
    const status = await pageStatus();
    if (status.startsWith(prefix)) return status;
    if (status === previousStatus) return null;
    if (/^(Ошибка|Импорт .* отклонён|Полный экспорт не выполнен|Сохранение отклонено|Восстановление отклонено)/u.test(status))
      throw new Error(status);
    return null;
  }, prefix, timeout);
  const waitSeason = (predicate, label, timeout) => waitFor(async () => {
    const current = await state();
    if (current && /^(Не удалось|Не подтверждено|Запись не подтверждена|Матч пока невозможно|Автоматический расчёт не завершён:)/u.test(current.status))
      throw new Error('At revision ' + current.revision + ': ' + current.status);
    return current && predicate(current) ? current : null;
  }, label, timeout);

  async function click(label, scope = '.shell') {
    if(label==='Восстановить из браузера'&&await run(()=>document.querySelector('.shell').dataset.entryView==='menu'&&!document.querySelector('.shell').classList.contains('has-career'))){
      await click('Загрузить карьеру →');
      await waitFor(()=>run(()=>document.querySelector('.workspace-storage').open),'open save management from menu');
    }
    assert.equal(await run((name, region) => {
      const button = [...document.querySelectorAll(region + ' button')]
        .find(item => item.textContent.trim() === name);
      if (!button || button.disabled || button.closest('[hidden]')) return false;
      button.click();
      return true;
    }, label, scope), true, 'Unavailable button: ' + label);
  }
  async function selectClubView(section){
    assert.equal(await run(name=>{
      const link=document.querySelector('[aria-label="Управление клубом"] a[href="#club-'+name+'"]');
      if(!link)return false;
      if(link.getAttribute('aria-current')!=='location')link.click();
      return true;
    },section),true,'Missing club view '+section);
    await waitFor(()=>run(name=>{
      const panel=document.querySelector('.club-workspace');
      const view=document.getElementById('club-'+name);
      return panel?.dataset.clubView===name&&view&&!view.closest('[hidden]')&&
        view.getClientRects().length>0;
    },section),'visible club view '+section);
  }
  const seasonClick = async label=>{
    if(label!=='Начать или продолжить сезон')await selectClubView('match');
    return click(label,'.season-panel');
  };
  async function setValue(selector, value) {
    assert.equal(await run((query, next) => {
      const element = document.querySelector(query);
      if (!element || element.disabled) return false;
      const select = element instanceof HTMLSelectElement;
      const prototype = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, next);
      if (element.value !== next) return false;
      element.dispatchEvent(new Event(select ? 'change' : 'input', { bubbles: true }));
      return true;
    }, selector, value), true, 'Unavailable input: ' + selector);
  }
  async function openSeason(minimumRevision) {
    await seasonClick('Начать или продолжить сезон');
    return waitSeason(current => current.revision >= minimumRevision &&
      !current.automatic && !current.stopping &&
      /^(Сезон проверен|Теперь очередь вашего клуба|Сезон завершён)/u.test(current.status),
    'automatic opponents complete after loading revision ' + minimumRevision,
    COLD_REPLAY_TIMEOUT);
  }

  const started = Date.now();
  await waitPage('Создайте тренера, выберите клуб');
  assert.equal(await run(()=>document.querySelector('.entry-menu').getClientRects().length>0&&
    document.querySelector('.manager-setup').closest('[hidden]')!==null&&document.querySelector('.workspace-tabs').hidden),true,
    'First launch must show a real menu, not the manager form');
  await click('Загрузить карьеру →');
  await waitFor(()=>run(()=>document.querySelector('.shell').dataset.entryView==='saves'&&
    document.querySelector('.workspace-storage').open&&document.activeElement.id==='career-saved-select'), 'load career screen and focus');
  await click('Главное меню');
  await click('Новая игра →');
  await waitFor(()=>run(()=>!document.querySelector('.manager-setup').closest('[hidden]')),'manager creation step');
  const entryTheme=()=>run(()=>({theme:document.documentElement.dataset.footclubsimTheme,
    body:getComputedStyle(document.body).backgroundColor,
    panel:getComputedStyle(document.querySelector('.manager-setup')).backgroundColor,
    input:getComputedStyle(document.querySelector('#manager-name')).backgroundColor}));
  await setValue('#club-theme','dark');
  assert.deepEqual(await entryTheme(),{theme:'dark',body:'rgb(16, 25, 35)',panel:'rgb(28, 41, 56)',input:'rgb(27, 42, 57)'});
  await setValue('#club-theme','light');
  assert.deepEqual(await entryTheme(),{theme:'light',body:'rgb(231, 238, 244)',panel:'rgb(255, 255, 255)',input:'rgb(255, 255, 255)'});
  await setValue('#club-theme','dark');
  assert.equal(await run(()=>document.querySelector('.setup-club').hidden&&
    document.querySelector('.entry-stepbar [aria-current="step"]').textContent.includes('Тренер')),true,
    'Club selection must be a separate second step');
  assert.equal(await evaluate('document.querySelector(".masthead .edition").textContent.trim()'),
    'Игровая сборка · M2');
  assert.equal(await evaluate('document.querySelector(".entry-menu-actions").children.length'),2);
  assert.equal(await evaluate('document.querySelector("#club-select").disabled'), true);
  assert.deepEqual(await run(() => ({
    selected:document.querySelector('.workspace-tabs [aria-selected="true"]')?.textContent.trim(),
    seasonDisabled:document.querySelector('#workspace-season-tab')?.disabled,
    setupHidden:document.querySelector('#workspace-setup')?.hidden,
  })),{selected:'Тренер и клуб',seasonDisabled:true,setupHidden:false});
  await waitFor(()=>run(()=>{
    const cards=[...document.querySelectorAll('.manager-origin-grid .manager-origin')];
    return cards.length===3&&cards.every(card=>{
      const input=card.querySelector('input[name="manager-origin"]');
      const image=card.querySelector('img.manager-origin-art');
      return input&&image?.complete&&image.naturalWidth===640&&image.naturalHeight===800&&
        new URL(image.src).origin===location.origin&&image.getClientRects().length>0;
    });
  }),'all three local full-body manager illustrations loaded');
  assert.deepEqual(await run(()=>[...document.querySelectorAll('.manager-origin input')].map(input=>({
    origin:input.value,selected:input.checked,
    image:input.closest('label').querySelector('img').alt,
  }))),[
    {origin:'former-player',selected:true,image:''},
    {origin:'theorist',selected:false,image:''},
    {origin:'custom',selected:false,image:''},
  ],'manager art cards preserve canonical choices and decorative alt text');
  await setValue('#manager-name', managerName);
  const wizard = () => run(managerWizardSnapshot);
  const origin = async index => {
    assert.equal(await run(i => {
      const input = document.querySelectorAll('input[name="manager-origin"]')[i];
      if (!input) return false;
      input.closest('label').querySelector('img').click();
      return true;
    }, index), true);
    await waitFor(()=>run(i=>document.querySelectorAll('input[name="manager-origin"]')[i].checked,index),
      'illustration selects the canonical radio option');
    return waitFor(async () => {
      const current = await wizard();
      return current?.skills.length === 12 && current.skills.every(value =>
        Number.isInteger(value) && value >= 5 && value <= 15) &&
        current.skills.reduce((sum, value) => sum + value, 0) === 120 &&
        current.canPreview && current.biography.length === 0 ? current : null;
    }, 'valid 12-skill profile');
  };
  for (const index of [0, 1]) {
    const profile = await origin(index);
    assert.equal(profile.skills.reduce((sum, value) => sum + value, 0), 120);
    await click('Показать биографию');
    await waitFor(async () => (await wizard())?.biography.length === 3,
      'three biography events for origin ' + index);
    await click('Сгенерировать заново');
    const regenerated = await wizard();
    assert.deepEqual(regenerated.skills, profile.skills,
      'Biography regeneration changed preset manager skills');
    assert.equal(regenerated.biography.length, 3);
  }
  await origin(2);
  await setValue('#manager-skill-tacticalKnowledge', '15');
  await waitFor(async () => (await wizard())?.remaining === 'Снимите очков: 5',
    'custom skill over-budget feedback');
  assert.equal((await wizard()).canPreview, false, 'Over-budget profile accepted');
  await setValue('#manager-skill-mediaCommunication', '5');
  await waitFor(async () => (await wizard())?.remaining === 'Осталось распределить очков: 0',
    'custom skill exact-budget feedback');
  await click('Сбросить навыки');
  assert.deepEqual((await wizard()).skills, Array(12).fill(10), 'Reset does not restore 120 points');
  await setValue('#manager-skill-tacticalKnowledge', '15');
  await setValue('#manager-skill-mediaCommunication', '5');
  const custom = await waitFor(async () => {
    const current = await wizard();
    return current?.canPreview && current.remaining === 'Осталось распределить очков: 0' ?
      current : null;
  }, 'custom manager within 120-point budget');
  await click('Показать биографию');
  await waitFor(async () => (await wizard())?.biography.length === 3,
    'custom biography preview');
  await click('Сгенерировать заново');
  assert.deepEqual((await wizard()).skills, custom.skills,
    'Biography regeneration changed custom manager skills');
  await click('Подтвердить тренера');
  await waitFor(()=>run(()=>!document.querySelector('.setup-club').hidden&&
    document.querySelector('.entry-stepbar [aria-current="step"]').textContent.includes('Клуб')),'club selection step');
  assert.equal(await evaluate('document.querySelector("#pack-select").value'),'registered-league',
    'The complete personnel league is the default for new careers');
  if(!fullPersonnelSeason)await setValue('#pack-select',personnelSeason?'registered-two-clubs':'liga');
  await setValue('#club-select', clubId);
  await click('Создать стартовую карьеру');
  const careerId = await evaluate('document.querySelector("#career-saved-select").value');
  assert.match(careerId, /^lp-career-/u);
  // A created career opens the season; tab switching does not reload it.
  assert.match(await evaluate('document.querySelector(".season-heading .subtle").textContent'),
    /Лига приколов/u,'The selected fictional league must match the season heading');
  assert.equal(await evaluate('document.querySelector("#workspace-setup").hidden'),true);
  assert.equal(await evaluate('document.querySelector("#workspace-season").hidden'),false);
  await click('Тренер и клуб','.workspace-tabs');
  assert.equal(await evaluate('document.querySelector("#workspace-setup").hidden'),false);
  await click('Сезон','.workspace-tabs');
  assert.equal(await evaluate('document.querySelector("#workspace-season").hidden'),false);
  assert.equal(await run(() => {
    const storage=document.querySelector('.workspace-storage');
    storage.querySelector('summary').click();
    return storage.open;
  }),true,'Save/restore controls not accessible from season workspace');
  // Regression: launch directly after career creation without manual save.
  // The app must commit the initial snapshot, and must not replace it on retry.
  let current = await openSeason(0);
  assert.match(await evaluate('document.querySelector(".season-heading .subtle").textContent'),
    /Лига приколов/u,'Opening the season must preserve its league identity');
  assert.equal(await evaluate('document.querySelector("[data-discipline-policy]").dataset.disciplinePolicy'),'3',
    'New career must display the automatic discipline policy');
  await waitFor(() => run(id => [...document.querySelector('#career-saved-select').options]
    .some(option => option.value === id && option.textContent.includes('Лига приколов')),
  careerId), 'automatically saved career appears in stored selector');
  await click('Сохранить в браузере');
  await waitPage('Эта карьера уже сохранена в браузере. Данные не перезаписывались.');
  // Theme changes are presentation only, including after reload. Use
  // explicit selections rather than assuming a pristine browser preference.
  await setValue('#club-theme','dark');
  const themeSnapshot=()=>run(()=>{
    const panel=document.querySelector('.club-workspace');
    const style=getComputedStyle(panel);
    const select=getComputedStyle(document.querySelector('#season-calendar-round'));
    return {selected:document.querySelector('#club-theme').value,
      scheme:style.colorScheme,background:style.backgroundColor,
      text:style.color,inputBackground:select.backgroundColor,
      rootTheme:document.documentElement.dataset.footclubsimTheme,
      rootBackground:getComputedStyle(document.documentElement).backgroundColor,
      inputText:select.color,bodyBackground:getComputedStyle(document.body).backgroundColor,
      storageBackground:getComputedStyle(document.querySelector('.workspace-storage')).backgroundColor,
      storageInput:getComputedStyle(document.querySelector('#career-saved-select')).backgroundColor};
  });
  const darkTheme=await themeSnapshot();
  assert.equal(darkTheme.scheme,'dark');
  assert.equal(darkTheme.inputBackground,'rgb(27, 42, 57)',
    'Legacy select styling must not override the dark palette');
  assert.equal(darkTheme.inputText,darkTheme.text);
  assert.equal(darkTheme.rootTheme,'dark');
  assert.equal(darkTheme.rootBackground,'rgb(16, 25, 35)');
  assert.equal(darkTheme.bodyBackground,'rgb(16, 25, 35)');
  assert.equal(darkTheme.storageBackground,'rgb(28, 41, 56)');
  assert.equal(darkTheme.storageInput,'rgb(27, 42, 57)');
  await setValue('#club-theme','light');
  await waitFor(async()=>(await themeSnapshot()).scheme==='light','light game theme');
  const lightTheme=await themeSnapshot();
  assert.notEqual(lightTheme.background,darkTheme.background);
  assert.notEqual(lightTheme.text,darkTheme.text);
  assert.equal(lightTheme.inputBackground,'rgb(255, 255, 255)');
  assert.equal(lightTheme.inputText,lightTheme.text);
  assert.equal(lightTheme.rootTheme,'light');
  assert.equal(lightTheme.rootBackground,'rgb(231, 238, 244)');
  assert.equal(lightTheme.bodyBackground,'rgb(231, 238, 244)');
  assert.notEqual(lightTheme.storageBackground,darkTheme.storageBackground);
  assert.notEqual(lightTheme.storageInput,darkTheme.storageInput);
  await click('Тренер и клуб','.workspace-tabs');
  assert.equal(await run(()=>document.documentElement.dataset.footclubsimTheme),'light',
    'Setup must share the selected season theme');
  await click('Сезон','.workspace-tabs');
  assert.deepEqual(await themeSnapshot(),lightTheme,'Returning to season must restore the whole theme');
  assert.equal((await state()).revision,current.revision,'Theme changed the journal');
  const navState=await run(()=>{
    const nav=document.querySelector('[aria-label="Управление клубом"]');
    const links=[...nav.querySelectorAll('a')];
    return {labels:links.map(link=>link.textContent.trim()),
      targets:links.every(link=>document.getElementById(link.getAttribute('href').slice(1))),
      active:nav.querySelector('[aria-current="location"]').textContent.trim()};
  });
  assert.deepEqual(navState,{labels:['Главная','Состав','Тактика и матч','Персонал',
    'Календарь клуба','Турниры'],targets:true,active:'Главная'});
  await selectClubView('squad');
  assert.equal(await run(()=>document.querySelector('#club-squad').open&&
    document.activeElement.id==='club-squad'),true,'Squad navigation must open and focus the real roster');
  assert.equal(await run(()=>document.querySelector('#club-home').hidden&&
    document.querySelector('#club-match').hidden),true,'Separate views must hide unrelated screens');
  const participationSnapshot=()=>run(()=>[...document.querySelectorAll('.season-squad tbody tr[data-roster-player-id]')]
    .map(row=>({id:row.dataset.rosterPlayerId,
      appearances:Number(row.dataset.seasonAppearances),
      starts:Number(row.dataset.seasonStarts),seconds:Number(row.dataset.seasonSeconds)})));
  const openingParticipation=await participationSnapshot();
  assert.equal(openingParticipation.length,rosterSize);
  if(personnelSeason){
    const summary=await evaluate('document.querySelector("[data-club-registration]").textContent');
    assert.match(summary,/3А 23\/25.*3Б 3\/30/u);
    assert.match(summary,/3С 0\/50/u);
    assert.match(summary,/вратари 3А\/3Б 4 \(минимум 2\)/u);
    assert.match(summary,/аренды из клубов лиги 0\/2/u);
    const allRegistered=await run(()=>[...document.querySelectorAll('.season-squad [data-roster-player-id]')]
      .map(row=>({id:row.dataset.rosterPlayerId,list:row.dataset.rosterList,
        training:row.dataset.rosterTraining,age:Number(row.dataset.rosterAge),
        nationality:row.dataset.rosterNationality})));
    assert.equal(allRegistered.length,26);
    assert.equal(allRegistered.filter(row=>row.list==='3B').length,3);
    assert.ok(allRegistered.every(row=>Number.isInteger(row.age)&&row.nationality));
    for(const filter of ['3B','3A','club','association','homegrown']){
      const expected=allRegistered.filter(row=>filter==='homegrown'?row.training!=='none':
        filter==='club'||filter==='association'?row.training===filter:row.list===filter).map(row=>row.id);
      assert.ok(expected.length>0&&expected.length<26);
      await setValue('#season-roster-registration',filter);
      await waitFor(async()=>JSON.stringify(await run(()=>[...document.querySelectorAll('.season-squad [data-roster-player-id]')]
        .map(row=>row.dataset.rosterPlayerId)))===JSON.stringify(expected),'registration filter '+filter);
    }
    await setValue('#season-roster-registration','all');
    await waitFor(async()=>(await participationSnapshot()).length===26,'registration filter reset');
    if(fullPersonnelSeason){
      const period=await run(()=>{const row=document.querySelector('[data-registration-period]');
        return {state:row.dataset.registrationPeriod,date:row.dataset.registrationDate};});
      assert.equal(period.state,'summer');
      assert.ok(period.date>='2026-07-24'&&period.date<='2026-09-10');
    }else assert.equal(await evaluate('document.querySelector("[data-registration-period]")'),null);
  }else assert.equal(await evaluate('document.querySelector("#season-roster-registration")'),null);
  assert.ok(openingParticipation.every(row=>row.appearances===0&&row.starts===0&&row.seconds===0),
    'No season participation before any committed match');
  const inspectedPlayer=await run(()=>{
    const row=document.querySelector('.season-squad tbody tr[data-roster-player-id]');
    const button=row.querySelector('.season-player-link');
    button.click();
    return {id:row.dataset.rosterPlayerId,name:button.textContent.trim()};
  });
  const inspectedProfile=await waitFor(()=>run(()=>{
    const panel=document.querySelector('#season-player-profile');
    if(!panel||document.activeElement.id!=='season-player-profile-title')return null;
    return {id:panel.dataset.playerProfileId,
      name:panel.querySelector('h3').textContent.trim(),
      attributes:Object.fromEntries([...panel.querySelectorAll('[data-player-attribute]')]
        .map(cell=>[cell.dataset.playerAttribute,Number(cell.textContent)])),
      count:panel.querySelectorAll('[data-player-attribute]').length,
      expanded:document.querySelectorAll('.season-player-link[aria-expanded="true"]').length};
  }),'player profile and keyboard focus');
  assert.equal(inspectedProfile.id,inspectedPlayer.id);
  assert.equal(inspectedProfile.name,inspectedPlayer.name);
  assert.equal(inspectedProfile.count,33);
  assert.equal(Object.keys(inspectedProfile.attributes).length,33);
  assert.ok(Object.values(inspectedProfile.attributes).every(value=>Number.isInteger(value)&&value>=1&&value<=100));
  assert.equal(inspectedProfile.expanded,1);
  await click('Закрыть карточку','#season-player-profile');
  await waitFor(()=>run(id=>!document.querySelector('#season-player-profile')&&
    document.activeElement.closest('tr')?.dataset.rosterPlayerId===id,inspectedPlayer.id),'profile closed and focus restored');
  assert.equal((await state()).revision,current.revision,'Player inspection must not advance career');
  await selectClubView('calendar');
  assert.equal(await run(()=>document.querySelector('#club-calendar').open&&
    document.querySelector('#club-squad').hidden&&document.activeElement.id==='club-calendar'),true);
  const readOwnDates=()=>run(()=>[...document.querySelectorAll('.season-own-calendar time[data-fictional-fixture-id]')]
    .map(row=>({id:row.dataset.fictionalFixtureId,kickoff:row.dateTime})));
  const openingDates=await readOwnDates();
  assert.equal(openingDates.length,fullPersonnelSeason?OWN:0);
  assert.equal(await evaluate('document.querySelectorAll("[data-calendar-report-id]").length'),0,
    'Unplayed fixtures must not offer a report');
  await selectClubView('league');
  if(personnelSeason)assert.match(await evaluate('document.querySelector("#club-league h3").textContent'),/Лига приколов/u);
  assert.equal(await evaluate('document.querySelectorAll("[data-season-podium]").length'),0,
    'No medals before the final table');
  assert.equal(await evaluate('document.querySelectorAll("[data-extra-competition]").length'),0,
    'No extra competition before the final table');
  const startingRanks=await run(()=>[...document.querySelectorAll('.season-columns .season-table tbody tr')]
    .map(row=>({id:row.dataset.standingClub,prior:row.dataset.previousSeasonPosition,
      place:row.cells[0].textContent.trim()})));
  assert.equal(startingRanks.length,16);
  if(fullPersonnelSeason){
    const originalOrder=['lp-nadir','lp-zelenober','lp-ogkm','lp-vagon','lp-patriciy',
      'lp-statika-m1','lp-izumrud','lp-spadov','lp-pacifica','lp-uprek',
      'lp-statika-m2','lp-nizon','lp-korni-zapretov','lp-orendorf',
      'lp-ognetushitel','lp-chuzhbina'];
    assert.deepEqual(startingRanks,originalOrder.map((id,i)=>({
      id,prior:String(i+1),place:String(i+1)})));
  }else assert.ok(startingRanks.every(row=>row.prior===undefined&&row.place==='1–16*'));
  assert.equal(await run(()=>document.querySelector('#club-league').getClientRects().length>0&&
    document.querySelector('#club-calendar').closest('[hidden]')!==null),true);
  await selectClubView('home');
  assert.equal(await run(()=>document.activeElement.id==='club-home'),true);
  await run(()=>document.querySelector('.club-continue button').click());
  await waitFor(()=>run(()=>document.activeElement.id==='club-match'&&
    document.querySelector('#club-home').hidden),'Continue reaches preparation');
  assert.equal((await state()).revision,current.revision,'Workspace navigation advanced the journal');
  assert.equal(await evaluate('document.querySelectorAll(".club-form-token").length'),0);
  assert.equal(await evaluate('document.querySelector(".club-inbox").textContent.includes("Бюджет")'),false);

  const staffState=()=>run((personnel)=>{
    const lineup=document.querySelector('#staff-lineup');
    const tactics=document.querySelector('#staff-tactics');
    return {lineup:lineup.value,tactics:tactics.value,
      revision:Number(lineup.closest('details').dataset.assignmentRevision),
      coach:[...lineup.options].find(option=>personnel?option.value==='lp-person-0089':option.value.endsWith('-coach')).value,
      analyst:[...tactics.options].find(option=>personnel?option.value==='lp-person-0090':option.value.endsWith('-analyst')).value};
  },personnelSeason);
  const openStaff=async()=>{
    await selectClubView('staff');
    return run(()=>{
      const details=document.querySelector('#staff-lineup').closest('details');
      if(!details.open)details.querySelector('summary').click();
      return details.open;
    });
  };
  const assignStaff=async(area,value)=>{
    assert.equal(await openStaff(),true);
    const before=await staffState();
    await setValue('#staff-'+area,value);
    await waitFor(async()=>{
      const next=await staffState();
      return next.revision===before.revision+1&&next[area]===value&&
        (await state()).status.startsWith('Обязанности сохранены.');
    },'staff assignment durably saved');
  };
  await selectClubView('staff');
  assert.equal(await run(()=>document.querySelector('#club-staff').open&&
    document.activeElement.id==='club-staff'&&document.querySelector('#club-match').hidden),true,
    'Personnel navigation must reach actual assignments');
  assert.match(await evaluate('document.querySelector("#club-staff").textContent'),
    /Пока недоступны: тренировки, развитие игроков/u);
  assert.equal(await evaluate('document.querySelectorAll("#club-staff select").length'),2,
    'Unavailable responsibilities must not appear assignable');
  const initialStaff=await staffState();
  assert.equal(initialStaff.lineup,'');
  assert.equal(initialStaff.tactics,'');
  assert.equal(initialStaff.revision,0);
  await assignStaff('lineup',initialStaff.coach);
  await assignStaff('tactics',initialStaff.analyst);
  await seasonClick('Настроить стартовый состав');
  assert.equal(await run(()=>[...document.querySelectorAll('.season-xi-grid input')]
    .every(input=>input.disabled)),true);
  assert.equal(await evaluate('document.querySelector("#season-formation").disabled'),true);
  await seasonClick('Проверить решение штаба');
  const staffDecision=await run(()=>{
    const decision=document.querySelector('[aria-label="Решение штаба перед матчем"] details');
    return {starters:decision.dataset.staffStarters,tactics:decision.dataset.staffTactics};
  });
  assert.equal(JSON.parse(staffDecision.starters).length,11);
  assert.equal(await evaluate('document.querySelector(".season-preview")===null'),true,
    'Staff review must not expose future match result');
  await seasonClick('Рассчитать матч');
  await waitSeason(v=>v.status.startsWith('Результат рассчитан'),'delegated match preview');
  assert.deepEqual(await run(()=>{
    const decision=document.querySelector('.season-preview details[data-staff-starters]');
    return {starters:decision.dataset.staffStarters,tactics:decision.dataset.staffTactics};
  }),staffDecision,'Reviewed staff decision must match actual calculation');
  assert.match(await evaluate('document.querySelector(".season-preview details summary").textContent'),
    /Решения штаба/u);
  assert.equal(await evaluate('document.querySelector("#staff-lineup").disabled'),true);
  await seasonClick('Отменить');
  assert.equal((await state()).revision,0,'Preview must not commit a fixture');
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await waitFor(()=>run(id=>[...document.querySelector('#career-saved-select').options]
    .some(option=>option.value===id),careerId),'staff-configured career after reload');
  await setValue('#career-saved-select',careerId);
  await click('Восстановить из браузера');
  await waitPage('Стартовая карьера восстановлена');
  current=await openSeason(0);
  assert.deepEqual(await staffState(),{...initialStaff,
    revision:2,lineup:initialStaff.coach,tactics:initialStaff.analyst});
  await assignStaff('lineup','');
  await assignStaff('tactics','');
  await seasonClick('Настроить стартовый состав');
  const matchdayCounts=()=>run(()=>{
    const panel=document.querySelector('.matchday-check');
    const selected=[...document.querySelectorAll('.season-xi-grid label')]
      .filter(row=>row.querySelector('input').checked);
    const bench=document.querySelector('[data-matchday-bench]');
    const gk=selected.filter(row=>row.textContent.includes(' · GK'));
    return {valid:panel.dataset.matchdayValid,
      starters:Number(panel.querySelector('[data-xi-count]').dataset.xiCount),
      goalkeepers:Number(panel.querySelector('[data-xi-goalkeepers]').dataset.xiGoalkeepers),
      foreigners:Number(panel.querySelector('[data-xi-foreigners]').dataset.xiForeigners),
      bench:Number(panel.querySelector('[data-xi-bench-count]').dataset.xiBenchCount),
      actualStarters:selected.length,actualGoalkeepers:gk.length,
      actualForeigners:selected.filter(row=>row.querySelector('[data-foreign-player]')).length,
      actualBench:JSON.parse(bench.dataset.matchdayBench).length,
      error:panel.querySelector('[role="alert"]')?.textContent??'',
      calculateDisabled:[...document.querySelectorAll('.season-panel button')]
        .find(button=>button.textContent.trim()==='Рассчитать матч').disabled};
  });
  const original=await matchdayCounts();
  assert.equal(original.valid,'true');
  assert.equal(original.starters,11);
  assert.equal(original.goalkeepers,1);
  assert.equal(original.starters,original.actualStarters);
  assert.equal(original.goalkeepers,original.actualGoalkeepers);
  assert.equal(original.foreigners,original.actualForeigners);
  assert.equal(original.bench,original.actualBench);
  assert.equal(original.calculateDisabled,false);
  const foreignRoster=await run(()=>[...document.querySelectorAll('.season-squad tbody tr[data-roster-status]')]
    .filter(row=>row.cells[3]?.textContent.trim()==='Да')
    .map(row=>row.dataset.rosterPlayerId).sort());
  assert.equal(foreignRoster.length,foreignCount,'Known foreign-player census of the selected roster');
  assert.ok(foreignRoster.every(id=>typeof id==='string'&&id.length>0),'Roster rows must identify players independently of caution policy');
  assert.equal(new Set(foreignRoster).size,foreignCount,'Foreign-player roster IDs must be unique');
  await setValue('#season-xi-filter','foreign');
  const foreignXI=await waitFor(()=>run(count=>{
    const rows=[...document.querySelectorAll('.season-xi-grid label')];
    return rows.length===count&&rows.every(row=>row.querySelector('[data-foreign-player]'))?
      rows.map(row=>row.querySelector('input').value).sort():null;
  },foreignCount),'nonempty foreign-player filter');
  assert.deepEqual(foreignXI,foreignRoster,'Foreign filter agrees with roster eligibility status');
  await setValue('#season-xi-filter','all');
  await waitFor(()=>run(count=>document.querySelectorAll('.season-xi-grid label').length===count,rosterSize),
    'complete registered matchday pool after clearing foreign filter');
  const goalkeeper=await run(()=>{
    const row=[...document.querySelectorAll('.season-xi-grid label')]
      .find(row=>row.querySelector('input').checked&&row.textContent.includes(' · GK'));
    const input=row.querySelector('input'); const id=input.value; input.click(); return id;
  });
  const invalid=await waitFor(async()=>{
    const counts=await matchdayCounts();
    return counts.starters===10&&counts.goalkeepers===0?counts:null;
  },'live incomplete XI feedback');
  assert.equal(invalid.valid,'false');
  assert.equal(invalid.calculateDisabled,true);
  assert.match(invalid.error,/ровно 11/u);
  assert.match(invalid.error,/ровно один вратарь/u);
  assert.equal(await run(id=>{
    const input=[...document.querySelectorAll('.season-xi-grid input')].find(input=>input.value===id);
    if(!input||input.disabled)return false;input.click();return true;
  },goalkeeper),true);
  await waitFor(async()=>(await matchdayCounts()).valid==='true','restored legal XI');
  assert.deepEqual(await matchdayCounts(),original);
  assert.equal((await state()).revision,current.revision,'Matchday feedback must not advance career');
  await seasonClick('Вернуть автосостав');
  const availabilitySnapshot = () => run(() => {
    const table=document.querySelector('.season-squad');
    const rows=[...table.querySelectorAll('tbody tr[data-roster-status]')];
    return {total:rows.length,
      clear:rows.filter(row=>row.dataset.rosterStatus==='clear').length,
      blocked:rows.filter(row=>row.dataset.rosterStatus==='blocked').length,
      unknown:rows.filter(row=>row.dataset.rosterStatus==='unknown').length,
      cautions:rows.flatMap(row=>[...row.querySelectorAll('[data-caution-player-id]')].map(cell=>
        [cell.dataset.cautionPlayerId,Number(cell.dataset.countedCautions)])),
      risk:rows.filter(row=>row.querySelector('[data-cautions-until-ban="1"]')).length,
      riskAvailable:Boolean(document.querySelector('#season-roster-availability option[value="caution-risk"]')),
      reasons:rows.filter(row=>row.dataset.rosterStatus==='blocked').every(row=>
        row.querySelectorAll('.season-roster-holds li').length>0),
      summary:document.querySelector('.season-availability-summary').textContent.trim(),
      dashboardUnavailable:document.querySelector('.club-inbox [data-unavailable]')?.dataset.unavailable??null};
  });
  const checkAvailability = async () => {
    await selectClubView('squad');
    const all=await availabilitySnapshot();
    assert.equal(all.total,rosterSize,'Complete registered squad must remain visible');
    assert.equal(all.unknown,0,'Current journal availability must be known');
    assert.equal(all.clear+all.blocked,all.total);
    assert.ok(all.reasons,'Every blocked player must explain the restriction');
    assert.ok(all.summary.includes('Не смогут сыграть: '+all.blocked+'.'));
    assert.equal(all.dashboardUnavailable,String(all.blocked),
      'Dashboard and roster must share the same verified availability');
    await setValue('#season-roster-availability','blocked');
    const blocked=await availabilitySnapshot();
    assert.equal(blocked.total,all.blocked,'Blocked-only filter');
    assert.equal(blocked.clear,0);
    await setValue('#season-roster-availability','clear');
    const clear=await availabilitySnapshot();
    assert.equal(clear.total,all.clear,'Unrestricted-only filter');
    assert.equal(clear.blocked,0);
    if(all.riskAvailable){
      assert.equal(all.cautions.length,all.total);
      await setValue('#season-roster-availability','caution-risk');
      const risky=await availabilitySnapshot();
      assert.equal(risky.total,all.risk,'Fourth-warning risk filter');
      assert.equal(risky.risk,risky.total);
    }
    await setValue('#season-roster-availability','all');
    return all;
  };
  assert.equal((await checkAvailability()).blocked,0,
    'Unplayed club has no active holds');
  let pausedAt = null;
  let tacticalFixture = false;
  let rememberedVerified=false;
  let expectedPreparationXI=null;
  let expectedAdvicePlan=null;
  let expectedPauseAdvice=null;
  let expectedBench=null;
  const opponentHistoryObservations=[];

  while (current.revision < TOTAL) {
    const before = current;
    assert.equal(before.automatic,false,
      'Opponent fixture remains exposed for manual action');
    {
      const useHalfTime = before.ownNext && !tacticalFixture;
      const useInteractivePauses=before.ownNext && before.own===1;
      const shouldPause=pausedAt===null && before.revision>=80 && before.revision<200;

      if(before.ownNext&&(before.own===0||before.own===5)){
        await selectClubView('match');
        const observation=await run(()=>{
          const panel=document.querySelector('[data-opponent-history]');
          const scorers=document.querySelector('[data-opponent-scorers]');
          const squad=document.querySelector('[data-opponent-squad]');
          if(!panel||!scorers||!squad||scorers.dataset.opponentScorers!==panel.dataset.opponentHistory||
              squad.dataset.opponentSquad!==panel.dataset.opponentHistory)return null;
          panel.closest('details').open=true;
          squad.querySelector('details').open=true;
          return {clubId:panel.dataset.opponentHistory,
            squad:[...squad.querySelectorAll('[data-opponent-player-id]')].map(row=>({
              id:row.dataset.opponentPlayerId,name:row.cells[0].textContent.trim(),
              position:row.dataset.opponentPlayerPosition,foreign:row.dataset.opponentPlayerForeign==='true',
              status:row.dataset.opponentPlayerStatus,age:row.dataset.opponentPlayerAge===undefined?null:Number(row.dataset.opponentPlayerAge),
              goals:row.dataset.opponentPlayerGoals===undefined?null:Number(row.dataset.opponentPlayerGoals),
              skills:Object.fromEntries([...row.querySelectorAll('[data-opponent-skill]')].map(cell=>
                [cell.dataset.opponentSkill,Number(cell.textContent)])),
            })),
            scorers:[...scorers.querySelectorAll('[data-opponent-scorer-id]')].map(row=>({
              playerId:row.dataset.opponentScorerId,
              status:row.dataset.opponentScorerStatus,
              name:row.cells[0].textContent.trim(),goals:Number(row.cells[1].textContent),
              penaltyGoals:Number(row.cells[2].textContent),
            })),
            rows:[...panel.querySelectorAll('[data-opponent-history-fixture]')].map(row=>({
              fixtureId:row.dataset.opponentHistoryFixture,
              cells:[...row.cells].map(cell=>cell.textContent.trim()),
            }))};
        });
        assert.ok(observation,'Opponent history must be available before own match');
        assert.ok(observation.rows.length<=5);
        assert.ok(observation.scorers.length<=5);
        assert.ok(observation.scorers.every(row=>row.status==='clear'||row.status==='blocked'));
        assert.ok(observation.squad.length>=23);
        assert.ok(observation.squad.every(row=>row.status==='clear'||row.status==='blocked'));
        if(fullPersonnelSeason)assert.ok(observation.squad.every(row=>Number.isInteger(row.age)));
        await setValue('#opponent-roster-filter','keepers');
        await waitFor(()=>run(()=>{
          const rows=[...document.querySelectorAll('[data-opponent-player-id]')];
          return rows.length>=2&&rows.every(row=>row.dataset.opponentPlayerPosition==='GK');
        }),'opponent goalkeeper filter');
        await setValue('#opponent-roster-filter','all');
        await waitFor(()=>run(n=>document.querySelectorAll('[data-opponent-player-id]').length===n,
          observation.squad.length),'restore complete opponent squad');
        if(before.own===5)assert.ok(observation.rows.length>0,'Established opponent history');
        opponentHistoryObservations.push({...observation,revision:before.revision});
        assert.equal((await state()).revision,before.revision,'Scouting must not advance career');
      }
      if(before.own===1){
        await click('Тренер и клуб','.workspace-tabs');
        assert.equal(await evaluate('document.querySelector("#workspace-season").hidden'),true);
        await click('Сезон','.workspace-tabs');
        assert.equal((await state()).revision,before.revision,
          'Switching workspace remounted or reset the running season');
      }
      if(before.own===2){
        await assignStaff('lineup',initialStaff.coach);
        await seasonClick('Настроить стартовый состав');
        assert.equal(await run(()=>[...document.querySelectorAll('.season-xi-grid input')]
          .every(input=>input.disabled)),true);
        assert.equal(await evaluate('document.querySelector("#season-formation").disabled'),false);
      }else if(before.own===3){
        await assignStaff('lineup','');
        await seasonClick('Настроить стартовый состав');
        const cautionAgreement=await run(()=>{
          const roster=new Map([...document.querySelectorAll('.season-squad [data-caution-player-id]')].map(cell=>
            [cell.dataset.cautionPlayerId,cell.dataset.cautionsUntilBan]));
          const rows=[...document.querySelectorAll('.season-xi-grid label')];
          return rows.length>0&&rows.every(row=>{
            const id=row.querySelector('input').value;
            const count=row.querySelector('[data-xi-cautions-until-ban]');
            return count&&roster.has(id)&&count.dataset.xiCautionsUntilBan===roster.get(id);
          });
        });
        assert.equal(cautionAgreement,true,'XI decision and roster must show the same verified caution risk');
        const advised=await run(()=>{
          const card=document.querySelector('[aria-label="Тактический совет"]');
          return {plan:JSON.parse(card.dataset.advicePlan),
            text:card.textContent,
            starters:[...document.querySelectorAll('.season-xi-grid input:checked')]
              .map(input=>input.value).sort()};
        });
        assert.match(advised.text,/мышление 15\/20/u);
        await seasonClick('Применить тактический совет');
        const applied=await run(()=>({
          formation:document.querySelector('#season-formation').value,
          mentality:Number(document.querySelector('.season-tactics-grid select').value),
          pressing:Number(document.querySelector('#season-pressing').value),
          tempo:Number(document.querySelector('#season-tempo').value),
          starters:[...document.querySelectorAll('.season-xi-grid input:checked')]
            .map(input=>input.value).sort(),
        }));
        assert.deepEqual(applied,{formation:advised.plan.formation,
          mentality:advised.plan.mentality,pressing:advised.plan.pressing,
          tempo:advised.plan.tempo,starters:advised.starters});
        assert.equal((await state()).revision,before.revision,
          'Advice must not commit a fixture');
        expectedAdvicePlan=advised.plan;
        await selectClubView('squad');
        await selectClubView('match');
        assert.deepEqual(await run(()=>({
          formation:document.querySelector('#season-formation').value,
          starters:[...document.querySelectorAll('.season-xi-grid input:checked')].map(input=>input.value).sort(),
        })),{formation:advised.plan.formation,starters:advised.starters},'Screen navigation must retain uncommitted choices');
        const omitted=await run(()=>{
          const field=document.querySelector('[data-matchday-bench]');
          const before=JSON.parse(field.dataset.matchdayBench);
          const box=field.querySelector('input:checked');
          if(!box||box.disabled)return null;
          const id=box.value;box.click();
          return {id,before};
        });
        assert.ok(omitted,'Manager must be able to omit a substitute');
        await waitFor(()=>run(({id,before})=>{
          const current=JSON.parse(document.querySelector('[data-matchday-bench]').dataset.matchdayBench);
          return current.length===before.length-1&&!current.includes(id);
        },omitted),'explicit matchday bench');
        expectedBench=omitted.before.filter(id=>id!==omitted.id);
      }else if(before.own===4){
        await seasonClick('Настроить стартовый состав');
        const remembered=await run(()=>({
          formation:document.querySelector('#season-formation').value,
          mentality:Number(document.querySelector('.season-tactics-grid select').value),
          pressing:Number(document.querySelector('#season-pressing').value),
          tempo:Number(document.querySelector('#season-tempo').value),
        }));
        const {formation,mentality,pressing,tempo}=expectedAdvicePlan;
        assert.deepEqual(remembered,{formation,mentality,pressing,tempo},
          'Applied advice must become the next match preferences');
      }
      if (useHalfTime) {
        await seasonClick('Настроить стартовый состав');
        await setValue('.season-tactics-grid select', '1');
        await setValue('#season-formation','4-4-2');
        await setValue('.season-tactics-grid label:nth-child(3) input','73');
        await setValue('.season-tactics-grid label:nth-child(4) input','84');
        assert.equal(await evaluate(
          "document.querySelectorAll('.season-formation-line').length"),4,
        'Selected 4-4-2 is not displayed on pitch');
        await seasonClick('Подобрать XI под схему');
        const suggested=await run(()=>({
          selected:document.querySelectorAll(
            '.season-xi-grid input:checked').length,
          fit:document.querySelector(
            '.season-xi-advice [aria-live=polite]')?.textContent??'',
        }));
        assert.equal(suggested.selected,11,
          'Formation adviser must choose eleven eligible players');
        assert.match(suggested.fit,/Совпадение линий с амплуа: \d+%/,
          'Formation adviser must show v2 role fit');
        await seasonClick('Настроить замену');
        assert.ok(await evaluate('document.querySelector("#season-sub-out")!==null'),
          'Substitution preparation must open');
        await setValue('#season-pressing','60');
        await waitFor(()=>evaluate('document.querySelector("#season-sub-out")===null'),
          'Changed pressing must invalidate prepared substitution');
        await setValue('#season-pressing','73');
        await seasonClick('Настроить замену');
        await run(()=>document.querySelector('#season-plan-coaching').click());
        await waitFor(()=>evaluate('document.querySelector("#season-sub-out")===null'),
          'Changed coaching orders must invalidate prepared substitution');
        await run(()=>document.querySelector('#season-plan-coaching').click());
        assert.equal((await state()).revision,before.revision,
          'Changing a prepared substitution must not advance career');
        await seasonClick('Настроить замену');
        assert.equal(await run(() => {
          const out = document.querySelector('#season-sub-out');
          const incoming = document.querySelector('#season-sub-in');
          return Boolean(out?.value && incoming?.value && out.value !== incoming.value);
        }), true, 'No eligible halftime substitution pair');
        await seasonClick('Рассчитать с заменой');
        tacticalFixture = true;
      } else {
        if(!rememberedVerified && before.own===1){
          await seasonClick('Настроить стартовый состав');
          const restored=await run(()=>({
            formation:document.querySelector('#season-formation')?.value,
            pressing:document.querySelector(
              '.season-tactics-grid label:nth-child(3) input')?.value,
            tempo:document.querySelector(
              '.season-tactics-grid label:nth-child(4) input')?.value,
            starters:document.querySelectorAll('.season-xi-grid input:checked').length,
          }));
          assert.deepEqual(restored,{
            formation:'4-4-2',pressing:'73',tempo:'84',starters:11,
          },'Previous match preferences not restored');
          await seasonClick('Подобрать с учётом готовности');
          const prepared=await run(()=>({
            starters:document.querySelectorAll('.season-xi-grid input:checked').length,
            formation:document.querySelector('#season-formation')?.value,
            pressing:document.querySelector('.season-tactics-grid label:nth-child(3) input')?.value,
            tempo:document.querySelector('.season-tactics-grid label:nth-child(4) input')?.value,
          }));
          assert.deepEqual(prepared,restored,
            'Preparation advice must not modify formation or tactical settings');
          assert.match((await state()).status,/Учтена готовность игроков и навык подготовки 10\/20/u);
          expectedPreparationXI=await run(()=>[...document.querySelectorAll(
            '.season-xi-grid input:checked')].map(input=>input.value).sort());
          assert.equal(new Set(expectedPreparationXI).size,11);
          rememberedVerified=true;
        }
        if(useInteractivePauses){
          await seasonClick('Играть до паузы');
          await waitSeason(value=>value.status.startsWith(
            'Матч рассчитан до выбранной паузы'),'first live pause');
          assert.equal(await run(()=>document.querySelector(
            'section[aria-label="Пауза матча"] h3')?.textContent.trim()),
          'Пауза · 45′');
          // Crash/reload during an uncommitted match must restore its
          // exact verified past, with no duplicate fixture CAS.
          await reload();
          await waitPage('Создайте тренера, выберите клуб');
          await waitFor(()=>run(id=>[...document.querySelector(
            '#career-saved-select').options].some(opt=>opt.value===id),
          careerId),'selected career after mid-match reload');
          await setValue('#career-saved-select',careerId);
          await click('Восстановить из браузера');
          await waitPage('Стартовая карьера восстановлена');
          assert.equal(await evaluate('document.querySelector("#club-theme").value'),'light',
            'Visual preference should survive mid-match browser reload');
          await seasonClick('Начать или продолжить сезон');
          await waitSeason(value=>value.revision===before.revision&&
            value.status.startsWith('Восстановлена пауза матча'),
          'same source-verified in-match checkpoint restored',
          COLD_REPLAY_TIMEOUT);
          assert.equal(await run(()=>document.querySelector(
            'section[aria-label="Пауза матча"] h3')?.textContent.trim()),
          'Пауза · 45′');
          const orderBudget=()=>run(()=>document.querySelector('[aria-label="Остаток указаний на матч"]')?.textContent.trim());
          assert.equal(await orderBudget(),'Осталось командных и индивидуальных указаний: 8 из 8.');
          const enableCoach=async()=>{
            const enabled=await run(()=>{
              const input=document.querySelector(
                'section[aria-label="Пауза матча"] fieldset input[type=checkbox]');
              if(!input||input.checked)return false;
              input.click();
              return true;
            });
            assert.ok(enabled,'Tactical controls cannot be enabled at a pause');
          };
          await enableCoach();
          await setValue(
            'section[aria-label="Пауза матча"] .season-tactics-grid label:nth-child(1) select',
            '3-4-3');
          await setValue(
            'section[aria-label="Пауза матча"] .season-tactics-grid label:nth-child(2) select',
            '2');
          const liveSliders=[
            ['Компактность','91'],['Высота обороны','23'],['Риск передач','87'],
          ];
          for(const [label,value] of liveSliders){
            await setValue('section[aria-label="Пауза матча"] input[aria-label="'+label+'"]',value);
          }
          const allowedSub=await run(()=>{
            const toggle=document.querySelector('#season-pause-replace');
            if(!toggle||toggle.disabled)return false;
            toggle.click();return true;
          });
          assert.equal(allowedSub,true,'Missing referee-authorized pause substitution');
          await waitFor(()=>run(()=>{
            const out=document.querySelector('#season-pause-out');
            const incoming=document.querySelector('#season-pause-in');
            return Boolean(out?.value&&incoming?.value&&out.value!==incoming.value);
          }), 'valid live substitution pair');
          const togglePauseFocus=()=>run(()=>{
            const scope=document.querySelector('section[aria-label="Пауза матча"]');
            const toggle=[...scope.querySelectorAll('label')].find(label=>
              label.textContent.trim()==='Индивидуальное указание')?.querySelector('input');
            if(!toggle||toggle.disabled)return false;
            toggle.click();return true;
          });
          const focusSelector='section[aria-label="Пауза матча"] [aria-label="Игрок для указания на паузе"]';
          const waitFocus=()=>waitFor(()=>run(selector=>
            Boolean(document.querySelector(selector)?.options.length),focusSelector),'visible legal focus choices');
          assert.equal(await togglePauseFocus(),true);
          await waitFocus();
          const chosenSub=await run(selector=>({
            out:document.querySelector('#season-pause-out').value,
            incoming:document.querySelector('#season-pause-in').value,
            choices:[...document.querySelector(selector).options].map(option=>option.value),
          }),focusSelector);
          assert.ok(chosenSub&&chosenSub.choices.length>0);
          assert.ok(!chosenSub.choices.includes(chosenSub.out)&&!chosenSub.choices.includes(chosenSub.incoming),
            'Only present original outfield starters may receive focus; outgoing/incoming must be excluded');
          // Turn off the individual order for this existing tactical journey.
          assert.equal(await togglePauseFocus(),true);
          await waitFor(()=>run(selector=>!document.querySelector(selector),focusSelector),'individual order disabled');
          await seasonClick('Продолжить до следующей паузы');
          await waitSeason(value=>value.status.startsWith(
            'Игра продолжена до 60-й минуты'),'second live pause');
          assert.equal(await run(()=>document.querySelector(
            'section[aria-label="Пауза матча"] h3')?.textContent.trim()),
          'Пауза · 60′');
          assert.equal(await orderBudget(),'Осталось командных и индивидуальных указаний: 7 из 8.');
          // The second pause must restore the already executed first order,
          // not the prematch plan or an unsubmitted editor value.
          await reload();
          await waitPage('Создайте тренера, выберите клуб');
          await waitFor(()=>run(id=>[...document.querySelector(
            '#career-saved-select').options].some(opt=>opt.value===id),
          careerId),'selected career after second pause reload');
          await setValue('#career-saved-select',careerId);
          await click('Восстановить из браузера');
          await waitPage('Стартовая карьера восстановлена');
          await seasonClick('Начать или продолжить сезон');
          await waitSeason(value=>value.revision===before.revision&&
            value.status.startsWith('Восстановлена пауза матча'),
          'second source-verified in-match checkpoint restored',COLD_REPLAY_TIMEOUT);
          assert.equal(await run(()=>document.querySelector(
            'section[aria-label="Пауза матча"] h3')?.textContent.trim()),'Пауза · 60′');
          assert.equal(await orderBudget(),'Осталось командных и индивидуальных указаний: 7 из 8.');
          const advice=await run(()=>{
            const card=document.querySelector('[aria-label="Совет во время матча"]');
            return {values:JSON.parse(card.dataset.pauseAdvice),text:card.textContent};
          });
          assert.equal(advice.values.skill,10);
          assert.match(advice.text,/Реакция по ходу матча · 10\/20/u);
          assert.equal(advice.values.elapsedSeconds,3600);
          await seasonClick('Применить совет во время матча');
          for(const [label,value] of liveSliders){
            assert.equal(await run(name=>document.querySelector(
              'section[aria-label="Пауза матча"] input[aria-label="'+name+'"]')?.value,label),value,
              'Reload and partial advice must preserve the admitted live plan');
          }
          assert.equal(await togglePauseFocus(),true);
          await waitFocus();
          const liveFocus=await run(selector=>[...document.querySelector(selector).options]
            .map(option=>option.value),focusSelector);
          assert.equal(await togglePauseFocus(),true);
          await waitFor(()=>run(selector=>!document.querySelector(selector),focusSelector),'later individual order disabled');
          assert.ok(liveFocus&&liveFocus.length>0&&!liveFocus.includes(chosenSub.out)&&
            !liveFocus.includes(chosenSub.incoming),'Substituted players cannot receive focus at later pause');
          const pausePlan=await run(()=>{
            const grid=document.querySelector('section[aria-label="Пауза матча"] .season-tactics-grid');
            return {formation:grid.querySelector('label:nth-child(1) select').value,
              mentality:Number(grid.querySelector('label:nth-child(2) select').value),
              pressing:Number(grid.querySelector('label:nth-child(3) input').value),
              tempo:Number(grid.querySelector('label:nth-child(4) input').value)};
          });
          assert.deepEqual(pausePlan,{formation:'3-4-3',mentality:advice.values.mentality,
            pressing:advice.values.pressing,tempo:advice.values.tempo});
          assert.equal((await state()).revision,before.revision,
            'Pause advice must not commit a fixture');
          expectedPauseAdvice=pausePlan;
          await seasonClick('До финального свистка');
        }else await seasonClick('Рассчитать матч');
      }
      await waitSeason(value =>
        value.status.startsWith('Результат рассчитан')||
        useInteractivePauses&&value.status.startsWith(
          'Матч завершён без изменения сыгранного отрезка'),
        'match preview');
      if (useHalfTime) {
        assert.equal(await run(() => [...document.querySelectorAll('.season-preview p')]
          .some(node => node.textContent.includes('Замена в перерыве включена'))), true,
        'No visible halftime-substitution confirmation');
      }
      if(shouldPause){
        // Interruption is optional for the player, but automatic results must
        // remain durable after reload. Stop after the first opponent commit.
        await run(revision => {
          const panel=document.querySelector('.season-panel');
          const observer=new MutationObserver(()=>{
            if(panel.querySelector('progress')?.value<=revision)return;
            const button=[...panel.querySelectorAll('button')]
              .find(element=>element.textContent.trim()==='Остановить переход');
            if(button&&!button.disabled){
              observer.disconnect();
              button.click();
            }
          });
          observer.observe(panel,{childList:true,subtree:true,attributes:true});
        },before.revision+1);
      }
      await seasonClick('Подтвердить и сохранить');
      current = await waitSeason(value => value.revision > before.revision &&
        value.own===before.own+1 && !value.stopping &&
        (value.status.startsWith(shouldPause?
          'Автоматический расчёт остановлен.':'Теперь очередь вашего клуба.') ||
         value.status.startsWith('Сезон завершён.')),
      'own match committed and opponents automatically resolved');
      assert.equal(current.own,before.own+1,
        'Opponent autopilot skipped or duplicated a managed fixture');
      if(current.own===1&&current.revision<TOTAL)await checkAvailability();
      if(shouldPause){
        assert.ok(current.automatic,'Stop did not leave pending opponents');
        pausedAt=current.revision;
        await reload();
        await waitPage('Создайте тренера, выберите клуб');
        await waitFor(()=>run(id=>[...document.querySelector('#career-saved-select').options]
          .some(option=>option.value===id),careerId),
        'saved career selector after interruption');
        await setValue('#career-saved-select',careerId);
        await click('Восстановить из браузера');
        await waitPage('Стартовая карьера восстановлена');
        assert.equal(await evaluate('document.querySelector("#workspace-season").hidden'),false);
        current=await openSeason(pausedAt);
        assert.equal(current.own,before.own+1);
        await checkAvailability();
        console.log(browser+': automatic opponent batch interrupted after '+
          pausedAt+' and recovered after reload');
      }
    }
    if (Math.floor(current.revision / 40) > Math.floor(before.revision / 40))
      console.log(browser + ': committed ' + current.revision + '/' + TOTAL + ' fixtures through the UI');
  }

  assert.ok(pausedAt !== null, 'No interruption was exercised');
  assert.equal(rememberedVerified,true,'Last XI was not checked');
  assert.equal(current.own, OWN);
  await selectClubView('squad');
  const endedParticipation=await participationSnapshot();
  assert.equal(endedParticipation.length,rosterSize);
  assert.equal(endedParticipation.reduce((sum,row)=>sum+row.starts,0),OWN*11);
  assert.ok(endedParticipation.every(row=>Number.isSafeInteger(row.appearances)&&
    Number.isSafeInteger(row.starts)&&Number.isSafeInteger(row.seconds)&&
    row.starts>=0&&row.starts<=row.appearances&&row.appearances<=OWN&&
    row.seconds>=0&&row.seconds<=row.appearances*5400));
  assert.ok(endedParticipation.reduce((sum,row)=>sum+row.seconds,0)>0);
  assert.ok(endedParticipation.reduce((sum,row)=>sum+row.seconds,0)<=OWN*11*5400);
  await setValue('#season-roster-sort','minutes');
  await waitFor(async()=>{
    const rows=await participationSnapshot();
    return rows.length===rosterSize&&rows.every((row,i)=>i===0||rows[i-1].seconds>=row.seconds);
  },'Squad sorts by actual running match time');
  await setValue('#season-roster-sort','default');
  const endedAvailability=await availabilitySnapshot();
  assert.equal(endedAvailability.total,rosterSize);
  assert.equal(endedAvailability.unknown,rosterSize);
  assert.equal(endedAvailability.riskAvailable,false,'Completed regular season must not advertise current regular caution risk');
  assert.equal(await run(()=>[...document.querySelectorAll('.season-squad [data-caution-player-id]')]
    .every(cell=>cell.dataset.cautionScope==='regular'&&cell.textContent.includes('Учтено ЖК в 30 турах:')&&
      !cell.hasAttribute('data-cautions-until-ban'))),true,'Final caution totals remain explicitly historical');
  assert.equal(await evaluate('document.querySelector("#season-roster-availability").disabled'),true);
  await selectClubView('calendar');
  assert.deepEqual(await readOwnDates(),openingDates,'Calendar dates must survive play and native reload');
  if(fullPersonnelSeason){
    await selectClubView('squad');
    assert.equal(await evaluate('document.querySelector("[data-registration-period]").dataset.registrationPeriod'),'unknown',
      'No next match after the completed season');
    await selectClubView('calendar');
  }
  const firstCalendarReport=await run(()=>{
    const buttons=[...document.querySelectorAll('[data-calendar-report-id]')];
    if(buttons.length!==30)return null;
    const first=buttons[0];
    const id=first.dataset.calendarReportId;
    first.click();
    return id;
  });
  assert.ok(firstCalendarReport,'All 30 committed own matches must offer a report');
  await waitFor(()=>run(id=>document.activeElement.id==='club-reports'&&
    document.querySelector('#club-reports select').value===id&&
    document.querySelector('#club-calendar').closest('[hidden]')!==null,firstCalendarReport),
    'Calendar selects and focuses the exact committed match report');
  await click('Вернуться в календарь','#club-reports');
  await waitFor(()=>run(()=>document.activeElement.id==='club-calendar'&&
    document.querySelector('#club-calendar').open),'Report returns to calendar');
  assert.equal((await state()).revision,TOTAL,'Calendar navigation must not advance career');
  await selectClubView('home');
  const hasExtra=await run(()=>Boolean(document.querySelector('[data-extra-competition]')));
  await click(hasExtra?'Протокол последнего матча чемпионата':'Протокол последнего матча','#club-home');
  await waitFor(()=>run(()=>document.querySelector('#club-reports').getClientRects().length>0&&
    document.querySelector('#club-league').hidden),'Finished season report has its own screen');
  await selectClubView('home');
  const before = await run(finalSnapshot);
  assert.ok(before.complete);
  assert.equal(before.club, clubId);
  assert.equal(before.biography.length, 3);
  const expectedName = 'footclubsim-' + careerId + '-full-career.json';
  const archive = await download({ click, waitPage, filename: expectedName });
  assert.equal(archive.filename, expectedName);
  assert.ok(expectedPreparationXI,'Readiness-aware XI was not selected');
  assert.ok(expectedAdvicePlan,'Tactical advice was not applied');
  assert.ok(expectedPauseAdvice,'In-match advice was not applied');
  const profileInitial=JSON.parse(JSON.parse(JSON.parse(archive.json).initialPayload).payload);
  const archivedPlayer=profileInitial.catalog.players.find(player=>player.id===inspectedPlayer.id);
  assert.ok(archivedPlayer,'Inspected player missing in canonical saved catalog');
  assert.deepEqual(inspectedProfile.attributes,archivedPlayer.attributes,'Player profile must show actual saved attributes');
  verifyArchive(archive.json, careerId, before, expectedPreparationXI, initialStaff.coach,
    expectedAdvicePlan,expectedPauseAdvice,endedAvailability.cautions,expectedBench);

  assert.equal(opponentHistoryObservations.length,2);
  const scoutingEnvelope=JSON.parse(archive.json);
  const scoutingInitial=JSON.parse(JSON.parse(scoutingEnvelope.initialPayload).payload);
  const scoutingJournal=JSON.parse(scoutingEnvelope.journalPayload);
  if(fullPersonnelSeason){
    const dayMs=86_400_000;
    const start=Date.UTC(2026,6,24)/dayMs,spring=Date.UTC(2027,1,26)/dayMs;
    const last=new Map(),expected=[];
    let chronological=start;
    for(const entry of scoutingJournal.entries){
      const f=entry.source.prematch.fixture;
      const base=f.round<=17?start+(f.round-1)*7:spring+(f.round-18)*7;
      const matchDay=Math.max(base,chronological,...[f.homeClubId,f.awayClubId].map(c=>(last.get(c)??start-3)+3));
      for(const c of [f.homeClubId,f.awayClubId]){
        if(last.has(c))assert.ok((matchDay-last.get(c))*24>=48,'Every club has at least 48 hours between matches');
        last.set(c,matchDay);
      }
      chronological=matchDay;
      if(f.homeClubId===clubId||f.awayClubId===clubId)expected.push({id:f.id,
        kickoff:new Date(matchDay*dayMs).toISOString().slice(0,10)+'T19:00:00+03:00'});
    }
    assert.deepEqual(openingDates,expected,'Visible calendar dates match archived chronological fixtures');
    assert.ok(chronological<=Date.UTC(2027,4,31)/dayMs);
  }
  const startsById=new Map(endedParticipation.map(row=>[row.id,0]));
  for(const entry of scoutingJournal.entries){
    const {fixture,homeLineup,awayLineup}=entry.source.prematch;
    const lineup=fixture.homeClubId===clubId?homeLineup:
      fixture.awayClubId===clubId?awayLineup:null;
    if(lineup)for(const id of lineup.starters){
      assert.ok(startsById.has(id));
      startsById.set(id,startsById.get(id)+1);
    }
  }
  for(const row of endedParticipation)
    assert.equal(row.starts,startsById.get(row.id),'Season starts match actual saved XIs');
  const scoutingClubNames=new Map(scoutingInitial.catalog.clubs.map(club=>[club.id,club.displayName]));
  const scoutingPlayerNames=new Map(scoutingInitial.catalog.players.map(player=>[player.id,player.displayName]));
  for(const observation of opponentHistoryObservations){
    const counted=new Map();
    for(const entry of scoutingJournal.entries.slice(0,observation.revision)){
      for(const event of entry.result.events){
        const shot=event.type==='source'&&event.source.type==='shot'&&event.source.outcome==='goal'?
          event.source:null;
        const penalty=event.type!=='source'&&event.decision.kind!=='own-goal'&&
          event.decision.outcome==='scored'?event.decision:null;
        const goal=shot??penalty;
        if(!goal||goal.teamId!==observation.clubId)continue;
        const row=counted.get(goal.playerId)??{playerId:goal.playerId,
          name:scoutingPlayerNames.get(goal.playerId),goals:0,penaltyGoals:0};
        row.goals++;
        if(penalty)row.penaltyGoals++;
        counted.set(row.playerId,row);
      }
    }
    const opponentClub=scoutingInitial.catalog.clubs.find(c=>c.id===observation.clubId);
    assert.deepEqual(observation.squad.map(row=>row.id),opponentClub.registeredPlayerIds,
      'Scouting shows exactly the registered opponent roster');
    for(const row of observation.squad){
      const p=scoutingInitial.catalog.players.find(p=>p.id===row.id);
      assert.equal(row.name,p.displayName);assert.equal(row.position,p.primaryPosition);
      assert.equal(row.foreign,p.foreignerForCompetition);
      assert.equal(row.goals,counted.get(row.id)?.goals??0);
      assert.equal(Object.keys(row.skills).length,2);
      for(const [key,value] of Object.entries(row.skills))assert.equal(value,p.attributes[key]);
    }
    const expectedScorers=[...counted.values()].sort((a,b)=>
      b.goals-a.goals||a.playerId.localeCompare(b.playerId)).slice(0,5);
    assert.deepEqual(observation.scorers.map(({status,...row})=>row),expectedScorers,
      'Opponent scoring leaders must match only the committed archive prefix');
    const nextSource=scoutingJournal.entries[observation.revision].source.prematch;
    assert.ok(nextSource.fixture.homeClubId===observation.clubId||
      nextSource.fixture.awayClubId===observation.clubId);
    const nextXI=nextSource.fixture.homeClubId===observation.clubId?
      nextSource.homeLineup:nextSource.awayLineup;
    for(const row of observation.squad){
      if(row.status==='blocked')assert.ok(!nextXI.starters.includes(row.id)&&!nextXI.bench.includes(row.id),
        'A blocked opponent cannot enter the actual matchday squad');
    }
    for(const scorer of observation.scorers){
      if(scorer.status==='blocked')assert.ok(
        !nextXI.starters.includes(scorer.playerId)&&!nextXI.bench.includes(scorer.playerId),
        'A blocked scoring leader must not appear in the actual next matchday selection');
    }
    const expected=scoutingJournal.entries.slice(0,observation.revision).filter(entry=>{
      const fixture=entry.source.prematch.fixture;
      return fixture.homeClubId===observation.clubId||fixture.awayClubId===observation.clubId;
    }).slice(-5).map(entry=>{
      const {fixture,homeTactics,awayTactics}=entry.source.prematch;
      const home=fixture.homeClubId===observation.clubId;
      const plan=home?homeTactics:awayTactics;
      const score=entry.result.report;
      return {fixtureId:entry.fixtureId,cells:[String(entry.round),
        scoutingClubNames.get(home?fixture.awayClubId:fixture.homeClubId),
        home?'Дома':'В гостях',
        home?score.home.goals+':'+score.away.goals:score.away.goals+':'+score.home.goals,
        plan.formation,String(plan.mentality),String(plan.pressing),String(plan.tempo)]};
    });
    assert.deepEqual(observation.rows,expected,'Scouting must match only the committed archive prefix');
  }

  // The separate OS-selected verification control must verify the actual
  // downloaded file (Chrome/Edge) or a Safari WebDriver File fixture without
  // restoring or modifying any journal. Safari OS download remains manual.
  await importArchive({...archive,selector:'#verify-full-file'});
  await waitPage('Выбранный полный архив проверен: 240 из 240 матчей.',COLD_REPLAY_TIMEOUT);
  assert.deepEqual(await run(finalSnapshot),before,
    'Read-only archive verification changed the running career');

  // A syntactically valid payload with an invalid SHA-256 must not overwrite
  // an already healthy saved career. Exercise the real browser file-input path.
  const tampered = JSON.parse(archive.json);
  tampered.journalPayload += ' ';
  await importArchive({
    filename:'footclubsim-tampered-full-career.json',
    json:JSON.stringify(tampered),selector:'#verify-full-file',
  });
  await waitFor(async()=>{
    const status=await pageStatus();
    return status.startsWith('Проверка полного архива отклонена:')&&
      status.includes('INVALID_BACKUP');
  },'read-only verification rejects corrupted archive');
  assert.deepEqual(await run(finalSnapshot),before,
    'Rejected archive inspection changed the running career');
  await importArchive({
    filename: 'footclubsim-tampered-full-career.json',
    json: JSON.stringify(tampered),
  });
  await waitFor(async () => {
    const status = await pageStatus();
    return status.startsWith('Импорт полного архива отклонён:') &&
      status.includes('INVALID_BACKUP');
  }, 'corrupt full archive rejected before any write');
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await waitFor(() => run(id => [...document.querySelector('#career-saved-select').options]
    .some(option => option.value === id), careerId), 'existing saved career after corrupt import');
  await setValue('#career-saved-select', careerId);
  await click('Восстановить из браузера');
  await waitPage('Стартовая карьера восстановлена');
  await openSeason(TOTAL);
  assert.deepEqual(await run(finalSnapshot), before,
    'Tampered archive damaged a healthy persisted career');

  // Native browser fault injection on the real 240-fixture career. This
  // tests UI refusal and journal preservation, NOT organic disk exhaustion.
  assert.equal(await run(()=>{
    const previous=Object.getOwnPropertyDescriptor(window,'indexedDB');
    if(previous&&!previous.configurable)return false;
    Object.defineProperty(window,'indexedDB',{configurable:true,
      value:{open(){throw new DOMException(
        'Simulated full browser storage','QuotaExceededError');}}});
    window.__p5QuotaOriginalIndexedDB=previous??null;
    return true;
  }),true,'Cannot isolate native browser IndexedDB quota fault');
  try{
    await click('Восстановить из браузера');
    await waitFor(async()=>{
      const text=await pageStatus();
      return text.startsWith(
        'Восстановление отклонено: Недостаточно места в браузере.')&&
        text.includes('скачайте полный архив');
    },'native-browser quota refusal with actionable backup guidance',
    60_000);
    assert.deepEqual(await run(finalSnapshot),before,
      'Rejected quota restore changed the loaded full season');
  }finally{
    assert.equal(await run(()=>{
      const previous=window.__p5QuotaOriginalIndexedDB;
      if(previous)Object.defineProperty(window,'indexedDB',previous);
      else delete window.indexedDB;
      delete window.__p5QuotaOriginalIndexedDB;
      return typeof indexedDB?.open==='function';
    }),true,'Browser IndexedDB API not restored after fault');
  }
  // Verify the durable v188 journal remains present without forcing a
  // redundant 240-fixture cold replay just to inspect its revision.
  const durableRevision=await run(async id=>new Promise((resolve,reject)=>{
    const opened=indexedDB.open('footclubsim-m1-v188',1);
    opened.onerror=()=>reject(opened.error);
    opened.onsuccess=()=>{
      const db=opened.result;
      const tx=db.transaction('full-league-source-journals','readonly');
      const request=tx.objectStore('full-league-source-journals').get(id);
      let revision=null;
      request.onsuccess=()=>{revision=request.result?.revision??null;};
      tx.oncomplete=()=>{db.close();resolve(revision);};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  }),careerId);
  assert.equal(durableRevision,TOTAL,
    'Actual native browser quota failure destroyed the 240-fixture journal');
  console.log('PASS: '+browser+
    ' refused injected IDB quota and preserved the final native journal');

  // Remove only the two databases created by this test on its isolated origin.
  assert.equal(await evaluate('Promise.all(["footclubsim-m0","footclubsim-m1-v188"].map(name => new Promise(resolve => {' +
    'const request = indexedDB.deleteDatabase(name); request.onsuccess = () => resolve(true); ' +
    'request.onerror = request.onblocked = () => resolve(false); }))).then(results => results.every(Boolean))'), true);
  await reload();
  await waitPage('Создайте тренера, выберите клуб');
  await click('Восстановить из браузера');
  const missing = 'Восстановление отклонено: NOT_FOUND';
  await waitFor(async () => (await pageStatus()) === missing, 'empty IndexedDB after deletion');
  await importArchive(archive);
  await waitPage('Полная карьера восстановлена. Сыграно матчей: 240 из 240.', COLD_REPLAY_TIMEOUT, missing);
  assert.equal(await evaluate('document.querySelector("#workspace-season").hidden'),false);
  await openSeason(TOTAL);
  assert.deepEqual(await run(finalSnapshot), before, 'Restored profile, standings or results differ from the finished season');
  const archiveBytes=Buffer.byteLength(archive.json);
  const elapsedSeconds=Math.round((Date.now() - started) / 1000);
  const heapBytes=await evaluate('Number.isFinite(performance.memory?.usedJSHeapSize) ? performance.memory.usedJSHeapSize : null');
  // Predeclared, CI-hosted 240-fixture smoke limits, not a player-device SLA.
  assert.ok(archiveBytes<=8*1024*1024,
    'Full 240-fixture career archive exceeded the 8 MiB budget');
  assert.ok(elapsedSeconds<=30*60,
    'Native browser season exceeded the 30-minute CI acceptance budget');
  if(heapBytes!==null)assert.ok(Number.isFinite(heapBytes)&&heapBytes>0&&
    heapBytes<=512*1024*1024,
    'Observed post-restore JS heap exceeded the 512 MiB budget or was invalid');
  const browserMemoryEvidence=readMemoryEvidence?.()??null;
  assert.ok(heapBytes!==null||browserMemoryEvidence!==null,
    'Browser memory evidence unavailable');
  console.log('PASS: ' + JSON.stringify({
    browser, fixtures: TOTAL, own: OWN, opponents: TOTAL - OWN, pausedAt,
    restoredRevision: TOTAL, tableRows: before.table.length,
    archiveBytes,elapsedSeconds,postRestoreHeapBytes:heapBytes,
    browserMemoryEvidence,
    budget:{maxArchiveBytes:8*1024*1024,maxElapsedSeconds:1800,
      maxObservedHeapBytes:512*1024*1024},
  }));
}
