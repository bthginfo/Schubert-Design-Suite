<script module lang="ts">
  /** Typed but not saved: the text waits here while somebody looks something up on another page of the suite. */
  const drafts=new Map<string,string>();
</script>
<script lang="ts">
  import {untrack} from 'svelte';
  import {beforeNavigate,refreshAll} from '$app/navigation';
  import {command} from '#lib/client/api.ts';
  import {showSavedToast} from '#lib/client/saved-toast.ts';
  /** One field for what somebody should know. It stays in the company and stands in the history at once. */
  let {target}:{target:{order_id?:string;customer_id?:string}}=$props();
  const place=$derived(target.order_id??target.customer_id??'');
  let text=$state(untrack(()=>drafts.get(place)??'')),busy=$state(false),error=$state('');
  $effect(()=>{if(text.trim())drafts.set(place,text);else drafts.delete(place);});
  // Closing the window would lose the text for good, so the browser asks first. Ways within the suite keep it.
  beforeNavigate(navigation=>{if(navigation.type==='leave'&&text.trim())navigation.cancel();});
  const uid=$props.id();
  async function save(event:SubmitEvent){
    event.preventDefault();if(busy||!text.trim())return;busy=true;error='';
    try{await command('communication.message.create',undefined,{...target,visibility:'internal',body:text.trim()});text='';drafts.delete(place);showSavedToast('Notiz gespeichert.');await refreshAll().catch(()=>{});}
    catch(cause){error=cause instanceof Error?cause.message:'Die Notiz konnte nicht gespeichert werden. Der Text bleibt stehen.';}
    finally{busy=false;}
  }
</script>
<form class="note field" class:writing={!!text.trim()} method="post" onsubmit={save}>
  <label class="sr-only" for={uid}>Notiz für das Team</label>
  <textarea id={uid} rows="1" maxlength="20000" placeholder="Notiz für das Team schreiben" bind:value={text} onkeydown={event=>{if(event.key==='Enter'&&(event.metaKey||event.ctrlKey))event.currentTarget.form?.requestSubmit();}}></textarea>
  <button class="btn primary" disabled={busy||!text.trim()}>{busy?'Wird gespeichert …':'Notiz speichern'}</button>
  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
</form>
<style>
  .note { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 10px; margin: 6px 0 4px; }
  .note textarea { field-sizing: content; min-height: 48px; max-height: 260px; padding: 11px 18px; border-color: transparent; border-radius: 24px; background: var(--wash); resize: none; line-height: 1.5; }
  .note:not(.writing) .btn { visibility: hidden; position: absolute; }
  .note:not(.writing) { grid-template-columns: minmax(0, 1fr); }
  .field-error { grid-column: 1 / -1; }
  @media (max-width: 760px) { .note.writing { grid-template-columns: minmax(0, 1fr); } }
</style>
