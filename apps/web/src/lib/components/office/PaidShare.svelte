<script lang="ts">
  import {dec} from '@schubert/domain';
  import {currencyAmount} from '#lib/client/finance.ts';
  /** How much of an amount is settled. Both parts stand beside the groove as figures. */
  let {total, open, currency = 'EUR', settled = 'Bezahlt oder verrechnet', left = 'Noch offen', late = false}: {total: unknown; open: unknown; currency?: string; settled?: string; left?: string; late?: boolean} = $props();
  const share = $derived.by(() => { try { const whole = dec(String(total ?? 0)).abs(), rest = dec(String(open ?? 0)).abs(); return whole.isZero() ? 0 : Math.max(0, Math.min(1, whole.minus(rest).div(whole).toNumber())); } catch { return 0; } });
  const done = $derived.by(() => { try { return dec(String(total ?? 0)).minus(String(open ?? 0)).toFixed(2); } catch { return null; } });
</script>

<div class="share"><span class="groove" aria-hidden="true"><span style:transform={`scaleX(${share})`}></span></span>
  <dl><div><dt>{settled}</dt><dd>{currencyAmount(done, currency)}</dd></div><div class="rest" class:late><dt>{left}</dt><dd>{currencyAmount(open, currency)}</dd></div></dl></div>

<style>
  .groove { display: block; height: 12px; overflow: hidden; border-radius: 6px; background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px color-mix(in srgb, var(--ink) 12%, transparent); } .groove span { display: block; height: 100%; background: var(--ink); transform-origin: left; }
  dl { display: flex; justify-content: space-between; gap: 24px; margin: 12px 0 0; } dl div { min-width: 0; } .rest { text-align: right; } dt { color: var(--muted); } dd { margin: 1px 0 0; font-size: 1.0625rem; font-weight: 600; font-variant-numeric: tabular-nums; } .rest dd { font-family: var(--font-display); font-size: var(--type-list, 1.75rem); font-weight: 600; line-height: 1.2; } .late dd { color: var(--danger); }
</style>
