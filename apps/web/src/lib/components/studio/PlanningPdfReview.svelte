<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { PlanningPdfReview } from '@schubert/documents';
  import { focusTrap } from '#lib/client/focus-trap.ts';
  import Icon from '../Icon.svelte';

  let { variantId, revisionId, onclose }:
    { variantId: string; revisionId: string; onclose: () => void } = $props();
  let review = $state<PlanningPdfReview | null>(null), error = $state(''), loading = $state(true);
  let viewId = $state<PlanningPdfReview['views'][number]['id'] | undefined>();
  let selectedId = $state(''), zoom = $state(false);
  let canvas = $state<HTMLDivElement>();
  let controller: AbortController | undefined;
  const file = $derived('/api/v1/designs/' + variantId + '/export?revision_id=' + encodeURIComponent(revisionId));
  const current = $derived(review?.views.find(item => item.id === viewId) ?? review?.views[0]);
  const selected = $derived(current?.labels.find(label => label.id === selectedId));
  const findings = $derived((review?.views ?? []).flatMap(view =>
    view.labels.filter(label => label.state !== 'clear').map(label => ({ view, label }))));
  const unresolved = $derived(findings.filter(item => item.label.state === 'review').length);
  /** The drawing with a little air fills the sheet, not the empty rest of the page. */
  let extent = $state<{ id: string; x: number; y: number; width: number; height: number } | null>(null);
  $effect(() => {
    const id = current?.id, svg = canvas?.querySelector('svg');
    if (!id || !svg) return;
    void tick().then(() => { const box = svg.getBBox(); if (box.width && box.height && current?.id === id) extent = { id, x: box.x, y: box.y, width: box.width, height: box.height }; });
  });
  /** „Stele · 800 × 1200 × 160 mm · Breite“ names the part and its side; the size stands in the drawing. */
  const place = (text: string) => text.replace(/ · [\d.,]+ × [^·]*/g, '').split('·').map(part => part.trim()).filter(Boolean).join(', ');
  const viewport = $derived.by(() => {
    if (!current) return '0 0 1 1';
    if (!selected && extent?.id === current.id) return `${extent.x - 16} ${extent.y - 16} ${extent.width + 32} ${extent.height + 32}`;
    if (!selected) return `0 115 ${current.width} ${current.height - 220}`;
    const width = Math.min(current.width, Math.max(270, selected.box.width + 180));
    const height = width * .62;
    const x = Math.max(0, Math.min(current.width - width, selected.box.x + (selected.box.width - width) / 2));
    const y = Math.max(0, Math.min(current.height - height, current.height - selected.box.y - (selected.box.height + height) / 2));
    return `${x} ${y} ${width} ${height}`;
  });

  async function load() {
    controller?.abort();
    const active = new AbortController();
    controller = active;
    loading = true;
    error = '';
    try {
      const response = await fetch(file + '&kind=pdf-check', { signal: active.signal });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) throw Error(body?.error?.message || 'Die Vorschau konnte nicht geladen werden.');
      if (!active.signal.aborted) review = body.result;
    } catch (cause) {
      if (!active.signal.aborted) error = cause instanceof Error ? cause.message : 'Die Vorschau konnte nicht geladen werden.';
    } finally {
      if (!active.signal.aborted) loading = false;
    }
  }

  function chooseView(view: NonNullable<typeof current>) {
    viewId = view.id;
    selectedId = '';
    zoom = false;
    canvas?.scrollTo(0, 0);
  }

  async function locate(item: typeof findings[number]) {
    chooseView(item.view);
    selectedId = item.label.id;
    await tick();
    canvas?.focus({ preventScroll: true });
  }

  const viewNames = { top: 'Oben', front: 'Front', side: 'Seite' } as const;
  onMount(() => {
    void load();
    return () => controller?.abort();
  });
</script>

