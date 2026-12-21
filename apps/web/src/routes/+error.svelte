<script lang="ts">
  import {page} from '$app/state';
  import Icon from '#lib/components/Icon.svelte';
  const missing=$derived(page.status===404),locked=$derived(page.status===403);
</script>
<svelte:head><title>{missing?'Nicht gefunden':locked?'Kein Zugriff':'Nicht verfügbar'} · SCHUBERT</title></svelte:head>
<main class="public-theme error-page">
  <div class="error-copy">
    <div class="brand-name">SCHUBERT</div>
    <h1>{missing?'Diese Seite gibt es nicht':locked?'Dieser Bereich ist nicht freigegeben':'Die Seite konnte nicht geladen werden'}</h1>
    <p>{page.error?.message||(missing?'Der Vorgang wurde vielleicht verschoben, oder die Adresse ist unvollständig.':locked?'Ihr Zugang enthält diesen Bereich nicht. Die Verwaltung kann ihn freischalten.':'Bitte laden Sie die Seite neu. Gespeicherte Angaben sind davon nicht betroffen.')}</p>
    <div class="inline-actions">
      {#if !missing&&!locked}<button class="btn primary" type="button" onclick={()=>location.reload()}><Icon name="refresh" size={17}/>Neu laden</button>{/if}
      <a class="btn" class:primary={missing||locked} href="/">Zur Tagesübersicht</a>
    </div>
  </div>
</main>
<style>
  .error-page { display: grid; place-items: center; padding: 24px; }
  .error-copy { width: min(560px, 100%); }
  .brand-name { margin-bottom: 34px; }
  h1 { font-size: 30px; }
  p { max-width: 56ch; margin: 10px 0 24px; color: var(--muted); font-size: 16px; line-height: 1.6; }
</style>
