import {useState} from 'react';
import type {M2OpponentSquadRow} from '../core/m2-opponent-squad.js';
import type {AttributeKey,Position} from '../core/model.js';
import {m1V2PositionGroup} from '../core/m1-v2-formation-fit.js';

const positions:Readonly<Record<Position,string>>={
  GK:'ВР',DL:'ЛЗ',DC:'ЦЗ',DR:'ПЗ',WBL:'ЛК',WBR:'ПК',
  DM:'ОП',ML:'ЛП',MC:'ЦП',MR:'ПП',AML:'ЛВ',AMC:'АП',AMR:'ПВ',ST:'Н',
};
const labels:Partial<Record<AttributeKey,string>>={
  reflexes:'Рефлексы',handling:'Ловля мяча',tackling:'Отбор',crossing:'Навесы',
  marking:'Опека',heading:'Игра головой',stamina:'Выносливость',
  decisions:'Решения',shortPassing:'Короткий пас',vision:'Видение поля',
  dribbling:'Дриблинг',acceleration:'Ускорение',firstTouch:'Первое касание',
  finishing:'Завершение',offBallMovement:'Игра без мяча',
};

export function M2OpponentSquad({clubId,rows}:{
  clubId:string;rows:readonly M2OpponentSquadRow[]|null;
}){
  const [filter,setFilter]=useState('all');
  const visible=(rows??[]).filter(row=>{
    if(filter==='all')return true;
    if(filter==='blocked')return row.status==='blocked';
    if(filter==='foreign')return row.foreign;
    const group=m1V2PositionGroup(row.position);
    return filter==='keepers'?group===null:filter==='defenders'?group==='defenders':
      filter==='midfield'?group==='holding'||group==='midfield':
      group==='advanced'||group==='strikers';
  });
  const hasBio=rows?.some(row=>row.age!==null)??false;
  const known=rows!==null&&rows.every(row=>row.status!=='unknown');
  return <section className="season-opponent-history" aria-label="Заявка соперника"
    data-opponent-squad={clubId}>
    <details>
      <summary>Заявка соперника{rows?' · '+rows.length+' игроков':''}</summary>
      {rows===null?<p className="subtle">Состав недоступен.</p>:<>
        <p className="subtle">Зарегистрированный игровой состав, не прогноз XI.
          {known?' Известные ограничения: '+rows.filter(row=>row.status==='blocked').length+'.':
            ' Доступность не подтверждена.'}
          {' '}Два ключевых навыка по амплуа (1–100), голы только в сыгранных матчах.
          {hasBio?' Возраст на 14.10.2026.':''}</p>
        <label htmlFor="opponent-roster-filter">Показать</label>
        <select id="opponent-roster-filter" value={filter}
          onChange={event=>setFilter(event.target.value)}>
          <option value="all">Весь состав</option>
          <option value="keepers">Вратари</option>
          <option value="defenders">Защитники</option>
          <option value="midfield">Полузащитники</option>
          <option value="attack">Атака</option>
          <option value="foreign">Легионеры</option>
          <option value="blocked">С известными ограничениями</option>
        </select>
        <p className="subtle" role="status">Показано {visible.length} из {rows.length}</p>
        <div className="season-table-scroll">
          <table className="season-table">
            <caption className="subtle">Игровые данные соперника до начала встречи</caption>
            <thead><tr>
              <th scope="col">Футболист</th><th scope="col">Амплуа</th>
              {hasBio&&<th scope="col">Возраст · страна · список</th>}
              <th scope="col">Легионер</th><th scope="col">Навыки</th>
              <th scope="col">Голы</th><th scope="col">Доступность</th>
            </tr></thead>
            <tbody>{visible.map(row=><tr key={row.playerId}
              data-opponent-player-id={row.playerId}
              data-opponent-player-position={row.position}
              data-opponent-player-foreign={String(row.foreign)}
              data-opponent-player-status={row.status}
              data-opponent-player-age={row.age??undefined}
              data-opponent-player-goals={row.goals??undefined}>
              <th scope="row">{row.name}</th>
              <td title={row.position}>{positions[row.position]}</td>
              {hasBio&&<td>{row.age===null?'—':row.age+' · '+row.nationality+' · '+row.list}</td>}
              <td>{row.foreign?'Да':'Нет'}</td>
              <td>{row.skills.map(skill=><div key={skill.key}>
                {labels[skill.key]??skill.key}: <strong data-opponent-skill={skill.key}>{skill.value}</strong>
              </div>)}</td>
              <td>{row.goals??'—'}</td>
              <td className={row.status==='blocked'?'season-form-loss':undefined}>
                {row.status==='blocked'?'Пропускает матч':row.status==='clear'?
                  'Без известных ограничений':'Не подтверждена'}
              </td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </details>
  </section>;
}
