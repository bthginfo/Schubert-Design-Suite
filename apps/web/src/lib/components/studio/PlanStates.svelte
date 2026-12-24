<script lang="ts">
  import { localPlanCard } from '@schubert/geometry';
  import type { DesignSnapshot } from '@schubert/contracts';
  import { statuses } from '#lib/client/api.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  /** The variants of a project and the saved states of the open one. A state is looked at with one tap and never changes. */
  let { projectId, kind, variants, variantId, states, shownId, currentId, read, materials, canEdit, readonly, busy, newName = $bindable(''), stateName = $bindable(''), oncreate, onname, onshow, oncompare }: {
    projectId: string; kind: string; variants: any[]; variantId: string; states: any[]; /** State on the table right now. */ shownId: string; currentId: string; read: (variantId: string) => DesignSnapshot | null; materials: any[]; canEdit: boolean; readonly: boolean; busy: boolean;
    newName?: string; stateName?: string; oncreate: () => void; onname: (event: SubmitEvent) => Promise<void>; onshow: (id: string) => void; oncompare: () => void;
  } = $props();
  const cards = $derived(new Map(variants.map(variant => { const plan = read(variant.id); let card = null; try { card = plan ? localPlanCard(plan, materials) : null; } catch { /* The name still helps. */ } return [variant.id, card]; })));
  let naming = $state(false), limit = $state(8);
  const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: 'numeric', month: 'long', year: 'numeric' }), clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
  function when(value: string | null | undefined) { if (!value) return ''; const date = new Date(value), text = day.format(date), today = day.format(new Date()), before = day.format(new Date(Date.now() - 86400000)); return `${text === today ? 'Heute' : text === before ? 'Gestern' : text.replace(` ${new Date().getFullYear()}`, '')}, ${clock.format(date)} Uhr`; }
  const titleOf = (state: any) => state.name ?? state.label ?? `Stand ${state.revision_number ?? state.version ?? ''}`.trim();
  async function name(event: SubmitEvent) { await onname(event); if (!stateName) naming = false; }
</script>

<div class="plan-states">
  <section aria-labelledby="variants-title"><h3 id="variants-title">Varianten</h3>
    <nav aria-label="Projektvarianten">{#each variants as variant (variant.id)}<a href={`/studio/${projectId}?variant=${variant.id}`} aria-current={variant.id === variantId ? 'page' : undefined}><PlanImage card={cards.get(variant.id) ?? null} {kind}/><span><strong>{variant.name ?? 'Variante'}</strong><small>{variant.id === variantId ? 'Gerade geöffnet' : statuses[variant.status] ?? 'Entwurf'}</small></span></a>{/each}</nav>
    {#if variants.length > 1}<button type="button" class="btn wide" onclick={oncompare}><Icon name="beside" size={18}/>Varianten vergleichen</button>{/if}
    <form class="create" onsubmit={event => { event.preventDefault(); oncreate(); }}><label for="new-variant-name">Neue Variante</label><p>Eine Kopie {readonly ? 'des gezeigten früheren Stands' : 'dieser Planung'}, in der Sie frei ändern können.</p><div class="row"><input id="new-variant-name" bind:value={newName} maxlength="150" autocomplete="off" placeholder="Heller Naturstein" disabled={!canEdit}/><button type="submit" class="btn primary" disabled={!canEdit || busy}>Anlegen</button></div></form>
  </section>
  <section aria-labelledby="states-title"><h3 id="states-title">Stände dieser Variante</h3><p>Jedes Speichern hält einen Stand fest. Tippen Sie auf einen früheren, um ihn anzusehen.</p>
    <ol>{#each states.slice(0, limit) as state (state.id)}<li class:shown={state.id === shownId}><button type="button" aria-pressed={state.id === shownId} onclick={() => onshow(state.id)}><span><strong>{titleOf(state)}</strong><small>{when(state.created_at)}</small></span>{#if state.id === currentId}<em>Aktuell</em>{:else if state.id === shownId}<em>Wird gezeigt</em>{/if}</button></li>{/each}</ol>
    {#if states.length > limit}<button type="button" class="btn wide" onclick={() => limit += 20}>Ältere Stände zeigen</button>{/if}
    {#if naming}<form class="create" onsubmit={name}><label for="state-name">Wie soll der aktuelle Stand heißen?</label><div class="row"><!-- svelte-ignore a11y_autofocus (The field appears because its button was pressed.) --><input id="state-name" autofocus bind:value={stateName} maxlength="150" required autocomplete="off" placeholder="Abstimmung mit dem Kunden" disabled={!canEdit || readonly || busy}/><button type="submit" class="btn primary" disabled={!canEdit || readonly || busy || !stateName.trim()}>Speichern</button></div></form>
    {:else}<button type="button" class="btn wide" disabled={!canEdit || readonly || busy} onclick={() => naming = true}>Aktuellen Stand benennen</button>{#if readonly}<p>Zum Benennen erst den aktuellen Stand antippen.</p>{/if}{/if}
  </section>
</div>

<style>
  .plan-states { display: grid; gap: 28px; font-size: 1rem; line-height: 1.45; } section { display: grid; gap: 10px; min-width: 0; } h3 { margin: 0; font: 620 var(--type-card)/1.35 var(--font-display); } p { margin: 0; color: var(--muted); }
  nav, ol { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; } nav a, li button { display: flex; align-items: center; gap: 14px; box-sizing: border-box; width: 100%; min-height: 56px; padding: 8px 10px; border-radius: var(--radius-control); color: var(--ink); text-align: left; } nav :global(.plan-image) { width: 72px; } nav a > span, li span { flex: 1; min-width: 0; } strong { display: block; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; } small { display: block; color: var(--muted); font-size: var(--type-note); }
  a[aria-current], .shown button { background: var(--well); box-shadow: var(--pressed); } em { flex: none; color: var(--forest); font-size: var(--type-note); font-style: normal; font-weight: 600; }
  @media (hover: hover) { nav a:hover:not([aria-current]), li:not(.shown) button:hover { background: var(--wash); } }
  .wide { width: 100%; } .create { display: grid; gap: 6px; padding-top: 6px; } label { font-weight: 600; } .row { display: flex; gap: 8px; margin-top: 4px; } input { flex: 1; box-sizing: border-box; width: 100%; min-width: 0; min-height: 48px; padding: 10px 13px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: var(--ink); font: inherit; } .row .btn { min-height: 48px; }
  :is(a, button, input):focus-visible { outline: 2px solid var(--forest); outline-offset: 1px; }
</style>
