<script lang="ts">
  import {settledFields,type FieldFact} from '#lib/client/next-step.ts';
  /** The parts of an order side by side. Each groove fills as its part moves on; several can run at once. */
  let {facts,compact=false}:{facts:FieldFact[];compact?:boolean}=$props();
  const running=$derived(facts.filter(fact=>['run','wait','stop'].includes(fact.state)));
</script>
<div class="stations" class:compact>
  <ol aria-label="Stand des Auftrags" style:--parts={facts.length}>
    {#each facts as fact (fact.key)}<li class={fact.state}><span class="groove" aria-hidden="true"></span><span class="part">{fact.name}</span><span class="word">{fact.word}</span></li>{/each}
  </ol>
  <p class="summary">{settledFields(facts)} von {facts.length} erledigt{#each running as fact (fact.key)}<span class="now">{fact.name}: {fact.word}</span>{/each}</p>
</div>
<style>
  ol { display: grid; grid-template-columns: repeat(var(--parts), minmax(0, 1fr)); gap: 0 12px; margin: 0; padding: 0; list-style: none; }
  li { display: grid; align-content: start; min-width: 0; }
  .groove { position: relative; height: 8px; margin-bottom: 10px; overflow: hidden; border-radius: 4px; background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px color-mix(in srgb, var(--ink) 12%, transparent); }
  .groove::after { content: ''; position: absolute; inset: 0; border-radius: 4px; background: var(--ink); transform: translateX(-101%); transition: transform var(--move) var(--ease); }
  .done .groove::after { transform: none; }
  .run .groove::after { background: var(--info); transform: translateX(-50%); }
  .wait .groove::after { background: var(--warning); transform: translateX(-50%); }
  .stop .groove::after { background: var(--danger); transform: none; }
  .none .groove { background: none; box-shadow: inset 0 0 0 1px var(--line); }
  .part { color: var(--muted); font-size: var(--type-note); line-height: 1.4; }
  .word { font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; hyphens: auto; }
  .open .word, .none .word { color: var(--muted); font-weight: 500; }
  .wait .word { color: var(--warning); } .stop .word { color: var(--danger); }
  .summary { display: none; color: var(--ink); font-weight: 600; }
  .now { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  .compact ol { gap: 0 6px; } .compact .groove { height: 6px; margin-bottom: 0; }
  .compact :is(.part, .word) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .compact .summary { display: block; margin-top: 8px; }
  @media (max-width: 760px) {
    ol { gap: 0 6px; } .groove { height: 7px; margin-bottom: 0; }
    .part, .word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .summary { display: block; margin-top: 9px; }
  }
</style>
