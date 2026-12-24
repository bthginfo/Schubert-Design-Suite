<script lang="ts">
  import type {AppData,Row} from '#lib/client/types.ts';
  import {permitted} from '#lib/client/api.ts';
  import Icon from './Icon.svelte';
  let {data,record,onedit}:{data:AppData;record:Row;onedit?:()=>void}=$props();
  type Group={id:string;title:string;items:string[];href?:string;action?:string;note?:string};
  const report=$derived(record.issued_at?null:record.validation_report);
  const blocking=$derived<string[]>(Array.isArray(report?.blocking)?report.blocking:[]);
  /** Every missing detail belongs to the place where it is entered. */
  const groups=$derived.by<Group[]>(()=>{
    const pick=(prefix:string)=>blocking.filter(item=>item.startsWith(prefix+': ')).map(item=>item.slice(prefix.length+2));
    const known=['Kunde','Betrieb','Regel'],rest=blocking.filter(item=>!known.some(prefix=>item.startsWith(prefix+': ')));
    const admin=permitted(data,'admin'),customers=permitted(data,'crm');
    return [
      {id:'invoice',title:'In dieser Rechnung',items:rest,...(onedit?{action:'Rechnung bearbeiten'}:{})},
      {id:'customer',title:'Beim Kunden',items:pick('Kunde'),...(customers&&record.customer_id?{href:`/customers/${record.customer_id}`,action:'Kundenakte öffnen'}:{note:'Das Büro ergänzt die Angaben beim Kunden.'})},
      {id:'company',title:'In den Betriebsdaten',items:pick('Betrieb'),...(admin?{href:'/settings?tab=company',action:'Betriebsdaten öffnen'}:{note:'Die Leitung ergänzt sie in der Administration.'})},
      {id:'rules',title:'Noch nicht freigegeben',items:pick('Regel'),...(admin?{href:'/rules',action:'Regeln & Freigaben öffnen'}:{note:'Leitung oder Buchhaltung geben sie mit der Steuerberatung unter „Regeln & Freigaben“ frei.'})},
    ].filter(group=>group.items.length);
  });
</script>
{#if report}
  {#if blocking.length}<section class="panel readiness" aria-labelledby="readiness-title">
    <header class="panel-header"><h2 id="readiness-title">Vor dem Ausstellen fehlt noch etwas</h2></header>
    <p class="lead">Der Entwurf ist gespeichert. Ergänzen Sie die Angaben und prüfen Sie ihn dann erneut.</p>
    <ul>{#each groups as group (group.id)}<li>
      <div><strong>{group.title}</strong><ul class="missing">{#each group.items as item}<li>{item}</li>{/each}</ul>{#if group.note}<p>{group.note}</p>{/if}</div>
      {#if group.href}<a class="btn small" href={group.href}>{group.action}</a>{:else if group.action}<button type="button" class="btn small" onclick={()=>onedit?.()}>{group.action}</button>{/if}
    </li>{/each}</ul>
  </section>{:else if record.status==='validated'}<div class="notice {report.formatValidated&&!report.warnings?.length?'success':'info'}"><Icon name={report.formatValidated?'check':'clock'}/><div>
    <strong>{report.formatValidated?'Alle Angaben sind vollständig.':'Alle Angaben sind vollständig. Die Prüfung der E-Rechnung steht noch aus.'}</strong>
    {#if !report.formatValidated}<p>Ausgestellt wird erst, wenn diese Prüfung bestanden ist.{#if permitted(data,'system')}{' '}<a class="text-link" href="/jobs">Stand unter „Verarbeitung“ ansehen</a>{/if}</p>{/if}
    {#each report.warnings??[] as warning}<p>{warning}</p>{/each}
    {#if report.warnings?.length}<p>Ist das inzwischen geklärt, prüfen Sie den Entwurf unter „Weitere Schritte“ noch einmal.</p>{/if}
    {#if !permitted(data,'billing.invoice.issue')}<p>Zum Ausstellen geben Sie die Rechnung an Leitung oder Buchhaltung weiter.</p>{/if}
  </div></div>{/if}
{/if}
<style>
  .lead { padding-bottom: 12px; color: var(--muted); line-height: 1.5; }
  .readiness > ul { margin: 0; padding: 0; border-top: 1px solid var(--line-soft); list-style: none; }
  .readiness > ul > li { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px 20px; padding: 14px 0; border-bottom: 1px solid var(--line-soft); }
  .readiness > ul > li > div { min-width: 0; } strong { font-weight: 600; }
  .missing { margin: 4px 0 0; padding: 0; list-style: none; } .missing li { position: relative; padding: 1px 0 1px 20px; line-height: 1.5; overflow-wrap: anywhere; } .missing li::before { content: ''; position: absolute; top: .55em; left: 2px; width: 9px; height: 9px; border-radius: 2px; background: var(--warning); }
  .readiness p:not(.lead) { margin-top: 4px; color: var(--muted); font-size: var(--type-note); line-height: 1.5; }
  .readiness .btn { flex: none; min-height: 44px; } .notice p { margin: 4px 0 0; }
  @media (max-width: 560px) { .readiness > ul > li { flex-direction: column; } .readiness .btn { width: 100%; } }
</style>
