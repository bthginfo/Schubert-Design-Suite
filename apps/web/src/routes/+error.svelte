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
  .public-theme { padding-left: 72px; }
  .public-theme::before { content: ''; position: fixed; inset: 0 auto 0 0; width: 72px; background: linear-gradient(rgb(27 29 28 / .4), rgb(27 29 28 / .4)), url('../lib/styles/rail-granite.webp') 0 0 / 384px; box-shadow: inset -1px 0 0 rgb(255 255 255 / .08), 1px 0 4px rgb(0 0 0 / .25); }
  main { max-width: 46rem; padding: clamp(28px, 5vw, 56px) clamp(22px, 6vw, 88px) 48px; }
  h1 { margin-top: clamp(12vh, 21vh, 220px); font-size: var(--type-stage); line-height: 1.1; text-wrap: balance; }
  .word { max-width: 34rem; margin-top: 16px; color: var(--ink); font-size: 1.125rem; line-height: 1.55; }
  .ways { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 30px; }
  .code { margin-top: 34px; color: var(--muted); }
  @media (max-width: 760px) {
    .public-theme { padding: 0 0 calc(65px + env(safe-area-inset-bottom)); }
    .public-theme::before { inset: auto 0 0; width: auto; height: calc(65px + env(safe-area-inset-bottom)); }
    .ways > * { flex: 1 1 100%; }
  }
</style>
