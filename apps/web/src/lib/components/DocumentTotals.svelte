<script lang="ts">
  import {calculateLines} from '@schubert/domain';
  import {lineProblems} from '#lib/client/number-input.ts';
  import {salesLine} from '#lib/client/sales-line.ts';
  import type {Row} from '#lib/client/types.ts';
  let {lines,currency='EUR'}:{lines:Row[];currency?:string}=$props();
  // Same parser and fallbacks as the saved payload; the text of a position does not change the sum.
  const summary=$derived.by(():{totals:ReturnType<typeof calculateLines>|null;problems:string[]}=>{
    if(!lines.some(line=>(line.line_type??'item')==='item'))return {totals:null,problems:[]};
    const problems=lineProblems(lines,['quantity','unit_price','tax_rate','discount_percent']).map(problem=>problem.summary);
    if(problems.length)return {totals:null,problems};
    try{
      return {problems:[],totals:calculateLines(lines.map(salesLine))};
    }catch(cause){return {totals:null,problems:[cause instanceof Error&&cause.message?cause.message.replace(/\.$/,''):'Positionswerte prüfen']};}
  });
  const selectedCount=$derived(lines.filter(line=>(line.line_type??'item')==='item'&&(!line.optional||line.selected)).length);
  function money(value:string){try{return new Intl.NumberFormat('de-DE',{style:'currency',currency}).format(Number(value));}catch{return value+' '+currency;}}
</script>

<div class="document-totals" aria-label="Summe der ausgewählten Positionen" aria-live="polite">
  {#if summary.totals}<dl><div><dt>Netto</dt><dd>{money(summary.totals.net_total)}</dd></div><div><dt>Umsatzsteuer</dt><dd>{money(summary.totals.tax_total)}</dd></div><div class="gross"><dt>Gesamt</dt><dd>{money(summary.totals.gross_total)}</dd></div></dl>
  {:else if summary.problems.length}<p class="open">{`Die Summe lässt sich noch nicht berechnen: ${summary.problems[0]}${summary.problems.length > 1 ? ` (und ${summary.problems.length - 1} weitere Angabe${summary.problems.length === 2 ? '' : 'n'})` : ''}.`}</p>
  {:else}<p>Die Summe erscheint, sobald eine Leistung Menge, Preis und Steuersatz hat.</p>{/if}
  {#if lines.some(line=>line.optional&&!line.selected)}<p>{`Gezählt ${selectedCount === 1 ? 'ist 1 Position' : `sind ${selectedCount} Positionen`}. Abgewählte Optionen zählen nicht mit.`}</p>{/if}
</div>

<style>
  .document-totals { display: grid; justify-items: end; gap: 10px; margin-top: 18px; } p { max-width: 60ch; color: var(--muted); font-size: var(--type-note); line-height: 1.5; text-align: right; } .open { color: var(--ink); }
  dl { width: min(100%, 360px); margin: 0; } dl > div { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; padding: 7px 0; } dt { color: var(--muted); } dd { margin: 0; font-variant-numeric: tabular-nums; }
  .gross { margin-top: 5px; border-top: 1px solid var(--line); } .gross dt { color: var(--ink); font-weight: 600; } .gross dd { font-family: var(--font-display); font-size: var(--type-section); font-weight: 600; }
  @media (max-width: 500px) { .document-totals { justify-items: stretch; } dl { width: 100%; } p { text-align: left; } }
</style>
