<script lang="ts">
  import type {Snippet} from 'svelte';
  /** The door in front of the suite and of a customer area: the name of the house and one pane with one thing to do. */
  let {title, children, foot}: {title: string; children: Snippet; foot?: Snippet} = $props();
</script>

<div class="gate">
  <p class="brand-name">SCHUBERT</p>
  <main class="glass"><h1>{title}</h1>{@render children()}</main>
  {#if foot}<footer>{@render foot()}</footer>{/if}
</div>

<style>
  /* A breath of the accent behind the pane, so the glass has something to let through. */
  .gate {
    display: grid; grid-template-rows: auto 1fr auto; justify-items: center; gap: 28px; min-height: 100dvh; padding: 40px 20px 32px; color: var(--ink);
    background:
      radial-gradient(56rem 38rem at 50% -8%, color-mix(in srgb, var(--forest) 26%, transparent), transparent 70%),
      radial-gradient(40rem 32rem at 88% 104%, color-mix(in srgb, var(--info) 20%, transparent), transparent 70%),
      var(--canvas);
  }
  .brand-name { color: var(--ink); font-size: 1.375rem; }
  main { align-self: center; width: 100%; max-width: 456px; padding: 40px; border-radius: 34px; }
  h1 { font-size: var(--type-stage); line-height: 1.08; text-wrap: balance; }
  footer { width: 100%; max-width: 456px; padding-inline: 20px; text-align: center; }
  @media (max-width: 760px) {
    .gate { gap: 24px; padding: 28px 16px calc(24px + env(safe-area-inset-bottom)); }
    main { align-self: start; padding: 28px 24px; border-radius: 30px; }
  }
  @media (max-height: 640px) { .gate { padding-block: 20px; } main { align-self: start; } }
</style>
