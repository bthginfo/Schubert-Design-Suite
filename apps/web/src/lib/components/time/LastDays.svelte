<script lang="ts">
  import {axisFor} from '#lib/client/dispatch-board.ts';
  import {minuteOn, type DaySummary} from '#lib/client/time-day.ts';
  import {hoursText} from '#lib/client/time-format.ts';
  import MiniBand from './MiniBand.svelte';
  /** The last days as small bands on one scale, so a day that still has to be handed in is easy to spot. */
  let {days, selected, now}: {days: DaySummary[]; selected: string; now: number} = $props();
  const words: Record<DaySummary['state'], [string, string]> = {open: ['Noch abgeben', 'warning'], running: ['Läuft', 'info'], submitted: ['Wird geprüft', 'warning'], approved: ['Genehmigt', 'success'], returned: ['Rückfrage', 'danger']};
  const axis = $derived(axisFor(days.flatMap(item => item.pieces.map(piece => ({from: minuteOn(item.day, piece.from), to: minuteOn(item.day, piece.to ?? now)})))));
  const name = new Intl.DateTimeFormat('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC'}), full = new Intl.DateTimeFormat('de-DE', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'});
  const noon = (day: string) => new Date(day + 'T12:00:00Z');
</script>
<ul>
  {#each days as item (item.day)}
    <li><a href={`/time?date=${item.day}`} data-sveltekit-reset="false" aria-current={item.day === selected ? 'date' : undefined} aria-label={`${full.format(noon(item.day))}: ${hoursText(item.work)} Arbeit, ${words[item.state][0]}`}>
      <span class="day">{name.format(noon(item.day))}</span><MiniBand day={item.day} pieces={item.pieces} {now} {axis} height={20} label=""/><span class="hours">{hoursText(item.work)}</span><span class="status {words[item.state][1]}"><span class="status-dot"></span>{words[item.state][0]}</span>
    </a></li>
  {/each}
</ul>
<style>
  ul { margin: 0; padding: 0; list-style: none; }
  a { display: grid; grid-template-columns: 5.4rem minmax(0, 1fr) 4rem 8.2rem; align-items: center; gap: 12px; min-height: 48px; padding: 6px 10px; margin-inline: -10px; border-radius: var(--radius-control); color: var(--ink); }
  li + li a { box-shadow: 0 -1px 0 var(--line-soft); }
  .hours { text-align: right; }
  .day, .hours { font-variant-numeric: tabular-nums; }
  [aria-current] { background: color-mix(in srgb, var(--surface-raised) 66%, var(--canvas)); font-weight: 600; }
  @media (hover: hover) { a:hover { background: color-mix(in srgb, var(--ink) 5%, transparent); } }
  @media (max-width: 460px) { a { grid-template-columns: 5.4rem minmax(0, 1fr) auto; gap: 4px 12px; padding-block: 8px; } a :global(.mini) { grid-column: 1 / -1; grid-row: 2; } .hours { order: 1; text-align: left; } .status { order: 1; } }
</style>
