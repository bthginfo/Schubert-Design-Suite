<script lang="ts">
  import type {AppData,Module,Row} from '#lib/client/types.ts';
  import {cellValue,columnLabel,isDay,isMoney,leadText,overdue,partyOf,picturedLists,roundAmount,rowNote} from '#lib/client/list-view.ts';
  import {hasSteps,nextStep,type May} from '#lib/client/next-step.ts';
  import {dayWord,momentWord} from '#lib/client/today.ts';
  import Icon from '../Icon.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  import Status from '../Status.svelte';
  import StepLine from '../ui/StepLine.svelte';
  /** The same list for a phone or a narrow window: picture, name, whose it is, what comes next. */
  let {data,module,rows,columns,today,may,selecting,selected,ontoggle}:{data:AppData;module:Module;rows:Row[];columns:string[];today:string;may:May;selecting:boolean;selected:string[];ontoggle:(id:string,checked:boolean)=>void}=$props();
  const steps=$derived(hasSteps(module.slug)),pictured=$derived(picturedLists.has(module.slug)||!!data.pictures&&rows.some(row=>data.pictures?.[row.id]));
  const spoken=/city|phone|email|number|sku|kind|business_unit|running|_name$/,near=['due_date','next_contact','delivery_date','valid_until'];
  /** Somebody with a telephone in the hand wants to call, not to read the number. */
  const contacts=$derived(['customers','suppliers','team'].includes(module.slug));
  const facts=(row:Row)=>columns.filter(key=>!key.includes('status')&&key!=='assigned_to'&&!(contacts&&['phone','email'].includes(key))&&!(key==='priority'&&row[key]==='normal')&&!['—','Bezeichnung nicht verfügbar'].includes(cellValue(row,key,module,data)));
</script>
<ul class="mobile-records">{#each rows as row (row.id)}
  {@const note=rowNote(row,module,data)}{@const step=steps?nextStep(module.slug,row,today,may):null}
  <li class="mobile-record" class:selected={selected.includes(row.id)}>
    {#if selecting}<label class="mobile-select"><input type="checkbox" checked={selected.includes(row.id)} aria-label={`${leadText(row,module,data)} auswählen`} onchange={event=>ontoggle(row.id,event.currentTarget.checked)}/></label>{/if}
    <div class="mobile-record-body" class:pictured>
      {#if pictured}<RecordImage {data} id={row.id} slug={module.slug} name={leadText(row,module,data)} person={partyOf(row,module,data)} morph/>{/if}
      <div class="text">
        <a class="name" href={`/${module.slug}/${row.id}`}>{leadText(row,module,data)}</a>
        {#if note}<span class="note">{note}</span>{/if}
        {#if step}<StepLine {step} inline/>{:else if columns.some(key=>key==='status')&&(row.status||row.legal_status)}<Status value={row.status||row.legal_status}/>{/if}
        {#if facts(row).length}<span class="facts">{#each facts(row) as key (key)}<span class:strong={isMoney(key)&&!contacts} class:overdue={overdue(row,key,module.slug,today)}>{#if near.includes(key)}{columnLabel(key,module)} {dayWord(String(row[key]),today)}{overdue(row,key,module.slug,today)?', überfällig':''}{:else}{isMoney(key)||spoken.test(key)?'':columnLabel(key,module)+(isDay(key)||key==='priority'?' ':': ')}{isDay(key)&&row[key]?momentWord(String(row[key]),today):key==='priority'?cellValue(row,key,module,data).toLocaleLowerCase('de'):roundAmount(cellValue(row,key,module,data),module.slug)}{/if}</span>{/each}</span>{/if}
      </div>
      {#if contacts&&row.phone}<a class="icon-button call" href={'tel:'+String(row.phone).replace(/[^\d+]/g,'')} aria-label={`${leadText(row,module,data)} anrufen`}><Icon name="phone" size={21}/></a>{/if}
    </div>
  </li>{/each}</ul>
<style>
  .mobile-records { margin: 0; padding: 0; overflow: clip; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--surface-shadow); list-style: none; }
  .mobile-record { display: flex; align-items: stretch; }
  .mobile-record.selected { background: var(--accent-wash); }
  .mobile-record-body { position: relative; flex: 1; min-width: 0; padding: 13px 16px; }
  /* The dividing line starts at the words, so the pictures form one quiet column. */
  .mobile-record + .mobile-record .mobile-record-body::before { content: ''; position: absolute; top: 0; right: 0; left: 16px; height: 1px; background: var(--line-soft); }
  .mobile-record + .mobile-record .pictured::before { left: calc(var(--picture) + 28px); }
  .pictured { --picture: 44px; display: grid; grid-template-columns: var(--picture) minmax(0, 1fr); gap: 0 12px; }
  .mobile-records:has(:global(.record-image.plan)) .pictured { --picture: 60px; }
  .pictured :global(.record-image.s) { width: 100%; }
  .pictured :global(.person.s) { width: 44px; margin-inline: auto; }
  .pictured:has(.call) { grid-template-columns: var(--picture) minmax(0, 1fr) 44px; }
  .call { position: relative; align-self: center; width: 44px; height: 44px; background: var(--accent-wash); color: var(--forest); }
  .mobile-record-body:has(.name:active) { background: var(--wash); }
  .text { display: grid; gap: 3px; min-width: 0; align-content: center; }
  /* The title is the link; its hit area covers the whole entry. */
  .name { color: var(--ink); font-weight: 600; font-size: 1.0625rem; line-height: 1.35; overflow-wrap: break-word; }
  .name::after { content: ''; position: absolute; inset: 0; }
  .name:focus-visible { outline: none; }
  .name:focus-visible::after { outline: 2px solid var(--forest); outline-offset: -2px; border-radius: var(--radius-panel); }
  .note { color: var(--muted); font-size: var(--type-note); overflow-wrap: anywhere; }
  .text :global(.step-line) { margin-top: 3px; font-size: 1rem; }
  .facts { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1px 14px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  /* Amounts stand in one column at the right edge, as on a statement. */
  .strong { order: 1; margin-left: auto; color: var(--ink); font-size: 1rem; font-weight: 600; }
  .overdue { color: var(--danger); font-weight: 600; }
  .mobile-select { display: grid; place-items: center; width: 48px; flex: none; }
  .mobile-select input { width: 22px; height: 22px; accent-color: var(--forest); }
  @container records (min-width: 600px) { .mobile-records { display: none; } }
</style>
