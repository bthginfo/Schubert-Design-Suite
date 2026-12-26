<script lang="ts">
  import type { DesignSnapshot } from '@schubert/contracts';
  import type { DesignView, ViewShape } from '@schubert/geometry';
  import { bodyOutline, depthFaces, depthOf, edgeOutline, groundLine, planShadow, type StoneLook } from './plan-look.ts';
  /**
   * Everything of the drawing that lies under the exact outlines: the stones as patterns, the table, the soft shadow
   * and the thickness of upright pieces. It takes no pointer input and changes no measure.
   */
  let { snapshot, view, shapes, looks, pixelScale, size, moving = null, paper = null }: {
    /** Where the light sheet lies in dark mode, so the drawing keeps its colours. None while the plan is empty: its words stand on the bench itself. */ paper?: { x: number; y: number; width: number; height: number } | null;
    snapshot: DesignSnapshot; view: DesignView; shapes: ViewShape[]; looks: Map<string, StoneLook>; pixelScale: number;
    /** Larger side of the plan in millimetres; softness of shadows follows it. */
    size: number; moving?: { ids: string[]; dx: number; dy: number } | null;
  } = $props();
  const upright = $derived(view === 'front' && snapshot.kind === 'memorial');
  const shade = $derived(planShadow(snapshot, view, shapes)), ground = $derived(upright ? groundLine(shapes) : null);
  const bodies = $derived.by(() => {
    const byElement = Map.groupBy(shapes.filter(shape => ['stone_piece', 'grave_border'].includes(shape.kind) && !shape.demolition), shape => shape.elementId);
    return snapshot.elements.flatMap(element => {
      const own = byElement.get(element.id); if (!own) return [];
      const faces = own.filter(shape => shape.closed && !shape.secondary);
      if (faces.length) { const depth = upright ? depthOf(snapshot, element) : 0, sides = depth ? faces.flatMap(shape => depthFaces(shape, depth)) : []; return sides.length ? [{ id: element.id, sides, all: sides.map(side => side.d).join(''), low: Math.max(...faces.flatMap(shape => shape.points.map(point => -Number(point.yMm)))) }] : []; }
      const outline = edgeOutline(own);
      return outline ? [{ id: element.id, sides: [], all: bodyOutline(outline), low: 0 }] : [];
    }).sort((a, b) => b.low - a.low);
  });
  const soft = $derived(Math.min(size * .05, 150)), rings = [1, .87, .74, .62, .5, .38, .27, .17, .08, 0];
</script>

<defs>
  {#each looks as [id, look] (id)}
    <pattern id="look-{id}" patternUnits="userSpaceOnUse" x={look.shift[0]} y={look.shift[1]} width={look.tile.tileMm} height={look.tile.tileMm}><rect width={look.tile.tileMm + 1} height={look.tile.tileMm + 1} fill={look.tile.color}/>{#if look.tile.path}<image href={look.tile.path} width={look.tile.tileMm} height={look.tile.tileMm} preserveAspectRatio="none"/>{/if}</pattern>
    {#if look.relief}<pattern id="relief-{id}" patternUnits="userSpaceOnUse" width={look.relief.tileMm} height={look.relief.tileMm}><image href={look.relief.path} width={look.relief.tileMm} height={look.relief.tileMm} preserveAspectRatio="none"/></pattern>{/if}
  {/each}
  <!-- One window at the upper left: bright edge there, dark edge at the lower right. -->
  <linearGradient id="plan-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".4" stop-color="#fff" stop-opacity=".25"/><stop offset=".62" stop-color="#14120e" stop-opacity=".14"/><stop offset="1" stop-color="#14120e" stop-opacity=".5"/></linearGradient>
  <linearGradient id="plan-gloss" x1="0" y1=".04" x2="1" y2=".7"><stop offset="0" stop-color="#fff" stop-opacity=".24"/><stop offset=".2" stop-color="#fff" stop-opacity=".07"/><stop offset=".29" stop-color="#fff" stop-opacity=".06"/><stop offset=".34" stop-color="#fff" stop-opacity=".18"/><stop offset=".45" stop-color="#fff" stop-opacity=".1"/><stop offset=".52" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
  <linearGradient id="plan-matt" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#1a1408" stop-opacity=".16"/></linearGradient>
  <linearGradient id="plan-table" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c4f3a" stop-opacity=".1"/><stop offset=".5" stop-color="#5c4f3a" stop-opacity=".045"/><stop offset="1" stop-color="#5c4f3a" stop-opacity="0"/></linearGradient>
</defs>
<g class="underlay" pointer-events="none" aria-hidden="true">
  {#if paper}{@const inset = pixelScale * 12}<rect class="paper" x={paper.x + inset} y={paper.y + inset} width={Math.max(0, paper.width - inset * 2)} height={Math.max(0, paper.height - inset * 2)} rx={pixelScale * 3}/>{/if}
  {#if ground}<rect class="table" x={ground.left - ground.height * 6} y={ground.y - ground.height * .1} width={ground.width + ground.height * 12} height={ground.height * .85} fill="url(#plan-table)"/>{/if}
  <g class="shade" class:lifted={!!moving}>
    {#if shade.cast}{#each rings as ring}<path class="far" d={shade.cast} stroke-width={Math.max(pixelScale * .5, soft * ring)} stroke-linejoin="round" opacity=".0235"/>{/each}{/if}
    {#if shade.contact}{#each rings as ring}<path d={shade.contact} fill="#14120e" stroke="#14120e" stroke-width={Math.max(pixelScale, soft * .3 * ring)} stroke-linejoin="round" opacity=".052"/>{/each}{/if}
  </g>
  {#each bodies as body (body.id)}{@const look = looks.get(body.id)}
    <g transform={moving?.ids.includes(body.id) ? `translate(${moving.dx} ${-moving.dy})` : undefined}>
      <path d={body.all} fill={look ? `url(#look-${body.id})` : '#cdcdd2'} stroke={look ? `url(#look-${body.id})` : '#cdcdd2'} stroke-width={pixelScale * .8} stroke-linejoin="round"/>
      {#if look?.pale}<path d={body.all} fill="#e8e8e6" fill-opacity={look.pale}/>{/if}
      {#each body.sides as side (side.shade)}{#if side.shade}<path d={side.d} fill={side.shade < 0 ? '#0b0d0c' : '#fff'} fill-opacity={Math.abs(side.shade) / (side.shade < 0 ? 100 : 130)}/>{/if}{/each}
      {#if !body.sides.length}<path d={body.all} fill="url(#plan-matt)" stroke="#4a4a44" stroke-width={pixelScale * .9} stroke-opacity=".6"/>{/if}
    </g>
  {/each}
</g>

<style>
  .paper { fill: light-dark(transparent, #eaeaee); }
  /* Beyond the sheet lies the dark bench, where a warm shadow would glow. */
  .far { fill: light-dark(#1c1a15, #0d0e0d); stroke: light-dark(#1c1a15, #0d0e0d); }
  .shade { transition: opacity var(--move-fast, 160ms) var(--ease, ease-out); }
  .lifted { opacity: 0; }
</style>
