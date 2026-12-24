<script lang="ts">
  import './part-forms.css';
  import type {DesignOperation,DesignSnapshot} from '@schubert/contracts';
  import {applyOperations,bathSets,buildBathLayout,furnishableRooms,projectDesign,type BathSetKey} from '@schubert/geometry';
  import StageDialog from './StageDialog.svelte';
  /** Complete bathrooms from neutral shapes. Every card shows the real result in this room before anything is added. */
  let {snapshot,selectedId=null,onadd,onclose}:{snapshot:DesignSnapshot;selectedId?:string|null;onadd:(operations:DesignOperation[],id:string)=>void;onclose:()=>void}=$props();
  const id=crypto.randomUUID(),rooms=$derived(furnishableRooms(snapshot));
  let chosenRoom=$state('');
  const room=$derived(rooms.find(item=>item.id===(chosenRoom||selectedId))??rooms[0]);
  const line=(points:{xMm:string;yMm:string}[],closed:boolean)=>points.map((point,index)=>`${index?'L':'M'}${point.xMm} ${-Number(point.yMm)}`).join('')+(closed?'Z':'');
  function option(key:BathSetKey){
    if(!room)return{result:null,error:'Zuerst einen geschlossenen Raum mit bekannten Wandstärken anlegen.',view:'',shapes:[]};
    try{
      const result=buildBathLayout(snapshot,{set:key,id,roomId:room.id}),model=projectDesign(applyOperations(snapshot,result.operations),'top'),outline=model.shapes.filter(shape=>shape.elementId===room.id).flatMap(shape=>shape.points),xs=outline.map(point=>Number(point.xMm)),ys=outline.map(point=>-Number(point.yMm)),pad=180,[x0,x1,y0,y1]=[Math.min(...xs)-pad,Math.max(...xs)+pad,Math.min(...ys)-pad,Math.max(...ys)+pad];
      return{result,error:'',view:`${x0} ${y0} ${x1-x0} ${y1-y0}`,shapes:model.shapes.filter(shape=>['wall','opening','catalog_object','stone_piece'].includes(shape.kind)&&shape.points.length>1&&(!shape.secondary||shape.kind==='opening')).map(shape=>({d:line(shape.points,shape.closed)+shape.holes.map(hole=>line(hole,true)).join(''),kind:shape.erase?'erase':shape.elementId.startsWith(id)?'new':shape.kind}))};
    }catch(cause){return{result:null,error:cause instanceof Error?cause.message:'Die Einrichtung passt nicht in diesen Raum.',view:'',shapes:[]};}
  }
  const options=$derived(bathSets.map(set=>({set,...option(set.key)})));
</script>
<StageDialog id="bath-title" title="Bad einrichten" note="Antippen genügt. Danach lässt sich jedes Teil verschieben, ändern oder ersetzen." closeLabel="Bad einrichten schließen" size="wide" {onclose}>
  <div class="bath-dialog part-form">
    {#if rooms.length>1}<label class="room">Raum<select value={room?.id} onchange={event=>chosenRoom=event.currentTarget.value}>{#each rooms as item}<option value={item.id}>{item.label}</option>{/each}</select></label>{/if}
    <ul>{#each options as item (item.set.key)}<li><button type="button" disabled={!item.result} onclick={()=>onadd(item.result!.operations,item.result!.ids[0]!)}>
      {#if item.result}<svg viewBox={item.view} aria-hidden="true">{#each item.shapes as shape}<path d={shape.d} class={shape.kind} fill-rule="evenodd"/>{/each}</svg>{/if}
      <strong>{item.set.label}</strong> <small>{item.result?item.set.hint:item.error}</small></button></li>{/each}</ul>
    <p class="quiet facts">Alles in üblicher Größe, noch ohne Hersteller. Ein Herstellerprodukt wählen Sie danach am Teil. Vor jedem Teil bleiben mindestens 60 cm frei, vor dem Heizkörper 30 cm. Anschlüsse, Gefälle und Vorwände planen Sie anschließend.</p>
  </div>
</StageDialog>
<style>
  .room { max-width: 360px; } .facts { max-width: none; text-wrap: balance; }
  ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none; }
  li button { display: grid; align-content: start; gap: 2px; width: 100%; height: 100%; padding: 16px 20px 14px; border: 0; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); color: var(--ink); font: inherit; text-align: left; cursor: pointer; transition: box-shadow var(--move-fast) var(--ease); }
  li button:focus-visible { outline: 2px solid var(--forest); outline-offset: 3px; } li button:disabled { background: var(--wash); box-shadow: none; color: var(--muted); cursor: not-allowed; }
  @media (hover: hover) { li button:hover:enabled { box-shadow: var(--bevel), var(--cast), 0 0 0 2px var(--forest); } }
  svg { display: block; width: 100%; height: clamp(140px, 24vh, 216px); margin-bottom: 8px; } path { fill: none; stroke: var(--muted); stroke-width: 1.3; vector-effect: non-scaling-stroke; } path.wall { fill: color-mix(in srgb, var(--ink) 74%, var(--paper)); stroke: color-mix(in srgb, var(--ink) 74%, var(--paper)); stroke-width: .8; } path.erase { fill: var(--surface-raised); stroke: var(--surface-raised); } path.new { fill: var(--accent-wash); stroke: var(--forest); }
  strong { font: 600 var(--type-card)/1.35 var(--font-display); } small { color: var(--muted); font-size: var(--type-note); line-height: 1.4; }
  /* On a low screen the drawing and its name stand side by side, so all four stay in view. */
  @media (min-width: 861px) and (max-height: 780px) { li button { grid-template: auto 1fr / 54% minmax(0, 1fr); column-gap: 18px; } svg { grid-row: 1 / 3; margin: 0; } strong { align-self: end; } }
  @media (max-width: 860px) { ul { grid-template-columns: 1fr 1fr; gap: 10px; } li button { padding: 12px; } svg { height: 124px; margin-bottom: 8px; } }
</style>
