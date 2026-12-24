<script lang="ts">
  import './part-forms.css';
  import LengthInput from './LengthInput.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import type {DesignSnapshot, DesignOperation, WallElement} from '@schubert/contracts';
  import {applyOperations, connectedWallIds, lengthLabel, parseMillimetres, wallCoreFootprint, worldPoint} from '@schubert/geometry';
  import {describeStudioIssue} from './issues.ts';
  import {briefName} from './part-names.ts';
  /** Move, split and join one wall; the plan shows the result before it is applied. */
  let {snapshot, wall, disabled = false, onchange}: {snapshot: DesignSnapshot; wall: WallElement; disabled?: boolean; onchange: (ops: DesignOperation[]) => void} = $props();
  const uid = $props.id(), units = usePlanningUnits();
  const nodes = $derived(snapshot.elements.filter(e => e.kind === 'node')), network = $derived(connectedWallIds(snapshot, wall.id)), labels = $derived(nodes.map(node => node.label));
  let dx = $state('0'), dy = $state('0'), dz = $state('0'), error = $state(''), splitDistance = $state(''), splitError = $state('');
  const move = (values: (string | null)[]): DesignOperation[] => [{type: 'move_element', elementId: wall.id, delta: {xMm: values[0]!, yMm: values[1]!, zMm: values[2]!}}];
  function translate(event: SubmitEvent) { event.preventDefault(); error = ''; try { const values = [dx, dy, dz].map(parseMillimetres); if (values.some(v => v === null)) throw Error('Bitte in allen drei Feldern eine Zahl eingeben, zum Beispiel 0.'); const operations = move(values); applyOperations(snapshot, operations); onchange(operations); dx = '0'; dy = '0'; dz = '0'; } catch (problem) { error = describeStudioIssue(snapshot, (problem as Error).message).message; } }
  function split(event: SubmitEvent) { event.preventDefault(); splitError = ''; try { const distance = parseMillimetres(splitDistance); if (distance === null) throw Error('Bitte den Abstand von A eingeben, zum Beispiel 120 cm.'); const operation: DesignOperation = {type: 'split_wall', elementId: wall.id, newNodeId: crypto.randomUUID(), newWallId: crypto.randomUUID(), distanceMm: distance}; applyOperations(snapshot, [operation]); onchange([operation]); splitDistance = ''; } catch (problem) { splitError = describeStudioIssue(snapshot, (problem as Error).message).message; } }

  // The plan: every wall of the network, this one dark, and where it would stand with the typed values.
  type XY = [number, number];
  const outline = (plan: DesignSnapshot, id: string) => { try { const contour = wallCoreFootprint(plan, id); return contour ? contour.outer.map((edge, index) => `${index ? 'L' : 'M'}${Number(edge.from.xMm).toFixed(1)} ${(-Number(edge.from.yMm)).toFixed(1)}`).join('') + 'Z' : ''; } catch { return ''; } };
  const at = (id: string): XY | null => { try { const point = worldPoint(snapshot, id); return [Number(point.xMm), -Number(point.yMm)]; } catch { return null; } };
  const a = $derived(at(wall.startNodeId)), b = $derived(at(wall.endNodeId)), length = $derived(a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0);
  const moved = $derived.by(() => { const values = [dx, dy, dz].map(parseMillimetres); if (values.some(v => v === null) || values.slice(0, 2).every(v => Number(v) === 0)) return ''; try { return outline(applyOperations(snapshot, move(values)), wall.id); } catch { return ''; } });
  const cut = $derived.by((): [XY, XY] | null => { const distance = Number(parseMillimetres(splitDistance) ?? NaN); if (!a || !b || !length || !(distance > 0 && distance < length)) return null; const ux = (b[0] - a[0]) / length, uy = (b[1] - a[1]) / length, x = a[0] + ux * distance, y = a[1] + uy * distance, half = frame.size * .06; return [[x - uy * half, y + ux * half], [x + uy * half, y - ux * half]]; });
  const frame = $derived.by(() => {
    const points = network.flatMap(id => { const item = snapshot.elements.find(e => e.id === id); return item?.kind === 'wall' ? [at(item.startNodeId), at(item.endNodeId)] : []; }).filter((point): point is XY => !!point);
    const dxy: XY = [Number(parseMillimetres(dx) ?? 0), -Number(parseMillimetres(dy) ?? 0)], far = [a, b].flatMap((point): XY[] => point ? [[point[0] + dxy[0], point[1] + dxy[1]]] : []);
    const xs = [...points, ...far].map(point => point[0]), ys = [...points, ...far].map(point => point[1]); if (!xs.length) return {box: '0 0 100 60', size: 100};
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), size = Math.max(x1 - x0, (y1 - y0) * 1.3, 500), pad = size * .16;
    return {box: `${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`, size};
  });
  /** The letters stand beside the wall, clear of its ends. */
  const letter = (point: XY, other: XY): XY => { const l = Math.hypot(point[0] - other[0], point[1] - other[1]) || 1, off = frame.size * .085; return [point[0] + (point[0] - other[0]) / l * off, point[1] + (point[1] - other[1]) / l * off]; };
