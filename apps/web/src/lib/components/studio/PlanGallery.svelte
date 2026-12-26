<script lang="ts">
  import {recordName} from '#lib/client/api.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  import Status from '../Status.svelte';
  /** Plannings as pictures in the same light, the last ones first. The picture of a plan is the way into it. */
  let {records,pictures,title,search='',hidden={},reset='/studio',more=null,empty,whole=false}:{records:any[];pictures:any;title:string;search?:string;/** Kept while searching: customer or order of the list. */hidden?:Record<string,string|undefined>;reset?:string;more?:string|null;empty:string;/** Show every planning at once, for example for a search. */whole?:boolean}=$props();
  let width=$state(0),opened=$state(false);
  const columns=$derived(width?Math.max(2,Math.floor((width+20)/250)):4),first=$derived(width&&width<520?4:columns),all=$derived(whole||opened||!!search||records.length<=first);
  const shown=$derived(all?records:records.slice(0,first));
  const day=new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short'}),year=new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',year:'numeric'});
  const changed=(value:unknown)=>{const date=value?new Date(value as string):null;return date&&!Number.isNaN(date.getTime())?(date.getFullYear()===new Date().getFullYear()?day:year).format(date):null;};
</script>

<section class="project-list" aria-labelledby="studio-plans-title" bind:clientWidth={width}>
  <header><h2 id="studio-plans-title">{title}</h2>{#if !all}<button type="button" class="show-all" onclick={()=>opened=true}>Alle zeigen</button>{/if}
    <form class="project-search" action="/studio" method="GET">{#each Object.entries(hidden) as [key,value]}{#if value}<input type="hidden" name={key} {value}/>{/if}{/each}
      <label class="sr-only" for="studio-project-search">Planung suchen</label><input id="studio-project-search" type="search" name="q" maxlength="120" value={search} placeholder="Name suchen"/><button class="btn" type="submit"><Icon name="search" size={17}/><span>Suchen</span></button>{#if search}<a class="btn ghost" href={reset}>Zurücksetzen</a>{/if}</form>
  </header>
  {#if records.length}
    <ul style="--columns:{columns}">{#each shown as project (project.id)}{@const date=changed(project.updated_at)}
      <li><a href={`/studio/${project.id}`}><PlanImage card={pictures?.[project.id]} kind={project.kind} size="m" morph={`/studio/${project.id}`}/><strong>{recordName(project)}</strong></a>
        <p><Status value={project.status??'draft'}/>{#if date}<span>geändert {date}</span>{/if}</p></li>
    {/each}</ul>
  {:else}<p class="empty-projects">{empty}</p>{/if}
  {#if all&&more}<footer><a class="btn" href={more}>Weitere Planungen<Icon name="chevron" size={16}/></a></footer>{/if}
</section>

<style>
  .project-list { margin-bottom: 44px; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin-bottom: 16px; }
  .show-all { min-height: 44px; padding: 0 4px; color: var(--forest); font-weight: 550; } @media (hover: hover) { .show-all:hover { text-decoration: underline; text-underline-offset: 4px; } }
  .project-search { display: flex; flex: 0 1 400px; gap: 8px; min-width: 0; margin-left: auto; }
  .project-search input[type=search] { flex: 1; width: 100%; min-width: 0; min-height: 44px; padding: 9px 18px; border: 0; border-radius: 22px; background: var(--wash); color: var(--ink); } .project-search input::placeholder { color: var(--muted); opacity: 1; }
  .project-search .btn { flex: none; }
  ul { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: 28px 20px; margin: 0; padding: 0; list-style: none; }
  li { position: relative; display: grid; align-content: start; min-width: 0; }
  a:not(.btn) { display: grid; gap: 11px; }
  /* The whole tile opens the plan; the name stays its only link. */
  a:not(.btn)::after { content: ''; position: absolute; inset: 0; }
  li:has(a:focus-visible) { outline: 2px solid var(--forest); outline-offset: 5px; border-radius: var(--radius-control); } li a:focus-visible { outline: 0; }
  li :global(.plan-image) { box-shadow: var(--contact); transition: box-shadow var(--move) var(--ease); }
  @media (hover: hover) { li:hover :global(.plan-image) { box-shadow: var(--cast); } li:hover strong { color: var(--forest); } }
  strong { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; font-size: var(--type-card); line-height: 1.35; overflow-wrap: anywhere; }
  li p { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; margin-top: 3px; } p > span { font-size: var(--type-note); }
  .empty-projects { max-width: 56ch; padding: 8px 0 20px; }
  footer { display: flex; justify-content: flex-end; padding-top: 18px; }
  @media (max-width: 760px) { ul { gap: 22px 14px; } strong { font-size: 1rem; } .project-search { flex-basis: 100%; } .project-search .btn:not(.ghost) { width: 48px; padding: 0; border-radius: 50%; } .project-search .btn:not(.ghost) span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } footer .btn { width: 100%; } }
</style>
