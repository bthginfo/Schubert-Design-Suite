<script lang="ts">
  import {untrack} from 'svelte';
  import {calculateLines} from '@schubert/domain';
  import {localPlanCard} from '@schubert/geometry';
  import {display, request} from '#lib/client/api.ts';
  import {declarationOf, namedItem, savedNote, type DeclarationKind} from '#lib/client/customer-declarations.ts';
  import {letteringChecks, letteringLines, longDay, publicationName} from '#lib/client/customer-view.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import type {Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  import Totals from './Totals.svelte';
  /** One step of a customer: what it is about, the full wording, the name, and a button that says what it does. */
  let {item, kind, name = '', draft, materials = [], onwrite, onclose, ondone}: {item: Row; kind: DeclarationKind; name?: string; draft?: string; materials?: Row[]; onwrite?: (text: string) => void; onclose: () => void; ondone: (name: string) => void} = $props();
  const entry = $derived(declarationOf(kind)), key = crypto.randomUUID();
  let person = $state(untrack(() => name)), statement = $state(untrack(() => draft ?? declarationOf(kind).text(item))), confirmed = $state(false), read = $state<string[]>([]), chosen = $state<number[]>(untrack(() => (item.lines ?? []).filter((line: Row) => line.optional && line.selected).map((line: Row) => line.position))), busy = $state(false), error = $state('');
  /** Reading an inscription line by line replaces the general tick: a wrong date on a stone cannot be corrected. */
  const checks = $derived(kind === 'inscription' ? letteringChecks((item.inscriptions ?? []).map((text: Row) => ({id: String(text.id), lines: letteringLines(String(text.text ?? ''))}))) : []);
  const agreed = $derived(checks.length ? checks.every(check => read.includes(check.id)) : confirmed);
  const options = $derived<Row[]>((item.lines ?? []).filter((line: Row) => line.optional));
  const totals = $derived.by(() => {
    if (kind !== 'quote_acceptance' || !options.length) return null;
    try { return calculateLines((item.lines ?? []).map((line: Row) => ({...line, selected: line.optional ? chosen.includes(line.position) : true})) as any); } catch { return null; }
  });
  /** Without the long shadow on the ground, the edge of the close section would cut it off. */
  const card = $derived.by(() => { if (kind !== 'design' || !item.snapshot) return null; try { const made = localPlanCard(item.snapshot, materials, {text: true}); return made && {...made, shadow: ''}; } catch { return null; } });
  /** Cut close around the stone, so the words on it can be read before somebody approves them. */
  const section = $derived.by(() => { if (!card) return null; const [x, y, w, h] = card.box, pad = Math.max(w, h) * .05; return {x: Math.round(x - pad), y: Math.round(y - pad), w: Math.round(w + pad * 2), h: Math.round(h + pad * 2)}; });
  const blocked = $derived(busy || !agreed || kind === 'quote_acceptance' && options.length > 0 && !totals);
  async function declare(event: SubmitEvent) {
    event.preventDefault(); if (blocked) return; busy = true; error = '';
    try {
      await request('/api/v1/portal/declarations', {kind, publication_id: item.id, statement, person_name: person, confirmed: true, idempotencyKey: key, selected_options: kind === 'quote_acceptance' ? chosen : undefined});
      ondone(person);
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Ihre Erklärung konnte nicht gespeichert werden. Laden Sie die Seite neu und prüfen Sie den aktuellen Stand.'; } finally { busy = false; }
  }
</script>

<div class="modal-backdrop" role="presentation"><div class="modal" role="dialog" use:focusTrap aria-modal="true" aria-labelledby="declaration-title" tabindex="-1" onkeydown={event => { if (event.key === 'Escape' && !busy) onclose(); }}>
  <header class="modal-header"><div><h2 id="declaration-title">{entry.label}</h2><p>{publicationName(item)}{item.planned_at || item.published_at ? ` vom ${longDay(item.planned_at ?? item.published_at)}` : ''}</p></div><button type="button" class="icon-button" aria-label="Schließen" disabled={busy} onclick={onclose}><Icon name="close"/></button></header>
  <form onsubmit={declare}><div class="modal-body">
    {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
    {#if card && section}<div class="picture"><div style:--ratio={section.w / section.h}><PlanImage {card} size="l" {section} label={`Bild des Entwurfs: ${publicationName(item)}`}/></div></div>{/if}
    {#if checks.length}<fieldset class="reading"><legend>Bitte lesen Sie jede Zeile und haken Sie ab, was stimmt.</legend>{#each checks as check (check.id)}<label><input type="checkbox" value={check.id} bind:group={read}/><span class="words">{#each check.lines as line}<span>{line || '\u00a0'}</span>{/each}</span></label>{/each}</fieldset>{/if}
    {#if kind === 'quote_acceptance'}
      <ul class="scope">{#each (item.lines ?? []).filter((line: Row) => !line.optional) as line}<li><span>{line.description}</span><span>{display(line.quantity, 'quantity')} {display(line.unit)}</span></li>{/each}</ul>
      {#if options.length}<fieldset class="options"><legend>Möchten Sie etwas dazu?</legend>{#each options as line}<label class="check-field"><input type="checkbox" value={line.position} bind:group={chosen}/><span>{line.description}<span class="field-help">{display(line.quantity, 'quantity')} {display(line.unit)}, je {display(line.unit_price, 'unit_price')} netto</span></span></label>{/each}</fieldset>
        {#if totals}<Totals item={totals}/>{:else}<div class="notice warning"><Icon name="alert"/><div>Der Gesamtpreis lässt sich gerade nicht berechnen. Bitte fragen Sie bei Schubert nach.</div></div>{/if}
      {:else}<Totals {item}/>{/if}
      {#if item.terms}<p class="terms">{item.terms}</p>{/if}
    {/if}
    {#if item.download_url}<p><a class="text-link" data-sveltekit-reload download href={item.download_url}>PDF zum Nachlesen herunterladen<Icon name="download" size={16}/></a></p>{/if}
    <div class="field"><label for="declaration-statement">{kind === 'change_request' ? 'Was soll geändert werden? *' : 'Ihre Erklärung *'}</label><textarea id="declaration-statement" bind:value={statement} oninput={() => onwrite?.(statement)} required minlength="5" rows={kind === 'change_request' ? 5 : 2}></textarea>{#if kind !== 'change_request'}<span class="field-help">Sie können den Text ergänzen.</span>{/if}</div>
    <div class="field"><label for="declaration-name">Ihr vollständiger Name *</label><input id="declaration-name" bind:value={person} autocomplete="name" required minlength="2"/></div>
    {#if checks.length}<p class="note">Mit dem Knopf erklären Sie, dass alle Zeilen stimmen und Sie das bestätigen dürfen. {entry.note}</p>
    {:else}<label class="check-field"><input type="checkbox" bind:checked={confirmed} required/><span>{kind === 'withdrawal' ? 'Ich möchte diesen Vertrag widerrufen.' : kind === 'change_request' ? 'Die Angaben sind vollständig und können so an Schubert gehen.' : 'Ich habe alles geprüft und darf diese Erklärung abgeben.'}</span></label>
      <p class="note">{entry.note || savedNote}</p>{/if}
  </div><footer class="modal-footer"><button class="btn" type="button" disabled={busy} onclick={onclose}>Abbrechen</button><button class="btn primary" type="submit" disabled={blocked}>{busy ? 'Wird gespeichert …' : entry.button}</button></footer></form>
</div></div>

<style>
  form { display: contents; }
  .modal-header p { margin-top: 2px; color: var(--muted); }
  /* Rows keep the height of their content. Otherwise the clipped picture and the lines to be read would shrink on a phone. */
  .modal-body { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; gap: 20px; }
  .picture { padding: 14px; border-radius: var(--radius-control); background: light-dark(#ececf0, #2e2e33); box-shadow: var(--contact); } .picture > div { position: relative; width: min(100%, calc(min(50vh, 440px) * var(--ratio))); margin-inline: auto; aspect-ratio: var(--ratio); }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; } legend { margin-bottom: 10px; padding: 0; font-weight: 600; }
  .reading label { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 16px; min-height: 60px; padding: 10px 16px; border-top: 1px solid var(--line); background: var(--well); cursor: pointer; }
  .reading label:first-of-type { border-top: 0; border-radius: var(--radius-control) var(--radius-control) 0 0; } .reading label:last-of-type { border-radius: 0 0 var(--radius-control) var(--radius-control); } .reading label:only-of-type { border-radius: var(--radius-control); }
  .reading input { width: 26px; height: 26px; margin: 0; accent-color: var(--forest); } .reading label:has(:focus-visible) { outline: 2px solid var(--forest); outline-offset: -2px; } .reading label:has(:checked) { background: var(--accent-wash); }
  .words { display: grid; font-size: 1.375rem; font-weight: 500; line-height: 1.4; font-variant-numeric: lining-nums tabular-nums; } .words > span { min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  .scope { margin: 0; padding: 0; list-style: none; } .scope li { display: flex; justify-content: space-between; gap: 20px; padding: 9px 0; border-bottom: 1px solid var(--line-soft); } .scope li span:last-child { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
  .options { display: grid; gap: 12px; } .options .field-help { display: block; }
  .terms { white-space: pre-wrap; } .note { color: var(--muted); } .field { margin: 0; }
  /* Each button as wide as its words, on two rows if they do not fit side by side. No word on a binding button is cut. */
  @media (max-width: 760px) { .modal-footer .btn { flex: 1 1 auto; } }
</style>
