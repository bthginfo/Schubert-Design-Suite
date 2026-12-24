<script lang="ts">
  import {piecesOf, totalsOf} from '#lib/client/time-day.ts';
  import {businessDay, durationText, hoursText} from '#lib/client/time-format.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import MiniBand from './time/MiniBand.svelte';
  import PieceList from './time/PieceList.svelte';
  /** One recorded state of a day: how it lay, how long it was, and what was done. */
  let {snapshot = {}, data, axis}: {snapshot?: Row; data: AppData; axis?: {from: number; to: number}} = $props();
  const now = Date.now();
  const pieces = $derived(piecesOf(snapshot.segments?.length ? snapshot.segments : snapshot.allocations ?? [], snapshot.allocations ?? []));
  const day = $derived(pieces.length ? businessDay(pieces[0]!.from) : ''), totals = $derived(totalsOf(pieces, now)), note = $derived(snapshot.session?.notes || snapshot.reason || '');
</script>
<div>
  {#if pieces.length}
    <p class="sum"><strong>{hoursText(totals.work)}</strong> Arbeit, {durationText(totals.rest)} Pause</p>
    <MiniBand {day} {pieces} {now} {axis} height={24} label="Lage am Tag"/>
    <PieceList {data} {pieces} {day} {now}/>
  {:else}<p>Für diesen Stand liegen keine bestätigten Zeiten vor.{snapshot.conflicts?.length ? ` ${snapshot.conflicts.length === 1 ? 'Ein ursprünglicher Eintrag ist' : `${snapshot.conflicts.length} ursprüngliche Einträge sind`} als Nachweis erhalten.` : ''}</p>{/if}
  {#if note}<p class="note">Notiz: {note}</p>{/if}
</div>
<style>
  div { min-width: 0; }
  .sum { margin-bottom: 8px; font-variant-numeric: tabular-nums; }
  strong { color: var(--ink); }
  div > :global(.mini) { margin-bottom: 4px; }
  .note { margin-top: 10px; overflow-wrap: anywhere; }
</style>