</script>
<div class="wall-geometry part-form sheet">
  {#if a && b}{@const la = letter(a, b)}{@const lb = letter(b, a)}<svg class="plan" viewBox={frame.box} role="img" aria-label={`Diese Wand von oben, von A nach B ${lengthLabel(String(Math.round(length)), units.unit)} ${units.unit}`} style:--letter={`${frame.size * .07}px`}>
    {#each network as id}{#if id !== wall.id}<path class="other" d={outline(snapshot, id)}/>{/if}{/each}<path class="this" class:leaving={!!moved} d={outline(snapshot, wall.id)}/>{#if moved}<path class="moved" d={moved}/>{/if}
    {#if cut}<path class="split" d={`M${cut[0][0]} ${cut[0][1]}L${cut[1][0]} ${cut[1][1]}`}/>{/if}
    <text x={la[0]} y={la[1]}>A</text><text x={lb[0]} y={lb[1]}>B</text></svg>{/if}
  <form onsubmit={translate}><h3>Wand verschieben</h3>
    <div class="trio"><label>X ({units.unit})<LengthInput aria-label={`Versatz X (${units.unit})`} inputmode="decimal" bind:value={dx} required {disabled}/></label><label>Y ({units.unit})<LengthInput aria-label={`Versatz Y (${units.unit})`} inputmode="decimal" bind:value={dy} required {disabled}/></label><label>Z ({units.unit})<LengthInput aria-label={`Versatz Z (${units.unit})`} inputmode="decimal" bind:value={dz} required {disabled}/></label></div>
    <p class="quiet">X nach rechts, Y nach hinten, Z nach oben. Mit Minus geht es in die andere Richtung. Türen, Fenster und angrenzende Räume gehen mit.</p>
    {#if error}<p class="message stop" role="alert">{error}</p>{/if}<div class="row"><button class="btn small" type="submit" {disabled}>Wand verschieben</button></div></form>
  <form onsubmit={split}><h3>Wand teilen</h3>
    <div class="line-field"><label for={uid + '-split'}>Abstand von A ({units.unit})</label><LengthInput id={uid + '-split'} class="split-distance" inputmode="decimal" bind:value={splitDistance} required {disabled}/></div>
    <p class="quiet">An dieser Stelle entsteht eine Wandecke, an die eine weitere Wand anschließen kann. Durch eine Tür oder ein Fenster lässt sich nicht teilen.</p>
    {#if splitError}<p class="message stop" role="alert">{splitError}</p>{/if}<div class="row"><button class="btn small" type="submit" {disabled}>Hier teilen</button></div></form>
  <section><h3>Ecken zur nächsten Wand</h3>
    <div class="choices joins">{#each [['miter', 'Auf Gehrung', 'M4 4H44L26 22H4ZM44 4V40H26V22Z'], ['legacy_overlap', 'Überlappend', 'M4 4H44V22H4ZM26 22H44V40H26Z']] as [key, name, drawing]}<label><input type="radio" name={uid + '-join'} value={key} checked={(wall.joinStyle ?? 'legacy_overlap') === key} {disabled} onchange={() => onchange([{type: 'set_wall', elementId: wall.id, joinStyle: key as 'miter' | 'legacy_overlap'}])}/><span><svg viewBox="0 0 48 44" width="40" height="37" aria-hidden="true"><path d={drawing}/></svg>{name}</span></label>{/each}</div>
    {#if network.length > 1}<div class="row"><button class="btn small" type="button" onclick={() => onchange(network.map(elementId => ({type: 'set_wall', elementId, joinStyle: wall.joinStyle ?? 'legacy_overlap'})))} {disabled}>Für alle {network.length} verbundenen Wände übernehmen</button></div>{/if}
    <p class="quiet">Schichten und Belag folgen der Ecke. Über Statik, Abdichtung und Befestigung sagt das nichts aus.</p></section>
  <details class="more"><summary>Genauer einstellen</summary><div>
    <p class="quiet">Zwei Wände hängen nur zusammen, wenn sie dieselbe Wandecke benutzen. Zwei Ecken an derselben Stelle reichen nicht.</p>
    <label>Anfang der Wand (A)<select use:searchableSelect={wall.startNodeId} value={wall.startNodeId} onchange={event => onchange([{type: 'set_wall', elementId: wall.id, startNodeId: event.currentTarget.value}])} {disabled}>{#each nodes as node}<option value={node.id}>{briefName(node.label, labels)} · {lengthLabel(node.point.xMm, units.unit)} / {lengthLabel(node.point.yMm, units.unit)} / {lengthLabel(node.point.zMm, units.unit)} {units.unit}</option>{/each}</select></label>
    <label>Ende der Wand (B)<select use:searchableSelect={wall.endNodeId} value={wall.endNodeId} onchange={event => onchange([{type: 'set_wall', elementId: wall.id, endNodeId: event.currentTarget.value}])} {disabled}>{#each nodes as node}<option value={node.id}>{briefName(node.label, labels)} · {lengthLabel(node.point.xMm, units.unit)} / {lengthLabel(node.point.yMm, units.unit)} / {lengthLabel(node.point.zMm, units.unit)} {units.unit}</option>{/each}</select></label>
  </div></details>
</div>
<style>
  .line-field { grid-template-columns: minmax(0, 1fr) 132px; } form, section { display: grid; gap: 12px; min-width: 0; } form + form, form + section { padding-top: 16px; border-top: 1px solid var(--line-soft); }
  .plan { display: block; width: 100%; max-height: 220px; border-radius: var(--radius-control); background: var(--canvas); } .plan path { vector-effect: non-scaling-stroke; } .plan text { fill: var(--forest); font-size: var(--letter); font-weight: 700; text-anchor: middle; dominant-baseline: central; }
  @media (max-height: 760px) { .plan { max-height: 150px; } }
  .other { fill: color-mix(in srgb, var(--ink) 18%, var(--canvas)); } .this { fill: var(--forest); } .this.leaving { fill: color-mix(in srgb, var(--forest) 35%, var(--canvas)); } .moved { fill: color-mix(in srgb, var(--forest) 22%, transparent); stroke: var(--forest); stroke-width: 2; stroke-dasharray: 6 4; } .split { fill: none; stroke: var(--bronze); stroke-width: 4; stroke-linecap: round; }
  .choices.joins { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } .choices.joins > label > span { flex-direction: column; gap: 6px; width: 100%; min-height: 84px; padding: 10px 8px; } .joins svg { flex: none; } .joins path { fill: color-mix(in srgb, currentColor 16%, transparent); stroke: currentColor; stroke-width: 1.6; stroke-linejoin: round; }
</style>
