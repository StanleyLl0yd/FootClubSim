import type {Club,MatchLineup} from './model.js';

export function m2MatchdayPool(club:Club,baseline:MatchLineup,
  excluded:ReadonlySet<string>):readonly string[]{
  const registered=new Set(club.registeredPlayerIds);
  return [...new Set([...baseline.starters,...baseline.bench,...club.registeredPlayerIds])]
    .filter(id=>registered.has(id)&&!excluded.has(id));
}

export function m2DefaultBench(eligible:readonly string[],starters:readonly string[],
  preferred:readonly string[]=[],count=12):string[]{
  const allowed=new Set(eligible),fielded=new Set(starters);
  return [...new Set([...preferred,...eligible])]
    .filter(id=>allowed.has(id)&&!fielded.has(id)).slice(0,Math.max(0,Math.min(12,count)));
}
