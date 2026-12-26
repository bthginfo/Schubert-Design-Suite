<script lang="ts">
  import {tick} from 'svelte';
  import {goto} from '$app/navigation';
  import type {AppData} from '#lib/client/types.ts';
  import {permitted,request} from '#lib/client/api.ts';
  import {areaHref} from '@schubert/contracts';
  import type {AreaGroup} from '#lib/client/navigation.ts';
  import {customerCommand,plain,tasksFor,type Task} from '#lib/client/commands.ts';
  import {recentRecords,type RecentRecord} from '#lib/client/recent.ts';
  import Icon from './Icon.svelte';
  import RecordImage from './ui/RecordImage.svelte';

  interface Hit {id:string;name:string;href:string;kind:string;slug:string}
  interface Entry {key:string;href:string;label:string;note?:string;icon?:string;slug?:string;id?:string}
  interface Group {title:string;entries:Entry[]}
  let {data,groups,hrefOf}:{data:AppData;groups:AreaGroup[];hrefOf:(group:AreaGroup)=>string}=$props();
  let dialog:HTMLDialogElement,trigger:HTMLButtonElement,field:HTMLInputElement;
  let query=$state(''),opened=$state(false),recents=$state<RecentRecord[]>([]);
  let hits=$state<Hit[]>([]),customers=$state<{id:string;name:string}[]>([]),searching=$state(false),failed=$state(false),openFirst=false;

  const sources=$derived([
    {reference:'customers',slug:'customers',kind:'Kunde',permission:'crm'},{reference:'orders',slug:'orders',kind:'Auftrag',permission:'orders'},
    {reference:'planning-projects',slug:'studio',kind:'Planung',permission:'planning'},{reference:'quotes',slug:'quotes',kind:'Angebot',permission:'sales'},
    {reference:'invoices',slug:'invoices',kind:'Rechnung',permission:'billing'},{reference:'inquiries',slug:'inquiries',kind:'Anfrage',permission:'crm'},
    {reference:'suppliers',slug:'suppliers',kind:'Lieferant',permission:'purchasing'}
  ].filter(source=>source.reference==='planning-projects'?permitted(data,'planning'):permitted(data,source.permission)||permitted(data,source.permission+'.read')));
  const documents=$derived(permitted(data,'documents')||permitted(data,'documents.read'));
  const tasks=$derived(tasksFor(data));
  const areas=$derived.by(()=>{
    const known=new Map<string,Task>();
    for(const group of groups)for(const area of group.items)if((data.navigation??[]).some((item:{slug:string})=>item.slug===area.slug))known.set(areaHref(area.slug),{label:area.label,href:areaHref(area.slug),icon:group.icon,keywords:group.label});
    for(const group of groups)known.set(hrefOf(group),{label:group.label,href:hrefOf(group),icon:group.icon,keywords:''});
    for(const area of data.navigation??[] as {slug:string;label:string}[])if(!known.has(areaHref(area.slug)))known.set(areaHref(area.slug),{label:area.label,href:areaHref(area.slug),icon:'arrow',keywords:''});
    known.set('/help',{label:'Hilfe & Einführung',href:'/help',icon:'help',keywords:'rundgang anleitung lernen'});
    known.set('/account',{label:'Meine Einstellungen',href:'/account',icon:'user',keywords:'passwort farbe dunkel darstellung konto abmelden'});
    return [...known.values()];
  });
  const words=$derived(plain(query.trim()).split(/\s+/).filter(Boolean));
  const matches=(entry:Task)=>words.every(word=>plain(entry.label+' '+entry.keywords).includes(word));
  const rank=(entry:Task)=>plain(entry.label)===plain(query.trim())?0:plain(entry.label).startsWith(words[0]??'')?1:2;
  const sentence=$derived(customerCommand(query,data));
  const asEntry=(task:Task):Entry=>({key:task.href+task.label,href:task.href,label:task.label,note:task.hint,icon:task.icon});
  const view=$derived.by<Group[]>(()=>{
    if(!words.length)return [
      {title:'Zuletzt geöffnet',entries:recents.slice(0,6).map(record=>({key:record.href,href:record.href,label:record.label,note:[record.kind,record.note].filter(Boolean).join(', '),slug:record.href.split('/')[1],id:record.href.split('/')[2]}))},
      {title:'Häufig gebraucht',entries:tasks.slice(0,recents.length?4:7).map(asEntry)}
    ];
    const found=tasks.filter(matches).sort((a,b)=>rank(a)-rank(b)),places=areas.filter(matches).sort((a,b)=>rank(a)-rank(b));
    const started=sentence?customers.slice(0,4).map(customer=>({key:'start'+customer.id,href:`/${sentence.slug}?create=1&customer_id=${customer.id}`,label:sentence.label(customer.name),icon:'plus'})):[];
    return [
      {title:'Beginnen',entries:[...started,...found.map(asEntry)].slice(0,5)},
      {title:'Kunden und Vorgänge',entries:hits.map(hit=>({key:hit.href,href:hit.href,label:hit.name,note:hit.kind,slug:hit.slug,id:hit.id}))},
      {title:'Bereiche',entries:places.slice(0,6).map(asEntry)}
    ];
  });
  const shown=$derived(view.filter(group=>group.entries.length));
  const first=$derived(shown[0]?.entries[0]);
  const exact=$derived(tasks.find(task=>plain(task.label)===plain(query.trim()))??areas.find(area=>plain(area.label)===plain(query.trim())));

  let timer:ReturnType<typeof setTimeout>|undefined,generation=0;
  $effect(()=>{
    const text=query.trim(),wanted=sentence?.search;
    clearTimeout(timer);const current=++generation;
    if(text.length<2){hits=[];customers=[];searching=false;failed=false;return;}
    searching=true;
    timer=setTimeout(async()=>{
      let missed=0;
      const look=async(reference:string,q:string)=>{try{const result=await request(`/api/v1/lookups/${reference}?q=${encodeURIComponent(q)}`,undefined,'GET');return (Array.isArray(result)?result:result?.items??[]) as {id:string;name:string}[];}catch{missed++;return [];}};
      const [named,...found]=await Promise.all([wanted?look('customers',wanted):Promise.resolve([]),...sources.map(async source=>(await look(source.reference,text)).slice(0,5).map(item=>({id:item.id,name:item.name,href:`/${source.slug}/${item.id}`,kind:source.kind,slug:source.slug})))]);
      if(current!==generation)return;
      customers=named as {id:string;name:string}[];hits=(found as Hit[][]).flat().slice(0,14);searching=false;failed=sources.length>0&&missed>=sources.length;
      if(openFirst){openFirst=false;await tick();follow();}
    },220);
  });

  async function open(){if(dialog.open)return;query='';hits=[];recents=recentRecords(data.user?.id);opened=true;dialog.showModal();await tick();field.focus({preventScroll:true});}
  function shortcut(event:KeyboardEvent){
    if(!(event.metaKey||event.ctrlKey)||event.key.toLowerCase()!=='k')return;
    if(dialog?.open){event.preventDefault();dialog.close();return;}
    if(document.querySelector('dialog[open], [aria-modal="true"]')||document.fullscreenElement)return;
    event.preventDefault();void open();
  }
  /** Arrow keys walk through the results with real focus; typing always returns to the field. */
  function keys(event:KeyboardEvent){
    const links=[...dialog.querySelectorAll<HTMLAnchorElement>('.workspace-search-results a')],index=links.indexOf(document.activeElement as HTMLAnchorElement);
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      if(!links.length||(index<0&&document.activeElement!==field))return;
      event.preventDefault();
      const next=event.key==='ArrowDown'?index+1:index<0?links.length-1:index-1;
      const target=links[next]??field;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
    }else if(index>=0&&(event.key.length===1||event.key==='Backspace')&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key!==' ')field.focus();
  }
  function follow(){
    const href=exact?.href??first?.href??(documents&&query.trim()?'/documents?q='+encodeURIComponent(query.trim()):'');
    if(!href)return;
    dialog.close();void goto(href).catch(()=>{void open();});
  }
  function submit(event:SubmitEvent){event.preventDefault();if(searching&&!exact&&!first){openFirst=true;return;}follow();}
  function backdrop(event:MouseEvent){if(event.target===dialog)dialog.close();}
  let apple=$state(false);
  $effect(()=>{apple=/Mac|iPhone|iPad/.test(navigator.platform);});
