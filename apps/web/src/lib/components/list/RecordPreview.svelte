<script lang="ts">
  import type {AppData,Module,Row} from '#lib/client/types.ts';
  import {cellValue,columnLabel,isDay,isMoney,leadText,partyOf,roundAmount,rowNote} from '#lib/client/list-view.ts';
  import {hasSteps,nextStep,orderFields,type May} from '#lib/client/next-step.ts';
  import {momentWord} from '#lib/client/today.ts';
  import {isStatusKey} from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  import Stations from '../ui/Stations.svelte';
  import Status from '../Status.svelte';
  import StepLine from '../ui/StepLine.svelte';
  /** One entry beside the list, from what the list already knows. The file opens with one more click. */
  let {data,module,row,columns,today,may,onclose}:{data:AppData;module:Module;row:Row;columns:string[];today:string;may:May;onclose:()=>void}=$props();
  const name=$derived(leadText(row,module,data)),note=$derived(rowNote(row,module,data));
  const skipped=['id','title','name','status','customer_id','supplier_id','order_id'];
  /** The columns of the list first, then what else the form knows and this entry fills. */
  const facts=$derived([...new Set([...columns,...module.fields.filter(field=>field.type!=='textarea').map(field=>field.key)])].filter(key=>!skipped.includes(key)&&!isStatusKey(key)&&!(key==='assigned_to'&&!row[key])).map(key=>({key,label:columnLabel(key,module),value:isDay(key)&&row[key]?momentWord(String(row[key]),today):isMoney(key)?roundAmount(cellValue(row,key,module,data),module.slug):cellValue(row,key,module,data)})).filter(fact=>!['—','Nein','Bezeichnung nicht verfügbar'].includes(fact.value)).slice(0,9));
  const text=$derived(String(row.description||row.notes||'').trim());
  const href=(key:string,value:string)=>key==='phone'?'tel:'+value.replace(/[^\d+]/g,''):key==='email'?'mailto:'+value:undefined;
  const planned=$derived(!!data.pictures?.[row.id]);
</script>
<aside class="preview raised" aria-label={`Vorschau: ${name}`}>
  <button type="button" class="icon-button close" aria-label="Vorschau schließen" onclick={onclose}><Icon name="close" size={19}/></button>
  {#if planned}<RecordImage {data} id={row.id} slug={module.slug} size="m" morph/>{/if}
  <div class="body">
    <div class="head" class:bare={!planned}>
      {#if !planned}<RecordImage {data} slug={module.slug} {name} person={partyOf(row,module,data)}/>{/if}
      <div><h2>{name}</h2>{#if note}<p>{note}</p>{/if}</div>
    </div>
    {#if hasSteps(module.slug)}<div class="step"><StepLine step={nextStep(module.slug,row,today,may)}/></div>{:else if row.status}<Status value={row.status}/>{/if}
    <a class="btn primary full" href={`/${module.slug}/${row.id}`}>{module.singular} öffnen</a>
    {#if module.slug==='orders'}<Stations facts={orderFields(row,today)} compact/>{/if}
    {#if text}<p class="text">{text}</p>{/if}
    {#if facts.length}<dl>{#each facts as fact (fact.key)}<div><dt>{fact.label}</dt><dd>{#if href(fact.key,fact.value)}<a class="text-link" href={href(fact.key,fact.value)}>{fact.value}</a>{:else}{fact.value}{/if}</dd></div>{/each}</dl>{/if}
  </div>
</aside>
<style>
  .preview { position: relative; overflow: hidden auto; overscroll-behavior: contain; }
  .close { position: absolute; top: 10px; right: 10px; z-index: 2; background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .body { display: grid; gap: 18px; padding: 20px; }
  .head.bare { display: flex; align-items: center; gap: 12px; padding-right: 44px; }
  .head.bare :global(.person.s) { margin-inline: 0; }
  h2 { font-size: var(--type-section); overflow-wrap: anywhere; hyphens: auto; }
  .head p { margin-top: 3px; }
  .step { font-size: 1.0625rem; }
  .text { color: var(--ink); white-space: pre-line; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; line-clamp: 6; overflow: hidden; }
  dl { display: grid; gap: 0; margin: 0; border-top: 1px solid var(--line-soft); }
  dl div { display: grid; grid-template-columns: minmax(0, 9rem) minmax(0, 1fr); gap: 14px; padding: 9px 0; border-bottom: 1px solid var(--line-soft); }
  dt { color: var(--muted); font-size: var(--type-note); line-height: 1.6; }
  dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
</style>
