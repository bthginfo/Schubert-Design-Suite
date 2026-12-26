<script lang="ts">
  import {goto} from '$app/navigation';
  import {isStatusKey} from '@schubert/contracts';
  import type {AppData,Module,Row} from '#lib/client/types.ts';
  import {cellValue,columnLabel,isDay,isMoney,isNumeric,leadLabel,leadText,overdue,partyOf,picturedLists,roundAmount,rowNote} from '#lib/client/list-view.ts';
  import {hasSteps,nextStep,type May} from '#lib/client/next-step.ts';
  import {daysUntil,dayWord,momentWord} from '#lib/client/today.ts';
  import {initialsOf} from '../ui/RecordImage.svelte';
  import Icon from '../Icon.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  import Status from '../Status.svelte';
  import StepLine from '../ui/StepLine.svelte';
  /** The list as rows: picture, name, what comes next, then only the columns that have something to say. */
  let {data,module,rows,columns,today,may,selecting,selected,previewId,ontoggle,onall,onpreview}:{
    data:AppData;module:Module;rows:Row[];columns:string[];today:string;may:May;selecting:boolean;selected:string[];previewId:string;
    ontoggle:(id:string,checked:boolean)=>void;onall:(checked:boolean)=>void;/** Without it the list has no preview. */onpreview?:(row:Row|null)=>void}=$props();
  const steps=$derived(hasSteps(module.slug)),person=(row:Row)=>partyOf(row,module,data);
  const pictured=$derived(picturedLists.has(module.slug)&&rows.some(row=>data.pictures?.[row.id]||initialsOf(person(row)||(['customers','suppliers','team'].includes(module.slug)?leadText(row,module,data):''))));
  /** The first columns stay longest when the space gets narrow; amounts and people go before dates and states. */
  function rank(key:string,index:number){if(key==='status')return steps?2:1;if(['assigned_to','updated_at','email'].includes(key))return 3;if(isNumeric(key))return 2;return index===0?1:index===1?2:3;}
  const near=['due_date','next_contact','delivery_date','valid_until','usage_until','inspection_due','next_due_date','required_on'];
  function late(row:Row,key:string){const days=-daysUntil(String(row[key]),today);return days===1?'seit gestern':`seit ${days} Tagen`;}
  /** The whole row opens the record; controls, links and text selection keep their own behaviour. */
  function openRow(event:MouseEvent,row:Row){
    if(event.defaultPrevented||(event.target as HTMLElement).closest('a,button,input,label')||window.getSelection()?.toString())return;
    if(selecting){ontoggle(row.id,!selected.includes(row.id));return;}
    const href=`/${module.slug}/${row.id}`;
    if(event.metaKey||event.ctrlKey||event.button===1)window.open(href,'_blank','noopener');else void goto(href);
  }
  /** Arrow keys walk through the names, the space bar shows the entry beside the list, Enter opens it. */
  function keys(event:KeyboardEvent,row:Row){
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(event.key===' '&&onpreview){event.preventDefault();onpreview(previewId===row.id?null:row);return;}
    if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
    const links=[...(event.currentTarget as HTMLElement).closest('tbody')!.querySelectorAll<HTMLElement>('.record-title')],next=links[links.indexOf(event.currentTarget as HTMLElement)+(event.key==='ArrowDown'?1:-1)];
    if(!next)return;event.preventDefault();next.focus();
    if(previewId){const target=rows.find(item=>item.id===next.dataset.id);if(target)onpreview?.(target);}
  }
