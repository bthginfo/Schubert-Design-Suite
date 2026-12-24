<script lang="ts">
  import './part-forms.css';
  import {untrack} from 'svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import type {DesignElement, DesignSnapshot, DesignOperation} from '@schubert/contracts';
  import {lengthLabel, measureValue} from '@schubert/geometry';
  import MeasurementField from './MeasurementField.svelte';
  import ReferencePicker from '../ReferencePicker.svelte';
  /** The build-up of a wall, a floor or a covering: cut open, one band per layer. */
  type Layer = Extract<DesignElement, {kind: 'wall'}>['layers'][number];
  let {snapshot, element, materials = [], products = [], documents = [], actorId = '', canConfirm = false, disabled = false, onchange}: {snapshot: DesignSnapshot; element: DesignElement; materials?: any[]; products?: any[]; documents?: any[]; actorId?: string; canConfirm?: boolean; disabled?: boolean; onchange: (ops: DesignOperation[]) => void} = $props();
  const uid = $props.id(), units = usePlanningUnits();
  const layers = $derived(element.kind === 'room' ? element.floorLayers : element.kind === 'wall' || element.kind === 'surface' ? element.layers : []);
  const sides: Record<string, string> = {left: 'Links von A\u00a0nach\u00a0B', right: 'Rechts von A\u00a0nach\u00a0B', top: 'Oben, außen', bottom: 'Unten, innen'};
  const offered = $derived(Object.entries(sides).filter(([side]) => element.kind === 'wall' || side === 'top' || side === 'bottom'));
  let open = $state<string | null>(null);
  function operations(next: Layer[]): DesignOperation[] { if (element.kind === 'wall') return [{type: 'set_wall', elementId: element.id, layers: next}]; if (element.kind === 'surface') return [{type: 'set_surface_spec', elementId: element.id, layers: next}]; if (element.kind === 'room') return [{type: 'set_room_spec', elementId: element.id, floorLayers: next}]; return []; }
  function update(index: number, changes: Partial<Layer>) { onchange(operations(layers.map((layer, i) => i === index ? {...layer, ...changes} : structuredClone($state.snapshot(layer))))); }
  function add() { const id = crypto.randomUUID(), measureId = id + ':thickness', layer: Layer = {id, materialSpecVersionId: 'unassigned:material', productVariantVersionId: null, thicknessMeasureId: measureId, side: element.kind === 'wall' ? 'left' : element.kind === 'room' ? 'bottom' : 'top'}; onchange([{type: 'set_design_target', measureId, valueMm: null}, ...operations([...structuredClone($state.snapshot(layers)), layer])]); open = id; }
  function remove(index: number) { onchange(operations(layers.filter((_, i) => i !== index))); }
  function order(index: number, delta: number) { const next = structuredClone($state.snapshot(layers)), target = index + delta; if (target < 0 || target >= next.length) return; [next[index], next[target]] = [next[target], next[index]]; onchange(operations(next)); }

  const material = (layer: Layer) => layer.materialSpecVersionId.startsWith('unassigned') ? null : materials.find(m => (m.version_id ?? m.id) === layer.materialSpecVersionId)?.name ?? materials.find(m => (m.version_id ?? m.id) === layer.materialSpecVersionId)?.label ?? 'Material gewählt';
  const thickness = (layer: Layer) => { const value = measureValue(snapshot, layer.thicknessMeasureId); return value === null ? null : `${lengthLabel(value, units.unit)} ${units.unit}`; };
  /** Bands lie side by side for a wall and on top of each other for a floor; an open thickness stays dashed. */
  const upright = $derived(element.kind === 'wall');
  const bands = $derived.by(() => {
    const list = layers.map((layer, index) => ({layer, index, known: measureValue(snapshot, layer.thicknessMeasureId)})), size = (value: string | null) => value === null ? 24 : Math.max(20, Math.min(44, Number(value) * .9));
    const stack = (from: number, direction: 1 | -1, names: string[]) => { let at = from; return list.filter(item => names.includes(item.layer.side)).map(item => { const span = size(item.known), start = direction > 0 ? at : at - span; at += direction * (span + 2); return {...item, start, span}; }); };
    if (element.kind === 'wall') return [...stack(130, -1, ['left']), ...stack(190, 1, ['right']), ...stack(130, -1, ['top', 'bottom'])];
    if (element.kind === 'room') return stack(0, 1, ['bottom', 'top', 'left', 'right']);
    return [...stack(0, -1, ['top']), ...stack(0, 1, ['bottom', 'left', 'right'])];
  });
  const from = $derived(Math.min(upright ? 130 : 0, ...bands.map(band => band.start)) - (upright ? 8 : 12)), to = $derived(Math.max(upright ? 190 : 0, ...bands.map(band => band.start + band.span)) + (upright ? 8 : 12));
  function show(id: string) { open = open === id ? null : id; if (open) void untrack(() => requestAnimationFrame(() => document.getElementById(uid + open)?.scrollIntoView({block: 'nearest'}))); }
