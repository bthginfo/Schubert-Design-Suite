<script lang="ts">
  import {page} from '$app/state';
  import {appearanceStyle, defaultAppearance} from '@schubert/contracts';
  /** The same calm page as `error.html`, for errors the application itself can still tell apart. */
  const missing = $derived(page.status === 404), locked = $derived(page.status === 403);
  const title = $derived(missing ? 'Diese Seite gibt es nicht' : locked ? 'Dieser Bereich ist nicht freigegeben' : 'Das hat gerade nicht geklappt');
  const word = $derived(missing ? 'Vielleicht wurde der Vorgang verschoben, oder die Adresse ist unvollständig.' : locked ? 'Ihr Zugang enthält diesen Bereich nicht. Die Verwaltung kann ihn freischalten.' : 'Die Seite konnte nicht geladen werden. Was Sie gespeichert haben, ist weiterhin da.');
</script>
<svelte:head><title>{title} · SCHUBERT</title></svelte:head>
<div class="public-theme" style={appearanceStyle({accent: defaultAppearance.accent, mode: 'system'})}>
  <main>
    <p class="brand-name">SCHUBERT</p>
    <h1>{title}</h1>
    <p class="word">{word}</p>
    <div class="ways">
      {#if !missing && !locked}<button class="btn primary large" type="button" onclick={() => location.reload()}>Noch einmal laden</button>{/if}
      <a class="btn large" class:primary={missing || locked} href="/">Zur Startseite</a>
    </div>
    <p class="code">Fehler {page.status}</p>
  </main>
</div>
<style>
  main { display: flex; flex-direction: column; min-height: 100dvh; max-width: 46rem; margin: 0 auto; padding: 40px 24px calc(40px + env(safe-area-inset-bottom)); }
  .brand-name { font-size: 1.375rem; }
  h1 { margin-top: auto; font-size: var(--type-stage); line-height: 1.08; text-wrap: balance; }
  .word { max-width: 34rem; margin-top: 16px; font-size: 1.125rem; line-height: 1.55; }
  .ways { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
  .code { margin: 28px 0 auto; color: var(--muted); font-size: var(--type-note); }
  @media (max-width: 760px) { .ways > * { flex: 1 1 100%; } }
</style>
