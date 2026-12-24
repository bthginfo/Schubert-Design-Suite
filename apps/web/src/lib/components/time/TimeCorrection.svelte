<script lang="ts">
  import {onMount, untrack} from 'svelte';
  import {flip} from 'svelte/animate';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import {axisFor, clockOf, parseTime, timeText} from '#lib/client/dispatch-board.ts';
  import {activities, addPause, correctionPayload, dropPiece, edgeProblems, edgesOf, minuteOn, moveEdge, nearestInstant, onDay, samePieces, secondsOf, splitPiece, strikePiece, totalsOf, type Piece} from '#lib/client/time-day.ts';
  import {businessDay, durationText, hoursText, orderParts} from '#lib/client/time-format.ts';
  import {display} from '#lib/client/api.ts';
  import {calm} from '#lib/client/track-drag.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import MiniBand from './MiniBand.svelte';
  /**
   * One recording as a column of times. Every time belongs to the piece above and below it, so the day never gets a hole.
   * The dialog asks for a change, it does not make one: the recording stays, and another person decides.
   */
  let {data, original, start, pick = 0, settling = false, today, busy, problem, onsave, onclose}: {
    data: AppData; original: Piece[]; start: Piece[]; pick?: number; settling?: boolean; today: string; busy: boolean; problem: string;
    onsave: (snapshot: ReturnType<typeof correctionPayload>, reason: string) => void; onclose: () => void;
  } = $props();
  const uid = $props.id(), reasons = ['Pause vergessen', 'Zu spät gestartet', 'Feierabend vergessen', 'Falscher Auftrag'];
  let pieces = $state.raw(untrack(() => start.map(piece => ({...piece, activity: piece.kind === 'work' ? display(piece.activity || 'general', 'activity') : ''})))), chosen = $state(untrack(() => start[pick]?.id ?? '')), reason = $state(''), reviewed = $state(false), tried = $state(false), list = $state<HTMLElement>(), counter = 0;
  const now = Date.now(), before = untrack(() => original.map(piece => ({...piece, activity: piece.kind === 'work' ? display(piece.activity || 'general', 'activity') : ''})));
  const day = $derived(businessDay(pieces[0]!.from)), edges = $derived(edgesOf(pieces)), faults = $derived(edgeProblems(pieces, now)), changed = $derived(!samePieces(pieces, before));
  const old = $derived(totalsOf(before, now)), fresh = $derived(totalsOf(pieces, now)), firstDay = untrack(() => businessDay(before[0]!.from));
  const axis = $derived(axisFor([...before, ...(day === firstDay ? pieces : [])].map(piece => ({from: minuteOn(firstDay, piece.from), to: minuteOn(firstDay, piece.to!)}))));
  const orders = $derived.by(() => { const known = data.lookups?.orders ?? [], ids = new Set(known.map(order => order.id)); return [...known, ...[...new Set(pieces.map(piece => piece.orderId))].filter((id): id is string => !!id && !ids.has(id)).map(id => ({id, name: display(id, 'order_id', data)}))]; });
  const orderName = (piece: Piece) => { const parts = orderParts(orders.find(order => order.id === piece.orderId)?.name ?? ''); return parts.title || parts.number || 'Ohne Auftrag'; };
  const wall = (instant: number) => timeText(clockOf(instant).minutes);
  const long = new Intl.DateTimeFormat('de-DE', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin'});
  const edgeName = (index: number) => index === 0 ? 'Beginn' : index === edges.length - 1 ? 'Ende' : pieces[index]!.kind === 'break' ? 'Beginn der Pause' : pieces[index - 1]!.kind === 'break' ? 'Ende der Pause' : 'Auftragswechsel';
  const earlier = (index: number) => pieces.length === before.length && edgesOf(before)[index] !== edges[index] ? wall(edgesOf(before)[index]!) : '';

  const set = (index: number, instant: number) => { pieces = moveEdge(pieces, index, instant); };
  function type(index: number, value: string) { const minutes = parseTime(value); if (minutes !== null) set(index, nearestInstant(edges[index]!, minutes)); }
  /** Steps land on full five minutes. */
  const nudge = (index: number, by: number) => { const step = 300_000, current = edges[index]!, rest = current % step; set(index, by > 0 ? current - rest + step : rest ? current - rest : current - step); };
  const change = (index: number, values: Partial<Piece>) => { pieces = pieces.with(index, {...pieces[index]!, assigned: true, ...values}); };
  const apply = (next: Piece[] | null, open?: string) => { if (!next) return; pieces = next; chosen = open ?? ''; };
  onMount(() => { requestAnimationFrame(() => requestAnimationFrame(() => {
    const row = list?.querySelector<HTMLElement>('.open'); row?.scrollIntoView({block: 'center', behavior: 'instant'});
    if (matchMedia('(pointer: fine)').matches) list?.querySelectorAll<HTMLInputElement>('input[type=time]')[pick]?.focus();
  })); });
  const trouble = $derived(Object.keys(faults).length ? 'Bitte die markierten Uhrzeiten prüfen.' : !changed && !settling ? 'Es ist noch nichts geändert.' : reason.trim().length < 5 ? 'Bitte kurz angeben, was nicht stimmt (mindestens fünf Zeichen).' : !reviewed ? 'Bitte bestätigen, dass alle Pausen eingetragen sind.' : '');
  function save(event: SubmitEvent) { event.preventDefault(); tried = true; if (busy || trouble) return; onsave(correctionPayload(pieces), reason.trim()); }
</script>
<div class="modal-backdrop" role="presentation"><div class="modal correction" role="dialog" use:focusTrap aria-modal="true" aria-labelledby={`${uid}-title`} tabindex="-1" onkeydown={event => { if (event.key === 'Escape' && !busy) onclose(); }}>
  <header class="modal-header"><div><h2 id={`${uid}-title`}>Zeit korrigieren</h2><p>Ihre Aufzeichnung bleibt erhalten. Eine andere Person prüft die Änderung.</p></div><button class="icon-button" type="button" onclick={onclose} aria-label="Schließen" disabled={busy}><Icon name="close"/></button></header>
  <form onsubmit={save} novalidate><div class="modal-body">
    {#if problem || tried && trouble}<div class="notice error" role="alert"><Icon name="alert"/><div>{problem || trouble}</div></div>{/if}
    <div class="compare">
      <span>Bisher</span><MiniBand {day} pieces={day === firstDay ? before : onDay(before, day)} {now} {axis} height={22} label={`Bisher ${hoursText(old.work)} Arbeit`}/><b>{hoursText(old.work)}</b>
      <span>Neu</span><MiniBand {day} {pieces} {now} {axis} height={22} label={`Neu ${hoursText(fresh.work)} Arbeit`}/><b class:changed={fresh.work !== old.work}>{hoursText(fresh.work)}</b>
    </div>
    <div class="field day"><label for={`${uid}-day`}>{long.format(pieces[0]!.from)}</label><input id={`${uid}-day`} type="date" max={today} value={day} onchange={event => { if (/^\d{4}-\d{2}-\d{2}$/.test(event.currentTarget.value)) pieces = onDay(pieces, event.currentTarget.value); }}/></div>
    <ol class="column" bind:this={list}>
      {#each pieces as piece, index (piece.id)}
        <li class="step {piece.kind}" class:open={chosen === piece.id} animate:flip={{duration: calm() ? 0 : 200}}>
          {@render edge(index)}
          <div class="body">
            <button type="button" class="name" aria-expanded={chosen === piece.id} onclick={() => chosen = chosen === piece.id ? '' : piece.id}><span><strong>{piece.kind === 'break' ? 'Pause' : orderName(piece)}</strong>{#if piece.kind === 'work'}<small>{piece.activity}</small>{/if}</span><span class="long">{durationText(secondsOf(piece, now))}</span><Icon name="down" size={18}/></button>
            {#if chosen === piece.id}<div class="more">
              {#if piece.kind === 'work'}
                <div class="field"><label for={`${uid}-order-${index}`}>Auftrag</label><select use:searchableSelect={piece.orderId ?? ''} id={`${uid}-order-${index}`} value={piece.orderId ?? ''} onchange={event => change(index, {orderId: event.currentTarget.value || null})}><option value="">Ohne Auftrag</option>{#each orders as order (order.id)}<option value={order.id}>{order.name}</option>{/each}</select></div>
                <div class="field"><label for={`${uid}-activity-${index}`}>Tätigkeit</label><select use:searchableSelect={piece.activity} id={`${uid}-activity-${index}`} value={piece.activity} onchange={event => change(index, {activity: event.currentTarget.value})}>{#each activities.includes(piece.activity) ? activities : [piece.activity, ...activities] as item (item)}<option value={item}>{item}</option>{/each}</select></div>
                <div class="ways"><button type="button" class="btn small" onclick={() => { const id = `${uid}-${++counter}`; apply(addPause(pieces, index, 30, id), id); }} disabled={secondsOf(piece, now) < 1920}><Icon name="pause" size={16}/>Pause einfügen</button><button type="button" class="btn small" onclick={() => { const id = `${uid}-${++counter}`; apply(splitPiece(pieces, index, id), id); }} disabled={secondsOf(piece, now) < 120}><Icon name="briefcase" size={16}/>Auftragswechsel einfügen</button>{#if pieces.length > 1 && (index === 0 || index === pieces.length - 1)}<button type="button" class="btn small" onclick={() => apply(strikePiece(pieces, index))}><Icon name="trash" size={16}/>Nicht gearbeitet</button>{:else if pieces[index - 1]?.kind === 'work'}<button type="button" class="btn small" onclick={() => apply(dropPiece(pieces, index))}>Mit voriger Strecke verbinden</button>{/if}</div>
              {:else}<div class="ways"><button type="button" class="btn small" onclick={() => apply(dropPiece(pieces, index))}><Icon name="trash" size={16}/>Pause entfernen</button></div>{/if}
            </div>{/if}
          </div>
        </li>
      {/each}
      <li class="step last">{@render edge(pieces.length)}</li>
    </ol>
    <div class="field"><label for={`${uid}-reason`}>Was stimmt nicht? *</label><input id={`${uid}-reason`} bind:value={reason} required minlength="5" maxlength="500" autocomplete="off" aria-invalid={tried && reason.trim().length < 5 ? 'true' : undefined}/><div class="options">{#each reasons as item (item)}<button type="button" class="btn small" aria-pressed={reason === item} onclick={() => reason = item}>{item}</button>{/each}</div></div>
    <label class="check-field"><input type="checkbox" bind:checked={reviewed} required/><span>Alle Pausen, die ich gemacht habe, sind eingetragen.</span></label>
  </div><footer class="modal-footer"><button type="button" class="btn" onclick={onclose} disabled={busy}>Abbrechen</button><button type="submit" class="btn primary" disabled={busy}>{busy ? 'Wird gesendet …' : 'Korrektur beantragen'}</button></footer></form>
</div></div>
{#snippet edge(index: number)}
  <div class="edge" class:wrong={!!faults[index]}>
    <button type="button" class="step-button" aria-label={`${edgeName(index)} fünf Minuten früher`} onclick={() => nudge(index, -1)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button>
    <input type="time" aria-label={edgeName(index)} value={wall(edges[index]!)} aria-invalid={faults[index] ? 'true' : undefined} onchange={event => { type(index, event.currentTarget.value); event.currentTarget.value = wall(edgesOf(pieces)[index]!); }}/>
    <button type="button" class="step-button" aria-label={`${edgeName(index)} fünf Minuten später`} onclick={() => nudge(index, 1)}><Icon name="plus" size={18}/></button>
    <span class="note">{#if faults[index]}<b>{faults[index]}</b>{:else}{index === 0 ? 'Beginn' : index === edges.length - 1 ? 'Ende' : ''}{#if earlier(index)}{index === 0 || index === edges.length - 1 ? ', ' : ''}bisher {earlier(index)}{/if}{/if}</span>
  </div>
{/snippet}
<style>
  .correction { max-width: 680px; }
  form { display: contents; }
  .modal-body { display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: max-content; align-content: start; gap: 22px; }
  .modal-body .notice { margin: 0; }
  .compare { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px 14px; }
  .compare span:not(:global(.mini)) { color: var(--muted); }
  .compare b { font-weight: 600; font-variant-numeric: tabular-nums; }
  .compare .changed { color: var(--forest); }
  .day { display: grid; grid-template-columns: minmax(0, 1fr) 190px; align-items: center; gap: 14px; }
  .day label { font-family: var(--font-display); font-size: var(--type-section); font-stretch: 108%; }
  .column { display: grid; margin: 0; padding: 0; list-style: none; }
  .step { position: relative; }
  /* The band of the day, stood upright: work is a bar, a pause leaves the groove open. */
  .body { position: relative; margin: 4px 0 4px 22px; padding-left: 26px; }
  .body::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 8px; border-radius: 4px; background: var(--well); box-shadow: var(--pressed); }
  .work .body::before { background: var(--forest); box-shadow: inset 1px 1px 0 rgb(255 255 255 / .22); }
  .name { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 6px 10px; border-radius: var(--radius-control); text-align: left; line-height: 1.35; }
  .name > span:first-child { flex: 1; min-width: 0; }
  .name strong { font-weight: 600; overflow-wrap: anywhere; }
  .break .name strong { font-weight: 500; }
  .name small { display: block; color: var(--muted); font-size: var(--type-note); }
  .name .long { color: var(--muted); font-variant-numeric: tabular-nums; }
  .name > :global(svg) { flex: none; color: var(--muted); transition: rotate var(--move-fast) var(--ease); }
  .open .name > :global(svg) { rotate: 180deg; }
  .more { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; padding: 6px 10px 16px; }
  .ways { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; }
  .edge { display: flex; align-items: center; gap: 4px; }
  .edge input { width: 112px; min-height: 48px; padding: 8px 10px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: inherit; font: inherit; font-weight: 600; font-variant-numeric: tabular-nums; text-align: center; }
  .edge input::-webkit-calendar-picker-indicator { display: none; }
  .wrong input { border-color: var(--danger); }
  .step-button { display: grid; place-items: center; flex: none; width: 44px; height: 48px; border-radius: var(--radius-control); color: var(--muted); }
  .note { margin-left: 8px; min-width: 0; color: var(--muted); font-variant-numeric: tabular-nums; }
  .note b { color: var(--danger); font-weight: 500; }
  .options { display: flex; flex-wrap: wrap; gap: 6px; }
  .btn[aria-pressed=true] { background: var(--forest); color: var(--on-accent); }
  @media (hover: hover) { .name:hover, .step-button:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); color: var(--ink); } }
  @media (max-width: 760px) {
    .modal-body { gap: 18px; }
    .more { grid-template-columns: minmax(0, 1fr); padding-inline: 0; }
    .day { grid-template-columns: minmax(0, 1fr) 160px; }
    .name { padding-inline: 4px; }
    .ways .btn { flex: 1 1 auto; }
  }
</style>
