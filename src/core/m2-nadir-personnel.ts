import {FIELD_ATTRIBUTE_KEYS,GOALKEEPER_ATTRIBUTE_KEYS,
  type AttributeKey,type Player,type Position} from './model.js';
import {SeededRng} from './rng.js';

export const M2_PERSONNEL_PREVIEW_PACK_ID='liga-prikolov-personnel-preview';
export const M2_PERSONNEL_PREVIEW_PACK_VERSION='1';
export const M2_PERSONNEL_PREVIEW_CLUB_ID='lp-nadir';

// Owner-approved identities; every position, ability and competition
// status below is an original game-world parameter, not a real-player fact.
const PROFILES:readonly (readonly [string,string,Position,boolean,number])[]=[
  ["lp-person-0001","Денис Адамантов","GK",false,74],
  ["lp-person-0002","Богдан Мокричёв","GK",false,68],
  ["lp-person-0003","Даниил Удоевский","GK",false,64],
  ["lp-person-0004","Максим Зайкин","GK",false,55],
  ["lp-person-0005","Дуглас Фантос","DL",true,75],
  ["lp-person-0006","Вячеслав Батонов","DR",false,68],
  ["lp-person-0007","Кевин Антраде","DC",true,72],
  ["lp-person-0008","Нуралы Олимп","DC",true,73],
  ["lp-person-0009","Густаво Мантуанго","DC",true,65],
  ["lp-person-0010","Нано","DR",true,68],
  ["lp-person-0011","Роман Вегас","DC",false,67],
  ["lp-person-0012","Игорь Диванев","DC",false,70],
  ["lp-person-0013","Сергей Волчков","DL",false,62],
  ["lp-person-0014","Вильмар Барьерос","DM",true,76],
  ["lp-person-0015","Вентел","MC",true,77],
  ["lp-person-0016","Джон Бон","MC",true,73],
  ["lp-person-0017","Александр Горохин","AMC",false,66],
  ["lp-person-0018","Амир Музаев","AMC",false,59],
  ["lp-person-0019","Даниил Кондачков","MC",false,61],
  ["lp-person-0020","Артём Карапукас","DM",false,72],
  ["lp-person-0021","Александр Боболев","ST",false,70],
  ["lp-person-0022","Фелипе Септембро","ST",true,74],
  ["lp-person-0023","Максим Шуменков","AMC",false,78],
  ["lp-person-0024","Луис Энриче","AMR",true,79],
  ["lp-person-0025","Педрино","AML",true,75],
  ["lp-person-0026","Вадим Мылов","ST",false,62],
];
const STARTING_ORDER=[1,5,7,8,6,14,15,20,24,23,21] as const;
const order=[...STARTING_ORDER,...PROFILES.map((_,i)=>i+1)
  .filter(i=>!STARTING_ORDER.some(n=>n===i))];
const preferred:Partial<Record<Position,readonly AttributeKey[]>>={
  DL:['crossing','stamina','tackling'],DR:['crossing','stamina','tackling'],
  DC:['marking','heading','defensivePositioning'],DM:['tackling','decisions','shortPassing'],
  MC:['shortPassing','vision','workRate'],AMC:['vision','firstTouch','offBallMovement'],
  AMR:['dribbling','crossing','acceleration'],AML:['dribbling','crossing','acceleration'],
  ST:['finishing','offBallMovement','composure'],
};

export function createM2NadirPlayers():Player[]{
  return order.map(n=>{
    const [id,displayName,primaryPosition,foreignerForCompetition,level]=PROFILES[n-1]!;
    const rng=new SeededRng(20261014+n*7919);
    const attributes={} as Record<AttributeKey,number>;
    for(const key of FIELD_ATTRIBUTE_KEYS){
      const offset=primaryPosition==='GK'?-22:
        preferred[primaryPosition]?.includes(key)?8:0;
      attributes[key]=Math.max(1,Math.min(100,
        level+offset+Math.floor(rng.nextFloat()*17)-8));
    }
    for(const key of GOALKEEPER_ATTRIBUTE_KEYS)
      attributes[key]=primaryPosition==='GK'?
        Math.min(100,level+Math.floor(rng.nextFloat()*17)-8):
        10+Math.floor(rng.nextFloat()*16);
    return {id,displayName,primaryPosition,foreignerForCompetition,attributes};
  });
}

const STAFF:readonly (readonly [string,string,string])[]=[
  ["lp-person-0027","Сергей Семяч","Старший тренер"],
  ["lp-person-0028","Анатолий Тихощук","Помощник тренера"],
  ["lp-person-0029","Александр Анчуков","Тренер первой команды"],
  ["lp-person-0030","Игорь Симулянков","Тактический аналитик"],
  ["lp-person-0031","Вильям де Оливье","Тренер вратарей"],
  ["lp-person-0032","Михаил Бирючков","Тренер вратарей"],
  ["lp-person-0033","Михаил Кержиков","Тренер вратарей"],
  ["lp-person-0034","Юрий Окрошкин","Тренер молодёжи"],
  ["lp-person-0035","Иван Кардионати","Тренер по физподготовке"],
  ["lp-person-0036","Арис Нагрузич","Тренер по физподготовке"],
  ["lp-person-0037","Антонио Топиа","Тренер по физподготовке"],
  ["lp-person-0038","Кирилл Кроссин","Тренер команды"],
  ["lp-person-0039","Константин Зорянов","Руководитель клуба"],
  ["lp-person-0040","Андрей Аршин","Руководитель спортивного направления"],
  ["lp-person-0041","Михаил Гришкин","Врач команды"],
  ["lp-person-0042","Владимир Халатин","Медицинский специалист"],
  ["lp-person-0043","Илья Горбачин","Медицинский специалист"],
  ["lp-person-0044","Дмитрий Пучкин","Администратор команды"],
  ["lp-person-0045","Александр Попадович","Администратор команды"],
  ["lp-person-0046","Павел Скоркин","Сотрудник клуба"],
];

export type M2NadirStaff=Readonly<{
  id:string;name:string;role:string;areas:readonly ('lineup'|'tactics')[];
  preparation:number;tactics:number;
}>;

/** Fixed to this pack version; only the three implemented jobs are assignable. */
export function createM2NadirStaff():readonly M2NadirStaff[]{
  return STAFF.map(([id,name,role],i)=>({
    id,name,role,
    areas:i===1?['lineup','tactics']:i===2?['lineup']:i===3?['tactics']:[],
    preparation:i===1?14:i===2?16:i===3?8:0,
    tactics:i===1?14:i===2?8:i===3?16:0,
  }));
}
