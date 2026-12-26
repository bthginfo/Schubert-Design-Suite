<script lang="ts">
  import {onMount,tick,untrack,type Component} from 'svelte';
  import {navigating,page} from '$app/state';
  import {appearanceStyle,defaultAppearance,surfacePalette} from '@schubert/contracts';
  import type {AppData} from '#lib/client/types.ts';
  import {permitted,recordName,request} from '#lib/client/api.ts';
  import {areaGroups,permissionGroups,phoneTargets,type AreaGroup} from '#lib/client/navigation.ts';
  import {clearActiveTimeScope,pendingTimeCount} from '#lib/client/offline-time.ts';
  import {forgetRecords,rememberRecord} from '#lib/client/recent.ts';
  import {lateCommands} from '#lib/client/late-command.svelte.ts';
  import {photoQueue} from '#lib/client/photo-queue.ts';
  import Rail from '#lib/components/frame/Rail.svelte';
  import PhoneBar from '#lib/components/frame/PhoneBar.svelte';
  import UnsentTimes from '#lib/components/frame/UnsentTimes.svelte';
  import UndoToast from '#lib/components/ui/UndoToast.svelte';
  import ActiveTime from '#lib/components/ActiveTime.svelte';
  import AssignmentWorkspace from '#lib/components/AssignmentWorkspace.svelte';
  import Assistant from '#lib/components/Assistant.svelte';
  import Auth from '#lib/components/Auth.svelte';
  import CustomerWorkspace from '#lib/components/CustomerWorkspace.svelte';
  import Dashboard from '#lib/components/Dashboard.svelte';
  import FeedbackWidget from '#lib/components/FeedbackWidget.svelte';
  import Help from '#lib/components/Help.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Onboarding from '#lib/components/Onboarding.svelte';
  import Portal from '#lib/components/Portal.svelte';
  import RecordDetail from '#lib/components/RecordDetail.svelte';
  import RecordList from '#lib/components/RecordList.svelte';
  import Reports from '#lib/components/Reports.svelte';
  import SectionNavigation from '#lib/components/SectionNavigation.svelte';
  import Settings from '#lib/components/Settings.svelte';
  import SharedPlan from '#lib/components/SharedPlan.svelte';
  import StudioOpening from '#lib/components/studio/StudioOpening.svelte';
  import TimeView from '#lib/components/TimeView.svelte';
  import Withdrawal from '#lib/components/Withdrawal.svelte';
  import WorkspaceHub from '#lib/components/WorkspaceHub.svelte';
  import WorkspaceSearch from '#lib/components/WorkspaceSearch.svelte';

  let {data}:{data:AppData}=$props();
  let mounted=$state(false),phone=$state(false),tablet=$state(false),online=$state(true);
  let menuOpen=$state(false),collapsed=$state(false),peeking=$state(false);
  let error=$state(''),unsent=$state(0),leaving=$state(false),askBeforeLeaving=$state(false);

  /* ------------------------------------------------------------- Where am I */
  const segments=$derived(page.url.pathname.split('/').filter(Boolean));
  const slug=$derived(data.path?.split('/').filter(Boolean)[0]||'');
  const inStudio=$derived(data.view==='studio'&&segments.length>1);
  const canRead=(permission:string)=>permitted(data,permission)||permitted(data,permission+'.read');
  /** The server names every area this person may open, also those with a narrower right than the department's. */
  const canOpen=(item:{slug:string;permission:string})=>canRead(item.permission)||!!data.navigation?.some((area:{slug:string})=>area.slug===item.slug);
  const listed=(area:{slug:string})=>areaGroups.some(group=>group.href==='/'+area.slug||group.items.some(item=>item.slug===area.slug));
  const nowhere:AreaGroup={key:'none',label:'Seite nicht verfügbar',icon:'alert',href:'',permissions:[],items:[]};
  const activeGroup=$derived(areaGroups.find(group=>group.href==='/'+slug||group.items.some(item=>item.slug===slug))
    ||areaGroups.find(group=>group.key===permissionGroups[data.module?.permission?.split('.')[0]||''])
    ||(data.view==='error'?nowhere:areaGroups[0]!));
  const areas=$derived([...activeGroup.items.filter(canOpen),...(data.navigation||[]).filter((item:any)=>permissionGroups[item.permission?.split('.')[0]]===activeGroup.key&&!listed(item))]);
  const groups=$derived(areaGroups.filter(group=>group.key==='today'||group.permissions.some(canRead)));
  function hrefOf(group:AreaGroup){
    if(group.href==='/dispatch'&&!canRead('dispatch')&&canRead('hr'))return '/leave';
    if(['/office','/purchasing'].includes(group.href))return group.href;
    const known=group.items.some(item=>item.slug===group.href.slice(1)&&canRead(item.permission));
    return group.items.length&&!known?'/'+(group.items.find(item=>canRead(item.permission))?.slug||''):group.href;
  }
  const targets=$derived(phoneTargets(data.context?.role,(permission,exact)=>exact?permitted(data,permission):canRead(permission)));
  /** Pages of their own (today, help, an open plan) belong to no section and need no section switch. */
  const standalone=$derived(['dashboard','help','assignment'].includes(data.view)||['account','tasks','notifications'].includes(slug)||inStudio);
  /** Going back returns to the list as it was left: same search, same filter. */
  const lists=new Map<string,string>();
  $effect(()=>{if(data.view!=='list'||!slug)return;const left=new URL(page.url.href);left.searchParams.delete('create');lists.set(slug,left.pathname+left.search);});
  const back=$derived(data.view==='assignment'?{href:'/',label:'Heute'}
    :data.view==='detail'&&data.module?{href:lists.get(slug)??'/'+slug,label:data.module.label}
    :inStudio?{href:lists.get(slug)??'/studio',label:'Planungen'}:null);
  /** What was opened last comes first in the search. Only this device keeps the list. */
  $effect(()=>{
    const record=data.view==='detail'||inStudio?data.detail:null;
    if(record?.id&&record.id===segments[1])rememberRecord(data.user?.id,{href:'/'+slug+'/'+record.id,label:recordName(record,data),kind:inStudio?'Planung':data.module?.singular??'Eintrag',...(record.customer_name?{note:record.customer_name}:{})});
  });
  const theme=$derived(data.summary?.appearance?.mode??defaultAppearance.mode);
  const accent=$derived(data.summary?.appearance?.accent??defaultAppearance.accent);
  const open=$derived(['login','setup','withdrawal','portal','share'].includes(data.view)||data.path==='withdrawal');
  const pageTitle=$derived(data.view==='login'?'Anmelden':data.view==='setup'?'Einrichtung':data.module?.label
    ||({workspace:data.summary?.workspace?.title||'Arbeitsbereich',dashboard:'Heute',time:'Meine Zeit',assignment:'Einsatz',studio:'Planungsstudio',reports:'Auswertungen',help:'Hilfe & Einführung',settings:'Betrieb & Verwaltung',portal:'Ihr Projektbereich',share:data.summary?.share?.name||'Planung ansehen',withdrawal:'Widerruf übermitteln',error:'Seite nicht verfügbar'} as Record<string,string>)[data.view]||'Arbeitsbereich');

  /* ------------------------------------------------------------------ Rail */
  /** Tablets and the drawing table start narrow; an opened rail lies over the work there. */
  const narrow=$derived(tablet||inStudio);
  const compact=$derived(!phone&&(narrow?!peeking:collapsed));
  const railOver=$derived(!phone&&narrow&&peeking);
  const preferenceKey=(userId:string)=>`schubert:navigation:${encodeURIComponent(userId)}`;
  $effect(()=>{if(!mounted)return;const userId=data.user?.id;untrack(()=>{try{collapsed=!!userId&&localStorage.getItem(preferenceKey(userId))==='collapsed';}catch{collapsed=false;}});});
  function toggleRail(){
    if(narrow){peeking=!peeking;return;}
    collapsed=!collapsed;
    try{if(data.user?.id)localStorage.setItem(preferenceKey(data.user.id),collapsed?'collapsed':'expanded');}catch{/* The layout remains usable when device storage is disabled. */}
  }
  let menuTrigger:HTMLButtonElement|null=null;
  function toggleMenu(trigger:HTMLButtonElement){if(menuOpen)closeMenu();else{menuTrigger=trigger;menuOpen=true;}}
  function closeMenu(){menuOpen=false;void tick().then(()=>menuTrigger?.focus({preventScroll:true}));}
  async function openFeedback(){menuOpen=false;await tick();window.dispatchEvent(new Event('schubert:feedback:open'));}
  $effect(()=>{if(page.url.pathname){menuOpen=false;peeking=false;}});
  onMount(()=>{
    mounted=true;
    const small=matchMedia('(max-width:760px)'),medium=matchMedia('(max-width:1180px)');
    const resize=()=>{
      // Someone who was in the rail when the window became narrow keeps it, now as a sheet.
      if(small.matches&&!phone&&document.activeElement?.closest('#workspace-sidebar'))menuOpen=true;
      if(!small.matches)menuOpen=false;
      phone=small.matches;tablet=medium.matches;
    };
    const connection=()=>{online=navigator.onLine;};
    resize();connection();
    small.addEventListener('change',resize);medium.addEventListener('change',resize);
    addEventListener('online',connection);addEventListener('offline',connection);
    return()=>{small.removeEventListener('change',resize);medium.removeEventListener('change',resize);removeEventListener('online',connection);removeEventListener('offline',connection);};
  });
  function keys(event:KeyboardEvent){if(event.key!=='Escape'||event.defaultPrevented)return;if(phone&&menuOpen)closeMenu();else if(railOver)peeking=false;}

  /* ---------------------------------------------------------------- Studio */
  let attempt=$state(0);
  const attempts=new Map<string,Promise<{default:Component<{data:AppData}>}>>();
  function loadStudio(number:number,home:boolean){const key=number+':'+home;let loading=attempts.get(key);if(!loading){loading=home?import('#lib/components/studio/StudioHome.svelte'):import('#lib/components/Studio.svelte');attempts.clear();attempts.set(key,loading);}return loading;}

  /* --------------------------------------------------------------- Sign out */
  const unsentPhotos=$derived($photoQueue.photos.filter(item=>item.userId===data.user?.id));
  async function logout(force=false){
    if(!data.user||leaving)return;
    error='';
    try{
      if(!force){unsent=await pendingTimeCount(data.user.id).catch(()=>0);if(unsent||unsentPhotos.length){askBeforeLeaving=true;return;}}
      leaving=true;
      // What was ticked off a moment ago can still be taken back and is therefore not sent yet; it needs this session.
      if(lateCommands.offered){await lateCommands.flush();if(lateCommands.problem){askBeforeLeaving=false;return;}}
      await request('/api/auth/sign-out',{});
      clearActiveTimeScope();
      // Given up knowingly; left in the queue, the browser would ask the same question again.
      for(const photo of unsentPhotos)photoQueue.remove(photo.id);
      for(const key of Object.keys(sessionStorage))if(key.startsWith('schubert-studio:'))sessionStorage.removeItem(key);
      forgetRecords(data.user.id);
      window.location.assign('/');
    }catch(cause){error=cause instanceof Error?cause.message:'Abmelden fehlgeschlagen.';askBeforeLeaving=false;}finally{leaving=false;}
  }
