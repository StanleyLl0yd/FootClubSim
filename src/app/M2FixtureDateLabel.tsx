import type {M2FixtureDate} from '../core/m2-fictional-fixture-dates.js';

export function M2FixtureDateLabel({row}:{row:M2FixtureDate|undefined}){
  if(!row)return null;
  const date=row.kickoff.slice(0,10).split('-').reverse().join('.');
  return <time className="subtle season-fixture-date" dateTime={row.kickoff}
    data-fictional-fixture-id={row.fixtureId} title="Плановая игровая дата">
    {date} · 19:00 МСК
  </time>;
}
