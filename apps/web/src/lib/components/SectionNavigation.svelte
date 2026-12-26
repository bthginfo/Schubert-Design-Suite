<script lang="ts">
  import {areaHref} from '@schubert/contracts';
  import {tick} from 'svelte';
  import Icon from './Icon.svelte';
  /** Switch between neighbouring areas wherever the open rail does not list them: narrow rail, tablet and phone. */
  let {items,active,label,short=label}:{items:{slug:string;label:string}[];active:string;label:string;/** The department in one word, for the phone. */short?:string}=$props();
  let expanded=$state(false),search=$state('');
  let trigger=$state<HTMLButtonElement>(),root=$state<HTMLElement>(),field=$state<HTMLInputElement>(),list=$state<HTMLElement>();
  const current=$derived(items.find(item=>item.slug===active));
  const filtered=$derived(items.filter(item=>item.label.toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de'))));
  $effect(()=>{active;expanded=false;search='';});
  async function toggle(){expanded=!expanded;if(!expanded)return;await tick();if(items.length>8)field?.focus({preventScroll:true});}
  function dismiss(event:PointerEvent){if(expanded&&root&&!root.contains(event.target as Node))expanded=false;}
  function keys(event:KeyboardEvent){
    if(!expanded)return;
    if(event.key==='Escape'){expanded=false;trigger?.focus();return;}
    if(!['ArrowDown','ArrowUp'].includes(event.key)||!list||!root?.contains(document.activeElement))return;
    const links=[...list.querySelectorAll('a')],index=links.indexOf(document.activeElement as HTMLAnchorElement);if(!links.length)return;
    event.preventDefault();links[(index+(event.key==='ArrowDown'?1:-1)+links.length+(index<0&&event.key==='ArrowUp'?1:0))%links.length]!.focus();
  }
</script>
<svelte:window onkeydown={keys} onpointerdown={dismiss}/>
<nav class="section-navigation" aria-label={`Bereiche in ${label}`} bind:this={root}>
  <button class="section-trigger" bind:this={trigger} aria-expanded={expanded} aria-controls="section-directory" onclick={toggle}><span class="trigger-name"><span class="whole">{label}</span><span class="word">{short}</span></span><span class="sr-only">, alle Bereiche{current?`, geöffnet: ${current.label}`:''}</span><Icon name="down" size={18}/></button>
  {#if expanded}<div id="section-directory" class="section-directory" role="group" aria-label={`Alle Bereiche in ${label}`}>
    <p class="directory-title">{label}</p>
    {#if items.length>8}<div class="search-field directory-search"><Icon name="search" size={18}/><label class="sr-only" for="section-search">Bereich suchen</label><input id="section-search" type="search" placeholder="Bereich suchen" bind:value={search} bind:this={field}/></div>{/if}
    <div class="directory-links" bind:this={list}>{#each filtered as item}<a href={areaHref(item.slug)} aria-current={active===item.slug?'page':undefined} class:active={active===item.slug}>{item.label}{#if active===item.slug}<Icon name="check" size={18}/>{/if}</a>{/each}</div>
    {#if !filtered.length}<p class="directory-empty">Kein Bereich gefunden. Versuchen Sie einen anderen Suchbegriff.</p>{/if}
  </div>{/if}
</nav>
<style>
  .section-navigation { position: relative; min-width: 0; margin-left: -12px; }
  .section-trigger { display: flex; align-items: center; gap: 6px; max-width: 100%; min-height: 44px; padding: 6px 10px 6px 12px; border-radius: var(--radius-control); color: var(--ink); font-size: 1rem; font-weight: 600; }
  .section-trigger[aria-expanded=true] { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .section-trigger :global(svg) { color: var(--muted); transition: rotate var(--move-fast) var(--ease); }
  .section-trigger[aria-expanded=true] :global(svg) { rotate: 180deg; }
  .trigger-name { white-space: nowrap; }
  .word { display: none; }
  .section-directory { position: absolute; top: calc(100% + 6px); left: 0; z-index: 40; width: min(340px, calc(100vw - 32px)); max-height: min(74dvh, 620px); overflow: auto; padding: 8px; border-radius: var(--radius-panel); background: var(--glass); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--glass-rim); }
  .directory-title { padding: 8px 12px 6px; font-size: var(--type-note); }
  .directory-search { margin: 0 4px 8px; min-width: 0; }
  .directory-links a { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 46px; padding: 9px 12px; border-radius: var(--radius-control); font-size: 1rem; overflow-wrap: anywhere; }
  .directory-links a.active { background: var(--accent-wash); color: var(--forest); font-weight: 600; }
  .directory-empty { padding: 12px; }
  @media (hover: hover) {
    .section-trigger:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); }
    .directory-links a:not(.active):hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  }
  @media (max-width: 760px) {
    .section-navigation { margin-left: -10px; }
    .section-trigger { gap: 4px; padding-right: 6px; font-size: 1.0625rem; }
    .whole { display: none; }
    .word { display: inline; }
    .section-directory { position: fixed; inset: calc(var(--topbar) + 2px) 10px auto; width: auto; max-height: calc(100dvh - 160px); }
    .directory-links a { min-height: 50px; }
  }
  @media (max-width: 345px) { .section-trigger { gap: 2px; padding-inline: 8px 0; font-size: 1rem; } }
</style>
