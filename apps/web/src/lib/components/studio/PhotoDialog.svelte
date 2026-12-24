<script lang="ts">
  import {onDestroy,onMount,tick} from 'svelte';
  import {photoFocuses,photoLights,photoSides,photoViews,plainPhoto,type PhotoDirection} from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  import StageDialog from './StageDialog.svelte';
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
  let canvas:HTMLCanvasElement;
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
    try{const result=await director.ask(text,previous,look&&visible?preview():null,own.signal);if(own.signal.aborted)return;before=previous;direction=result.direction;answer={explanation:result.explanation,cannot:result.cannot};void take();await tick();document.querySelector('.stage-dialog .photo-answer')?.scrollIntoView({block:'nearest'});}
    catch(cause){if(!own.signal.aborted)askProblem=cause instanceof Error&&cause.message?cause.message:'Der Assistent hat nicht geantwortet. Die Einstellungen von Hand funktionieren weiter.';}
    finally{if(request===own){request=null;asking=false;}}
  }
  function undo(){if(!before)return;direction=before;before=null;answer=null;void take();}
  async function use(work:(image:Blob)=>Promise<void>|void,type:string,success:string,failure:string){
    if(!photo)return;busy=true;problem=note='';try{photo.finish();await photo.done;await work(await photo.blob(type));note=success;}catch(cause){problem=cause instanceof Error&&cause.message?cause.message:failure;}finally{busy=false;}
  }
  const download=(type:'image/png'|'image/jpeg')=>use(image=>saveFile(image,`${fileName}-Foto.${type==='image/png'?'png':'jpg'}`),type,'Bild gespeichert.','Das Bild konnte nicht gespeichert werden.');
  const keep=()=>use(image=>onkeep!(image),'image/jpeg','In der Planung abgelegt. Nach einer kurzen Prüfung steht es bei den Bildern und für den Link an Kunden bereit.','Das Bild konnte nicht abgelegt werden.');
  function close(){run++;request?.abort();photo?.dispose();photo=null;onclose();}
  onMount(()=>{void take();});
  onDestroy(()=>{run++;request?.abort();photo?.dispose();});
