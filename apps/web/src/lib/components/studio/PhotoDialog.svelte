<script lang="ts">
  import {onDestroy,onMount} from 'svelte';
  import Icon from '../Icon.svelte';
  import {photoFormats,takePhoto,type Photo,type PhotoFormat,type SceneHandle} from '#lib/studio3d/photo.ts';
  import {saveFile} from '#lib/studio3d/exporters.ts';
  let {scene,name,onkeep=null,onclose}:{scene:SceneHandle;name:string;onkeep?:((image:Blob)=>Promise<void>)|null;onclose:()=>void}=$props();
  const exposures=160;
  let dialog:HTMLDialogElement,canvas:HTMLCanvasElement;
  let format=$state<PhotoFormat>('landscape'),taken=$state(0),problem=$state(''),note=$state(''),busy=$state(false),photo:Photo|null=null,run=0;
  const chosen=$derived(photoFormats.find(item=>item.key===format)!),finished=$derived(taken>=exposures),visible=$derived(taken>=2);
  const fileName=$derived(name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-')||'Planung');
  async function take(){
    const own=++run;photo?.dispose();photo=null;taken=0;problem=note='';
    try{const next=await takePhoto(scene,photoFormats.find(item=>item.key===format)!,canvas,{exposures,onprogress:value=>{if(own===run)taken=value;}});if(own!==run){next.dispose();return;}photo=next;await next.done;}
    catch(cause){if(own===run)problem=cause instanceof Error&&/Gerät/.test(cause.message)?cause.message:'Das Foto konnte nicht aufgenommen werden. Bitte die 3D-Ansicht neu öffnen.';}
  }
  async function use(work:(image:Blob)=>Promise<void>|void,type:string,success:string,failure:string){
    if(!photo)return;busy=true;problem=note='';try{photo.finish();await photo.done;await work(await photo.blob(type));note=success;}catch(cause){problem=cause instanceof Error&&cause.message?cause.message:failure;}finally{busy=false;}
  }
  const download=(type:'image/png'|'image/jpeg')=>use(image=>saveFile(image,`${fileName}-Foto.${type==='image/png'?'png':'jpg'}`),type,'Bild gespeichert.','Das Bild konnte nicht gespeichert werden.');
  const keep=()=>use(image=>onkeep!(image),'image/jpeg','In der Planung abgelegt. Nach der Sicherheitsprüfung steht das Bild unter Bilder & Exporte und für Kundenlinks bereit.','Das Bild konnte nicht abgelegt werden.');
  function close(){run++;photo?.dispose();photo=null;onclose();}
  onMount(()=>{dialog.showModal();void take();});
  onDestroy(()=>{run++;photo?.dispose();});
</script>
<dialog class="photo-dialog" bind:this={dialog!} aria-labelledby="photo-title" oncancel={event=>{event.preventDefault();close();}}>
  <header><div><h2 id="photo-title">Foto der Planung</h2><p>So, wie Sie die Ansicht gerade in 3D eingestellt haben.</p></div><button type="button" class="icon-btn" aria-label="Foto schließen" onclick={close}><Icon name="close" size={18}/></button></header>
  <div class="photo-stage" style:--photo-ratio={chosen.width/chosen.height} aria-busy={!finished}>
    <canvas bind:this={canvas!} class:waiting={!visible} aria-label="Foto der Planung im gewählten Format"></canvas>
    {#if !visible&&!problem}<p class="photo-wait" role="status">Foto wird aufgenommen …</p>{/if}
  </div>
  <div class="photo-progress"><progress max={exposures} value={taken} aria-label="Bildqualität"></progress><span>{finished?'Fertig':visible?'Schatten und Kanten werden feiner':'Wird vorbereitet'}</span></div>
  <fieldset class="photo-formats" disabled={busy}><legend>Format</legend>{#each photoFormats as item}<label><input type="radio" name="photo-format" value={item.key} checked={format===item.key} onchange={()=>{format=item.key as PhotoFormat;void take();}}/><span><i style:aspect-ratio={`${item.width}/${item.height}`} aria-hidden="true"></i>{item.label}</span></label>{/each}</fieldset>
  {#if problem}<p class="photo-problem" role="alert">{problem}</p>{:else if note}<p class="photo-note" role="status">{note}</p>{/if}
  <footer>
    <p>Steinbild, Farben, Produkte und Ausstattung sind eine unverbindliche Darstellung.</p>
    <div class="photo-actions"><button type="button" class="btn" onclick={()=>download('image/png')} disabled={busy||!visible}>Als PNG speichern</button><button type="button" class="btn" class:primary={!onkeep} onclick={()=>download('image/jpeg')} disabled={busy||!visible}>Als JPG speichern</button>{#if onkeep}<button type="button" class="btn primary" onclick={keep} disabled={busy||!visible}>{busy?'Wird abgelegt …':'In der Planung ablegen'}</button>{/if}</div>
  </footer>
</dialog>
<style>
  .photo-dialog { width: min(980px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0; overflow: auto; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); color: var(--ink); }
  .photo-dialog::backdrop { background: rgb(16 24 20 / .55); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 20px 12px; }
  h2 { margin: 0; font-size: 20px; } header p { margin: 4px 0 0; color: var(--muted); font-size: 14px; }
  .icon-btn { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink); cursor: pointer; } .icon-btn:hover { background: var(--wash); }
  .photo-stage { position: relative; display: grid; place-items: center; min-height: 220px; background: #dfe2df; }
  .photo-stage canvas { display: block; width: auto; height: auto; max-width: 100%; max-height: min(56dvh, 560px); aspect-ratio: var(--photo-ratio); }
  .photo-stage canvas.waiting { opacity: 0; }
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