</script>
<div class="records-table"><table class="data-table" class:pictured>
  <thead><tr>
    {#if selecting}<th class="check"><input type="checkbox" aria-label="Alle sichtbaren Einträge auswählen" indeterminate={selected.length>0&&selected.length<rows.length} checked={rows.length>0&&selected.length===rows.length} onchange={event=>onall(event.currentTarget.checked)}/></th>{/if}
    <th class="lead">{leadLabel(module)}</th>
    {#if steps}<th class="next">Als Nächstes</th>{/if}
    {#each columns as key,index (key)}<th class="p{rank(key,index)}" class:number={isNumeric(key)} class:long={columnLabel(key,module).length>24}>{columnLabel(key,module)}</th>{/each}
    {#if onpreview}<th class="look"><span class="sr-only">Vorschau</span></th>{/if}
  </tr></thead>
  <tbody>{#each rows as row (row.id)}
    {@const note=rowNote(row,module,data)}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <tr class:selected={selected.includes(row.id)} class:previewed={previewId===row.id} onclick={event=>openRow(event,row)}>
      {#if selecting}<td class="check"><input type="checkbox" checked={selected.includes(row.id)} aria-label={`${leadText(row,module,data)} auswählen`} onchange={event=>ontoggle(row.id,event.currentTarget.checked)}/></td>{/if}
      <td class="lead"><div class="who">{#if pictured}<RecordImage {data} id={row.id} slug={module.slug} name={leadText(row,module,data)} person={person(row)} morph={previewId!==row.id}/>{/if}<div class="names"><a class="record-title" data-id={row.id} href={`/${module.slug}/${row.id}`} onkeydown={event=>keys(event,row)}>{leadText(row,module,data)}</a>{#if note}<span class="record-subtitle">{note}</span>{/if}</div></div></td>
      {#if steps}<td class="next"><StepLine step={nextStep(module.slug,row,today,may)}/></td>{/if}
      {#each columns as key,index (key)}{@const text=cellValue(row,key,module,data)}
        <td class="p{rank(key,index)}" class:number={isNumeric(key)} class:short={isDay(key)||['phone','running','assigned_to','email'].includes(key)} class:overdue={overdue(row,key,module.slug,today)}>
          {#if isStatusKey(key)}<Status value={row[key]}/>{:else if text==='—'||text==='Bezeichnung nicht verfügbar'}<span class="sr-only">Keine Angabe</span>
          {:else if near.includes(key)&&row[key]}{dayWord(String(row[key]),today)}{#if overdue(row,key,module.slug,today)}<span class="record-subtitle">{late(row,key)}</span>{/if}
          {:else}{isMoney(key)?roundAmount(text,module.slug):isDay(key)&&row[key]?momentWord(String(row[key]),today):text}{/if}
        </td>{/each}
      {#if onpreview}<td class="look"><button type="button" class="icon-button" aria-pressed={previewId===row.id} aria-label={`Vorschau von ${leadText(row,module,data)}`} title="Vorschau (Leertaste)" onclick={()=>onpreview?.(previewId===row.id?null:row)}><Icon name="eye" size={19}/></button></td>{/if}
    </tr>{/each}</tbody>
</table></div>
<style>
  .records-table { padding: 4px 20px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--surface-shadow); }
  .data-table th { position: sticky; top: var(--topbar); z-index: 2; background: var(--surface-raised); }
  tbody tr { cursor: pointer; }
  .data-table td { padding: 8px 20px 8px 0; }
  .data-table th { padding-right: 20px; }
  /* A heading of many words takes two lines instead of pushing the last columns out of the page. */
  .data-table th.long { min-width: 9rem; white-space: normal; }
  .data-table:not(.pictured) td { height: 52px; }
  .data-table.pictured td { height: 65px; }
  .lead { width: 44%; min-width: 15rem; }
  td.lead { max-width: 0; }
  .short { max-width: 17rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* The mark carries the colour; thirteen green words would shout. */
  .data-table td > :global(.status) { color: var(--muted); }
  .data-table td > :global(.status.info .status-dot) { color: var(--info); }
  .data-table td > :global(.status.success .status-dot) { color: var(--success); }
  .data-table td > :global(.status.warning .status-dot) { color: var(--warning); }
  .data-table td > :global(.status.danger) { color: var(--danger); }
  .who { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .names { min-width: 0; }
  .record-title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; line-height: 1.35; }
  .names .record-subtitle { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .next { width: 22%; min-width: 12rem; }
  .check { width: 44px; }
  tbody tr.selected, tbody tr.previewed { background: var(--accent-wash); }
  .overdue, .overdue .record-subtitle { color: var(--danger); font-weight: 600; }
  .overdue .record-subtitle { display: block; font-weight: 500; }
  /* The eye lies over the end of the row, so it costs no column where a pointer can call it up. */
  .look { position: relative; width: 0; padding: 0 !important; }
  .look .icon-button { position: absolute; top: 50%; right: 0; width: 44px; height: 44px; translate: 0 -50%; background: var(--surface-raised); box-shadow: var(--contact); color: var(--muted); }
  @media (hover: none) { .look { width: 52px; } }
  .look [aria-pressed=true] { color: var(--forest); }
  @media (hover: hover) {
    .look .icon-button[aria-pressed=false]:not(:focus-visible) { opacity: 0; }
    tr:hover .look .icon-button, tr:focus-within .look .icon-button { opacity: 1; }
  }
  @container records (max-width: 1039.9px) { .p3 { display: none; } }
  @container records (max-width: 799.9px) { .p2 { display: none; } .lead { width: 62%; min-width: 13rem; } .next { width: auto; } }
  @container records (max-width: 599.9px) { .records-table { display: none; } }
</style>
