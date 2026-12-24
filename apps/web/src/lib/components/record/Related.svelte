<script lang="ts">
  import type {AppData,Row} from '#lib/client/types.ts';
  import {inOrder,kin,relatedFacts} from '#lib/client/record-view.ts';
  import {dayOf} from '#lib/client/today.ts';
  import Icon from '../Icon.svelte';
  import Status from '../Status.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  /** Records that belong to this one, one line each: what, when or who, how much, how far. */
  let {name,items,data,now,hrefOf,create,title,nothing,level=2,limit=6}:{name:string;items:Row[];data:AppData;now:number;hrefOf:(item:Row)=>string|undefined;create?:{label:string;href:string};title?:string;/** Sentence where there is none yet. */nothing?:string;level?:2|3;limit?:number}=$props();
  const today=$derived(dayOf(now)),pictured=$derived(['planning_projects','orders','quotes'].includes(name)&&items.some(item=>data.pictures?.[item.id]));
  let all=$state(false);
  const sorted=$derived(inOrder(name,items,now)),shown=$derived(all||items.length<=limit+1?sorted:sorted.slice(0,limit)),heading=$derived(title??kin[name]?.title??''),uid=$props.id();
</script>
<section class="related" class:sub={level===3} aria-labelledby={uid}>
  <header><svelte:element this={`h${level}`} id={uid}>{heading}{#if items.length>1}<span class="count">{items.length}</span>{/if}</svelte:element>{#if create}<a class="text-link" href={create.href}><Icon name="plus" size={17}/>{create.label}</a>{/if}</header>
  {#if items.length}<ul>{#each shown as item (item.id)}{@const facts=relatedFacts(name,item,today,data)}{@const href=hrefOf(item)}
    <li><svelte:element this={href?'a':'div'} class="row" {href}>
      {#if pictured}<RecordImage {data} id={item.id} slug={kin[name]?.slug??''} name={facts.title}/>{/if}
      <span class="copy"><span class="title">{facts.title}</span>{#if facts.note}<span class="note" class:late={/überfällig$/.test(facts.note)}>{facts.note}</span>{/if}</span>
      {#if facts.amount}<span class="amount">{facts.amount}</span>{/if}{#if facts.status}<Status value={facts.status}/>{/if}
    </svelte:element></li>{/each}</ul>
    {#if shown.length<items.length}<button type="button" class="text-link more" onclick={()=>all=true}>{items.length-shown.length} weitere zeigen</button>{/if}
  {:else}<p class="nothing">{nothing??`Noch keine Einträge.`}</p>{/if}
</section>
<style>
  header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 18px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  h2 { font-size: var(--type-section); } h3 { font-size: var(--type-card); }
  .count { margin-left: 9px; color: var(--muted); font-size: 1rem; font-weight: 500; }
  ul { margin: 0; padding: 0; list-style: none; }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; grid-auto-flow: column; align-items: center; gap: 2px 20px; min-height: 60px; margin-inline: -12px; padding: 10px 12px; border-radius: var(--radius-control); color: inherit; }
  .row:has(> :global(.record-image)) { grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 2px 16px; }
  li + li { border-top: 1px solid var(--line-soft); }
  .copy { display: grid; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; } .title { color: var(--ink); font-weight: 600; } .note { color: var(--muted); font-size: var(--type-note); } .note.late { color: var(--danger); }
  .amount { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .row > :global(.status) { justify-self: end; }
  .nothing { padding: 13px 0 4px; color: var(--muted); } .more { min-height: 44px; }
  @media (hover: hover) { a.row:hover { background: var(--accent-wash); } a.row:hover .title { color: var(--forest); } }
  @media (max-width: 760px) { .row, .row:has(> :global(.record-image)) { grid-auto-flow: row; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 14px; } .row:has(> :global(.record-image)) { grid-template-columns: auto minmax(0, 1fr); } .copy { grid-column: 1 / -1; } .row:has(> :global(.record-image)) .copy { grid-column: 2; } .row > :global(.status) { justify-self: start; } .amount { order: 3; justify-self: end; } .row:has(> :global(.record-image)) > :global(.status) { grid-column: 2; } }
</style>
