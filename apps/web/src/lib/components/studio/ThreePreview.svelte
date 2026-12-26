<script lang="ts">
  import { Canvas } from '@threlte/core';
  import type {Snippet} from 'svelte';
  import type { DesignSnapshot } from '@schubert/contracts';
  import Scene from './ThreeScene.svelte';
  import Icon from '../Icon.svelte';
  import{machiningDepth,measureValue}from'@schubert/geometry';
  import type{CameraAction,CameraCommand}from'./camera-navigation.ts';
  import {defaultSurrounding,surroundings,type Surrounding} from '#lib/studio3d/stage.ts';
  import {exportModel,modelFormats,saveFile,type ModelFormat} from '#lib/studio3d/exporters.ts';
  import type {SceneHandle} from '#lib/studio3d/photo.ts';
  import type {SlabPhoto} from '#lib/studio3d/stone-library.ts';
  import type {FlatPose,SceneInsets} from '#lib/studio3d/flight.ts';
  import {photoLights,type PhotoDirection} from '@schubert/contracts';
  import PhotoDialog,{type PhotoDirector} from './PhotoDialog.svelte';
  import {photoScene} from '#lib/client/photo-scene.ts';
  import {request} from '#lib/client/api.ts';
  import * as THREE from 'three';
  let { snapshot, children, showWalls=true, resetKey = 0,materials=[],assets=[],glyphs=[],navigationCommand=null,selectedIds=[],onzoomchange=()=>{},onselect=()=>{},name='Planung',slabPhoto=undefined,onkeepphoto=null,assistant=null,viewer=false,insets=null,entry=null,onentered=()=>{},onhandle=()=>{},onbar=()=>{},bare=false,tour=false,swaying=false }:{ /** Only the picture, for presenting. */bare?:boolean;tour?:boolean;swaying?:boolean; /** Strips of the picture that lie under tools and sheets. */insets?:SceneInsets|null;/** Where the plan was drawn just before. */entry?:FlatPose|null;onentered?:()=>void; /** Whether the assistant may set up photos; null hides the offer. */assistant?:{available:boolean}|null;/** Read-only presentation: no files, no internal notes. */viewer?:boolean;onhandle?:(handle:SceneHandle|null)=>void;/** Height of the row of tools with whatever is open below it. */onbar?:(height:number)=>void;name?:string;slabPhoto?:(material:any)=>SlabPhoto|null;onkeepphoto?:((image:Blob)=>Promise<void>)|null;selectedIds?:string[];snapshot:DesignSnapshot;children?:Snippet;showWalls?:boolean;resetKey?:number;materials?:any[];assets?:any[];glyphs?:any[];navigationCommand?:CameraCommand|null;onzoomchange?:(zoom:number)=>void;onselect?:(id:string)=>void }=$props();
  const director=$derived<PhotoDirector|null>(assistant?{available:assistant.available,ask:(wish,current,image,signal)=>request('/api/v1/ai/photo-direction',{wish,current,image,requestId:crypto.randomUUID(),scene:photoScene(snapshot,handle!.subject.box.getSize(new THREE.Vector3()),materials)},'POST',signal)}:null);
  let letteringRetryKey=$state(0),letteringStates:Record<string,'loading'|'ready'|'unavailable'>=$state({});
  function reportLettering(states:typeof letteringStates){letteringStates=states;}
  const inscriptions=$derived(snapshot.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition'));
  const pendingLettering=$derived(inscriptions.some(e=>!letteringStates[e.id]||letteringStates[e.id]==='loading'));
  const failedLettering=$derived(inscriptions.filter(e=>letteringStates[e.id]==='unavailable'));
  let cameraCommand:CameraCommand|null=$state(null),commandNumber=0;
  $effect(()=>{cameraCommand=navigationCommand;});
  let standing=$state(false);
  function navigate(action:CameraAction){standing=action==='inside'||(standing&&!['overview','front','side','top'].includes(action));cameraCommand={id:++commandNumber,action};}
  /** Visitors enter a room at eye height instead of looking at it from above. */
  async function enter(value:SceneHandle){await value.ready();if(handle===value)navigate('inside');}
  let toolsOpen=$state<''|'light'|'camera'|'export'>(''),captureNote=$state(''),chosenSurrounding=$state<Surrounding|null>(null),furnish=$state(true),handle:SceneHandle|null=$state.raw(null),photoOpen=$state(false),exporting=$state<ModelFormat|''>(''),barHeight=$state(0);
  $effect(()=>{onbar(barHeight);});
  /** Work happens in the even light of the workshop; every other light is a mood for talking with customers. */
  type SceneLight='workshop'|PhotoDirection['light'];
  let chosenLight=$state<SceneLight>('workshop');
  const cameraOpen=$derived(toolsOpen==='camera'),surrounding=$derived(viewer?chosenSurrounding??defaultSurrounding(snapshot.kind):chosenLight==='workshop'?'studio':defaultSurrounding(snapshot.kind));
  const lights:{key:SceneLight;label:string;hint:string}[]=[{key:'workshop',label:'Werkstatt',hint:'Ruhiges Licht von links oben, gut zum Beurteilen des Steins'},...photoLights],light=$derived(viewer||chosenLight==='workshop'?'day':chosenLight);
  async function saveModel(format:ModelFormat){
    if(!handle)return;exporting=format;captureNote='';
    try{await handle.ready();const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());saveFile(await exportModel(handle.root,format),`${name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-')||'Planung'}-${day}.${format}`);captureNote=`${format.toUpperCase()}-Datei gespeichert. Sie zeigt einen Entwurf, keine Fertigungsfreigabe.`;}
    catch(cause){captureNote=cause instanceof Error&&/Planung/.test(cause.message)?cause.message:'Die Datei konnte nicht erstellt werden. Bitte erneut versuchen.';}finally{exporting='';}
  }
  const unresolved=$derived(snapshot.elements.filter(e=>e.phase!=='demolition'&&(
    e.kind==='machining'&&machiningDepth(snapshot,e)===null||
    e.kind==='opening'&&[e.offsetAlongWallMeasureId,e.widthMeasureId,e.heightMeasureId,e.sillHeightMeasureId,...(e.openingType==='recess'?[e.recessDepthMeasureId??null]:[])].some(id=>measureValue(snapshot,id)===null)||
    (e.kind==='wall'||e.kind==='surface')&&e.layers.some(l=>measureValue(snapshot,l.thicknessMeasureId)===null)||
    e.kind==='room'&&(measureValue(snapshot,e.finishedFloorLevelMeasureId)===null||e.floorLayers.some(l=>measureValue(snapshot,l.thicknessMeasureId)===null))
  )).map(e=>e.label));
