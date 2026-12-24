<script lang="ts">
  import {axis, type Month} from '#lib/client/report-view.ts';
  /** One measure over the months. Every column stands on the zero line and leads to its documents. */
  let {months, label, best, money, currency = 'EUR', active = $bindable(-1)}: {months: Month[]; label: string; /** The column that carries its value. */ best: number; money: (value: unknown) => string; currency?: string; active?: number} = $props();
  const scale = $derived(axis(months.map(month => month.value))), share = (value: number) => (value - scale.low) / (scale.high - scale.low) * 100;
  const steps = $derived(new Intl.NumberFormat('de-DE', {style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2}));
  const named = $derived(active >= 0 ? active : best), shown = $derived(months[named]);
  // The value stands above its column and above the neighbours it reaches over.
  const top = $derived(Math.max(0, ...months.slice(Math.max(0, named - 1), named + 2).map(month => month.value ?? 0)));
</script>

<div class="plot" role="group" aria-label={label}>
  <div class="ticks" aria-hidden="true">{#each scale.ticks as tick}<span style:bottom={`${share(tick)}%`}>{steps.format(tick)}</span>{/each}</div>
  <div class="columns" class:busy={active >= 0} onpointerleave={() => active = -1} role="presentation">
    {#each scale.ticks as tick}<i class:zero={tick === 0} style:bottom={`${share(tick)}%`}></i>{/each}
    {#each months as month, index (month.key)}
      <a href={month.href} class:active={index === active} class:best={index === best} aria-label={`${month.name}: ${month.value === null ? 'steht noch nicht fest' : money(month.amount)}. Belege öffnen.`} onpointerenter={event => { if (event.pointerType !== 'touch') active = index; }} onfocus={() => active = index} onblur={() => active = -1}>
        {#if month.value}<span class="bar" class:minus={month.value < 0} style:bottom={`${share(Math.min(0, month.value))}%`} style:height={`${Math.abs(share(month.value) - share(0))}%`}></span>{/if}
        <span class="name"><span class="long">{month.short}</span><span class="letter">{month.short.charAt(0)}</span>{#if !index || month.key.endsWith('-01')}<span class="year" class:tight={!index && months[1]?.key.endsWith('-01')}>{month.year}</span>{/if}</span>
      </a>
    {/each}
    {#if shown?.value}<span class="value" aria-hidden="true" style:left={`clamp(3.4rem, ${(named + .5) / months.length * 100}%, calc(100% - 3.4rem))`} style:bottom={`${share(top)}%`}>{money(shown.amount)}</span>{/if}
  </div>
</div>

<style>
  .plot { container: plot / inline-size; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; padding: 34px 0 50px; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  .ticks { position: relative; min-width: 4.4rem; }
  .ticks span { position: absolute; right: 0; line-height: 1; translate: 0 50%; }
  .columns { position: relative; display: flex; height: clamp(230px, 28vw, 400px); }
  i { position: absolute; inset-inline: 0; height: 1px; background: var(--line-soft); }
  /* The zero line is the beam the columns stand on. */
  i.zero { height: 2px; margin-bottom: -2px; background: color-mix(in srgb, var(--ink) 46%, var(--canvas)); }
  a { position: relative; flex: 1 1 0; min-width: 0; color: inherit; }
  .bar { position: absolute; left: 50%; width: min(30px, 66%); border-radius: var(--radius-mark) var(--radius-mark) 0 0; background: color-mix(in srgb, var(--muted) 72%, var(--canvas)); box-shadow: inset 1px 1px 0 rgb(255 255 255 / .28), 2px 0 5px -1px rgb(18 21 19 / .2); translate: -50% 0; transition: background-color var(--move-fast) var(--ease); }
  /* Only the month the sentence speaks of, or the one being looked at, carries colour. */
  .columns:not(.busy) .best .bar, a.active .bar { background: var(--forest); }
  .bar.minus { border-radius: 0 0 var(--radius-mark) var(--radius-mark); background: var(--warning); }
  .name { position: absolute; inset: calc(100% + 9px) 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; line-height: 1.3; }
  a.active .name { color: var(--ink); font-weight: 600; }
  .letter { display: none; }
  .value { position: absolute; z-index: 1; padding: 0 0 7px; color: var(--ink); font-size: 1rem; font-weight: 600; line-height: 1.2; white-space: nowrap; pointer-events: none; translate: -50% 0; }
  a:focus-visible { outline: 3px solid var(--forest); outline-offset: 2px; border-radius: var(--radius-mark); }
  @container plot (max-width: 640px) { .long { display: none; } .letter { display: inline; } .year { font-size: .875rem; } .year.tight { display: none; } .ticks { min-width: 3.9rem; font-size: .875rem; } .plot { gap: 8px; } }
</style>
