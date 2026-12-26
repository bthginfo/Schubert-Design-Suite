<script lang="ts">
  import Icon from '../Icon.svelte';
  import type {HelpGuide} from '#lib/client/help-content.ts';
  import {helpMark,helpPicture,helpPictures} from '#lib/client/help-pictures.svelte.ts';
  /** Steps with a picture of the page each: side by side where there is room, otherwise one card after the other to swipe. */
  let {guide}:{guide:HelpGuide}=$props();
  let list=$state<HTMLOListElement>(),active=$state(0),loaded=$state<Record<string,boolean>>({});
  const pictures=$derived(helpPictures()?.guides[guide.id]),last=$derived(guide.steps.length-1);
  $effect(()=>{guide.id;active=0;list?.scrollTo({left:0});});
  const swiping=()=>!!list&&list.scrollWidth>list.clientWidth+4;
  function show(index:number){
    const next=Math.max(0,Math.min(last,index)),card=list?.children[next] as HTMLElement|undefined;if(!list||!card)return;
    if(!swiping()){active=next;return;}
    list.scrollTo({left:card.offsetLeft-(list.children[0] as HTMLElement).offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  /** The card that lies furthest in view is the current step. At the end the last one counts, even if it cannot reach the left edge. */
  function follow(){
    if(!list||!swiping())return;const cards=[...list.children] as HTMLElement[],first=cards[0]!.offsetLeft;
    active=list.scrollLeft+list.clientWidth>=list.scrollWidth-4?last:cards.reduce((best,card,index)=>Math.abs(card.offsetLeft-first-list!.scrollLeft)<Math.abs(cards[best]!.offsetLeft-first-list!.scrollLeft)?index:best,0);
  }
</script>
<div class="guide-steps">
  <!-- A list that scrolls sideways has to be reachable by keyboard; its buttons are. -->
  <ol bind:this={list} onscroll={follow} style:--count={guide.steps.length}>
    {#each guide.steps as step,index (index)}{@const picture=pictures?.[index]}
      <li class:active={active===index}>
        <button type="button" aria-current={active===index?'step':undefined} onclick={()=>show(index)}><span class="number" aria-hidden="true">{index+1}</span><span class="text">{step}</span></button>
        <figure aria-hidden="true">{#if picture}<picture><source media="(max-width: 760px)" srcset={helpPicture(picture.phone.src)} width="390" height="460"/><img src={helpPicture(picture.desktop.src)} width="1200" height="750" alt="" loading="lazy" decoding="async" onload={()=>loaded[picture.desktop.src]=true}/></picture>{#if loaded[picture.desktop.src]}{#key active===index}<span class="mark" style={helpMark(picture)}></span>{/key}{/if}{/if}</figure>
      </li>{/each}
  </ol>
  <div class="turn" class:single={!last}>
    <button type="button" class="icon-button" aria-label="Vorheriger Schritt" disabled={!active} onclick={()=>show(active-1)}><Icon name="chevron" size={20}/></button>
    <p aria-live="polite"><span class="sr-only">Schritt {active+1} von {guide.steps.length}</span><span class="dots" aria-hidden="true">{#each guide.steps as _,index}<i class:on={index===active}></i>{/each}</span></p>
    <button type="button" class="icon-button" aria-label="Nächster Schritt" disabled={active===last} onclick={()=>show(active+1)}><Icon name="chevron" size={20}/></button>
  </div>
  <p class="note">Die Bilder zeigen Beispieldaten.</p>
</div>
<style>
  .guide-steps { container-type: inline-size; position: relative; min-width: 0; --ratio: 1200 / 750; }
  ol { display: flex; gap: 14px; margin: 0; margin-inline: calc(var(--bleed, 0px) * -1); padding: 2px var(--bleed, 0px) 6px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scroll-padding-inline: var(--bleed, 0px); scrollbar-width: none; list-style: none; }
  ol::-webkit-scrollbar { display: none; }
  li { display: flex; flex: 0 0 calc(100% - 26px); flex-direction: column; min-width: 0; scroll-snap-align: start; scroll-snap-stop: always; }
  li:only-child { flex-basis: 100%; } li:only-child > button { margin-top: 18px; }

  figure { position: relative; order: -1; aspect-ratio: var(--ratio); margin: 0; overflow: hidden; border-radius: var(--radius-panel); background: var(--wash); box-shadow: var(--picture-rim); --picture-rim: 0 0 0 1px var(--line-soft); }
  img { display: block; width: 100%; height: 100%; object-fit: cover; }
  /* The same opening in the shade as in the tour, so both explain a page in one language. Here it is lighter: the page around it is to be recognised. */
  .mark { position: absolute; top: var(--dy); left: var(--dx); width: var(--dw); height: var(--dh); border-radius: 12px; box-shadow: 0 0 0 2.5px #fff, 0 0 0 5px var(--mark), 0 0 0 200vmax rgb(10 10 14 / .3); --mark: #2f9e6b; }
  li.active .mark { animation: point .5s var(--ease) both; }
  @keyframes point { from { scale: 1.12; opacity: 0; } }

  li > button { display: flex; align-items: flex-start; gap: 14px; width: 100%; min-height: 44px; margin-top: 76px; padding: 0 4px; color: var(--ink); font-size: 1.0625rem; line-height: 1.5; text-align: left; }
  .number { display: grid; flex: none; place-items: center; width: 30px; height: 30px; margin-top: -2px; border-radius: 50%; background: var(--forest); color: var(--on-accent); font-weight: 650; font-variant-numeric: tabular-nums; }
  .text { min-width: 0; text-wrap: pretty; }

  /* Between picture and text: there it stays put, however long the text of a step is. */
  .turn { display: flex; position: absolute; top: calc((100cqw - 26px) / (var(--ratio)) + 16px); right: 26px; left: 0; align-items: center; justify-content: space-between; }
  .turn.single { display: none; }
  .turn p { margin: 0; }
  .turn .icon-button { background: var(--wash); }
  .turn .icon-button:first-child :global(svg) { rotate: 180deg; }
  .dots { display: flex; gap: 8px; }
  .dots i { width: 8px; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--ink) 24%, transparent); transition: width var(--move-fast) var(--ease), background var(--move-fast) var(--ease); }
  .dots i.on { width: 22px; background: var(--forest); }
  .note { margin: 16px 0 0; color: var(--muted); }

  @container (min-width: 780px) {
    ol { display: grid; grid-template-columns: minmax(270px, 3fr) minmax(0, 7fr); grid-template-rows: repeat(var(--count), auto) 1fr; gap: 4px 32px; padding: 0; overflow: visible; }
    li { display: contents; }
    li > button { grid-column: 1; align-self: start; margin: 0; padding: 15px 16px; border-radius: 18px; color: var(--muted); font-size: 1rem; transition: background var(--move-fast) var(--ease), color var(--move-fast) var(--ease); }
    li.active > button { background: var(--surface-raised); box-shadow: var(--cast); color: var(--ink); }
    li:not(.active) .number { background: color-mix(in srgb, var(--ink) 9%, transparent); color: var(--ink); }
    figure { position: sticky; top: calc(var(--topbar) + 20px); grid-row: 1 / -1; grid-column: 2; align-self: start; visibility: hidden; opacity: 0; transition: opacity var(--move-fast) var(--ease), visibility 0s var(--move-fast); }
    li.active figure { visibility: visible; opacity: 1; transition: opacity var(--move-fast) var(--ease); }
    .turn { display: none; }
    .note { text-align: right; }
  }
  @media (max-width: 760px) {
    .guide-steps { --ratio: 390 / 460; }
    .mark { top: var(--py); left: var(--px); width: var(--pw); height: var(--ph); }
  }
  @media (hover: hover) { li:not(.active) > button:hover { color: var(--ink); } }
  @media (prefers-reduced-motion: reduce) { li.active .mark { animation: none; } figure { transition: none; } }
</style>
