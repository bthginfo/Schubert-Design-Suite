<script lang="ts">
  import type {Snippet} from 'svelte';
  import slab from '#lib/styles/slab.webp';
  import slabSmall from '#lib/styles/slab-small.webp';
  /** The door in front of a customer area: the carved name in its stone, beside it one thing to do. */
  let {title, children, foot}: {title: string; children: Snippet; foot?: Snippet} = $props();
</script>

<div class="gate">
  <picture class="slab"><source media="(max-width: 860px)" srcset={slabSmall} width="1080" height="600"/><img src={slab} width="1280" height="1580" alt="Der Name SCHUBERT, vertieft in eine Granitplatte gehauen" fetchpriority="high"/></picture>
  <main><div class="door"><h1>{title}</h1>{@render children()}</div>{#if foot}<footer>{@render foot()}</footer>{/if}</main>
</div>

<style>
  .gate { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(400px, 1fr); min-height: 100dvh; background: var(--canvas); color: var(--ink); }
  .slab { position: sticky; top: 0; display: block; height: 100dvh; padding: 24px 0 24px 24px; }
  .slab img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 66%; border-radius: var(--radius-panel); box-shadow: 1px 2px 3px light-dark(#1d1f1e40, #0009), 6px 14px 28px light-dark(#1d1f1e2b, #0007), 18px 40px 70px light-dark(#1d1f1e1f, #0006); }
  main { display: grid; grid-template-rows: 1fr auto; padding: 48px clamp(32px, 7vw, 120px) 28px; }
  .door { align-self: center; width: 100%; max-width: 430px; }
  h1 { font-size: var(--type-stage); line-height: 1.08; text-wrap: balance; }
  footer { max-width: 430px; padding-top: 18px; border-top: 1px solid var(--line); }
  @media (prefers-color-scheme: dark) { .slab img { filter: brightness(.74) contrast(1.04); } }
  @media (max-width: 860px) {
    .gate { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
    .slab { position: static; height: auto; padding: 12px 12px 0; } .slab img { aspect-ratio: 16 / 8; object-position: 48% 48%; }
    main { padding: 28px 24px 24px; } .door { align-self: start; max-width: 520px; margin: 0 auto; } footer { width: 100%; max-width: 520px; margin: 40px auto 0; }
  }
  @media (max-width: 860px) and (max-height: 700px) { .slab img { aspect-ratio: 16 / 5.4; } }
  @media (max-height: 520px) and (min-width: 861px) { .door { align-self: start; } main { padding-block: 24px; } }
</style>
