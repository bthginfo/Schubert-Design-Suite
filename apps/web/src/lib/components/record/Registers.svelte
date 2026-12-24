<script lang="ts">
  import {settledFields,type FieldFact} from '#lib/client/next-step.ts';
  import Icon from '../Icon.svelte';
  /** The six parts of an order are also its pages: each shows how far it is, a press opens what belongs to it. */
  let {facts,pages,open,onopen}:{facts:FieldFact[];/** Page behind each part; a part without one is only told. */pages:Partial<Record<FieldFact['key'],string>>;open:string;onopen:(tab:string)=>void}=$props();
  const plain=(event:MouseEvent)=>event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey;
</script>
<nav class="registers" aria-label="Teile des Auftrags" style:--parts={facts.length}>
  <p class="sr-only">{settledFields(facts)} von {facts.length} erledigt</p>
  <ul>{#each facts as fact (fact.key)}{@const page=pages[fact.key]}<li class={fact.state}>
    <svelte:element this={page?'a':'div'} class="register" class:chosen={!!page&&page===open} href={page?`?tab=${page}`:undefined} aria-current={page&&page===open?'page':undefined}
      onclick={page?(event:MouseEvent)=>{if(plain(event)){event.preventDefault();onopen(page===open?'overview':page);}}:undefined} role={page?undefined:'group'}>
      <span class="groove" aria-hidden="true"></span><span class="part">{fact.name}{#if page}<Icon name={page===open?'close':'chevron'} size={16}/>{/if}</span><span class="word">{fact.word}</span>
    </svelte:element></li>{/each}</ul>
</nav>
<style>
  .registers { margin-bottom: 36px; }
  ul { display: grid; grid-template-columns: repeat(var(--parts), minmax(0, 1fr)); gap: 0 4px; margin: 0 -10px; padding: 0; list-style: none; }
  li { display: grid; min-width: 0; }
  .register { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; min-width: 0; padding: 12px 10px 14px; border-radius: var(--radius-control); color: inherit; }
  .groove { position: relative; height: 8px; margin-bottom: 11px; overflow: hidden; border-radius: 4px; background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px color-mix(in srgb, var(--ink) 12%, transparent); }
  .groove::after { content: ''; position: absolute; inset: 0; border-radius: 4px; background: var(--ink); transform: translateX(-101%); }
  .done .groove::after { transform: none; }
  .run .groove::after { background: var(--info); transform: translateX(-50%); }
  .wait .groove::after { background: var(--warning); transform: translateX(-50%); }
  .stop .groove::after { background: var(--danger); transform: none; }
  .none .groove { background: none; box-shadow: inset 0 0 0 1px var(--line); }
  .part { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-weight: 600; line-height: 1.4; }
  .part :global(svg) { flex: none; color: var(--muted); }
  .word { color: var(--muted); font-size: var(--type-note); line-height: 1.4; overflow-wrap: anywhere; hyphens: auto; }
  .wait .word { color: var(--warning); } .stop .word { color: var(--danger); }
  .chosen { background: var(--well); box-shadow: var(--pressed); }
  .chosen .groove { background: var(--canvas); }
  @media (hover: hover) { a.register:not(.chosen):hover { background: var(--accent-wash); } a.register:hover .part { color: var(--forest); } }
  @media (max-width: 760px) {
    .registers { margin-bottom: 26px; }
    ul { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; margin-inline: -8px; }
    .register { min-height: 78px; padding: 10px 8px; } .groove { height: 7px; margin-bottom: 8px; }
  }
  /* Three words side by side need the room of the arrows. */
  @media (max-width: 420px) { .part :global(svg) { display: none; } }
</style>
