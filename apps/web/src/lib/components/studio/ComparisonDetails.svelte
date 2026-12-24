<script lang="ts">
  import type { DesignSnapshot } from '@schubert/contracts';
  import { projectDesign, type DesignView, type ViewShape } from '@schubert/geometry';
  /** The closer look below the comparison: scale drawings of both states, who agreed to which, and the data sheets behind them. */
  let { current, other, currentName, otherName, approvals = [], library = [], changed = [] }: { current: DesignSnapshot; other: DesignSnapshot; currentName: string; otherName: string; approvals?: any[]; library?: any[]; /** Parts that differ; their outlines are drawn strong. */ changed?: string[] } = $props();
  let view = $state<DesignView | null>(null), zoom = $state(1);
  const shown = $derived<DesignView>(view ?? (current.kind === 'memorial' ? 'front' : 'top')), changedIds = $derived(new Set(changed));
  const left = $derived(projectDesign(current, shown)), right = $derived(projectDesign(other, shown));
  const box = $derived.by(() => { const minX = Math.min(left.bounds.minX, right.bounds.minX), minY = Math.min(left.bounds.minY, right.bounds.minY), maxX = Math.max(left.bounds.maxX, right.bounds.maxX), maxY = Math.max(left.bounds.maxY, right.bounds.maxY), pad = Math.max(maxX - minX, maxY - minY) * .06 + 10; return { x: minX - pad, y: -maxY - pad, w: Math.max(1, maxX - minX) + pad * 2, h: Math.max(1, maxY - minY) + pad * 2 }; });
  function path(shape: ViewShape) { const ring = (points: ViewShape['points'], closed: boolean) => points.map((p, i) => `${i ? 'L' : 'M'}${p.xMm},${-Number(p.yMm)}`).join(' ') + (closed ? 'Z' : ''); return ring(shape.points, shape.closed) + ' ' + shape.holes.map(hole => ring(hole, true)).join(' '); }
  function agreed(id: string) { const labels = { design: 'Gestaltung', inscription: 'Wortlaut', technical: 'Technik' }, kinds = [...new Set(approvals.filter(a => a.revision_id === id && a.status === 'approved').map(a => labels[a.kind as keyof typeof labels] ?? 'Weitere Prüfung'))]; return kinds.length ? kinds.join(', ') : 'Noch keine Zustimmung zu genau diesem Stand'; }
  function references(snapshot: DesignSnapshot) {
    const result = new Map<string, { id: string; label: string; href: string }>();
    function add(id: string | null | undefined, kind: string, slug: string) { if (!id || id.startsWith('unassigned')) return; const source = library.find(record => (record.id ?? record.version_id) === id); result.set(id, { id, label: source?.name ?? source?.title ?? kind, href: `/${slug}/${id}` }); }
    for (const e of snapshot.elements) {
      if ('materialSpecVersionId' in e) add(e.materialSpecVersionId, 'Material', 'material-versions'); if ('finishSpecVersionId' in e) add(e.finishSpecVersionId, 'Oberfläche', 'finishes');
      if (e.kind === 'catalog_object') add(e.productVariantVersionId, 'Produkt', 'product-versions'); if (e.kind === 'inscription') add(e.fontVariantVersionId, 'Schrift', 'fonts');
      for (const layer of ('layers' in e ? e.layers : e.kind === 'room' ? e.floorLayers : [])) add(layer.materialSpecVersionId, 'Material', 'material-versions');
    }
    return [...result.values()];
  }
  const sides = $derived([{ name: currentName, snapshot: current, projection: left, refs: references(current) }, { name: otherName, snapshot: other, projection: right, refs: references(other) }]);
</script>

