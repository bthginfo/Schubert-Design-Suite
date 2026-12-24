<script lang="ts">
  import {invalidateAll} from '$app/navigation';
  import {untrack} from 'svelte';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {command} from '#lib/client/api.ts';
  import {uploadOriginal} from '#lib/client/uploads.ts';
  import Icon from '../Icon.svelte';
  import StageDialog from './StageDialog.svelte';
  import FileDrop from './FileDrop.svelte';
  /** Keeps the lettering of an existing stone in a new picture: the rendered original gives the lettering, the new picture everything around it. */
  let {revisionId,jobs=[],documents=[],onclose}:{revisionId:string;jobs?:any[];documents?:any[];onclose:()=>void}=$props();
  let sourceId=$state(''),candidateId=$state(''),rightsId=$state(''),statement=$state(''),sameCamera=$state(false),usage=$state(false),busy=$state(false),error=$state('');
  let waiting=$state<{name:string;version:string}|null>(null),looks=$state(0);
  const originals=$derived(jobs.filter(j=>j.revision_id===revisionId&&j.status==='completed'&&j.profile!=='concept'&&j.result?.maskDocumentId&&(j.result?.manifestDocumentId||j.result?.renderManifestDocumentId)));
  const candidates=$derived(documents.filter(d=>d.mime_type==='image/png'&&d.entity_type==='design_revision'&&d.entity_id===revisionId));
  const original=$derived(originals.find(job=>(job.job_run_id??job.id)===sourceId)),candidate=$derived(candidates.find(document=>(document.version_id??document.id)===candidateId));
  const picture=(job:any)=>{const id=job?.result?.documentId??job?.result?.renderDocumentId,version=job?.result?.documentVersionId??job?.result?.renderDocumentVersionId;return id?`/api/v1/documents/${id}/download?${version?'version='+version+'&':''}inline=1`:'';};
  // With a single finished original there is nothing to choose.
  $effect(()=>{const only=originals.length===1?originals[0].job_run_id??originals[0].id:'';untrack(()=>{if(only&&!sourceId)sourceId=only;});});
  $effect(()=>{if(!waiting||looks>=5)return;const timer=setTimeout(()=>void lookAgain(),3000*1.7**looks);return()=>clearTimeout(timer);});
  $effect(()=>{const arrived=waiting?.version&&candidates.some(d=>(d.version_id??d.id)===waiting!.version)?waiting.version:'';if(arrived)untrack(()=>{waiting=null;candidateId=arrived;});});
  async function lookAgain(){looks++;try{await invalidateAll();}catch(problem){error=(problem as Error).message;}}
  async function upload(file:File){busy=true;error='';try{const result=await uploadOriginal(file,'design_revision',revisionId);waiting={name:file.name,version:result.current_version_id??''};looks=0;await invalidateAll();}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
  async function submit(event:SubmitEvent){event.preventDefault();busy=true;error='';try{await command('planning.composite.request',undefined,{source_job_id:sourceId,candidate_document_version_id:candidateId,rights_evidence_version_id:rightsId,statement,same_camera_acknowledged:sameCamera,customer_concept_use_acknowledged:usage});await invalidateAll();onclose();}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
  const missing=$derived(!originals.length?'Zuerst braucht es ein berechnetes Bild mit der vorhandenen Inschrift.':!sourceId?'Wählen Sie das berechnete Bild.':!candidateId?'Es fehlt noch das neue Bild.':!rightsId?'Es fehlt noch der Nachweis der Erlaubnis.':statement.trim().length<20?'Schreiben Sie noch, was erlaubt ist (mindestens 20 Zeichen).':!sameCamera||!usage?'Bestätigen Sie noch die beiden Punkte.':'');
</script>

{#snippet pair()}
    <div class="pair">
      <figure><figcaption>Schrift bleibt von hier</figcaption>{#if original&&picture(original)}<img src={picture(original)} alt="Berechnetes Bild mit der vorhandenen Inschrift"/>{:else}<div class="slot"><Icon name="lock" size={28}/><p>Wählen Sie das berechnete Bild aus.</p></div>{/if}</figure>
      <figure><figcaption>Umgebung kommt von hier</figcaption>{#if candidate}<img src={`/api/v1/document-versions/${candidateId}/image`} alt={'Neues Bild: '+candidate.name}/>{:else if waiting}<div class="slot" role="status"><Icon name="refresh" size={28}/><p><strong>{waiting.name}</strong> ist gespeichert und wird geprüft.</p>{#if looks>=5}<button type="button" class="btn" onclick={()=>{looks=0;void lookAgain();}}>Jetzt nachsehen</button>{/if}</div>{:else}<div class="drop"><FileDrop big label="Neues Bild als PNG auswählen" title="Neues Bild hier ablegen" hint="PNG, so groß wie das berechnete Bild" accept="image/png" {busy} onfile={file=>void upload(file)}/></div>{/if}</figure>
    </div>
{/snippet}

<StageDialog id="composite-title" title="Vorhandene Inschrift im Bild erhalten" note="Die Schrift kommt unverändert aus dem berechneten Bild, alles andere aus dem neuen Bild." size={originals.length?'wide':'narrow'} stage={originals.length?pair:undefined} locked={busy} {onclose}>

  {#if error}<p class="message stop" role="alert"><Icon name="alert" size={18}/>{error}</p>{/if}
  {#if !originals.length}<p>Zuerst braucht es ein berechnetes Bild der Planung, auf dem die Inschrift schon steht.</p>
  <ol><li><strong>Inschrift aufsetzen</strong>Die vorhandene Inschrift aus ihrer Vorlage genau auf den Stein legen.</li><li><strong>Inschrift sperren</strong>Dann verschiebt sie niemand mehr aus Versehen.</li><li><strong>Bild berechnen lassen</strong>Unter „Präsentieren“. Danach geht es hier weiter.</li></ol>
  {:else}<form id="composite-form" onsubmit={submit}><fieldset class="all" disabled={busy}>
    {#if originals.length>1}<fieldset class="picks"><legend>Berechnetes Bild</legend><div>{#each originals as job,index}<label><input type="radio" name="composite-original" value={job.job_run_id??job.id} bind:group={sourceId}/><span>{job.profile==='final'?'Endfassung':'Für Kunden'} {index+1}, {job.result.width} × {job.result.height}</span></label>{/each}</div></fieldset>{/if}
    {#if candidates.length}<fieldset class="picks"><legend>Neues Bild</legend><div>{#each candidates as document}<label><input type="radio" name="composite-candidate" value={document.version_id??document.id} bind:group={candidateId}/><span>{document.name}</span></label>{/each}</div></fieldset>{#if candidateId}<FileDrop label="Anderes Bild als PNG auswählen" title="Anderes Bild wählen" accept="image/png" {busy} onfile={file=>void upload(file)}/>{/if}{/if}
    <div class="field"><label for="composite-rights">Nachweis, dass Sie das neue Bild verwenden dürfen</label><select id="composite-rights" use:searchableSelect={rightsId} bind:value={rightsId} required><option value="">Datei auswählen</option>{#each documents as document}<option value={document.version_id??document.id}>{document.name}</option>{/each}</select><a class="text-link" href="/documents" target="_blank" rel="noreferrer">Nachweis zuerst ablegen</a></div>
    <div class="field"><label for="composite-statement">Was ist erlaubt?</label><textarea id="composite-statement" bind:value={statement} minlength="20" maxlength="5000" required rows="3" placeholder="Zum Beispiel: Das Bild darf für das Angebot an Familie … bearbeitet und gezeigt werden."></textarea></div>
    <div><label class="tick"><input type="checkbox" bind:checked={sameCamera} required/><span>Beide Bilder zeigen genau denselben Ausschnitt in derselben Größe</span></label>
    <label class="tick"><input type="checkbox" bind:checked={usage} required/><span>Der Nachweis erlaubt, das Bild diesem Kunden zu zeigen</span></label></div>
  </fieldset></form>{/if}

  {#snippet foot()}{#if !originals.length}<p>Hier fehlt noch das berechnete Bild.</p><button class="btn primary" type="button" onclick={onclose}>Zurück zum Plan</button>{:else}<p>{missing||'Es entsteht ein Bild zum Zeigen, keine Freigabe und keine Zeichnung für die Werkstatt.'}</p><button class="btn primary" type="submit" form="composite-form" disabled={busy||!!missing}>{busy?'Wird gespeichert …':'Bild zusammensetzen'}</button>{/if}{/snippet}
</StageDialog>

<style>
  .pair { display: grid; flex: 1; grid-template-columns: 1fr 1fr; gap: 20px; min-height: 0; padding: 24px; }
  figure { display: flex; flex-direction: column; min-width: 0; min-height: 0; margin: 0; } figcaption { margin-bottom: 10px; font-weight: 600; }
  img { flex: 1; width: 100%; min-height: 0; object-fit: contain; }
  .slot, .drop { flex: 1; min-height: 0; } .slot { display: grid; place-content: center; justify-items: center; gap: 12px; padding: 20px; border-radius: var(--radius-panel); background: var(--well); box-shadow: inset 1px 1px 3px #1d1f1e14; text-align: center; } .slot > :global(svg) { color: var(--muted); } .slot p { margin: 0; line-height: 1.5; overflow-wrap: anywhere; }
  ol { display: grid; gap: 16px; margin: 0; padding: 0; list-style: none; counter-reset: schritt; } li { position: relative; padding-left: 44px; color: var(--muted); line-height: 1.5; counter-increment: schritt; } li::before { content: counter(schritt); position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--field-edge); color: var(--ink); font-weight: 600; } li strong { display: block; color: var(--ink); font-weight: 600; }
  .all { display: grid; gap: 20px; min-width: 0; margin: 0; padding: 0; border: 0; }
  .text-link { min-height: 44px; }
  @media (max-width: 860px) { .pair { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; padding: 12px; } figcaption { margin-bottom: 6px; font-size: var(--type-note); line-height: 1.3; } .slot { padding: 12px; font-size: var(--type-note); } }
</style>
