<script lang="ts">
  import {calculateLines} from '@schubert/domain';
  import {amountText} from '#lib/client/amount.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {lineNet, salesLine} from '#lib/client/sales-line.ts';
  import {plural} from '#lib/client/text.ts';
  import {canonicalNumber, lineProblems} from '#lib/client/number-input.ts';
  import type {Row} from '#lib/client/types.ts';
  /**
   * The document while it is being written: what somebody types on the left appears here in its place.
   * A drawing for orientation; the binding file is still made on the server from the saved state.
   */
  let {kind, recipient = '', recipientHint = 'Kunde', number = '', title = '', dates = [], lines, currency = 'EUR', terms = '', mark = ''}:
    {kind: string; recipient?: string; recipientHint?: string; number?: string; title?: string; dates?: {key: string; label: string; value: string}[]; lines: Row[]; currency?: string; terms?: string; /** Field that has the cursor. */ mark?: string} = $props();
  const items = $derived(lines.filter(line => (line.line_type ?? 'item') === 'item'));
  const totals = $derived.by(() => {
    if (!items.length || lineProblems(lines, ['quantity', 'unit_price', 'tax_rate', 'discount_percent']).length) return null;
    try { return calculateLines(lines.map(salesLine)); } catch { return null; }
  });
  const amount = (value: string | null) => value === null ? '' : currencyAmount(value, currency);
  const sum = (index: number) => totals?.lines[index]?.net_amount ?? null;
  const position = (index: number) => lines.slice(0, index + 1).filter(line => (line.line_type ?? 'item') === 'item').length;
  const much = (line: Row) => { const value = canonicalNumber(line.quantity, 'decimal'); return value === null || value === undefined ? '' : plural(amountText(value, line.unit || 'piece')); };
  const percent = (value: unknown) => Number(value).toLocaleString('de-DE', {maximumFractionDigits: 2});
  let paper = $state<HTMLElement>();
  // The part being written stays in view, also on a long list of positions.
  $effect(() => { if (mark) paper?.querySelector('.now')?.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'}); });
</script>
<!-- svelte-ignore a11y_no_noninteractive_tabindex (The sheet scrolls on its own and holds nothing to press, so it must be reachable itself.) -->
<aside class="document-sheet" tabindex="0" aria-label={`So entsteht das Blatt: ${kind}`}>
  <div class="paper" bind:this={paper} role="img" aria-label={`${kind}${recipient ? ' für ' + recipient : ''}, ${items.length === 1 ? 'eine Position' : `${items.length} Positionen`}${totals ? `, zusammen ${amount(totals.gross_total)}` : ''}`}>
    <div class="page">
      <div class="letterhead"><span class="wordmark">SCHUBERT</span><span class="kind">{kind}{#if number}<small>{number}</small>{/if}</span></div>
      <div class="address">
        <p class="to" class:now={['customer_id', 'supplier_id'].includes(mark)}>{#if recipient}{recipient}{:else}<span class="blank" style="width:58%">{recipientHint}</span>{/if}</p>
        <dl>{#each dates as date (date.key)}<div class:now={mark === date.key}><dt>{date.label}</dt><dd>{#if date.value}{date.value}{:else}<span class="blank" style="width:6em"></span>{/if}</dd></div>{/each}</dl>
      </div>
      <p class="subject" class:now={mark === 'title'}>{#if title}{title}{:else}<span class="blank" style="width:72%">Titel</span>{/if}</p>
      <div class="lines">
        {#each lines as line, index (line.client_key ?? line.id ?? index)}{@const type = line.line_type ?? 'item'}
          <div class="line {type}" class:now={mark === `line-${index}`} class:off={line.optional && !line.selected}>
            {#if type === 'item'}<span class="nr">{position(index)}</span>
              <span class="what">{#if line.description}{line.description}{:else}<span class="blank" style="width:80%"></span>{/if}
                <small>{[much(line), line.unit_price ? `zu ${line.unit_price} ${currency === 'EUR' ? '€' : currency}` : '', Number(String(line.discount_percent ?? '0').replace(',', '.')) ? `abzüglich ${line.discount_percent} %` : ''].filter(Boolean).join(' ')}{#if line.optional}<em>{line.selected ? 'Auf Wunsch, gewählt' : 'Auf Wunsch'}</em>{/if}</small></span>
              <span class="net">{amount(lineNet(line))}</span>
            {:else if type === 'subtotal'}<span class="what">{line.description || 'Zwischensumme'}</span><span class="net">{amount(sum(index))}</span>
            {:else}<span class="what">{line.description}</span>{/if}
          </div>
        {:else}{#each [82, 64, 73] as width}<div class="line item"><span class="nr"></span><span class="what"><span class="blank" style="width:{width}%"></span></span><span class="net"><span class="blank" style="width:4em"></span></span></div>{/each}{/each}
      </div>
      <dl class="sum">
        <div><dt>Netto</dt><dd>{#if totals}{amount(totals.net_total)}{:else}<span class="blank" style="width:5em"></span>{/if}</dd></div>
        {#each totals?.tax_summaries ?? [] as tax}<div><dt>Umsatzsteuer {percent(tax.tax_rate)} %</dt><dd>{amount(tax.tax_amount)}</dd></div>{/each}
        <div class="gross"><dt>Gesamt</dt><dd>{#if totals}{amount(totals.gross_total)}{:else}<span class="blank" style="width:6em"></span>{/if}</dd></div>
      </dl>
      {#if terms || mark === 'terms'}<p class="terms" class:now={mark === 'terms'}>{terms}</p>{/if}
    </div>
  </div>
</aside>
<style>
  .document-sheet { min-width: 0; padding: 28px; overflow-y: auto; background: light-dark(#dedbd5, #1b1d1c); }
  .document-sheet:focus-visible { outline-offset: -3px; }
  /* Paper stays paper, by day and by night. */
  .paper { container-type: inline-size; color-scheme: light; max-width: 560px; margin-inline: auto; border-radius: 2px; background: #fefdfb; color: #1d1f1e; box-shadow: var(--cast); }
  :global([data-appearance-mode=dark]) .paper { background: #ebe8e2; }
  .page { display: flex; flex-direction: column; min-height: 138cqi; padding: 7cqi 7cqi 8cqi; font-size: clamp(12px, 2.9cqi, 15.5px); line-height: 1.45; }
  .letterhead { display: flex; align-items: flex-start; justify-content: space-between; gap: 1em; padding-bottom: 5cqi; }
  .wordmark { font-family: var(--font-display); font-size: 1.12em; font-stretch: 112%; font-weight: 700; letter-spacing: .02em; }
  .kind { font-family: var(--font-display); font-size: 1.62em; font-weight: 600; line-height: 1.1; text-align: right; } .kind small { display: block; margin-top: .3em; font-family: var(--font-body, inherit); font-size: .56em; font-weight: 400; color: #5b5e5c; }
  .address { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1.4em; min-height: 6.6em; }
  .to { font-weight: 550; overflow-wrap: anywhere; }
  dl { margin: 0; } .address dl > div { display: flex; justify-content: space-between; gap: .8em; white-space: nowrap; } dt { color: #5b5e5c; } dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  .subject { padding: .9em 0 .8em; font-size: 1.2em; font-weight: 650; line-height: 1.3; overflow-wrap: anywhere; }
  .line { display: grid; grid-template-columns: 1.7em minmax(0, 1fr) auto; gap: .2em .5em; padding: .62em 0; border-top: 1px solid #1d1f1e1f; }
  .line:last-child { border-bottom: 1px solid #1d1f1e1f; }
  .nr { color: #5b5e5c; } .what { min-width: 0; overflow-wrap: anywhere; white-space: pre-line; } .what small { display: flex; flex-wrap: wrap; gap: 0 .8em; font-size: 1em; color: #5b5e5c; } em { font-style: normal; }
  .net { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .heading .what { grid-column: 1 / -1; font-weight: 650; } .text .what { grid-column: 1 / -1; color: #3c3f3d; } .subtotal .what { grid-column: 1 / 3; font-weight: 600; } .subtotal .net { font-weight: 600; }
  .off { color: #6b6e6c; }
  .sum { align-self: flex-end; width: min(100%, 19em); padding-top: 1em; } .sum > div { display: flex; justify-content: space-between; gap: 1em; padding: .16em 0; }
  .gross { margin-top: .45em; border-top: 1.5px solid #1d1f1e; font-size: 1.16em; font-weight: 700; } .sum .gross { padding-top: .45em; } .gross dt { color: inherit; }
  .terms { margin-top: 1.6em; color: #3c3f3d; white-space: pre-line; overflow-wrap: anywhere; }
  .blank { display: inline-block; height: 1.15em; border-radius: 3px; background: #1d1f1e12; color: #5b5e5c; font-weight: 400; vertical-align: middle; padding-inline: .4em; line-height: 1.15; }
  .now { border-radius: 3px; background: color-mix(in srgb, var(--forest) 11%, transparent); box-shadow: 0 0 0 .38em color-mix(in srgb, var(--forest) 11%, transparent); }
  @media (max-width: 999px) { .document-sheet { padding: 18px 14px 28px; } }
</style>
