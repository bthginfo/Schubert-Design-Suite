<script lang="ts" module>
  export type Mark={key:string;name:string;href:string;active:boolean;count?:number;icon?:string;/** An active mark that goes away when pressed. */removes?:boolean};
</script>
<script lang="ts">
  import Icon from '../Icon.svelte';
  /** Filters as marks: each is a link, works at once and can be shared. States first, then what presses, then what was chosen in the panel. */
  let {states,quick,chosen,views}:{states:Mark[];quick:Mark[];chosen:Mark[];views:Mark[]}=$props();
</script>
{#if states.length||quick.length||chosen.length||views.length}<div class="marks">
  {#if states.length}<nav class="status-filters" aria-label="Nach Status filtern">{#each states as item (item.key)}{@render mark(item)}{/each}</nav>{/if}
  {#if quick.length||chosen.length}<div class="group" class:divided={!!states.length} role="group" aria-label="Auswahl eingrenzen">{#each [...quick,...chosen] as item (item.key)}{@render mark(item)}{/each}</div>{/if}
  {#if views.length}<nav class="group divided" aria-label="Gespeicherte Ansichten">{#each views as item (item.key)}{@render mark(item)}{/each}</nav>{/if}
</div>{/if}
{#snippet mark(item:Mark)}<a class="mark" class:active={item.active} aria-current={item.active?'true':undefined} href={item.href}>{#if item.icon}<Icon name={item.icon} size={16}/>{/if}{item.name}{#if item.count!==undefined}<span class="count">{item.count}</span>{/if}{#if item.removes&&item.active}<Icon name="close" size={15}/><span class="sr-only">, aufheben</span>{/if}</a>{/snippet}
<style>
  .marks { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
  .status-filters, .group { display: contents; }
  .mark { position: relative; display: inline-flex; align-items: center; gap: 7px; flex: none; min-height: 38px; padding: 4px 12px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; font-weight: 500; line-height: 1.3; box-shadow: inset 0 0 0 1px var(--line); }
  .mark.active { background: var(--well); color: var(--ink); font-weight: 600; box-shadow: var(--pressed), inset 0 0 0 1px var(--field-edge); }
  .count { font-weight: 500; font-variant-numeric: tabular-nums; }
  .group.divided > .mark:first-child { margin-left: 13px; }
  .group.divided > .mark:first-child::before { content: ''; position: absolute; margin-left: -22px; width: 1px; height: 22px; background: var(--line); }
  @media (hover: hover) { .mark:not(.active):hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 5%, transparent); } }
  @media (pointer: coarse) { .mark { min-height: 44px; } }
  @media (max-width: 760px) {
    /* One line that moves under the thumb; the edge fades where more follows. Positioned, so the hidden words for
       screen readers scroll along instead of widening the page. */
    .marks { position: relative; flex-wrap: nowrap; margin-inline: -16px; padding: 3px 16px; overflow: auto hidden; scrollbar-width: none; mask-image: linear-gradient(90deg, transparent, #000 16px calc(100% - 26px), transparent); }
    .mark { min-height: 44px; white-space: nowrap; }
  }
</style>
