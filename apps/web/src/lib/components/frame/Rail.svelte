<script lang="ts">
  import {page} from '$app/state';
  import {areaHref} from '@schubert/contracts';
  import type {AppData} from '#lib/client/types.ts';
  import {permitted} from '#lib/client/api.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import {splitAreas,type AreaGroup} from '#lib/client/navigation.ts';
  import Icon from '../Icon.svelte';
  type Hint={label:string;left:number;top:number};
  let {data,slug,groups,active,areas,hrefOf,compact,phone,open,ontoggle,onclose,onfeedback,onlogout}:{
    data:AppData;slug:string;groups:AreaGroup[];active:string;areas:{slug:string;label:string}[];hrefOf:(group:AreaGroup)=>string;
    compact:boolean;phone:boolean;open:boolean;ontoggle:()=>void;onclose:()=>void;onfeedback:()=>void;onlogout:()=>void}=$props();
  let hint=$state<Hint|null>(null),hintNode:HTMLElement|null=null,sheet=$state<HTMLElement>();
  /** Whether the seldom used areas are unfolded; without a choice they open as soon as one of them is on the page. */
  let more=$state<boolean|null>(null);
  const split=$derived(splitAreas(active,data.context?.role,areas)),unfolded=$derived(more??split.more.some(item=>item.slug===slug));
  $effect(()=>{slug;more=null;});
  const own=$derived(data.view==='help'||['account','tasks'].includes(slug));
  const initials=$derived((data.user?.name||'').split(' ').filter(Boolean).slice(0,2).map(v=>v[0]).join('').toUpperCase());
  const main=$derived(groups.filter(group=>group.key!=='administration')),administration=$derived(groups.filter(group=>group.key==='administration'));
  $effect(()=>{if(page.url.pathname&&!compact)hint=null;});
  function place(node:HTMLElement,label:string){const box=node.getBoundingClientRect(),scroll=node.closest('.side-nav')?.getBoundingClientRect();if(scroll&&(box.bottom<scroll.top||box.top>scroll.bottom)){hint=null;return;}hint={label,left:(node.closest('.sidebar')?.getBoundingClientRect().right??box.right)+10,top:Math.max(24,Math.min(innerHeight-24,box.top+box.height/2))};}
  function hide(){hint=null;hintNode=null;}
  function follow(){if(hint&&hintNode===document.activeElement&&hintNode?.isConnected)place(hintNode,hint.label);else hide();}
  /** Names the bare symbols of the narrow rail next to pointer and focus. */
  function named(label:string){return (node:HTMLElement)=>{
    const show=(event:Event)=>{if(!compact||(event instanceof PointerEvent&&event.pointerType==='touch'))return;hintNode=node;place(node,label);};
    node.addEventListener('pointerenter',show);node.addEventListener('focus',show);node.addEventListener('pointerleave',hide);node.addEventListener('blur',hide);
    return()=>{node.removeEventListener('pointerenter',show);node.removeEventListener('focus',show);node.removeEventListener('pointerleave',hide);node.removeEventListener('blur',hide);};
  };}
  function modal(node:HTMLElement,value:boolean){let trap:ReturnType<typeof focusTrap>|undefined;const update=(next:boolean)=>{if(next&&!trap)trap=focusTrap(node);else if(!next&&trap){trap.destroy();trap=undefined;}};update(value);return{update,destroy(){trap?.destroy();}};}
  /** The sheet follows the finger and closes after a short pull downwards. */
  let start=0,pulled=0;
  function pull(event:PointerEvent){if(!phone||!open||!sheet||(event.target as Element).closest('a,button'))return;start=event.clientY;pulled=0;sheet.classList.add('dragging');(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}
  function drag(event:PointerEvent){if(!start||!sheet)return;pulled=Math.max(0,event.clientY-start);sheet.style.setProperty('--sheet-drag',pulled+'px');}
  function release(){if(!start||!sheet)return;start=0;sheet.classList.remove('dragging');sheet.style.removeProperty('--sheet-drag');if(pulled>56)onclose();}
</script>
<svelte:window onresize={hide} onscrollcapture={follow} onkeydown={event=>{if(event.key==='Escape')hide();}}/>
<aside id="workspace-sidebar" class="sidebar" class:open bind:this={sheet} use:modal={phone&&open} role={phone&&open?'dialog':undefined} aria-modal={phone&&open?true:undefined} inert={phone&&!open} aria-label="Hauptnavigation">
  <!-- svelte-ignore a11y_no_static_element_interactions -- pulling is an extra; the close button does the same -->
  <div class="sidebar-heading" onpointerdown={pull} onpointermove={drag} onpointerup={release} onpointercancel={release}>
    <a class="brand" href="/" title="Zur Tagesübersicht"><span class="brand-monogram" aria-hidden="true">S</span><span class="brand-copy"><span class="brand-name">SCHUBERT</span><span class="brand-sub">Design Suite</span></span></a>
    <button class="icon-button sidebar-toggle" aria-label={compact?'Seitenleiste ausklappen':'Seitenleiste einklappen'} aria-expanded={!compact} aria-controls="workspace-sidebar" title={compact?undefined:'Seitenleiste einklappen'} onclick={ontoggle} {@attach named('Seitenleiste ausklappen')}><Icon name={compact?'panel-open':'panel-close'} size={19}/></button>
    <button class="icon-button sidebar-close" aria-label="Navigation schließen" onclick={onclose}><Icon name="close"/></button>
  </div>
  <nav class="side-nav" aria-label="Arbeitsbereiche">
    {#each main as group (group.key)}{@render area(group)}{/each}
    <div class="nav-section"></div>
    {#if permitted(data,'tasks')}{@render entry('Aufgaben','/tasks','check',slug==='tasks',data.summary?.openTaskCount)}{/if}
    {#each administration as group (group.key)}{@render area(group)}{/each}
    {@render entry('Hilfe & Einführung','/help','help',data.view==='help')}
  </nav>
  {#if data.summary?.trainingMode&&!phone}<a class="training-chip" href="/help?from=test" aria-label="Testbetrieb: Beispieldaten für den Test, Hinweise öffnen" title={compact?undefined:'Beispieldaten zum Ausprobieren. Hinweise zum Testen öffnen.'} {@attach named('Testbetrieb, nur Beispieldaten')}>Test<span class="rest">betrieb</span></a>{/if}
  <div class="side-footer">
    <a class="profile" class:active={slug==='account'} href="/account" aria-label="Meine Einstellungen" aria-describedby="rail-person" aria-current={slug==='account'?'page':undefined} {@attach named('Meine Einstellungen')}>
      <span class="avatar" aria-hidden="true">{initials||'S'}</span>
      <span class="profile-details"><span class="profile-name" id="rail-person">{data.user?.name||'Persönlicher Zugang'}</span><span class="profile-link">Einstellungen</span></span>
    </a>
    {#if data.summary?.feedback?.enabled&&data.user}<button class="icon-button sidebar-feedback" data-feedback-private aria-label="Feedback" aria-haspopup="dialog" aria-keyshortcuts="Alt+Shift+F" title={compact?undefined:'Feedback geben · Alt + Umschalt + F'} onclick={onfeedback} {@attach named('Feedback geben')}><Icon name="flag" size={19}/></button>{/if}
    <button class="icon-button" aria-label="Abmelden" title={compact?undefined:'Abmelden'} onclick={onlogout} {@attach named('Abmelden')}><Icon name="logout" size={18}/></button>
  </div>
</aside>
{#if hint&&compact}<div class="rail-tooltip" aria-hidden="true" style:left={hint.left+'px'} style:top={hint.top+'px'}>{hint.label}</div>{/if}
{#snippet area(group:AreaGroup)}
  {@const here=!own&&active===group.key}{@const listed=here&&!compact&&areas.length>1}
  <a class="nav-item" class:active={here} class:has-sub={listed} aria-current={here?(listed?'true':'page'):undefined} href={hrefOf(group)} aria-label={group.label} title={compact?undefined:group.label} {@attach named(group.label)}><Icon name={group.icon} size={20}/><span class="nav-label">{group.label.replace('erbibliothek','er\u00adbibliothek')}</span></a>
  {#if listed}<div class="nav-sub" role="group" aria-label={`Bereiche in ${group.label}`}>
    {#each split.daily as item (item.slug)}{@render sub(item)}{/each}
    {#if split.more.length}
      <button type="button" class="nav-subitem nav-more" aria-expanded={unfolded} aria-controls="rail-more" onclick={()=>more=!unfolded}>Weitere<Icon name="down" size={16}/></button>
      <div id="rail-more" class="nav-rest" hidden={!unfolded}>{#each split.more as item (item.slug)}{@render sub(item)}{/each}</div>
    {/if}
  </div>{/if}
{/snippet}
{#snippet sub(item:{slug:string;label:string})}<a class="nav-subitem" class:active={slug===item.slug} aria-current={slug===item.slug?'page':undefined} href={areaHref(item.slug)}>{item.label}</a>{/snippet}
{#snippet entry(label:string,href:string,icon:string,here:boolean,count?:number)}
  <a class="nav-item" class:active={here} aria-current={here?'page':undefined} {href} aria-label={label} title={compact?undefined:label} {@attach named(label)}><Icon name={icon} size={20}/><span class="nav-label">{label}</span>{#if count}<span class="nav-badge">{count}</span>{/if}</a>
{/snippet}
