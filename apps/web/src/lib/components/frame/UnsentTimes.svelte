<script lang="ts">
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import type {FieldPhoto} from '#lib/client/photo-queue.ts';
  /** Leaving with times or photos that never reached the server deserves a question, not a silent loss. */
  let {count,photos,busy,onback,onleave}:{count:number;photos:FieldPhoto[];busy:boolean;onback:()=>void;onleave:()=>void}=$props();
  // Times stay on the device and only wait. Photos live in this window alone, so they come first and the button says what is lost.
  const one=$derived(photos.length===1),picture=$derived(one?'Foto':'Fotos');
  const title=$derived(!photos.length?'Zeiten noch nicht übertragen':picture+(count?' und Zeiten':'')+' noch nicht gesendet');
  const note=$derived(!photos.length?(count===1?'Eine Aufzeichnung wartet':count+' Aufzeichnungen warten')+' auf Bestätigung.':(one?'Ein Foto vom Einsatz liegt':photos.length+' Fotos vom Einsatz liegen')+' nur in diesem Fenster.');
  // Everything arrived while the question was open: nothing is left to ask.
  $effect(()=>{if(!count&&!photos.length)onback();});
</script>
<svelte:window onkeydown={event=>{if(event.key==='Escape')onback();}}/>
<div class="modal-backdrop" role="presentation">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="logout-title" tabindex="-1" use:focusTrap>
    <header class="modal-header"><div><h2 id="logout-title">{title}</h2><p>{note}</p></div></header>
    <div class="modal-body">
      {#if photos.length}<p>{one?'Beim Abmelden geht es verloren. Bleiben Sie angemeldet, bis es gesendet ist.':'Beim Abmelden gehen sie verloren. Bleiben Sie angemeldet, bis sie gesendet sind.'}</p>{/if}
      {#if count}<p>Die Zeiten bleiben auf diesem Gerät Ihrem Zugang zugeordnet und gehen beim Abmelden nicht verloren. Übertragen werden sie, sobald Sie sich hier wieder anmelden.</p>{/if}
    </div>
    <footer class="modal-footer"><button class="btn" onclick={onback}>Zurück</button><button class="btn" onclick={onleave} disabled={busy}>{photos.length?'Abmelden und '+picture+' verwerfen':'Trotzdem abmelden'}</button>{#if photos.length}<a class="btn primary" href={'/orders/'+photos[0]!.orderId} onclick={onback}>Auftrag öffnen</a>{:else}<a class="btn primary" href="/time" onclick={onback}>Jetzt übertragen</a>{/if}</footer>
  </div>
</div>
