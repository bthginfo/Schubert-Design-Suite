<script lang="ts">
  import {gapsOf, secondsOf, type Piece} from '#lib/client/time-day.ts';
  import {clockTime, durationText, orderParts} from '#lib/client/time-format.ts';
  import {display} from '#lib/client/api.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  /** The day in words, one line per piece. The same content as the band, readable everywhere and usable without a pointer. */
  type Line = Piece & {recording?: string; index?: number; open?: boolean; state?: string};
  let {data, pieces, day, now, pictures = true, onpick, ongap}: {data: AppData; pieces: Line[]; day: string; now: number; pictures?: boolean; onpick?: (recording: string, piece: number) => void; ongap?: (from: number, to: number) => void} = $props();
  const orderName = (piece: Piece) => piece.orderId ? data.lookups?.orders?.find(order => order.id === piece.orderId)?.name ?? display(piece.orderId, 'order_id', data) : '';
  const gaps = $derived(new Map((ongap ? gapsOf(pieces) : []).map(gap => [gap.to, gap])));
  const heading = (piece: Piece) => piece.kind === 'break' ? 'Pause' : orderParts(orderName(piece)).title || orderName(piece) || (piece.assigned ? 'Ohne Auftrag' : 'Arbeit, Zuordnung offen');
  const about = (piece: Piece) => piece.kind === 'break' ? '' : [piece.activity ? display(piece.activity, 'activity') : '', orderParts(orderName(piece)).title ? orderParts(orderName(piece)).number : ''].filter(Boolean).join(', ');
</script>
<ol>
  {#each pieces as piece (piece.id)}
    {@const gap = gaps.get(piece.from)}
    {#if gap}<li class="gap"><span class="when">{clockTime(gap.from, day)} bis {clockTime(gap.to, day)}</span><span class="what">Nicht erfasst, {durationText((gap.to - gap.from) / 1000)}</span><button type="button" class="btn small ghost" onclick={() => ongap!(gap.from, gap.to)}>Nachtragen</button></li>{/if}
    <li class="time-segment" class:rest={piece.kind === 'break'}>
      <span class="when">{clockTime(piece.from, day)} bis {piece.to === null ? 'jetzt' : clockTime(piece.to, day)}</span>
      {#if pictures && piece.kind === 'work' && piece.orderId && data.pictures?.[piece.orderId]}<span class="picture"><RecordImage {data} id={piece.orderId} slug="orders"/></span>{/if}
      <span class="what"><strong>{heading(piece)}</strong>{#if about(piece)}<small>{about(piece)}</small>{/if}{#if piece.state}<small class="state">{piece.state}</small>{/if}</span>
      <span class="long">{durationText(secondsOf(piece, now))}</span>
      {#if onpick}{#if piece.open}<button type="button" class="change" aria-label={`${heading(piece)}, ${clockTime(piece.from, day)} bis ${clockTime(piece.to, day)} korrigieren`} onclick={() => onpick(piece.recording!, piece.index!)}><Icon name="edit" size={18}/></button>{:else}<span class="change" aria-hidden="true"></span>{/if}{/if}
    </li>
  {/each}
</ol>
<style>
  ol { margin: 0; padding: 0; list-style: none; }
  li { position: relative; display: flex; align-items: center; gap: 6px 18px; min-height: 56px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); }
  .when { flex: 0 0 8.5rem; font-variant-numeric: tabular-nums; }
  .picture { flex: none; width: 56px; }
  .what { flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.4; }
  strong { font-weight: 600; }
  small { display: block; color: var(--muted); font-size: var(--type-note); }
  .state { color: var(--warning); }
  .rest strong { font-weight: 500; }
  .rest .when, .rest .what, .rest .long, .gap { color: var(--muted); }
  .long { flex: none; font-variant-numeric: tabular-nums; }
  .change { display: grid; place-items: center; flex: none; width: 44px; height: 44px; margin-right: -8px; border-radius: var(--radius-control); color: var(--muted); }
  @media (hover: hover) { button.change:hover { background: color-mix(in srgb, var(--ink) 8%, transparent); color: var(--ink); } }
  @media (max-width: 760px) {
    li { flex-wrap: wrap; gap: 2px 12px; padding: 10px 0; }
    .when { flex: 1 1 calc(100% - 110px); }
    .long { order: 1; }
    .what { order: 2; flex: 1 1 calc(100% - 60px); }
    .picture { order: 2; }
    .change { order: 3; margin-block: -12px; }
    /* The whole line is the target for a thumb. */
    button.change::after { content: ''; position: absolute; inset: 0; }
    .gap .btn { order: 3; }
  }
</style>
