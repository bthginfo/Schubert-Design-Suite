<script lang="ts">
  import type {AppData,Field,Row} from '#lib/client/types.ts';
  import {display} from '#lib/client/api.ts';
  import {currencyAmount} from '#lib/client/finance.ts';
  import {noteParts} from '#lib/client/note-links.ts';
  import {dayOf,dayWord,momentWord} from '#lib/client/today.ts';
  import Icon from '../Icon.svelte';
  /** What is written down about a record. Known things stand in rows, missing ones share a single line. */
  let {fields,empty=[],record,data,now,hrefOf,wide=false,title='Angaben',id='record-facts',onfill}:{fields:Field[];empty?:Field[];record:Row;data:AppData;now:number;/** Where a named record opens, if this person may open it. */hrefOf:(field:Field)=>string|null;wide?:boolean;title?:string;id?:string;/** Opens the place where a missing fact is entered. */onfill?:(field:Field)=>void}=$props();
  let all=$state(false);
  const missing=$derived(all||empty.length<=7?empty:empty.slice(0,6));
  const today=$derived(dayOf(now)),name=(field:Field)=>field.label.replace(/ \(z\. B\..*\)$/,'')+(field.internal?' (intern)':'');
  const text=(field:Field)=>field.type==='money'?currencyAmount(record[field.key],record.currency||'EUR'):String(display(record[field.key],field.type==='date'?'date':field.key,data));
  const at=(words:string)=>/^\d/.test(words)?'am '+words:words,same=$derived(!record.updated_at||Math.abs(Date.parse(record.updated_at)-Date.parse(record.created_at))<60_000);
  const made=$derived(record.created_at?`Angelegt ${at(dayWord(dayOf(record.created_at),today))}${same?'':`, zuletzt geändert ${at(momentWord(new Date(record.updated_at).toISOString(),today))}`}.`:'');
</script>
<section class="panel facts" class:wide aria-labelledby={id}>
  <header class="panel-header"><h2 {id}>{title}</h2></header>
  {#if fields.length}<dl>{#each fields as field (field.key)}{@const href=hrefOf(field)}<div class:long={field.type==='textarea'}>
    <dt>{name(field)}</dt>
    <dd>{#if href}<a class="text-link" {href}>{text(field)}</a>{:else if field.type==='textarea'}{#each noteParts(text(field)) as part}{#if part.href}<a class="text-link" href={part.href}>{part.text}</a>{:else}{part.text}{/if}{/each}{:else}{text(field)}{/if}</dd>
  </div>{/each}</dl>{/if}
  {#if empty.length&&onfill}<div class="missing" role="group" aria-label="Noch ohne Angabe"><p>Noch ohne Angabe</p><p class="fill">{#each missing as field (field.key)}<button type="button" class="text-link" onclick={()=>onfill(field)}><Icon name="plus" size={16}/>{name(field)}</button>{/each}{#if missing.length<empty.length}<button type="button" class="text-link quiet" onclick={()=>all=true}>{empty.length-missing.length} weitere</button>{/if}</p></div>
  {:else if empty.length}<p class="missing">Noch ohne Angabe: {empty.map(name).join(', ')}.</p>{/if}
  {#if made}<p class="missing">{made}</p>{/if}
</section>
<style>
  dl { margin: 0; }
  dl > div { display: grid; grid-template-columns: minmax(130px, 40%) minmax(0, 1fr); align-items: baseline; gap: 2px 14px; padding: 12px 0; border-top: 1px solid var(--line-soft); }
  dl > div:first-child { border-top: 0; }
  dl > .long { grid-template-columns: minmax(0, 1fr); }
  dt { color: var(--muted); line-height: 1.5; hyphens: auto; }
  dd { min-width: 0; margin: 0; color: var(--ink); line-height: 1.5; overflow-wrap: anywhere; white-space: pre-wrap; }
  .missing { padding-top: 12px; border-top: 1px solid var(--line-soft); color: var(--muted); font-size: var(--type-note); line-height: 1.5; }
  .missing + .missing { margin-top: 10px; }
  .fill { display: flex; flex-wrap: wrap; gap: 0 20px; margin-top: 1px; } .fill button { min-height: 36px; font-size: 1rem; } .fill .quiet { color: var(--muted); }
  @media (max-width: 1000px) { .fill button { min-height: 44px; } }
  /* On the narrowest phones the value stands under its name, or longer words would be torn apart. */
  @media (max-width: 345px) { dl > div { grid-template-columns: minmax(0, 1fr); } }
  /* Two columns only where a date still fits into one line; the width of the panel decides, not that of the window. */
  .wide { container-type: inline-size; }
  @container (min-width: 700px) { .wide dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 40px; } .wide .long { grid-column: 1 / -1; } }
</style>
