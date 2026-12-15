import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { LIGA_PRIKOLOV_IDENTITIES } from '../branding/identities.js';
import { ClubBadge } from './ClubBadge.js';
import { M1Playtest } from './M1Playtest.js';
import { M1DensePlaytest } from './M1DensePlaytest.js';
import { M1LeagueSeason } from './M1LeagueSeason.js';
import { ManagerProfileSetup, SavedManagerProfile } from './ManagerProfileSetup.js';
import type { ManagerProfile } from '../core/manager-profile.js';
import {createLigaPrikolovPreviewCatalog}
  from './ligaPrikolovPreviewCatalog.js';
import {createLigaPrikolovPersonnelPreviewCatalog,createLigaPrikolovRegisteredNadirCatalog,
  createLigaPrikolovTwoClubCatalog,createLigaPrikolovFullPersonnelCatalog}
  from './ligaPrikolovPersonnelPreviewCatalog.js';
import {sameCanonicalValue} from '../core/canonical-value.js';
import { createSyntheticRplScaleCatalog } from '../core/synthetic.js';
import { generateDoubleRoundRobin } from '../core/fixtures.js';
import { validateDoubleRoundRobin } from '../core/fixture-validation.js';
import { createInitialCareer, exportInitialCareer, importInitialCareer, type InitialCareerSave } from '../core/save.js';
import { CareerStorageError, loadInitialCareer, saveNewInitialCareer,
  listStoredInitialCareerPage, type StoredInitialCareerPage } from '../browser/initial-career-store.js';
import {exportM1V188FullCareerBackup,restoreM1V188FullCareerBackup,
  decodeM1V188FullCareerBackup,M1V188FullBackupError}
  from '../browser/m1-v188-full-career-backup.js';

const CAREER_ID = 'm0-ui-initial-career';
const WELCOME_MESSAGE = 'Создайте тренера, выберите клуб и начните сезон.';
type PackMode='liga'|'demo'|'personnel'|'registered-nadir'|'registered-two-clubs'|'registered-league';
const DEFAULT_PACK_MODE:PackMode='registered-league';
type ClubTheme='dark'|'light';
const THEME_KEY='footclubsim:workspace-theme';
function loadClubTheme():ClubTheme{
  try{return localStorage.getItem(THEME_KEY)==='light'?'light':'dark';}
  catch{return 'dark';}
}

function errorMessage(error: unknown): string {
  if (error instanceof M1V188FullBackupError) {
    if(error.code==='CONFLICT') return 'Сохранение с этим именем уже существует и отличается. Оно не перезаписано.';
    if(error.code==='UNKNOWN_PACK') return 'Неизвестный или изменённый набор клубов.';
    return 'Ошибка полного архива: '+error.code;
  }
  if (error instanceof CareerStorageError && error.code === 'QUOTA_EXCEEDED') {
    return 'Недостаточно места в браузере. Если сезон уже начат, скачайте полный архив. Иначе сохраните стартовый JSON, затем освободите место.';
  }
  return error instanceof Error ? error.message : String(error);
}

