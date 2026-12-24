<script lang="ts">
 import {onDestroy,onMount,untrack,tick} from 'svelte';
 import {invalidateAll} from '$app/navigation';
 import {localPlanCard} from '@schubert/geometry';
 import type {AppData} from '#lib/client/types.ts';
 import type {AssistantSource} from '#lib/client/assistant.ts';
 import {sourceReady} from '#lib/client/assistant.ts';
 import {uploadOriginal} from '#lib/client/uploads.ts';
 import {command,request,statuses,permitted} from '#lib/client/api.ts';
 import ReferencePicker from '../ReferencePicker.svelte';
 import PlanImage from '../PlanImage.svelte';
 import Icon from '../Icon.svelte';
 import ManufacturerPicker from './ManufacturerPicker.svelte';
 import StageDialog from './StageDialog.svelte';
 import FileDrop from './FileDrop.svelte';
 /** Turns the saved plan or a photo into a realistic picture. The picture's basis or result is the stage; costs come last and need a yes. */
 let {data,revisionId,jobs=[],intent='plan',initialPrompt='',initialSources=[],designKind='memorial',onclose}:{data:AppData;revisionId:string;jobs?:any[];intent?:'plan'|'photo';initialPrompt?:string;initialSources?:AssistantSource[];designKind?:string;onclose:()=>void}=$props();
 let errorElement=$state<HTMLParagraphElement>();
 let mode=$state<'plan'|'photo'>(untrack(()=>intent)),prompt=$state(untrack(()=>initialPrompt.slice(0,2000))),quality=$state<'low'|'medium'|'high'>('medium'),size=$state<'1024x1024'|'1536x1024'|'1024x1536'>('1536x1024');
 let rightsBasis=$state<'own_content'|'licensed_document'>('own_content'),rightsId=$state(''),statement=$state(''),rightsConfirmed=$state(false);
 let sources:AssistantSource[]=$state(untrack(()=>initialSources.slice(0,intent==='photo'?2:1).map(source=>({...source})))),busy=$state(false),refreshing=$state(false),error=$state(''),quote:any=$state(null),quotedFor=$state(''),accepted=$state(false),submittedId=$state('');
 let pictures:Record<string,string>=$state({}),libraryOpen=$state(false),styleOpen=$state(untrack(()=>intent==='plan'&&initialSources.length>0));
 // Whoever comes back wants to see the picture that was made; whoever brings a wish or a photo wants to go on with it.
 let view=$state<'new'|'results'>(untrack(()=>jobs.length&&intent==='plan'&&!initialPrompt&&!initialSources.length?'results':'new')),jobId=$state('');
 const planPhotos=$derived((data.related?.plan_images??[]).filter((image:any)=>image.status==='available'&&image.version_id&&/^Foto \d/.test(String(image.name))).slice(0,6));
 const planPhoto=$derived(mode==='plan'?planPhotos.find((photo:any)=>photo.id===sources[0]?.documentId):undefined);
 const revision=$derived(data.related?.revisions?.find((row:any)=>row.id===revisionId));
 const card=$derived.by(()=>{try{return revision?.snapshot?localPlanCard(revision.snapshot,data.related?.materials??[],{text:true,joints:60}):null;}catch{return null;}});
 const input=$derived({revision_id:revisionId,intent:mode,prompt:prompt.trim(),quality,size,reference_document_ids:sources.map(row=>row.documentId),reference_preview_job_ids:sources.map(row=>row.preview?.job_id??''),rights_basis:rightsBasis,...(rightsBasis==='licensed_document'?{rights_evidence_version_id:rightsId}:{}),rights_statement:rightsBasis==='own_content'?'Ich bestätige, dass ich die ausgewählten eigenen Fotos und Entwürfe für diese KI-Bildbearbeitung verwenden und an OpenAI übermitteln darf.':statement.trim()});
 const fingerprint=$derived(JSON.stringify(input));
 // Shown on the first screen: without a configured image service no paid image job can be started.
 const imageAvailable=$derived(Boolean((data.related?.image_generation as {available?:boolean}|undefined)?.available??data.integrations?.media?.available));
 const qualities=[{key:'low',name:'Schnell'},{key:'medium',name:'Ausgewogen'},{key:'high',name:'Sehr fein'}] as const,sizes=[{key:'1536x1024',name:'Quer',ratio:'3/2'},{key:'1024x1536',name:'Hoch',ratio:'2/3'},{key:'1024x1024',name:'Quadrat',ratio:'1'}] as const;
 const hints=$derived(designKind==='room_plan'?['Warm & natürlich','Klar & minimalistisch','Licht & Material prüfen']:['Ruhig & natürlich','Material nah zeigen','Harmonisch bepflanzen']);
 const documents=$derived(permitted(data,'documents'));
 const job=$derived(jobs.find(row=>row.id===jobId)??jobs[0]),open=(row:any)=>['pending','queued','running','retry','submitted'].includes(row?.status);
 let looks=$state(0);
 $effect(()=>{if(quote&&quotedFor!==fingerprint){quote=null;accepted=false;}});
 $effect(()=>{if(error)void tick().then(()=>{errorElement?.focus({preventScroll:true});errorElement?.scrollIntoView({block:'nearest'});});});
 // While a picture is being made and the dialog is open, look a few times with growing pauses.
 $effect(()=>{if(view!=='results'||!open(job)||looks>=8)return;const timer=setTimeout(()=>{looks++;void refresh();},Math.min(45000,8000*1.4**looks));return()=>clearTimeout(timer);});
 const waits=new Map<string,AbortController>();
 onMount(()=>{for(const row of sources)if(row.includeImage&&!row.preview?.job_id&&row.documentId)void prepare(row);});
 onDestroy(()=>{for(const wait of waits.values())wait.abort();});
 const pause=(signal:AbortSignal,ms:number)=>new Promise<void>((resolve,reject)=>{const stop=()=>{clearTimeout(id);reject(new Error('stop'));};const id=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},ms);signal.addEventListener('abort',stop,{once:true});});
 /** Brings the chosen picture into the size the service needs. Runs by itself after the choice; „Noch einmal“ goes on after a break. */
 async function prepare(source:AssistantSource,again=false){
  const row=sources.find(item=>item.key===source.key);if(!row||!documents)return;waits.get(row.key)?.abort();const run=new AbortController(),signal=run.signal,until=Date.now()+90000;waits.set(row.key,run);row.working=true;row.error='';row.preview=undefined;
  try{
   if(!Number.isInteger(row.pageNumber)||Number(row.pageNumber)<1||Number(row.pageNumber)>1000)throw Error('Bitte eine Seite von 1 bis 1.000 wählen.');
   for(let wait=1600;row.uploaded;wait=Math.min(8000,wait*1.3)){row.stage='checking';const state=await request('/api/v1/ai/attachments/'+row.documentId,undefined,'GET',signal);if(state.status==='available')break;if(again&&state.can_retry){again=false;await command('documents.document.resume_processing',row.documentId,{document_version_id:state.document_version_id},state.version);}else if(state.status==='blocked'){row.stage='blocked';throw Error(state.message||'Diese Datei ist gesperrt und kann nicht verwendet werden.');}else if(state.status==='unavailable')throw Error(state.message||'Die Datei ist gespeichert, konnte aber noch nicht geprüft werden.');if(Date.now()>until)throw Error('Die Datei ist gespeichert. Ihre Prüfung dauert noch etwas.');await pause(signal,wait);}
   row.stage='preparing';row.preview=await command('documents.preview',undefined,{document_id:row.documentId,page_index:Number(row.pageNumber)-1,ai_preview:false,ai_reading:false});
   for(let wait=1600;row.preview?.status!=='completed';wait=Math.min(8000,wait*1.3)){if(['failed','unavailable','cancelled'].includes(row.preview?.status))throw Error(row.preview?.message||'Dieses Bild konnte nicht vorbereitet werden.');if(Date.now()>until)throw Error('Das Bild wird noch vorbereitet. Sehen Sie gleich noch einmal nach.');await pause(signal,wait);row.preview=await request('/api/v1/planning/source-preview/'+row.preview!.job_id,undefined,'GET',signal);}
   row.stage='ready';
  }catch(problem){if(!signal.aborted){if(row.stage!=='blocked')row.stage='paused';row.error=(problem as Error).message;}}
  finally{if(waits.get(row.key)===run){waits.delete(row.key);row.working=false;}}
 }
 const preparedUrl=(row?:AssistantSource)=>row&&(row.preview?.status==='completed'&&row.preview.document_id&&row.preview.document_version_id?`/api/v1/documents/${row.preview.document_id}/download?version=${row.preview.document_version_id}&inline=1`:pictures[row.key]);
 function use(documentId:string,name:string,picture='',place=sources.length,uploaded=false){const row:AssistantSource={key:crypto.randomUUID(),documentId,name,pageNumber:1,includeImage:true,...(uploaded?{uploaded:true}:{})};if(picture)pictures[row.key]=picture;const next=[...sources];for(const old of next.splice(place,1,row))waits.get(old.key)?.abort();sources=next;error='';void prepare(row);}
 function drop(row:AssistantSource){waits.get(row.key)?.abort();sources=sources.filter(item=>item.key!==row.key);}
 function choosePhoto(photo:any){if(!photo||sources[0]?.documentId===photo.id){sources=photo?[]:planPhoto?[]:sources;return;}use(photo.id,photo.name,`/api/v1/document-versions/${photo.version_id}/image`,0);}
 function setMode(next:'plan'|'photo'){if(mode===next)return;mode=next;error='';if(next==='plan'&&sources.length>1)sources=sources.slice(0,1);}
 const paged=(row:AssistantSource)=>!pictures[row.key]&&!/\.(jpe?g|png|webp|tiff?)$/i.test(row.name);
 function validate(){
  if(input.prompt.length<8)throw Error('Beschreiben Sie mit mindestens acht Zeichen, wie das Bild aussehen soll.');
  if(!rightsConfirmed)throw Error('Bestätigen Sie noch, dass Sie die Inhalte verwenden dürfen.');
  if(rightsBasis==='licensed_document'&&(!rightsId||statement.trim().length<20))throw Error('Wählen Sie den Nachweis der Erlaubnis und schreiben Sie dazu, was erlaubt ist.');
  if(mode==='photo'&&!sources.length)throw Error('Wählen Sie zuerst das Foto, das geändert werden soll.');
  if(sources.length>(mode==='plan'?1:2)||sources.some(row=>!row.includeImage||!sourceReady(row,1440)||!row.preview?.job_id))throw Error('Ein gewähltes Bild ist noch nicht vorbereitet. Warten Sie kurz oder entfernen Sie es.');
 }
 async function uploadPhoto(file:File,place:number){if(busy)return;busy=true;error='';try{const result=await uploadOriginal(file,'planning_project',data.detail?.id),doc=result.document??result,id=doc.id??doc.document_id;if(id)use(id,file.name,file.type.startsWith('image/')&&file.type!=='image/tiff'?URL.createObjectURL(file):'',place,true);await invalidateAll();}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
 async function estimate(event:SubmitEvent){event.preventDefault();error='';busy=true;quote=null;accepted=false;try{validate();const key=fingerprint,result=await command('planning.visualization.quote',undefined,input);if(fingerprint===key){quote=result;quotedFor=key;await tick();document.getElementById('visualization-cost')?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
 async function generate(){error='';if(!quote||quotedFor!==fingerprint||!accepted||!imageAvailable)return;busy=true;try{validate();const result=await command('planning.visualization.request',quote.id,{...input,cost_acknowledged:true,approved_maximum:quote.estimatedMaxCost,request_hash:quote.requestHash},Number(quote.version));submittedId=result.id;quote=null;accepted=false;await invalidateAll();jobId=result.id;looks=0;view='results';}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
 async function refresh(){refreshing=true;error='';try{await invalidateAll();}catch(problem){error=(problem as Error).message;}finally{refreshing=false;}}
 function cost(value:unknown){const number=Number(value);return Number.isFinite(number)?new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:6}).format(number):'–';}
 /** Rounded up to whole cents; the exact amount stands under „Einzelheiten“. */
 function roundedCost(value:unknown){const number=Number(value);return Number.isFinite(number)?new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Math.ceil(number*100-1e-9)/100):'–';}
 function download(job:any){const result=job?.result;return result?.documentId&&result.documentVersionId?`/api/v1/documents/${result.documentId}/download?version=${result.documentVersionId}`:null;}
 function planInscriptions(job:any){const revision=data.related?.revisions?.find((row:any)=>row.id===(job.revision_id??job.result?.revisionId));return (revision?.snapshot?.elements??[]).filter((element:any)=>element.kind==='inscription'&&element.phase!=='demolition').map((element:any)=>({id:element.id,text:element.exactText}));}
 async function continueImage(job:any){mode='photo';view='new';sources=[];use(job.result.documentId,'Bisheriges Bild',download(job)!+'&inline=1',0);prompt='';quote=null;accepted=false;submittedId='';await tick();document.getElementById('visualization-prompt')?.focus();}
 function useHint(hint:string){prompt=[prompt,hint+'. Fotorealistisch, mit natürlichen Materialien, glaubwürdigem Licht und ruhigen Proportionen.'].filter(Boolean).join('\n').slice(0,2000);}
</script>

{#snippet source(row:AssistantSource,name:string)}
 <div class="source"><span class="thumb">{#if preparedUrl(row)}<img src={preparedUrl(row)} alt=""/>{:else}<Icon name="image" size={22}/>{/if}</span><div><strong>{name}</strong><span class="quiet file-name">{row.name}</span>{#if row.error}<span class="wrong" role="alert">{row.error}</span>{:else}<span class="quiet" role="status">{row.working?(row.stage==='checking'?'Wird geprüft …':'Wird vorbereitet …'):sourceReady(row,1440)?'Bereit':'Noch nicht vorbereitet'}</span>{/if}</div><button type="button" class="drop" aria-label={row.name+' entfernen'} onclick={()=>drop(row)}><Icon name="trash" size={18}/></button>
  {#if paged(row)||row.error||!row.working&&!sourceReady(row,1440)}<div class="again">{#if paged(row)}<label for={'visualization-page-'+row.key}>Seite im PDF</label><input id={'visualization-page-'+row.key} type="number" min="1" max="1000" bind:value={row.pageNumber} onchange={()=>void prepare(row)}/>{/if}{#if row.error&&row.stage!=='blocked'||!row.working&&!row.error&&!sourceReady(row,1440)}<button type="button" class="btn small" onclick={()=>void prepare(row,true)}>Noch einmal</button>{/if}</div>{/if}
 </div>
{/snippet}
{#snippet pick(place:number,label:string)}
 <div class="field"><label for={'visualization-file-'+place}>{label}</label><ReferencePicker id={'visualization-file-'+place} reference="documents" value="" initial={(data.lookups?.documents??[]) as any} onchange={(value:string,choice:any)=>{if(value)use(value,choice?.name??'Ausgewählte Datei','',place);}}/></div>
 {#if permitted(data,'planning')}<button type="button" class="text-link" onclick={()=>libraryOpen=true}>Bild vom Hersteller nehmen</button>{/if}
{/snippet}

<StageDialog id="visualization-title" title="Realistisches Bild erstellen" closeLabel="Bildstudio schließen" locked={busy} {onclose}>
 {#snippet lead()}{#if jobs.length}<div class="tray" role="group" aria-label="Ansicht"><button type="button" aria-pressed={view==='new'} onclick={()=>view='new'}>Neues Bild</button><button type="button" aria-pressed={view==='results'} onclick={()=>view='results'}>Fertige Bilder <i>{jobs.length}</i></button></div>{/if}{/snippet}
 {#snippet stage()}
  {#if view==='results'&&job}
   <div class="show">{#if download(job)}<a href={download(job)!+'&inline=1'} target="_blank" rel="noreferrer" data-sveltekit-reload aria-label="Bild groß ansehen"><img src={download(job)!+'&inline=1'} alt="Gespeichertes realistisches Bild der Planung"/></a>{:else if open(job)}<div class="making" role="status"><div class="blank"></div><p><strong>Ihr Bild entsteht.</strong> Das dauert meist ein bis zwei Minuten. Sie können das Fenster schließen; das Bild bleibt hier gespeichert.</p></div>{:else}<div class="making"><Icon name="alert" size={30}/><p>Aus diesem Auftrag ist kein Bild entstanden.</p></div>{/if}</div>
   {#if jobs.length>1}<div class="strip" role="group" aria-label="Fertige Bilder">{#each jobs as row,index (row.id)}<button type="button" aria-pressed={row===job} aria-label={`Bild ${jobs.length-index}: ${statuses[row.status]??'Stand unbekannt'}`} onclick={()=>jobId=row.id}>{#if download(row)}<img src={download(row)!+'&inline=1'} alt="" loading="lazy"/>{:else}<Icon name={open(row)?'refresh':'alert'} size={20}/>{/if}</button>{/each}</div>{/if}
  {:else if mode==='photo'&&!sources.length}
   {#if documents}<div class="start"><FileDrop big label="Foto für die Bildbearbeitung hochladen" title="Foto hier ablegen" hint="Zum Beispiel die Grabstelle oder das Bad des Kunden. JPG, PNG, WebP oder PDF bis 40 MB. Das Original bleibt erhalten." accept=".png,.jpg,.jpeg,.webp,.pdf" {busy} onfile={file=>void uploadPhoto(file,0)}/></div>{:else}<div class="show"><div class="making"><Icon name="lock" size={28}/><p>Zum Hochladen von Fotos fehlt Ihnen das Recht für Dokumente.</p></div></div>{/if}
  {:else}
   <div class="show">{#if mode==='photo'||planPhoto}{@const url=preparedUrl(sources[0])}{#if url}<img src={url} alt={'Grundlage: '+sources[0]!.name}/>{:else}<div class="making" role="status"><div class="blank"></div><p>{sources[0]?.error||'Das Foto wird vorbereitet …'}</p></div>{/if}{:else if card}<div class="plan"><PlanImage {card} size="l" kind={designKind}/></div>{:else}<div class="making"><Icon name="image" size={30}/><p>Speichern Sie die Planung einmal. Dann ist ihre Ansicht hier die Grundlage.</p></div>{/if}</div>
   {#if mode==='plan'&&planPhotos.length}<div class="strip" role="group" aria-label="Grundlage für das Bild"><button type="button" aria-pressed={!planPhoto} aria-label="Planansicht als Grundlage" onclick={()=>choosePhoto(null)}><PlanImage {card} size="l" kind={designKind}/></button>{#each planPhotos as photo (photo.id)}<button type="button" aria-pressed={planPhoto===photo} aria-label={'Als Grundlage verwenden: '+photo.name} onclick={()=>planPhoto!==photo&&choosePhoto(photo)}><img src={`/api/v1/document-versions/${photo.version_id}/image`} alt="" loading="lazy"/></button>{/each}<p>{planPhoto?'Blick und Oberfläche kommen aus Ihrem 3D-Foto.':'Mit einem Foto aus der 3D-Ansicht wird das Bild am genauesten.'}</p></div>{/if}
  {/if}
 {/snippet}

 {#if error}<p bind:this={errorElement} class="message stop" role="alert" tabindex="-1"><Icon name="alert" size={18}/>{error}</p>{/if}
 {#if view==='results'&&job}
  <div class="state"><h3>{statuses[job.status]??'Stand unbekannt'}</h3><p class="quiet">{job.revision_id===revisionId?'Zeigt den aktuellen Stand der Planung.':'Zeigt einen früheren Stand der Planung.'}</p>{#if job.result?.actualCost!==undefined}<p class="quiet">Hat {cost(job.result.actualCost)} USD gekostet.</p>{/if}</div>
  {#if job.last_error}<p class="message stop">{job.last_error}</p>{/if}
  {#if open(job)}<button type="button" class="btn self" disabled={refreshing||busy} onclick={refresh}><Icon name="refresh" size={18}/>{refreshing?'Wird nachgesehen …':'Jetzt nachsehen'}</button>{/if}
  {#if download(job)}
   {#if job.result?.protectedContentRequiresComposite}<p class="message warn"><Icon name="alert" size={18}/>Auf dem Stein steht eine vorhandene Inschrift. Setzen Sie erst das echte Foto davon ein, bevor Kunden das Bild sehen.</p>{/if}
   {#if planInscriptions(job).length}<section class="wording"><h3>Stimmt die Schrift im Bild?</h3><p class="quiet">So steht es im Plan. Vergleichen Sie jeden Buchstaben, bevor Sie das Bild weitergeben.</p>{#each planInscriptions(job) as inscription (inscription.id)}<blockquote>{inscription.text}</blockquote>{/each}</section>{/if}
   <button class="btn self" type="button" disabled={busy} onclick={()=>continueImage(job)}><Icon name="edit" size={18}/>Dieses Bild weiterbearbeiten</button>
  {/if}
 {:else}
  {#if !imageAvailable}<div class="message warn" role="status"><Icon name="alert" size={18}/><span>Die Bilderstellung ist noch nicht eingerichtet.{#if permitted(data,'admin.integrations')}{' '}<a href="/settings?tab=integrations">Jetzt einrichten</a>{/if}</span></div>{/if}
  <form id="visualization-form" onsubmit={estimate}><fieldset class="all" disabled={busy}>
   <div class="modes" role="group" aria-label="Woraus soll das Bild entstehen?"><button type="button" aria-pressed={mode==='plan'} onclick={()=>setMode('plan')}><Icon name="image" size={20}/>Aus dem Plan</button><button type="button" aria-pressed={mode==='photo'} onclick={()=>setMode('photo')}><Icon name="camera" size={20}/>Foto bearbeiten</button></div>
   {#if mode==='photo'}{#if sources[0]}{@render source(sources[0],'Ihr Foto')}{:else}<div class="choose">{@render pick(0,'Oder ein vorhandenes Bild')}</div>{/if}{:else if planPhoto&&sources[0]?.error}{@render source(sources[0],'3D-Foto')}{/if}
   <div class="field"><label for="visualization-prompt">{mode==='photo'?'Was soll sich am Foto ändern?':'Wie soll das Bild wirken?'}</label><textarea id="visualization-prompt" bind:value={prompt} minlength="8" maxlength="2000" rows="3" required placeholder={mode==='photo'?'Zum Beispiel: Stein und Umgebung bleiben. Die neue Inschrift kleiner und mittig unter die vorhandenen Namen setzen.':designKind==='room_plan'?'Zum Beispiel: Blick vom Eingang, warmer Naturstein, Tageslicht. Der Raum bleibt wie geplant.':'Zum Beispiel: dunkler Granit mit feiner Struktur, ruhige Bepflanzung, weiches Morgenlicht.'}></textarea><div class="hints">{#each hints as hint}<button type="button" onclick={()=>useHint(hint)}>{hint}</button>{/each}</div></div>
   <fieldset class="picks shapes"><legend>Bildformat</legend><div>{#each sizes as option}<label><input type="radio" name="visualization-size" value={option.key} bind:group={size}/><span><i style:aspect-ratio={option.ratio}></i>{option.name}</span></label>{/each}</div></fieldset>
   <fieldset class="picks"><legend>Qualität</legend><div>{#each qualities as option}<label><input type="radio" name="visualization-quality" value={option.key} bind:group={quality}/><span>{option.name}</span></label>{/each}</div></fieldset>
   {#if documents&&!planPhoto&&(mode==='plan'||sources[0])}{@const place=mode==='plan'?0:1}<details class="more" bind:open={styleOpen}><summary>Material oder Stil zeigen</summary><div>{#if sources[place]}{@render source(sources[place]!,'Vorbild für Material oder Stil')}{:else}<FileDrop label="Vorbild für Material oder Stil hochladen" title="Bild ablegen oder auswählen" hint="Zum Beispiel ein Foto des Steins" accept=".png,.jpg,.jpeg,.webp,.pdf" {busy} onfile={file=>void uploadPhoto(file,place)}/>{@render pick(place,'Oder ein vorhandenes Bild')}{/if}</div></details>{/if}
   <div class="rights"><label class="tick"><input type="checkbox" checked={rightsBasis==='licensed_document'} onchange={event=>{rightsBasis=event.currentTarget.checked?'licensed_document':'own_content';rightsConfirmed=false;}}/><span>Es sind Bilder von anderen dabei</span></label>
    {#if rightsBasis==='licensed_document'}<div class="field"><label for="visualization-rights">Nachweis der Erlaubnis</label><ReferencePicker id="visualization-rights" reference="document-versions" value={rightsId} initial={(data.related?.documents??[]).map((d:any)=>({id:d.version_id??d.document_version_id??d.id,name:d.name??d.original_name??'Nachweis'}))} required onchange={value=>rightsId=value}/></div><div class="field"><label for="visualization-scope">Was ist erlaubt?</label><textarea id="visualization-scope" bind:value={statement} minlength="20" maxlength="3000" rows="2" required placeholder="Zum Beispiel: Die Bilder dürfen für dieses Angebot bearbeitet werden."></textarea></div>{/if}
    <label class="tick"><input type="checkbox" bind:checked={rightsConfirmed} required/><span>Ich darf die ausgewählten Inhalte dafür verwenden und an OpenAI senden.</span></label></div>
  </fieldset></form>
  {#if quote}<section class="cost" id="visualization-cost" aria-labelledby="cost-title"><h3 id="cost-title">Kostet voraussichtlich bis zu {roundedCost(quote.estimatedMaxCost)} {quote.currency}</h3><p>Abgerechnet wird nach Verbrauch. Der Betrag ist vorsichtig geschätzt und kein Festpreis.</p>{#if quote.protectedContent}<p class="message warn"><Icon name="alert" size={18}/>Im Plan steht eine vorhandene Inschrift. Das Bild ist deshalb zuerst nur für Sie.</p>{/if}<label class="tick"><input type="checkbox" bind:checked={accepted} disabled={busy}/><span>Ja, dieses eine Bild kostenpflichtig erstellen</span></label><details class="more"><summary>Einzelheiten</summary><div><p class="quiet">Vorgemerkt werden {cost(quote.estimatedMaxCost)} {quote.currency}. {quote.size} Bildpunkte, erstellt mit {quote.preferredModel}.{#if quote.fallbackModel} Ist es nicht erreichbar: {quote.fallbackModel}.{/if} Nach einem unklaren Ergebnis startet nichts von selbst noch einmal.</p></div></details></section>{/if}
 {/if}

 {#snippet foot()}
  {#if view==='results'&&job}<p>Ein Bild zum Zeigen, keine technische Zeichnung.</p><button type="button" class="btn" onclick={()=>view='new'}>Neues Bild</button>{#if download(job)}<a class="btn primary" href={download(job)!} download data-sveltekit-reload><Icon name="download" size={18}/>Herunterladen</a>{/if}
  {:else if quote}<p>{!imageAvailable?'Die Bilderstellung ist noch nicht eingerichtet.':accepted?'Das Bild erscheint danach hier.':'Bestätigen Sie noch die Kosten.'}</p><button type="button" class="btn primary" disabled={busy||!accepted||!imageAvailable} onclick={generate}>{busy?'Wird gestartet …':'Bild jetzt erstellen'}</button>
  {:else}<p>Es entstehen noch keine Kosten.</p><button type="submit" form="visualization-form" class="btn primary" disabled={busy}>{busy?'Einen Moment …':'Kosten prüfen'}</button>{/if}
 {/snippet}
</StageDialog>
{#if libraryOpen}<ManufacturerPicker studio={data.detail?.kind??'both'} purpose="ai" onchoose={asset=>use(asset.document_id,asset.name,'',mode==='photo'&&sources[0]?1:0)} onclose={()=>libraryOpen=false}/>{/if}

<style>
 .tray { display: inline-flex; gap: 2px; padding: 3px; border-radius: calc(var(--radius-control) + 2px); background: var(--well); box-shadow: var(--pressed); }
 .tray button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 6px 16px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; font-weight: 500; } .tray button[aria-pressed=true] { background: var(--surface-raised); color: var(--ink); font-weight: 600; box-shadow: var(--bevel), var(--contact); } .tray i { font-style: normal; font-variant-numeric: tabular-nums; color: var(--muted); }
 .show { display: grid; flex: 1; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; min-height: 0; padding: 24px; container-type: size; } .show > a { display: contents; } .show img { display: block; max-width: 100%; max-height: 100%; min-height: 0; object-fit: contain; border-radius: 3px; box-shadow: 0 1px 2px #1d1f1e2e, 3px 10px 26px #1d1f1e26; }
 /* The plan picture is 4:3 and always shown whole, on a low screen as well. */ .plan { width: min(100cqw, 780px, 100cqh * 4 / 3); } .plan > :global(.plan-image) { background: none; } .start { flex: 1; min-height: 0; padding: 28px; }
 .making { display: grid; justify-items: center; gap: 18px; text-align: center; } .making p { max-width: 44ch; margin: 0; font-size: 1.0625rem; line-height: 1.5; } .making p strong { display: block; font: 620 var(--type-section)/1.35 var(--font-display); }
 .blank { width: 210px; aspect-ratio: 3 / 2; border-radius: 3px; background: linear-gradient(100deg, transparent 38%, rgb(255 255 255 / .75) 50%, transparent 62%) 0 0 / 260% 100% no-repeat, #ddd9d1; box-shadow: var(--contact); animation: light-over 1.9s linear infinite; } @keyframes light-over { from { background-position: 130% 0, 0 0; } to { background-position: -60% 0, 0 0; } }
 .strip { display: flex; flex: none; align-items: center; gap: 10px; padding: 12px 24px 16px; overflow-x: auto; } .strip button { display: grid; place-items: center; flex: none; width: 92px; height: 66px; overflow: hidden; border-radius: 6px; background: var(--well); color: var(--muted); box-shadow: inset 0 0 0 1px var(--line); } .strip img { width: 100%; height: 100%; object-fit: cover; } .strip button[aria-pressed=true] { outline: 3px solid var(--forest); outline-offset: 1px; } .strip p { min-width: 180px; margin: 0 0 0 8px; color: var(--muted); font-size: 1rem; line-height: 1.4; }
 .all { display: grid; gap: 18px; min-width: 0; margin: 0; padding: 0; border: 0; }
 .modes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .modes button { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 52px; padding: 8px 6px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); font-size: 1rem; line-height: 1.25; } .modes button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); color: var(--forest); font-weight: 600; }
 textarea { line-height: 1.5; } .hints { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; } .hints button { min-height: 44px; padding: 6px 12px; border-radius: var(--radius-control); background: var(--wash); font-size: var(--type-note); }
 .shapes i { width: 22px; max-height: 24px; border: 2px solid currentcolor; border-radius: 2px; box-sizing: border-box; } .shapes label:nth-child(2) i { width: 16px; } .shapes label:nth-child(3) i { width: 20px; }
 .source { display: grid; grid-template-columns: 76px minmax(0, 1fr) 44px; gap: 8px 14px; align-items: center; } .source > div:not(.again) { display: grid; min-width: 0; } .source strong { font-weight: 600; } .file-name { overflow-wrap: anywhere; } .wrong { color: var(--danger); font-size: var(--type-note); line-height: 1.4; } .thumb { display: grid; place-items: center; width: 76px; height: 58px; overflow: hidden; border-radius: 5px; background: var(--well); color: var(--muted); } .thumb img { width: 100%; height: 100%; object-fit: cover; }
 .again { grid-column: 2 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .again input { width: 78px; min-height: 44px; padding: 8px 10px; box-sizing: border-box; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); color: var(--ink); font: inherit; }
 .drop { display: grid; place-items: center; width: 44px; height: 44px; border-radius: var(--radius-control); color: var(--muted); }
 .choose { display: grid; gap: 6px; } .self, .text-link { align-self: flex-start; justify-self: start; min-height: 44px; }
 .rights { display: grid; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line-soft); }
 .cost { display: grid; gap: 10px; padding: 18px 18px 8px; border-radius: var(--radius-panel); background: var(--accent-wash); } .cost h3 { font-size: var(--type-section); } .cost .more { border-top-color: var(--line); }
 .state { display: grid; gap: 3px; } .state h3 { font-size: var(--type-section); } .wording { display: grid; gap: 8px; } blockquote { margin: 4px 0 0; padding: 14px 16px; border-radius: var(--radius-control); background: var(--well); font-size: 1.125rem; line-height: 1.6; white-space: pre-wrap; }
 .message a { display: inline-block; margin-block: -10px; padding-block: 10px; color: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
 button:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
 @media (max-width: 860px) { .tray { order: 3; flex: 1 0 100%; margin-right: 10px; } .tray button { flex: 1; } .show { padding: 12px; } .start { padding: 16px; } .strip { padding: 8px 12px 12px; gap: 8px; } .strip button { width: 72px; height: 52px; } .strip p { font-size: var(--type-note); } }
 @media (prefers-reduced-motion: reduce) { .blank { animation: none; } }
</style>
