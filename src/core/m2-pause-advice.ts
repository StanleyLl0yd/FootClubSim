import type {M1V188HalfTimeScore} from './m1-v188-half-time.js';

type Reason='chase'|'protect'|'pressure'|'opportunity'|'balance';
export type M2PauseAdvice=Readonly<{
  skill:number;elapsedSeconds:number;goalGap:number;shotGap:number;
  shotThreshold:number;reason:Reason;mentality:-1|0|1;pressing:number;tempo:number;
}>;

/** Optional manager advice based only on the already-played checkpoint.
 * Never accesses a future event, changes the engine or issues a command.
 */
export function deriveM2PauseAdvice(score:M1V188HalfTimeScore,
  ownHome:boolean,skill:number):M2PauseAdvice|null{
  const {elapsedSeconds,homeGoals,awayGoals,homeShots,awayShots}=score;
  if(typeof ownHome!=='boolean'||!Number.isSafeInteger(skill)||skill<1||skill>20||
      !Number.isSafeInteger(elapsedSeconds)||elapsedSeconds<300||
      elapsedSeconds>5100||elapsedSeconds%300!==0||
      [homeGoals,awayGoals,homeShots,awayShots].some(v=>
        !Number.isSafeInteger(v)||v<0))return null;
  const goalGap=ownHome?homeGoals-awayGoals:awayGoals-homeGoals;
  const shotGap=ownHome?homeShots-awayShots:awayShots-homeShots;
  const shotThreshold=7-Math.floor(skill/4);
  const pressure=elapsedSeconds>=1800&&shotGap<=-shotThreshold;
  const opportunity=elapsedSeconds>=1800&&shotGap>=shotThreshold;
  const late=elapsedSeconds>=3600;
  let reason:Reason='balance';
  let mentality:-1|0|1=0;
  if(goalGap<0&&(late||goalGap<=-2||pressure)){
    reason='chase';mentality=1;
  }else if(goalGap>0&&(late||pressure)){
    reason='protect';mentality=-1;
  }else if(goalGap===0&&pressure){
    reason='pressure';mentality=-1;
  }else if(goalGap===0&&opportunity){
    reason='opportunity';mentality=1;
  }
  const intensity=mentality<0?30:mentality>0?70:50;
  return {skill,elapsedSeconds,goalGap,shotGap,shotThreshold,reason,
    mentality,pressing:intensity,tempo:intensity};
}
