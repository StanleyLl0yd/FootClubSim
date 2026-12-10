import {LigaClubLabel} from './LigaClubLabel.js';

export type ClubWorkspaceSection='home'|'match'|'reports'|'league'|'calendar'|'squad'|'staff';
export const CLUB_SECTION_LABELS:Readonly<Record<ClubWorkspaceSection,string>>={
  home:'Главная',match:'Тактика и матч',reports:'Матч-центр',
  league:'Турниры',calendar:'Календарь клуба',squad:'Состав',staff:'Персонал',
};
const ICONS:Readonly<Record<ClubWorkspaceSection,string>>={
  home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  squad:'M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6 1a3 3 0 1 0 0-6M3 20v-3a6 6 0 0 1 12 0v3M17 13a5 5 0 0 1 4 5v2',
  match:'M3 4h18v16H3zM12 4v16M3 8h4v8H3M21 8h-4v8h4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  staff:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 21v-3a7 7 0 0 1 14 0v3M3 21h18',
  calendar:'M3 5h18v16H3zM7 3v4M17 3v4M3 10h18M7 14h2m4 0h2m-8 4h2m4 0h2',
  league:'M7 3h10v7a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4M12 15v6M7 21h10',
  reports:'M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8',
};

export function focusClubSection(section:ClubWorkspaceSection,targetId?:string):boolean{
  const target=document.getElementById(targetId??'club-'+section);
  if(!target||target.closest('[hidden]'))return false;
  if(target instanceof HTMLDetailsElement)target.open=true;
  target.focus({preventScroll:true});
  const scrollTarget=target.id==='club-'+section?
    target.closest('.club-workspace-main')??target:target;
  scrollTarget.scrollIntoView({block:'start',behavior:'auto'});
  return true;
}
export function ClubWorkspaceNavigation({selected,opened,hasReport,hasStaff,onSelect,
  clubId,clubName,managerName}:{
  readonly selected:ClubWorkspaceSection;readonly opened:boolean;
  readonly hasReport:boolean;readonly hasStaff:boolean;
  readonly clubId:string;readonly clubName:string;readonly managerName:string|undefined;
  readonly onSelect:(section:ClubWorkspaceSection)=>void;
}){
  const sections:ClubWorkspaceSection[]=opened?
    ['home','squad','match',...(hasStaff?['staff' as const]:[]),
      'calendar','league',...(hasReport?['reports' as const]:[])]:[];
  return <aside className="club-workspace-sidebar" aria-label="Панель клуба">
    <div className="club-sidebar-brand">
      <LigaClubLabel clubId={clubId} name={clubName} size={42}/>
      <span className="subtle">Сезон 1 · {managerName??'Тренер клуба'}</span>
    </div>
    {opened?<nav aria-label="Управление клубом">
      {sections.map(section=><a key={section} href={'#club-'+section}
        aria-current={selected===section?'location':undefined}
        onClick={event=>{event.preventDefault();onSelect(section);}}>
        <svg aria-hidden="true" focusable="false" width="21" height="21"
          viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
          <path d={ICONS[section]}/>
        </svg>
        <span>{CLUB_SECTION_LABELS[section]}</span>
      </a>)}
    </nav>:<p className="subtle">Откройте сезон, чтобы управлять клубом.</p>}
    <div className="club-sidebar-foot subtle">FootClubSim · тестовая версия</div>
  </aside>;
}
