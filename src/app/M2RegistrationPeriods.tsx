import {inspectM2RplRegistrationPeriod,type M2RegistrationPeriod}
  from '../core/m2-rpl-registration-periods.js';
import type {M2FixtureDate} from '../core/m2-fictional-fixture-dates.js';

const LABELS:Readonly<Record<M2RegistrationPeriod,string>>={
  before:'До первого периода',
  summer:'Первый период открыт',
  between:'Между периодами',
  winter:'Второй период открыт',
  after:'Оба периода завершены',
};

export function M2RegistrationPeriods({nextMatch}:{nextMatch:M2FixtureDate|undefined}){
  const period=nextMatch?inspectM2RplRegistrationPeriod(nextMatch.kickoff):null;
  return <section className="season-registration-periods"
    aria-label="Регистрационные периоды" data-registration-period={period??'unknown'}
    data-registration-date={nextMatch?.kickoff.slice(0,10)}>
    <h4>Регистрационные периоды сезона</h4>
    <p>Летний: 19.06–10.09.2026 · Зимний: 22.01–18.02.2027.
      {' '}Окончание в 23:59 МСК включительно.</p>
    {period&&nextMatch&&<p>На дату ближайшего матча клуба ({nextMatch.kickoff.slice(0,10)
      .split('-').reverse().join('.')}): <strong>{LABELS[period]}</strong>.</p>}
    <p className="subtle">Обычные сроки по п. 5.2–5.4. Исключения и операции
      регистрации пока не реализованы. Это справка, не разрешение на переход игрока.
      {' '}Матчи зимой могут отсутствовать.</p>
  </section>;
}