</script>
{#snippet band(item: typeof bands[number])}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g role="button" tabindex="0" aria-pressed={open === item.layer.id} aria-label={`Schicht ${item.index + 1}: ${material(item.layer) ?? 'Material offen'}, ${thickness(item.layer) ?? 'Stärke offen'}`} class:picked={open === item.layer.id} class:open={item.known === null} onclick={() => show(item.layer.id)} onkeydown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); show(item.layer.id); } }}>
  {#if upright}<rect x={item.start} y="22" width={item.span} height="104"/><text x={item.start + item.span / 2} y="79" text-anchor="middle">{item.index + 1}</text>{:else}<rect x="0" y={item.start} width="320" height={item.span}/><text x="14" y={item.start + item.span / 2 + 5}>{item.index + 1}</text>{/if}</g>{/snippet}
<div class="layer-editor part-form sheet">
  {#if layers.length}
    <p class="quiet">{element.kind === 'room' ? 'Von oben nach unten. Schicht 1 ist der fertige Boden.' : element.kind === 'wall' ? 'Blick von oben auf die Wand, von A nach B. Gezählt wird vom Kern nach außen.' : 'Gezählt wird von der Fläche nach außen.'}</p>
    {#if upright}<svg class="cut" viewBox={`${Math.min(20, from)} 0 ${Math.max(300, to) - Math.min(20, from)} 134`} role="group" aria-label="Schichten im Schnitt"><text class="side" x="126" y="15" text-anchor="end">links</text><text class="side" x="194" y="15">rechts</text><rect class="core" x="132" y="22" width="56" height="104"/><text class="side" x="160" y="79" text-anchor="middle">Wand</text>{#each bands as item (item.layer.id)}{@render band(item)}{/each}</svg>
    {:else}<svg class="cut" viewBox={`-16 ${from} 352 ${to - from}`} role="group" aria-label="Schichten im Schnitt">{#each bands as item (item.layer.id)}{@render band(item)}{/each}<path class="datum" d="M-16 -1H336"/></svg>{/if}
  {:else}<p>{element.kind === 'room' ? 'Noch kein Bodenaufbau. Beginnen Sie mit der obersten Schicht, zum Beispiel dem Belag.' : 'Noch keine Schicht. Beginnen Sie mit der innersten, zum Beispiel dem Kleber.'}</p>{/if}
  {#each layers as layer, index (layer.id)}<details class="layer" id={uid + layer.id} bind:open={() => open === layer.id, value => { if (value) open = layer.id; else if (open === layer.id) open = null; }}><summary><span class="number">{index + 1}</span><span class="name"><strong>{material(layer) ?? 'Material offen'}</strong><small>{thickness(layer) ?? 'Stärke offen'}{element.kind === 'room' ? '' : `, ${sides[layer.side]!.toLowerCase().replace(' a nach b', ' A nach B')}`}</small></span></summary>
    <div class="fields">
      {#if element.kind !== 'room'}<fieldset><legend>Auf welcher Seite?</legend><div class="choices even">{#each offered as [key, name]}<label><input type="radio" name={`${uid}-side-${layer.id}`} value={key} checked={layer.side === key} {disabled} onchange={() => update(index, {side: key as Layer['side']})}/><span>{name}</span></label>{/each}</div></fieldset>{/if}
      <div class="field"><label for={'layer-material-' + layer.id}>Material</label><ReferencePicker id={'layer-material-' + layer.id} reference="material-versions" initial={materials.map(m => ({id: m.version_id ?? m.id, name: m.name ?? m.label}))} bind:value={() => layer.materialSpecVersionId.startsWith('unassigned') ? '' : layer.materialSpecVersionId, v => update(index, {materialSpecVersionId: v || 'unassigned:material'})}/></div>
      <MeasurementField {snapshot} measureId={layer.thicknessMeasureId} label="Stärke" {actorId} {canConfirm} evidence={documents} {disabled} {onchange}/>
      <details class="more"><summary>Genauer einstellen</summary><div><div class="field"><label for={'layer-product-' + layer.id}>Artikel zum Bestellen</label><ReferencePicker id={'layer-product-' + layer.id} reference="product-versions" initial={products.map(p => ({id: p.product_variant_version_id ?? p.version_id ?? p.id, name: (p.name ?? p.sku) + ' · ' + (p.sku ?? '')}))} bind:value={() => layer.productVariantVersionId ?? '', v => update(index, {productVariantVersionId: v || null})}/><small>Der Artikel bleibt in dem Stand, in dem Sie ihn hier wählen.</small></div></div></details>
      <div class="row"><button type="button" class="btn small" aria-label={`Schicht ${index + 1} nach vorne`} onclick={() => order(index, -1)} disabled={disabled || index === 0}>Nach vorne</button><button type="button" class="btn small" aria-label={`Schicht ${index + 1} nach hinten`} onclick={() => order(index, 1)} disabled={disabled || index === layers.length - 1}>Nach hinten</button><button type="button" class="text-action" aria-label={`Schicht ${index + 1} entfernen`} onclick={() => remove(index)} {disabled}>Entfernen</button></div>
    </div></details>{/each}
  {#if layers.some(layer => measureValue(snapshot, layer.thicknessMeasureId) === null)}<p class="quiet">Solange eine Stärke fehlt, bleibt die Lage der Schichten dahinter offen.</p>{/if}
  <div class="row"><button class="btn small" type="button" onclick={add} {disabled}>Schicht ergänzen</button></div>
</div>
<style>
  .cut { display: block; width: 100%; max-height: 260px; border-radius: var(--radius-control); background: var(--canvas); } .cut text { fill: var(--ink); font-size: 16px; font-weight: 600; pointer-events: none; } .cut .side { fill: var(--muted); font-weight: 500; }
  .core { fill: color-mix(in srgb, var(--ink) 14%, var(--surface-raised)); } .datum { stroke: var(--ink); stroke-width: 2; }
  g { cursor: pointer; outline: none; } g rect { fill: color-mix(in srgb, var(--bronze) 26%, var(--surface-raised)); stroke: color-mix(in srgb, var(--ink) 35%, transparent); stroke-width: 1; } g.open rect { fill: transparent; stroke-dasharray: 5 4; } g:hover rect { stroke: var(--forest); stroke-width: 2; } g.picked rect { stroke: var(--forest); stroke-width: 3; } g:focus-visible rect { stroke: var(--forest); stroke-width: 4; }
  .layer { border-top: 1px solid var(--line-soft); } .layer + .layer { margin-top: -16px; } .layer > summary { display: flex; align-items: center; gap: 12px; padding: 6px 0; font-weight: 400; cursor: pointer; }
  .number { display: grid; flex: none; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--wash); font-weight: 600; font-variant-numeric: tabular-nums; } .layer[open] .number { background: var(--forest); color: var(--paper); } .name { display: grid; flex: 1; min-width: 0; line-height: 1.35; } .name strong { font-weight: 550; overflow-wrap: anywhere; } .name small { color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  .fields { display: grid; gap: 16px; min-width: 0; padding: 6px 0 18px; }
</style>