export function App() {
  const legacyCatalog=useMemo(()=>createSyntheticRplScaleCatalog(2026),[]);
  const ligaCatalog=useMemo(()=>createLigaPrikolovPreviewCatalog(2026),[]);
  const personnelCatalog=useMemo(()=>createLigaPrikolovPersonnelPreviewCatalog(),[]);
  const registeredNadirCatalog=useMemo(()=>createLigaPrikolovRegisteredNadirCatalog(),[]);
  const twoClubCatalog=useMemo(()=>createLigaPrikolovTwoClubCatalog(),[]);
  const fullPersonnelCatalog=useMemo(()=>createLigaPrikolovFullPersonnelCatalog(),[]);
  const catalogs={liga:ligaCatalog,demo:legacyCatalog,personnel:personnelCatalog,
    'registered-nadir':registeredNadirCatalog,'registered-two-clubs':twoClubCatalog,
    'registered-league':fullPersonnelCatalog};
  const [mode,setMode]=useState<PackMode>(DEFAULT_PACK_MODE);
  const [activeTab,setActiveTab]=useState<'setup'|'season'>('setup');
  const [entryView,setEntryView]=useState<'menu'|'wizard'|'saves'>('menu');
  const entryHeading=useRef<HTMLHeadingElement>(null);
  const [clubTheme,setClubTheme]=useState<ClubTheme>(loadClubTheme);
  function changeClubTheme(value:ClubTheme):void{
    setClubTheme(value);
    // Display preference only: failures must never block career storage.
    try{localStorage.setItem(THEME_KEY,value);}catch{/* Session-only preference. */}
  }
  const storageRef=useRef<HTMLDetailsElement>(null);
  const setupTabRef=useRef<HTMLButtonElement>(null);
  const seasonTabRef=useRef<HTMLButtonElement>(null);
  const catalog=catalogs[mode];
  const rounds = useMemo(() => generateDoubleRoundRobin(catalog.clubs.map(club => club.id)), [catalog]);
  const fixtureErrors = useMemo(
    () => validateDoubleRoundRobin(rounds, catalog.clubs.map(club => club.id)), [rounds, catalog],
  );
  const [selectedClubId, setSelectedClubId] = useState(fullPersonnelCatalog.clubs[0]!.id);
  const [storedPage,setStoredPage]=useState<StoredInitialCareerPage & {
    after:string|null;
  }>({ids:[],nextAfter:null,after:null});
  const [storedListError,setStoredListError]=useState('');
  const storedListRequest=useRef({generation:0});
  const [storedId,setStoredId]=useState('');
  const [career, setCareer] = useState<InitialCareerSave | null>(null);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    root.dataset.footclubsimTheme=clubTheme;
    return()=>{delete root.dataset.footclubsimTheme;};
  },[clubTheme]);
  const [manager, setManager] = useState<ManagerProfile | null>(null);
  const [message, setMessage] = useState(WELCOME_MESSAGE);
  const packSelect = useRef<HTMLSelectElement>(null);
  const [working, setWorking] = useState(false);
  const club = catalog.clubs.find(entry => entry.id === selectedClubId)!;
  const refreshStoredCareers=useCallback(async(after:string|null=null)=>{
    const request=++storedListRequest.current.generation;
    try{
      const page=await listStoredInitialCareerPage(after);
      if(request!==storedListRequest.current.generation)return;
      setStoredPage({...page,after});
      setStoredListError('');
    }catch(error){
      if(request===storedListRequest.current.generation)
        setStoredListError('Не удалось получить список сохранений: '+errorMessage(error));
    }
  },[]);
  useEffect(()=>{
    const requestState=storedListRequest.current;
    void refreshStoredCareers();
    return()=>{requestState.generation++;};
  },[refreshStoredCareers]);
  useEffect(() => {
    if (manager&&entryView==='wizard') packSelect.current?.focus();
  }, [manager,entryView]);
  useLayoutEffect(()=>{
    if(!career&&entryView==='wizard'){
      window.scrollTo({top:0,behavior:'auto'});
      if(!manager)entryHeading.current?.focus({preventScroll:true});
    }
  },[entryView,career,manager]);

  function openSavedCareers():void{
    if(!career)setEntryView('saves');
    if(storageRef.current){
      storageRef.current.open=true;
      requestAnimationFrame(()=>{
        storageRef.current?.scrollIntoView({block:'start'});
        storageRef.current?.querySelector('select')?.focus({preventScroll:true});
      });
    }
  }
  function returnToMenu():void{
    setEntryView('menu');
    if(storageRef.current)storageRef.current.open=false;
    window.scrollTo({top:0,behavior:'auto'});
    requestAnimationFrame(()=>document.getElementById('entry-new-game')?.focus({preventScroll:true}));
  }

  function modeForSaved(value:InitialCareerSave):PackMode|null{
    if(value.basePackId===legacyCatalog.packId&&
        value.basePackVersion===legacyCatalog.packVersion&&
        sameCanonicalValue(value.catalog,legacyCatalog))return 'demo';
    if(value.basePackId===ligaCatalog.packId&&
        value.basePackVersion===ligaCatalog.packVersion&&
        sameCanonicalValue(value.catalog,ligaCatalog))return 'liga';
    if(value.basePackId===personnelCatalog.packId&&
        value.basePackVersion===personnelCatalog.packVersion&&
        sameCanonicalValue(value.catalog,personnelCatalog))return 'personnel';
    if(value.basePackId===registeredNadirCatalog.packId&&
        value.basePackVersion===registeredNadirCatalog.packVersion&&
        sameCanonicalValue(value.catalog,registeredNadirCatalog))return 'registered-nadir';
    if(value.basePackId===twoClubCatalog.packId&&
        value.basePackVersion===twoClubCatalog.packVersion&&
        sameCanonicalValue(value.catalog,twoClubCatalog))return 'registered-two-clubs';
    if(value.basePackId===fullPersonnelCatalog.packId&&
        value.basePackVersion===fullPersonnelCatalog.packVersion&&
        sameCanonicalValue(value.catalog,fullPersonnelCatalog))return 'registered-league';
    return null;
  }
  function switchPack(next:PackMode):void{
    switchWorkspace('setup');
    setMode(next);
    setSelectedClubId(
      catalogs[next].clubs[0]!.id);
    setCareer(null);
    setStoredId('');
    setMessage('Выбран другой набор клубов. Существующие сохранения не удалены.');
  }
  const firstRound = rounds[0]!;

  function startNewCareer(): void {
    switchWorkspace('setup');
    setEntryView('wizard');
    if(storageRef.current)storageRef.current.open=false;
    setMode(DEFAULT_PACK_MODE);
    setSelectedClubId(catalogs[DEFAULT_PACK_MODE].clubs[0]!.id);
    setCareer(null);
    setManager(null);
    setStoredId('');
    setMessage(WELCOME_MESSAGE);
  }

  function createCareer(): void {
    if (!manager || working || fixtureErrors.length > 0) return;
    try {
      const careerId=mode!=='demo'?
        'lp-career-'+crypto.randomUUID():CAREER_ID;
      // Secure per-career seed, persisted inside the immutable initial snapshot.
      // Old saves keep their original seed and exact source-replayed results.
      const seed=crypto.getRandomValues(new Uint32Array(1))[0]||1;
      const next=createInitialCareer(catalog,selectedClubId,seed,careerId,manager);
      setManager(null);
      setStoredId(careerId);
      setCareer(next);
      switchWorkspace('season');
      setMessage('Карьера создана. При запуске сезона она автоматически сохранится в браузере.');
    } catch (error) {
      setMessage('Ошибка создания: ' + errorMessage(error));
    }
  }

  async function saveCareer(): Promise<void> {
    if (!career || working) return;
    setWorking(true);
    try {
      let alreadySaved=false;
      try{await saveNewInitialCareer(career);}
      catch(error){
        if(!(error instanceof CareerStorageError)||error.code!=='DUPLICATE')
          throw error;
        const stored=await loadInitialCareer(career.careerId);
        if(!sameCanonicalValue(stored,career))throw error;
        alreadySaved=true;
      }
      setMessage(alreadySaved?
        'Эта карьера уже сохранена в браузере. Данные не перезаписывались.':
        'Начальная карьера записана в IndexedDB. Повторная запись не перезапишет её.');
      await refreshStoredCareers();
    } catch (error) {
      setMessage('Сохранение отклонено: ' + errorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  async function restoreCareer(): Promise<void> {
    if (working) return;
    setWorking(true);
    try {
      const restored=await loadInitialCareer(storedId||CAREER_ID);
      const restoredMode=modeForSaved(restored);
      if(restoredMode===null){
        setMessage('Восстановление отклонено: неизвестная или изменённая версия игрового набора.');
        return;
      }
      const restoredCatalog=catalogs[restoredMode];
      if (!restoredCatalog.clubs.some(entry => entry.id === restored.selectedClubId)) {
        setMessage('Восстановление отклонено: клуб отсутствует в тестовой базе. Текущее состояние не изменено.');
        return;
      }
      setMode(restoredMode);
      setCareer(restored);
      switchWorkspace('season');
      setManager(null);
      setSelectedClubId(restored.selectedClubId);
      setStoredId(restored.careerId);
      setMessage('Стартовая карьера восстановлена и проверена по SHA-256.');
    } catch (error) {
      setMessage('Восстановление отклонено: ' + errorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  async function downloadCareer(): Promise<void> {
    if (!career || working) return;
    setWorking(true);
    try {
      const json = await exportInitialCareer(career);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = career.careerId===CAREER_ID?
        'footclubsim-initial-career.json':
        'footclubsim-'+career.careerId+'.json';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Файл JSON экспортирован. Он содержит только стартовую карьеру, без сыгранных матчей.');
    } catch (error) {
      setMessage('Экспорт отклонён: ' + errorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  async function downloadFullCareer():Promise<void>{
    if(!career||working)return;
    setWorking(true);
    try{
      const json=await exportM1V188FullCareerBackup(career.careerId);
      const url=URL.createObjectURL(new Blob([json],
        {type:'application/json'}));
      const anchor=document.createElement('a');
      anchor.href=url;
      anchor.download='footclubsim-'+career.careerId+'-full-career.json';
      document.body.append(anchor);anchor.click();anchor.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage('Полный архив создан: стартовая карьера и все сыгранные матчи. Храните файл отдельно от браузера.');
    }catch(error){
      setMessage('Полный экспорт не выполнен: '+errorMessage(error)+
        '. Сначала откройте сезон, если он ещё не создан.');
    }finally{setWorking(false);}
  }

  /** Inspect an OS-selected file before any restore; never write to IndexedDB. */
  async function verifyFullCareer(event:ChangeEvent<HTMLInputElement>):Promise<void>{
    const file=event.currentTarget.files?.[0];
    event.currentTarget.value='';
    if(!file||working)return;
    if(file.size>150_000_000){
      setMessage('Проверка полного архива отклонена: файл слишком большой. Данные не изменены.');
      return;
    }
    setWorking(true);
    try{
      const result=await decodeM1V188FullCareerBackup(
        await file.text(),[legacyCatalog,ligaCatalog,personnelCatalog,registeredNadirCatalog,twoClubCatalog,fullPersonnelCatalog]);
      setMessage('Выбранный полный архив проверен: '+
        result.journal.revision+' из 240 матчей. '+
        (result.extra?'Дополнительных матчей: '+result.extra.revision+'. ':'')+
        'SHA-256 и журнал совпали. '+
        'Данные браузера не изменены. Проверка не подтверждает, что Safari сохранил файл на диске.');
    }catch(error){
      setMessage('Проверка полного архива отклонена: '+
        errorMessage(error)+'. Данные браузера не изменены.');
    }finally{setWorking(false);}
  }

  async function importFullCareer(event:ChangeEvent<HTMLInputElement>):Promise<void>{
    const file=event.currentTarget.files?.[0];
    event.currentTarget.value='';
    if(!file||working)return;
    if(file.size>150_000_000){
      setMessage('Импорт полного архива отклонён: файл слишком большой.');
      return;
    }
    setWorking(true);
    try{
      const restored=await restoreM1V188FullCareerBackup(
        await file.text(),[legacyCatalog,ligaCatalog,personnelCatalog,registeredNadirCatalog,twoClubCatalog,fullPersonnelCatalog]);
      const restoredMode=modeForSaved(restored.initial);
      if(restoredMode===null)throw Error('Неверный игровой набор');
      setMode(restoredMode);setCareer(restored.initial);
      switchWorkspace('season');
      setManager(null);
      setSelectedClubId(restored.initial.selectedClubId);
      setStoredId(restored.initial.careerId);
      await refreshStoredCareers();
      setMessage('Полная карьера восстановлена. Сыграно матчей: '+
        restored.journal.revision+' из 240. '+
        (restored.extra?'Дополнительных матчей: '+restored.extra.revision+'. ':'')+
        'Можно продолжать сезон.');
    }catch(error){
      setMessage('Импорт полного архива отклонён: '+errorMessage(error)+
        '. Существующие сохранения не перезаписаны.');
    }finally{setWorking(false);}
  }

  async function importCareer(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || working) return;
    if (file.size > 5_000_000) {
      setMessage('Импорт отклонён: файл превышает 5 МБ.');
      return;
    }
    setWorking(true);
    try {
      const imported = await importInitialCareer(await file.text());
      if (!imported.ok) {
        setMessage('Импорт отклонён: ' + imported.error + '. Текущее состояние не изменено.');
        return;
      }
      const importedMode=modeForSaved(imported.value);
      if(importedMode===null){
        setMessage('Импорт отклонён: неизвестная версия игрового набора.');
        return;
      }
      if(importedMode==='demo'&&imported.value.careerId!==CAREER_ID||
          importedMode!=='demo'&&
          !imported.value.careerId.startsWith('lp-career-')){
        setMessage('Импорт отклонён: идентификатор карьеры отличается. Текущее состояние не изменено.');
        return;
      }
      const importedCatalog=catalogs[importedMode];
      if (!importedCatalog.clubs.some(entry => entry.id === imported.value.selectedClubId)) {
        setMessage('Импорт отклонён: клуб отсутствует в тестовой базе. Текущее состояние не изменено.');
        return;
      }
      setMode(importedMode);
      setCareer(imported.value);
      switchWorkspace('season');
      setManager(null);
      setSelectedClubId(imported.value.selectedClubId);
      setStoredId(imported.value.careerId);
      setMessage('Стартовая карьера проверена и загружена в память, без перезаписи IndexedDB.');
    } catch (error) {
      setMessage('Ошибка импорта: ' + errorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  function switchWorkspace(next:'setup'|'season'):void{
    setActiveTab(next);
    // A section change must not leave the viewport halfway down an old tab.
    window.scrollTo({top:0,behavior:'auto'});
  }

  function onTabKeyDown(event:ReactKeyboardEvent<HTMLButtonElement>):void{
    if(!career)return;
    const next=event.key==='Home'?'setup':
      event.key==='End'?'season':
      event.key==='ArrowLeft'||event.key==='ArrowRight'?
        activeTab==='setup'?'season':'setup':null;
    if(next===null)return;
    event.preventDefault();
    switchWorkspace(next);
    (next==='setup'?setupTabRef:seasonTabRef).current?.focus();
  }

  return (
    <main className={career?'shell has-career':'shell'} data-club-theme={clubTheme} data-active-workspace={activeTab} data-entry-view={entryView}>
      <header className="masthead">
        <div className="brand"><span className="brand-mark" aria-hidden="true">FC</span>
          <span>FootClubSim</span></div>
        <div className="workspace-context">
          {career&&<span className="workspace-club">
            {mode!=='demo'&&LIGA_PRIKOLOV_IDENTITIES.filter(identity=>
              identity.id===career.selectedClubId).map(identity=>
              <ClubBadge key={identity.id} club={identity} size={30}/>)}
            <strong>{club.displayName} · Сезон 1</strong>
          </span>}
          <label className="workspace-theme">
            Оформление игры
            <select id="club-theme" value={clubTheme}
              onChange={event=>changeClubTheme(event.target.value==='light'?'light':'dark')}>
              <option value="dark">Тёмное</option>
              <option value="light">Светлое</option>
            </select>
          </label>
          <span className="edition">Игровая сборка · M2</span>
        </div>
      </header>

      <nav className="workspace-tabs" role="tablist" aria-label="Разделы карьеры" hidden={!career}>
        <button ref={setupTabRef} id="workspace-setup-tab" type="button"
          role="tab" aria-controls="workspace-setup" aria-selected={activeTab==='setup'}
          tabIndex={activeTab==='setup'?0:-1} onKeyDown={onTabKeyDown}
          onClick={()=>switchWorkspace('setup')}>Тренер и клуб</button>
        <button ref={seasonTabRef} id="workspace-season-tab" type="button"
          role="tab" aria-controls="workspace-season" aria-selected={activeTab==='season'}
          tabIndex={activeTab==='season'?0:-1} onKeyDown={onTabKeyDown}
          disabled={!career} onClick={()=>switchWorkspace('season')}>Сезон</button>
      </nav>

      {!career&&entryView==='saves'&&<div className="entry-stepbar entry-back"><button type="button" className="secondary-button" disabled={working} onClick={returnToMenu}>Главное меню</button><h1>Загрузить карьеру</h1></div>}
      <details ref={storageRef} className="panel workspace-storage">
        <summary>Сохранения и архивы</summary>
        <div className="workspace-storage-inner">
        <section aria-labelledby="save-title">
          <h2 id="save-title">Сохранения</h2>
          <p className="subtle">Стартовое состояние хранится локально. Уже записанная карьера не перезаписывается.</p>
          <p className="subtle">Обычный JSON сохраняет только начальные данные. Полный архив включает и журнал матчей; храните его вне браузера.</p>
          <label htmlFor="career-saved-select">Сохранённые карьеры</label>
          <select id="career-saved-select" value={storedId}
            onChange={event=>setStoredId(event.target.value)}
            disabled={working}>
            <option value="">Сохранение не выбрано</option>
            {storedId&&!storedPage.ids.includes(storedId)&&
              <option value={storedId}>{career?.careerId===storedId?
                'Текущая карьера':'Выбранная карьера · '+storedId.slice(-12)}</option>}
            {storedPage.ids.map(id=><option key={id} value={id}>
              {id===CAREER_ID?'Демокарьера M0':
                'Лига приколов · '+id.slice(-12)}
            </option>)}
          </select>
          {(storedPage.after!==null||storedPage.nextAfter!==null)&&
            <div className="button-stack">
              <button type="button" disabled={working||storedPage.after===null}
                onClick={()=>void refreshStoredCareers()}>Первые 64</button>
              <button type="button" disabled={working||storedPage.nextAfter===null}
                onClick={()=>void refreshStoredCareers(storedPage.nextAfter)}>Следующие 64</button>
            </div>}
          {storedListError&&<p role="status">{storedListError}</p>}
          <div className="button-stack">
            <button type="button" onClick={() => void saveCareer()} disabled={!career || working}>Сохранить в браузере</button>
            <button type="button" onClick={() => void restoreCareer()} disabled={working}>Восстановить из браузера</button>
            <button type="button" onClick={() => void downloadCareer()} disabled={!career || working}>Экспортировать JSON</button>
            <button type="button" onClick={() => void downloadFullCareer()} disabled={!career || working}>Скачать полную карьеру</button>
          </div>
          <label className="file-label" htmlFor="import-file">Импортировать JSON</label>
          <input id="import-file" type="file" accept=".json,application/json" onChange={event => void importCareer(event)} disabled={working} />
          <label className="file-label" htmlFor="verify-full-file">Проверить скачанный полный архив без восстановления</label>
          <input id="verify-full-file" type="file" accept=".json,application/json" onChange={event => void verifyFullCareer(event)} disabled={working} />
          <p className="subtle">Выберите файл, который действительно появился в загрузках Safari или другого браузера. Проверка не изменяет сохранения.</p>
          <label className="file-label" htmlFor="import-full-file">Восстановить полную карьеру</label>
          <input id="import-full-file" type="file" accept=".json,application/json" onChange={event => void importFullCareer(event)} disabled={working} />
        </section>
        </div>
      </details>

      <div id="workspace-setup" role="tabpanel" aria-labelledby="workspace-setup-tab"
        hidden={activeTab!=='setup'}>
      {!career&&<section className="entry-menu" aria-labelledby="entry-title" hidden={entryView!=='menu'}>
        <div className="entry-menu-copy">
          <p className="eyebrow">Футбольный менеджер · Лига приколов</p>
          <h1 id="entry-title">FootClubSim<span>Начните свою карьеру</span></h1>
          <p>Ваш клуб. Ваши решения. Ваш сезон.</p>
          <div className="entry-menu-actions">
            <button type="button" id="entry-new-game" disabled={working} onClick={()=>{
              setEntryView('wizard');
              if(storageRef.current)storageRef.current.open=false;
            }}>Новая игра <span aria-hidden="true">→</span></button>
            <button type="button" className="secondary-button" disabled={working} onClick={openSavedCareers}>Загрузить карьеру <span aria-hidden="true">→</span></button>
          </div>
          <p className="entry-save-note">{storedPage.ids.length>0?'В браузере есть сохранённые карьеры.':'Начните новый сезон или восстановите карьеру из файла.'}</p>
          <p className="subtle">Игровая сборка M2 · один сезон. Составы вымышленные.</p>
        </div>
        <div className="entry-league" aria-label="Лига приколов">
          <div className="entry-pitch" aria-hidden="true"><div className="entry-pitch-line"/><div className="entry-pitch-circle"/>
            <div className="entry-pitch-badges">
              {LIGA_PRIKOLOV_IDENTITIES.map(identity=><ClubBadge key={identity.id} club={identity} size={48}/>)}
            </div>
          </div>
          <div className="entry-league-meta"><strong>Лига приколов</strong><span>{ligaCatalog.clubs.length} клубов · {rounds.length} туров · {rounds.reduce((sum,round)=>sum+round.fixtures.length,0)} матчей</span></div>
        </div>
      </section>}
      <div className="entry-wizard" data-entry-step={career?'active':manager?'club':'manager'} hidden={!career&&entryView!=='wizard'}>
      {!career&&<div className="entry-stepbar">
        <button type="button" className="secondary-button" disabled={working} onClick={returnToMenu}>Главное меню</button>
        <h1 ref={entryHeading} tabIndex={-1}>Новая карьера</h1>
        <ol aria-label="Этапы создания карьеры">
          <li aria-current={!manager?'step':undefined}>1. Тренер</li>
          <li aria-current={manager?'step':undefined}>2. Клуб</li>
        </ol>
      </div>}
      <section className="hero" aria-labelledby="welcome" hidden={!career}>
        <p className="eyebrow">Карьера · {mode!=='demo'?'Лига приколов':'Учебная лига'}</p>
        <h1 id="welcome">{career?'Управление клубом':'Начните свою карьеру'}</h1>
        <p>{career?
          'Ваш тренер, выбранный клуб и настройки карьеры. Вернитесь в раздел «Сезон», чтобы подготовиться к следующему матчу.':
          'Создайте тренера, выберите клуб и проведите сезон «Лиги приколов». Управляйте составом и тактикой, вмешивайтесь в матчи и боритесь за место в чемпионате.'}</p>
        <button type="button" className="setup-save-shortcut secondary-button" onClick={openSavedCareers}>Открыть сохранения</button>
      </section>

      <div className="setup-layout">
      <div className="setup-primary">
      {!career && !manager && <ManagerProfileSetup disabled={working}
        onConfirm={profile => {
          setManager(profile);
          setMessage('Тренер подтверждён. Теперь выберите клуб.');
        }} />}

      <div className="setup-club" hidden={!career&&!manager}>
        <section className="panel" aria-labelledby="club-title">
          <h2 id="club-title">2. Ваш клуб</h2>
          {!career && !manager && <p className="subtle">Сначала подтвердите профиль тренера.</p>}
          {manager && <p>Тренер: <strong>{manager.displayName}</strong></p>}
          <label htmlFor="pack-select">Игровой набор</label>
          <select id="pack-select" ref={packSelect} value={mode} disabled={working || !manager}
            onChange={event=>switchPack(event.target.value as PackMode)}>
            <option value="registered-league">Лига приколов · полный состав (рекомендуется)</option>
            <optgroup label="Предыдущие тестовые наборы">
              <option value="registered-two-clubs">Лига приколов · «Надир» и «Зеленобер» с заявками</option>
              <option value="registered-nadir">Лига приколов · «Надир» с заявкой</option>
              <option value="personnel">Лига приколов · новый состав «Надира»</option>
              <option value="liga">Лига приколов · прежний тестовый состав</option>
              <option value="demo">Учебная лига (совместимость)</option>
            </optgroup>
          </select>
          <p className="subtle">{mode==='registered-league'?
            'Основной игровой набор: 416 вымышленных футболистов и 140 сотрудников всех 16 клубов. Игровые биографии, заявки и характеристики. Численные лимиты проверены; полная приёмка правил ещё впереди.':
            mode==='registered-two-clubs'?
            'Два обновлённых клуба: «Надир» и «Зеленобер», игровые заявки и персонал. Остальные 14 клубов используют прежние вымышленные составы.':
            mode==='registered-nadir'?
            'Игровая заявка «Надира»: даты рождения, гражданство и списки 3А/3Б. Проверены численные лимиты; остальные клубы пока используют прежние вымышленные составы.':
            mode==='personnel'?
            'Новый тестовый состав «Надира»: 26 утверждённых вымышленных футболистов и 20 сотрудников. Позиции, навыки и допуск — игровые параметры. Остальные клубы пока используют прежние вымышленные составы.':
            mode==='liga'?'Прежний тестовый состав: 23 вымышленных футболиста в каждом клубе. Для совместимости с предыдущими карьерами.':
            'Отдельный учебный набор для ранее созданных карьер.'}</p>
          <label htmlFor="club-select">Выберите команду</label>
          <select id="club-select" value={selectedClubId} disabled={working || !manager}
            onChange={event => {
              setSelectedClubId(event.target.value);
              setCareer(null);
              setStoredId('');
              setMessage('Выбран другой клуб. Создайте новую карьеру: уже сохранённые сезоны не изменятся.');
            }}>
            {catalog.clubs.map(entry =>
              <option key={entry.id} value={entry.id}>{entry.displayName}</option>)}
          </select>
          {mode!=='demo'&&<div className="selected-club-badge">
            {LIGA_PRIKOLOV_IDENTITIES.filter(identity=>
              identity.id===selectedClubId).map(identity=>
              <ClubBadge key={identity.id} club={identity} size={66} />)}
            <strong>{club.displayName}</strong>
          </div>}
          <p className="subtle">В составе: {club.registeredPlayerIds.length} футболистов.</p>
          <div className="button-stack">
            {career ? <button type="button" onClick={startNewCareer} disabled={working}>
              Новая карьера
            </button> : <button type="button" onClick={createCareer}
              disabled={working || !manager || fixtureErrors.length > 0}>
              Создать стартовую карьеру
            </button>}
            {manager && <button type="button" className="secondary-button" disabled={working}
              onClick={() => { setManager(null); setMessage(WELCOME_MESSAGE); }}>
              Выбрать другого тренера
            </button>}
          </div>
          {career && <div className="career-info">
            <strong>Активная карьера</strong>
            <span>Клуб: {catalog.clubs.find(entry => entry.id === career.selectedClubId)?.displayName}</span>
            <span className="subtle career-technical">Ревизия {career.revision} · формат сохранения {career.saveSchemaVersion} (начальные данные)</span>
            {career.managerProfile && <SavedManagerProfile profile={career.managerProfile} />}
          </div>}
        </section>


      </div>

      </div>
      <aside className="setup-sidebar" aria-label="Лига и календарь" hidden={!career&&!manager}>
      <section className="metrics" aria-label="Чемпионат">
        <div><strong>{catalog.clubs.length}</strong><span>клубов</span></div>
        <div><strong>{catalog.players.length}</strong><span>футболистов</span></div>
        <div><strong>{rounds.length}</strong><span>туров</span></div>
        <div><strong>{rounds.reduce((sum, round) => sum + round.fixtures.length, 0)}</strong><span>матчей в календаре</span></div>
      </section>

      <details className="panel identities-details">
        <summary>Клубы «Лиги приколов» · утверждённые эмблемы</summary>
        <p className="subtle">{mode!=='demo'?
          'Шестнадцать вымышленных клубов с оригинальными эмблемами. Футболисты пока вымышленные, не реальные заявки РПЛ.':
          'Эмблемы основной игровой лиги. Учебная карьера использует отдельный набор команд.'}</p>
        <div className="club-identity-grid">
          {LIGA_PRIKOLOV_IDENTITIES.map(entry => <div className="club-identity" key={entry.id}>
            <ClubBadge club={entry} size={58} />
            <span>{entry.name}</span>
          </div>)}
        </div>
      </details>

      {!career&&<section className="panel" aria-labelledby="schedule-title">
        <h2 id="schedule-title">Календарь · тур {firstRound.number}</h2>
        <p className="subtle">Тестовое двухкруговое расписание. Это не официальный календарь РПЛ.</p>
        <ol className="matches">
          {firstRound.fixtures.map(fixture => <li key={fixture.id}>
            <span>{catalog.clubs.find(entry => entry.id === fixture.homeClubId)?.displayName}</span>
            <span className="versus">vs</span>
            <span>{catalog.clubs.find(entry => entry.id === fixture.awayClubId)?.displayName}</span>
          </li>)}
        </ol>
      </section>}
      </aside>
      </div>
      </div>
      </div>

      <div id="workspace-season" role="tabpanel" aria-labelledby="workspace-season-tab"
        hidden={activeTab!=='season'}>
      {career && <M1LeagueSeason key={career.careerId}
        career={career} disabled={working}
        onCareerStored={()=>{
          void refreshStoredCareers();
        }} />}
      {career && <details className="panel technical-tests">
        <summary>Для разработчиков · проверочные сценарии</summary>
        <p className="subtle">Два отдельных старых журнала для регрессионных проверок. Они не изменяют сезон выше.</p>
        <M1Playtest key={'v8:'+career.careerId} career={career} disabled={working} />
        <M1DensePlaytest key={'v120:'+career.careerId} career={career} disabled={working} />
      </details>}



      </div>

      <p className="status" role="status" aria-live="polite">{fixtureErrors.length ?
        'Календарь некорректен: ' + fixtureErrors[0]!.code : message}</p>
      <footer className="preview-footer">
        <strong>FootClubSim · игровая сборка M2</strong>
        <p>Доступен один сезон: состав, тактика, замены, результаты и таблица.
          Трансферы, финансы и многолетняя карьера ещё в разработке.
          Футболисты вымышленные; правила РПЛ реализованы частично.</p>
        <p>Карьеры сохраняются в этом браузере. Для переноса и резервной копии
          используйте полный архив в разделе «Сохранения и архивы».</p>
      </footer>
    </main>
  );
}