</script>
<svelte:window onkeydown={keys}/>
<svelte:head>
  <title>{pageTitle} · SCHUBERT</title>
  <meta name="description" content="Der gemeinsame Arbeitsbereich für Schubert: Beratung, Planung, Büro, Werkstatt und Baustelle."/>
  <meta name="robots" content="noindex,nofollow"/>
  {#if open||theme==='system'}
    <meta name="theme-color" media="(prefers-color-scheme: light)" content={surfacePalette.light.canvas}/>
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content={surfacePalette.dark.canvas}/>
  {:else}<meta name="theme-color" content={surfacePalette[theme==='dark'?'dark':'light'].canvas}/>{/if}
  <link rel="manifest" href="/manifest.webmanifest"/>
</svelte:head>
{#if navigating.to}<div class="loading-bar" role="progressbar" aria-label="Arbeitsbereich wird geladen"></div>{/if}
{#if open}
  <div class="public-theme" style={appearanceStyle({accent:defaultAppearance.accent,mode:'system'})}>
    {#if data.view==='share'}<SharedPlan share={data.summary.share} token={data.path.slice('ansicht/'.length)}/>
    {:else if data.view==='login'||data.view==='setup'}<Auth {data}/>
    {:else if data.view==='portal'&&data.path!=='withdrawal'}<Portal {data}/>
    {:else}<Withdrawal available={data.summary?.intakeAvailable!==false}/>{/if}
  </div>
{:else}
  <div class="app-shell" class:rail-compact={compact} class:rail-over={railOver} inert={!mounted} aria-busy={!mounted} data-sidebar-collapsed={compact} data-appearance-mode={theme} data-appearance-accent={accent} style={appearanceStyle({accent,mode:theme})}>
    <a class="skip-link" href="#main-content">Zum Inhalt springen</a>
    {#if menuOpen}<button class="mobile-menu-backdrop" tabindex="-1" aria-label="Navigation schließen" onclick={closeMenu}></button>
    {:else if railOver}<button class="rail-backdrop" tabindex="-1" aria-label="Seitenleiste einklappen" onclick={()=>peeking=false}></button>{/if}
    <Rail {data} {slug} {groups} active={activeGroup.key} {areas} {hrefOf} {compact} {phone} open={menuOpen} ontoggle={toggleRail} onclose={closeMenu} onfeedback={openFeedback} onlogout={()=>logout()}/>
    <div class="main-wrap">
      <header class="topbar">
        <div class="topbar-place">
          {#if back}<a class="breadcrumb-back" href={back.href} aria-label={'Zurück zu '+back.label}><Icon name="chevron" size={18}/><span>{back.label}</span></a>
          {:else if areas.length>1&&!standalone&&(compact||phone)}<SectionNavigation items={areas} active={slug} label={activeGroup.label} short={activeGroup.short}/>
          {:else}<a class="topbar-brand brand-name" href="/" title="Zur Tagesübersicht">SCHUBERT</a>{/if}
        </div>
        {#if data.summary?.trainingMode&&(phone||!mounted)}<a class="training-chip" href="/help?from=test" title="Beispieldaten zum Ausprobieren. Hinweise zum Testen öffnen." aria-label="Testbetrieb: Beispieldaten für den Test, Hinweise öffnen">Test<span class="rest">betrieb</span></a>{/if}
        <div class="topbar-tools">
        <WorkspaceSearch {data} {groups} {hrefOf}/>
        <div class="top-actions">
          {#if data.view!=='time'}<ActiveTime {data}/>{/if}
          {#if !online}<span class="online-indicator" role="status"><span class="online-dot"></span>Ohne Netz</span>{/if}
          <a class="icon-button desktop-only" href={'/help?from='+encodeURIComponent(slug)+(slug==='settings'&&page.url.searchParams.get('tab')?'&tab='+encodeURIComponent(page.url.searchParams.get('tab')!):'')} aria-label="Hilfe zu dieser Seite" title="Hilfe zu dieser Seite"><Icon name="help"/></a>
          {#if canRead('tasks')}<a class="icon-button" class:notification-link={!!data.summary?.unreadNotifications} href="/notifications" aria-label="Mitteilungen öffnen" title="Mitteilungen"><Icon name="bell"/></a>{/if}
        </div>
        </div>
      </header>
      <main id="main-content" class="page-content">
        {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
        {#if data.error&&data.view!=='error'}<div class="notice error" role="alert"><Icon name="alert"/><div class="notice-content"><div class="notice-title">Der Arbeitsbereich konnte nicht vollständig geladen werden</div><p>{data.error}</p><button class="btn small mt" onclick={()=>window.location.reload()}>Erneut laden</button></div></div>{/if}
        {#if data.view==='help'}<Help {data}/>
        {:else if data.view==='workspace'}<WorkspaceHub {data}/>
        {:else if data.view==='dashboard'}<Dashboard {data}/>
        {:else if data.view==='assignment'}<AssignmentWorkspace {data}/>
        {:else if data.module?.slug==='manufacturer-assets'}{#await import('#lib/components/ManufacturerAssets.svelte') then library}{@const ManufacturerAssets=library.default}<ManufacturerAssets {data}/>{/await}
        {:else if data.view==='list'&&data.module}{#key data.module.slug}<RecordList {data}/>{/key}
        {:else if data.view==='detail'&&data.module&&data.detail}{#key data.detail.id}{#if data.module.slug==='customers'}<CustomerWorkspace {data}/>{:else}<RecordDetail {data}/>{/if}{/key}
        {:else if data.view==='time'}<TimeView {data}/>
        {:else if data.view==='reports'}<Reports {data}/>
        {:else if data.view==='settings'}<Settings {data}/>
        {:else if data.view==='studio'&&data.StudioHome&&!data.detail}{@const Home=data.StudioHome}<Home {data}/>
        {:else if data.view==='studio'}
          {#await loadStudio(attempt,!data.detail)}<StudioOpening {data}/>
          {:then studio}{@const Studio=studio.default}<Studio {data}/>
          {:catch}<div class="notice error" role="alert"><Icon name="alert"/><div class="notice-content"><div class="notice-title">Das Planungsstudio konnte nicht geöffnet werden</div><p>Prüfen Sie Ihre Verbindung und versuchen Sie es erneut. Gespeicherte Planstände bleiben erhalten.</p><div class="inline-actions mt"><button class="btn primary" onclick={()=>attempt+=1}><Icon name="refresh" size={18}/>Studio erneut öffnen</button><button class="btn" onclick={()=>window.location.reload()}>Seite neu laden</button></div></div></div>{/await}
        {:else}<section class="empty-state"><div class="empty-icon"><Icon name="alert" size={26}/></div><div role="alert"><h1>{data.error||'Dieser Bereich ist nicht verfügbar'}</h1></div><p>{data.summary?.errorKind==='forbidden'?'Ihr Zugang enthält diesen Bereich nicht. Die Administration kann ihn freischalten.':data.summary?.errorKind==='failure'?'Ihre gespeicherten Daten sind davon nicht betroffen. Laden Sie die Seite in einem Moment erneut.':'Die Adresse kann veraltet sein. Suchen Sie den Vorgang oder beginnen Sie auf der Tagesübersicht.'}</p><div class="inline-actions"><a class="btn primary" href="/">Zur Tagesübersicht</a><button class="btn" onclick={()=>window.location.reload()}>Erneut laden</button></div></section>{/if}
      </main>
    </div>
    <PhoneBar {targets} path={page.url.pathname} home={data.view==='dashboard'} open={menuOpen} onmore={toggleMenu}/>
    <UndoToast/>
    <Assistant {data}/>
    <FeedbackWidget {data} launcher={false}/>
    {#if !data.error&&Object.hasOwn(data.summary,'onboarding')&&permitted(data,'account.self')&&!['completed','deferred'].includes(data.summary?.onboarding?.status)}<Onboarding {data}/>{/if}
    {#if askBeforeLeaving}<UnsentTimes count={unsent} photos={unsentPhotos} busy={leaving} onback={()=>askBeforeLeaving=false} onleave={()=>logout(true)}/>{/if}
  </div>
{/if}
