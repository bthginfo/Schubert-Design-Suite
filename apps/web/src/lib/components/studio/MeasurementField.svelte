<script lang="ts">
  import LengthInput from './LengthInput.svelte';
  import {fieldTime,timeFromField} from '#lib/client/dispatch-board.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  const units=usePlanningUnits();
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import type {DesignSnapshot,DesignOperation} from '@schubert/contracts';
  import {parseMillimetres} from '@schubert/geometry';
  let {snapshot,measureId,label,elementId,field,onchange,actorId='',evidence=[],disabled=false,canConfirm=false}:{snapshot:DesignSnapshot;measureId:string|null;label:string;elementId?:string;field?:string;onchange:(ops:DesignOperation[])=>void;actorId?:string;evidence?:any[];disabled?:boolean;canConfirm?:boolean}=$props();
  const controlId=$props.id();
  const measure=$derived(measureId?snapshot.measurements[measureId]:null);let error=$state(''),survey=$state(false),value=$state(''),method=$state(''),evidenceId=$state(''),plus=$state(''),minus=$state(''),when=$state('');
  const meanings={design_target:'Wunschmaß',as_built:'Aufmaß',catalog_nominal:'Katalognennmaß',derived:'Referenzmaß'};
  function commit(event:Event){error='';const text=(event.currentTarget as HTMLInputElement).value;const parsed=text.trim()?parseMillimetres(text):null;if(text.trim()&&parsed===null){error='Bitte ein eindeutiges Maß in mm eingeben, z. B. 35,5.';return;}if(measureId)onchange([{type:'set_design_target',measureId,valueMm:parsed,isEstimated:false}]);else if(elementId&&field){const id=crypto.randomUUID();onchange([{type:'set_design_target',measureId:id,valueMm:parsed,isEstimated:false},{type:'bind_measurement',elementId,field:field as any,measureId:id}]);}}
  function record(event:SubmitEvent){event.preventDefault();error='';const v=parseMillimetres(value),p=parseMillimetres(plus),m=parseMillimetres(minus);if(v===null||p===null||m===null||!method.trim()||!evidenceId||!when){error='Messwert, Methode, Datum, Evidenz und beide Toleranzen vollständig angeben.';return;}const id=crypto.randomUUID();const ops:DesignOperation[]=[{type:'record_survey_measurement',measureId:id,valueMm:v,evidenceVersionId:evidenceId,measurementMethod:method,measuredBy:actorId,measuredAt:timeFromField(when),tolerancePlusMm:p,toleranceMinusMm:m}];if(elementId&&field)ops.push({type:'bind_measurement',elementId,field:field as any,measureId:id});onchange(ops);survey=false;}
