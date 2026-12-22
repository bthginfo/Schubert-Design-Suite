<script lang="ts">
  import {tick} from 'svelte';
  import LengthInput from './LengthInput.svelte';
  import MeasurementField from './MeasurementField.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import type {DesignElement,DesignOperation,DesignSnapshot} from '@schubert/contracts';
  import {parseMillimetres,rectangularRoomSize,resizeRoomOperations,sharedRoomHeightMeasureId,type RoomSide} from '@schubert/geometry';
  import {describeStudioIssue} from './issues.ts';
  /** Width, depth and height of a room as plain numbers; the floor area follows. */
  let {snapshot,room,disabled=false,actorId='',canConfirm=false,evidence=[],onchange}:{snapshot:DesignSnapshot;room:Extract<DesignElement,{kind:'room'}>;disabled?:boolean;actorId?:string;canConfirm?:boolean;evidence?:any[];onchange:(operations:DesignOperation[])=>void}=$props();
  const units=usePlanningUnits();
  const uid=$props.id();
  const size=$derived(rectangularRoomSize(snapshot,room.id));
  const heightId=$derived(sharedRoomHeightMeasureId(snapshot,room.id));
  const area=$derived(size?(Number(size.widthMm)*Number(size.depthMm)/1e6).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2}):'');
  const covering=$derived(snapshot.elements.some(e=>e.kind==='surface'&&e.surfaceType==='floor'&&e.phase!=='demolition'));
  let error=$state(''),attempts=$state<Record<RoomSide,number>>({width:0,depth:0});
  /** A refused size shows the real one again. Only its own field is rebuilt, so the keyboard stays where it is. */
  async function restore(side:RoomSide,input:HTMLInputElement){const focused=document.activeElement===input;attempts[side]++;await tick();if(focused)document.getElementById(`${uid}-${side}`)?.focus();}
  function resize(side:RoomSide,event:Event&{currentTarget:HTMLInputElement}){
    error='';
    const value=parseMillimetres(event.currentTarget.value),input=event.currentTarget;
    try{
      if(value===null)throw new Error('Bitte ein Maß als Zahl eingeben.');
      const operations=resizeRoomOperations(snapshot,room.id,side,value);
      if(operations.length)onchange(operations);
    }catch(problem){error=describeStudioIssue(snapshot,(problem as Error).message).message;void restore(side,input);}
  }
</script>

<div class="inspector-section room-size">
  <h3>Raummaße innen</h3>
  {#if size}
    {#key attempts.width}<div class="line"><label for={uid+'-width'}>Breite</label><LengthInput id={uid+'-width'} aria-label={`Raumbreite innen (${units.unit})`} inputmode="decimal" value={size.widthMm} {disabled} aria-describedby={error?uid+'-error':undefined} onchange={event=>resize('width',event)}/><span aria-hidden="true">{units.unit}</span></div>{/key}
    {#key attempts.depth}<div class="line"><label for={uid+'-depth'}>Tiefe</label><LengthInput id={uid+'-depth'} aria-label={`Raumtiefe innen (${units.unit})`} inputmode="decimal" value={size.depthMm} {disabled} aria-describedby={error?uid+'-error':undefined} onchange={event=>resize('depth',event)}/><span aria-hidden="true">{units.unit}</span></div>{/key}
    {#if error}<p class="error" id={uid+'-error'} role="alert">{error}</p>{/if}
    <p class="area"><span>Bodenfläche</span><strong>{area} m²</strong></p>
  {:else}
    <p class="note">Dieser Raum ist nicht rechteckig oder seine Wandstärken sind unvollständig. Wählen Sie im Plan eine Wand, um sie zu versetzen.</p>
  {/if}
  {#if heightId}<MeasurementField {snapshot} measureId={heightId} label="Raumhöhe" {actorId} {canConfirm} {evidence} {disabled} {onchange}/>{/if}
  {#if size&&covering}<p class="note">Belagsflächen und freistehende Bauteile behalten ihre Größe und Lage.</p>{/if}
</div>

<style>
  .line { display: grid; grid-template-columns: minmax(0, 1fr) 132px 24px; align-items: center; gap: 0 8px; margin-bottom: 10px; }
  .line label { font-size: 14px; font-weight: 600; }
  .line > span { color: var(--muted); font-size: 14px; }
  .line :global(input) { box-sizing: border-box; width: 100%; min-width: 0; min-height: 40px; padding: 7px 10px; border: 1px solid color-mix(in srgb, var(--muted) 42%, var(--line)); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; text-align: right; }
  .area { display: flex; justify-content: space-between; gap: 12px; margin: 14px 0; padding: 10px 0; border-block: 1px solid var(--line); font-size: 14px; font-variant-numeric: tabular-nums; }
  .note { margin: 10px 0 0; color: var(--muted); font-size: 14px; line-height: 1.55; }
  .error { margin: 0 0 12px; padding: 10px 12px; border-radius: var(--radius-control); background: var(--danger-wash); color: var(--danger); font-size: 14px; line-height: 1.5; }
  @media (max-width: 720px) { .line :global(input) { min-height: 48px; font-size: 16px; } }
</style>
