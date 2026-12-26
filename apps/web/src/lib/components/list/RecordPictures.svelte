<script lang="ts">
  import type {AppData,Module,Row} from '#lib/client/types.ts';
  import {leadText,rowNote} from '#lib/client/list-view.ts';
  import {nextStep,type May} from '#lib/client/next-step.ts';
  import RecordImage from '../ui/RecordImage.svelte';
  import StepLine from '../ui/StepLine.svelte';
  /** The plans themselves, large enough to recognise the work. Entries without a plan follow as a plain list. */
  let {data,module,rows,today,may}:{data:AppData;module:Module;rows:Row[];today:string;may:May}=$props();
  const planned=$derived(rows.filter(row=>data.pictures?.[row.id])),rest=$derived(rows.filter(row=>!data.pictures?.[row.id]));
</script>
{#if planned.length}<ul class="pictures">{#each planned as row (row.id)}<li>
  <span class="on-bench picture"><RecordImage {data} id={row.id} slug={module.slug} size="m" morph/></span>
  <a href={`/${module.slug}/${row.id}`}>{leadText(row,module,data)}</a>
  {#if rowNote(row,module,data)}<span class="note">{rowNote(row,module,data)}</span>{/if}
  <StepLine step={nextStep(module.slug,row,today,may)} inline/>
</li>{/each}</ul>{/if}
{#if rest.length}<section class="without" aria-labelledby="without-plan">
  <h2 id="without-plan">{planned.length?'Noch ohne Planung':'Zu diesen Einträgen gibt es noch keine Planung'}</h2>
  <ul class="plain">{#each rest as row (row.id)}<li><span class="names"><a href={`/${module.slug}/${row.id}`}>{leadText(row,module,data)}</a>{#if rowNote(row,module,data)}<span class="note">{rowNote(row,module,data)}</span>{/if}</span><StepLine step={nextStep(module.slug,row,today,may)} inline/></li>{/each}</ul>
</section>{/if}
<style>
  .pictures { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 264px), 1fr)); gap: 30px 26px; margin: 4px 0 0; padding: 20px 0 0; list-style: none; }
  .pictures li { position: relative; display: grid; align-content: start; gap: 2px; min-width: 0; }
  .picture { display: block; margin-bottom: 12px; overflow: clip; border-radius: 14px; transition: translate var(--move-fast) var(--ease); }
  a { font-size: 1.0625rem; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .pictures a::after { content: ''; position: absolute; inset: 0; border-radius: var(--radius-control); }
  .pictures a:focus-visible { outline: none; }
  .pictures a:focus-visible::after { outline: 2px solid var(--forest); outline-offset: 4px; }
  .note { color: var(--muted); font-size: var(--type-note); overflow-wrap: anywhere; }
  .pictures :global(.step-line) { margin-top: 4px; }
  .without { margin-top: 40px; }
  .pictures + .without { padding-top: 4px; }
  .without h2 { padding-bottom: 12px; }
  .plain { margin: 0; padding: 2px 20px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--surface-shadow); list-style: none; }
  .plain li:last-child { border-bottom: 0; }
  .plain li { position: relative; display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); align-items: center; gap: 4px 24px; min-height: 60px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); }
  .plain .names { display: grid; min-width: 0; }
  .plain a { font-size: 1rem; } .plain a::after { content: ''; position: absolute; inset: 0; }
  @media (hover: hover) { .pictures li:hover .picture { translate: 0 -2px; } .plain li:hover { background: color-mix(in srgb, var(--ink) 4%, transparent); } }
  @media (max-width: 620px) { .pictures { gap: 26px; } .plain li { grid-template-columns: minmax(0, 1fr); padding: 13px 0; } }
</style>
