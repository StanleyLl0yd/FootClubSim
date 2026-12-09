/** In-page management navigation: no remount, no second authoritative
 * career, no future feature tabs. Sections remain mounted while navigating. */
export type ClubWorkspaceSection='home'|'match'|'reports'|'league'|'calendar'|'squad'|'staff';
const LABELS:Readonly<Record<ClubWorkspaceSection,string>>={
  home:'Главная',match:'Тактика и матч',reports:'Матч-центр',
  league:'Турниры',calendar:'Календарь клуба',squad:'Состав',staff:'Персонал',
};

export function focusClubSection(section:ClubWorkspaceSection):boolean{
  const target=document.getElementById('club-'+section);
  if(!target)return false;
  if(target instanceof HTMLDetailsElement)target.open=true;
  target.scrollIntoView({block:'start',behavior:'auto'});
  target.focus({preventScroll:true});
  return true;
}
export function ClubWorkspaceNavigation({selected,opened,hasReport,hasStaff,onSelect}:{
  readonly selected:ClubWorkspaceSection;readonly opened:boolean;
  readonly hasReport:boolean;readonly hasStaff:boolean;
  readonly onSelect:(section:ClubWorkspaceSection)=>void;
}){
  const sections:ClubWorkspaceSection[]=opened?
    ['home','squad','match',...(hasStaff?['staff' as const]:[]),
      'calendar','league',...(hasReport?['reports' as const]:[])]:[];
  return <aside className="club-workspace-sidebar" aria-label="Панель клуба">
    <div className="club-sidebar-brand">
      <span aria-hidden="true" className="club-sidebar-mark"/>
      <strong>FootClubSim</strong>
      <span className="subtle">Карьера · M2</span>
    </div>
    {opened?<nav aria-label="Управление клубом">
      {sections.map(section=><a key={section} href={'#club-'+section}
        aria-current={selected===section?'location':undefined}
        onClick={event=>{event.preventDefault();onSelect(section);}}>
        {LABELS[section]}
      </a>)}
    </nav>:<p className="subtle">Откройте сезон, чтобы управлять клубом.</p>}
  </aside>;
}
