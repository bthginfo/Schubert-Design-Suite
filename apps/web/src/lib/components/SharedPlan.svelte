<script lang="ts">
  import {onMount} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import type {Component} from 'svelte';
  import {surfaceFinish,type DesignSnapshot} from '@schubert/contracts';
  import {contourBounds,measureValue} from '@schubert/geometry';
  import {request} from '#lib/client/api.ts';
  import type {SceneHandle} from '#lib/studio3d/photo.ts';
  import {stoneAppearance} from './studio/stone-appearance.ts';
  import Icon from './Icon.svelte';
  type Share={state:'missing'|'locked'|'open';company?:string|null;name?:string;message?:string|null;expiresAt?:string|Date;revisionNumber?:number;plannedAt?:string|Date;showDimensions?:boolean;imageCount?:number;snapshot?:DesignSnapshot;materials?:any[]};
  let {share,token}:{share:Share;token:string}=$props();
  let password=$state(''),busy=$state(false),error=$state(''),Preview=$state.raw<Component<any>|null>(null),failed=$state(false),showWalls=$state(true),handle=$state.raw<SceneHandle|null>(null),picture=$state(-1),arReady=$state(false),arBusy=$state(false),arLink=$state('');
  let viewerDialog:HTMLDialogElement|undefined=$state();
  const day=(value:string|Date|undefined)=>value?new Date(value).toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Berlin'}):'';
  const base=$derived('/api/v1/shares/'+token),number=(value:string|null|undefined)=>value?Number(value).toLocaleString('de-DE',{maximumFractionDigits:1}):null;
  const materialOf=(id?:string|null)=>share.materials?.find(item=>item.id===id);
  type Part={id:string;label:string;detail:string;size:string|null;material:any;finish:string|null};
  /** Equal parts appear once, in the words of the plan. */
  const parts=$derived.by(()=>{
    const snapshot=share.snapshot;if(!snapshot)return[] as Part[];const list:Part[]=[];
    for(const element of snapshot.elements){
      if(element.kind==='stone_piece'){const box=contourBounds(element.finishedContour),material=materialOf(element.materialSpecVersionId);list.push({id:element.id,label:element.label,material,finish:surfaceFinish(element.surfaceFinish)?.label??null,detail:material?.name??'Naturstein',size:share.showDimensions?[number(box.width),number(box.height),number(measureValue(snapshot,element.thicknessMeasureId))].filter(Boolean).join(' × ')+' mm':null});}
      else if(element.kind==='grave_border'){const material=materialOf(element.materialSpecVersionId);list.push({id:element.id,label:element.label,material,finish:null,detail:material?.name??'Naturstein',size:null});}
      else if(element.kind==='surface'||element.kind==='room')for(const layer of element.kind==='room'?element.floorLayers.slice(-1):element.layers.slice(-1)){const material=materialOf(layer.materialSpecVersionId);if(material)list.push({id:element.id+layer.id,label:element.kind==='room'?'Bodenbelag':'Belag',material,finish:surfaceFinish(layer.surfaceFinish)?.label??null,detail:material.name,size:element.tileLayout&&share.showDimensions?`${number(element.tileLayout.lengthMm)} × ${number(element.tileLayout.widthMm)} mm`:null});}
    }
    return list.filter((part,index)=>list.findIndex(other=>other.label===part.label&&other.detail===part.detail&&other.size===part.size)===index);
  });
  const slabPhoto=(material:any)=>{const photo=share.snapshot?.slabPhotos?.find(item=>item.materialSpecVersionId===material?.id);return photo?{url:base+'/slabs/'+photo.sourceDocumentVersionId.slice(5),widthMm:Number(photo.widthMm),heightMm:Number(photo.heightMm)}:null;};
  const objects=$derived([...new Set((share.snapshot?.elements??[]).filter(element=>element.kind==='catalog_object').map(element=>element.label))]);
  const inscriptions=$derived((share.snapshot?.elements??[]).filter(element=>element.kind==='inscription'));
  async function load(){failed=false;try{Preview=(await import('./studio/ThreePreview.svelte')).default;}catch{failed=true;}}
  onMount(()=>{const link=document.createElement('a');arReady=!!link.relList?.supports?.('ar');});
  $effect(()=>{if(share.state==='open'&&!Preview&&!failed)void load();});
  async function unlock(event:SubmitEvent){event.preventDefault();busy=true;error='';try{await request('/api/v1/shares/unlock',{token,password});password='';await refreshAll();}catch(cause){error=cause instanceof Error?cause.message:'Der Link konnte nicht geöffnet werden.';}finally{busy=false;}}
  /** iPhone and iPad place the model in the real surroundings; the file never leaves the device. */
  async function openInRoom(){if(!handle)return;arBusy=true;error='';try{await handle.ready();const {exportModel}=await import('#lib/studio3d/exporters.ts');if(arLink)URL.revokeObjectURL(arLink);arLink=URL.createObjectURL(await exportModel(handle.root,'usdz'));}catch{error='Das Modell konnte nicht vorbereitet werden. Bitte erneut versuchen.';}finally{arBusy=false;}}
  function openPicture(index:number){picture=index;queueMicrotask(()=>viewerDialog?.showModal());}
