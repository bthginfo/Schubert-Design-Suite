<script lang="ts">
  import {onMount} from 'svelte';
  import './part-forms.css';
  import type {DesignOperation,DesignSnapshot,StonePieceElement} from '@schubert/contracts';
  import {cornerMapping,slabLayout,slabPhotoOf,turnOnSlab,type SlabPiece} from '@schubert/geometry';
  import {uploadOriginal} from '#lib/client/uploads.ts';
  import {request} from '#lib/client/api.ts';
  import {flattenPhoto,openPhoto,slabFileName,slabFileSize,slabPhotoUrl,type Corner} from '#lib/client/slab-photo.ts';
  import Icon from '../Icon.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import FileDrop from './FileDrop.svelte';
  import LengthInput from './LengthInput.svelte';
  import StageDialog from './StageDialog.svelte';
  let {snapshot,materialId,materialName,images=[],disabled=false,onchange,onrefresh,onclose}:{snapshot:DesignSnapshot;materialId:string;materialName:string;images?:any[];disabled?:boolean;onchange:(operations:DesignOperation[])=>void;onrefresh:()=>Promise<void>;onclose:()=>void}=$props();
  const units=usePlanningUnits();
  let stage:HTMLCanvasElement|undefined=$state(),drawing:SVGSVGElement|undefined=$state();
  let source:HTMLCanvasElement|null=$state.raw(null),corners=$state<[Corner,Corner,Corner,Corner]>([[.08,.08],[.92,.08],[.92,.92],[.08,.92]]),width=$state(''),height=$state(''),busy=$state(''),error=$state(''),changing=$state(false),chosen=$state(''),active=$state(-1),shift=$state<{id:string;x:number;y:number;dx:number;dy:number}|null>(null),alive=true;
  const name=$derived(materialName.replace(/\s*·\s*Katalogreferenz$/,'')),photo=$derived(slabPhotoOf(snapshot,materialId)),layout=$derived(slabLayout(snapshot,materialId)),piece=$derived(layout?.pieces.find(item=>item.elementId===chosen)??null);
  const known=$derived(images.filter(image=>slabFileSize(image.name)).map(image=>({...image,size:slabFileSize(image.name)!}))),ready=$derived(known.filter(image=>image.status==='available'&&image.version_id!==photo?.sourceDocumentVersionId)),waiting=$derived(known.filter(image=>['quarantine','scanning','pending'].includes(image.status)).length);
  const labels=['oben links','oben rechts','unten rechts','unten links'],size=(value:number)=>value.toLocaleString('de-DE',{maximumFractionDigits:0});
  const outside=$derived(layout?.pieces.filter(item=>!item.inside)??[]),crossed=$derived(layout?.pieces.filter(item=>item.overlaps.length)??[]);
  const valid=$derived.by(()=>{try{cornerMapping(corners);return true;}catch{return false;}});
  onMount(()=>()=>{alive=false;});
  $effect(()=>{if(!source||!stage)return;const scale=Math.min(1,1600/Math.max(source.width,source.height));stage.width=Math.round(source.width*scale);stage.height=Math.round(source.height*scale);const context=stage.getContext('2d')!;context.imageSmoothingQuality='high';context.drawImage(source,0,0,stage.width,stage.height);});
  async function pick(file:File){error='';busy='Foto wird geöffnet …';try{source=await openPhoto(file);corners=[[.08,.08],[.92,.08],[.92,.92],[.08,.92]];}catch(cause){error=cause instanceof Error?cause.message:'Das Foto konnte nicht geöffnet werden.';}finally{busy='';}}
  function use(versionId:string,widthMm:string,heightMm:string){onchange([{type:'set_slab_photo',materialSpecVersionId:materialId,photo:{sourceDocumentVersionId:versionId,widthMm,heightMm}}]);source=null;changing=false;chosen='';}
  /** The picture is only used after the regular file check; until then it waits in the plan. */
  async function store(){
    if(!source||!(Number(width)>0)||!(Number(height)>0)||!valid)return;error='';
    try{
      busy='Foto wird begradigt …';const image=await flattenPhoto(source,corners,Number(width),Number(height)),fileName=slabFileName(name,width,height);
      busy='Foto wird gespeichert …';const document=await uploadOriginal(new File([image],fileName,{type:'image/jpeg'}),'studio',snapshot.planningProjectId);
      busy='Sicherheitsprüfung läuft …';for(let attempt=0;attempt<20&&alive;attempt++){const state=await request('/api/v1/documents/'+document.id+'/state',undefined,'GET');if(state.status==='available'){await onrefresh();if(alive)use(state.version_id,width,height);return;}if(!['quarantine','scanning','pending'].includes(state.status))throw new Error('Das Foto hat die Sicherheitsprüfung nicht bestanden.');if(state.check_unavailable){await onrefresh();source=null;error='Die Sicherheitsprüfung für Dateien ist gerade nicht erreichbar. Das Foto liegt in der Planung und kann nach der Prüfung hier ausgewählt werden.';return;}await new Promise(done=>setTimeout(done,1500));}
      if(alive){await onrefresh();source=null;error='Die Sicherheitsprüfung dauert noch an. Das Foto liegt in der Planung und kann danach hier ausgewählt werden.';}
    }catch(cause){error=cause instanceof Error?cause.message:'Das Foto konnte nicht gespeichert werden.';}finally{busy='';}
  }
  function dragCorner(event:PointerEvent){if(active<0||!stage)return;const box=stage.getBoundingClientRect();corners[active]=[Math.max(0,Math.min(1,(event.clientX-box.left)/box.width)),Math.max(0,Math.min(1,(event.clientY-box.top)/box.height))];}
  function nudgeCorner(event:KeyboardEvent,index:number){const step=event.shiftKey?.02:.003,move={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];if(!move)return;event.preventDefault();corners[index]=[Math.max(0,Math.min(1,corners[index]![0]+move[0]!)),Math.max(0,Math.min(1,corners[index]![1]+move[1]!))];}
  const stoneOf=(id:string)=>snapshot.elements.find((element):element is StonePieceElement=>element.id===id&&element.kind==='stone_piece')!;
  /** Moving one stone fixes the arrangement of the others too, so nothing else jumps. */
  function place(id:string,placement:SlabPiece['placement']){if(!layout)return;onchange(layout.pieces.filter(item=>!item.locked&&(item.elementId===id||item.automatic)).map(item=>({type:'set_stone_spec',elementId:item.elementId,slabPlacement:item.elementId===id?placement:item.placement})));}
  const moved=(item:SlabPiece,dx:number,dy:number)=>({...item.placement,xMm:String(Math.round(Number(item.placement.xMm)+dx)),yMm:String(Math.round(Number(item.placement.yMm)+dy))});
  function point(event:PointerEvent){const matrix=drawing!.getScreenCTM()!.inverse(),at=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix);return{x:at.x,y:-at.y};}
  function startPiece(event:PointerEvent,item:SlabPiece){if(event.button)return;chosen=item.elementId;if(disabled||item.locked)return;const at=point(event);drawing!.setPointerCapture(event.pointerId);shift={id:item.elementId,x:at.x,y:at.y,dx:0,dy:0};}
  function movePiece(event:PointerEvent){if(!shift)return;const at=point(event);shift={...shift,dx:at.x-shift.x,dy:at.y-shift.y};}
  function endPiece(){const last=shift;shift=null;if(!last||Math.hypot(last.dx,last.dy)<2)return;const item=layout?.pieces.find(entry=>entry.elementId===last.id);if(item)place(item.elementId,moved(item,last.dx,last.dy));}
  function keyPiece(event:KeyboardEvent,item:SlabPiece){if(event.key==='Enter'||event.key===' '){event.preventDefault();chosen=item.elementId;return;}const step=event.shiftKey?100:10,move={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[event.key];if(!move||disabled||item.locked)return;event.preventDefault();chosen=item.elementId;place(item.elementId,moved(item,move[0]!,move[1]!));}
  const turn=(degrees:number)=>{if(piece)place(piece.elementId,turnOnSlab(piece,stoneOf(piece.elementId),degrees));};
  const arrange=()=>onchange(layout!.pieces.filter(item=>!item.locked).map(item=>({type:'set_stone_spec',elementId:item.elementId,slabPlacement:null})));
  const path=(item:SlabPiece)=>[item.outline,...item.holes].map(ring=>ring.map(([x,y],index)=>`${index?'L':'M'}${x.toFixed(1)} ${(-y).toFixed(1)}`).join('')+'Z').join('');
  const step=$derived(source?'mark':layout&&!changing?'place':'start');
  /** What the green button still waits for. */
  const missing=$derived(step!=='mark'||busy?'':[!(Number(width)>0)&&'Breite',!(Number(height)>0)&&'Höhe'].filter(Boolean).join(' und '));
</script>
{#snippet picture()}
  {#if source}<div class="bench"><div class="slab-photo" role="group" aria-label="Ecken der Platte" onpointermove={dragCorner} onpointerup={()=>active=-1} onpointercancel={()=>active=-1}><canvas bind:this={stage}></canvas><svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H1V1H0ZM${corners.map(corner=>corner.join(' ')).join('L')}Z`} fill-rule="evenodd"/><polygon points={corners.map(corner=>corner.join(',')).join(' ')} class:invalid={!valid}/></svg>{#each corners as corner,index}<button type="button" class="slab-corner" style:left={corner[0]*100+'%'} style:top={corner[1]*100+'%'} aria-label={`Ecke ${labels[index]}, mit Pfeiltasten verschieben`} onpointerdown={event=>{event.preventDefault();event.currentTarget.focus();event.currentTarget.parentElement!.setPointerCapture(event.pointerId);active=index;}} onkeydown={event=>nudgeCorner(event,index)}></button>{/each}</div></div>
  {:else if layout&&!changing}<div class="bench"><svg class="slab-plan" bind:this={drawing} viewBox={`${-layout.widthMm*.02} ${-layout.heightMm-layout.widthMm*.02} ${layout.widthMm*1.04} ${layout.heightMm+layout.widthMm*.04}`} role="group" aria-label="Platte mit den Steinen der Planung" onpointermove={movePiece} onpointerup={endPiece} onpointercancel={()=>shift=null}>
      <image href={slabPhotoUrl(layout.photo.sourceDocumentVersionId)} x="0" y={-layout.heightMm} width={layout.widthMm} height={layout.heightMm} preserveAspectRatio="none"/><rect class="slab-edge" x="0" y={-layout.heightMm} width={layout.widthMm} height={layout.heightMm}/>
      {#each layout.pieces as item (item.elementId)}<g role="button" tabindex="0" aria-pressed={chosen===item.elementId} aria-label={`${item.label}${item.inside?'':', passt nicht auf die Platte'}${item.overlaps.length?', überschneidet einen anderen Stein':''}`} class:chosen={chosen===item.elementId} class:wrong={!item.inside||item.overlaps.length>0} class:fixed={disabled||item.locked} transform={shift?.id===item.elementId?`translate(${shift.dx} ${-shift.dy})`:undefined} onpointerdown={event=>startPiece(event,item)} onkeydown={event=>keyPiece(event,item)}><path d={path(item)} fill-rule="evenodd"/>{#if item.box.x1-item.box.x0>layout.widthMm*.12}<text x={(item.box.x0+item.box.x1)/2} y={-(item.box.y0+item.box.y1)/2} font-size={Math.min(layout.widthMm*.02,(item.box.x1-item.box.x0)/Math.max(6,item.label.length)*1.5)}>{item.label}</text>{/if}</g>{/each}
    </svg></div>
  {:else}<div class="bench drop"><FileDrop big label="Foto der Platte auswählen" title="Platte fotografieren oder Foto auswählen" hint="Möglichst gerade von vorn, ganze Platte im Bild, ohne Blitz und Spiegelung." accept="image/jpeg,image/png,image/webp" busy={!!busy} {disabled} onfile={file=>void pick(file)}/></div>{/if}
{/snippet}
{#snippet foot()}{#if busy}<p role="status">{busy}</p>{:else if error}<p class="problem" role="alert">{error}</p>{:else if missing}<p>Es fehlt noch: {missing}.</p>{/if}
  {#if source}<button type="button" class="btn" disabled={!!busy} onclick={()=>source=null}>Zurück</button><button type="button" class="btn primary" disabled={!!busy||!valid||!(Number(width)>0)||!(Number(height)>0)} onclick={store}>Foto übernehmen</button>
  {:else if layout&&!changing}<button type="button" class="btn primary" onclick={onclose}>Fertig</button>
  {:else}<button type="button" class="btn" disabled={!!busy} onclick={()=>layout?changing=false:onclose()}>{layout?'Zurück':'Abbrechen'}</button>{/if}{/snippet}
<StageDialog id="slab-title" title={source?'Platte im Foto markieren':layout&&!changing?'Zuschnitt aus der Platte':'Eigenes Plattenfoto'} note={source?'Die vier Punkte auf die Ecken der Platte ziehen. Das Foto wird danach gerade gerechnet.':layout&&!changing?`${name}, ${size(layout.widthMm)} × ${size(layout.heightMm)} mm. Steine verschieben, bis die Aderung passt.`:`Zeigt ${name} in 3D, auf Fotos und im Kundenlink mit der echten Aderung Ihrer Platte.`} closeLabel="Plattenfoto schließen" locked={!!busy} size="wide" stage={picture} {foot} {onclose}>
  <div class="part-form">
  {#if source}<h3>Wie groß ist die Platte?</h3>
    <div class="pair"><label>Breite der Platte ({units.unit})<LengthInput value={width} placeholder="2800" onchange={event=>width=event.currentTarget.value}/></label><label>Höhe der Platte ({units.unit})<LengthInput value={height} placeholder="1600" onchange={event=>height=event.currentTarget.value}/></label></div>
    <p class="quiet">Gemessen zwischen den vier Punkten. Genauer geht es mit den Pfeiltasten auf einem Punkt.</p>
    {#if !valid}<p class="message stop" role="alert">Die vier Punkte müssen die Platte der Reihe nach umfassen.</p>{/if}
  {:else if layout&&!changing}
    <div class="chosen-piece" aria-live="polite">{#if piece}<h3>{piece.label}</h3>{#if piece.locked}<p class="quiet">Dieser Stein ist gesperrt.</p>{/if}{:else}<h3>{layout.pieces.length===1?'1 Stein':layout.pieces.length+' Steine'}</h3><p class="quiet">{layout.usedPercent} % der Platte genutzt.{disabled?'':' Stein antippen, dann drehen oder schieben.'}</p>{/if}</div>
    {#if !disabled}<div class="row"><button type="button" class="btn" disabled={!piece||piece.locked} onclick={()=>turn(90)}><Icon name="refresh" size={18}/>90° drehen</button><button type="button" class="btn" disabled={!piece||piece.locked} onclick={()=>turn(180)}>Auf den Kopf</button><button type="button" class="btn" disabled={!layout.pieces.some(item=>!item.automatic&&!item.locked)} onclick={arrange}>Automatisch anordnen</button></div>{/if}
    {#if outside.length}<p class="message warn">{outside.length===1?`„${outside[0]!.label}“ passt`:outside.length+' Steine passen'} nicht vollständig auf diese Platte.</p>{/if}{#if crossed.length&&crossed.some(item=>item.inside)}<p class="message warn">Rot markierte Steine überschneiden sich.</p>{/if}
    <p class="quiet">Die Anordnung bestimmt die Aderung in der Darstellung. Aufmaß, Sägeschnitt und Fehlstellen prüft die Werkstatt an der Platte.</p>
    {#if !disabled}<details class="more"><summary>Anderes Foto</summary><div><div class="row"><button type="button" class="btn" onclick={()=>{changing=true;error='';}}>Foto wechseln</button><button type="button" class="btn" onclick={()=>{onchange([{type:'set_slab_photo',materialSpecVersionId:materialId,photo:null}]);chosen='';}}>Foto entfernen</button></div></div></details>{/if}
  {:else}{#if ready.length}<h3>Fotos dieser Planung</h3><ul>{#each ready as image (image.id)}<li><button type="button" {disabled} onclick={()=>use(image.version_id,image.size.widthMm,image.size.heightMm)}><img src={slabPhotoUrl(image.version_id)} alt="" loading="lazy"/><span><strong>{image.size.stone}</strong><small>{size(Number(image.size.widthMm))} × {size(Number(image.size.heightMm))} mm</small></span></button></li>{/each}</ul>
    {:else}<h3>So geht es weiter</h3><ol><li>Foto der ganzen Platte auswählen.</li><li>Die vier Ecken der Platte markieren.</li><li>Breite und Höhe eintragen, fertig.</li></ol>{/if}
    {#if waiting}<p class="quiet" role="status">{waiting===1?'Ein Plattenfoto wird':waiting+' Plattenfotos werden'} noch geprüft.</p>{/if}<p class="quiet">Verwenden Sie eigene Fotos oder solche, deren Nutzung Ihnen der Lieferant erlaubt hat.</p>{/if}
  </div>
</StageDialog>
<style>
  .bench { display: grid; flex: 1; place-items: center; min-width: 0; min-height: 0; padding: 26px 30px; box-sizing: border-box; } .bench.drop { place-items: stretch; }
  .slab-photo { position: relative; max-width: 100%; touch-action: none; user-select: none; } .slab-photo canvas { display: block; max-width: 100%; max-height: calc(min(840px, 100dvh - 40px) - 232px); border-radius: 4px; box-shadow: var(--cast); } .slab-photo svg { position: absolute; inset: 0; width: 100%; height: 100%; } .slab-photo path { fill: rgb(12 20 16 / .5); } polygon { fill: none; stroke: #fff; stroke-width: 2; vector-effect: non-scaling-stroke; } polygon.invalid { stroke: #ff7a66; }
  .slab-corner { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; padding: 0; border: 0; border-radius: 50%; background: radial-gradient(circle, transparent 0 7px, #fff 7px 10px, #1d4636 10px 12px, transparent 12px); cursor: grab; touch-action: none; } .slab-corner:focus-visible { outline: 3px solid #fff; outline-offset: -6px; }
  .slab-plan { display: block; width: 100%; height: 100%; min-height: 0; touch-action: none; } .slab-edge { fill: none; stroke: color-mix(in srgb, var(--ink) 60%, transparent); stroke-width: 1; vector-effect: non-scaling-stroke; } g { cursor: grab; outline: none; } g.fixed { cursor: default; } g path { fill: rgb(255 255 255 / .16); stroke: #fff; stroke-width: 2; vector-effect: non-scaling-stroke; paint-order: stroke; filter: drop-shadow(0 0 3px rgb(0 0 0 / .6)); } g.chosen path, g:focus-visible path { fill: rgb(29 70 54 / .06); stroke: #7fe0b5; stroke-width: 3; } g.wrong path { stroke: #ff7a66; }
  text { fill: #fff; stroke: rgb(12 20 16 / .75); stroke-width: 3; paint-order: stroke; vector-effect: non-scaling-stroke; font-family: var(--font-body, inherit); font-weight: 600; text-anchor: middle; dominant-baseline: middle; pointer-events: none; user-select: none; }
  .problem { color: var(--danger) !important; } .chosen-piece { display: grid; gap: 4px; }
  ol { display: grid; gap: 8px; margin: 0; padding-left: 1.3em; } ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
  li button { display: flex; align-items: center; gap: 14px; width: 100%; padding: 8px; border: 0; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); color: var(--ink); font: inherit; text-align: left; cursor: pointer; } li button:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; } li button strong { font-weight: 600; } li img { width: 96px; height: 64px; object-fit: cover; border-radius: 6px; } small { display: block; color: var(--muted); font-size: var(--type-note); }
  @media (hover: hover) { li button:hover:enabled { background: var(--wash); } }
  @media (max-width: 860px) { .bench { padding: 12px 14px; } .slab-photo canvas { max-height: calc(max(210px, min(33dvh, 92vw)) - 28px); } }
</style>
