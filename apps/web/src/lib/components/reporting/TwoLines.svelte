<script lang="ts">
  import {titleParts} from '#lib/client/report-view.ts';
  /** A long record title as two short lines: whose it is, then what it is about. */
  let {name, href}: {name: string; href?: string} = $props();
  const parts = $derived(titleParts(name));
</script>

<span class="two">{#if href}<a {href}>{parts.lead}{#if parts.rest}<span class="sr-only">, {parts.rest}</span>{/if}</a>{:else}<span class="lead">{parts.lead}</span>{/if}{#if parts.rest}<small aria-hidden={href ? 'true' : undefined}>{parts.rest}</small>{/if}</span>

<style>
  .two { display: grid; min-width: 0; overflow-wrap: anywhere; } a, .lead { color: var(--ink); font-weight: 600; } small { color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  @media (hover: hover) { a:hover { color: var(--forest); } }
</style>
