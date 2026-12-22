<script lang="ts">
  import {onDestroy,onMount} from 'svelte';
  import Icon from '../Icon.svelte';
  import {createPhoto,photoFormats,quickPicture,type Photo,type PhotoFormat,type SceneHandle} from '#lib/studio3d/photo.ts';
  import {saveFile} from '#lib/studio3d/exporters.ts';
  let {scene,name,onkeep=null,onclose}:{scene:SceneHandle;name:string;onkeep?:((image:Blob,label:string)=>Promise<void>)|null;onclose:()=>void}=$props();
  let dialog:HTMLDialogElement,holder:HTMLDivElement|undefined=$state();
  let format=$state<PhotoFormat>('landscape'),phase=$state<'choose'|'preparing'|'light'|'done'>('choose'),samples=$state(0),target=$state(1),started=0,remaining=$state(''),problem=$state(''),note=$state(''),busy=$state(false);
  let photo:Photo|null=null,quick:Blob|null=$state(null),preview=$state(''),run=0;
  const chosen=$derived(photoFormats.find(item=>item.key===format)!),share=$derived(Math.min(100,Math.round(samples/target*100)));
  const fileName=$derived(name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-')||'Planung');
  async function makePreview(){
    const own=++run;problem='';try{const image=await quickPicture(scene,photoFormats.find(item=>item.key===format)!,.6,'image/jpeg',24);if(own!==run)return;if(preview)URL.revokeObjectURL(preview);preview=URL.createObjectURL(image);}catch{if(own===run)problem='Die Vorschau konnte nicht erstellt werden. Bitte die 3D-Ansicht neu öffnen.';}
  }
  function stop(){photo?.dispose();photo=null;holder?.replaceChildren();}
  async function start(){
    stop();problem=note='';quick=null;samples=0;phase='preparing';started=performance.now();
    try{
      const own=photo=await createPhoto(scene,chosen);if(phase!=='preparing'){own.dispose();return;}
      own.canvas.setAttribute('role','img');own.canvas.setAttribute('aria-label','Foto wird berechnet');holder!.replaceChildren(own.canvas);
      await own.start(progress=>{if(photo!==own)return;samples=progress.samples;target=progress.target;if(progress.phase==='light'){phase='light';if(progress.samples>3){const seconds=(performance.now()-started)/1000/progress.samples*(progress.target-progress.samples);remaining=seconds<8?'gleich fertig':seconds<90?`noch etwa ${Math.ceil(seconds/5)*5} Sekunden`:`noch etwa ${Math.ceil(seconds/60)} Minuten`;}}else if(progress.phase==='done')phase='done';});
    }catch(cause){stop();phase='choose';problem=(cause instanceof Error&&/Grafik/.test(cause.message)?cause.message:'Dieses Gerät kann das Licht nicht vollständig berechnen.')+' Das Sofortbild steht weiterhin zur Verfügung.';}
  }
  async function currentImage(type:string){return photo&&phase==='done'?photo.blob(type):quickPicture(scene,chosen,1,type);}
  async function download(type:'image/png'|'image/jpeg'){busy=true;problem='';try{saveFile(await currentImage(type),`${fileName}-${phase==='done'?'Foto':'Ansicht'}.${type==='image/png'?'png':'jpg'}`);note='Bild gespeichert.';}catch{problem='Das Bild konnte nicht gespeichert werden. Bitte erneut versuchen.';}finally{busy=false;}}
  async function keep(){if(!onkeep)return;busy=true;problem='';try{await onkeep(await currentImage('image/jpeg'),phase==='done'?'Foto':'Ansicht');note='In der Planung abgelegt. Das Bild steht nach der Sicherheitsprüfung unter Bilder & Exporte und für Kundenlinks bereit.';}catch(cause){problem=cause instanceof Error?cause.message:'Das Bild konnte nicht abgelegt werden.';}finally{busy=false;}}
  function choose(key:PhotoFormat){format=key;if(phase!=='choose'){stop();phase='choose';}note='';void makePreview();}
  function close(){run++;stop();onclose();}
  onMount(()=>{dialog.showModal();void makePreview();});
  onDestroy(()=>{run++;stop();if(preview)URL.revokeObjectURL(preview);});
</script>
<dialog class="photo-dialog" bind:this={dialog!} aria-labelledby="photo-title" oncancel={event=>{event.preventDefault();close();}}>
  <header><div><h2 id="photo-title">Foto der Planung</h2><p>Gezeigt wird die Ansicht, die Sie gerade in 3D eingestellt haben.</p></div><button type="button" class="icon-btn" aria-label="Foto schließen" onclick={close}><Icon name="close" size={18}/></button></header>
  <div class="photo-stage" style:--photo-ratio={chosen.width/chosen.height}>
    <div class="photo-canvas" bind:this={holder} hidden={phase==='choose'||phase==='preparing'}></div>
    {#if (phase==='choose'||phase==='preparing')&&preview}<img src={preview} alt="Vorschau der 3D-Ansicht im gewählten Format"/>{/if}
    {#if phase==='preparing'}<p class="photo-wait" role="status">Licht und Oberflächen werden vorbereitet …</p>{/if}
  </div>
  {#if phase==='light'||phase==='done'}<div class="photo-progress"><progress max={target} value={phase==='done'?target:samples} aria-label="Fortschritt der Lichtberechnung"></progress><span role="status">{phase==='done'?'Foto fertig':`${share} % · ${remaining||'Licht wird berechnet'}`}</span>{#if phase==='light'}<button type="button" class="btn small" onclick={()=>photo?.finish()} disabled={samples<8}>So übernehmen</button>{/if}</div>{/if}
  <fieldset class="photo-formats" disabled={phase==='preparing'||busy}><legend>Format</legend>{#each photoFormats as item}<label><input type="radio" name="photo-format" value={item.key} checked={format===item.key} onchange={()=>choose(item.key)}/><span><i style:aspect-ratio={`${item.width}/${item.height}`} aria-hidden="true"></i>{item.label}</span></label>{/each}</fieldset>
  {#if problem}<p class="photo-problem" role="alert">{problem}</p>{:else if note}<p class="photo-note" role="status">{note}</p>{/if}
  <footer>
    <p>Das Foto rechnet Schatten, Spiegelungen und Lichteinfall auf diesem Gerät. Steinbild, Farben und Produkte bleiben eine unverbindliche Darstellung.</p>
    <div class="photo-actions">
      {#if phase==='choose'}<button type="button" class="btn" onclick={()=>download('image/png')} disabled={busy}>Sofortbild speichern</button><button type="button" class="btn primary" onclick={start} disabled={busy}><Icon name="camera" size={16}/>Foto berechnen</button>
      {:else if phase==='done'}<button type="button" class="btn" onclick={()=>download('image/png')} disabled={busy}>Als PNG speichern</button><button type="button" class="btn" class:primary={!onkeep} onclick={()=>download('image/jpeg')} disabled={busy}>Als JPG speichern</button>{#if onkeep}<button type="button" class="btn primary" onclick={keep} disabled={busy}>{busy?'Wird abgelegt …':'In der Planung ablegen'}</button>{/if}
      {:else}<button type="button" class="btn" onclick={()=>{stop();phase='choose';}}>Abbrechen</button>{/if}
    </div>
  </footer>
</dialog>
<style>
  .photo-dialog { width: min(980px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0; overflow: auto; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); color: var(--ink); }
  .photo-dialog::backdrop { background: rgb(16 24 20 / .55); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 20px 12px; }
  h2 { margin: 0; font-size: 20px; } header p { margin: 4px 0 0; color: var(--muted); font-size: 14px; }
  .icon-btn { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink); cursor: pointer; } .icon-btn:hover { background: var(--wash); }
  .photo-stage { position: relative; display: grid; place-items: center; min-height: 220px; background: #dfe2df; }
  .photo-stage img, .photo-canvas :global(canvas) { display: block; width: auto; height: auto; max-width: 100%; max-height: min(56dvh, 560px); aspect-ratio: var(--photo-ratio); }
  .photo-canvas[hidden] { display: none; }
  .photo-wait { position: absolute; bottom: 14px; margin: 0; padding: 8px 14px; border-radius: var(--radius-control); background: var(--paper); font-size: 14px; }
  .photo-progress { display: flex; align-items: center; gap: 14px; padding: 12px 20px 0; font-size: 14px; } .photo-progress progress { flex: 1; min-width: 60px; height: 8px; accent-color: var(--forest); }
  .photo-formats { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 14px 20px 0; border: 0; } .photo-formats legend { padding: 0; margin-bottom: 6px; font-size: 14px; font-weight: 600; }
  .photo-formats label { position: relative; cursor: pointer; } .photo-formats input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
  .photo-formats span { display: flex; align-items: center; gap: 9px; min-height: 42px; padding: 6px 13px; border: 1px solid var(--line); border-radius: var(--radius-control); font-size: 14px; } .photo-formats i { height: 18px; border: 1.5px solid currentColor; border-radius: 2px; }
  .photo-formats input:checked + span { border-color: var(--forest); background: var(--accent-wash); color: var(--forest); font-weight: 600; } .photo-formats input:focus-visible + span { outline: 2px solid var(--forest); outline-offset: 2px; }
  .photo-problem, .photo-note { margin: 12px 20px 0; padding: 9px 13px; border-radius: var(--radius-control); background: var(--warning-wash); color: var(--warning); font-size: 14px; line-height: 1.5; } .photo-note { background: var(--accent-wash); color: var(--forest); }
  footer { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 14px 20px 18px; } footer p { flex: 1; max-width: 52ch; margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
  .photo-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  @media (max-width: 760px) { .photo-dialog { width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; border: 0; border-radius: 0; } footer { flex-direction: column; align-items: stretch; } .photo-actions > :global(.btn) { flex: 1; min-height: 46px; } }
</style>
