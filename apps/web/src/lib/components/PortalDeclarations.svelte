<script lang="ts">
  import {refreshAll} from '$app/navigation';
  import {display} from '#lib/client/api.ts';
  import {longMoment} from '#lib/client/customer-view.ts';
  import type {Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** What the customer has declared, with the proof of each declaration and the exact stand it was about. */
  let {declarations = []}: {declarations?: Row[]} = $props();
  let busy = $state(''), error = $state(''), notice = $state('');
  const kinds: Record<string, string> = {quote_acceptance: 'Angebot angenommen', design: 'Gestaltung freigegeben', inscription: 'Inschrift bestätigt', change_request: 'Änderung gewünscht', delivery: 'Lieferung bestätigt', acceptance: 'Leistung abgenommen', withdrawal: 'Vertrag widerrufen'};
  const pending = $derived(declarations.some(row => !row.receipt_document_id));
  async function refresh() { if (busy) return; busy = 'refresh'; error = ''; try { await refreshAll(); notice = 'Aktueller Stand geladen.'; } catch { error = 'Die Nachweise konnten nicht aktualisiert werden. Bitte versuchen Sie es erneut.'; } finally { busy = ''; } }
  async function download(row: Row) {
    if (busy) return; busy = row.id; error = ''; notice = '';
    try {
      const response = await fetch(row.download_url || `/api/v1/portal/declarations/${encodeURIComponent(row.id)}/receipt`, {credentials: 'same-origin', cache: 'no-store'});
      if (!response.ok) { const body = await response.json().catch(() => null); if (response.status === 409) { notice = 'Dieser Nachweis wird noch erstellt. Ihre Erklärung ist bereits gespeichert.'; return; } throw new Error(body?.error?.message || 'Der Nachweis ist momentan nicht abrufbar.'); }
      const url = URL.createObjectURL(await response.blob()), link = document.createElement('a'); link.href = url; link.download = 'Schubert-Eingangsnachweis.pdf'; link.dataset.sveltekitReload = 'true'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Der Nachweis konnte nicht geladen werden.'; } finally { busy = ''; }
  }
</script>

{#if declarations.length}<section aria-label="Ihre Erklärungen und Nachweise">
  <header><div><h2>Ihre Erklärungen und Nachweise</h2><p>Jeweils mit dem Stand, den Sie vor sich hatten.</p></div>{#if pending}<button type="button" class="btn small" disabled={!!busy} onclick={refresh}><Icon name="refresh" size={17} class={busy === 'refresh' ? 'spin' : ''}/>Aktualisieren</button>{/if}</header>
  {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
  <p class="said" role="status">{notice}</p>
  <ul>{#each declarations as row (row.id)}{@const scope = row.confirmed_snapshot}<li>
    <div class="line"><div class="what"><h3>{kinds[row.kind] || 'Erklärung'}</h3><p>{longMoment(row.received_at || row.created_at)}, {row.person_name}</p></div>
      {#if row.receipt_document_id}<button type="button" class="btn small" disabled={!!busy} onclick={() => download(row)}><Icon name="download" size={17}/>{busy === row.id ? 'Wird geladen …' : 'Nachweis als PDF'}<span class="sr-only">, {kinds[row.kind]}</span></button>{:else}<span class="waiting">Nachweis wird erstellt</span>{/if}</div>
    <details><summary>Wortlaut ansehen</summary><div class="wording"><p class="said-text">{row.statement}</p>
      {#if scope}<h4>Bestätigter Auftrag{row.order_number ? ` ${row.order_number}` : ''}</h4>
        {#if scope.selectedOptions?.length}<p>Zusätzlich gewählte Positionen: {scope.selectedOptions.join(', ')}</p>{/if}
        <ul class="scope">{#each (scope.lines ?? []).filter((line: Row) => line.line_type === 'item' && (!line.optional || line.selected)) as line}<li><span>{line.description}<small>{display(line.quantity, 'quantity')} {display(line.unit)}</small></span><span class="number">{display(line.net_amount, 'amount')}</span></li>{/each}</ul>
        <p>Netto {display(scope.net_total, 'net_total')}, Umsatzsteuer {display(scope.tax_total, 'tax_total')}</p><p><strong>{display(scope.gross_total, 'gross_amount')} brutto verbindlich beauftragt</strong></p>{/if}
      <p class="reference">Eingangsreferenz {row.id}</p></div></details>
  </li>{/each}</ul>
</section>{/if}

<style>
  section { margin-top: 64px; } header { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 14px; } header p { margin-top: 2px; color: var(--muted); } h2 { font-size: var(--type-section, 1.25rem); }
  section > ul { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--line); } section > ul > li { border-bottom: 1px solid var(--line); }
  .line { display: flex; align-items: center; justify-content: space-between; gap: 8px 20px; padding-top: 14px; } .what { min-width: 0; } .what p, .waiting { color: var(--muted); } h3 { font-size: 1rem; font-weight: 600; } h4 { margin-top: 6px; font-size: 1rem; font-weight: 600; }
  details summary { display: inline-flex; align-items: center; min-height: 44px; color: var(--forest); font-weight: 600; cursor: pointer; list-style: none; } summary::-webkit-details-marker { display: none; }
  .wording { display: grid; gap: 10px; max-width: 760px; padding-bottom: 20px; } .said-text { white-space: pre-wrap; overflow-wrap: anywhere; } .reference { color: var(--muted); overflow-wrap: anywhere; } .said:empty { display: none; }
  .scope { margin: 0; padding: 0; list-style: none; } .scope li { display: flex; justify-content: space-between; gap: 20px; padding: 9px 0; border-bottom: 1px solid var(--line-soft); } .scope span:first-child { display: grid; min-width: 0; overflow-wrap: anywhere; } .scope small { color: var(--muted); font-size: var(--type-note); } .number { flex: none; font-variant-numeric: tabular-nums; }
  @media (max-width: 760px) { header, .line { flex-direction: column; align-items: flex-start; } section { margin-top: 48px; } }
</style>
