<script lang="ts">
  import type {AppData,Row} from '#lib/client/types.ts';
  import {display,permitted} from '#lib/client/api.ts';
  import {dayOf,dayWord} from '#lib/client/today.ts';
  import Icon from '../Icon.svelte';
  import Status from '../Status.svelte';
  /** Files of a record. The short shelf beside the history shows the latest ones and leads to all of them. */
  let {documents,loaded,data,now,short=false,onall,adding=false}:{documents:Row[];loaded:boolean;data:AppData;now:number;short?:boolean;/** Opens the page with all files and the place to add some. */onall?:()=>void;adding?:boolean}=$props();
  // A record loads its fifty latest files; from there on the number would be a guess.
  const most=50,cut=$derived(documents.length>=most),all=$derived((data.navigation??[]).some((area:{slug:string})=>area.slug==='documents'));
  const today=$derived(dayOf(now)),shown=$derived(short?documents.slice(0,4):documents),ready=(item:Row)=>['clean','released','available','archived'].includes(item.scan_status||item.status);
  const icon=(item:Row)=>String(item.mime_type??'').startsWith('image/')?'image':'file',uid=$props.id();
  const added=(value:unknown)=>{const day=dayWord(dayOf(String(value)),today);return(/^\d/.test(day)?'vom ':'von ')+day;};
</script>
<section class="panel shelf" aria-labelledby={uid}>
  <header class="panel-header"><h2 id={uid}>Unterlagen{#if documents.length&&!cut}<span class="count">{documents.length}</span>{/if}</h2></header>
  {#if shown.length}<ul>{#each shown as item (item.id)}<li>
    <span class="kind" aria-hidden="true"><Icon name={icon(item)} size={20}/></span>
    <span class="copy">{#if permitted(data,'documents')||permitted(data,'documents.read')}<a href={'/documents/'+item.id}>{item.name||item.original_name||'Dokument'}</a>{:else}<strong>{item.name||item.original_name||'Dokument'}</strong>{/if}<span class="note">{#if ready(item)}{[display(item.mime_type,'mime_type'),item.created_at?added(item.created_at):''].filter(text=>text&&text!=='—').join(', ')}{:else}<Status value={item.scan_status||item.status}/>{/if}</span></span>
    {#if ready(item)}<a class="icon-button" data-sveltekit-reload download href={`/api/v1/documents/${item.id}/download`} aria-label={`${item.name||item.original_name||'Dokument'} herunterladen`} title="Herunterladen"><Icon name="download" size={19}/></a>{/if}
  </li>{/each}</ul>
  {:else}<p class="nothing">{loaded?'Noch keine Zeichnung, kein Foto und kein Schreiben.':'Die Unterlagen stehen im Bereich Dokumente.'}{#if !loaded&&all}{' '}<a class="text-link" href="/documents">Dokumente öffnen</a>{/if}</p>{/if}
  {#if cut&&!short}<p class="nothing">Hier stehen die {most} neuesten Unterlagen.{#if all}{' '}<a class="text-link" href="/documents">Ältere unter Dokumente suchen</a>{/if}</p>{/if}
  {#if short&&onall&&(adding||documents.length>shown.length)}<p class="doors">{#if documents.length>shown.length}<a class="text-link" href="?tab=documents" onclick={event=>{event.preventDefault();onall();}}>{cut?'Alle':`Alle ${documents.length}`} ansehen</a>{/if}{#if adding}<a class="text-link" href="?tab=documents" onclick={event=>{event.preventDefault();onall();}}><Icon name="plus" size={17}/>Datei hinzufügen</a>{/if}</p>{/if}
</section>
<style>
  .count { margin-left: 9px; color: var(--muted); font-size: 1rem; font-weight: 500; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 60px; padding: 8px 0; }
  li + li { border-top: 1px solid var(--line-soft); }
  .kind { color: var(--muted); } .copy { display: grid; min-width: 0; line-height: 1.45; overflow-wrap: anywhere; } .copy > a { color: var(--ink); font-weight: 600; } .note { color: var(--muted); font-size: var(--type-note); }
  .nothing { padding: 0; color: var(--muted); line-height: 1.5; }
  .doors { display: flex; flex-wrap: wrap; gap: 0 20px; margin: 8px 0 -8px; } .doors .text-link { min-height: 44px; }
  @media (hover: hover) { .copy > a:hover { color: var(--forest); text-decoration: underline; } }
</style>
