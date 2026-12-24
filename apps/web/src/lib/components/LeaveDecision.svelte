<script lang="ts">
  import { display } from '#lib/client/api.ts';
  import { entitlementHref } from '#lib/client/create-context.ts';
  type Decision = {
    own: boolean;
    assignments: { id: string; title: string | null; starts_at: string; number: string | null }[];
    absences: { name: string; starts_on: string; ends_on: string; status: string }[];
    balance: { year: number; remaining: string | null; after: string | null; enough: boolean; draft: boolean; obstacle: { message: string; area: string | null } | null } | null;
  };
  let { decision, employeeId, linked = false }: { decision: Decision; employeeId?: string; linked?: boolean } = $props();
  const days = (value: string | null) => `${display(value ?? '0', 'days')} ${Number(value) === 1 ? 'Tag' : 'Tage'}`;
</script>

<dl class="leave-decision">
  {#if decision.balance}<div class:problem={!decision.balance.enough}><dt>Resturlaub {decision.balance.year}</dt><dd>
    {#if decision.balance.remaining === null}{decision.balance.draft ? 'Der Anspruch ist noch nicht freigegeben.' : 'Kein Anspruch hinterlegt.'} Ohne ihn lässt sich der Urlaub nicht genehmigen.{#if employeeId}{' '}<a class="text-link" href={entitlementHref(employeeId, decision.balance.year, decision.balance.draft)}>{decision.balance.draft ? 'Anspruch freigeben' : 'Jahresanspruch anlegen'}</a>{/if}
    {:else}<strong>{days(decision.balance.remaining)}</strong>{decision.balance.enough ? `, nach diesem Antrag ${days(decision.balance.after)}` : '. Das reicht für diesen Antrag nicht.'}{/if}
  </dd></div>{/if}
  {#if decision.balance?.enough && decision.balance.obstacle}<div class="problem"><dt>Noch zu klären</dt><dd>{decision.balance.obstacle.message}{#if employeeId && decision.balance.obstacle.area}{' '}<a class="text-link" href={'/' + decision.balance.obstacle.area + (decision.balance.obstacle.area === 'work-calendars' ? '' : '?employee_id=' + employeeId)}>Dorthin</a>{/if}</dd></div>{/if}
  <div class:problem={decision.assignments.length > 0}><dt>Geplante Einsätze</dt><dd>
    {#if decision.assignments.length}<ul>{#each decision.assignments.slice(0, 6) as item (item.id)}<li>{#if linked}<a class="text-link" href={'/dispatch/' + item.id}>{item.title || 'Einsatz'}</a>{:else}{item.title || 'Einsatz'}{/if}, {display(item.starts_at, 'starts_at')}{item.number ? ` (${item.number})` : ''}</li>{/each}</ul>{#if decision.assignments.length > 6}<p>und {decision.assignments.length - 6} weitere</p>{/if}
    {:else}Keine in diesem Zeitraum{/if}
  </dd></div>
  <div><dt>Ebenfalls abwesend</dt><dd>
    {#if decision.absences.length}<ul>{#each decision.absences as item}<li>{item.name}, {display(item.starts_on, 'date')}{item.ends_on === item.starts_on ? '' : ` bis ${display(item.ends_on, 'date')}`}{item.status === 'requested' ? ' (beantragt)' : ''}</li>{/each}</ul>
    {:else}Niemand{/if}
  </dd></div>
</dl>

<style>
  .leave-decision { display: grid; margin: 0; border-top: 1px solid var(--line-soft); }
  .leave-decision > div { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 4px 18px; padding: 12px 0; border-bottom: 1px solid var(--line-soft); line-height: 1.5; }
  dt { color: var(--muted); }
  dd { margin: 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .problem dd { color: var(--danger); }
  .problem dd :global(a) { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
  ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  p { margin: 4px 0 0; }
  @media (max-width: 600px) { .leave-decision > div { grid-template-columns: 1fr; } }
</style>
