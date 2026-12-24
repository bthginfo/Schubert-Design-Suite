<script lang="ts">
  import type {Row} from '#lib/client/types.ts';
    import {lengthText, shortDay} from '#lib/client/dispatch-board.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  /** Open work without a date. Every piece can be dragged into a lane or assigned with its button. */
  let {work, total, today, pictures = {}, held = '', folded = $bindable(false), assignable, onassign, ongrab}: {
    work: Row[]; total: number; today: string; pictures?: Record<string, any>; held?: string; folded?: boolean; assignable: boolean; onassign: (work: Row) => void; ongrab: (event: PointerEvent, work: Row) => void;
  } = $props();
  const uid = $props.id();
  const due = (item: Row) => item.due_date ? `${item.due_date < today ? 'seit' : 'bis'} ${shortDay(item.due_date)}` : '';
</script>

<section class="tray" class:folded aria-labelledby={`${uid}-title`}>
  <header>
    <h3 id={`${uid}-title`}>Noch ohne Termin</h3><span class="count">{total}</span>
    <button class="icon-button" type="button" aria-expanded={!folded} aria-controls={`${uid}-list`} aria-label={folded ? 'Arbeiten ohne Termin zeigen' : 'Arbeiten ohne Termin einklappen'} title={folded ? 'Zeigen' : 'Einklappen'} onclick={() => folded = !folded}><Icon name={folded ? 'panel-open' : 'panel-close'} size={19}/></button>
  </header>
  {#if !folded}
    <ul id={`${uid}-list`} class="well">
      {#each work as item (item.id)}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <li class="work" class:held={held === item.id} onpointerdown={event => assignable && !(event.target as HTMLElement).closest('button') && ongrab(event, item)} oncontextmenu={event => assignable && matchMedia('(pointer: coarse)').matches && event.preventDefault()}>
          <a href={`/work-packages/${item.id}`} draggable="false">{#if pictures[item.plan_id]}<PlanImage card={pictures[item.plan_id]} size="s"/>{/if}<span><strong>{item.name}</strong><span class="for">{item.customer_name ?? item.order_title ?? item.order_number}</span></span></a>
          <p class:late={item.due_date && item.due_date < today}>{#if Number(item.planned_hours) > 0}<span>{lengthText(Number(item.planned_hours) * 60)} geplant</span>{/if}{#if due(item)}<span>{item.due_date < today ? 'Überfällig ' : ''}{due(item)}</span>{/if}</p>
          {#if assignable}<button class="assign" type="button" aria-label={`„${item.name}“ zuweisen`} onclick={() => onassign(item)}>Zuweisen</button>{/if}
        </li>
      {:else}<li class="none">Jede offene Arbeit hat einen Termin.</li>{/each}
      {#if total > work.length}<li class="none"><a class="text-link" href="/work-packages">Alle {total} Arbeitspakete ansehen</a></li>{/if}
    </ul>
  {/if}
</section>

<style>
  .tray { min-width: 0; }
  header { display: flex; align-items: center; gap: 8px; min-height: 44px; }
  h3 { font-size: 1rem; }
  header .icon-button { margin-left: auto; }
  ul { display: grid; gap: 8px; margin: 0; padding: 8px; list-style: none; }
  .work { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; align-content: space-between; border-radius: 6px; background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .work a { grid-column: 1 / -1; display: flex; gap: 11px; padding: 11px 12px 4px; border-radius: 6px; }
  .work a :global(.plan-image) { width: 64px; height: 48px; margin-top: 2px; }
  .work a > span:last-child { min-width: 0; }
  .work strong { display: block; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; hyphens: auto; hyphenate-limit-chars: 10 4 4; }
  .for { display: block; color: var(--muted); font-size: var(--type-note); line-height: 1.4; overflow-wrap: anywhere; }
  .work p { align-self: center; padding: 0 0 10px 12px; font-size: var(--type-note); line-height: 1.35; font-variant-numeric: tabular-nums; }
  .work p span { display: block; }
  .work .late { color: var(--danger); font-weight: 500; }
  .assign { min-height: 44px; padding: 8px 14px; border-radius: 6px; color: var(--forest); font-weight: 600; }
  .work.held { opacity: .45; }
  .none { padding: 10px 6px; color: var(--muted); font-size: 1rem; line-height: 1.5; }
  @media (hover: hover) { .work a:hover strong { color: var(--forest); } .assign:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); } }
  /* Beside narrow lanes the tray becomes a shelf above them. */
  @media (max-width: 1180px) and (min-width: 761px) {
    ul { grid-auto-flow: column; grid-auto-columns: minmax(230px, 1fr); overflow-x: auto; scrollbar-width: thin; }
  }
</style>
