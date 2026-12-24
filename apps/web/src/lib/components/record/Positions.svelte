<script lang="ts">
  import type {Snippet} from 'svelte';
  import type {Row} from '#lib/client/types.ts';
  import {display} from '#lib/client/api.ts';
  import {amountText} from '#lib/client/amount.ts';
  import {plural} from '#lib/client/text.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  /** What was offered, agreed, ordered or billed. Amounts come from the server; without the right to see them the columns are absent. */
  let {lines,record,currency,title='Leistungsumfang',note,level=2}:{lines:Row[];record:Row;currency:string;title?:string;note?:Snippet;level?:2|3}=$props();
  const priced=$derived(lines.some(line=>'unit_price' in line||'net_amount' in line)),goods=$derived(lines.filter(line=>!['heading','text','subtotal'].includes(line.line_type))),uid=$props.id();
  const rates=$derived([...new Set(goods.map(line=>line.tax_rate).filter(rate=>rate!==null&&rate!==undefined&&rate!=='').map(Number))]),mixed=$derived(rates.length>1);
  const percent=(rate:unknown)=>Number(rate).toLocaleString('de-DE',{maximumFractionDigits:4})+' %';
  const net=$derived(record.net_total??record.total_net),gross=$derived(record.gross_total??record.total_gross),known=(value:unknown)=>value!==null&&value!==undefined&&value!=='';
  const tax=$derived(known(net)&&known(gross)?Number(gross)-Number(net):null),columns=$derived(priced?mixed?5:4:2);
</script>
<section class="positions" class:sub={level===3} aria-labelledby={uid}>
  <header><svelte:element this={`h${level}`} id={uid}>{title}</svelte:element><span class="count">{goods.length} {goods.length===1?'Position':'Positionen'}</span></header>
  {#if note}<p class="note">{@render note()}</p>{/if}
  <table><thead><tr><th scope="col">{title==='Bestellte Positionen'?'Artikel':'Leistung'}</th><th scope="col" class="number">Menge</th>{#if priced}<th scope="col" class="number">Einzelpreis</th>{#if mixed}<th scope="col" class="number">Steuer</th>{/if}<th scope="col" class="number">Betrag netto</th>{/if}</tr></thead>
    <tbody>{#each lines as line, index (line.id??index)}
      {#if line.line_type==='heading'}<tr class="part"><th colspan={columns} scope="colgroup">{line.description}</th></tr>
      {:else if line.line_type==='text'}<tr class="words"><td colspan={columns}>{line.description}</td></tr>
      {:else if line.line_type==='subtotal'}{#if priced}<tr class="sum"><th colspan={columns-1} scope="row">{line.description||'Zwischensumme'}</th><td class="number">{currencyAmount(line.net_amount,currency)}</td></tr>{/if}
      {:else}<tr>
        <td class="what">{line.description}{#if line.optional}<span class="aside">{line.selected?'Auf Wunsch, vom Kunden gewählt':'Auf Wunsch, nicht gewählt'}</span>{/if}{#if line.received_quantity!==undefined}<span class="aside">{display(line.received_quantity,'quantity')} von {display(line.quantity,'quantity')} erhalten</span>{/if}{#if line.cost_review_required}<span class="aside">Die interne Kalkulation nach der Änderung neu prüfen.</span>{/if}</td>
        <td class="number" data-label="Menge">{plural(amountText(line.quantity,line.unit))}</td>
        {#if priced}<td class="number" data-label="Einzelpreis">{currencyAmount(line.unit_price,currency)}</td>{#if mixed}<td class="number" data-label="Steuer">{known(line.tax_rate)?percent(line.tax_rate):'—'}</td>{/if}<td class="number amount" data-label="Betrag netto">{currencyAmount(line.net_amount??line.total_net,currency)}</td>{/if}
      </tr>{/if}{/each}</tbody></table>
  {#if priced&&(known(net)||known(gross))}<dl class="total">{#if known(net)}<div><dt>Netto</dt><dd>{currencyAmount(net,currency)}</dd></div>{/if}{#if tax!==null}<div><dt>Umsatzsteuer{rates.length===1?` ${percent(rates[0])}`:''}</dt><dd>{currencyAmount(tax,currency)}</dd></div>{/if}{#if known(gross)}<div class="gross"><dt>Gesamt</dt><dd>{currencyAmount(gross,currency)}</dd></div>{/if}</dl>
  {:else if priced&&known(record.budget_net)}<dl class="total"><div class="gross"><dt>Vereinbart netto</dt><dd>{currencyAmount(record.budget_net,currency)}</dd></div></dl>{/if}
</section>
<style>
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  h2 { font-size: var(--type-section); } h3 { font-size: var(--type-card); } .count { color: var(--muted); }
  .note { padding: 12px 0 0; color: var(--muted); }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 13px 0 13px 24px; border-bottom: 1px solid var(--line-soft); line-height: 1.5; text-align: left; vertical-align: top; }
  th:first-child, td:first-child { padding-left: 0; }
  thead th { padding-block: 9px; color: var(--muted); font-size: var(--type-note); font-weight: 500; }
  .number { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .what { overflow-wrap: anywhere; } .amount { font-weight: 600; }
  .aside { display: block; color: var(--muted); font-size: var(--type-note); }
  .part th { padding-top: 24px; font-weight: 600; } .words td { white-space: pre-wrap; color: var(--muted); } .sum :is(th, td) { font-weight: 600; }
  .total { width: min(100%, 360px); margin: 8px 0 0 auto; } .total > div { display: flex; justify-content: space-between; gap: 20px; padding: 6px 0; font-variant-numeric: tabular-nums; }
  .total dt { color: var(--muted); } .total dd { margin: 0; } .gross { margin-top: 4px; border-top: 1px solid var(--line); font-size: var(--type-card); font-weight: 600; } .gross dt { color: var(--ink); }
  @media (max-width: 760px) {
    thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    table, tbody { display: block; } tr { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 16px; padding: 13px 0; border-bottom: 1px solid var(--line-soft); }
    th, td { display: block; padding: 0; border: 0; } .what, .part th, .words td { grid-column: 1 / -1; font-weight: 600; } .words td { font-weight: 400; } .what .aside { font-weight: 400; }
    td[data-label]:not(.amount) { text-align: left; } td[data-label='Einzelpreis']::before { content: 'je '; color: var(--muted); }
    td[data-label='Einzelpreis'] { color: var(--muted); } td.amount { grid-column: 2; } .total { width: 100%; }
  }
</style>
