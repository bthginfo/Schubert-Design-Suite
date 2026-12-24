<script lang="ts">
  import {axisFor, snap, timeText} from '#lib/client/dispatch-board.ts';
  import {clampEdge, edgesOf, instantOn, minuteOn, moveEdge, secondsOf, type Piece} from '#lib/client/time-day.ts';
  import {trackDrag, type Point} from '#lib/client/track-drag.ts';
  import {durationText, orderParts} from '#lib/client/time-format.ts';
  import type {AppData} from '#lib/client/types.ts';
  import RecordImage from '../ui/RecordImage.svelte';
  /** One recording from start to finish. Its pieces can only be corrected once it has ended and is not being reviewed. */
  type Recording = {id: string; pieces: Piece[]; open: boolean};
  let {data, day, recordings, now, today, name, onpick, onedge, ongap}: {
    data: AppData; day: string; recordings: Recording[]; now: number; today: string; name: (piece: Piece) => string;
    onpick: (recording: string, piece: number) => void; onedge: (recording: string, edge: number, instant: number) => void; ongap: (from: number, to: number) => void;
  } = $props();
  let held = $state<{id: string; edge: number; instant: number} | null>(null), track = $state<HTMLElement>(), hint = $state<{from: number; to: number} | null>(null);
  const shown = $derived(recordings.map(item => held?.id === item.id ? {...item, pieces: moveEdge(item.pieces, held.edge, held.instant)} : item));
  const spans = $derived(recordings.flatMap(item => item.pieces.map(piece => ({from: minuteOn(day, piece.from), to: minuteOn(day, piece.to ?? now)}))));
  const axis = $derived(axisFor(spans)), width = $derived(axis.to - axis.from), present = $derived(day === today ? minuteOn(day, now) : -1);
  const at = (minute: number) => (Math.max(axis.from, Math.min(axis.to, minute)) - axis.from) / width * 100;
  const minuteAt = (x: number) => { const box = track!.getBoundingClientRect(); return axis.from + (x - box.left) / box.width * width; };
  const text = (piece: Piece) => piece.kind === 'break' ? 'Pause' : orderParts(name(piece)).title || name(piece);
  const span = (piece: Piece) => `${timeText(minuteOn(day, piece.from) % 1440)} bis ${piece.to === null ? 'jetzt' : timeText(minuteOn(day, piece.to) % 1440)}`;
  const long = (piece: Piece) => durationText(secondsOf(piece, now));

  function grab(event: PointerEvent, item: Recording, edge: number) {
    event.stopPropagation(); hint = null;
    const before = edgesOf(item.pieces)[edge]!, box = track!.getBoundingClientRect(), off = event.clientX - (box.left + at(minuteOn(day, before)) / 100 * box.width);
    const place = (point: Point) => { held = {id: item.id, edge, instant: clampEdge(item.pieces, edge, instantOn(day, snap(minuteAt(point.x - off), 5)), now)}; };
    trackDrag(event, {start: () => { held = {id: item.id, edge, instant: before}; }, move: place, cancel: () => { held = null; },
      drop: point => { place(point); const {instant} = held!; held = null; if (instant !== before) onedge(item.id, edge, instant); }}, {slack: 3});
  }
  /** The free time around the pointer that already lies in the past: a whole gap, or one hour of it. */
  function freeAt(x: number) {
    const minute = minuteAt(x), latest = day === today ? present : day > today ? -1 : axis.to;
    if (minute >= latest || spans.some(item => minute >= item.from && minute < item.to)) return null;
    const before = Math.max(axis.from, ...spans.filter(item => item.to <= minute).map(item => item.to)), after = Math.min(latest, ...spans.filter(item => item.from > minute).map(item => item.from));
    const closed = spans.some(item => item.to === before) && spans.some(item => item.from === after);
    if (closed && after - before <= 240) return after - before >= 5 ? {from: before, to: after} : null;
    const from = Math.max(before, Math.min(snap(minute - 30), after - 60)), to = Math.min(after, from + 60);
    return to - from >= 15 ? {from, to} : null;
  }
  const hover = (event: PointerEvent) => { hint = event.pointerType === 'mouse' && !held && event.target === track ? freeAt(event.clientX) : null; };
  function click(event: MouseEvent) { if (event.target !== track) return; const free = freeAt(event.clientX); hint = null; if (free) ongap(instantOn(day, free.from), instantOn(day, free.to)); }
