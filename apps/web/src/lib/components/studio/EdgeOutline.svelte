<script lang="ts">
  import type {Contour, PathEdge} from '@schubert/contracts';
  import {arcSweep, contourBounds, contourEdges, edgeSide} from '@schubert/geometry';
  /** The outline of one part on the bench. An edge or a corner is chosen in the picture instead of by its number. */
  type Props = {
    contour: Contour; label: string; picked?: readonly number[]; worked?: readonly number[]; disabled?: boolean;
    /** Straight edges offer their corner instead of the whole edge; curves stay curves. */
    corners?: boolean;
    /** The only edges on offer; all of them when left out. */
    offered?: readonly number[] | null;
    /** The outline after the change that is being typed. */
    preview?: Contour | null;
    describe?: (index: number) => string; onpick: (index: number) => void;
  };
  let {contour, label, picked = [], worked = [], disabled = false, corners = false, offered = null, preview = null, describe, onpick}: Props = $props();
  const edges = $derived(contourEdges(contour)), box = $derived(contourBounds(contour));
  const pad = $derived(Math.max(Number(box.width), Number(box.height)) * .1);
  const view = $derived(`${Number(box.minX) - pad} ${-Number(box.maxY) - pad} ${Number(box.width) + pad * 2} ${Number(box.height) + pad * 2}`);
  const n = (value: string | number) => Number(value).toFixed(2);
  function path(edge: PathEdge) {
    if (edge.kind === 'line') return `M${n(edge.from.xMm)} ${n(-Number(edge.from.yMm))}L${n(edge.to.xMm)} ${n(-Number(edge.to.yMm))}`;
    const x = Number(edge.center.xMm), y = Number(edge.center.yMm), r = Math.hypot(Number(edge.from.xMm) - x, Number(edge.from.yMm) - y), sweep = arcSweep(edge), middle = Math.atan2(Number(edge.from.yMm) - y, Number(edge.from.xMm) - x) + sweep / 2, flag = sweep > 0 ? 0 : 1;
    return `M${n(edge.from.xMm)} ${n(-Number(edge.from.yMm))}A${r} ${r} 0 0 ${flag} ${n(x + r * Math.cos(middle))} ${n(-(y + r * Math.sin(middle)))}A${r} ${r} 0 0 ${flag} ${n(edge.to.xMm)} ${n(-Number(edge.to.yMm))}`;
  }
  /** One closed outline per ring, so the face of the stone is filled; holes stay open. */
  const face = (list: PathEdge[]) => list.map((edge, index) => { const last = list[index - 1]; return last && last.to.xMm === edge.from.xMm && last.to.yMm === edge.from.yMm ? path(edge).replace(/^M[^LA]+/, '') : path(edge); }).join('');
  /** A corner is a point without length; its round stroke keeps the same size on every stone. */
  const mark = (edge: PathEdge) => corners && edge.kind === 'line' ? `M${n(edge.from.xMm)} ${n(-Number(edge.from.yMm))}h0` : path(edge);
  const text = (index: number) => describe?.(index) ?? `${edges[index]!.kind === 'circular_arc' ? 'Bogen' : corners ? 'Ecke' : 'Kante'} ${index + 1}, ${edgeSide(contour, index)}`;
</script>
<svg class="work-outline" class:corners viewBox={view} role="group" aria-label={label}>
  <path d={face(edges)} class="work-shape" fill-rule="evenodd"/>
  {#if corners}<path d={face(edges)} class="work-line"/>{/if}
  {#if preview}<path d={face(contourEdges(preview))} class="work-preview"/>{/if}
  {#each edges as edge, index}{#if !offered || offered.includes(index)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g role="button" tabindex={disabled ? -1 : 0} aria-pressed={picked.includes(index)} aria-label={text(index)} class:worked={worked.includes(index)} class:picked={picked.includes(index)} class:corner={corners && edge.kind === 'line'} onclick={() => { if (!disabled) onpick(index); }} onkeydown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!disabled) onpick(index); } }}><path class="work-hit" d={mark(edge)}/><path class="work-edge" d={mark(edge)}/></g>{/if}{/each}
</svg>
<style>
  /* The stone lies on the bench; a worked edge is bronze, the chosen one green. */
  .work-outline { display: block; width: 100%; max-height: 260px; border-radius: var(--radius-control); background: var(--canvas); touch-action: manipulation; } .work-outline path { vector-effect: non-scaling-stroke; }
  .work-shape { fill: var(--surface-raised); stroke: none; filter: drop-shadow(0 6px 8px rgb(29 31 30 / .16)); } .work-line { fill: none; stroke: color-mix(in srgb, var(--ink) 45%, transparent); stroke-width: 1.5; } .work-preview { fill: none; stroke: var(--forest); stroke-width: 2.5; stroke-dasharray: 6 5; pointer-events: none; }
  g { cursor: pointer; outline: none; } .work-hit { fill: none; stroke: transparent; stroke-width: 44; stroke-linecap: butt; pointer-events: stroke; } .work-edge { fill: none; stroke: color-mix(in srgb, var(--ink) 55%, transparent); stroke-width: 2; stroke-linecap: round; pointer-events: none; }
  .worked .work-edge { stroke: var(--bronze); stroke-width: 5; } g:hover .work-edge { stroke: var(--forest); stroke-width: 4; } .picked .work-edge { stroke: var(--forest) !important; stroke-width: 7 !important; } g:focus-visible .work-edge { stroke: var(--forest); stroke-width: 9; stroke-dasharray: 8 6; }
  /* On a low screen the picture gives way, so the button below it stays in sight. */
  @media (max-height: 760px) { .work-outline { max-height: 170px; } }
  .corner .work-hit { stroke-linecap: round; } .corner .work-edge { stroke: var(--muted); stroke-width: 11; } .corner:hover .work-edge { stroke-width: 14; } .corner.picked .work-edge { stroke-width: 17 !important; } .corner:focus-visible .work-edge { stroke-width: 20; stroke-dasharray: none; }
</style>
