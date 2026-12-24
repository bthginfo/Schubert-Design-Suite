<script lang="ts">
  import './part-forms.css';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import type {DesignElement, DesignOperation} from '@schubert/contracts';
  import {contourEdges, contourParts, edgeSide, lengthLabel} from '@schubert/geometry';
  import EdgeOutline from './EdgeOutline.svelte';
  /** Released edge profiles from the library, given to the edges of one stone in its picture. */
  let {stone, treatments = [], onchange}: {stone: Extract<DesignElement, {kind: 'stone_piece'}>; treatments?: any[]; onchange: (operations: DesignOperation[]) => void} = $props();
  const units = usePlanningUnits();
  let picked = $state<number[]>([]), ringIndex = $state('0'), edgeIndex = $state('');
  const rings = $derived.by(() => { let offset = 0; const parts = contourParts(stone.finishedContour); return parts.flatMap((part, p) => [part.outer, ...part.holes].map((edges, r) => { const entry = {edges, offset, label: (parts.length > 1 ? `Teil ${p + 1}, ` : '') + (r ? `Ausschnitt ${r}` : 'Außenkanten')}; offset += edges.length; return entry; })); });
  const edges = $derived(contourEdges(stone.finishedContour)), chosen = $derived(picked.filter(index => index < edges.length)), ring = $derived(rings[Number(ringIndex)] ?? rings[0]);
  const ids = $derived(chosen.map(index => stone.edgeTreatments.find(item => item.edgeIndex === index)?.treatmentVersionId ?? '')), shared = $derived(new Set(ids).size > 1 ? 'mixed' : ids[0] ?? '');
  const single = $derived(chosen.length === 1 ? edges[chosen[0]!] : null);
  const named = (id: string) => treatments.find(item => item.id === id)?.name ?? 'Gespeichertes Profil';
  const summary = $derived([...stone.edgeTreatments.reduce((map, use) => edges[use.edgeIndex] ? map.set(use.treatmentVersionId, [...(map.get(use.treatmentVersionId) ?? []), edgeSide(stone.finishedContour, use.edgeIndex)]) : map, new Map<string, string[]>())]);
  function set(indices: number[], versionId: string) { onchange([{type: 'set_stone_spec', elementId: stone.id, edgeTreatments: [...stone.edgeTreatments.filter(t => !indices.includes(t.edgeIndex)), ...(versionId ? indices.map(edgeIndex => ({edgeIndex, treatmentVersionId: versionId})) : [])]}]); }
  const whole = (item: typeof rings[number] | undefined) => (item?.edges ?? []).map((_, index) => (item?.offset ?? 0) + index);
  const covers = (indices: number[]) => indices.length === chosen.length && indices.every(index => chosen.includes(index));
  function toggle(index: number) { picked = chosen.includes(index) ? chosen.filter(item => item !== index) : [...chosen, index]; edgeIndex = ''; }
  function ringWhole(index: number) { const all = whole(rings[index]); picked = covers(all) ? [] : all; edgeIndex = ''; }
</script>
<div class="edge-profile part-form sheet">
  <EdgeOutline contour={stone.finishedContour} label="Kanten für ein freigegebenes Profil auswählen" picked={chosen} worked={stone.edgeTreatments.map(item => item.edgeIndex)} describe={index => { const id = stone.edgeTreatments.find(item => item.edgeIndex === index)?.treatmentVersionId; return `Kante ${index + 1}, ${edgeSide(stone.finishedContour, index)}${id ? ', ' + named(id) : ''}`; }} onpick={toggle}/>
  <div class="row"><span class="quiet count" role="status">{chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'Kante' : 'Kanten'} gewählt` : 'Kante im Bild antippen'}</span>{#each rings.slice(0, 6) as item, index}<button type="button" class="btn small" onclick={() => ringWhole(index)}>{covers(whole(item)) ? 'Auswahl aufheben' : item.label === 'Außenkanten' ? 'Alle Außenkanten' : `${item.label} ganz`}</button>{/each}</div>
  {#if chosen.length}<label>Freigegebenes Profil<select use:searchableSelect={shared} value={shared} onchange={event => { if (event.currentTarget.value !== 'mixed') set(chosen, event.currentTarget.value); }}>{#if shared === 'mixed'}<option value="mixed" disabled>Verschiedene Profile</option>{/if}<option value="">Kein freigegebenes Profil</option>{#each treatments as treatment}<option value={treatment.id}>{treatment.name}</option>{/each}</select></label>{/if}
  {#if !treatments.length}<p class="quiet">In der Bibliothek gibt es noch kein freigegebenes Kantenprofil. <a href="/edge-treatments">Kantenprofile öffnen</a></p>{/if}
  {#if summary.length}<ul>{#each summary as [id, sides]}<li><strong>{named(id)}</strong><span>{sides.length === stone.finishedContour.outer.length && !sides.includes('Ausschnitt') ? 'alle Außenkanten' : sides.join(', ')}</span></li>{/each}</ul><p class="quiet">Ändert sich die Form des Steins, prüfen Sie diese Zuordnung bitte neu.</p>{/if}
  <details class="more"><summary>Kante aus der Liste wählen</summary><div>
    <label>Umriss<select use:searchableSelect={ringIndex} bind:value={ringIndex} onchange={() => edgeIndex = ''}>{#each rings as item, index}<option value={String(index)}>{item.label} ({item.edges.length})</option>{/each}</select></label>
    <label>Kante<select use:searchableSelect={edgeIndex} bind:value={edgeIndex} onchange={() => { if (edgeIndex) picked = edgeIndex === 'all' ? whole(ring) : [(ring?.offset ?? 0) + Number(edgeIndex)]; }}><option value="">Kante auswählen</option><option value="all">Alle {ring?.edges.length ?? 0} Kanten</option>{#each ring?.edges ?? [] as edge, index}<option value={String(index)}>Kante {(ring?.offset ?? 0) + index + 1}, {edgeSide(stone.finishedContour, (ring?.offset ?? 0) + index)}</option>{/each}</select></label>
    {#if single}<p class="quiet">Von {lengthLabel(single.from.xMm, units.unit)} / {lengthLabel(single.from.yMm, units.unit)} bis {lengthLabel(single.to.xMm, units.unit)} / {lengthLabel(single.to.yMm, units.unit)} {units.unit}, gemessen ab dem Nullpunkt des Steins.</p>{/if}
  </div></details>
</div>
<style>
  .count { flex: 1 1 100%; } a { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); font-weight: 550; }
  ul { display: grid; margin: 0; padding: 0; list-style: none; } li { display: flex; justify-content: space-between; gap: 14px; padding: 9px 0; border-top: 1px solid var(--line-soft); } li strong { font-weight: 550; overflow-wrap: anywhere; } li span { color: var(--muted); text-align: right; }
</style>
