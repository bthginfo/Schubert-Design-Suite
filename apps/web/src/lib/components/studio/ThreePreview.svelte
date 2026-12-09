<script lang="ts">
  import { Canvas } from '@threlte/core';
  import type {Snippet} from 'svelte';
  import type { DesignSnapshot } from '@schubert/contracts';
  import Scene from './ThreeScene.svelte';
  import Icon from '../Icon.svelte';
  import{machiningDepth,measureValue}from'@schubert/geometry';
  import type{CameraAction,CameraCommand}from'./camera-navigation.ts';
  let { snapshot, children, showWalls=true, resetKey = 0,materials=[],assets=[],glyphs=[],navigationCommand=null,onzoomchange=()=>{},onselect=()=>{} }:{ snapshot:DesignSnapshot;children?:Snippet;showWalls?:boolean;resetKey?:number;materials?:any[];assets?:any[];glyphs?:any[];navigationCommand?:CameraCommand|null;onzoomchange?:(zoom:number)=>void;onselect?:(id:string)=>void }=$props();
  let letteringRetryKey=$state(0),letteringStates:Record<string,'loading'|'ready'|'unavailable'>=$state({});
  function reportLettering(states:typeof letteringStates){letteringStates=states;}
  const inscriptions=$derived(snapshot.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition'));
  const pendingLettering=$derived(inscriptions.some(e=>!letteringStates[e.id]||letteringStates[e.id]==='loading'));
  const failedLettering=$derived(inscriptions.filter(e=>letteringStates[e.id]==='unavailable'));
  let cameraCommand:CameraCommand|null=$state(null),commandNumber=0;
  $effect(()=>{cameraCommand=navigationCommand;});
  function navigate(action:CameraAction){cameraCommand={id:++commandNumber,action};}
  let captureKey=$state(0),captureNote=$state('');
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
    <Canvas renderMode="on-demand" shadows={true} dpr={Math.min(globalThis.devicePixelRatio||1,2)}><Scene {materials} {snapshot} {showWalls} {resetKey} {assets} {glyphs} {cameraCommand} {onzoomchange} {onselect} onletteringstate={reportLettering} {letteringRetryKey} {captureKey} oncapture={saveImage}/></Canvas>
    {#if inscriptions.length}<div class="lettering-status" class:failed={failedLettering.length>0} role="status"><span>{pendingLettering?'Schrift wird geladen …':failedLettering.length?`${failedLettering.length} ${failedLettering.length===1?'Inschrift':'Inschriften'} nicht darstellbar`:`${inscriptions.length} ${inscriptions.length===1?'Inschrift':'Inschriften'} dargestellt`}</span><button type="button" onclick={()=>navigate('inscription')}>Schriftseite anzeigen</button>{#if failedLettering.length}<button type="button" onclick={()=>letteringRetryKey++}>Erneut laden</button><small>Die Inschrift bleibt gespeichert. Entwurfsschrift oder benötigte Originaldateien prüfen.</small>{/if}</div>{/if}
    {#snippet failed(_error,reset)}<div class="three-error"><strong>3D ist auf diesem Gerät nicht verfügbar.</strong><p>Die maßhaltigen 2D-Ansichten und alle Eingabefelder bleiben nutzbar.</p><button class="btn" onclick={reset}>Erneut versuchen</button></div>{/snippet}
  </svelte:boundary>{@render children?.()}</div>
  <div class="three-footer">
  <details class="camera-disclosure"><summary>Kamera bewegen <span>Drehen, verschieben & Blickrichtung</span></summary><div class="camera-tools" aria-label="3D-Kamera ohne Ziehen bedienen">
    <div><span>Drehen</span><button aria-label="Kamera nach links drehen" onclick={()=>navigate('left')}><Icon name="rotate-ccw" size={17}/></button><button aria-label="Kamera nach rechts drehen" onclick={()=>navigate('right')}><Icon name="refresh" size={17}/></button><button aria-label="Kamera nach oben drehen" onclick={()=>navigate('up')}><Icon name="arrow-up" size={17}/></button><button aria-label="Kamera nach unten drehen" onclick={()=>navigate('down')}><Icon name="arrow-down" size={17}/></button></div>
    <div><span>Verschieben</span><button aria-label="Kamera nach links verschieben" onclick={()=>navigate('pan_left')}><Icon name="back" size={17}/></button><button aria-label="Kamera nach rechts verschieben" onclick={()=>navigate('pan_right')}><Icon name="arrow" size={17}/></button><button aria-label="Kamera nach oben verschieben" onclick={()=>navigate('pan_up')}><Icon name="arrow-up" size={17}/></button><button aria-label="Kamera nach unten verschieben" onclick={()=>navigate('pan_down')}><Icon name="arrow-down" size={17}/></button></div>
    <div><span>Blickrichtung</span><button onclick={()=>navigate('front')}>Vorn</button><button onclick={()=>navigate('side')}>Seitlich</button><button onclick={()=>navigate('top')}>Oben</button></div>
  </div></details>
  <div class="three-actions"><button type="button" class="three-save" onclick={()=>{captureNote='';captureKey++;}}><Icon name="image" size={16}/>Bild speichern</button>{#if captureNote}<span role="status">{captureNote}</span>{:else}<p class="three-caption">Ziehen: drehen · Mausrad: zoomen. Steinfarben sind Richtwerte, kein Foto der Platte; Produkte ohne freigegebenes Modell erscheinen als Hülle.</p>{/if}</div>
  {#if unresolved.length}<p class="three-unresolved" role="status">Geometrieangaben offen: {unresolved.join(', ')}. Unbekannte Tiefen, Öffnungen und nachfolgende Schichtlagen werden nicht ergänzt.</p>{/if}
  </div>
</div>
<style>
  .three-stage{display:flex;flex-direction:column;flex:1;min-height:0;width:100%;height:100%;background:#f4f4ef}
  .three-canvas{position:relative;flex:1;min-height:220px;overflow:hidden}
  .three-footer{flex:none;background:var(--paper);border-top:1px solid var(--line)}
  .camera-disclosure>summary{min-height:44px;box-sizing:border-box;padding:12px 16px;font-size:13px;font-weight:600;color:var(--ink);cursor:pointer}
  .camera-disclosure>summary span{font-size:12px;font-weight:400;color:var(--muted);margin-left:8px}
  .camera-tools{display:flex;flex-wrap:wrap;gap:8px;padding:0 12px 10px}
  .camera-tools>div{display:flex;align-items:center;flex-wrap:wrap;gap:3px}
  .camera-tools span{font-size:12px;min-width:82px;color:var(--muted)}
  .camera-tools button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:var(--paper);color:var(--ink);cursor:pointer;font-size:13px}
  .camera-tools button:hover{background:var(--wash)}.camera-tools button:focus-visible,.camera-disclosure>summary:focus-visible{outline:2px solid var(--forest);outline-offset:2px}
  .three-caption{font-size:12px;line-height:1.5;color:var(--muted);margin:0;padding:0 16px 12px}
  .three-unresolved{font-size:12px;line-height:1.6;margin:0;padding:10px 16px;background:var(--warning-wash);color:var(--warning)}
  .three-error{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:32px}.three-error p{max-width:380px;line-height:1.7}
  @media(max-width:720px){.camera-disclosure>summary span{display:none}.camera-tools{display:grid}.three-caption{font-size:12px}}

/* UI chrome follows the personal theme; the physical 3D scene stays unchanged. */
.three-footer{background:var(--paper);color:var(--ink)}
.camera-disclosure summary,.camera-tools button{color:var(--forest)}
.camera-disclosure summary span,.camera-tools span,.three-caption{color:var(--muted)}
.camera-tools button{background:var(--paper);border-color:var(--line)}
.camera-tools button:hover{background:var(--wash)}
.lettering-status{position:absolute;left:12px;bottom:12px;display:flex;align-items:center;flex-wrap:wrap;gap:8px;max-width:calc(100% - 24px);padding:8px 10px;border:1px solid var(--line);border-radius:12px;background:var(--paper);color:var(--ink);font-size:12px;box-shadow:0 4px 18px #17274012}.lettering-status button{min-height:32px;padding:5px 8px;border:1px solid var(--line);border-radius:7px;background:var(--wash);color:var(--forest);font:inherit;cursor:pointer}.lettering-status.failed{border-color:var(--warning);background:var(--warning-wash)}.lettering-status small{flex-basis:100%;font-size:12px;line-height:1.5}.lettering-status button:focus-visible{outline:2px solid var(--forest);outline-offset:2px}@media(max-width:760px){.lettering-status{font-size:12px;gap:5px;padding:5px 8px;bottom:8px}.lettering-status button{min-height:36px}}
.three-actions{display:flex;align-items:center;gap:12px;padding:6px 12px 0;font-size:12px;color:var(--muted)}.three-actions .three-caption{margin:0;padding:0;min-width:0}.three-save{flex:none}.three-save{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:7px 13px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--forest);font:inherit;font-size:13px;font-weight:600;cursor:pointer}.three-save:hover{background:var(--accent-wash)}.three-save:focus-visible{outline:2px solid var(--forest);outline-offset:2px}@media(pointer:coarse){.three-save{min-height:44px}}</style>
