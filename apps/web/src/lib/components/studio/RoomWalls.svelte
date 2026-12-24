<script lang="ts">
  import './part-forms.css';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import type {DesignSnapshot, DesignElement} from '@schubert/contracts';
  import {wallCoreFootprint, worldPoint} from '@schubert/geometry';
  import {briefName} from './part-names.ts';
  /** The walls around one room, tapped one after the other in the plan. */
  type Boundary = Extract<DesignElement, {kind: 'room'}>['boundary'];
  let {snapshot, boundary = $bindable(), disabled = false}: {snapshot: DesignSnapshot; boundary: Boundary; disabled?: boolean} = $props();
  const walls = $derived(snapshot.elements.filter(e => e.kind === 'wall' && e.phase !== 'demolition'));
  function ends(row: Boundary[number]) { const wall = walls.find(w => w.id === row.wallId); return wall?.kind === 'wall' ? row.side === 'left' ? [wall.startNodeId, wall.endNodeId] : [wall.endNodeId, wall.startNodeId] : null; }
  const closed = $derived(boundary.length >= 3 && new Set(boundary.map(b => b.wallId)).size === boundary.length && boundary.every((b, i) => { const a = ends(b), next = ends(boundary[(i + 1) % boundary.length]); return a && next && a[1] === next[0]; }));
  function order(index: number, delta: number) { const next = boundary.map(b => ({...b})), to = index + delta; if (to < 0 || to >= next.length) return; [next[index], next[to]] = [next[to], next[index]]; boundary = next; }
  const labels = $derived(walls.map(wall => wall.label)), brief = (label: string) => briefName(label, labels);
  /** A tapped wall joins at the open end; the side it turns to the room follows from the wall before it. */
  function tap(id: string) {
    if (disabled) return; if (boundary.some(row => row.wallId === id)) { boundary = boundary.filter(row => row.wallId !== id); return; }
    const wall = walls.find(w => w.id === id), last = boundary.at(-1), end = last ? ends(last)?.[1] : null; if (wall?.kind !== 'wall') return;
    boundary = [...boundary.filter(row => row.wallId), {wallId: id, side: end && end === wall.endNodeId ? 'right' : 'left'}];
  }
  type Drawn = {id: string; label: string; path: string; x: number; y: number};
  const drawn = $derived(walls.flatMap((wall): Drawn[] => { if (wall.kind !== 'wall') return []; try { const contour = wallCoreFootprint(snapshot, wall.id), a = worldPoint(snapshot, wall.startNodeId), b = worldPoint(snapshot, wall.endNodeId); if (!contour) return []; return [{id: wall.id, label: wall.label, x: (Number(a.xMm) + Number(b.xMm)) / 2, y: -(Number(a.yMm) + Number(b.yMm)) / 2, path: contour.outer.map((edge, index) => `${index ? 'L' : 'M'}${Number(edge.from.xMm).toFixed(1)} ${(-Number(edge.from.yMm)).toFixed(1)}`).join('') + 'Z'}]; } catch { return []; } }));
  const frame = $derived.by(() => { const numbers = drawn.flatMap(item => [...item.path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(match => [Number(match[1]), Number(match[2])] as const)); if (!numbers.length) return null; const xs = numbers.map(p => p[0]), ys = numbers.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), size = Math.max(x1 - x0, (y1 - y0) * 1.25, 500), pad = size * .07; return {box: `${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`, size}; });
</script>
<div class="room-walls part-form sheet">
  {#if frame}<svg viewBox={frame.box} role="group" aria-label="Wände des Raums auswählen">
    {#each drawn as wall (wall.id)}{@const place = boundary.findIndex(row => row.wallId === wall.id)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g role="button" tabindex={disabled ? -1 : 0} aria-pressed={place >= 0} aria-label={brief(wall.label) + (place >= 0 ? `, Nummer ${place + 1}` : '')} class:picked={place >= 0} onclick={() => tap(wall.id)} onkeydown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); tap(wall.id); } }}><path class="hit" d={wall.path}/><path class="wall" d={wall.path}/></g>{/each}
    {#each drawn as wall (wall.id)}{@const place = boundary.findIndex(row => row.wallId === wall.id)}{#if place >= 0}<g class="count" aria-hidden="true"><circle cx={wall.x} cy={wall.y} r={frame.size * .042}/><text x={wall.x} y={wall.y} font-size={frame.size * .05}>{place + 1}</text></g>{/if}{/each}
  </svg>{/if}
  <p class="message" class:warn={!closed} role="status">{closed ? `Der Raum ist rundum geschlossen, mit ${boundary.length} Wänden.` : drawn.length ? 'Noch offen. Tippen Sie die Wände der Reihe nach an, einmal rund um den Raum.' : 'In dieser Planung gibt es noch keine Wand.'}</p>
  <details class="more"><summary>Genauer einstellen</summary><div>
    <p class="quiet">Die Wände stehen in der Reihenfolge rund um den Raum. Eine Wand zwischen zwei Räumen zeigt jedem Raum eine andere Seite.</p>
    {#each boundary as row, index}<fieldset class="boundary-row"><legend>Stelle {index + 1}</legend>
      <label>Wand<select use:searchableSelect={row.wallId} bind:value={row.wallId} {disabled}><option value="">Vorhandene Wand wählen</option>{#each walls as wall}<option value={wall.id}>{brief(wall.label)}</option>{/each}</select></label>
      <label>Seite zum Raum<select use:searchableSelect={row.side} bind:value={row.side} {disabled}><option value="left">Links, von A nach B</option><option value="right">Rechts, von B nach A</option></select></label>
      <div class="row"><button type="button" class="btn small" onclick={() => order(index, -1)} disabled={disabled || index === 0} aria-label={`Stelle ${index + 1} nach vorne`}>Nach vorne</button><button type="button" class="btn small" onclick={() => order(index, 1)} disabled={disabled || index === boundary.length - 1} aria-label={`Stelle ${index + 1} nach hinten`}>Nach hinten</button><button type="button" class="text-action" aria-label={`Stelle ${index + 1} entfernen`} onclick={() => boundary = boundary.filter((_, i) => i !== index)} {disabled}>Entfernen</button></div></fieldset>{/each}
    <div class="row"><button type="button" class="btn small" onclick={() => boundary = [...boundary, {wallId: '', side: 'left'}]} {disabled}>Wand ergänzen</button></div>
  </div></details>
</div>
<style>
  svg { display: block; width: 100%; max-height: 260px; border-radius: var(--radius-control); background: var(--canvas); touch-action: manipulation; } g[role=button] { cursor: pointer; outline: none; } path { vector-effect: non-scaling-stroke; }
  @media (max-height: 760px) { svg { max-height: 190px; } }
  .hit { fill: transparent; stroke: transparent; stroke-width: 34; pointer-events: all; } .wall { fill: color-mix(in srgb, var(--ink) 22%, var(--canvas)); stroke: color-mix(in srgb, var(--ink) 40%, transparent); stroke-width: 1; pointer-events: none; } g:hover > .wall { stroke: var(--forest); stroke-width: 2.5; } .picked > .wall { fill: var(--forest); stroke: var(--forest); } g:focus-visible > .wall { stroke: var(--bronze); stroke-width: 5; }
  .count { pointer-events: none; } .count circle { fill: var(--paper); stroke: var(--forest); stroke-width: 2; vector-effect: non-scaling-stroke; } .count text { fill: var(--forest); font-weight: 700; text-anchor: middle; dominant-baseline: central; }
  .boundary-row { display: grid; gap: 12px; padding-top: 14px; border-top: 1px solid var(--line-soft); }
</style>
