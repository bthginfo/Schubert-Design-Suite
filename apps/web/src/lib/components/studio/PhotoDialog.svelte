<script lang="ts">
  import {onDestroy,onMount,tick} from 'svelte';
  import {photoFocuses,photoLights,photoSides,photoViews,plainPhoto,type PhotoDirection} from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  import {photoFormats,takePhoto,type Photo,type SceneHandle} from '#lib/studio3d/photo.ts';
  import {saveFile} from '#lib/studio3d/exporters.ts';
  export type PhotoDirector={available:boolean;ask:(wish:string,current:PhotoDirection,image:string|null,signal:AbortSignal)=>Promise<{direction:PhotoDirection;explanation:string;cannot:string|null}>};
  let {scene,name,onkeep=null,director=null,onclose}:{scene:SceneHandle;name:string;onkeep?:((image:Blob)=>Promise<void>)|null;/** Sets light and viewpoint from a description. */director?:PhotoDirector|null;onclose:()=>void}=$props();
  // The dialog lives exactly as long as the view it photographs.
  // svelte-ignore state_referenced_locally
  const exposures=160,kind=scene.subject.kind,views=photoViews.filter(item=>(item.kinds as readonly string[]).includes(kind)),lights=photoLights.map(item=>item.key==='evening'&&kind==='room_plan'?{...item,label:'Abends',hint:'Warmes Licht der Lampen'}:item),inStudio=scene.stage.current==='studio';
  // svelte-ignore state_referenced_locally
  const start:PhotoDirection={...plainPhoto(),focus:scene.lens?'soft':'none'};
  const ideas=kind==='memorial'?['Warmes Abendlicht, ruhig und würdevoll','Schrift gut lesbar für den Kunden','Nah an Stein und Schrift']:['Heller Morgen, freundlich und einladend','Abends mit warmem Lampenlicht','Waschplatz groß im Bild'];
  let dialog:HTMLDialogElement,canvas:HTMLCanvasElement;
  let direction=$state<PhotoDirection>(start),taken=$state(0),problem=$state(''),note=$state(''),busy=$state(false),photo:Photo|null=null,run=0;
  let wish=$state(''),look=$state(false),asking=$state(false),answer=$state<{explanation:string;cannot:string|null}|null>(null),askProblem=$state(''),before=$state<PhotoDirection|null>(null),request:AbortController|null=null;
  const chosen=$derived(photoFormats.find(item=>item.key===direction.format)!),finished=$derived(taken>=exposures),visible=$derived(taken>=2),changed=$derived(JSON.stringify(direction)!==JSON.stringify(start));
  const fileName=$derived(name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-')||'Planung');
  async function take(){
    const own=++run;photo?.dispose();photo=null;taken=0;problem=note='';
    try{const next=await takePhoto(scene,chosen,canvas,{direction:$state.snapshot(direction),exposures,onprogress:value=>{if(own===run)taken=value;}});if(own!==run){next.dispose();return;}photo=next;await next.done;}
    catch(cause){if(own===run)problem=cause instanceof Error&&/Gerät/.test(cause.message)?cause.message:'Das Foto konnte nicht aufgenommen werden. Bitte die 3D-Ansicht neu öffnen.';}
  }
  function set(part:Partial<PhotoDirection>){direction={...direction,...part};answer=null;before=null;void take();}
  /** A new viewpoint starts from its own middle, not from the turn of the previous one. */
  const setView=(view:PhotoDirection['view'])=>set({view,turnDeg:0,raiseDeg:0,closeness:1});
  /** Small copy of the picture; the full size is not needed to judge light and framing. */
  function preview(){const scale=Math.min(1,1024/Math.max(canvas.width,canvas.height)),small=document.createElement('canvas');small.width=Math.round(canvas.width*scale);small.height=Math.round(canvas.height*scale);small.getContext('2d')!.drawImage(canvas,0,0,small.width,small.height);return small.toDataURL('image/jpeg',.72);}
  async function ask(){
    const text=wish.trim();if(!director?.available||asking||text.length<3)return;asking=true;askProblem='';answer=null;const own=request=new AbortController(),previous=$state.snapshot(direction);
    try{const result=await director.ask(text,previous,look&&visible?preview():null,own.signal);if(own.signal.aborted)return;before=previous;direction=result.direction;answer={explanation:result.explanation,cannot:result.cannot};void take();await tick();dialog.querySelector('.photo-answer')?.scrollIntoView({block:'nearest'});}
    catch(cause){if(!own.signal.aborted)askProblem=cause instanceof Error&&cause.message?cause.message:'Der Assistent hat nicht geantwortet. Die Einstellungen von Hand funktionieren weiter.';}
    finally{if(request===own){request=null;asking=false;}}
  }
  function undo(){if(!before)return;direction=before;before=null;answer=null;void take();}
  async function use(work:(image:Blob)=>Promise<void>|void,type:string,success:string,failure:string){
    if(!photo)return;busy=true;problem=note='';try{photo.finish();await photo.done;await work(await photo.blob(type));note=success;}catch(cause){problem=cause instanceof Error&&cause.message?cause.message:failure;}finally{busy=false;}
  }
  const download=(type:'image/png'|'image/jpeg')=>use(image=>saveFile(image,`${fileName}-Foto.${type==='image/png'?'png':'jpg'}`),type,'Bild gespeichert.','Das Bild konnte nicht gespeichert werden.');
  const keep=()=>use(image=>onkeep!(image),'image/jpeg','In der Planung abgelegt. Nach der Sicherheitsprüfung steht das Bild unter Bilder & Exporte und für Kundenlinks bereit.','Das Bild konnte nicht abgelegt werden.');
  function close(){run++;request?.abort();photo?.dispose();photo=null;onclose();}
  onMount(()=>{dialog.showModal();void take();});
  onDestroy(()=>{run++;request?.abort();photo?.dispose();});
</script>
{#snippet choices(title:string,group:string,items:readonly{key:string;label:string;hint?:string}[],value:string,choose:(key:any)=>void)}
  <fieldset class="photo-choice" disabled={busy}><legend>{title}</legend><div>{#each items as item}<label title={item.hint}><input type="radio" name={group} value={item.key} checked={value===item.key} onchange={()=>choose(item.key)}/><span>{item.label}</span></label>{/each}</div></fieldset>
{/snippet}
{#snippet slider(id:string,title:string,low:string,high:string,min:number,max:number,step:number,value:number,choose:(value:number)=>void)}
  <div class="photo-slider"><label for={id}>{title}</label><input {id} type="range" {min} {max} {step} {value} disabled={busy} onchange={event=>choose(event.currentTarget.valueAsNumber)}/><span aria-hidden="true"><i>{low}</i><i>{high}</i></span></div>
{/snippet}
<dialog class="photo-dialog" bind:this={dialog!} aria-labelledby="photo-title" oncancel={event=>{event.preventDefault();close();}}>
  <header><h2 id="photo-title">Foto der Planung</h2><button type="button" class="icon-btn" aria-label="Foto schließen" onclick={close}><Icon name="close" size={18}/></button></header>
  <div class="photo-body">
    <div class="photo-picture">
      <div class="photo-stage" style:--photo-ratio={chosen.width/chosen.height} aria-busy={!finished}>
        <canvas bind:this={canvas!} class:waiting={!visible} aria-label="Foto der Planung im gewählten Format"></canvas>
        {#if !visible&&!problem}<p class="photo-wait" role="status">Foto wird aufgenommen …</p>{/if}
      </div>
      <div class="photo-progress"><progress max={exposures} value={taken} aria-label="Bildqualität"></progress><span>{finished?'Fertig':visible?'Schatten und Kanten werden feiner':'Wird vorbereitet'}</span></div>
      {#if problem}<p class="photo-problem" role="alert">{problem}</p>{:else if note}<p class="photo-note" role="status">{note}</p>{/if}
    </div>
    <div class="photo-settings">
      {#if director}<form class="photo-wish" onsubmit={event=>{event.preventDefault();void ask();}}>
        <label for="photo-wish">Wie soll das Foto wirken?</label>
        {#if director.available}
          <textarea id="photo-wish" rows="2" maxlength="600" placeholder={`z. B. ${ideas[0]}`} bind:value={wish} disabled={asking}></textarea>
          {#if !wish.trim()}<div class="photo-ideas">{#each ideas as idea}<button type="button" onclick={()=>{wish=idea;void ask();}} disabled={asking}>{idea}</button>{/each}</div>{:else}<label class="photo-check"><input type="checkbox" bind:checked={look} disabled={asking||!visible}/><span>Aktuelles Foto zur Beurteilung mitsenden</span></label>
          <button type="submit" class="btn primary" disabled={asking||busy||wish.trim().length<3}>{asking?'Licht und Blick werden gewählt …':'Licht und Blick wählen lassen'}</button>{/if}
          <p class="photo-hint">Claude stellt nur die Kamera und das Licht ein. Steine und Maße bleiben wie geplant. {look?'Das Foto mit sichtbarer Inschrift wird an Claude übertragen.':'Namen und Inschriften werden nicht übertragen.'}</p>
        {:else}<p class="photo-hint">Claude ist noch nicht verbunden (Administration → Integrationen). Licht und Blickwinkel wählen Sie hier einfach selbst.</p>{/if}
        {#if askProblem}<p class="photo-problem" role="alert">{askProblem}</p>{:else if answer}<div class="photo-answer" role="status"><p>{answer.explanation}</p>{#if answer.cannot}<p>{answer.cannot}</p>{/if}{#if before}<button type="button" class="btn small" onclick={undo} disabled={busy}>Vorherige Einstellung</button>{/if}</div>{/if}
      </form>{/if}
      {@render choices('Licht','photo-light',lights,direction.light,key=>set({light:key}))}
      {@render choices('Blickwinkel','photo-view',views,direction.view,setView)}
      {@render choices('Format','photo-format',photoFormats,direction.format,key=>set({format:key}))}
      <details class="photo-more"><summary>Feineinstellung</summary><div>
        {@render choices('Licht kommt','photo-side',photoSides,direction.side,key=>set({side:key}))}
        {@render choices('Hintergrund','photo-focus',photoFocuses,direction.focus,key=>set({focus:key}))}
        {@render slider('photo-closeness','Abstand','Weiter weg','Näher',.6,2.5,.1,direction.closeness,value=>set({closeness:value}))}
        {@render slider('photo-turn','Drehen','Links','Rechts',-75,75,5,direction.turnDeg,value=>set({turnDeg:value}))}
        {@render slider('photo-raise','Kamerahöhe','Tiefer','Höher',-10,45,5,direction.raiseDeg,value=>set({raiseDeg:value}))}
        {@render slider('photo-brightness','Helligkeit','Dunkler','Heller',-1,1,.1,direction.brightness,value=>set({brightness:value}))}
        {#if !inStudio}<label class="photo-check"><input type="checkbox" checked={direction.decoration} disabled={busy} onchange={event=>set({decoration:event.currentTarget.checked})}/><span>Bepflanzung und Dekoration zeigen</span></label>{/if}
      </div></details>
      {#if changed}<button type="button" class="photo-reset" onclick={()=>{direction=start;answer=null;before=null;void take();}} disabled={busy||asking}>Alles zurücksetzen</button>{/if}
    </div>
  </div>
  <footer>
    <p>Steinbild, Farben, Produkte und Ausstattung sind eine unverbindliche Darstellung.</p>
    <div class="photo-actions"><button type="button" class="btn" onclick={()=>download('image/png')} disabled={busy||!visible}>Als PNG speichern</button><button type="button" class="btn" class:primary={!onkeep} onclick={()=>download('image/jpeg')} disabled={busy||!visible}>Als JPG speichern</button>{#if onkeep}<button type="button" class="btn primary" onclick={keep} disabled={busy||!visible}>{busy?'Wird abgelegt …':'In der Planung ablegen'}</button>{/if}</div>
  </footer>
</dialog>
<style>
  .photo-dialog { width: min(1240px, calc(100vw - 32px)); max-width: none; height: min(820px, calc(100dvh - 32px)); max-height: none; padding: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); color: var(--ink); }
  .photo-dialog[open] { display: flex; flex-direction: column; }
  .photo-dialog::backdrop { background: rgb(16 24 20 / .55); }
  header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 14px 12px 20px; } h2 { margin: 0; font-size: 20px; }
  .icon-btn { display: grid; place-items: center; width: 46px; height: 46px; flex: none; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink); cursor: pointer; } .icon-btn:hover { background: var(--wash); }
  .photo-body { display: grid; grid-template-columns: minmax(0, 1fr) 372px; flex: 1; min-height: 0; border-block: 1px solid var(--line); }
  .photo-picture { display: flex; flex-direction: column; min-width: 0; min-height: 0; padding-bottom: 12px; }
  .photo-stage { position: relative; display: grid; place-items: center; flex: 1; min-height: 0; container-type: size; background: #dfe2df; }
  .photo-stage canvas { display: block; width: min(100cqw, 100cqh * var(--photo-ratio)); height: auto; aspect-ratio: var(--photo-ratio); } .photo-stage canvas.waiting { opacity: 0; }
  .photo-wait { position: absolute; bottom: 14px; margin: 0; padding: 8px 14px; border-radius: var(--radius-control); background: var(--paper); font-size: 14px; }
  .photo-progress { display: flex; align-items: center; gap: 14px; padding: 12px 20px 0; font-size: 14px; } .photo-progress progress { flex: 1; min-width: 60px; height: 8px; accent-color: var(--forest); }
  .photo-settings { display: flex; flex-direction: column; gap: 18px; min-width: 0; padding: 18px 20px 22px; overflow-y: auto; border-left: 1px solid var(--line); }
  .photo-wish { display: grid; gap: 9px; padding-bottom: 18px; border-bottom: 1px solid var(--line); } .photo-wish > label:first-child, .photo-choice legend, .photo-slider label { font-size: 14px; font-weight: 600; }
  textarea { width: 100%; min-height: 66px; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--input-surface); color: var(--ink); font: inherit; font-size: 15px; line-height: 1.45; resize: vertical; }
  .photo-ideas { display: grid; gap: 6px; } .photo-ideas button { min-height: 40px; padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: transparent; color: var(--ink); font: inherit; font-size: 14px; text-align: left; cursor: pointer; } .photo-ideas button:hover:not(:disabled) { background: var(--accent-wash); border-color: var(--forest); }
  .photo-hint { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
  .photo-check { display: flex; align-items: center; gap: 10px; min-height: 40px; font-size: 14px; cursor: pointer; } .photo-check input { width: 20px; height: 20px; min-height: 0; flex: none; margin: 0; accent-color: var(--forest); }
  .photo-answer { display: grid; gap: 8px; justify-items: start; padding: 11px 13px; border-radius: var(--radius-control); background: var(--accent-wash); font-size: 14px; line-height: 1.5; } .photo-answer p { margin: 0; }
  .photo-choice { min-width: 0; margin: 0; padding: 0; border: 0; } .photo-choice legend { padding: 0; margin-bottom: 7px; } .photo-choice > div { display: flex; flex-wrap: wrap; gap: 6px; }
  .photo-choice label { position: relative; cursor: pointer; } .photo-choice input { position: absolute; opacity: 0; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; cursor: pointer; }
  .photo-choice span { display: flex; align-items: center; min-height: 40px; padding: 6px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); font-size: 14px; } .photo-choice label:hover span { border-color: var(--forest); }
  .photo-choice input:checked + span { border-color: var(--forest); background: var(--accent-wash); color: var(--forest); font-weight: 600; } .photo-choice input:focus-visible + span { outline: 2px solid var(--forest); outline-offset: 2px; }
  .photo-more { margin: 0; } .photo-more > div { display: grid; gap: 18px; padding-top: 12px; }
  .photo-slider { display: grid; gap: 4px; } .photo-slider input { width: 100%; min-height: 28px; margin: 0; padding: 0; border: 0; background: transparent; accent-color: var(--forest); } .photo-slider span { display: flex; justify-content: space-between; color: var(--muted); font-size: 14px; } .photo-slider i { font-style: normal; }
  .photo-reset { align-self: flex-start; min-height: 40px; padding: 0; border: 0; background: none; color: var(--forest); font: inherit; font-size: 14px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .photo-problem, .photo-note { margin: 12px 20px 0; padding: 9px 13px; border-radius: var(--radius-control); background: var(--warning-wash); color: var(--warning); font-size: 14px; line-height: 1.5; } .photo-note { background: var(--accent-wash); color: var(--forest); } .photo-wish .photo-problem { margin: 0; }
  footer { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 12px 20px; } footer p { flex: 1; max-width: 52ch; margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
  .photo-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  @media (max-width: 860px) {
    .photo-dialog { width: 100vw; height: 100dvh; margin: 0; border: 0; border-radius: 0; } .photo-body { display: block; overflow-y: auto; }
    /* The picture stays in sight while light and viewpoint are tried out below it. */
    .photo-picture { position: sticky; top: 0; z-index: 1; background: var(--paper); border-bottom: 1px solid var(--line); } .photo-stage { flex: none; height: min(36dvh, 74vw); } .photo-settings { overflow: visible; border-left: 0; }
    .photo-choice span, .photo-ideas button, .photo-check, .photo-reset { min-height: 46px; } textarea { font-size: 16px; }
    footer { flex-direction: column; align-items: stretch; gap: 8px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); } footer p { flex: none; } .photo-actions { display: grid; grid-template-columns: 1fr 1fr; } .photo-actions > :global(.btn) { min-width: 0; min-height: 46px; padding-inline: 8px; } .photo-actions > :global(.btn.primary:nth-child(3)) { grid-column: 1 / -1; grid-row: 1; }
  }
</style>