</script>
<div class="band" class:holding={!!held}>
  <div class="hours" aria-hidden="true">{#each axis.hours as hour (hour)}<span class:third={hour % 3 !== 0} class:near={present > axis.from && present < axis.to && Math.abs(hour * 60 - present) < width * .045} style="left:{at(hour * 60)}%">{hour}</span>{/each}{#if present > axis.from && present < axis.to}<b style="left:{at(present)}%">{timeText(present)}</b>{/if}</div>
  <!-- Free time in the past can be filled from here; the button „Zeit nachtragen“ does the same without a pointer. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <ol class="track" bind:this={track} style="--hours:{width / 60}" aria-label="Tagesverlauf" onpointermove={hover} onpointerleave={() => hint = null} onclick={click}>
    {#each shown as item (item.id)}{#each item.pieces as piece, index (piece.id)}
      {@const image = piece.orderId && data.pictures?.[piece.orderId]}
      <li style="left:{at(minuteOn(day, piece.from))}%;width:{at(minuteOn(day, piece.to ?? now)) - at(minuteOn(day, piece.from))}%">
        <button type="button" class="piece {piece.kind}" class:running={piece.to === null} class:loose={!piece.assigned} disabled={!item.open} title={item.open ? `${span(piece)}. Zum Korrigieren öffnen` : span(piece)} aria-label={`${span(piece)}, ${text(piece)}, ${long(piece)}${item.open ? '. Korrigieren' : ''}`} onclick={() => onpick(item.id, index)}>
          {#if image}<span class="picture"><RecordImage {data} id={piece.orderId!} slug="orders"/></span>{/if}
          <span class="lines"><strong>{text(piece)}</strong><span>{long(piece)}</span></span>
        </button>
      </li>
    {/each}{#if item.open}{#each edgesOf(item.pieces) as instant, edge (edge)}
      <li class="edge" class:held={held?.id === item.id && held.edge === edge} role="presentation" style="left:{at(minuteOn(day, instant))}%" onpointerdown={event => grab(event, recordings.find(other => other.id === item.id)!, edge)}>{#if held?.id === item.id && held.edge === edge}<b>{timeText(minuteOn(day, instant) % 1440)}</b>{/if}</li>
    {/each}{/if}{/each}
    {#if hint}<li class="hint" role="presentation" style="left:{at(hint.from)}%;width:{at(hint.to) - at(hint.from)}%">{timeText(hint.from)}–{timeText(hint.to)}</li>{/if}
  </ol>
  {#if present > axis.from && present < axis.to}<i class="now" style="left:{at(present)}%"></i>{/if}
</div>
<style>
  .band { position: relative; container-type: inline-size; min-width: 0; user-select: none; -webkit-user-select: none; }
  .hours { position: relative; height: 32px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  .hours span { position: absolute; bottom: 7px; transform: translateX(-50%); }
  .hours .near { visibility: hidden; }
  .hours span:first-child { transform: none; }
  .hours span:nth-last-child(1 of span) { transform: translateX(-100%); }
  .hours b { position: absolute; bottom: 3px; transform: translateX(-50%); padding: 3px 7px; border-radius: var(--radius-mark); background: var(--canvas); color: var(--bronze); font-weight: 600; }
  .track { position: relative; height: 84px; margin: 0; padding: 0; list-style: none; border-radius: var(--radius-control); background: repeating-linear-gradient(90deg, color-mix(in srgb, var(--ink) 11%, transparent) 0 1px, transparent 1px calc(100% / var(--hours))), color-mix(in srgb, var(--well) 62%, transparent); box-shadow: var(--pressed); }
  .track > li { position: absolute; inset-block: 5px; min-width: 4px; }
  .piece { container-type: inline-size; position: absolute; inset: 0 .5px; display: flex; align-items: center; gap: 12px; min-width: 0; overflow: hidden; border-radius: 6px; text-align: left; }
  .piece:disabled { color: inherit; cursor: default; opacity: 1; }
  .work { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); color: var(--ink); }
  .work::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 4px; background: var(--forest); }
  .loose::before { background: var(--field-edge); }
  .running { border-radius: 6px 0 0 6px; }
  .break { color: var(--muted); }
  .picture { display: none; flex: none; width: 64px; margin-left: 14px; }
  .lines { display: grid; min-width: 0; padding: 0 10px 0 14px; line-height: 1.35; }
  .picture + .lines { padding-left: 14px; }
  strong { overflow: hidden; font-weight: 600; text-overflow: ellipsis; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .lines span { overflow: hidden; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: nowrap; }
  .break .lines { width: 100%; padding: 0 4px; text-align: center; }
  .break strong { font-weight: 500; }
  @container (min-width: 200px) { .picture { display: block; } .picture + .lines { padding-left: 0; } }
  @container (max-width: 74px) { .work .lines { display: none; } }
  @container (max-width: 52px) { .break .lines { display: none; } }
  .piece:focus-visible { z-index: 3; overflow: visible; outline-offset: 2px; }
  /* Both sides of an edge belong together: whoever moves it changes two times at once. */
  .track > .edge { z-index: 4; inset-block: 0; width: 18px; min-width: 0; margin-left: -9px; cursor: ew-resize; touch-action: none; }
  .edge::after { content: ''; position: absolute; inset: 0; margin: auto; width: 4px; height: 30px; border-radius: 2px; background: var(--ink); opacity: 0; transition: opacity var(--move-fast) var(--ease); }
  .edge b { position: absolute; bottom: calc(100% + 4px); left: 50%; transform: translateX(-50%); padding: 3px 8px; border-radius: var(--radius-mark); background: var(--ink); color: var(--canvas); font-weight: 600; font-variant-numeric: tabular-nums; }
  .edge.held::after { height: 100%; opacity: 1; }
  .holding { cursor: ew-resize; }
  .track > .hint { inset-block: 6px; display: grid; place-content: center; overflow: hidden; border: 1.5px dashed var(--field-edge); border-radius: 6px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; white-space: nowrap; pointer-events: none; }
  .now { position: absolute; z-index: 2; inset-block: 30px 0; width: 2px; margin-left: -1px; background: var(--bronze); pointer-events: none; }
  @media (hover: hover) {
    .track { cursor: copy; }
    .track:hover .edge::after { opacity: .35; }
    .track .edge:hover::after { opacity: 1; }
    .piece:not(:disabled):hover strong { color: var(--forest); }
  }
  @media (pointer: coarse) { .edge { display: none; } }
  @container (max-width: 620px) { .third { display: none; } }
  @media (max-width: 760px) { .track { height: 60px; } }
</style>
