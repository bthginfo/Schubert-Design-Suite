<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import type {DesignSnapshot} from '@schubert/contracts';
  import {request} from '#lib/client/api.ts';
  import {longDay, planLettering, planObjects, planParts} from '#lib/client/customer-view.ts';
  import {titleParts} from '#lib/client/report-view.ts';
  import Gate from './customer/Gate.svelte';
  import Lettering from './customer/Lettering.svelte';
  import PartList from './customer/PartList.svelte';
  import PlanStage from './customer/PlanStage.svelte';
  import Icon from './Icon.svelte';
  /** What a customer sees behind a link: the plan fills the window, beside it only what helps to look at it. */
  type Share = {state: 'missing' | 'locked' | 'open'; company?: string | null; name?: string; message?: string | null; expiresAt?: string | Date; revisionNumber?: number; plannedAt?: string | Date; showDimensions?: boolean; imageCount?: number; snapshot?: DesignSnapshot; materials?: any[]};
  let {share, token}: {share: Share; token: string} = $props();
  let password = $state(''), busy = $state(false), error = $state(''), picture = $state(-1), viewer = $state<HTMLDialogElement>();
  const base = $derived('/api/v1/shares/' + token), company = $derived(share.company?.trim() || 'Schubert'), title = $derived(titleParts(share.name ?? 'Entwurf')), count = $derived(share.imageCount ?? 0);
  const texts = $derived(planLettering(share.snapshot)), objects = $derived(planObjects(share.snapshot)), parts = $derived(share.snapshot ? planParts(share.snapshot, share.materials ?? [], share.showDimensions) : []);
  const slabPhoto = (material: any) => { const photo = share.snapshot?.slabPhotos?.find(item => item.materialSpecVersionId === material?.id); return photo ? {url: base + '/slabs/' + photo.sourceDocumentVersionId.slice(5), widthMm: Number(photo.widthMm), heightMm: Number(photo.heightMm)} : null; };
  async function unlock(event: SubmitEvent) {
    event.preventDefault(); busy = true; error = '';
    try { await request('/api/v1/shares/unlock', {token, password}); password = ''; await refreshAll(); }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Der Link konnte nicht geöffnet werden.'; } finally { busy = false; }
  }
  function show(index: number) { picture = index; queueMicrotask(() => viewer?.showModal()); }
  const turn = (by: number) => { picture = (picture + by + count) % count; };
</script>

