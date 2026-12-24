<script lang="ts">
  import {tick} from 'svelte';
  import {goto} from '$app/navigation';
  import {chosenRange, dayText, rangeChoices} from '#lib/client/report-view.ts';
  import Icon from '../Icon.svelte';
  /** The period acts at once; only an own period needs two dates and a button. */
  let {today, from, to, asked, business, tab}: {today: string; /** The period on screen. */ from: string; to: string; /** The period in the address, empty for the standard one. */ asked: {from: string; to: string}; business: string; tab: string} = $props();
  const choices = $derived(rangeChoices(today)), chosen = $derived(chosenRange(choices, asked.from, asked.to));
  const areas = [['', 'Alle Bereiche'], ['bath', 'Bad und Spa'], ['stone', 'Naturstein und Fliese'], ['memorial', 'Grabmal'], ['service', 'Service und Pflege']];
  const address = (range: {from?: string; to?: string}, unit = business) => { const search = new URLSearchParams({...(range.from ? {from: range.from} : {}), ...(range.to ? {to: range.to} : {}), ...(unit ? {business_unit: unit} : {}), ...(tab !== 'overview' ? {tab} : {})}); return '/reports' + (search.size ? '?' + search : ''); };
  let own = $state(false), start = $state(''), end = $state(''), error = $state(''), first = $state<HTMLInputElement>();
  async function open() { own = !own; if (!own) return; start = from; end = to; error = ''; await tick(); first?.focus(); }
  function apply(event: SubmitEvent) {
    event.preventDefault();
    if (!start || !end) { error = 'Bitte beide Tage angeben.'; return; }
    if (start > end) { error = 'Das Ende liegt vor dem Beginn.'; return; }
    if ((Date.parse(end) - Date.parse(start)) / 864e5 > 366) { error = 'Bitte höchstens ein Jahr auf einmal wählen.'; return; }
    error = ''; own = false; void goto(address({from: start, to: end}), {reset: false});
  }
</script>

<div class="picker">
  <nav class="marks" aria-label="Zeitraum">
    {#each choices as choice (choice.key)}<a class="mark" class:active={chosen?.key === choice.key} aria-current={chosen?.key === choice.key ? 'true' : undefined} href={address(choice)} data-sveltekit-reset="false" onclick={() => own = false}>{choice.name}</a>{/each}
    <button type="button" class="mark" class:active={!chosen} aria-expanded={own} onclick={open}><Icon name="calendar" size={16}/>{chosen ? 'Eigener Zeitraum' : `${dayText(asked.from || from)} bis ${dayText(asked.to || to)}`}</button>
  </nav>
  <div class="area"><label class="sr-only" for="report-unit">Geschäftsbereich</label><select id="report-unit" value={business} onchange={event => goto(address(asked, event.currentTarget.value), {reset: false})}>{#each areas as [value, name]}<option {value}>{name}</option>{/each}</select></div>
</div>
{#if own}<form class="own" onsubmit={apply} novalidate>
  <div class="field"><label for="report-from">Von</label><input id="report-from" type="date" bind:value={start} bind:this={first}/></div>
  <div class="field"><label for="report-to">Bis</label><input id="report-to" type="date" bind:value={end}/></div>
  <button class="btn primary" type="submit">Auswerten</button>
  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
</form>{/if}

<style>
  .picker { display: flex; align-items: center; justify-content: space-between; gap: 10px 18px; margin-bottom: 22px; }
  .marks { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .mark { display: inline-flex; align-items: center; gap: 7px; flex: none; min-height: 38px; padding: 4px 12px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; font-weight: 500; line-height: 1.3; white-space: nowrap; box-shadow: inset 0 0 0 1px var(--line); }
  .mark.active { background: var(--well); color: var(--ink); font-weight: 600; box-shadow: var(--pressed), inset 0 0 0 1px var(--field-edge); }
  .area { position: relative; flex: none; } .area select { appearance: none; min-height: 38px; padding: 4px 36px 4px 12px; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--ink); font: inherit; font-weight: 500; box-shadow: inset 0 0 0 1px var(--line); cursor: pointer; } .area option { background: var(--paper); color: var(--ink); }
  .area::after { content: ''; position: absolute; top: 50%; right: 15px; width: 8px; height: 8px; border-right: 1.75px solid currentColor; border-bottom: 1.75px solid currentColor; pointer-events: none; translate: 0 -70%; rotate: 45deg; }
  .own { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin: -6px 0 24px; } .own .field { width: 190px; } .own .field-error { flex-basis: 100%; }
  @media (hover: hover) { .mark:not(.active):hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 5%, transparent); } }
  @media (pointer: coarse) { .mark, .area select { min-height: 44px; } }
  @media (max-width: 1240px) { .picker { flex-direction: column; align-items: stretch; } .area { align-self: flex-start; } }
  @media (max-width: 760px) {
    /* One line under the thumb, the area last. */
    .picker { position: relative; flex-direction: row; align-items: center; justify-content: flex-start; gap: 6px; margin-inline: -16px; margin-bottom: 14px; padding: 3px 16px; overflow: auto hidden; scrollbar-width: none; mask-image: linear-gradient(90deg, transparent, #000 16px calc(100% - 26px), transparent); } .marks { flex: none; flex-wrap: nowrap; } .area { align-self: auto; } .mark, .area select { min-height: 44px; }
    .own .field { flex: 1 1 140px; width: auto; min-width: 0; } .own .btn { width: 100%; }
  }
</style>
