<script lang="ts">
 import {display,displayTimestamp} from '#lib/client/api.ts';import type {Row} from '#lib/client/types.ts';
 let {record,kind}:{record:Row;kind:string}=$props();
 const audit=$derived(kind==='audit');
</script>
<section class="panel"><header class="panel-header"><h2>{audit?'Was ist passiert?':'Gespeicherte Version'}</h2></header><div class="panel-body"><dl class="definition-list">
 {#if audit}
  <div><dt>Vorgang</dt><dd>{record.action_name}</dd></div>
  <div><dt>Datensatz</dt><dd>{#if record.record_href}<a class="text-link" href={record.record_href}>{record.record_name}</a>{:else}{record.record_name??'Kein einzelner Datensatz'}{/if}</dd></div>
  <div><dt>Ausgeführt von</dt><dd>{record.actor_name}</dd></div>
  <div><dt>Zeitpunkt</dt><dd>{displayTimestamp(record.created_at)}</dd></div>
  {#if record.reason}<div class="full"><dt>Begründung</dt><dd>{record.reason}</dd></div>{/if}
 {:else}
  <div><dt>Dokument</dt><dd>{#if record.record_href}<a class="text-link" href={record.record_href}>{record.document_name}</a>{:else}{record.document_name}{/if}</dd></div>
  <div><dt>Version</dt><dd>{record.revision??1}</dd></div>
  <div><dt>Abgelegt am</dt><dd>{displayTimestamp(record.created_at)}</dd></div>
 {/if}
</dl>
<details class="mt"><summary>Technische Angaben für die Prüfung</summary><dl class="definition-list trace-technical mt">
 {#if audit}
  <div><dt>Technischer Vorgang</dt><dd>{record.action}</dd></div>
  <div><dt>Datensatzversion</dt><dd>{record.aggregate_version??'—'}</dd></div>
  <div class="full"><dt>Kennung des Datensatzes</dt><dd>{record.aggregate_id??'—'}</dd></div>
  <div class="full"><dt>Vorgangsnummer</dt><dd>{record.correlation_id}</dd></div>
  <div class="full"><dt>Prüfsumme des Eintrags</dt><dd>{record.entry_hash}</dd></div>
  <div class="full"><dt>Prüfsumme des vorigen Eintrags</dt><dd>{record.previous_hash??'Erster Eintrag'}</dd></div>
 {:else}
  <div class="full"><dt>Art der Ablage</dt><dd>{display(record.kind,'version_kind')}</dd></div>
  <div class="full"><dt>Prüfsumme der Datei</dt><dd>{record.content_hash??'—'}</dd></div>
 {/if}
</dl></details></div></section>
<style>.trace-technical dd{overflow-wrap:anywhere;font-size:14px}</style>
