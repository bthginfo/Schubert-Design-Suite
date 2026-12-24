<script lang="ts">
  import { planningStepLabel, type DesignSnapshot, type PlanningStep } from '@schubert/contracts';
  import { planningSteps, shortStep, stepHint } from './step-guidance.ts';
  /** The four steps from the first measure to the presentation, as plain words. A press goes there and opens what belongs to it. */
  let { snapshot, step, presetId = null, openPoints = 0, onstep }: { snapshot: DesignSnapshot; step: PlanningStep; presetId?: string | null; /** Points that still have to be settled before production. */ openPoints?: number; onstep: (step: PlanningStep) => void } = $props();
</script>

<nav class="planning-steps" aria-label={snapshot.kind === 'memorial' ? 'Arbeitsschritte im Grabmalstudio' : 'Arbeitsschritte im Raumstudio'}>
  {#each planningSteps as item, index (item)}
    {@const label = planningStepLabel(snapshot.kind, item, presetId)}
    <button type="button" class:current={step === item} aria-current={step === item ? 'step' : undefined} title={stepHint(snapshot, presetId, item)} onclick={() => onstep(item)}>
      <span class="sr-only">Schritt {index + 1}: </span><span class="step-long">{label}</span><span class="step-short" aria-hidden="true">{shortStep(item, label)}</span>{#if item === 'review' && openPoints}<span class="open-points" title={`${openPoints} ${openPoints === 1 ? 'offener Punkt' : 'offene Punkte'}`}>{openPoints}<span class="sr-only"> offen</span></span>{/if}
    </button>
  {/each}
</nav>

<style>
  .planning-steps { display: flex; align-items: center; justify-content: center; min-width: 0; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 6px 12px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; font-weight: 500; line-height: 1.3; white-space: nowrap; transition: color var(--move-fast) var(--ease), background var(--move-fast) var(--ease); }
  /* The chosen step is pressed into the bench, like a chosen register in a record. */
  .current { background: var(--well); box-shadow: var(--pressed); color: var(--ink); font-weight: 600; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -1px; }
  .open-points { min-width: 20px; padding: 0 5px; border-radius: var(--radius-mark); background: var(--warning-wash); color: var(--warning); font-size: var(--type-note); font-weight: 600; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
  .step-short { display: none; }
  @media (hover: hover) { button:not(.current):hover { background: color-mix(in srgb, var(--ink) 6%, transparent); color: var(--ink); } }
  @container heading (max-width: 1130px) {
    .step-long { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .step-short { display: inline; }
  }
  @container heading (max-width: 1010px) { button { padding-inline: 10px; } }
  @container heading (max-width: 820px) {
    .planning-steps { gap: 2px; padding: 0 4px 6px 0; }
    button { flex: 1 1 auto; min-height: 44px; padding-inline: 6px; }
  }
  @container heading (min-width: 641px) and (max-width: 820px) {
    .step-long { position: static; width: auto; height: auto; overflow: visible; clip-path: none; }
    .step-short { display: none; }
  }
</style>
