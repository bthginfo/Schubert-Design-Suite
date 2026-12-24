<script lang="ts">
  import type {Step} from '#lib/client/next-step.ts';
  import type {Door} from '#lib/client/record-step.ts';
  import type {Action} from '#lib/client/types.ts';
  import {capital} from '#lib/client/today.ts';
  import {keepDots} from '#lib/client/text.ts';
  import Icon from '../Icon.svelte';
  /** The one thing this order waits for, laid on the bench: what, why, who, and the button that leads there. */
  let {step,door,busy=false,onaction}:{step:Step;door:Door;busy?:boolean;onaction:(action:Action)=>void}=$props();
  const tones:Record<Step['kind'],string>={act:'act',wait:'warning',run:'info',done:'success',stop:'danger'};
  /** A date belongs to a visit; for anything else it explains since when. */
  const visit=$derived(step.field==='work'&&!!step.note);
  const title=$derived(keepDots(visit?`${step.title} ${step.note}`:step.title));
  /** Since when or until when, and whose turn it is, in one line below what it is about. */
  const since=$derived(!visit&&step.note?capital(step.note):''),owner=$derived(door.owner?`Zuständig: ${door.owner}`:['act','stop'].includes(step.kind)?'Noch niemand zuständig':'');
</script>
<section class="order-next {step.kind}" aria-labelledby="order-next-heading">
  <span class="status {tones[step.kind]}" aria-hidden="true"><span class="status-dot"></span></span>
  <div class="copy">
    <h2 id="order-next-heading">{title}</h2>
    {#if door.detail}<p>{keepDots(door.detail)}</p>{/if}
    {#if since||owner}<p class="owner">{#if since}<span class:late={step.kind==='stop'}>{since}</span>{/if}{#if owner}<span>{owner}</span>{/if}</p>{/if}
  </div>
  {#if door.action}<button type="button" class="btn primary" disabled={busy} onclick={()=>onaction(door.action!)}>{door.label}</button>
  {:else if door.href}<a class="btn {['act','stop'].includes(step.kind)?'primary':''}" href={door.href}>{door.label}<Icon name="chevron" size={17}/></a>{/if}
</section>
<style>
  .order-next { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 14px; padding: 16px 18px 16px 20px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .order-next > .status { align-self: start; padding-top: 8px; }
  .act .status-dot { background: transparent; box-shadow: inset 0 0 0 2.4px var(--forest); }
  h2 { font-size: var(--type-section); line-height: 1.3; overflow-wrap: anywhere; }
  p { margin-top: 2px; color: var(--muted); line-height: 1.5; overflow-wrap: anywhere; }
  .owner { display: flex; flex-wrap: wrap; gap: 0 20px; } .late { color: var(--danger); }
  .order-next.done { padding-inline: 0; background: none; box-shadow: none; }
  @media (max-width: 760px) { .order-next { grid-template-columns: auto minmax(0, 1fr); padding: 14px 16px 16px; } .order-next > .btn { grid-column: 1 / -1; margin-top: 10px; } }
</style>
