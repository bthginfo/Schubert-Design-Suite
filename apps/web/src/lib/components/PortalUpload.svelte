<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import {request} from '#lib/client/api.ts';
  import {publicationName} from '#lib/client/customer-view.ts';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import type {Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** Photos, sketches and signed papers from the customer, each file on its own. */
  let {publications = []}: {publications?: Row[]} = $props();
  let files = $state<File[]>([]), publicationId = $state(''), busy = $state(false), error = $state(''), sent = $state<string[]>([]), over = $state(false);
  const done = new Set<string>(), mark = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;
  const size = (bytes: number) => bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} kB` : `${(bytes / 1_000_000).toLocaleString('de-DE', {maximumFractionDigits: 1})} MB`;
  function take(list: FileList | null | undefined) { if (!list?.length || busy) return; error = ''; files = [...files, ...[...list].filter(file => !files.some(other => mark(other) === mark(file)))]; }
  async function upload(event: SubmitEvent) {
    event.preventDefault(); if (!files.length || busy) return; busy = true; error = '';
    try {
      for (const file of files) {
        if (done.has(mark(file))) continue;
        if (file.size > 4_000_000) throw new Error(`${file.name} ist größer als 4 MB. Bitte verkleinern oder aufteilen und erneut auswählen.`);
        const form = new FormData(); form.append('file', file); if (publicationId) form.append('publication_id', publicationId);
        await request('/api/v1/portal/uploads', form); done.add(mark(file)); sent = [...sent, file.name];
      }
      done.clear(); files = []; await refreshAll().catch(() => {});
    } catch (cause) {
      files = files.filter(file => !done.has(mark(file)));
      error = cause instanceof DOMException && ['NotReadableError', 'NotFoundError'].includes(cause.name) ? 'Die Datei wurde nach dem Auswählen geändert oder ist nicht mehr erreichbar. Bitte wählen Sie sie erneut aus.' : cause instanceof Error ? cause.message : 'Die Datei konnte nicht übertragen werden. Bitte versuchen Sie es erneut.';
    } finally { busy = false; }
  }
</script>

<section aria-label="Unterlagen senden">
  <h2>Unterlagen senden</h2>
  <form onsubmit={upload}>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <label class="drop" class:over ondragover={event => { event.preventDefault(); over = true; }} ondragleave={() => over = false} ondrop={event => { event.preventDefault(); over = false; take(event.dataTransfer?.files); }}>
      <input id="portal-upload-files" type="file" multiple disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.csv,.xlsx,.xml,.zip" onchange={event => { take(event.currentTarget.files); event.currentTarget.value = ''; }}/>
      <Icon name="upload"/><span><strong>Fotos oder Dateien auswählen</strong><small>Zum Beispiel Bilder vom Platz, Skizzen oder das unterschriebene Angebot. Bis zu 4 MB je Datei.</small></span>
    </label>
    {#if files.length}<ul>{#each files as file (mark(file))}<li><span>{file.name}<small>{size(file.size)}</small></span><button type="button" class="icon-button" aria-label={`${file.name} entfernen`} disabled={busy} onclick={() => files = files.filter(other => other !== file)}><Icon name="close" size={18}/></button></li>{/each}</ul>
      {#if publications.length}<div class="field"><label for="portal-upload-reference">Wozu gehört das? (freiwillig)</label><select use:searchableSelect={publicationId} id="portal-upload-reference" bind:value={publicationId}><option value="">Allgemein</option>{#each publications as item}<option value={item.id}>{publicationName(item)}</option>{/each}</select></div>{/if}
      <button class="btn primary" disabled={busy}>{busy ? 'Wird übertragen …' : files.length === 1 ? 'Datei senden' : `${files.length} Dateien senden`}</button>{/if}
    {#if error}<p class="field-error" role="alert">{error}</p>{/if}
    <div role="status">{#if sent.length}<p class="sent"><Icon name="check" size={18}/><span>{`Angekommen: ${sent.join(', ')}. Wir öffnen die Dateien nach der Sicherheitsprüfung.`}</span></p>{/if}</div>
  </form>
</section>

<style>
  h2 { font-size: var(--type-section, 1.25rem); } form { display: grid; gap: 14px; margin-top: 16px; }
  .drop { position: relative; display: flex; align-items: center; gap: 16px; min-height: 92px; padding: 16px 18px; border-radius: var(--radius-control); background: var(--well); box-shadow: var(--pressed); cursor: pointer; } .drop span { display: grid; gap: 3px; } .drop small, li small { color: var(--muted); font-size: var(--type-note); }
  .drop input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; } .drop:has(:focus-visible), .drop.over { outline: 2px solid var(--forest); outline-offset: 2px; }
  ul { margin: 0; padding: 0; list-style: none; } li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 52px; border-bottom: 1px solid var(--line); } li span { display: grid; min-width: 0; overflow-wrap: anywhere; }
  .field { margin: 0; } .btn { justify-self: start; } .sent { display: flex; align-items: flex-start; gap: 8px; color: var(--success, var(--forest)); } .sent :global(svg) { flex: none; margin-top: 3px; } .sent span { min-width: 0; overflow-wrap: anywhere; }
</style>
