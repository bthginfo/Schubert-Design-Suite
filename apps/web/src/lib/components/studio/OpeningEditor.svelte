<script lang="ts">
  import './part-forms.css';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
 import type{DesignSnapshot,DesignOperation,OpeningElement}from'@schubert/contracts';
 import MeasurementField from'./MeasurementField.svelte';
 import LengthInput from'./LengthInput.svelte';
 import{innerCornerAllowance,measureValue,mm}from'@schubert/geometry';
 import{usePlanningUnits}from'#lib/client/planning-units.svelte.ts';
 const units=usePlanningUnits();
 const uid=$props.id();
 let{snapshot,opening,documents=[],actorId='',canConfirm=false,disabled=false,onchange}:{snapshot:DesignSnapshot;opening:OpeningElement;documents?:any[];actorId?:string;canConfirm?:boolean;disabled?:boolean;onchange:(ops:DesignOperation[])=>void}=$props();
 const fields=[['widthMeasureId','Lichte Breite'],['heightMeasureId','Lichte Höhe'],['sillHeightMeasureId','Brüstung / Schwelle'],['offsetAlongWallMeasureId','Abstand ab Achse A']]as const;

 // „Abstand von der Innenecke“: shown and entered from the inner room corner, stored unchanged on the wall axis.
 const allowance=$derived(innerCornerAllowance(snapshot,opening.wallId));
 const axisOffset=$derived(measureValue(snapshot,opening.offsetAlongWallMeasureId));
 let cornerDraft=$state('');
 $effect(()=>{cornerDraft=allowance!==null&&axisOffset!==null?mm(Number(axisOffset)-allowance):'';});
 function commitCorner(){if(allowance===null||!cornerDraft||!Number.isFinite(Number(cornerDraft)))return;const value=mm(Number(cornerDraft)+allowance);if(value!==axisOffset)onchange([{type:'set_design_target',measureId:opening.offsetAlongWallMeasureId,valueMm:value}]);}
</script>
{#snippet pick(name:string,options:readonly(readonly[string,string])[],value:string|null|undefined,choose:(value:string)=>void)}<div class={['choices',options.length>3?'even':'tight']}>{#each options as [key,label]}<label><input type="radio" name={uid+name} value={key} checked={value===key} {disabled} onchange={()=>choose(key)}/><span>{label}</span></label>{/each}</div>{/snippet}
<div class="opening part-form sheet">
 <fieldset><legend>Was ist in der Wand?</legend>{@render pick('-type',[['door','Tür'],['window','Fenster'],['passage','Durchgang'],['recess','Nische']],opening.openingType,value=>onchange([{type:'set_opening',elementId:opening.id,openingType:value as OpeningElement['openingType']}]))}</fieldset>
 <section><h3>Maße und Lage</h3>
 {#each fields as [field,label]}{#if field==='offsetAlongWallMeasureId'&&allowance!==null}<div class="line"><label for={uid+'-corner'}>Abstand zur Innenecke A</label><LengthInput id={uid+'-corner'} bind:value={cornerDraft} inputmode="decimal" {disabled} onchange={commitCorner}/><span aria-hidden="true">{units.unit}</span></div>{/if}<MeasurementField {snapshot} measureId={opening[field]} {label} elementId={opening.id} {field} {actorId} {canConfirm} evidence={documents} {disabled} onchange={onchange}/>{/each}
 {#if opening.openingType==='recess'}<MeasurementField {snapshot} measureId={opening.recessDepthMeasureId??null} label="Tiefe der Nische" elementId={opening.id} field="recessDepthMeasureId" {actorId} {canConfirm} evidence={documents} {disabled} onchange={onchange}/>{/if}</section>
 {#if opening.openingType==='recess'}<fieldset><legend>Auf welcher Seite der Wand?</legend>{@render pick('-recess',[['left','Links von A\u00a0nach\u00a0B'],['right','Rechts von A\u00a0nach\u00a0B']],opening.recessSide??'left',value=>onchange([{type:'set_opening',elementId:opening.id,recessSide:value as 'left'|'right'}]))}<p class="quiet under">Gemessen wird ab der rohen Wand. Belag und Schichten auf dieser Seite werden ausgespart, der Rest der Wand bleibt stehen.</p></fieldset>
 {:else if opening.openingType==='door'}<fieldset><legend>Wohin geht die Tür auf?</legend>{@render pick('-swing',[['inward','Nach innen'],['outward','Nach außen'],['sliding','Schiebetür'],['none','Ohne Türblatt']],opening.openingDirection,value=>onchange([{type:'set_opening',elementId:opening.id,openingDirection:value as OpeningElement['openingDirection']}]))}<p class="quiet under">Innen ist links, wenn Sie von A nach B schauen.</p></fieldset>
  <fieldset><legend>Wo sitzen die Bänder?</legend>{@render pick('-hinge',[['left','Links'],['right','Rechts']],opening.hingeSide,value=>onchange([{type:'set_opening',elementId:opening.id,hingeSide:value as 'left'|'right'}]))}{#if !opening.hingeSide}<p class="quiet under">Noch offen.</p>{/if}</fieldset>{/if}
 <label>Liegt in dieser Wand<select use:searchableSelect={opening.wallId} value={opening.wallId} onchange={event=>onchange([{type:'set_opening',elementId:opening.id,wallId:event.currentTarget.value}])} {disabled}>{#each snapshot.elements.filter(e=>e.kind==='wall') as wall}<option value={wall.id}>{wall.label}</option>{/each}</select></label>
</div>
<style>
 section { display: grid; gap: 10px; min-width: 0; } .under { margin-top: 8px; }
 .line { display: grid; grid-template-columns: minmax(0, 1fr) 132px 24px; align-items: center; gap: 0 8px; } .line > span { color: var(--muted); }
</style>
