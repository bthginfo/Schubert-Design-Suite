<script lang="ts">
  /** The same four steps on every screen of the Datenübernahme, so office staff always see where they are. */
  let {current=1}:{current?:number}=$props();
  const steps=['Datei wählen','Spalten zuordnen','Prüfen','Übernehmen'];
</script>
<ol class="import-steps" aria-label="Ablauf der Datenübernahme">{#each steps as step,index}<li class:done={index+1<current} class:active={index+1===current} aria-current={index+1===current?'step':undefined}><span class="step-number">{index+1}</span>{step}</li>{/each}</ol>
<style>.import-steps{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 14px;padding:0;list-style:none;font-size: var(--type-note);color:var(--muted)}.import-steps li{display:flex;align-items:center;gap:7px}.step-number{display:inline-grid;place-items:center;width:22px;height:22px;border:1px solid var(--line);border-radius:50%;font-size: var(--type-note);font-weight:600}.import-steps li.active{color:var(--ink);font-weight:600}.import-steps li.active .step-number{border-color:currentColor}.import-steps li.done .step-number{background:var(--wash)}</style>
