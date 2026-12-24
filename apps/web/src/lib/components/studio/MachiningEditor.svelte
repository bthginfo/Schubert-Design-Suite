<script lang="ts">
  import './part-forms.css';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import type {DesignSnapshot, DesignOperation} from '@schubert/contracts';
  import {contourBounds, edgeSide, lengthLabel, machiningDepth, machiningNames, measureValue, miterCut, type MachiningElement} from '@schubert/geometry';
  import MeasurementField from './MeasurementField.svelte';
  import ReferencePicker from '../ReferencePicker.svelte';
  import EdgeOutline from './EdgeOutline.svelte';
  /** One hole, groove or miter, explained by a cut through the stone. */
  let {snapshot, feature, assets = [], documents = [], actorId = '', canConfirm = false, disabled = false, onchange}: {snapshot: DesignSnapshot; feature: MachiningElement; assets?: any[]; documents?: any[]; actorId?: string; canConfirm?: boolean; disabled?: boolean; onchange: (ops: DesignOperation[]) => void} = $props();
  const uid = $props.id(), units = usePlanningUnits();
  const host = $derived(snapshot.elements.find(e => e.id === feature.hostElementId)), stone = $derived(host?.kind === 'stone_piece' ? host : null);
  const fullDepth = $derived(!!stone && feature.depthMeasureId === stone.thicknessMeasureId), fastening = $derived(assets.filter(a => a.kind === 'technical_document' && a.approved_at && a.rights_verified));
  /** A stele has a front and a back, a slab a top and an underside. */
  const sides = $derived(stone && ['countertop', 'floor', 'sill', 'step'].includes(stone.purpose) ? ['Oberseite', 'Unterseite'] : stone && ['memorial', 'base', 'wall'].includes(stone.purpose) ? ['Vorderseite', 'Rückseite'] : ['Vorderseite / Oberseite', 'Rückseite / Unterseite']);
  let error = $state('');
  function ownDepth() { const id = crypto.randomUUID(); onchange([{type: 'set_design_target', measureId: id, valueMm: null}, {type: 'set_machining_spec', elementId: feature.id, depthMeasureId: id}]); }
  function full() { if (host?.kind === 'stone_piece') onchange([{type: 'set_machining_spec', elementId: feature.id, depthMeasureId: host.thicknessMeasureId}]); }
  function miter(edgeIndex: number, angleDeg: string) { error = ''; try { if (host?.kind !== 'stone_piece') return; const angle = angleDeg.trim().replace(',', '.'); miterCut(snapshot, host, edgeIndex, angle, feature.face); onchange([{type: 'set_machining_spec', elementId: feature.id, miter: {edgeIndex, angleDeg: angle}}]); } catch (problem) { error = (problem as Error).message; } }

  // The cut: stone 64 units thick, the hole as deep as its measure says. Without a measure it stays open and dashed.
  const back = $derived(feature.face === 'back'), through = $derived(feature.machiningType === 'cutout' || fullDepth), isMiter = $derived(feature.machiningType === 'miter');
  const thickness = $derived(stone ? measureValue(snapshot, stone.thicknessMeasureId) : null), depth = $derived(machiningDepth(snapshot, feature));
  const part = $derived(through ? 1 : depth !== null && thickness !== null && Number(thickness) > 0 ? Math.min(1, Number(depth) / Number(thickness)) : null), deep = $derived(64 * (part ?? .55));
  const wide = $derived.by(() => { const size = contourBounds(feature.contour), smaller = Math.min(Number(size.width), Number(size.height)); return thickness !== null && Number(thickness) > 0 ? Math.max(14, Math.min(110, 64 * smaller / Number(thickness))) : 44; });
  const left = $derived(160 - wide / 2), right = $derived(160 + wide / 2);
  const cut = $derived(through ? `M${left} 40V104H${right}V40` : back ? `M${left} 104V${104 - deep}H${right}V104` : `M${left} 40V${40 + deep}H${right}V40`);
  const slope = $derived.by(() => { const angle = Number(feature.miter?.angleDeg); return angle > 0 && angle < 90 ? Math.min(150, Math.max(10, 64 / Math.tan(angle * Math.PI / 180))) : null; });
  const block = $derived(isMiter && slope !== null ? back ? `M30 40H290L${290 - slope} 104H30Z` : `M30 40H${290 - slope}L290 104H30Z` : 'M30 40H290V104H30Z');
  const depthText = $derived(through ? 'durchgehend' : depth === null ? 'Tiefe offen' : `${lengthLabel(depth, units.unit)} ${units.unit} tief`);
