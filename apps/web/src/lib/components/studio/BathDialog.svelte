<script lang="ts">
  import {onMount} from 'svelte';
  import type {DesignOperation,DesignSnapshot} from '@schubert/contracts';
  import {applyOperations,bathSets,buildBathLayout,furnishableRooms,projectDesign,type BathSetKey} from '@schubert/geometry';
  import Icon from '../Icon.svelte';
  /** Complete bathrooms from neutral shapes. Every card shows the real result in this room before anything is added. */
  let {snapshot,selectedId=null,onadd,onclose}:{snapshot:DesignSnapshot;selectedId?:string|null;onadd:(operations:DesignOperation[],id:string)=>void;onclose:()=>void}=$props();
  const id=crypto.randomUUID(),rooms=$derived(furnishableRooms(snapshot));
  let dialog:HTMLDialogElement,chosenRoom=$state('');
  const room=$derived(rooms.find(item=>item.id===(chosenRoom||selectedId))??rooms[0]);
  onMount(()=>{dialog.showModal();return()=>dialog?.close();});
  const line=(points:{xMm:string;yMm:string}[],closed:boolean)=>points.map((point,index)=>`${index?'L':'M'}${point.xMm} ${-Number(point.yMm)}`).join('')+(closed?'Z':'');
  function option(key:BathSetKey){
    if(!room)return{result:null,error:'Zuerst einen geschlossenen Raum mit bekannten Wandstärken anlegen.',view:'',shapes:[]};
    try{
      const result=buildBathLayout(snapshot,{set:key,id,roomId:room.id}),model=projectDesign(applyOperations(snapshot,result.operations),'top'),outline=model.shapes.filter(shape=>shape.elementId===room.id).flatMap(shape=>shape.points),xs=outline.map(point=>Number(point.xMm)),ys=outline.map(point=>-Number(point.yMm)),pad=180,[x0,x1,y0,y1]=[Math.min(...xs)-pad,Math.max(...xs)+pad,Math.min(...ys)-pad,Math.max(...ys)+pad];
      return{result,error:'',view:`${x0} ${y0} ${x1-x0} ${y1-y0}`,shapes:model.shapes.filter(shape=>['wall','opening','catalog_object','stone_piece'].includes(shape.kind)&&shape.points.length>1&&!shape.secondary).map(shape=>({d:line(shape.points,shape.closed)+shape.holes.map(hole=>line(hole,true)).join(''),kind:shape.erase?'erase':shape.elementId.startsWith(id)?'new':shape.kind}))};
    }catch(cause){return{result:null,error:cause instanceof Error?cause.message:'Die Einrichtung passt nicht in diesen Raum.',view:'',shapes:[]};}
  }
  const options=$derived(bathSets.map(set=>({set,...option(set.key)})));
</script>
<dialog class="bath-dialog" bind:this={dialog!} aria-labelledby="bath-title" oncancel={event=>{event.preventDefault();onclose();}}>
  <header><div><h2 id="bath-title">Bad einrichten</h2><p>Eine Einrichtung antippen, danach jedes Teil verschieben, ändern oder durch ein Herstellerprodukt ersetzen.</p></div><button type="button" class="icon-btn" aria-label="Bad einrichten schließen" onclick={onclose}><Icon name="close" size={18}/></button></header>
  {#if rooms.length>1}<label class="room"><span>Raum</span><select value={room?.id} onchange={event=>chosenRoom=event.currentTarget.value}>{#each rooms as item}<option value={item.id}>{item.label}</option>{/each}</select></label>{/if}
  <ul>{#each options as item (item.set.key)}<li><button type="button" disabled={!item.result} onclick={()=>onadd(item.result!.operations,item.result!.ids[0]!)}>
    {#if item.result}<svg viewBox={item.view} aria-hidden="true">{#each item.shapes as shape}<path d={shape.d} class={shape.kind} fill-rule="evenodd"/>{/each}</svg>{/if}
    <strong>{item.set.label}</strong><small>{item.result?item.set.hint:item.error}</small></button></li>{/each}</ul>
  <p class="note">Neutrale Formen in üblicher Größe. Vor jedem Teil bleiben mindestens 60 cm frei, vor dem Heizkörper 30 cm. Anschlüsse, Gefälle und Vorwände planen Sie danach.</p>
</dialog>
<style>
  .bath-dialog{width:min(860px,calc(100vw - 32px));max-height:calc(100dvh - 32px);padding:0;overflow:auto;border:1px solid var(--line);border-radius:14px;background:var(--paper);color:var(--ink);font-size:15px;line-height:1.5}.bath-dialog::backdrop{background:rgb(16 24 20/.55)}
  header{display:flex;align-items:flex-start;gap:14px;padding:20px 22px 14px}header div{flex:1}h2{margin:0;font:650 21px/1.3 var(--font-display)}header p{margin:4px 0 0;color:var(--muted)}
  .room{display:grid;gap:6px;margin:0 22px 14px;font-weight:500}.room select{min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper);color:var(--ink);font:inherit}
  ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:12px;margin:0;padding:4px 22px 10px;list-style:none}li button{display:grid;align-content:start;gap:4px;width:100%;height:100%;padding:14px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper);color:var(--ink);font:inherit;text-align:left;cursor:pointer}li button:hover:enabled{border-color:var(--forest);background:var(--wash)}li button:focus-visible{outline:2px solid var(--forest);outline-offset:2px}li button:disabled{cursor:default;background:var(--wash)}
  svg{display:block;width:100%;height:190px;margin-bottom:8px}path{fill:none;stroke:var(--muted);stroke-width:1.2;vector-effect:non-scaling-stroke}path.wall{fill:var(--line);stroke:var(--line)}path.erase{fill:var(--paper);stroke:var(--paper)}path.new{fill:var(--accent-wash);stroke:var(--forest)}
  small{color:var(--muted);font-size:14px}.note{margin:0;padding:6px 22px 20px;color:var(--muted);font-size:14px}
  @media(max-width:760px){.bath-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;margin:0;border:0;border-radius:0}ul{grid-template-columns:1fr 1fr;gap:10px;padding-inline:16px}li button{padding:10px}svg{height:130px}}
</style>
