<script lang="ts">
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {orderParts} from '#lib/client/time-format.ts';
  import {activities, type Choice} from '#lib/client/time-day.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  /** What is planned today and what was worked on last lie ready as large tiles; everything else is one search away. */
  let {data, title, choices, orderId = $bindable(), activity = $bindable()}: {data: AppData; title: string; choices: Choice[]; orderId: string; activity: string} = $props();
  const uid = $props.id(), orders = $derived(data.lookups?.orders ?? []), pictured = $derived(choices.some(item => data.pictures?.[item.orderId]));
  const listed = $derived(orderId === '' || choices.some(item => item.orderId === orderId));
  // On the phone the two likeliest orders and the large buttons share one screen; the rest opens on demand.
  let unfolded = $state(false);
  const folds = $derived(!unfolded && choices.length > 0 && (orderId === '' || choices.slice(0, 2).some(item => item.orderId === orderId)));
  function choose(item: Choice) { orderId = item.orderId; if (activities.includes(item.activity)) activity = item.activity; }
</script>
<div class="choice" class:folds role="group" aria-labelledby={`${uid}-title`}>
  <h3 id={`${uid}-title`}>{title}</h3>
  <div class="tiles">
    {#each choices as item (item.orderId)}
      {@const parts = orderParts(item.title)}
      <label class="tile">
        <input type="radio" name={`${uid}-order`} checked={orderId === item.orderId} onchange={() => choose(item)}/>
        {#if pictured}<span class="picture"><RecordImage {data} id={item.orderId} slug="orders"/></span>{/if}
        <span class="words"><strong>{parts.title || parts.number}</strong><small>{item.why}</small></span>
        <span class="mark" aria-hidden="true"><Icon name="check" size={16}/></span>
      </label>
    {/each}
    <label class="tile plain">
      <input type="radio" name={`${uid}-order`} checked={orderId === ''} onchange={() => orderId = ''}/>
      <span class="words"><strong>Ohne Auftrag</strong><small>Zuordnung geht auch später</small></span>
      <span class="mark" aria-hidden="true"><Icon name="check" size={16}/></span>
    </label>
  </div>
  {#if folds}<button type="button" class="unfold" onclick={() => unfolded = true}>Andere Arbeit oder ohne Auftrag<Icon name="down" size={18}/></button>{/if}
  <div class="fields">
    {#if orders.length > choices.length}<div class="field"><label for="time-order">Anderer Auftrag</label><select use:searchableSelect={listed ? '' : orderId} id="time-order" value={listed ? '' : orderId} onchange={event => orderId = event.currentTarget.value}><option value="">Auftrag suchen</option>{#each orders as order (order.id)}<option value={order.id}>{order.name}</option>{/each}</select></div>{/if}
    <div class="field"><label for="time-activity">Tätigkeit</label><select use:searchableSelect={activity} id="time-activity" bind:value={activity}>{#each activities as item (item)}<option value={item}>{item}</option>{/each}</select></div>
  </div>
</div>
<style>
  .choice { display: grid; gap: 14px; min-width: 0; }
  h3 { font-size: var(--type-card); font-weight: 600; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 236px), 1fr)); gap: 10px; }
  .tile { position: relative; display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 76px; padding: 12px 40px 12px 14px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); line-height: 1.35; cursor: pointer; transition: box-shadow var(--move-fast) var(--ease); }
  .tile:not(:has(.picture)) { padding-left: 18px; }
  .tile input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .picture { flex: none; }
  .words { min-width: 0; }
  strong { display: -webkit-box; overflow: hidden; font-weight: 600; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); }
  .mark { position: absolute; top: 10px; right: 10px; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--forest); color: var(--on-accent); opacity: 0; transform: scale(.7); transition: opacity var(--move-fast) var(--ease), transform var(--move-fast) var(--ease); }
  .tile:has(:checked) { box-shadow: inset 0 0 0 2px var(--forest), var(--contact); }
  .tile:has(:checked) .mark { opacity: 1; transform: none; }
  .tile:has(:focus-visible) { outline: 2px solid var(--forest); outline-offset: 3px; }
  .plain { background: none; box-shadow: inset 0 0 0 1px var(--field-edge); }
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 12px; }
  .unfold { display: none; }
  @media (hover: hover) { .tile:hover strong { color: var(--forest); } }
  @media (max-width: 760px) { .tiles { gap: 8px; } .tile { min-height: 68px; padding-block: 10px; } .fields { grid-template-columns: repeat(2, minmax(0, 1fr)); } .fields > :only-child { grid-column: 1 / -1; } }
  @media (max-width: 760px) {
    .folds .tile:nth-child(n + 3), .folds .fields { display: none; }
    .unfold { display: flex; align-items: center; gap: 6px; min-height: 44px; margin: -6px 0; color: var(--forest); font-weight: 600; }
  }
  @media (max-width: 380px) { .fields { grid-template-columns: 1fr; } }
  @media (prefers-reduced-motion: reduce) { .tile, .mark { transition: none; } }
</style>