{#if share.state === 'open' && share.snapshot}
<main class="shared-plan">
  <header><p class="brand-name">SCHUBERT</p><h1>{title.lead}{#if title.rest}{' '}<span>{title.rest}</span>{/if}</h1><p>{`Entwurf vom ${longDay(share.plannedAt)}, zum Ansehen`}</p></header>
  <section class="view" aria-label="Entwurf"><PlanStage snapshot={share.snapshot} materials={share.materials ?? []} name={share.name ?? 'Entwurf'} {slabPhoto}/></section>
  <div class="about">
    {#if share.message}<p class="letter">{share.message}</p>{/if}
    {#if count}<section aria-label="Bilder"><h2>Bilder</h2><div class="pictures">{#each Array.from({length: count}) as _, index}<button type="button" onclick={() => show(index)} aria-label={`Bild ${index + 1} von ${count} groß ansehen`}><img src={`${base}/images/${index}`} alt="" loading="lazy"/></button>{/each}</div></section>{/if}
    {#if texts.length}<section aria-label="Inschrift"><h2>Inschrift</h2><Lettering {texts}/><p>Bitte lesen Sie jeden Namen und jedes Datum. Stimmt etwas nicht, sagen Sie uns Bescheid.</p></section>{/if}
    {#if parts.length}<section aria-label="Stein"><h2>{share.snapshot.kind === 'room_plan' ? 'Material' : 'Stein'}</h2><PartList {parts} {slabPhoto}/></section>{/if}
    {#if objects.length}<section aria-label="Ausstattung"><h2>Ausstattung</h2><p>{objects.join(', ')}. Vereinfacht dargestellt.</p></section>{/if}
    {#if share.showDimensions}<a class="btn full" href={`${base}/plan.pdf`} download><Icon name="download" size={17}/>Zeichnung mit Maßen (PDF)</a>{/if}
    <footer><p>{`Das ist ein Entwurf zur Abstimmung, Stand ${share.revisionNumber}. Er ersetzt weder Angebot noch Freigabe.`}</p><p>Pflanzen und Dekoration gehören nicht zum Umfang. Marken und Designs gehören den jeweiligen Herstellern.</p><p>{`${company} stellt Ihnen diese Ansicht bis zum ${longDay(share.expiresAt)} bereit.`}</p></footer>
  </div>
</main>
{#if picture >= 0}<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog class="viewer" bind:this={viewer} aria-label={`Bild ${picture + 1} von ${count}`} onclose={() => picture = -1} onkeydown={event => { if (event.key === 'ArrowLeft') turn(-1); else if (event.key === 'ArrowRight') turn(1); }}><img src={`${base}/images/${picture}`} alt={`Bild ${picture + 1} zum Entwurf`}/><div><span>{`Bild ${picture + 1} von ${count}`}</span>{#if count > 1}<button type="button" class="btn" onclick={() => turn(-1)}>Vorheriges</button><button type="button" class="btn" onclick={() => turn(1)}>Nächstes</button>{/if}<button type="button" class="btn primary" onclick={() => viewer?.close()}>Schließen</button></div></dialog>{/if}
{:else if share.state === 'locked'}
<Gate title="Planung ansehen">
  <p class="intro">{`${company} hat diese Ansicht mit einem Passwort geschützt. Sie haben es getrennt vom Link erhalten.`}</p>
  <!-- `post` keeps the password out of the address if a browser ever sends this form by itself. -->
  <form method="post" class="unlock" onsubmit={unlock}>
    {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
    <div class="field"><label for="share-password">Passwort</label><input id="share-password" type="password" bind:value={password} autocomplete="off" required/></div>
    <button class="btn primary large full" disabled={busy || !password}>{busy ? 'Wird geöffnet …' : 'Ansicht öffnen'}</button>
  </form>
</Gate>
{:else}
<Gate title="Diese Ansicht ist nicht mehr verfügbar"><p class="intro">Der Link ist abgelaufen, wurde gesperrt oder ist unvollständig. Bitten Sie Ihren Ansprechpartner um einen neuen Link.</p></Gate>
{/if}

<style>
  .shared-plan { display: grid; grid-template: "view head" auto "view about" minmax(0, 1fr) / minmax(0, 1fr) 408px; height: 100dvh; background: var(--canvas); color: var(--ink); }
  header { grid-area: head; padding: 24px 32px 0; } header .brand-name { margin-bottom: 26px; } header p:last-child { margin-top: 6px; color: var(--muted); }
  h1 { font-size: var(--type-list, 1.75rem); line-height: 1.15; text-wrap: balance; overflow-wrap: anywhere; } h1 span { display: block; margin-top: 4px; font-size: 1.0625rem; font-weight: 500; line-height: 1.35; }
  .view { grid-area: view; min-width: 0; min-height: 0; --stage-box: 100%; --stage-height: 0px; --stage-radius: 0; --stage-shadow: none; --stage-inset: 24px; }
  .about { grid-area: about; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 36px; padding: 28px 32px 32px; overflow: auto; overscroll-behavior: contain; }
  .about section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; } h2 { font-size: var(--type-section, 1.25rem); } .about section > p { color: var(--muted); }
  .letter { padding-left: 18px; box-shadow: inset 2px 0 var(--ink); font-size: 1.0625rem; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
  .pictures { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .pictures button { overflow: hidden; padding: 0; border: 0; border-radius: var(--radius-mark); background: var(--well); box-shadow: var(--contact); cursor: zoom-in; aspect-ratio: 3 / 2; } .pictures button:first-child:nth-last-child(odd) { grid-column: 1 / -1; } .pictures img { display: block; width: 100%; height: 100%; object-fit: cover; }
  footer { display: grid; gap: 8px; padding-top: 18px; border-top: 1px solid var(--line); color: var(--muted); }
  .viewer { width: min(1400px, calc(100vw - 24px)); max-width: none; max-height: calc(100dvh - 24px); margin: auto; padding: 12px; border: 0; border-radius: var(--radius-sheet); background: var(--surface-raised); color: var(--ink); box-shadow: var(--overlay-shadow); } .viewer::backdrop { background: rgb(12 14 13 / .82); } .viewer img { display: block; width: 100%; max-height: calc(100dvh - 120px); object-fit: contain; } .viewer div { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 12px; } .viewer span { margin-right: auto; color: var(--muted); }
  .intro { margin: 10px 0 26px; font-size: 1.0625rem; line-height: 1.55; } .unlock { display: grid; gap: 18px; } .unlock .field { margin: 0; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (max-width: 1100px) { .shared-plan { grid-template-columns: minmax(0, 1fr) 340px; } header { padding-inline: 24px; } .about { padding-inline: 24px; } }
  @media (max-width: 900px) {
    .shared-plan { display: block; height: auto; } header { padding: 14px 20px 16px; } header .brand-name { margin-bottom: 14px; }
    .view { --stage-box: auto; --stage-height: min(112vw, 62svh); --stage-inset: 20px; } .about { gap: 32px; max-width: 640px; padding: 20px 20px 40px; overflow: visible; }
    .viewer .btn { flex: 1 1 auto; } .viewer span { flex: 1 0 100%; }
  }
</style>