</script>
{#snippet choices(title:string,group:string,items:readonly{key:string;label:string;hint?:string}[],value:string,choose:(key:any)=>void)}
  <fieldset class="picks" disabled={busy}><legend>{title}</legend><div>{#each items as item}<label title={item.hint}><input type="radio" name={group} value={item.key} checked={value===item.key} onchange={()=>choose(item.key)}/><span>{item.label}</span></label>{/each}</div></fieldset>
{/snippet}
{#snippet slider(id:string,title:string,low:string,high:string,min:number,max:number,step:number,value:number,choose:(value:number)=>void)}
  <div class="photo-slider"><label for={id}>{title}</label><input {id} type="range" {min} {max} {step} {value} disabled={busy} onchange={event=>choose(event.currentTarget.valueAsNumber)}/><span aria-hidden="true"><i>{low}</i><i>{high}</i></span></div>
{/snippet}
<StageDialog id="photo-title" title="Foto der Planung" closeLabel="Foto schließen" onclose={close}>
  {#snippet stage()}
    <div class="photo-stage" style:--photo-ratio={chosen.width/chosen.height} aria-busy={!finished}>
      <canvas bind:this={canvas!} class:waiting={!visible} aria-label="Foto der Planung im gewählten Format"></canvas>
      {#if !visible&&!problem}<p class="photo-wait" role="status">Das Foto wird aufgenommen …</p>{/if}
    </div>
    <div class="photo-progress" class:done={finished}><progress max={exposures} value={taken} aria-label="Bildqualität"></progress><span>{finished?'Fertig':visible?'Schatten und Kanten werden feiner':'Wird vorbereitet'}</span></div>
  {/snippet}

  {#if problem}<p class="message stop" role="alert"><Icon name="alert" size={18}/>{problem}</p>{:else if note}<p class="message" role="status"><Icon name="check" size={18}/>{note}</p>{/if}
  {#if director?.available}<form class="photo-wish" onsubmit={event=>{event.preventDefault();void ask();}}>
    <label for="photo-wish">Wie soll das Foto wirken?</label>
    <textarea id="photo-wish" rows="2" maxlength="600" placeholder={`Zum Beispiel: ${ideas[0]}`} bind:value={wish} disabled={asking}></textarea>
    {#if !wish.trim()}<div class="photo-ideas">{#each ideas as idea}<button type="button" onclick={()=>{wish=idea;void ask();}} disabled={asking}><Icon name="spark" size={16}/>{idea}</button>{/each}</div>{:else}<label class="tick"><input type="checkbox" bind:checked={look} disabled={asking||!visible}/><span>Dieses Foto zur Beurteilung mitsenden</span></label>
    <button type="submit" class="btn" disabled={asking||busy||wish.trim().length<3}>{asking?'Licht und Blick werden gewählt …':'Licht und Blick wählen lassen'}</button>{/if}
    <p class="quiet">Claude stellt nur Kamera und Licht ein. Steine und Maße bleiben wie geplant. {look?'Das Foto mit sichtbarer Inschrift wird an Claude übertragen.':'Namen und Inschriften werden nicht übertragen.'}</p>
    {#if askProblem}<p class="message stop" role="alert">{askProblem}</p>{:else if answer}<div class="photo-answer" role="status"><p>{answer.explanation}</p>{#if answer.cannot}<p>{answer.cannot}</p>{/if}{#if before}<button type="button" class="btn small" onclick={undo} disabled={busy}>Vorherige Einstellung</button>{/if}</div>{/if}
  </form>{/if}
  {@render choices('Blickwinkel','photo-view',views,direction.view,setView)}
  {@render choices('Licht','photo-light',lights,direction.light,key=>set({light:key}))}
  {@render choices('Format','photo-format',photoFormats,direction.format,key=>set({format:key}))}
  <details class="more"><summary>Genauer einstellen</summary><div>
    {@render slider('photo-closeness','Abstand','Weiter weg','Näher',.6,2.5,.1,direction.closeness,value=>set({closeness:value}))}
    {@render slider('photo-turn','Drehen','Links','Rechts',-75,75,5,direction.turnDeg,value=>set({turnDeg:value}))}
    {@render slider('photo-raise','Kamerahöhe','Tiefer','Höher',-10,45,5,direction.raiseDeg,value=>set({raiseDeg:value}))}
    {@render slider('photo-brightness','Helligkeit','Dunkler','Heller',-1,1,.1,direction.brightness,value=>set({brightness:value}))}
    {@render choices('Licht kommt','photo-side',photoSides,direction.side,key=>set({side:key}))}
    {@render choices('Hintergrund','photo-focus',photoFocuses,direction.focus,key=>set({focus:key}))}
    {#if !inStudio}<label class="tick"><input type="checkbox" checked={direction.decoration} disabled={busy} onchange={event=>set({decoration:event.currentTarget.checked})}/><span>Bepflanzung und Dekoration zeigen</span></label>{/if}
    {#if director&&!director.available}<p class="quiet">Licht und Blick lassen sich auch mit Worten beschreiben, sobald die KI in der Verwaltung verbunden ist.</p>{/if}
  </div></details>
  {#if changed}<button type="button" class="text-link" onclick={()=>{direction=start;answer=null;before=null;void take();}} disabled={busy||asking}>Alles zurücksetzen</button>{/if}

  {#snippet foot()}
    <p>Zum Zeigen, nicht verbindlich: Farben und Steinbild können abweichen.</p>
    <button type="button" class="btn" onclick={()=>download('image/png')} disabled={busy||!visible}>Als PNG speichern</button><button type="button" class="btn" class:primary={!onkeep} onclick={()=>download('image/jpeg')} disabled={busy||!visible}>Als JPG speichern</button>{#if onkeep}<button type="button" class="btn primary" onclick={keep} disabled={busy||!visible}>{busy?'Wird abgelegt …':'In der Planung ablegen'}</button>{/if}
  {/snippet}
</StageDialog>
<style>
  .photo-stage { position: relative; display: grid; place-items: center; flex: 1; min-height: 0; margin: 20px 20px 0; container-type: size; }
  canvas { display: block; width: min(100cqw, 100cqh * var(--photo-ratio)); height: auto; aspect-ratio: var(--photo-ratio); border-radius: 3px; box-shadow: 0 1px 2px #1d1f1e2e, 3px 10px 26px #1d1f1e26; transition: opacity var(--move-slow) var(--ease); } canvas.waiting { opacity: 0; }
  .photo-wait { position: absolute; margin: 0; color: var(--muted); font-size: 1.0625rem; }
  .photo-progress { display: flex; flex: none; align-items: center; gap: 14px; min-height: 56px; padding: 0 24px; color: var(--muted); font-size: 1rem; }
  progress { flex: 1; min-width: 60px; height: 6px; overflow: hidden; border: 0; border-radius: 3px; appearance: none; background: var(--well); } progress::-webkit-progress-bar { background: var(--well); } progress::-webkit-progress-value { background: var(--forest); transition: width var(--move) linear; } progress::-moz-progress-bar { background: var(--forest); } .done progress { visibility: hidden; }
  .photo-wish { display: grid; gap: 10px; padding-bottom: 22px; border-bottom: 1px solid var(--line-soft); } .photo-wish > label:first-child, .photo-slider label { font-weight: 550; } .photo-wish .btn { justify-self: start; }
  textarea { width: 100%; min-height: 76px; padding: 11px 13px; box-sizing: border-box; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: var(--ink); font: inherit; font-size: 1rem; line-height: 1.45; resize: vertical; }
  .photo-ideas { display: grid; gap: 6px; } .photo-ideas button { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 8px 12px; border-radius: var(--radius-control); background: var(--wash); font-size: 1rem; line-height: 1.35; text-align: left; } .photo-ideas button > :global(svg) { flex: none; color: var(--forest); }
  @media (hover: hover) { .photo-ideas button:hover:not(:disabled) { background: var(--accent-wash); } }
  .photo-answer { display: grid; justify-items: start; gap: 10px; padding: 13px 15px; border-radius: var(--radius-control); background: var(--accent-wash); font-size: 1rem; line-height: 1.5; }
  .photo-slider { display: grid; gap: 4px; } .photo-slider input { width: 100%; min-height: 32px; margin: 0; padding: 0; border: 0; background: transparent; accent-color: var(--forest); } .photo-slider span { display: flex; justify-content: space-between; color: var(--muted); font-size: var(--type-note); } .photo-slider i { font-style: normal; }
  .text-link { align-self: flex-start; min-height: 44px; }
  button:focus-visible, textarea:focus-visible, .photo-slider input:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (max-width: 860px) { .photo-stage { margin: 10px 10px 0; } .photo-progress { min-height: 40px; padding: 0 14px; font-size: var(--type-note); } .photo-slider input { min-height: 44px; } }
</style>
