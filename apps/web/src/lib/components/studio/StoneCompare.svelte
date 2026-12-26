<script lang="ts">
  import { applyOperations, localPlanCard } from '@schubert/geometry';
  import type { DesignSnapshot } from '@schubert/contracts';
  import PlanImage from '../PlanImage.svelte';
  import { stoneAppearance } from './stone-appearance.ts';
  /** Two stones on the same piece in the same light, side by side. Nothing changes until one of them is taken. */
  let { snapshot, elementId, pair, materials, current, editable, onchoose, onclose }: {
    snapshot: DesignSnapshot; elementId: string; pair: [any, any]; materials: any[]; current: string; editable: boolean; onchoose: (id: string) => void; onclose: () => void;
  } = $props();
  const name = (material: any) => String(material.name ?? 'Ohne Bezeichnung').replace(/\s*·\s*Katalogreferenz$/, '');
  const facts = (material: any) => [material.properties?.stoneType, material.properties?.origin].filter(Boolean).join(', ');
  const sides = $derived(pair.map(material => {
    let card = null; try { card = localPlanCard(applyOperations(snapshot, [{ type: 'set_stone_spec', elementId, materialSpecVersionId: material.id }]), [...materials, material], { joints: 60, text: true }); } catch { /* The names still help to decide. */ }
    return { material, card, hint: stoneAppearance(material).hint };
  }));
  let close: HTMLButtonElement;
  $effect(() => { close?.focus({ preventScroll: true }); });
</script>

<svelte:window onkeydown={event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); onclose(); } }}/>
<section class="stone-compare" aria-label="Zwei Steine vergleichen">
  <div class="pair">{#each sides as side (side.material.id)}<figure><div class="picture"><PlanImage card={side.card} size="l" kind={snapshot.kind}/></div><figcaption><span><strong>{name(side.material)}</strong><small>{side.hint ?? (facts(side.material) || 'Gesteinsart offen')}</small></span>{#if side.material.id === current}<span class="taken">Im Plan</span>{:else}<button type="button" class="btn primary" disabled={!editable} onclick={() => onchoose(side.material.id)}>Diesen nehmen</button>{/if}</figcaption></figure>{/each}</div>
  <button type="button" class="leave" bind:this={close!} onclick={onclose}>Vergleich schließen</button>
</section>

<style>
  .stone-compare { position: absolute; inset: 0 var(--free-right, 0px) var(--dock, 84px) var(--free-left, 0px); z-index: 4; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 12px 20px; overflow: auto; background: radial-gradient(120% 90% at 22% 0%, #f7f7fa, #f0f0f4 45%, #e7e7ec); color: #1d1f1e; color-scheme: light; animation: compare-in var(--move) var(--ease); }
  @keyframes compare-in { from { opacity: 0; } }
  .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr)); gap: 20px; width: 100%; max-width: 1240px; }
  figure { min-width: 0; margin: 0; }
  .picture { overflow: hidden; border-radius: var(--radius-control); box-shadow: inset 0 0 0 1px rgb(40 36 28 / .08); }
  figcaption { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 12px 2px 0; }
  figcaption span { min-width: 0; } strong { display: block; font: 600 var(--type-section)/1.25 var(--font-display); overflow-wrap: anywhere; } small { color: #575b58; font-size: 1rem; line-height: 1.4; }
  .taken { color: #575b58; font-size: 1rem; }
  .leave { min-height: 48px; padding: 8px 18px; border-radius: var(--radius-control); font-size: 1rem; font-weight: 600; color: #1d1f1e; }
  .leave:focus-visible { outline: 2px solid #24594a; outline-offset: -2px; }
  @media (hover: hover) { .leave:hover { background: rgb(255 255 255 / .55); } }
  @media (max-width: 760px) { .stone-compare { justify-content: flex-start; padding: 12px 12px 20px; } .pair { grid-template-columns: 1fr 1fr; gap: 10px; } strong { font-size: 1rem; } figcaption .btn { width: 100%; } }
</style>