</script>
<div class="measurement" data-measure-id={measureId}>
  <div class="measure-line"><label for={controlId}>{label}<span class="sr-only"> {units.unit}</span></label>
  <LengthInput id={controlId} aria-invalid={!!error} aria-describedby={controlId+'-status'} inputmode="decimal" value={measure?.valueMm??''} placeholder="Unbekannt" disabled={disabled||!!measure&&measure.semantic!=='design_target'||!measure&&!elementId} onchange={commit}/><span class="unit" aria-hidden="true">{units.unit}</span></div>
  <div class="measure-foot"><div class="measure-status" id={controlId+'-status'}><span>{measure?meanings[measure.semantic]:'Noch kein Maß'}</span><span class:estimated={measure?.isEstimated}>{measure?.isEstimated?'Geschätzt':measure?.reviewStatus==='confirmed'?(measure.semantic==='as_built'?'Gemessen · bestätigt':'Festgelegt'):'Noch zu prüfen'}</span></div>
  {#if measure?.semantic==='design_target'&&measure.valueMm!==null&&!measure.isEstimated&&measure.reviewStatus!=='confirmed'&&!disabled&&canConfirm}<button class="text-action" onclick={()=>onchange([{type:'confirm_design_target',measureId:measureId!,confirmedBy:actorId,confirmedAt:new Date().toISOString()}])} aria-label="Wunschmaß festlegen">Festlegen</button>{/if}
  {#if measure?.semantic==='as_built'&&measure.reviewStatus!=='confirmed'&&!disabled&&canConfirm}<button class="text-action" onclick={()=>onchange([{type:'confirm_survey_measurement',measureId:measureId!,confirmedBy:actorId,confirmedAt:new Date().toISOString()}])}>Aufmaß fachlich bestätigen</button>{/if}
  {#if !disabled&&elementId&&field}<button class="text-action secondary-action" onclick={()=>{survey=!survey;when=fieldTime(Date.now());}} aria-label="Neues Aufmaß erfassen" aria-expanded={survey}>Aufmaß erfassen</button>{/if}</div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if survey}<form class="survey-form" onsubmit={record}>
    <strong>Neue, getrennte Aufmaßversion</strong><p>Das Wunschmaß bleibt erhalten. Nur berechtigte interne Fachpersonen dürfen ein Aufmaß bestätigen.</p>
    <label>Gemessener Wert ({units.unit})<LengthInput bind:value inputmode="decimal" required/></label>
    <label>Messmethode<input bind:value={method} placeholder="Zum Beispiel Laser mit Kontrollmessung" required/></label>
    <label>Gemessen am<input type="datetime-local" bind:value={when} required/></label>
    <label>Revisionsgebundene Evidenz<select use:searchableSelect={evidenceId} bind:value={evidenceId} required><option value="">Nachweis auswählen</option>{#each evidence as entry}<option value={entry.version_id??entry.document_version_id??entry.id}>{entry.name??entry.title??entry.original_name??entry.id}</option>{/each}</select></label>
    {#if !evidence.length}<p>Erst einen Messnachweis in der Dokumentenakte ablegen. Ein freies Bild ist kein bestätigtes Aufmaß.</p>{/if}
    <div class="tolerance"><label>Toleranz + ({units.unit})<LengthInput bind:value={plus} inputmode="decimal" required/></label><label>Toleranz − ({units.unit})<LengthInput bind:value={minus} inputmode="decimal" required/></label></div>
    <div class="survey-actions"><button type="button" class="btn small" onclick={()=>survey=false}>Abbrechen</button><button type="submit" class="btn small primary" disabled={!evidence.length}>Aufmaß speichern</button></div>
  </form>{/if}
</div>
<style>
  .measurement { margin: 0 0 14px; padding-bottom: 10px; border-bottom: 1px solid var(--line-soft, var(--line)); }
  .measure-line { display: grid; grid-template-columns: minmax(0, 1fr) 132px 24px; align-items: center; gap: 0 8px; }
  .measure-line label { min-width: 0; color: var(--ink); font-size: var(--type-note); font-weight: 600; hyphens: auto; overflow-wrap: anywhere; }
  .unit { color: var(--muted); font-size: var(--type-note); }
  .measurement :global(input), .measurement select { box-sizing: border-box; width: 100%; min-width: 0; min-height: 40px; padding: 7px 10px; border: 1px solid color-mix(in srgb, var(--muted) 42%, var(--line)); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; }
  .measure-line :global(input) { text-align: right; }
  .measurement :global(input):focus, .measurement select:focus { outline: 2px solid var(--forest); outline-offset: 1px; }
  .measurement :global(input):disabled { background: var(--wash); color: var(--muted); }
  .measurement :global(input[aria-invalid=true]) { border-color: var(--danger); background: var(--danger-wash); }
  .measure-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 0 14px; margin-top: 3px; }
  .measure-status { display: flex; flex: 1 0 100%; gap: 6px; color: var(--muted); font-size: var(--type-note); line-height: 1.5; }
  .measure-status > span + span::before { content: '–'; margin-right: 6px; }
  .text-action { min-height: 30px; padding: 3px 0; border: 0; background: none; color: var(--forest); font-size: var(--type-note); font-weight: 600; text-align: left; cursor: pointer; }
  .text-action:hover { text-decoration: underline; text-underline-offset: 3px; }
  .secondary-action { font-weight: 500; }
  .survey-form { margin-top: 8px; padding: 14px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--wash); font-size: var(--type-note); }
  .survey-form label { display: block; margin-top: 12px; font-weight: 500; }
  .survey-form label :global(input), .survey-form label select { margin-top: 5px; }
  .survey-form p { margin: 6px 0 0; line-height: 1.55; }
  .tolerance { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .survey-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .error { margin: 4px 0 0; color: var(--danger); font-size: var(--type-note); }
  @media (max-width: 760px), (pointer: coarse) {
    .measurement :global(input), .measurement select { min-height: 48px; font-size: 16px; }
    .text-action { min-height: 44px; }
  }
</style>
