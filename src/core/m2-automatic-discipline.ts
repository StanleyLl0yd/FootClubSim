/** Single-season automatic discipline, RFU July 2026 arts. 15(2–4),
 * 16(3), 17(10). No tribunal, injury, transfer or external authority claim.
 * The caller supplies verified chronological match facts and the actual
 * count of completed own-club fixtures (including the sanctioning match).
 */
type Reason='second-yellow'|'four-cautions'|'straight-red';
export type M2AutomaticDiscipline=Readonly<{
  countedCaution:boolean;
  bans:readonly Readonly<{reason:Reason;serveAfterOwnFixtures:number}>[];
}>;
export function deriveM2AutomaticDiscipline(
  priorCautions:number,matchCautions:number,directRed:boolean,
  completedOwnFixtures:number,queuedThrough:number,
):M2AutomaticDiscipline|null{
  if(!Number.isSafeInteger(priorCautions)||priorCautions<0||
      !Number.isSafeInteger(matchCautions)||matchCautions<0||matchCautions>2||
      typeof directRed!=='boolean'||matchCautions===2&&directRed||
      !Number.isSafeInteger(completedOwnFixtures)||completedOwnFixtures<1||
      !Number.isSafeInteger(queuedThrough)||queuedThrough<0||
      Math.max(completedOwnFixtures,queuedThrough)>Number.MAX_SAFE_INTEGER-2)
    return null;
  const countedCaution=matchCautions===1;
  const reasons:Reason[]=[];
  if(matchCautions===2)reasons.push('second-yellow');
  if(countedCaution&&(priorCautions+1)%4===0)reasons.push('four-cautions');
  // A retained single caution precedes the direct red in a legal match.
  if(directRed)reasons.push('straight-red');
  const start=Math.max(completedOwnFixtures,queuedThrough);
  return {countedCaution,bans:reasons.map((reason,index)=>
    ({reason,serveAfterOwnFixtures:start+index}))};
}