</script>

<svelte:window onkeydown={shortcut}/>
<button type="button" class="workspace-search-trigger" aria-label="Suite durchsuchen: Kunde, Auftrag oder Tätigkeit suchen" title="Suchen" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" bind:this={trigger} onclick={open}>
  <Icon name="search"/><span class="trigger-text">Kunde, Auftrag oder Tätigkeit suchen</span><kbd aria-hidden="true">{apple?'⌘ K':'Strg K'}</kbd>
</button>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -- Escape closes the dialog; the click only covers its backdrop -->
<dialog bind:this={dialog} class="workspace-search-dialog" aria-labelledby="workspace-search-title" onkeydown={keys} onclick={backdrop} onclose={()=>{opened=false;openFirst=false;trigger.focus({preventScroll:true});}}>
  <h2 id="workspace-search-title" class="sr-only">Suite durchsuchen</h2>
  <form class="workspace-search-field" onsubmit={submit}>
    <Icon name="search" size={22}/>
    <label class="sr-only" for="workspace-query">Kunden, Vorgänge oder Bereiche suchen</label>
    <input id="workspace-query" type="search" bind:this={field} bind:value={query} placeholder={sources.length?'Name, Nummer oder „Angebot für …“':'Bereich oder Aufgabe'} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" maxlength="160"/>
    <button type="button" class="icon-button" aria-label="Suche schließen" onclick={()=>dialog.close()}><Icon name="close"/></button>
  </form>
  <div class="workspace-search-results">
    {#if opened}
      {#each shown as group (group.title)}
        <p class="result-label">{group.title}</p>
        <ul>
          {#each group.entries as entry (entry.key)}
            <li><a href={entry.href} class:first={entry===first} aria-label={entry.label} aria-describedby={entry.note?'note-'+entry.key:undefined} onclick={()=>dialog.close()}>
              <span class="result-image">{#if entry.id}<RecordImage {data} id={entry.id} slug={entry.slug??''} name={entry.label} size="s"/>{:else}<span class="result-icon"><Icon name={entry.icon??'arrow'}/></span>{/if}</span>
              <span class="result-text">{entry.label}{#if entry.note}<small id={'note-'+entry.key}>{entry.note}</small>{/if}</span>
              {#if entry===first&&words.length}<kbd aria-hidden="true">Eingabe</kbd>{/if}
            </a></li>
          {/each}
        </ul>
      {/each}
      {#if searching&&!hits.length}<p class="search-state" role="status">Kunden und Vorgänge werden gesucht …</p>
      {:else if failed}<p class="search-state" role="alert">Kunden und Vorgänge sind gerade nicht erreichbar. Bereiche und Aufgaben funktionieren weiter.</p>
      {:else if words.length&&!shown.length}<p class="search-state" role="status">Nichts gefunden. Versuchen Sie einen Nachnamen, einen Ort oder eine Belegnummer wie AUF-2026-00060.</p>{/if}
      {#if documents&&query.trim()}<a class="document-search" href={'/documents?q='+encodeURIComponent(query.trim())} onclick={()=>dialog.close()}><span class="result-image"><span class="result-icon"><Icon name="file"/></span></span><span class="result-text">„{query.trim()}“ in Dokumenten suchen</span></a>{/if}
    {/if}
  </div>
</dialog>

<style>
  .workspace-search-trigger { display: flex; align-items: center; gap: 11px; width: 100%; min-width: 0; height: 46px; padding: 0 9px 0 16px; border-radius: 23px; background: var(--glass); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--glass-rim); color: var(--muted); font-size: 1rem; text-align: left; }
  .trigger-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  kbd { flex: none; padding: 3px 10px; border-radius: 14px; background: var(--wash); color: var(--muted); font: inherit; font-size: var(--type-note); line-height: 1.4; white-space: nowrap; }
  .workspace-search-dialog { width: min(680px, calc(100vw - 32px)); max-width: none; max-height: min(78dvh, 720px); margin: min(11dvh, 96px) auto auto; padding: 0; overflow: hidden; border: 0; border-radius: var(--radius-dialog); background: var(--paper); color: var(--ink); box-shadow: var(--overlay-shadow); }
  .workspace-search-dialog[open] { display: flex; flex-direction: column; }
  .workspace-search-field { display: flex; align-items: center; flex: none; gap: 14px; padding: 8px 10px 8px 22px; border-bottom: 1px solid var(--line); background: var(--input-surface); color: var(--muted); }
  input { flex: 1; min-width: 0; min-height: 52px; padding: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font-size: 1.25rem; letter-spacing: -.012em; }
  input::-webkit-search-cancel-button { display: none; }
  .workspace-search-results { flex: 1; min-height: 0; padding: 6px 12px 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
  .result-label { padding: 14px 10px 6px; font-size: var(--type-note); }
  .search-state { padding: 16px 10px; }
  ul { margin: 0; padding: 0; list-style: none; }
  a { display: flex; align-items: center; gap: 14px; min-height: 56px; padding: 6px 10px; border-radius: var(--radius-control); scroll-margin: 8px; }
  a.first { background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .workspace-search-field:focus-within { border-bottom-color: var(--forest); box-shadow: 0 1px var(--forest); }
  a:focus-visible { outline-offset: -2px; background: var(--accent-wash); }
  .result-image { display: grid; place-items: center; flex: none; width: 56px; }
  .result-icon { display: grid; place-items: center; width: 40px; height: 40px; color: var(--muted); }
  .result-text { flex: 1; min-width: 0; font-weight: 550; line-height: 1.35; overflow-wrap: anywhere; }
  small { display: block; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  .document-search { margin-top: 8px; border-top: 1px solid var(--line-soft); border-radius: 0; }
  @media (hover: hover) {
    .workspace-search-trigger:hover { color: var(--ink); }
    a:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  }
  @media (max-width: 1180px) { .workspace-search-trigger kbd { display: none; } }
  @media (max-width: 760px) {
    .workspace-search-trigger { justify-content: center; flex: none; width: 44px; height: 44px; padding: 0; border-radius: 50%; background: none; -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; }
    .trigger-text { display: none; }
    .workspace-search-dialog { width: 100vw; height: 100dvh; max-height: none; margin: 0; border-radius: 0; box-shadow: none; }
    .workspace-search-field { padding: 6px 6px 6px 16px; gap: 10px; }
    input { font-size: 1.125rem; }
    kbd { display: none; }
    .workspace-search-results { padding: 4px 8px calc(20px + env(safe-area-inset-bottom)); }
    .result-image { width: 52px; }
  }
</style>