</script>
{#snippet pick(name: string, options: readonly (readonly [string, string])[], value: string, choose: (value: string) => void)}<div class="choices tight">{#each options as [key, label]}<label><input type="radio" name={uid + name} value={key} checked={value === key} {disabled} onchange={() => choose(key)}/><span>{label}</span></label>{/each}</div>{/snippet}
<div class="machining part-form sheet">
  <div>{#if feature.label !== machiningNames[feature.machiningType]}<h3>{machiningNames[feature.machiningType]}</h3>{/if}<p class="quiet">{host ? `Gehört zu „${host.label}“ und wandert mit.` : 'Das Bauteil dazu fehlt.'}</p></div>
  <svg class="cut" viewBox="0 0 320 144" role="img" aria-label={`Schnitt durch den Stein: ${isMiter ? feature.miter ? `Gehrung ${feature.miter.angleDeg.replace('.', ',')} Grad` : 'Winkel offen' : depthText}${feature.machiningType === 'cutout' ? '' : `, ${sides[back ? 1 : 0]}`}`}>
    <text x="30" y="28">{sides[0]}</text><text x="30" y="127">{sides[1]}</text>
    <path class="stone" d={block}/>
    {#if isMiter}{#if slope !== null}<path class="tool" d={back ? `M290 40L${290 - slope} 104` : `M${290 - slope} 40L290 104`}/><text class="value" x="290" y={back ? 127 : 28} text-anchor="end">{feature.miter?.angleDeg.replace('.', ',')}°</text>{/if}
    {:else}<path class="hole" class:open={part === null} d={cut}/><text class="value" x="290" y={back && !through ? 127 : 28} text-anchor="end">{depthText}</text>{/if}
  </svg>
  {#if feature.machiningType !== 'cutout'}<fieldset><legend>Auf welcher Seite?</legend>{@render pick('-face', [['front', sides[0]!], ['back', sides[1]!]], feature.face ?? 'front', value => onchange([{type: 'set_machining_spec', elementId: feature.id, face: value as 'front' | 'back'}]))}</fieldset>{/if}
  {#if isMiter && host?.kind === 'stone_piece'}<section><h4>An welcher Kante?</h4>
      <EdgeOutline contour={host.finishedContour} label="Kante für die Gehrung auswählen" picked={feature.miter ? [feature.miter.edgeIndex] : []} offered={host.finishedContour.outer.flatMap((edge, index) => edge.kind === 'line' ? [index] : [])} {disabled} onpick={index => miter(index, feature.miter?.angleDeg ?? '')}/>
      <label class="line-field"><span>Winkel zur Fläche (Grad)</span><input class="number" inputmode="decimal" value={feature.miter?.angleDeg ?? ''} {disabled} onchange={event => miter(feature.miter?.edgeIndex ?? 0, event.currentTarget.value)}/></label>
      <p class="quiet">Die Schräge folgt der Kante und der Stärke des Steins. Verschieben lässt sie sich deshalb nicht.</p></section>
  {:else if feature.machiningType !== 'cutout'}<fieldset><legend>Wie tief?</legend>{#if stone}{@render pick('-depth', [['full', 'Ganze Stärke'], ['own', 'Eigene Tiefe']], fullDepth ? 'full' : 'own', value => value === 'full' ? full() : ownDepth())}{/if}{#if fullDepth}<p class="quiet under">Wird der Stein dicker oder dünner, geht die Bearbeitung weiter ganz durch.</p>{/if}</fieldset>
    {#if !fullDepth}<MeasurementField {snapshot} measureId={feature.depthMeasureId} label="Tiefe" elementId={feature.id} field="depthMeasureId" {actorId} {canConfirm} evidence={documents} {disabled} {onchange}/>{/if}{/if}
  {#if error}<p class="message stop" role="alert">{error}</p>{/if}
  <section class="web"><p class="quiet">{isMiter ? 'Der Steg ist die Breite, die der Stein neben der Gehrung mindestens behält.' : 'Der Steg ist der Stein bis zur nächsten Kante oder Bearbeitung. Er darf nicht schmaler werden als dieses Maß.'}</p><MeasurementField {snapshot} measureId={feature.minimumWebMeasureId} label="Steg, der stehen bleibt" elementId={feature.id} field="minimumWebMeasureId" {actorId} {canConfirm} evidence={documents} {disabled} {onchange}/></section>
  {#if feature.machiningType === 'borehole' || isMiter}<details class="more"><summary>Genauer einstellen{feature.machiningType === 'borehole' ? feature.confirmedFasteningAssetVersionId ? ': Bohrunterlage hinterlegt' : ': Bohrunterlage' : ''}</summary><div>
    {#if isMiter && host?.kind === 'stone_piece'}<label>Kante aus der Liste<select use:searchableSelect={String(feature.miter?.edgeIndex ?? 0)} value={String(feature.miter?.edgeIndex ?? 0)} {disabled} onchange={event => miter(Number(event.currentTarget.value), feature.miter?.angleDeg ?? '')}>{#each host.finishedContour.outer as edge, index}<option value={String(index)}>Kante {index + 1}, {edgeSide(host.finishedContour, index)} ({lengthLabel(edge.from.xMm, units.unit)} / {lengthLabel(edge.from.yMm, units.unit)} bis {lengthLabel(edge.to.xMm, units.unit)} / {lengthLabel(edge.to.yMm, units.unit)} {units.unit})</option>{/each}</select></label>{/if}
    {#if feature.machiningType === 'borehole'}<div class="field"><label for="fastening-source">Geprüfte Unterlage zur Befestigung</label><ReferencePicker id="fastening-source" reference="fastening-assets" initial={fastening.map(a => ({id: a.id, name: a.name ?? 'Freigegebene technische Unterlage'}))} value={feature.confirmedFasteningAssetVersionId ?? ''} onchange={value => onchange([{type: 'set_machining_spec', elementId: feature.id, confirmedFasteningAssetVersionId: value || null}])}/></div><p class="message warn">Eine Bohrschablone gibt es erst mit der passenden, freigegebenen Unterlage des Herstellers und der technischen Freigabe dieses Plans. Ein Maß oder ein Bild allein bestätigt keine Bohrpunkte.</p><a href="/product-assets">Unterlagen verwalten</a>{/if}
  </div></details>{/if}
</div>
<style>
  section { display: grid; gap: 12px; min-width: 0; } .web { gap: 10px; } .under { margin-top: 8px; } .number { text-align: right; } a { display: inline-flex; align-items: center; justify-self: start; min-height: 44px; color: var(--forest); font-weight: 550; }
  .cut { display: block; width: 100%; border-radius: var(--radius-control); background: var(--canvas); } .cut text { fill: var(--muted); font-size: 16px; font-weight: 500; } .cut .value { fill: var(--ink); font-weight: 600; }
  .stone { fill: color-mix(in srgb, var(--bronze) 26%, var(--surface-raised)); stroke: color-mix(in srgb, var(--ink) 45%, transparent); stroke-width: 1.5; } .hole { fill: var(--canvas); stroke: var(--forest); stroke-width: 2.5; } .hole.open { fill: color-mix(in srgb, var(--canvas) 60%, transparent); stroke-dasharray: 6 5; } .tool { fill: none; stroke: var(--forest); stroke-width: 3; }
</style>
