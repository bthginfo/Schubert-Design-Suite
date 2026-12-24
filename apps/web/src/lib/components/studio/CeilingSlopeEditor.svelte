<script lang="ts">
  import {tick} from 'svelte';
  import type {CeilingSlope,DesignElement,DesignOperation,DesignSnapshot} from '@schubert/contracts';
  import {applyOperations,ceilingFaces,flatCeilingHeight,floorAreaWithHeight,roomFloorLevel,slopeFace,slopeWalls,STANDING_HEIGHT_MM,surfacesOnSlope,targetMeasure} from '@schubert/geometry';
  import LengthInput from './LengthInput.svelte';
  import {describeStudioIssue} from './issues.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  /** Sloped ceilings of a room: knee wall and roof pitch per wall; everything else follows from them. */
  let {snapshot,room,disabled=false,onchange,onselect}:{snapshot:DesignSnapshot;room:Extract<DesignElement,{kind:'room'}>;disabled?:boolean;onchange:(operations:DesignOperation[])=>void;onselect?:(id:string)=>void}=$props();
  const units=usePlanningUnits(),uid=$props.id();
  const slopes=$derived(room.ceilingSlopes??[]),walls=$derived(slopeWalls(snapshot,room.id)),used=$derived(new Set(slopes.map(slope=>walls.find(wall=>wall.wallId===slope.wallId)?.line)));
  /** One entry per row of walls: a divided knee wall still carries one slope. */
  const free=$derived(walls.filter((wall,at)=>!used.has(wall.line)&&walls.findIndex(item=>item.line===wall.line)===at));
  const top=$derived(flatCeilingHeight(snapshot,room)),rise=$derived(top===null?null:top-roomFloorLevel(snapshot,room));
  const faces=$derived(slopes.length?ceilingFaces(snapshot,room.id):[]),standing=$derived(slopes.length?floorAreaWithHeight(snapshot,room.id,STANDING_HEIGHT_MM):null);
  const square=(value:number)=>value.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' m²';
  const wallName=(id:string)=>{const label=snapshot.elements.find(e=>e.id===id)?.label??'Wand',short=label.startsWith(room.label+' · ')?label.slice(room.label.length+3):label,side=walls.find(wall=>wall.wallId===id)?.side;return side?`${short}, ${side} im Plan`:short;};
  const degrees=(value:string)=>Number(value).toLocaleString('de-DE',{maximumFractionDigits:2});
  /** Where the slope reaches the level ceiling, measured on the floor from its wall. */
  const reach=(slope:CeilingSlope)=>rise===null?'':String(Math.round((rise-Number(slope.kneeHeightMm))/Math.tan(Number(slope.pitchDeg)*Math.PI/180)*10)/10);
  let adding=$state(false),draft=$state<CeilingSlope>({wallId:'',kneeHeightMm:'1000',pitchDeg:'45'}),error=$state(''),place=$state(''),attempt=$state(0);
  function begin(){
    // A second slope usually belongs to the same roof: the opposite wall with the same measures comes first.
    const last=slopes.at(-1),opposite={unten:'oben',oben:'unten',links:'rechts',rechts:'links'}[walls.find(wall=>wall.wallId===last?.wallId)?.side??'unten'],wall=(last&&free.find(item=>item.side===opposite))||[...free].sort((a,b)=>b.lengthMm-a.lengthMm)[0];if(!wall)return;
    draft={wallId:wall.wallId,kneeHeightMm:last?.kneeHeightMm??'1000',pitchDeg:last?.pitchDeg??'45'};error='';adding=true;void tick().then(()=>document.getElementById(uid+'-new-wall')?.focus());
  }
  /** The plan refuses what cannot be built, such as a door in the slope; the reason stays beside the fields. */
  function store(next:CeilingSlope[],where:string){
    const operation:DesignOperation={type:'set_room_spec',elementId:room.id,ceilingSlopes:next.map(slope=>({...slope}))};error='';place=where;
    try{applyOperations(snapshot,[operation]);}catch(problem){error=describeStudioIssue(snapshot,(problem as Error).message).message;attempt++;return false;}
    onchange([operation]);return true;
  }
  const change=(wallId:string,fields:Partial<CeilingSlope>)=>{if(wallId==='')draft={...draft,...fields};else store(slopes.map(slope=>slope.wallId===wallId?{...slope,...fields}:slope),wallId);};
  function pitch(wallId:string,current:CeilingSlope,text:string){
    const value=text.trim().replace(/\s*°$/,'').replace(',','.');
    if(!/^\d{1,2}(\.\d{1,4})?$/.test(value)||Number(value)<5||Number(value)>85){error='Bitte eine Dachneigung zwischen 5° und 85° eingeben.';place=wallId;attempt++;return;}
    if(Number(value)!==Number(degrees(current.pitchDeg).replace(',','.'))){error='';change(wallId,{pitchDeg:String(Number(value))});}
  }
  function distance(wallId:string,current:CeilingSlope,value:string){
    const angle=rise===null||!(Number(value)>0)?0:Math.atan((rise-Number(current.kneeHeightMm))/Number(value))*180/Math.PI;
    if(angle<5||angle>85){error='Mit diesem Abstand ergibt sich keine Dachneigung zwischen 5° und 85°. Kniestock und Abstand prüfen.';place=wallId;attempt++;return;}
    error='';change(wallId,{pitchDeg:String(Number(angle.toFixed(4)))});
  }
  const lying=(wallId:string)=>{const face=slopeFace(snapshot,room.id,wallId);return face?surfacesOnSlope(snapshot,face):[];};
  /** Tiles and panels lie on a surface of their own, cut to the visible part of the slope. */
  function cover(wallId:string){
    const target=slopeFace(snapshot,room.id,wallId);if(!target)return;const ids=target.contours.map(()=>crypto.randomUUID());
    onchange(target.contours.map((contour,at)=>({type:'add_element',measurements:{[ids[at]+':thickness']:targetMeasure(null)},element:{id:ids[at]!,label:`${room.label} · Dachschräge${ids.length>1?' '+(at+1):''}`.slice(0,120),kind:'surface',parentId:null,phase:'planned',locked:false,sourceEvidenceVersionIds:[],transform:target.transform,surfaceType:'ceiling',contour,
      layers:[{id:ids[at]+':layer',materialSpecVersionId:'unassigned:material',productVariantVersionId:null,thicknessMeasureId:ids[at]+':thickness',side:'top'}],substrateVersionId:null,layingDirectionDeg:null,jointWidthMeasureId:null,movementJointElementIds:[]}}) as DesignOperation));
    onselect?.(ids[0]!);
  }
