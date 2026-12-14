/** Ordinary registration periods, RPL 2026/27 articles 5.2–5.4.
 * Explicit Moscow civil time. This does not decide exceptions, document
 * eligibility, sanctions, or grant permission to register a player. */
export const M2_RPL_REGISTRATION_PERIOD_VERSION=1 as const;
export type M2RegistrationPeriod='before'|'summer'|'between'|'winter'|'after';

export function inspectM2RplRegistrationPeriod(value:unknown):
  M2RegistrationPeriod|null{
  if(typeof value!=='string'||
      !/^202[67]-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:00$/u.test(value))
    return null;
  const ms=Date.parse(value);
  if(!Number.isFinite(ms))return null;
  const local=new Date(ms+3*3_600_000).toISOString().slice(0,19);
  if(local!==value.slice(0,19))return null;
  const day=value.slice(0,10);
  if(day<'2026-06-19')return 'before';
  if(day<='2026-09-10')return 'summer';
  if(day<'2027-01-22')return 'between';
  if(day<='2027-02-18')return 'winter';
  return 'after';
}
