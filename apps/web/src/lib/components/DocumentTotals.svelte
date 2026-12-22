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
  <div class="totals-label"><strong>Summe der Positionen</strong><span>{selectedCount} ausgewählt · Entwurf</span></div>
  {#if summary.totals}<dl><div><dt>Netto</dt><dd>{money(summary.totals.net_total)}</dd></div><div><dt>Umsatzsteuer</dt><dd>{money(summary.totals.tax_total)}</dd></div><div class="gross"><dt>Brutto</dt><dd>{money(summary.totals.gross_total)}</dd></div></dl>
  {:else if summary.problems.length}<p class="totals-problem">Summe noch nicht berechenbar: {summary.problems[0]}{summary.problems.length>1?` (und ${summary.problems.length-1} weitere Angabe${summary.problems.length===2?'':'n'})`:''}.</p>
  {:else}<p>Fügen Sie eine Leistung mit Menge, Preis und Steuersatz hinzu, um die Summe zu sehen.</p>{/if}
  {#if lines.some(line=>line.optional&&!line.selected)}<p class="totals-note">Abgewählte Optionen zählen nicht mit.</p>{/if}
</div>

<style>
  .document-totals{margin-top:22px;padding:18px 20px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--wash)}
  .totals-label{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}.totals-label strong{font-size:14px}.totals-label span{font-size:14px;color:var(--muted)}
  dl{display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px;margin:16px 0 0}dl>div{min-width:0}dt{font-size:14px;color:var(--muted)}dd{margin:4px 0 0;font-size:18px;font-weight:500;letter-spacing:-.025em;font-variant-numeric:tabular-nums;color:var(--ink);overflow-wrap:anywhere}.gross dd{color:var(--forest);font-weight:600}
  .document-totals p{font-size:14px;line-height:1.7;margin-top:12px}.document-totals .totals-note{font-size:14px;color:var(--muted)}
  .document-totals .totals-problem{color:var(--ink)}
  @media(max-width:500px){.document-totals{padding:16px}dl{gap:9px}dd{font-size:16px}}
</style>
