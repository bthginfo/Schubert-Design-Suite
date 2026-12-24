<script lang="ts">
  import type {Row} from '#lib/client/types.ts';
  import {movable} from '#lib/client/dispatch-board.ts';
  import PlanImage from '../PlanImage.svelte';
  /** One assignment lying in the lane of a person: a link to its record, with a way to move it that needs no dragging. */
  let {assignment, context, picture, time, from = '', state = '', overlap = false, held = false, blocked = false, saving = false, band, resizable = false, help, onassign, ongrab, onstretch, onkey}: {
    assignment: Row; context?: Row; picture?: any; time: string; from?: string; state?: string; overlap?: boolean; held?: boolean; blocked?: boolean; saving?: boolean;
    band?: {left: number; width: number}; resizable?: boolean; help?: string;
    onassign?: (assignment: Row) => void; ongrab?: (event: PointerEvent, assignment: Row) => void; onstretch?: (event: PointerEvent, assignment: Row) => void; onkey?: (event: KeyboardEvent, assignment: Row) => void;
  } = $props();
  const title = $derived(assignment.title || 'Einsatz');
  // The customer is only repeated when the task does not already name them.
  const about = $derived([context?.customer_name, context?.order_title].find(name => name && !title.includes(name)) ?? '');
  const canMove = $derived(movable(assignment) && !!onassign);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="shift" class:draft={assignment.status === 'draft'} class:fixed={!movable(assignment)} class:overlap class:held class:blocked class:saving data-shift={assignment.id} aria-busy={saving}
  onpointerdown={event => canMove && !saving && !(event.target as HTMLElement).closest('button, .stretch') && ongrab?.(event, assignment)}
  oncontextmenu={event => canMove && matchMedia('(pointer: coarse)').matches && event.preventDefault()}>
  <a class="open" href={`/dispatch/${assignment.id}`} draggable="false" aria-describedby={canMove ? help : undefined} onkeydown={event => canMove && onkey?.(event, assignment)}>
    {#if picture}<span class="picture"><PlanImage card={picture} size="s"/></span>{/if}
    <span class="lines">
      <span class="when"><span class="span">{time}</span>{#if from}<span class="from" aria-hidden="true">{from} Uhr</span>{/if}</span>
      <strong class="what">{title}</strong>
      {#if saving}<span class="word">Wird gespeichert</span>{:else if overlap}<span class="word clash">Überschneidung</span>{:else if state}<span class="word">{state}</span>{/if}
      {#if about}<span class="about">{about}</span>{/if}
      {#if context?.place}<span class="where">{context.place}</span>{/if}
    </span>
  </a>
  {#if canMove}<button class="assign" type="button" disabled={saving} aria-label={`„${title}“ zuweisen`} title="Zuweisen" onclick={() => onassign?.(assignment)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M18.5 8v6m3-3h-6"/></svg></button>{/if}
  {#if band}<span class="band" aria-hidden="true"><i style:left={`${band.left}%`} style:width={`${band.width}%`}></i></span>{/if}
  {#if resizable && canMove && !saving}<span class="stretch" aria-hidden="true" onpointerdown={event => { event.stopPropagation(); onstretch?.(event, assignment); }}></span>{/if}
</div>

<style>
  .shift { --row: 21px; position: relative; min-width: 0; height: 100%; border-radius: 6px; background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); color: var(--ink); cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; transition: transform var(--move-fast) var(--ease); }
  .shift::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 4px; border-radius: 6px 0 0 6px; background: var(--forest); }
  .open { container-type: inline-size; display: flex; gap: 10px; height: 100%; padding: 7px 10px 7px 14px; border-radius: 6px; line-height: var(--row); }
  .picture { display: none; flex: none; width: 64px; height: 48px; margin-top: 3px; }
  .picture :global(.plan-image) { width: 100%; height: 100%; }
  /* Whole lines only: what does not fit is left out, never cut through. */
  .lines { display: flex; flex: 1; flex-direction: column; min-width: 0; max-height: calc(var(--rows, 4) * var(--row)); overflow: hidden; }
  .lines > * { flex: none; }
  .when { max-width: calc(100% - 28px); overflow: hidden; color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .from { display: none; }
  .what { font-weight: 600; overflow-wrap: anywhere; hyphens: auto; hyphenate-limit-chars: 10 4 4; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .about, .where { color: var(--muted); font-size: var(--type-note); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .word { color: var(--warning); font-size: var(--type-note); font-weight: 600; }
  .word.clash { color: var(--danger); }
  .assign { position: absolute; top: 1px; right: 1px; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 5px; color: var(--muted); }
  .assign::after { content: ''; position: absolute; inset: -5px -2px -5px -5px; }
  .band { position: absolute; inset: auto 8px 6px 14px; height: 3px; border-radius: 2px; background: color-mix(in srgb, var(--ink) 12%, transparent); overflow: hidden; }
  .band i { position: absolute; inset-block: 0; min-width: 4px; border-radius: 2px; background: var(--muted); }
  .shift:has(.band) .open { padding-bottom: 16px; }
  .stretch { position: absolute; inset: 0 -3px 0 auto; width: 14px; cursor: ew-resize; touch-action: none; }
  .stretch::after { content: ''; position: absolute; inset: 0; margin: auto 5px auto auto; width: 3px; height: 18px; border-radius: 2px; background: var(--field-edge); opacity: .55; }
  /* A draft is only chalked in: it lies flat until it is confirmed. */
  .draft { background: color-mix(in srgb, var(--surface-raised) 62%, var(--well)); box-shadow: none; outline: 1.5px dashed var(--field-edge); outline-offset: -1.5px; }
  .draft::before { background: transparent; }
  .fixed { cursor: default; }
  .fixed::before { background: var(--field-edge); }
  .overlap::before, .blocked::before { background: var(--danger); }
  .overlap .open, .blocked .open { background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--danger) 13%, transparent) 0 5px, transparent 5px 11px); }
  .held { z-index: 6; cursor: grabbing; box-shadow: var(--bevel), var(--cast); transform: scale(1.02); outline: 2px solid var(--forest); outline-offset: 1px; background: var(--surface-raised); }
  .held.blocked { outline-color: var(--danger); }
  .saving { opacity: .72; cursor: progress; }
  .open:focus-visible { outline-offset: 1px; }
  @media (hover: hover) {
    .assign:hover { background: color-mix(in srgb, var(--ink) 9%, transparent); color: var(--ink); }
    .open:hover .what { color: var(--forest); }
    .stretch { opacity: 0; }
    .shift:hover .stretch { opacity: 1; }
  }
  @container (min-width: 184px) { .picture { display: block; } }
  /* In a narrow week column the task itself matters more than a cut-off customer name. */
  @container (max-width: 150px) { .shift:not(.draft, .overlap) .what { -webkit-line-clamp: 3; line-clamp: 3; } }
  /* Where the end would not fit, the start is enough: the band below shows how long it lasts. */
  @container (max-width: 92px) { .when { max-width: calc(100% - 20px); } .span:has(+ .from) { position: absolute; clip-path: inset(50%); } .from { display: inline; } .what { font-size: var(--type-note); hyphenate-limit-chars: 7 3 3; } }
  @media (pointer: coarse) { .stretch { width: 24px; } }
</style>
