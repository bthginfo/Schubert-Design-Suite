<script lang="ts">
  import type {Step} from '#lib/client/next-step.ts';
  /** What comes next, in one or two lines. The mark says whose turn it is: ring = ours, square = somebody else's, half = running. */
  let {step,inline=false}:{step:Step|null;/** Date behind the step instead of below it. */inline?:boolean}=$props();
  const tones:Record<Step['kind'],string>={act:'act',wait:'warning',run:'info',done:'success',stop:'danger'};
</script>
{#if step}<span class="step-line status {tones[step.kind]}" class:inline class:quiet={step.kind==='done'}><span class="status-dot"></span><span class="words"><span class="step-title">{step.title}</span>{#if step.note}<span class="step-note">{inline?', ':''}{step.note}</span>{/if}</span></span>{/if}
<style>
  .step-line { display: flex; align-items: baseline; gap: 9px; min-width: 0; white-space: normal; }
  .status-dot { position: relative; top: .5px; }
  .step-line.act .status-dot { background: transparent; box-shadow: inset 0 0 0 2.4px var(--forest); }
  .words { min-width: 0; color: var(--ink); overflow-wrap: anywhere; }
  .step-title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .act .step-title { font-weight: 600; }
  .step-note { display: block; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  .inline .step-title, .inline .step-note { display: inline; font-size: inherit; }
  .quiet .words { color: var(--muted); }
  .danger .step-title { color: var(--danger); }
</style>