</script>
{#if share.state==='open'&&share.snapshot}
<main class="shared-plan">
  <header><div><h1>{share.name}</h1><p>{share.company??'Schubert'} zeigt Ihnen den Entwurf vom {day(share.plannedAt)}</p></div><span class="read-only"><Icon name="lock" size={15}/>Nur ansehen</span></header>
  <section class="shared-scene" aria-label="Planung in 3D">
    {#if Preview}<Preview viewer slabPhoto={slabPhoto} snapshot={share.snapshot} materials={share.materials??[]} {showWalls} name={share.name} onhandle={(value:SceneHandle|null)=>handle=value}>{#snippet children()}{#if share.snapshot?.kind==='room_plan'}<button type="button" class="shared-walls" aria-pressed={showWalls} onclick={()=>showWalls=!showWalls}>{showWalls?'Wände ausblenden':'Wände einblenden'}</button>{/if}{/snippet}</Preview>
    {:else}<div class="shared-wait" role="status">{#if failed}<p>Die 3D-Ansicht konnte nicht geladen werden.</p><button type="button" class="btn" onclick={load}>Erneut laden</button>{:else}<p>3D-Ansicht wird geladen …</p>{/if}</div>{/if}
  </section>
  <aside aria-label="Angaben zum Entwurf">
    {#if share.message}<p class="shared-message">{share.message}</p>{/if}
    {#if arReady}<section class="shared-ar">{#if arLink}<a class="btn primary" rel="ar" href={arLink} download="Planung.usdz"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="" width="1" height="1"/>Jetzt vor Ort ansehen</a>{:else}<button type="button" class="btn primary" onclick={openInRoom} disabled={!handle||arBusy}>{arBusy?'Wird vorbereitet …':'Vor Ort durch die Kamera ansehen'}</button>{/if}<p>Stellt den Entwurf in Originalgröße an den Platz, auf den Sie die Kamera richten.</p></section>{/if}
    {#if error}<p class="shared-error" role="alert">{error}</p>{/if}
    {#if share.imageCount}<section><h2>Bilder</h2><div class="shared-images">{#each Array.from({length:share.imageCount}) as _,index}<button type="button" onclick={()=>openPicture(index)} aria-label={`Bild ${index+1} von ${share.imageCount} groß ansehen`}><img src={`${base}/images/${index}`} alt="" loading="lazy"/></button>{/each}</div></section>{/if}
    {#if inscriptions.length}<section><h2>Inschrift</h2><p class="shared-hint">Bitte lesen Sie jeden Namen und jedes Datum genau.</p>{#each inscriptions as item}{#if item.kind==='inscription'}<p class="shared-inscription">{item.exactText}</p>{/if}{/each}</section>{/if}
    {#if parts.length}<section><h2>Material</h2><ul class="shared-parts">{#each parts as part (part.id)}{@const look=part.material?stoneAppearance(part.material,null):null}{@const photo=slabPhoto(part.material)}<li><span class="shared-swatch" style:background-color={look?.color??'var(--wash)'} style:background-image={photo?`url(${photo.url})`:look?.path?`url(${look.path})`:null} aria-hidden="true"></span><div><strong>{part.label}</strong><span>{part.detail}{#if part.finish}, {part.finish}{/if}</span>{#if part.size}<span>{part.size}</span>{/if}</div></li>{/each}</ul></section>{/if}
    {#if objects.length}<section><h2>Ausstattung</h2><p>{objects.join(', ')}</p><p class="shared-hint">Diese Gegenstände sind vereinfacht dargestellt.</p></section>{/if}
    {#if share.showDimensions}<a class="btn" href={`${base}/plan.pdf`} download><Icon name="download" size={16}/>Zeichnung mit Maßen (PDF)</a>{/if}
    <footer><p>Entwurf zur Abstimmung, Stand {share.revisionNumber}. Er ersetzt weder Angebot noch Freigabe. Naturstein ist in Farbe und Maserung immer einzigartig. Pflanzen und Dekoration gehören nicht zum Umfang.</p><p>Marken und Designs gehören den jeweiligen Herstellern, Darstellung unverbindlich.</p><p>Diese Ansicht ist bis {day(share.expiresAt)} verfügbar.</p></footer>
  </aside>
</main>
{#if picture>=0}<dialog class="shared-viewer" bind:this={viewerDialog} aria-label={`Bild ${picture+1} von ${share.imageCount}`} onclose={()=>picture=-1}><img src={`${base}/images/${picture}`} alt={`Bild ${picture+1} zum Entwurf`}/><div><button type="button" class="btn" onclick={()=>picture=(picture+share.imageCount!-1)%share.imageCount!} disabled={share.imageCount===1}>Vorheriges</button><button type="button" class="btn" onclick={()=>picture=(picture+1)%share.imageCount!} disabled={share.imageCount===1}>Nächstes</button><button type="button" class="btn primary" onclick={()=>viewerDialog?.close()}>Schließen</button></div></dialog>{/if}
{:else}
<main class="shared-gate"><div>
  {#if share.state==='locked'}<h1>Planung ansehen</h1><p>{share.company??'Schubert'} hat diese Ansicht mit einem Passwort geschützt. Sie haben es getrennt vom Link erhalten.</p><form onsubmit={unlock}><label for="share-password">Passwort</label><input id="share-password" type="password" bind:value={password} autocomplete="off" required/>{#if error}<p class="shared-error" role="alert">{error}</p>{/if}<button class="btn primary" disabled={busy||!password}>{busy?'Wird geöffnet …':'Ansicht öffnen'}</button></form>
  {:else}<h1>Diese Ansicht ist nicht mehr verfügbar</h1><p>Der Link ist abgelaufen, wurde gesperrt oder ist unvollständig. Bitten Sie Ihren Ansprechpartner um einen neuen Link.</p>{/if}
</div></main>
{/if}
<style>
  .shared-plan { display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) 372px; height: 100dvh; background: var(--paper); color: var(--ink); }
  .shared-plan > header { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; border-bottom: 1px solid var(--line); }
  h1 { margin: 0; font: 650 22px/1.25 var(--font-display); overflow-wrap: anywhere; }
  header p { margin: 3px 0 0; color: var(--muted); font-size: 15px; }
  .read-only { display: inline-flex; align-items: center; gap: 6px; flex: none; color: var(--muted); font-size: 14px; }
  .shared-scene { position: relative; min-width: 0; min-height: 0; }
  .shared-wait { display: grid; place-content: center; justify-items: center; gap: 12px; height: 100%; background: var(--wash); }
  .shared-walls { position: absolute; top: 14px; right: 14px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: 500 15px/1.3 inherit; font-family: inherit; cursor: pointer; }
  aside { display: grid; align-content: start; gap: 26px; min-height: 0; padding: 24px; overflow: auto; border-left: 1px solid var(--line); font-size: 15px; line-height: 1.55; }
  aside h2 { margin: 0 0 10px; font: 650 17px/1.3 var(--font-display); }
  aside p { margin: 0; }
  .shared-message { padding: 14px 16px; border-radius: var(--radius-control); background: var(--accent-wash); white-space: pre-wrap; overflow-wrap: anywhere; }
  .shared-plan .shared-hint { margin-bottom: 10px; color: var(--muted); }
  .shared-inscription { padding: 10px 0; border-top: 1px solid var(--line-soft); font-size: 17px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .shared-parts { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
  .shared-parts li { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 14px; align-items: center; }
  .shared-parts div { display: grid; overflow-wrap: anywhere; } .shared-parts div span { color: var(--muted); }
  .shared-swatch { display: grid; place-items: center; width: 52px; height: 52px; border: 1px solid var(--line); border-radius: var(--radius-control); background-size: cover; color: var(--muted); }
  .shared-images { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
  .shared-images button { padding: 0; overflow: hidden; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--wash); cursor: zoom-in; aspect-ratio: 4 / 3; } .shared-images img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .shared-ar { display: grid; gap: 8px; } .shared-ar p { color: var(--muted); } .shared-ar img { width: 1px; height: 1px; opacity: 0; }
  aside footer { display: grid; gap: 8px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
  .shared-error { color: var(--danger); }
  .shared-gate { display: grid; place-items: center; min-height: 100dvh; padding: 24px; background: var(--wash); color: var(--ink); }
  .shared-gate > div { width: min(430px, 100%); padding: 32px; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--paper); font-size: 16px; line-height: 1.6; }
  .shared-gate form { display: grid; gap: 10px; margin-top: 20px; } .shared-gate label { font-weight: 600; } .shared-gate input { min-height: 46px; padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--input-surface); color: var(--ink); font: inherit; }
  .shared-viewer { width: min(1400px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); padding: 12px; border: 0; border-radius: var(--radius-panel); background: var(--paper); } .shared-viewer::backdrop { background: rgb(12 18 16 / .8); } .shared-viewer img { display: block; width: 100%; max-height: calc(100dvh - 110px); object-fit: contain; } .shared-viewer div { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  button:focus-visible, a:focus-visible, input:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (max-width: 900px) {
    .shared-plan { display: block; height: auto; } .shared-plan > header { padding: 12px 16px; } h1 { font-size: 19px; }
    .shared-scene { height: min(74dvh, 780px); } aside { padding: 22px 16px 40px; border: 0; overflow: visible; }
  }
</style>
