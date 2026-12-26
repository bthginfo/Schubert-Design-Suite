<script lang="ts">
  import {searchableSelect} from '#lib/client/searchable-select.ts';
 import {onMount,tick,untrack} from 'svelte';
 import {goto,refreshAll} from '$app/navigation';
 import {page} from '$app/state';
 import {command} from '#lib/client/api.ts';
 import {tourSteps,tourNeighbour,tourResumeIndex,tourPosition,tourDock,tourDocks,TOUR_VERSION,type TourRect,type TourScope,type TourSide} from '#lib/client/onboarding-tour.ts';
 import type {AppData,Row} from '#lib/client/types.ts';
 import {defaultAppearance,type Appearance} from '@schubert/contracts';
 import AppearancePicker from './AppearancePicker.svelte';
 import Icon from './Icon.svelte';
 let {data}:{data:AppData}=$props();
 const steps=$derived(tourSteps(data.context?.permissions??[],data.context?.role));
 const initialIndex=()=>tourResumeIndex(data.context?.permissions??[],data.summary.onboarding);
 let index=$state(untrack(initialIndex)),saved:Row|null=$state(untrack(()=>data.summary.onboarding??null));
 let accent=$state<Appearance['accent']>(untrack(()=>data.summary.appearance?.accent??defaultAppearance.accent)),mode=$state<Appearance['mode']>(untrack(()=>data.summary.appearance?.mode??defaultAppearance.mode));
 let busy=$state(false),error=$state(''),closed=$state(false),mounted=$state(false),retryRoute=$state(false);
 let dialog:HTMLDialogElement;let card:HTMLElement;let heading:HTMLHeadingElement;let errorNode=$state<HTMLParagraphElement>();
 let rect=$state<TourRect|null>(null),position=$state({left:16,top:16}),viewport=$state({width:1440,height:900});
 const step=$derived(steps[index]);
 /** On a phone the card would lie on what it explains. It starts small at the edge there and grows only on request. */
 const docked=$derived(!!step.target&&tourDocks(viewport));
 let expanded=$state(false),side=$state<TourSide>('bottom');
 const small=$derived(docked&&!expanded);
 /** Only convenience on this device; without it a paused tour continues with the short round. */
 const scopeKey=$derived('schubert:tour-scope:'+(data.user?.id??''));
 let scope=$state<TourScope>('short');
 function chooseScope(value:TourScope){scope=value;try{localStorage.setItem(scopeKey,value);}catch{/* private mode */}}
 const round=$derived(scope==='all'?steps:steps.filter(s=>s.core));
 const place=$derived(round.indexOf(step));
 const onRoute=$derived(!step.href||page.url.pathname+page.url.search===step.href);
 const shade=$derived(`M0 0H${viewport.width}V${viewport.height}H0Z`+(rect?opening(rect):''));
 /** The opening in the shade, with the round corners of the frame around it. */
 function opening({x,y,width,height}:TourRect){const r=Math.min(16,width/2,height/2),w=width-2*r,h=height-2*r;return`M${x+r} ${y}h${w}a${r} ${r} 0 0 1 ${r} ${r}v${h}a${r} ${r} 0 0 1 ${-r} ${r}h${-w}a${r} ${r} 0 0 1 ${-r} ${-r}v${-h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;}
 $effect(()=>{const latest=data.summary.onboarding;if(latest&&(!saved||latest.version>saved.version))saved=latest;});
 let schedule=()=>{};let lastTarget:Element|null=null;
 async function locate(){retryRoute=false;expanded=false;if(step.href&&page.url.pathname+page.url.search!==step.href)await goto(step.href,{reset:false});await tick();lastTarget=null;schedule();heading?.focus({preventScroll:true});}
 async function move(next:number){if(busy)return;busy=true;error='';try{saved=await command('account.onboarding.update',undefined,{status:'in_progress',step:next,guideVersion:TOUR_VERSION},saved?.version);index=next;try{await locate();}catch{retryRoute=true;throw Error('Die nächste Seite konnte nicht geöffnet werden. Ihr Tourfortschritt ist gespeichert. Bitte versuchen Sie es erneut.');}}catch(cause){error=cause instanceof Error?cause.message:'Der nächste Schritt konnte nicht gespeichert werden. Bitte erneut versuchen.';}finally{busy=false;await focusError();}}
 async function finish(status:'deferred'|'completed'){if(busy)return;busy=true;error='';try{saved=await command('account.onboarding.update',undefined,{status,step:index,guideVersion:TOUR_VERSION,...(status==='completed'?{appearance:{accent,mode},appearanceVersion:data.summary.appearance?.version??0}:{})},saved?.version);dialog.close();closed=true;await refreshAll();}catch(cause){error=cause instanceof Error?cause.message:'Ihr Fortschritt konnte nicht gespeichert werden. Bitte erneut versuchen.';}finally{busy=false;await focusError();}}
 async function focusError(){if(error){await tick();errorNode?.focus();errorNode?.scrollIntoView({block:'nearest'});schedule();}}
 async function reopen(){saved=data.summary.onboarding??null;index=initialIndex();if(!steps[index].core)scope='all';error='';closed=false;document.body.style.overflow='hidden';await tick();if(!dialog.open)dialog.showModal();if(index>0)try{await locate();}catch{retryRoute=true;error='Die Seite konnte nicht geöffnet werden. Bitte erneut versuchen.';}heading?.focus({preventScroll:true});schedule();}
 $effect(()=>{if(mounted){index;page.url.pathname;page.url.search;closed;schedule();}});
 onMount(()=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;const overflow=document.body.style.overflow;
  let frame=0;const update=()=>{frame=0;if(closed)return;const width=window.visualViewport?.width??innerWidth,height=window.visualViewport?.height??innerHeight;viewport={width,height};
   const node=onRoute&&step.target?Array.from(document.querySelectorAll<HTMLElement>(step.target)).find(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'):null;
   if(node&&node!==lastTarget){lastTarget=node;
    // The sticky top bar would cover a target at the very top of the window.
    if(node.closest('.assistant-host'))window.scrollTo({top:0,behavior:'instant'});
    else{node.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});const bar=document.querySelector('.topbar')?.getBoundingClientRect().bottom??0;window.scrollBy({top:node.getBoundingClientRect().top-Math.max(0,bar)-20,behavior:'instant'});}}
   const box=node?.getBoundingClientRect();rect=box?{x:Math.max(8,box.left-8),y:Math.max(8,box.top-8),width:Math.max(0,Math.min(width-8,box.right+8)-Math.max(8,box.left-8)),height:Math.max(0,Math.min(height-8,box.bottom+8)-Math.max(8,box.top-8))}:null;
   if(rect&&(!rect.width||!rect.height))rect=null;
   const panel={width:card.offsetWidth,height:card.offsetHeight};
   if(docked){const dock=tourDock(rect,panel,viewport,expanded?side:undefined);side=dock.side;rect=dock.rect;position={left:dock.left,top:dock.top};}
   else position=tourPosition(step.id==='appearance'?null:rect,panel,viewport);
  };
  schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
  const resize=new ResizeObserver(schedule);resize.observe(card);
  const observer=new MutationObserver(schedule);const main=document.getElementById('main-content');if(main)observer.observe(main,{childList:true,subtree:true});
  window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);window.visualViewport?.addEventListener('resize',schedule);window.addEventListener('schubert:tour:start',reopen);
  const onclose=()=>{document.body.style.overflow=overflow;};dialog.addEventListener('close',onclose);document.body.style.overflow='hidden';try{if(localStorage.getItem(scopeKey)==='all')scope='all';}catch{/* private mode */}if(!step.core)scope='all';viewport={width:window.visualViewport?.width??innerWidth,height:window.visualViewport?.height??innerHeight};mounted=true;dialog.showModal();heading.focus({preventScroll:true});schedule();
  if(index>0)void locate().catch(()=>{retryRoute=true;error='Die gespeicherte Station konnte nicht geöffnet werden. Bitte versuchen Sie es erneut.';});
  return()=>{cancelAnimationFrame(frame);resize.disconnect();observer.disconnect();window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);window.visualViewport?.removeEventListener('resize',schedule);window.removeEventListener('schubert:tour:start',reopen);dialog.removeEventListener('close',onclose);dialog.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus({preventScroll:true});};
 });
</script>
<dialog bind:this={dialog} class="onboarding tour-layer" data-station={step.id} aria-labelledby="tour-title" aria-describedby="tour-description" oncancel={(event)=>{event.preventDefault();void finish('deferred');}}>
 <svg class="tour-shade" width="100%" height="100%" aria-hidden="true"><path d={shade} fill-rule="evenodd"/></svg>
 {#if rect}<div class="tour-highlight" style:left={rect.x+'px'} style:top={rect.y+'px'} style:width={rect.width+'px'} style:height={rect.height+'px'} aria-hidden="true"></div>{/if}
 <section bind:this={card} class="tour-card" class:appearance={step.id==='appearance'} class:docked class:small style:left={position.left+'px'} style:top={position.top+'px'} aria-busy={busy}>
  {#if index>0}<div class="tour-progress" aria-hidden="true">{#each round as station,i (station.id)}<i class:done={i<=place}></i>{/each}</div>{/if}
  <header><span class="tour-count">{#if index>0}Schritt {place+1} von {round.length}{/if}</span>{#if docked}<button class="text-link tour-more" aria-expanded={expanded} aria-controls="tour-extra" onclick={()=>{expanded=!expanded;}}>{expanded?'Weniger':'Mehr dazu'}</button><button class="icon-button" aria-label="Für später schließen" disabled={busy} onclick={()=>finish('deferred')}><Icon name="close" size={22}/></button>{:else}<button class="text-link" disabled={busy} onclick={()=>finish('deferred')}>Für später schließen</button>{/if}</header>
  <details class="tour-station" hidden={small}><summary>Stationen ansehen</summary><label class="sr-only" for="tour-station">Station direkt wählen</label><select use:searchableSelect={index} id="tour-station" value={index} disabled={busy} onchange={(event)=>{const next=Number(event.currentTarget.value);if(!steps[next].core)chooseScope('all');void move(next);}}>{#each steps as station,i}<option value={i}>{i+1}. {station.title}</option>{/each}</select></details>
  <div class="tour-content"><h2 bind:this={heading} id="tour-title" tabindex="-1">{step.title}</h2><p id="tour-description">{step.body}</p>
   {#if step.id==='welcome'}<fieldset class="tour-scope" disabled={busy}><legend>Was möchten Sie sehen?</legend>
    <label><input type="radio" name="tour-scope" value="short" checked={scope==='short'} onchange={()=>chooseScope('short')}/><span><strong>Das Wichtigste</strong><small>{steps.filter(s=>s.core).length} Stationen, passend zu Ihrer Rolle</small></span></label>
    <label><input type="radio" name="tour-scope" value="all" checked={scope==='all'} onchange={()=>chooseScope('all')}/><span><strong>Alle Bereiche</strong><small>{steps.length} Stationen</small></span></label>
   </fieldset>{/if}
   {#if step.id==='appearance'}<AppearancePicker bind:accent bind:mode disabled={busy}/>{/if}
   <p class="tour-hint" id="tour-extra" hidden={small}>{step.hint}</p>
   {#if !onRoute||retryRoute}<p class="tour-hint">Sie sind auf einer anderen Seite. Öffnen Sie die Station, um die Hervorhebung zu sehen.</p><button class="btn" disabled={busy} onclick={async()=>{busy=true;error='';try{await locate();}catch{error='Die Seite konnte nicht geöffnet werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.';}finally{busy=false;await focusError();}}}>Station öffnen</button>{/if}
   {#if error}<p bind:this={errorNode} class="field-error tour-error" role="alert" tabindex="-1">{error}</p><button class="text-link" onclick={()=>{closed=true;dialog.close();}}>Ohne Speichern schließen</button>{/if}
  </div>
  <footer>{#if index>0}<button class="btn" disabled={busy} onclick={()=>move(tourNeighbour(steps,index,-1,scope))}>Zurück</button>{/if}<button class="btn primary" disabled={busy||(!onRoute&&index>0)} onclick={()=>index===steps.length-1?finish('completed'):move(tourNeighbour(steps,index,1,scope))}>{busy?'Wird gespeichert …':index===0?'Tour starten':index===steps.length-1?'Einführung abschließen':'Weiter'}</button></footer>
  {#if index>0&&index<steps.length-1&&onRoute&&!small}<button class="tour-explore text-link" disabled={busy} onclick={()=>finish('deferred')}>Hier selbst ausprobieren</button>{/if}
 </section>
</dialog>
<style>
  .tour-layer { position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: transparent; color: var(--ink); overflow: hidden; }
  /* The page behind stays sharp: it is what the tour shows. */
  .tour-layer::backdrop { background: transparent; -webkit-backdrop-filter: none; backdrop-filter: none; }
  .tour-shade { position: absolute; inset: 0; pointer-events: none; fill: rgb(10 10 14 / .5); }
  .tour-highlight { position: absolute; border: 3px solid light-dark(#fff, var(--forest)); border-radius: 16px; pointer-events: none; }
  .tour-card { position: absolute; width: 440px; max-width: calc(100vw - 32px); max-height: calc(100dvh - 32px); padding: 26px 28px 28px; overflow-y: auto; border-radius: var(--radius-dialog); background: var(--surface-raised); box-shadow: var(--overlay-shadow); }
  .tour-card.appearance { width: 720px; }
  /* How far the round is: one short stroke for every station. */
  .tour-progress { display: flex; gap: 4px; margin-bottom: 14px; }
  .tour-progress i { flex: 1; height: 4px; border-radius: 2px; background: var(--line); }
  .tour-progress i.done { background: var(--forest); }
  .tour-card header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 6px; }
  .tour-count { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tour-card header button { min-height: 44px; }
  .tour-station:not([hidden]) { display: block; margin-bottom: 10px; } .tour-station[hidden] { display: none; }
  .tour-card .tour-station, .tour-card .tour-station > summary { padding: 0; border: 0; background: none; }
  .tour-card .tour-station > summary { display: flex; align-items: center; gap: 6px; width: fit-content; min-height: 44px; margin: 0; color: var(--forest); font-weight: 550; list-style: none; cursor: pointer; }
  .tour-station select { display: block; width: 100%; min-width: 0; max-width: 100%; min-height: 48px; margin-top: 6px; padding: 10px 12px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--well); color: var(--ink); font: inherit; }
  .tour-content h2 { font-size: 1.625rem; font-weight: 620; line-height: 1.2; text-wrap: balance; outline-offset: 6px; }
  .tour-content > p { margin-top: 12px; font-size: 1.0625rem; line-height: 1.55; }
  .tour-content .tour-hint { margin-top: 14px; color: var(--muted); font-size: 1rem; }
  .tour-scope { display: grid; gap: 10px; margin: 20px 0 0; padding: 0; border: 0; }
  .tour-scope legend { margin-bottom: 10px; font-weight: 600; }
  .tour-scope label { display: flex; align-items: center; gap: 14px; min-height: 68px; padding: 11px 16px; border-radius: var(--radius-control); box-shadow: inset 0 0 0 1px var(--field-edge); cursor: pointer; }
  .tour-scope label:has(:checked) { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); }
  .tour-scope label:has(:focus-visible) { outline: 2px solid var(--forest); outline-offset: 2px; }
  .tour-scope input { flex: none; width: 20px; height: 20px; accent-color: var(--forest); }
  .tour-scope strong { display: block; font-size: var(--type-card); font-weight: 600; } .tour-scope small { color: var(--muted); font-size: var(--type-note); }
  .tour-card footer { display: flex; justify-content: flex-end; gap: 10px; margin-top: 24px; }
  .tour-card footer .btn { min-height: 48px; } .tour-card footer .primary { flex: 1; }
  .tour-explore { display: flex; align-items: center; gap: 8px; min-height: 44px; margin: 10px 0 -8px auto; }
  .tour-error { padding: 12px 14px; border-radius: var(--radius-control); background: var(--danger-wash); }
  /* Docked: only what the station says and the way on. The page above stays in view. */
  .tour-card.docked { width: min(560px, calc(100vw - 16px)); max-width: none; max-height: calc(100dvh - 16px); padding: 14px 16px 16px; border-radius: var(--radius-sheet); }
  @media (max-height: 520px) and (min-width: 600px) { .tour-card.docked { width: min(360px, 44vw); } }
  .docked .tour-progress { gap: 3px; margin-bottom: 4px; }
  .docked header { gap: 4px; margin: 0 -8px 2px 0; }
  .docked .tour-count { margin-right: auto; }
  .docked .tour-more { min-height: 48px; padding-inline: 10px; }
  .docked .tour-content h2 { font-size: 1.1875rem; }
  .docked .tour-content > p { margin-top: 6px; font-size: 1rem; line-height: 1.45; }
  .docked .tour-content .tour-hint { margin-top: 10px; }
  .docked footer { position: sticky; bottom: -16px; margin: 12px 0 -16px; padding: 4px 0 16px; background: var(--surface-raised); }
  .docked .tour-explore { margin: 14px 0 0 auto; }
  @media (max-width: 650px) {
    .tour-card:not(.docked) { padding: 18px 18px 20px; }
    .tour-card:not(.docked) .tour-content h2 { font-size: 1.375rem; }
    .tour-card:not(.docked) footer { position: sticky; bottom: -20px; margin: 14px 0 -20px; padding: 14px 0 20px; background: var(--surface-raised); }
  }
  @media (prefers-reduced-motion: no-preference) { .tour-card { animation: tour-arrive .18s cubic-bezier(.16, 1, .3, 1); } @keyframes tour-arrive { from { transform: translateY(5px); } to { transform: translateY(0); } } }
</style>
