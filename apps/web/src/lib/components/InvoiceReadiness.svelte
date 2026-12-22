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
    <header class="panel-header"><div><h2 id="readiness-title">Vor dem Ausstellen fehlt noch etwas</h2><p>Der Entwurf ist gespeichert. Ergänzen Sie die Angaben und prüfen Sie ihn dann erneut.</p></div></header>
    <ul>{#each groups as group (group.id)}<li>
      <div><strong>{group.title}</strong><span>{group.items.join(', ')}</span>{#if group.note}<small>{group.note}</small>{/if}</div>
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
  .readiness ul{list-style:none;margin:0;padding:0}
  .readiness li{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px;border-top:1px solid var(--line-soft,var(--line))}
  .readiness li:first-child{border-top:0}
  .readiness li>div{display:grid;gap:3px;min-width:0}
  .readiness li span{overflow-wrap:anywhere}
  .readiness li small{color:var(--muted);font-size:.875rem;line-height:1.45}
  .readiness .btn{flex:none}
  .notice p{margin:4px 0 0}
  @media(max-width:560px){.readiness li{flex-direction:column;align-items:stretch;gap:10px;padding-inline:16px}}
</style>
