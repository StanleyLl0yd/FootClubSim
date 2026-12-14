import type {Catalog,Player,Position} from './model.js';
import {M2_PERSONNEL_PREVIEW_PACK_ID} from './m2-nadir-personnel.js';
import {M2_TWO_CLUB_PACK_VERSION,M2_FULL_LEAGUE_PACK_VERSION,
  createM2ProfilePlayers,readM2ProfileRegistration,
  type M2PersonnelProfile,type M2PersonnelBioRow} from './m2-personnel-profiles.js';
import type {M2PreviewStaff} from './m2-staff-delegation.js';

export const M2_ZELENOBER_CLUB_ID='lp-zelenober';

// IDs 0062–0077 preserve the existing identity draft. Other names and all
// positions, ratings, biographies and registration statuses are game fiction.
const PROFILES:readonly (readonly [number,string,Position,boolean,number,
  string,string,'3A'|'3B','club'|'association'|'none',boolean])[]=[
  [62,'Станислав Агатов','GK',false,75,'1996-02-14','RU','3A','club',true],
  [63,'Дуглас Августин','DC',true,74,'1997-08-03','BR','3A','none',false],
  [64,'Батчо','DR',true,70,'1999-05-21','CV','3A','none',false],
  [65,'Хуан Босалло','DC',true,72,'1998-11-06','CO','3A','none',false],
  [66,'Илья Вахтов','DL',false,68,'2000-03-11','RU','3A','association',true],
  [67,'Жубари','DM',true,75,'1996-09-22','BR','3A','none',false],
  [68,'Джон Кордонов','MC',true,74,'1999-07-14','CO','3A','none',false],
  [69,'Кристиан Кристалло','AML',true,77,'1998-04-19','AR','3A','none',false],
  [70,'Майзонто','AMR',true,76,'2000-12-03','BR','3A','none',false],
  [71,'Магомед Озеров','ST',false,71,'1997-01-28','RU','3A','association',true],
  [72,'Лукас Оласин','ST',true,73,'2001-06-08','UY','3A','none',false],
  [73,'Валентин Пальчиков','MC',false,70,'2002-10-17','RU','3A','club',true],
  [74,'Сергей Пестров','DC',false,71,'1997-08-15','RU','3A','club',true],
  [75,'Витор Торманов','DL',true,68,'2000-04-22','BR','3A','none',false],
  [76,'Даниил Уточкин','GK',false,65,'2003-01-19','RU','3A','club',true],
  [77,'Александр Черновик','DR',false,67,'1999-12-10','RU','3A','association',true],
  [78,'Егор Вишневец','GK',false,55,'2007-09-03','RU','3B','club',true],
  [79,'Михаил Гранитов','DC',false,66,'2001-07-12','RU','3A','association',true],
  [80,'Артём Рощинский','DM',false,68,'2000-05-25','RU','3A','association',true],
  [81,'Дмитрий Левшанов','MC',false,67,'2004-02-26','RU','3A','club',true],
  [82,'Иван Тростников','AMC',false,69,'2002-06-15','RU','3A','association',true],
  [83,'Роман Сумеречный','AML',false,64,'2003-11-08','RU','3A','association',true],
  [84,'Никита Платанов','AMR',false,65,'2004-03-04','RU','3A','association',true],
  [85,'Павел Вересков','ST',false,65,'2002-04-09','RU','3A','association',true],
  [86,'Матвей Излучин','MC',false,58,'2006-12-20','RU','3B','club',true],
  [87,'Глеб Камышев','GK',false,54,'2008-07-30','RU','3B','club',true],
];
const personId=(n:number)=>'lp-person-'+String(n).padStart(4,'0');
const players:readonly M2PersonnelProfile[]=PROFILES.map(([n,name,pos,foreign,level])=>
  [personId(n),name,pos,foreign,level]);
const biographies:readonly M2PersonnelBioRow[]=PROFILES.map(
  ([n,,,,,date,nationality,list,training,eligible])=>
    [personId(n),date,nationality,list,training,eligible]);

export function createM2ZelenoberPlayers():Player[]{
  return createM2ProfilePlayers(players,[1,5,2,13,3,6,12,7,9,8,10],20261015);
}
export function readM2ZelenoberRegistration(catalog:Catalog,clubId:string){
  if(catalog.packId!==M2_PERSONNEL_PREVIEW_PACK_ID||
      (catalog.packVersion!==M2_TWO_CLUB_PACK_VERSION&&
        catalog.packVersion!==M2_FULL_LEAGUE_PACK_VERSION)||
      clubId!==M2_ZELENOBER_CLUB_ID)return null;
  return readM2ProfileRegistration(catalog,clubId,createM2ZelenoberPlayers(),biographies);
}

export function createM2ZelenoberStaff():readonly M2PreviewStaff[]{
  return [
    {id:personId(52),name:'Мурад Музеев',role:'Старший тренер',areas:[],preparation:0,tactics:0},
    {id:personId(88),name:'Григорий Светозаров',role:'Помощник тренера',areas:['lineup','tactics'],preparation:14,tactics:13},
    {id:personId(89),name:'Алексей Прутов',role:'Тренер первой команды',areas:['lineup'],preparation:16,tactics:8},
    {id:personId(90),name:'Владимир Зернов',role:'Тактический аналитик',areas:['tactics'],preparation:8,tactics:16},
    {id:personId(91),name:'Олег Берестов',role:'Тренер вратарей',areas:[],preparation:0,tactics:0},
    {id:personId(92),name:'Тимофей Лукинский',role:'Тренер по физподготовке',areas:[],preparation:0,tactics:0},
    {id:personId(93),name:'Андрей Дубравин',role:'Врач команды',areas:[],preparation:0,tactics:0},
    {id:personId(94),name:'Фёдор Рябовский',role:'Руководитель спортивного направления',areas:[],preparation:0,tactics:0},
  ];
}
