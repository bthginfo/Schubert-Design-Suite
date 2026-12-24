<script lang="ts">
  import {display} from '#lib/client/api.ts';
  import type {Row} from '#lib/client/types.ts';
  /** Net, tax and what is to be paid. */
  let {item}: {item: Row} = $props();
</script>

<dl><div><dt>Summe netto</dt><dd>{display(item.net_total, 'net_total')}</dd></div><div><dt>Umsatzsteuer</dt><dd>{display(item.tax_total, 'tax_total')}</dd></div><div class="total"><dt>Gesamtpreis</dt><dd>{display(item.gross_total, 'gross_total')}</dd></div></dl>

<style>
  dl { display: grid; gap: 8px; margin: 0; } div { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; } dt { color: var(--muted); } dd { margin: 0; font-variant-numeric: tabular-nums; }
  .total { padding-top: 10px; border-top: 1px solid var(--line); } .total dt { color: var(--ink); font-weight: 600; } .total dd { font-family: var(--font-display); font-size: var(--type-list, 1.75rem); font-weight: 650; line-height: 1.15; }
</style>