<div class="modal-backdrop" role="presentation">
  <div class="modal pdf-review" role="dialog" aria-modal="true" aria-labelledby="pdf-review-title"
    tabindex="-1" use:focusTrap onkeydown={(event) => { if (event.key === 'Escape') onclose(); }}>
    <header class="modal-header">
      <div><h2 id="pdf-review-title">Planungs-PDF prüfen</h2>
        <p>{review ? 'Maßansichten von Stand ' + review.revision : 'So kommen die Maße aufs Papier.'}</p>
      </div>
      <button class="icon-button" aria-label="Vorschau schließen" onclick={onclose}><Icon name="close" size={19}/></button>
    </header>
    <div class="modal-body review-body" aria-busy={loading}>
      {#if loading}<p role="status" class="wait">Die Zeichnungen werden vorbereitet …</p>
      {:else if error}<div role="alert" class="notice error"><div>{error}</div>
        <button class="btn small" onclick={load}>Erneut versuchen</button>
      </div>
      {:else if review && current}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can pan the enlarged drawing inside this scroll region.) -->
        <div class="review-canvas" class:zoomed={zoom && !selected} role="region" aria-label={'Maßansicht ' + current.title} tabindex="0" bind:this={canvas}>
          <svg viewBox={viewport} class:zoom role="img" aria-label={current.title}>
            <g transform={`translate(0 ${current.height}) scale(1 -1)`}>
              {#each current.outlines as outline}
                <path d={outline.path} fill={outline.erase ? 'white' : 'none'}
                  stroke={outline.erase ? 'white' : outline.demolition ? '#9e4029' : outline.opening ? '#315c4c' : '#202522'}
                  stroke-width={outline.secondary ? .35 : outline.opening ? 1.3 : .65}
                  stroke-dasharray={outline.demolition ? '7 4' : outline.dashed ? '4 3' : undefined}/>
              {/each}
              {#each current.lines as line}
                <line x1={line.start.x} y1={line.start.y} x2={line.end.x} y2={line.end.y} stroke="#657168" stroke-width=".5"/>
              {/each}
              {#each current.ticks as line}
                <line x1={line.start.x} y1={line.start.y} x2={line.end.x} y2={line.end.y} stroke="#315c4c" stroke-width=".7"/>
              {/each}
              {#each current.markers as point}
                <circle cx={point.x} cy={point.y} r="6" fill="white" stroke="#315c4c" stroke-width=".6"/>
              {/each}
              {#each current.labels as label (label.id)}
                {#if label.leader}<line x1={label.leader.start.x} y1={label.leader.start.y}
                  x2={label.leader.end.x} y2={label.leader.end.y} stroke="#657168" stroke-width=".5" stroke-dasharray="2 2"/>{/if}
              {/each}
              {#each current.labels as label (label.id)}
                <rect x={label.box.x} y={label.box.y} width={label.box.width} height={label.box.height}
                  fill={label.id === selectedId ? '#fff0bc' : '#ffffff'}
                  stroke={label.state === 'review' || label.id === selectedId ? '#a55614' : undefined} stroke-width="1.3"/>
              {/each}
            </g>
            {#each current.markers as point}
              <text x={point.x} y={current.height - point.y + 3} text-anchor="middle" font-size="8" fill="#315c4c">{point.index}</text>
            {/each}
            {#each current.labels as label (label.id)}
              <text x={label.x} y={current.height - label.y} font-size={label.size} textLength={label.width}
                lengthAdjust="spacingAndGlyphs" fill="#244e3d">{label.text}</text>
            {/each}
          </svg>
        </div>
        <div class="review-side">
          <div class="review-controls">
            <div class="review-views" role="group" aria-label="Maßansicht">{#each review.views as view (view.id)}<button type="button" aria-pressed={current.id === view.id} onclick={() => chooseView(view)}>{viewNames[view.id]}</button>{/each}</div>
            <button type="button" class="btn zoom-control" aria-pressed={zoom || !!selected} onclick={() => { if (selectedId) selectedId = ''; else zoom = !zoom; }}><Icon name="search" size={17}/>{selected || zoom ? 'Ganze Ansicht' : 'Vergrößern'}</button>
          </div>
          <section class="findings" aria-label="Lesbarkeit der Maße">
            <p class="verdict" class:open={unresolved > 0}><Icon name={unresolved ? 'alert' : 'check'} size={20}/><span><strong>{unresolved ? unresolved === 1 ? 'Ein Maß ist noch verdeckt' : `${unresolved} Maße sind noch verdeckt` : 'Alle Maße sind frei lesbar'}</strong>{unresolved ? 'Tippen Sie es an und rücken Sie es danach im Plan zur Seite.' : findings.length ? 'Diese hat das Programm dafür zur Seite gerückt:' : 'Sie können das PDF weitergeben.'}</span></p>
            {#if findings.length}<ul>{#each findings as item (item.label.id)}<li><button type="button" class="review-finding" aria-pressed={selectedId === item.label.id} onclick={() => locate(item)}>
              <span><strong>{item.label.text}</strong><small>{viewNames[item.view.id]}: {place(item.label.description)}</small></span><em class:open={item.label.state === 'review'}>{item.label.state === 'review' ? 'Verdeckt' : 'Gerückt'}</em></button></li>{/each}</ul>{/if}
          </section>
          {#if current.outlines.some(outline => outline.demolition)}<p class="demolition-key"><svg width="30" height="8" aria-hidden="true"><line x1="0" y1="4" x2="30" y2="4" stroke="#9e4029" stroke-width="2" stroke-dasharray="7 4"/></svg>Rückbau: Diese Teile werden entfernt.</p>{/if}
        </div>
      {/if}
    </div>
    <footer class="modal-footer">
      <button type="button" class="btn" onclick={onclose}>Schließen</button>
      {#if review}<a class="btn primary" data-sveltekit-reload href={file + '&kind=pdf'}><Icon name="download" size={17}/>PDF herunterladen</a>{/if}
    </footer>
  </div>
</div>

<style>
  .pdf-review { display: flex; flex-direction: column; box-sizing: border-box; width: min(1200px, calc(100vw - 48px)); max-width: none; height: min(860px, calc(100dvh - 40px)); max-height: none; }
  .modal-header, .modal-footer { flex: none; } .modal-footer :is(a, button) { min-height: 48px; }
  .review-body { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; min-width: 0; min-height: 0; overflow: hidden; } .review-body > :is(.wait, .notice) { grid-column: 1 / -1; align-self: start; } .wait { margin: 0; color: var(--muted); font-size: 1rem; }
  /* The sheet stays white in the dark as well: it shows what the printer puts on paper. */
  .review-canvas { min-height: 0; border-radius: var(--radius-panel); background: #fff; box-shadow: var(--bevel), var(--contact); overflow: auto; color-scheme: light; } .review-canvas > svg { display: block; width: 100%; height: 100%; font-family: system-ui, sans-serif; } .review-canvas.zoomed > svg { width: 185%; height: auto; min-height: 100%; }
  .review-side { display: flex; flex-direction: column; gap: 18px; min-width: 0; min-height: 0; overflow-y: auto; padding: 2px; }
  .review-controls { display: grid; gap: 10px; } .review-views { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 2px; padding: 3px; border-radius: var(--radius-control); background: var(--well); box-shadow: var(--pressed); } .review-views button { min-height: 44px; border-radius: 6px; font-size: 1rem; font-weight: 550; } .review-views button[aria-pressed=true] { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .zoom-control { min-height: 44px; }
  .findings { display: grid; gap: 8px; } .verdict { display: flex; gap: 12px; margin: 0; color: var(--muted); font-size: 1rem; line-height: 1.45; } .verdict :global(svg) { flex: none; margin-top: 2px; color: var(--success); } .verdict.open :global(svg) { color: var(--warning); } .verdict strong { display: block; color: var(--ink); font-weight: 600; }
  ul { margin: 0; padding: 0; list-style: none; } li + li { border-top: 1px solid var(--line-soft); }
  .review-finding { display: flex; align-items: center; justify-content: space-between; gap: 12px; box-sizing: border-box; width: 100%; min-height: 56px; padding: 8px 10px; border-radius: var(--radius-control); color: var(--ink); font-size: 1rem; line-height: 1.35; text-align: left; } .review-finding span { min-width: 0; } .review-finding strong { display: block; font-weight: 600; font-variant-numeric: tabular-nums; } .review-finding small { display: block; color: var(--muted); font-size: var(--type-note); overflow-wrap: anywhere; } .review-finding em { flex: none; color: var(--muted); font-size: var(--type-note); font-style: normal; } .review-finding em.open { color: var(--warning); font-weight: 600; }
  .review-finding[aria-pressed=true] { background: var(--well); box-shadow: var(--pressed); } @media (hover: hover) { .review-finding:hover:not([aria-pressed=true]) { background: var(--wash); } }
  .demolition-key { display: flex; align-items: center; gap: 10px; margin: 0; font-size: var(--type-note); } .demolition-key svg { flex: none; padding: 3px 5px; box-sizing: content-box; border-radius: 4px; background: #fff; }
  .pdf-review :is(button, a):focus-visible, .review-canvas:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; } .review-finding:focus-visible { outline-offset: -2px; }
  @media (max-width: 760px) {
    .pdf-review { width: 100%; height: 100dvh; border-radius: 0; } .review-body { display: flex; flex-direction: column; gap: 16px; overflow-y: auto; } .review-canvas { flex: none; height: 44dvh; } .review-side { overflow: visible; } .modal-footer :is(a, button) { flex: 1; }
  }
</style>
