<script lang="ts">
  import { dimensionLabelWidth, dimensionTextAnchor, layoutDimension, type PlanDimension } from '@schubert/geometry';
  /** Measures of the plan in calm technical type. Every number is a button; a press opens it for typing. */
  let { dimensions, pixelScale, text, spoken, along, fixed, editing = null, coarse = false, onpick }: {
    dimensions: (PlanDimension & { revealed?: true })[]; pixelScale: number; text: (dimension: PlanDimension) => string; spoken: (dimension: PlanDimension) => string;
    /** The number has room along its line. */ along: (dimension: PlanDimension) => boolean; /** Reason why a measure takes no number, otherwise empty. */ fixed: (dimension: PlanDimension) => string;
    editing?: string | null; coarse?: boolean; onpick: (dimension: PlanDimension, at: { x: number; y: number }) => void;
  } = $props();
  const uid = $props.id();
  const px = $derived(pixelScale), size = 15;
  const shown = $derived(dimensions.map((dimension, index) => {
    const line = layoutDimension(dimension, 32 * px), anchor = dimensionTextAnchor(dimension), label = text(dimension), width = dimensionLabelWidth(label) * size / 13 + 10, upright = anchor !== 'middle', turned = upright && along(dimension);
    // The number interrupts its line; beside a short line it stands free.
    const x = line.label.x + (upright && !turned ? (anchor === 'start' ? 1 : -1) * (width / 2 + 6) * px : 0), y = -line.label.y;
    return { dimension, line, label, width, x, y, angle: turned ? -90 : 0, key: dimension.elementId + '|' + dimension.label + '|' + index, id: `${uid}-${index}`, reason: fixed(dimension) };
  }));
</script>

{#each shown as item (item.key)}{@const d = item.dimension}
  <g class="dimension-annotation" class:fixed={!!item.reason} class:editing={editing === d.elementId + d.label} role="button" tabindex="0" aria-label={spoken(d)} aria-describedby={item.id} aria-disabled={item.reason ? true : undefined}
    onpointerdown={event => event.stopPropagation()} onclick={event => { event.stopPropagation(); onpick(d, { x: item.x, y: item.y }); }} onkeydown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onpick(d, { x: item.x, y: item.y }); } }}>
    <desc id={item.id} aria-hidden="true">{item.reason || 'Zum Ändern antippen'}</desc>
    <path class="line" d={'M' + d.a.xMm + ' ' + -Number(d.a.yMm) + 'L' + item.line.a.x + ' ' + -item.line.a.y + 'L' + item.line.b.x + ' ' + -item.line.b.y + 'L' + d.b.xMm + ' ' + -Number(d.b.yMm)}/>
    {#each [item.line.a, item.line.b] as p}<path class="tick" d={'M' + (p.x - 3 * px) + ' ' + (-p.y + 3 * px) + 'l' + 6 * px + ' ' + -6 * px}/>{/each}
    <g transform="translate({item.x} {item.y}) rotate({item.angle})">
      <!-- The tooltip belongs to the pointer area alone: a title of the button itself would count as its visible text. -->
      <rect class="hit" aria-hidden="true" x={-(item.width / 2 + 6) * px} y={-(coarse ? 22 : 16) * px} width={(item.width + 12) * px} height={(coarse ? 44 : 32) * px}><title>{spoken(d)}{item.reason ? '. ' + item.reason : '. Zum Ändern antippen'}</title></rect>
      <rect class="plate" x={-item.width / 2 * px} y={-11 * px} width={item.width * px} height={22 * px} rx={4 * px}/>
      <text y={5.3 * px} text-anchor="middle" font-size={size * px}>{item.label}</text>
    </g>
  </g>
{/each}

<style>
  .dimension-annotation { cursor: pointer; outline: none; }
  /* Hint and tooltip are never drawn; hidden they still describe the measure, and the number stays its only visible text. */
  desc, title { display: none; }
  .line { fill: none; stroke: #7b7a70; stroke-width: 1px; vector-effect: non-scaling-stroke; pointer-events: none; }
  .tick { fill: none; stroke: #2b2d2a; stroke-width: 1.4px; vector-effect: non-scaling-stroke; pointer-events: none; }
  .hit { fill: transparent; pointer-events: all; }
  .plate { fill: #f6f4f0; pointer-events: none; }
  text { fill: #1d1f1e; font-weight: 600; font-variant-numeric: tabular-nums; pointer-events: none; }
  .fixed { cursor: help; } .fixed text { fill: #5a5d59; font-weight: 500; }
  .dimension-annotation:focus-visible .plate, .editing .plate { fill: #fff; stroke: #24594a; stroke-width: 2px; vector-effect: non-scaling-stroke; }
  @media (hover: hover) { .dimension-annotation:not(.fixed):hover .plate { fill: #fff; stroke: #24594a; stroke-width: 1px; vector-effect: non-scaling-stroke; } }
</style>