<div class="closer">
  <div class="tools"><div class="views" role="group" aria-label="Ansicht der Zeichnungen">{#each [['top', 'Oben'], ['front', 'Vorn'], ['side', 'Seite']] as const as [key, name] (key)}<button type="button" aria-pressed={shown === key} onclick={() => view = key}>{name}</button>{/each}</div>
    <div class="zoom" role="group" aria-label="Größe der Zeichnungen"><button type="button" aria-label="Zeichnungen verkleinern" disabled={zoom <= 1} onclick={() => zoom = Math.max(1, zoom / 1.5)}>−</button><button type="button" class="whole" disabled={zoom === 1} onclick={() => zoom = 1}>{zoom === 1 ? 'Ganz zu sehen' : 'Ganz zeigen'}</button><button type="button" aria-label="Zeichnungen vergrößern" disabled={zoom >= 6} onclick={() => zoom = Math.min(6, zoom * 1.5)}>+</button></div></div>
  <div class="pair">{#each sides as side, index (index)}<article><!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable with the arrow keys) --><div class="paper" role="region" tabindex="0" aria-label={`Zeichnung ${side.name}`}><svg width={zoom * 100 + '%'} height={zoom * 100 + '%'} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={`Maßstäbliche Zeichnung ${side.name}`}>{#each side.projection.shapes as shape}{#if shape.points.length === 1}<circle cx={shape.points[0]!.xMm} cy={-Number(shape.points[0]!.yMm)} r={box.w / 450} fill={changedIds.has(shape.elementId) ? '#24594a' : '#a5a9a4'}/>{:else}<path d={path(shape)} fill={shape.closed && !shape.secondary && shape.kind !== 'machining' && shape.kind !== 'clearance' ? '#f1efeb' : 'none'} fill-rule="evenodd" stroke={changedIds.has(shape.elementId) ? '#24594a' : '#8c908c'} stroke-width={changedIds.has(shape.elementId) ? 2 : 1} vector-effect="non-scaling-stroke" stroke-dasharray={shape.secondary || shape.estimated ? '5 4' : undefined}><title>{shape.label}</title></path>{/if}{/each}</svg></div>
    <h4>{side.name}</h4><dl><dt>Zugestimmt</dt><dd>{agreed(side.snapshot.revisionId)}</dd><dt>Datenblätter</dt><dd>{#each side.refs as ref, i (ref.id)}{i ? ', ' : ''}<a href={ref.href} target="_blank" rel="noreferrer">{ref.label}</a>{:else}Noch nichts aus der Bibliothek zugeordnet{/each}</dd></dl></article>{/each}</div>
  <p>Beide Zeichnungen haben denselben Maßstab. Was sich unterscheidet, ist kräftig gezeichnet.</p>
</div>

<style>
  .closer { padding: 6px 0 12px; } .tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
  .views { display: inline-flex; gap: 2px; padding: 3px; border-radius: calc(var(--radius-control) + 2px); background: var(--well); box-shadow: var(--pressed); } .views button { min-height: 44px; padding: 4px 16px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; font-weight: 500; } .views button[aria-pressed=true] { background: var(--surface-raised); color: var(--ink); font-weight: 600; box-shadow: var(--bevel), var(--contact); }
  .zoom { display: flex; align-items: center; gap: 2px; } .zoom button { min-width: 44px; min-height: 44px; padding: 4px 12px; border-radius: var(--radius-control); font-size: 1rem; font-weight: 500; } .zoom button:not(.whole) { font-size: 1.375rem; } .zoom button:disabled { color: var(--muted); } @media (hover: hover) { .zoom button:hover:not(:disabled) { background: var(--wash); } }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; } article { min-width: 0; }
  .paper { height: min(56dvh, 560px); overflow: auto; border-radius: var(--radius-control); background: #fbfaf8; box-shadow: inset 0 0 0 1px rgb(40 36 28 / .12); color-scheme: light; } .paper svg { display: block; }
  h4 { margin: 14px 0 6px; font-size: 1.0625rem; font-weight: 600; overflow-wrap: anywhere; } dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 16px; margin: 0; font-size: 1rem; line-height: 1.45; } dt { color: var(--muted); } dd { min-width: 0; margin: 0; overflow-wrap: anywhere; } a { color: var(--forest); text-underline-offset: 3px; }
  p { margin: 16px 0 0; color: var(--muted); font-size: 1rem; line-height: 1.5; }
  :is(button, a, .paper):focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (max-width: 760px) { .pair { grid-template-columns: minmax(0, 1fr); } .paper { height: 300px; } dl { grid-template-columns: minmax(0, 1fr); gap: 2px; } dd { margin-bottom: 8px; } }
</style>