</script>

{#snippet fields(slope:CeilingSlope,wallId:string)}
  {@const id=`${uid}-${wallId||'new'}`}
  {#key attempt}
    <div class="line"><label for={id+'-knee'}>Kniestock</label><LengthInput id={id+'-knee'} inputmode="decimal" value={slope.kneeHeightMm} {disabled} onchange={event=>change(wallId,{kneeHeightMm:event.currentTarget.value||slope.kneeHeightMm})}/><span aria-hidden="true">{units.unit}</span></div>
    <div class="line"><label for={id+'-pitch'}>Dachneigung</label><input id={id+'-pitch'} inputmode="decimal" autocomplete="off" value={degrees(slope.pitchDeg)} {disabled} onchange={event=>pitch(wallId,slope,event.currentTarget.value)}/><span aria-hidden="true">°</span></div>
    {#if rise!==null&&rise>Number(slope.kneeHeightMm)}<div class="line"><label for={id+'-reach'}>Volle Höhe ab</label><LengthInput id={id+'-reach'} inputmode="decimal" roundMm value={reach(slope)} {disabled} onchange={event=>distance(wallId,slope,event.currentTarget.value)}/><span aria-hidden="true">{units.unit}</span></div>{/if}
  {/key}
  {#if error&&place===wallId}<p class="error" role="alert">{error}</p>{/if}
{/snippet}

<div class="inspector-section slopes">
  <h3>Dachschrägen</h3>
  {#each slopes as slope (slope.wallId)}
    {@const on=lying(slope.wallId)}{@const area=faces.find(face=>face.wallId===slope.wallId)?.areaM2}
    <fieldset {disabled}><legend>{wallName(slope.wallId)}</legend>
      {@render fields(slope,slope.wallId)}
      {#if area}<p class="fact"><span>Schrägfläche</span><strong>{square(area)}</strong></p>{/if}
      <div class="actions">{#if on.length}<button type="button" class="btn small" onclick={()=>onselect?.(on[0]!.id)}>Belag öffnen</button>{:else}<button type="button" class="btn small" onclick={()=>cover(slope.wallId)}>Belag auf die Schräge legen</button>{/if}<button type="button" class="btn small" aria-label={`Dachschräge entfernen: ${wallName(slope.wallId)}`} onclick={()=>{adding=false;store(slopes.filter(item=>item.wallId!==slope.wallId),slope.wallId);}}>Entfernen</button></div>
    </fieldset>
  {/each}
  {#if adding}
    <form onsubmit={event=>{event.preventDefault();if(store([...slopes,draft],''))adding=false;}}>
      <label class="wide" for={uid+'-new-wall'}>Kniestockwand</label><select id={uid+'-new-wall'} bind:value={draft.wallId} {disabled}>{#each free as wall (wall.wallId)}<option value={wall.wallId}>{wallName(wall.wallId)}</option>{/each}</select>
      {@render fields(draft,'')}
      <p class="note">Kniestock ab Fertigfußboden. Die Werte sind Startwerte; bitte das Aufmaß eintragen.</p>
      <div class="actions"><button type="submit" class="btn primary small" {disabled}>Dachschräge anlegen</button><button type="button" class="btn small" onclick={()=>{adding=false;error='';}}>Abbrechen</button></div>
    </form>
  {:else if free.length&&rise!==null}
    {#if !slopes.length}<p class="note">Für Räume unter dem Dach: Wände, Mengen und 3D richten sich nach der Schräge.</p>{/if}
    <button type="button" class="btn small" {disabled} onclick={begin}>{slopes.length?'Weitere Dachschräge':'Dachschräge hinzufügen'}</button>
  {:else if !slopes.length}<p class="note">Möglich, sobald der Raum geschlossen ist und alle Wände Stärke und Höhe haben.</p>{/if}
  {#if standing!==null}<p class="fact total"><span>Bodenfläche ab 2,00 m Höhe</span><strong>{square(standing)}</strong></p>{/if}
</div>

<style>
  fieldset, form { min-width: 0; margin: 0 0 14px; padding: 12px; border: 1px solid var(--line); border-radius: var(--radius-control); }
  legend { padding: 0 6px; font-size: var(--type-note); font-weight: 600; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) 112px 24px; align-items: center; gap: 0 8px; margin-bottom: 10px; }
  .line label, .wide { font-size: var(--type-note); font-weight: 600; }
  .line > span { color: var(--muted); font-size: var(--type-note); }
  .line :global(input) { box-sizing: border-box; width: 100%; min-width: 0; min-height: 40px; padding: 7px 10px; border: 1px solid color-mix(in srgb, var(--muted) 42%, var(--line)); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; text-align: right; }
  select { width: 100%; min-height: 40px; margin: 6px 0 12px; }
  .fact { display: flex; justify-content: space-between; gap: 12px; margin: 4px 0 12px; font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  .total { margin: 14px 0 0; padding: 10px 0; border-block: 1px solid var(--line); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .note { margin: 0 0 12px; color: var(--muted); font-size: var(--type-note); line-height: 1.55; }
  .error { margin: 0 0 12px; padding: 10px 12px; border-radius: var(--radius-control); background: var(--danger-wash); color: var(--danger); font-size: var(--type-note); line-height: 1.5; }
  @media (max-width: 720px) { .line :global(input), select { min-height: 48px; font-size: 16px; } .actions :global(.btn) { min-height: 44px; } }
</style>
