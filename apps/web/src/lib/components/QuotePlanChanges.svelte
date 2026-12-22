<script lang="ts">
  import type { Action } from "#lib/client/types.ts";
  import type { PlanChange, PlanChanges } from "#lib/client/plan-changes.ts";
  import { formatNumberInput } from "#lib/client/number-input.ts";
  import { display } from "#lib/client/api.ts";
  import Icon from "./Icon.svelte";
  /** Tells before a quote goes out that the plan behind it says something else by now. */
  let { plan, status, editable = false, revise, busy = false, ontake, onaction }: { plan: PlanChanges; status: string; editable?: boolean; revise?: Action; busy?: boolean; ontake: () => void; onaction: (action: Action) => void } = $props();
  let all = $state(false);
  const amount = (value: string, unit: string) => `${formatNumberInput(value)} ${display(unit, "unit")}`;
  const shown = $derived(all ? plan.changes : plan.changes.slice(0, 5));
  const later = $derived(plan.current > plan.quoted);
  const words: Record<PlanChange["kind"], string> = { quantity: "Menge", design: "Ausführung", removed: "Entfällt", added: "Neu" };
</script>

<section class="panel plan-changes" aria-labelledby="plan-changes-heading">
  <div class="plan-changes-head">
    <Icon name="alert" size={20} />
    <div>
      <h2 id="plan-changes-heading">{later ? "Die Planung wurde nach diesem Angebot geändert" : "Das Angebot weicht von der Planung ab"}</h2>
      <p><a class="text-link" href={plan.href}>{plan.name}</a>{later ? `: Angebot aus Revision ${plan.quoted}, aktuell ist Revision ${plan.current}.` : ", gleicher Planstand."}</p>
    </div>
  </div>
  <ul>
    {#each shown as change}
      <li>
        <span class="plan-changes-kind">{words[change.kind]}</span>
        <span class="plan-changes-what">
          <strong>{change.label}</strong>
          {#if change.kind === "quantity"}<span><s>{amount(change.from, change.unit)}</s> <span class="sr-only">jetzt</span> {amount(change.to, change.unit)}</span>
          {:else if change.kind === "design"}<span>jetzt: {change.to}</span>
          {:else if change.kind === "added"}<span>{amount(change.line.quantity, change.line.unit)}, noch nicht im Angebot</span>
          {:else}<span>nicht mehr im Plan</span>{/if}
        </span>
      </li>
    {/each}
  </ul>
  {#if plan.changes.length > 5}<button type="button" class="link-button" aria-expanded={all} onclick={() => (all = !all)}>{all ? "Weniger anzeigen" : `Alle ${plan.changes.length} Abweichungen anzeigen`}</button>{/if}
  <div class="plan-changes-foot">
    {#if status === "draft" && editable}<button class="btn primary" disabled={busy} onclick={ontake}>Ins Angebot übernehmen</button><p>Öffnet den Entwurf mit den neuen Angaben, damit Sie Mengen und Preise prüfen können.</p>
    {:else if revise}<button class="btn" disabled={busy} onclick={() => onaction(revise)}>Neue Fassung beginnen</button><p>Diese Fassung bleibt unverändert. In der neuen übernehmen Sie den Planstand mit einem Klick.</p>{/if}
  </div>
</section>

<style>
  .plan-changes { padding: 1.1rem 1.3rem 1.2rem; margin-bottom: 1.1rem; border-left: 4px solid var(--warning); }
  .plan-changes-head { display: flex; gap: .7rem; color: var(--warning); }
  .plan-changes-head h2 { font-size: 1.0625rem; margin: 0; color: var(--ink); }
  .plan-changes-head p { margin: .2rem 0 0; color: var(--muted); }
  ul { list-style: none; margin: .9rem 0 0; padding: 0; }
  li { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); gap: .2rem .8rem; padding: .55rem 0; border-top: 1px solid var(--line); }
  .plan-changes-kind { color: var(--muted); font-size: .875rem; line-height: 1.6; }
  .plan-changes-what { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .1rem 1rem; min-width: 0; overflow-wrap: anywhere; }
  .plan-changes-what strong { font-weight: 600; }
  .plan-changes-what s { color: var(--muted); }
  .link-button { min-height: 36px; padding: 0; border: 0; background: none; color: var(--forest); font: inherit; font-weight: 600; cursor: pointer; }
  .plan-changes-foot { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1rem; margin-top: .9rem; }
  .plan-changes-foot p { margin: 0; flex: 1 1 16rem; color: var(--muted); font-size: .875rem; }
  @media (max-width: 560px) { li { grid-template-columns: minmax(0, 1fr); } .plan-changes-foot .btn { width: 100%; } }
</style>
