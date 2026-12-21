<script lang="ts">
  import { Canvas } from '@threlte/core';
  import type {Snippet} from 'svelte';
  import type { DesignSnapshot } from '@schubert/contracts';
  import Scene from './ThreeScene.svelte';
  import Icon from '../Icon.svelte';
  import{machiningDepth,measureValue}from'@schubert/geometry';
  import type{CameraAction,CameraCommand}from'./camera-navigation.ts';
  let { snapshot, children, showWalls=true, resetKey = 0,materials=[],assets=[],glyphs=[],navigationCommand=null,selectedIds=[],onzoomchange=()=>{},onselect=()=>{} }:{ selectedIds?:string[];snapshot:DesignSnapshot;children?:Snippet;showWalls?:boolean;resetKey?:number;materials?:any[];assets?:any[];glyphs?:any[];navigationCommand?:CameraCommand|null;onzoomchange?:(zoom:number)=>void;onselect?:(id:string)=>void }=$props();
  let letteringRetryKey=$state(0),letteringStates:Record<string,'loading'|'ready'|'unavailable'>=$state({});
  function reportLettering(states:typeof letteringStates){letteringStates=states;}
  const inscriptions=$derived(snapshot.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition'));
  const pendingLettering=$derived(inscriptions.some(e=>!letteringStates[e.id]||letteringStates[e.id]==='loading'));
  const failedLettering=$derived(inscriptions.filter(e=>letteringStates[e.id]==='unavailable'));
  let cameraCommand:CameraCommand|null=$state(null),commandNumber=0;
  $effect(()=>{cameraCommand=navigationCommand;});
  function navigate(action:CameraAction){cameraCommand={id:++commandNumber,action};}
  let cameraOpen=$state(false),captureKey=$state(0),captureNote=$state('');
  function saveImage(image:Blob|null){
    if(!image){captureNote='Das Bild konnte nicht erstellt werden. Bitte erneut versuchen.';return;}
    const url=URL.createObjectURL(image),link=document.createElement('a'),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
    link.href=url;link.download=`Schubert-3D-Ansicht-${day}.png`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    captureNote='Bild gespeichert. Es zeigt einen Entwurf, keine verbindliche Darstellung.';
  }
  const unresolved=$derived(snapshot.elements.filter(e=>e.phase!=='demolition'&&(
    e.kind==='machining'&&machiningDepth(snapshot,e)===null||
    e.kind==='opening'&&[e.offsetAlongWallMeasureId,e.widthMeasureId,e.heightMeasureId,e.sillHeightMeasureId,...(e.openingType==='recess'?[e.recessDepthMeasureId??null]:[])].some(id=>measureValue(snapshot,id)===null)||
    (e.kind==='wall'||e.kind==='surface')&&e.layers.some(l=>measureValue(snapshot,l.thicknessMeasureId)===null)||
    e.kind==='room'&&(measureValue(snapshot,e.finishedFloorLevelMeasureId)===null||e.floorLayers.some(l=>measureValue(snapshot,l.thicknessMeasureId)===null))
  )).map(e=>e.label));
</script>
<div class="three-stage" aria-label="Interaktive dreidimensionale Planvorschau">
  <div class="three-canvas"><svelte:boundary>
    <Canvas renderMode="on-demand" shadows={true} dpr={Math.min(globalThis.devicePixelRatio||1,2)}><Scene {materials} {snapshot} {showWalls} {resetKey} {assets} {glyphs} {cameraCommand} {onzoomchange} {onselect} {selectedIds} onletteringstate={reportLettering} {letteringRetryKey} {captureKey} oncapture={saveImage}/></Canvas>
    {#if inscriptions.length}<div class="lettering-status" class:quiet={!pendingLettering&&!failedLettering.length} class:failed={failedLettering.length>0} role="status"><span>{pendingLettering?'Schrift wird geladen …':failedLettering.length?`${failedLettering.length} ${failedLettering.length===1?'Inschrift':'Inschriften'} nicht darstellbar`:`${inscriptions.length} ${inscriptions.length===1?'Inschrift':'Inschriften'} dargestellt`}</span>{#if failedLettering.length}<button type="button" onclick={()=>letteringRetryKey++}>Erneut laden</button><small>Die Inschrift bleibt gespeichert. Entwurfsschrift oder benötigte Originaldateien prüfen.</small>{/if}</div>{/if}
    {#snippet failed(_error,reset)}<div class="three-error"><strong>3D ist auf diesem Gerät nicht verfügbar.</strong><p>Die maßhaltigen 2D-Ansichten und alle Eingabefelder bleiben nutzbar.</p><button class="btn" onclick={reset}>Erneut versuchen</button></div>{/snippet}
  </svelte:boundary>{@render children?.()}</div>
  <div class="three-footer">
  <div class="three-actions">
    <button type="button" class="camera-toggle" aria-expanded={cameraOpen} aria-controls="studio-camera-tools" onclick={()=>cameraOpen=!cameraOpen}><Icon name="box" size={16}/>Kamera bewegen</button>
    {#if inscriptions.length}<button type="button" onclick={()=>navigate('inscription')}>Schriftseite anzeigen</button>{/if}
    <button type="button" class="three-save" onclick={()=>{captureNote='';captureKey++;}}><Icon name="image" size={16}/>Bild speichern</button>
    {#if captureNote}<p class="three-caption" role="status">{captureNote}</p>{:else}<p class="three-caption" title="Steinfarben sind Richtwerte, kein Foto der Platte. Produkte ohne freigegebenes Modell erscheinen als Hülle.">Entwurfsansicht: Steinfarben sind Richtwerte, Produkte ohne Modell erscheinen als Hülle.</p>{/if}
  </div>
  {#if cameraOpen}<div id="studio-camera-tools" class="camera-tools" role="group" aria-label="3D-Kamera ohne Ziehen bedienen">
    <div role="group" aria-label="Drehen"><span>Drehen</span><button aria-label="Kamera nach links drehen" onclick={()=>navigate('left')}><Icon name="rotate-ccw" size={17}/></button><button aria-label="Kamera nach rechts drehen" onclick={()=>navigate('right')}><Icon name="refresh" size={17}/></button><button aria-label="Kamera nach oben drehen" onclick={()=>navigate('up')}><Icon name="arrow-up" size={17}/></button><button aria-label="Kamera nach unten drehen" onclick={()=>navigate('down')}><Icon name="arrow-down" size={17}/></button></div>
    <div role="group" aria-label="Verschieben"><span>Verschieben</span><button aria-label="Kamera nach links verschieben" onclick={()=>navigate('pan_left')}><Icon name="back" size={17}/></button><button aria-label="Kamera nach rechts verschieben" onclick={()=>navigate('pan_right')}><Icon name="arrow" size={17}/></button><button aria-label="Kamera nach oben verschieben" onclick={()=>navigate('pan_up')}><Icon name="arrow-up" size={17}/></button><button aria-label="Kamera nach unten verschieben" onclick={()=>navigate('pan_down')}><Icon name="arrow-down" size={17}/></button></div>
    <div role="group" aria-label="Blickrichtung"><span>Blickrichtung</span><button onclick={()=>navigate('front')}>Vorn</button><button onclick={()=>navigate('side')}>Seitlich</button><button onclick={()=>navigate('top')}>Oben</button></div>
  </div>{/if}
  {#if unresolved.length}<p class="three-unresolved" role="status">Geometrieangaben offen: {unresolved.join(', ')}. Unbekannte Tiefen, Öffnungen und nachfolgende Schichtlagen werden nicht ergänzt.</p>{/if}
  </div>
</div>
<style>
  /* The physical scene stays neutral; the row of tools follows the personal theme. */
  .three-stage { display: flex; flex-direction: column; flex: 1; min-height: 0; width: 100%; height: 100%; background: #eceeec; }
  .three-canvas { position: relative; flex: 1; min-height: 0; overflow: hidden; }
  .three-footer { flex: none; max-height: 45%; overflow: auto; border-top: 1px solid var(--line); background: var(--paper); color: var(--ink); font-size: 14px; overscroll-behavior: contain; }
  .three-actions { display: flex; align-items: center; gap: 2px; min-width: 0; padding: 3px 10px; }
  .three-actions button, .camera-tools button { display: inline-flex; align-items: center; justify-content: center; flex: none; gap: 7px; box-sizing: border-box; min-width: 38px; min-height: 38px; padding: 6px 10px; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink); font: inherit; font-size: 14px; font-weight: 500; line-height: 1.3; white-space: nowrap; cursor: pointer; }
  .three-actions .camera-toggle[aria-expanded=true] { background: var(--accent-wash); color: var(--forest); }
  .three-actions button:hover, .camera-tools button:hover { background: var(--wash); }
  .three-actions button:focus-visible, .camera-tools button:focus-visible, .lettering-status button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .three-caption { flex: 1; min-width: 0; margin: 0 6px 0 10px; overflow: hidden; color: var(--muted); font-size: 14px; line-height: 1.4; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
  .camera-tools { display: flex; flex-wrap: wrap; gap: 4px 22px; padding: 4px 14px 6px; border-top: 1px solid var(--line-soft, var(--line)); }
  .camera-tools > div { display: flex; align-items: center; gap: 2px; }
  .camera-tools span { margin-right: 6px; color: var(--muted); }
  .camera-tools button { border: 1px solid var(--line); }
  .three-unresolved { margin: 0; padding: 7px 16px; background: var(--warning-wash); color: var(--warning); font-size: 14px; line-height: 1.5; }
  .three-error { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; padding: 32px; color: #202522; text-align: center; }
  .three-error p { max-width: 380px; line-height: 1.6; }
  .lettering-status { position: absolute; bottom: 12px; left: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; max-width: calc(100% - 24px); padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font-size: 14px; }
  /* Everything is drawn: nothing to act on, so only assistive technology hears about it. */
  .lettering-status.quiet { width: 1px; height: 1px; padding: 0; overflow: hidden; border: 0; clip-path: inset(50%); white-space: nowrap; }
  .lettering-status.failed { border-color: var(--warning); background: var(--warning-wash); }
  .lettering-status button { min-height: 36px; padding: 5px 10px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--forest); font: inherit; font-weight: 600; cursor: pointer; }
  .lettering-status small { flex-basis: 100%; font-size: 14px; line-height: 1.5; }
  @media (max-width: 760px) {
    .three-actions { padding: 2px 6px; overflow-x: auto; scrollbar-width: none; }
    .three-actions button, .camera-tools button { min-height: 44px; min-width: 44px; padding-inline: 8px; }
    .three-caption:not([role=status]) { display: none; }
    .camera-tools { flex-wrap: nowrap; gap: 16px; overflow-x: auto; padding: 4px 8px 6px; scroll-snap-type: x proximity; }
    .camera-tools > div { flex: none; scroll-snap-align: start; }
  }
  @media (pointer: coarse) { .three-actions button, .camera-tools button { min-height: 44px; min-width: 44px; } }
</style>
