<script lang="ts">
  import {focusTrap} from '#lib/client/focus-trap.ts';
  /** Leaving with times that never reached the server deserves a question, not a silent loss. */
  let {count,busy,onback,onleave}:{count:number;busy:boolean;onback:()=>void;onleave:()=>void}=$props();
</script>
<svelte:window onkeydown={event=>{if(event.key==='Escape')onback();}}/>
<div class="modal-backdrop" role="presentation">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="logout-title" tabindex="-1" use:focusTrap>
    <header class="modal-header"><div><h2 id="logout-title">Zeiten noch nicht übertragen</h2><p>{count===1?'Eine Aufzeichnung wartet':count+' Aufzeichnungen warten'} auf Bestätigung.</p></div></header>
    <div class="modal-body"><p>Die Zeiten bleiben auf diesem Gerät Ihrem Zugang zugeordnet und gehen beim Abmelden nicht verloren. Übertragen werden sie, sobald Sie sich hier wieder anmelden.</p></div>
    <footer class="modal-footer"><button class="btn" onclick={onback}>Zurück</button><button class="btn" onclick={onleave} disabled={busy}>Trotzdem abmelden</button><a class="btn primary" href="/time" onclick={onback}>Jetzt übertragen</a></footer>
  </div>
</div>