</script>
{#snippet sceneOptions()}<label class="three-surrounding"><span>Umgebung</span><select value={surrounding} onchange={event=>chosenSurrounding=event.currentTarget.value as Surrounding}>{#each surroundings as item}<option value={item.key}>{item.label}</option>{/each}</select></label>{#if surrounding!=='studio'}<label class="three-furnish" title="Bepflanzung und Dekoration gehören nicht zur Planung und erscheinen in keiner Liste."><input type="checkbox" bind:checked={furnish}/>Ausstattung</label>{/if}{/snippet}
<div class="three-stage" class:viewer role="group" aria-label="Interaktive dreidimensionale Planvorschau">
  <div class="three-canvas"><svelte:boundary>
    <Canvas renderMode="on-demand" shadows={true} dpr={Math.min(globalThis.devicePixelRatio||1,2)}><Scene {materials} {snapshot} {showWalls} {resetKey} {assets} {glyphs} {cameraCommand} {onzoomchange} {onselect} {selectedIds} onletteringstate={reportLettering} {letteringRetryKey} {surrounding} {light} {furnish} {slabPhoto} {insets} {entry} {onentered} {tour} {swaying} onscene={value=>{handle=value;onhandle(value);if(value&&viewer&&snapshot.kind==='room_plan')void enter(value);}}/></Canvas>
    {#if inscriptions.length&&!bare&&!(viewer&&failedLettering.length)}<div class="lettering-status" class:quiet={!pendingLettering&&!failedLettering.length} class:failed={failedLettering.length>0} role="status"><span>{pendingLettering?'Schrift wird geladen …':failedLettering.length?`${failedLettering.length} ${failedLettering.length===1?'Inschrift':'Inschriften'} nicht darstellbar`:`${inscriptions.length} ${inscriptions.length===1?'Inschrift':'Inschriften'} dargestellt`}</span>{#if failedLettering.length}<button type="button" onclick={()=>letteringRetryKey++}>Erneut laden</button><small>Die Inschrift bleibt gespeichert. Entwurfsschrift oder benötigte Originaldateien prüfen.</small>{/if}</div>{/if}
    {#snippet failed(_error,reset)}<div class="three-error"><strong>3D ist auf diesem Gerät nicht verfügbar.</strong><p>Die maßhaltigen 2D-Ansichten und alle Eingabefelder bleiben nutzbar.</p><button class="btn" onclick={reset}>Erneut versuchen</button></div>{/snippet}
  </svelte:boundary>{@render children?.()}</div>
  {#if !bare}<div class="three-bar"><div class="three-footer" bind:offsetHeight={barHeight}>
  <div class="three-actions">
    {#if !viewer}<button type="button" class="light-toggle" aria-label={`Licht: ${lights.find(item=>item.key===chosenLight)!.label}`} aria-expanded={toolsOpen==='light'} aria-controls="studio-light-tools" onclick={()=>toolsOpen=toolsOpen==='light'?'':'light'}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.7"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18"/></svg><span class="long">Licht:&nbsp;</span>{lights.find(item=>item.key===chosenLight)!.label}</button>{/if}
    <button type="button" class="camera-toggle" aria-expanded={cameraOpen} aria-controls="studio-camera-tools" onclick={()=>toolsOpen=cameraOpen?'':'camera'}><Icon name="box" size={16}/><span class="long">Kamera bewegen</span><span class="short">Ansicht</span><span class="tiny">Mehr</span></button>
    {#if inscriptions.length}<button type="button" class="roomy" aria-label="Schriftseite anzeigen" onclick={()=>navigate('inscription')}>Schriftseite<span class="long">&nbsp;anzeigen</span></button>{/if}
    {#if snapshot.kind==='room_plan'}<button type="button" class="roomy" aria-label={standing?'Ganzen Raum zeigen':'Im Raum stehen'} onclick={()=>navigate(standing?'overview':'inside')}>{standing?'Ganzen':'Im'}&nbsp;Raum<span class="long">&nbsp;{standing?'zeigen':'stehen'}</span></button>{/if}
    {#if viewer}<span class="scene-options in-row">{@render sceneOptions()}</span>{/if}
    <button type="button" class="three-save" aria-label="Foto erstellen" onclick={()=>{captureNote='';photoOpen=true;}} disabled={!handle}><Icon name="camera" size={16}/>Foto<span class="long">&nbsp;erstellen</span></button>
    {#if !viewer}<button type="button" class="roomy" aria-expanded={toolsOpen==='export'} aria-controls="studio-model-files" onclick={()=>toolsOpen=toolsOpen==='export'?'':'export'} disabled={!handle}><Icon name="download" size={16}/>3D-Datei</button>{/if}
    {#if captureNote}<p class="three-caption" role="status">{captureNote}</p>{/if}
  </div>
  {#if toolsOpen==='light'}<div id="studio-light-tools" class="light-tools"><div class="lights" role="radiogroup" aria-label="Licht">{#each lights as item (item.key)}<button type="button" role="radio" aria-checked={chosenLight===item.key} title={item.hint} onclick={()=>chosenLight=item.key}>{item.label}</button>{/each}</div>{#if chosenLight!=='workshop'}<label class="three-furnish" title="Bepflanzung und Dekoration gehören nicht zur Planung und erscheinen in keiner Liste."><input type="checkbox" bind:checked={furnish}/>Ausstattung</label>{/if}<p>{chosenLight==='workshop'?'':'Stimmungsbild, keine Sonnenberechnung. '}Steinfarben sind Richtwerte, Produkte ohne Modell erscheinen als Hülle.</p></div>{/if}
  {#if cameraOpen}<div id="studio-camera-tools" class="camera-tools" role="group" aria-label="3D-Kamera ohne Ziehen bedienen">
    {#if viewer}<div class="scene-options in-panel">{@render sceneOptions()}</div>{/if}
    <div class="arrows" role="group" aria-label="Drehen"><span>Drehen</span><button aria-label="Kamera nach links drehen" onclick={()=>navigate('left')}><Icon name="rotate-ccw" size={17}/></button><button aria-label="Kamera nach rechts drehen" onclick={()=>navigate('right')}><Icon name="refresh" size={17}/></button><button aria-label="Kamera nach oben drehen" onclick={()=>navigate('up')}><Icon name="arrow-up" size={17}/></button><button aria-label="Kamera nach unten drehen" onclick={()=>navigate('down')}><Icon name="arrow-down" size={17}/></button></div>
    <div class="arrows" role="group" aria-label="Verschieben"><span>Verschieben</span><button aria-label="Kamera nach links verschieben" onclick={()=>navigate('pan_left')}><Icon name="back" size={17}/></button><button aria-label="Kamera nach rechts verschieben" onclick={()=>navigate('pan_right')}><Icon name="chevron" size={16}/></button><button aria-label="Kamera nach oben verschieben" onclick={()=>navigate('pan_up')}><Icon name="arrow-up" size={17}/></button><button aria-label="Kamera nach unten verschieben" onclick={()=>navigate('pan_down')}><Icon name="arrow-down" size={17}/></button></div>
    <div class="views" role="group" aria-label="Blickrichtung"><span>Blickrichtung</span><button onclick={()=>navigate('front')}>Vorn</button><button onclick={()=>navigate('side')}>Seitlich</button><button aria-label="Von oben" onclick={()=>navigate('top')}><span class="wide">Von oben</span><span class="tiny">Oben</span></button></div>
    {#if !viewer}<div class="extras">{#if inscriptions.length}<button type="button" aria-label="Schriftseite" onclick={()=>navigate('inscription')}>Schrift</button>{/if}{#if snapshot.kind==='room_plan'}<button type="button" aria-label={standing?'Überblick: ganzer Raum':'Im Raum stehen'} onclick={()=>navigate(standing?'overview':'inside')}>{standing?'Überblick':'Im Raum'}</button>{/if}<button type="button" aria-controls="studio-model-files" onclick={()=>toolsOpen='export'} disabled={!handle}>3D-Datei</button></div>{/if}
  </div>{/if}
  {#if toolsOpen==='export'}<div id="studio-model-files" class="model-files" role="group" aria-label="3D-Datei speichern">{#each modelFormats as item}<button type="button" onclick={()=>saveModel(item.key)} disabled={!!exporting}><strong>{exporting===item.key?'Wird erstellt …':item.label}</strong><span>{item.hint}</span></button>{/each}</div>{/if}
  {#if unresolved.length&&!viewer}<p class="three-unresolved" role="status">Geometrieangaben offen: {unresolved.join(', ')}. Unbekannte Tiefen, Öffnungen und nachfolgende Schichtlagen werden nicht ergänzt.</p>{/if}
  </div></div>{/if}
</div>
{#if photoOpen&&handle}<PhotoDialog scene={handle} {name} onkeep={onkeepphoto} director={viewer?null:director} onclose={()=>photoOpen=false}/>{/if}
<style>
  /* The physical scene stays neutral; the row of tools follows the personal theme. */
  .three-stage { container-type: inline-size; display: flex; flex-direction: column; flex: 1; min-height: 0; width: 100%; height: 100%; background: #f0f0f4; }
  .three-canvas { position: relative; flex: 1; min-height: 0; overflow: hidden; }
  /* The room for the row is what an open panel leaves free, so the row measures itself against this and not against the whole stage. */
  .three-bar { container-type: inline-size; display: flex; flex-direction: column; flex: none; min-width: 0; max-height: 45%; }
  .three-footer { min-height: 0; overflow: auto; border-top: 1px solid var(--line); background: var(--paper); color: var(--ink); font-size: var(--type-note); overscroll-behavior: contain; }
  /* In the studio the tools of the suite's plan lie below; the scene's own row stands in the upper left corner. */
  .three-stage:not(.viewer) { position: relative; }
  .three-stage:not(.viewer) .three-bar { position: absolute; top: 6px; left: calc(var(--free-left, 0px) + 12px); right: calc(var(--free-right, 0px) + 12px); z-index: 2; align-items: flex-start; max-height: calc(100% - 120px); pointer-events: none; }
  .three-stage:not(.viewer) .three-footer { max-width: 100%; pointer-events: auto; border: 0; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--contact); }
  .three-actions { display: flex; align-items: center; gap: 2px; min-width: 0; padding: 3px 10px; }
  .three-actions button, .camera-tools button { display: inline-flex; align-items: center; justify-content: center; flex: none; gap: 0; box-sizing: border-box; min-width: 38px; min-height: 38px; padding: 6px 10px; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink); font: inherit; font-size: var(--type-note); font-weight: 500; line-height: 1.3; white-space: nowrap; cursor: pointer; }
  .three-actions button > :global(svg) { margin-right: 7px; }
  .three-actions button[aria-expanded=true] { background: var(--accent-wash); color: var(--forest); }
  .three-actions button:hover, .camera-tools button:hover { background: var(--wash); }
  .three-actions button:focus-visible, .camera-tools button:focus-visible, .lettering-status button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .three-caption { flex: 1; min-width: 0; margin: 0 6px 0 10px; overflow: hidden; color: var(--muted); font-size: var(--type-note); line-height: 1.4; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
  .camera-tools { display: flex; flex-wrap: wrap; gap: 4px 22px; padding: 4px 14px 6px; border-top: 1px solid var(--line-soft, var(--line)); }
  .camera-tools > div { display: flex; align-items: center; gap: 2px; }
  .camera-tools > .in-panel, .camera-tools > .extras, .tiny { display: none; }
  .camera-tools :is(div, label) > span { margin-right: 6px; color: var(--muted); }
  .camera-tools button { border: 1px solid var(--line); }
  .three-surrounding { display: inline-flex; align-items: center; flex: none; gap: 6px; padding-left: 10px; font-size: var(--type-note); font-weight: 500; }
  .three-surrounding select { min-height: 34px; max-width: 190px; padding: 4px 8px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: inherit; font-size: var(--type-note); }
  .short { display: none; }
  .light-toggle svg { width: 18px; height: 18px; margin-right: 7px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; }
  .light-tools { padding: 6px 10px 10px; border-top: 1px solid var(--line-soft); }
  .lights { display: flex; flex-wrap: wrap; gap: 2px; }
  .light-tools button { min-height: 44px; padding: 6px 12px; border-radius: var(--radius-control); color: var(--ink); font-size: 1rem; font-weight: 500; }
  .light-tools button[aria-checked=true] { background: var(--well); font-weight: 600; }
  .light-tools button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .light-tools p { max-width: 62ch; margin: 6px 12px 0; color: var(--muted); font-size: var(--type-note); line-height: 1.45; }
  .light-tools .three-furnish { min-height: 44px; margin-left: 4px; font-size: 1rem; }
  @media (hover: hover) { .light-tools button:hover:not([aria-checked=true]) { background: var(--wash); } }
  .scene-options { flex: none; } span.scene-options { display: inline-flex; align-items: center; }
  .three-furnish { display: inline-flex; align-items: center; flex: none; gap: 6px; min-height: 38px; padding: 0 8px; font-size: var(--type-note); font-weight: 500; cursor: pointer; } .three-furnish input { width: 17px; height: 17px; accent-color: var(--forest); }
  .model-files { display: grid; grid-template-columns: repeat(auto-fit,minmax(210px,1fr)); gap: 8px; padding: 8px 14px 12px; border-top: 1px solid var(--line-soft, var(--line)); }
  .model-files button { display: grid; gap: 2px; padding: 9px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: inherit; font-size: var(--type-note); line-height: 1.4; text-align: left; cursor: pointer; }
  .model-files button:hover { background: var(--wash); } .model-files button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; } .model-files span { color: var(--muted); }
  .three-unresolved { margin: 0; padding: 7px 16px; background: var(--warning-wash); color: var(--warning); font-size: var(--type-note); line-height: 1.5; }
  .three-error { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; padding: 32px; color: #202522; text-align: center; }
  .three-error p { max-width: 380px; line-height: 1.6; }
  .lettering-status { position: absolute; bottom: 12px; left: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; max-width: calc(100% - 24px); padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font-size: var(--type-note); }
  /* In the studio the tools and the name of the stone lie at the lower edge; the message with its button stands above both. */
  .three-stage:not(.viewer) .lettering-status { bottom: calc(var(--dock, 84px) + 62px); left: calc(var(--free-left, 0px) + 12px); z-index: 2; max-width: min(560px, calc(100% - 24px - var(--free-left, 0px) - var(--free-right, 0px))); box-shadow: var(--contact); }
  /* Everything is drawn: nothing to act on, so only assistive technology hears about it. */
  .lettering-status.quiet { width: 1px; height: 1px; padding: 0; overflow: hidden; border: 0; clip-path: inset(50%); white-space: nowrap; }
  .lettering-status.failed { border-color: var(--warning); background: var(--warning-wash); }
  .lettering-status button { min-height: 44px; padding: 5px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--forest); font: inherit; font-weight: 600; cursor: pointer; }
  .lettering-status small { flex-basis: 100%; font-size: var(--type-note); line-height: 1.5; }
  /* The row follows the width left beside an open panel: first shorter words, then the scene settings move into the panel. */
  @container (max-width: 960px) {
    .long { display: none; } .short { display: inline; }
    .three-surrounding span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .three-caption:not([role=status]) { display: none; }
  }
  @container (max-width: 660px) { span.scene-options.in-row { display: none; } .camera-tools > .in-panel { display: flex; } }
  @media (max-width: 760px) {
    .viewer .scene-options { display: none !important; }
    .three-stage:not(.viewer) .lettering-status { bottom: 56px; left: 6px; max-width: calc(100% - 12px); }
    .three-actions { padding: 2px 6px; }
    /* One line beside the plan: light, photo and „Mehr“ with everything else. */
    .three-stage:not(.viewer) :is(.roomy, .short) { display: none; } .three-stage:not(.viewer) .tiny { display: inline; }
    .three-stage:not(.viewer) .camera-toggle { order: 2; } .three-stage:not(.viewer) .camera-toggle > :global(svg) { display: none; }
    .three-surrounding select { min-height: 44px; max-width: 150px; }
    .three-actions button, .camera-tools button { min-height: 44px; min-width: 44px; padding-inline: 8px; }
    /* „Mehr“ in two lines: the arrows side by side, each under its word, then the directions and everything else. */
    .camera-tools { gap: 8px 10px; padding: 6px 8px 8px; } .camera-tools > .extras { display: flex; }
    .camera-tools > .arrows { flex: 1 1 40%; flex-wrap: wrap; } .arrows > span { flex: 0 0 100%; margin: 0; font-size: var(--type-note); line-height: 20px; } .camera-tools > .arrows button { flex: 1 1 0; min-width: 0; padding-inline: 0; }
    .camera-tools > :is(.views, .extras) { flex: 1 1 auto; gap: 4px; } .views > span, .wide { display: none; } .views .tiny { display: inline; } .camera-tools > :is(.views, .extras) button { flex: 1 1 auto; padding-inline: 5px; }
  }
  @media (pointer: coarse) { .three-actions button, .camera-tools button { min-height: 44px; min-width: 44px; } }
</style>
