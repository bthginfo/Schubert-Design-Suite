<script lang="ts">
  import {axisFor} from '#lib/client/dispatch-board.ts';
  import {minuteOn, type Piece} from '#lib/client/time-day.ts';
  /** A day at a glance: work lies in the groove, a pause leaves it open. Read out as one sentence, or not at all where the row beside it already says it. */
  let {day, pieces, now, label, height = 18, axis}: {day: string; pieces: Piece[]; now: number; label: string; height?: number; axis?: {from: number; to: number}} = $props();
  const spans = $derived(pieces.map(piece => ({id: piece.id, kind: piece.kind, from: minuteOn(day, piece.from), to: minuteOn(day, piece.to ?? now)})));
  const range = $derived(axis ?? axisFor(spans)), width = $derived(range.to - range.from);
  const place = (from: number, to: number) => `left:${Math.max(0, (from - range.from) / width) * 100}%;width:${Math.max(0, Math.min(range.to, to) - Math.max(range.from, from)) / width * 100}%`;
</script>
<span class="mini" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} style="height:{height}px;--hours:{width / 60}">
  {#each spans.filter(item => item.kind === 'work') as item (item.id)}<i style={place(item.from, item.to)}></i>{/each}
</span>
<style>
  .mini { position: relative; display: block; min-width: 0; overflow: hidden; border-radius: var(--radius-mark); background: repeating-linear-gradient(90deg, color-mix(in srgb, var(--ink) 11%, transparent) 0 1px, transparent 1px calc(100% / var(--hours))), color-mix(in srgb, var(--well) 62%, transparent); box-shadow: var(--pressed); }
  i { position: absolute; inset-block: 2px; min-width: 2px; border-radius: 2px; background: light-dark(var(--forest), color-mix(in srgb, var(--forest) 78%, var(--well))); box-shadow: inset 1px 1px 0 rgb(255 255 255 / .22); }
</style>
