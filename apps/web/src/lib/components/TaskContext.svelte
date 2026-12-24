<script lang="ts">
 import type {AppData,Row} from '#lib/client/types.ts';
 import {keepDots} from '#lib/client/text.ts';
 import Icon from './Icon.svelte';
 /** What a task is about, whenever that is something else than the order its head already names. */
 let {record}:{record:Row;data:AppData}=$props();
 const known=$derived(!!record.order_id&&record.source_href===`/orders/${record.order_id}`);
</script>
{#if !known}<section class="panel" aria-labelledby="task-source"><header class="panel-header"><h2 id="task-source">Worum es geht</h2></header>
 {#if record.source_href}<a class="source" href={record.source_href}><span>{keepDots(record.source_label||'Zugehörigen Vorgang öffnen')}</span><Icon name="chevron" size={18}/></a>
 {:else}<p class="alone">{record.source_label||'Diese Aufgabe steht für sich, es ist kein Vorgang damit verknüpft.'}</p>{/if}
</section>{/if}
<style>
 .source{display:flex;align-items:center;gap:14px;min-height:56px;padding:12px 0;border-bottom:1px solid var(--line-soft);color:var(--ink);font-weight:600;line-height:1.4}
 .source>span{flex:1;min-width:0;overflow-wrap:anywhere}.source>:global(svg){flex:none;color:var(--muted)}
 .alone{padding:14px 0;color:var(--muted)}
 @media(hover:hover){.source:hover{color:var(--forest)}}
</style>
