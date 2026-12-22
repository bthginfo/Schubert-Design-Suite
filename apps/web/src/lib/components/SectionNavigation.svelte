<script lang="ts">
  import {areaHref} from '@schubert/contracts';
  import {tick} from 'svelte';
  import Icon from './Icon.svelte';
  let {items,active,label}:{items:{slug:string;label:string}[];active:string;label:string}=$props();
  let expanded=$state(false),search=$state(''),available=$state(0),measured=$state<number[]>([]);
  let trigger=$state<HTMLButtonElement>(),links=$state<HTMLDivElement>(),root=$state<HTMLElement>(),field=$state<HTMLInputElement>();
  const moreWidth=158;
  /** As many tabs as fit; the open area always keeps its place, everything else stays one click away. */
  const visible=$derived.by(()=>{
    if(!available||measured.length!==items.length)return items;
    const total=measured.reduce((sum,width)=>sum+width,0);
    if(total<=available)return items;
    const index=items.findIndex(item=>item.slug===active);
    let room=available-moreWidth-(index>=0?measured[index]:0);const shown=new Set(index>=0?[index]:[]);
    for(let i=0;i<items.length;i++){if(i===index)continue;if(measured[i]>room)break;room-=measured[i];shown.add(i);}
    return items.filter((_,i)=>shown.has(i));
  });
  const current=$derived(items.find(item=>item.slug===active));
  const filtered=$derived(items.filter(item=>item.label.toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de'))));
  $effect(()=>{active;expanded=false;search='';});
  $effect(()=>{
    items;if(!links||!root)return;
    const measure=()=>{if(links&&root){measured=[...links.children].map(child=>(child as HTMLElement).offsetWidth);available=root.clientWidth;}};
    measure();void document.fonts?.ready.then(measure);
    const observer=new ResizeObserver(()=>{if(root)available=root.clientWidth;});observer.observe(root);
    const labels=new ResizeObserver(measure);for(const child of links.children)labels.observe(child);
    return()=>{observer.disconnect();labels.disconnect();};
  });
  async function toggle(){expanded=!expanded;if(expanded&&items.length>8){await tick();field?.focus({preventScroll:true});}}
  function dismiss(event:PointerEvent){if(expanded&&root&&!root.contains(event.target as Node))expanded=false;}
</script>
<svelte:window onkeydown={(event)=>{if(expanded&&event.key==='Escape'){expanded=false;trigger?.focus();}}} onpointerdown={dismiss}/>
<nav class="section-navigation" aria-label={`Bereiche in ${label}`} bind:this={root}>
  <div class="section-measure" aria-hidden="true" inert bind:this={links}>{#each items as item}<span>{item.label}</span>{/each}</div>
  <div class="section-links" class:measuring={!measured.length}>{#each visible as item (item.slug)}<a href={areaHref(item.slug)} aria-current={active===item.slug?'page':undefined} class:active={active===item.slug}>{item.label}</a>{/each}</div>
  <button class="section-trigger" class:fits={items.length===visible.length&&measured.length>0} bind:this={trigger} aria-expanded={expanded} aria-controls="section-directory" onclick={toggle}><span class="trigger-label">Alle Bereiche</span><span class="trigger-current">{current?.label??label}</span><Icon name="down" size={16}/></button>
  {#if expanded}<div id="section-directory" class="section-directory" role="group" aria-label={`Alle Bereiche in ${label}`}>
    {#if items.length>8}<div class="directory-search"><Icon name="search" size={17}/><label class="sr-only" for="section-search">Bereich suchen</label><input id="section-search" type="search" placeholder="Bereich suchen" bind:value={search} bind:this={field}/></div>{/if}
    <div class="directory-links">{#each filtered as item}<a href={areaHref(item.slug)} aria-current={active===item.slug?'page':undefined} class:active={active===item.slug}>{item.label}{#if active===item.slug}<Icon name="check" size={16}/>{/if}</a>{/each}</div>
    {#if !filtered.length}<p class="directory-empty">Kein Bereich gefunden. Versuchen Sie einen anderen Suchbegriff.</p>{/if}
  </div>{/if}
</nav>
<style>
  .section-navigation { position: relative; display: flex; align-items: stretch; flex: 1; min-width: 0; margin-left: -12px; }
  .section-links { display: flex; align-items: stretch; min-width: 0; overflow: hidden; }
  /* Until the browser has measured the tabs, the last one fades out instead of being cut. */
  .section-links.measuring { mask-image: linear-gradient(90deg, #000 calc(100% - 56px), transparent calc(100% - 8px)); }
  .section-links a, .section-measure span { display: flex; align-items: center; flex: none; padding: 0 12px; font-size: 15px; font-weight: 550; white-space: nowrap; }
  .section-links a { position: relative; color: var(--muted); }
  .section-links a:hover { color: var(--ink); }
  .section-links a.active { color: var(--ink); }
  .section-links a.active::after { content: ''; position: absolute; inset: auto 12px 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--forest); }
  .section-links a:focus-visible { outline-offset: -4px; }
  .section-measure { position: absolute; display: flex; width: 0; height: 0; overflow: hidden; visibility: hidden; }
  .section-trigger { display: flex; align-items: center; gap: 6px; flex: none; align-self: center; min-height: 40px; padding: 6px 12px; border-radius: var(--radius-control); color: var(--muted); font-size: 15px; font-weight: 550; white-space: nowrap; }
  .section-trigger:hover, .section-trigger[aria-expanded=true] { background: var(--wash); color: var(--ink); }
  .section-trigger[aria-expanded=true] :global(svg) { rotate: 180deg; }
  .trigger-current { display: none; }
  @media (min-width: 961px) { .section-trigger.fits { display: none; } }
  .section-directory { position: absolute; top: calc(100% - 4px); right: 0; z-index: 40; width: min(620px, calc(100vw - 32px)); max-height: min(70dvh, 560px); overflow: auto; padding: 10px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--overlay-shadow); }
  .directory-search { display: flex; align-items: center; gap: 9px; margin-bottom: 8px; padding: 0 12px; border: 1px solid color-mix(in srgb, var(--muted) 42%, var(--line)); border-radius: var(--radius-control); background: var(--input-surface); color: var(--muted); }
  .directory-search:focus-within { outline: 2px solid var(--forest); outline-offset: 1px; }
  .directory-search input { flex: 1; min-width: 0; min-height: 42px; border: 0; outline: 0; background: transparent; color: var(--ink); font-size: 15px; }
  .directory-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 8px; }
  .directory-links a { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 42px; padding: 8px 12px; border-radius: var(--radius-control); font-size: 15px; overflow-wrap: anywhere; }
  .directory-links a:hover { background: var(--wash); }
  .directory-links a.active { background: var(--accent-wash); color: var(--forest); font-weight: 600; }
  .directory-empty { padding: 12px; font-size: 15px; }
  @media (max-width: 960px) {
    /* One labelled switch instead of clipped tabs. */
    .section-links { display: none; }
    .section-trigger { flex: 0 1 auto; min-width: 0; color: var(--ink); font-size: 16px; font-weight: 600; }
    .trigger-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .trigger-current { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .section-directory { right: auto; left: 0; }
  }
  @media (max-width: 760px) {
    .section-navigation { margin-left: -8px; }
    .section-trigger { min-height: 44px; padding-inline: 8px; }
    .section-directory { position: fixed; inset: 58px 10px auto; width: auto; max-height: calc(100dvh - 150px); }
    .directory-links { grid-template-columns: 1fr; }
    .directory-links a { min-height: 48px; font-size: 16px; }
    .directory-search input { font-size: 16px; min-height: 46px; }
  }
</style>
