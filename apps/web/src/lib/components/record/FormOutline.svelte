<script lang="ts" module>
  export type OutlineItem = {key: string; title: string; mark: 'empty' | 'missing' | 'filled'; words: string; missing?: number};
</script>
<script lang="ts">
  /** The parts of a form and what already stands in them. On wide screens it is the running summary, on narrow ones a row of doors. */
  let {items, active, onjump}: {items: OutlineItem[]; active: string; onjump: (key: string) => void} = $props();
  const uid = $props.id();
</script>
<nav class="editor-outline" aria-label="Abschnitte im Formular">
  {#each items as item (item.key)}
    <button type="button" aria-label={item.title} aria-describedby="{uid}-{item.key}" aria-current={active === item.key ? 'location' : undefined} onclick={() => onjump(item.key)}>
      <span class="mark {item.mark}" aria-hidden="true">{#if item.mark === 'filled'}<svg viewBox="0 0 12 12" width="12" height="12"><path d="m2.500 6.300 2.300 2.300 4.700-5"/></svg>{/if}</span>
      <span class="copy"><span class="name">{item.title}</span>
        <span class="words" id="{uid}-{item.key}">{item.words}{#if item.missing}<span class="gap">{item.words ? '. ' : ''}{item.missing === 1 ? 'Eine Angabe fehlt' : `${item.missing} Angaben fehlen`}</span>{/if}</span></span>
    </button>
  {/each}
</nav>
<style>
  nav { display: flex; min-width: 0; }
  button { display: flex; gap: 12px; min-width: 0; color: var(--muted); text-align: left; line-height: 1.4; }
  .mark { display: grid; place-items: center; flex: none; width: 20px; height: 20px; margin-top: 1px; border: 1.75px solid var(--field-edge); border-radius: 50%; }
  .mark.missing { border-color: var(--forest); }
  .mark.filled { border-color: var(--forest); background: var(--forest); }
  .mark path { fill: none; stroke: light-dark(#fff, #14201a); stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
  .copy { display: grid; min-width: 0; }
  .name { color: var(--ink); font-weight: 550; }
  .words { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; color: var(--muted); font-size: var(--type-note); overflow-wrap: anywhere; }
  .gap { color: var(--muted); }
  [aria-current] .name { font-weight: 650; }
  @media (min-width: 1000px) {
    nav { flex-direction: column; gap: 2px; padding: 30px 12px 30px 24px; overflow-y: auto; }
    button { padding: 11px 14px; border-radius: var(--radius-control); }
    [aria-current] { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  }
  @media (hover: hover) { button:hover .name { color: var(--forest); } }
  /* Narrow, or beside an emerging document without room for a third column: one row above the form. */
  @media (max-width: 999px) { nav { gap: 2px; padding: 0 10px; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; } button { flex: none; align-items: center; gap: 8px; min-height: 48px; padding: 6px 10px; } .words { display: none; } .mark { margin: 0; } [aria-current] { box-shadow: inset 0 -2.5px 0 var(--forest); } }
  @media (min-width: 1000px) and (max-width: 1360px) {
    :global(.modal.with-sheet) > nav { flex-direction: row; gap: 4px; padding: 0 18px; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; }
    :global(.modal.with-sheet) > nav > button { flex: none; align-items: center; gap: 8px; min-height: 48px; padding: 6px 12px; border-radius: 0; background: none; }
    :global(.modal.with-sheet) > nav .words { display: none; }
    :global(.modal.with-sheet) > nav .mark { margin: 0; }
    :global(.modal.with-sheet) > nav > [aria-current] { box-shadow: inset 0 -2.5px 0 var(--forest); }
  }
</style>
