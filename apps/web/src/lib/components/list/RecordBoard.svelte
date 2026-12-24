<script lang="ts">
  import type {Action,AppData,Module,Row} from '#lib/client/types.ts';
  import {display} from '#lib/client/api.ts';
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import {isSettled,leadText,overdue,rowNote} from '#lib/client/list-view.ts';
  import {fieldNames,nextStep,type May,type OrderField} from '#lib/client/next-step.ts';
  import {dayWord} from '#lib/client/today.ts';
  import RecordImage from '../ui/RecordImage.svelte';
  import StepLine from '../ui/StepLine.svelte';
  /**
   * Work in trays. Orders stand where something has to happen next; that follows from the records, so nobody has to
   * move them. Other entries stand by their status and move on with the button on the card.
   */
  let {data,module,rows,states,counts,filtered=false,today,may,actionsFor,onaction,statusHref}:{data:AppData;module:Module;rows:Row[];/** Working states in their order. */states:string[];counts:Record<string,number>;/** Shows a single status only. */filtered?:boolean;today:string;may:May;actionsFor:(row:Row)=>Action[];onaction:(action:Action,row:Row)=>void;statusHref:(status:string)=>string}=$props();
  type Tray={key:string;name:string;rows:Row[];total:number;href?:string};
  const orders=$derived(module.slug==='orders');
  const trays=$derived.by<Tray[]>(()=>{
    if(orders){
      const names:Record<OrderField,string>={...fieldNames,offer:'Angebot und Auftrag'};
      return (Object.keys(names) as OrderField[]).map(key=>{const list=rows.filter(row=>nextStep('orders',row,today,may)?.field===key);return {key,name:names[key],rows:list,total:list.length};});
    }
    return states.filter(state=>!isSettled(state)).map(state=>{const list=rows.filter(row=>row.status===state);return {key:state,name:display(state,'status'),rows:list,total:counts[state]??list.length,href:statusHref(state)};});
  });
  const shown=$derived(trays.filter(tray=>tray.rows.length)),empty=$derived(trays.filter(tray=>!tray.rows.length));
  /** Finished entries of the whole list; the loader leaves them out here. */
  const settledCount=$derived(filtered?0:Object.entries(counts).reduce((sum,[state,count])=>sum+(isSettled(state)?count:0),0));
</script>
{#if shown.length}<div class="board" style:--trays={shown.length} use:scrollRegion={`${module.label} als Tafel`}>
  {#each shown as tray (tray.key)}<section class="tray" aria-labelledby={`tray-${tray.key}`}>
    <h2 id={`tray-${tray.key}`}>{tray.name}<span class="count">{tray.total}</span></h2>
    <ul>{#each tray.rows as row (row.id)}{@const step=nextStep(module.slug,row,today,may)}{@const action=orders?undefined:actionsFor(row)[0]}<li class="card raised">
      <div class="top">{#if data.pictures?.[row.id]}<RecordImage {data} id={row.id} slug={module.slug} morph/>{/if}<div class="names"><a href={`/${module.slug}/${row.id}`}>{leadText(row,module,data)}</a>{#if rowNote(row,module,data)}<span class="note">{rowNote(row,module,data)}</span>{/if}</div></div>
      {#if step}<StepLine {step} inline/>{/if}
      {#if row.due_date&&!['invoices','supplier-invoices'].includes(module.slug)}<span class="due" class:overdue={overdue(row,'due_date',module.slug,today)}>{overdue(row,'due_date',module.slug,today)?'Überfällig seit':'Fällig'} {dayWord(String(row.due_date),today)}</span>{/if}
      {#if action}<button type="button" class="btn small" onclick={()=>onaction(action,row)}>{action.label}</button>{/if}
    </li>{/each}</ul>
    {#if tray.total>tray.rows.length&&tray.href}<a class="text-link more" href={tray.href}>Alle {tray.total} ansehen</a>{/if}
  </section>{/each}
</div>{/if}
{#if empty.length||settledCount>0}<p class="hint">{[empty.length?`Zurzeit leer: ${empty.map(tray=>tray.name).join(', ')}.`:'',settledCount?`${settledCount} ${settledCount===1?'erledigter oder stornierter Eintrag steht':'erledigte oder stornierte Einträge stehen'} nur in der Liste.`:''].filter(Boolean).join(' ')}</p>{/if}
<style>
  .board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(258px, 360px); justify-content: start; align-items: start; gap: 14px; margin: 18px -6px 0; padding: 0 6px 14px; overflow-x: auto; }
  .tray { min-width: 0; padding: 14px 12px 12px; border-radius: var(--radius-panel); background: var(--well); box-shadow: var(--pressed); }
  h2 { display: flex; align-items: baseline; gap: 9px; padding: 0 4px 12px; font-size: var(--type-card); }
  .count { color: var(--muted); font-family: var(--font-body, inherit); font-size: var(--type-note); font-weight: 500; font-variant-numeric: tabular-nums; }
  ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
  .card { position: relative; display: grid; gap: 7px; padding: 12px; border-radius: var(--radius-control); }
  .top { display: flex; gap: 12px; min-width: 0; }
  .names { display: grid; align-content: center; min-width: 0; }
  .names a { font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; hyphens: auto; }
  .names a::after { content: ''; position: absolute; inset: 0; border-radius: inherit; }
  .names a:focus-visible { outline: none; }
  .card:has(a:focus-visible) { outline: 2px solid var(--forest); outline-offset: 2px; }
  .note, .due { color: var(--muted); font-size: var(--type-note); overflow-wrap: anywhere; }
  .due.overdue { color: var(--danger); font-weight: 600; }
  .card .btn { position: relative; justify-self: start; margin-top: 2px; }
  .more { padding: 10px 4px 2px; }
  .hint { margin-top: 14px; font-size: var(--type-note); }
  @media (max-width: 760px) {
    .board { display: grid; grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: minmax(0, 1fr); justify-content: stretch; overflow: visible; }
  }
</style>
