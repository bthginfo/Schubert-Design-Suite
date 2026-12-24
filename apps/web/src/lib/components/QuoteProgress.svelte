<script lang="ts">
  import type {Action, AppData, Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** Where an offer stands on its way to the order, and the one step that comes next. */
  let {data, actions, busy = false, onaction}: {data: AppData; actions: Action[]; busy?: boolean; onaction: (action: Action) => void} = $props();
  const record = $derived(data.detail || {});
  const steps = [
    {status: 'draft', label: 'Entwurf'},
    {status: 'under_review', label: 'In Prüfung'},
    {status: 'approved', label: 'Freigegeben'},
    {status: 'published', label: 'Veröffentlicht'},
    {status: 'accepted', label: 'Angenommen'},
  ];
  const plan: Record<string, {action: string; title: string; detail: string}> = {
    draft: {action: 'sales.quote.review', title: 'Zur Prüfung geben', detail: 'Positionen, Preise und Gültigkeit noch einmal ansehen. Danach bleibt der Entwurf bis zur Freigabe unverändert.'},
    under_review: {action: 'sales.quote.approve', title: 'Freigeben', detail: 'Inhalt und Preise bestätigen. Danach kann die Fassung für den Kunden veröffentlicht werden.'},
    approved: {action: 'sales.quote.publish', title: 'Version veröffentlichen', detail: 'Dabei entsteht die unveränderliche Fassung für den Kunden mit ihrem PDF.'},
    published: {action: 'sales.quote.accept', title: 'Annahme dokumentieren', detail: 'Sobald der Kunde zusagt, eintragen, wer wann zugesagt hat. Der Auftrag wird dabei angelegt.'},
    rejected: {action: 'sales.quote.revise', title: 'Der Kunde hat abgelehnt', detail: 'Für ein geändertes Angebot eine neue Version beginnen.'},
    expired: {action: 'sales.quote.revise', title: 'Die Gültigkeit ist abgelaufen', detail: 'Für eine Zusage braucht es eine neue Version mit neuer Frist.'},
    superseded: {action: '', title: 'Durch eine neue Version ersetzt', detail: 'Diese Fassung bleibt unverändert im Verlauf erhalten.'},
  };
  /** A published offer runs out by its date; nobody has to set a status for that. */
  const stand = $derived(record.status === 'published' && record.valid_until && String(record.valid_until).slice(0, 10) < new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'}) ? 'expired' : record.status);
  const closed = $derived(['rejected', 'expired', 'superseded'].includes(stand)), accepted = $derived(record.status === 'accepted');
  const position = $derived(closed ? 3 : Math.max(0, steps.findIndex(step => step.status === record.status)));
  const step = $derived(plan[stand]), action = $derived(step?.action ? actions.find(item => item.name === step.action) : undefined);
  const order = $derived<Row | null>(record.order_id ? (data.related?.orders || []).find((item: Row) => item.id === record.order_id) ?? {id: record.order_id} : null);
  const canOpenOrder = $derived((data.navigation || []).some((item: {slug: string}) => item.slug === 'orders'));
</script>

<section class="quote-progress" aria-labelledby="quote-progress-heading">
  <div class="next" class:stopped={closed} class:over={accepted || stand === 'superseded'}>
    <span class="mark" aria-hidden="true">{#if accepted}<Icon name="check" size={18}/>{/if}</span>
    {#if accepted}<div><h2 id="quote-progress-heading">{#if order?.number}Auftrag <span class="whole">{order.number}</span> ist angelegt{:else}Angenommen, der Auftrag ist angelegt{/if}</h2><p>Die Zusage ist mit genau dieser Fassung gespeichert. Weiter geht es im Auftrag mit der Auftragsbestätigung.</p></div>
      {#if order && canOpenOrder}<a class="btn primary" href={`/orders/${order.id}`}>Zum Auftrag<Icon name="chevron" size={17}/></a>{/if}
    {:else if step}<div><h2 id="quote-progress-heading">{step.title}</h2>{#if stand === 'rejected' && record.decision_reason}<p>{`Grund: ${record.decision_reason}`}</p>{/if}<p>{step.detail}</p>{#if step.action && !action && !closed}<p>Diesen Schritt macht jemand mit der passenden Berechtigung.</p>{/if}</div>
      {#if action}<button type="button" class="btn primary" disabled={busy} onclick={() => onaction(action)}>{closed ? action.label : step.title}</button>{/if}{/if}
  </div>
  <ol aria-label="Ablauf vom Angebot zum Auftrag">{#each steps as item, index (item.status)}{@const done = index < position || accepted && index === position}
    <li class:done class:now={index === position && !accepted} class:stop={closed && index === position} aria-current={index === position ? 'step' : undefined}><span class="groove" aria-hidden="true"></span><span class="label">{item.label}<span class="sr-only">{done ? ', erledigt' : index === position ? ', aktueller Stand' : ', folgt'}</span></span></li>{/each}</ol>
</section>

<style>
  .quote-progress { display: grid; gap: 18px; margin-bottom: 36px; }
  .next { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 14px; padding: 16px 18px 16px 20px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .mark { align-self: start; width: 10px; height: 10px; margin-top: 9px; border-radius: 50%; box-shadow: inset 0 0 0 2.4px var(--forest); } .stopped .mark { box-shadow: inset 0 0 0 5px var(--warning); }
  .over { padding-inline: 0; background: none; box-shadow: none; } .over .mark { width: auto; height: auto; margin-top: 4px; border-radius: 0; box-shadow: none; color: var(--success, var(--forest)); }
  h2 { font-size: var(--type-section); line-height: 1.3; overflow-wrap: anywhere; } p { margin-top: 2px; color: var(--muted); line-height: 1.5; overflow-wrap: anywhere; }
  ol { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0 12px; margin: 0; padding: 0; list-style: none; }
  .groove { position: relative; display: block; height: 8px; margin-bottom: 9px; overflow: hidden; border-radius: 4px; background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px color-mix(in srgb, var(--ink) 12%, transparent); }
  .groove::after { content: ''; position: absolute; inset: 0; border-radius: 4px; background: var(--ink); transform: translateX(-101%); transition: transform var(--move) var(--ease); }
  .done .groove::after { transform: none; } .now .groove::after { background: var(--forest); transform: translateX(-50%); } .stop .groove::after { background: var(--warning); transform: none; }
  .label { color: var(--muted); font-size: var(--type-note); line-height: 1.35; } .now .label { color: var(--ink); font-weight: 600; }
  @media (max-width: 760px) { .next { grid-template-columns: auto minmax(0, 1fr); padding: 14px 16px 16px; } .next > .btn { grid-column: 1 / -1; margin-top: 10px; } ol { gap: 0 6px; } li:not(.now) .label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } .now .label { white-space: nowrap; } li:last-child.now { text-align: right; } }
  @media (prefers-reduced-motion: reduce) { .groove::after { transition: none; } }
  .whole { white-space: nowrap; }
</style>
