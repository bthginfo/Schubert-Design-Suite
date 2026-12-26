<script lang="ts">
  import type { DesignView } from '@schubert/geometry';
  /**
   * The one tool bar, laid on the bench below the plan. It never moves: sheets end above it, and what belongs to a
   * single part stands beside that part. Rare things are in „Mehr“.
   */
  type Tool = 'select' | 'pan' | 'measure';
  let { memorial, view, tool, zoom, editable, moreOpen = false, letteringActive = false, waiting = false, part = false, height = $bindable(0), onview, onpreview, onselect, onlettering, onmeasure, onzoom, onfit, onundo, canUndo = false }: {
    memorial: boolean; view: DesignView | '3d'; tool: Tool; zoom: number; editable: boolean; moreOpen?: boolean; /** An inscription (memorial) or a material (room) is being worked on. */ letteringActive?: boolean; /** The room is being loaded; its button answers at once. */ waiting?: boolean; /** Phone: a selected part has put its own tools into the lower row. */ part?: boolean;
    /** Height of the bar including its distance to the edge, so the plan can stay above it. */ height?: number;
    onview: (view: DesignView | '3d') => void; /** The pointer is on its way to 3D. */ onpreview?: () => void; onselect: () => void; onlettering: () => void; onmeasure: () => void;
    onzoom: (larger: boolean) => void; onfit: () => void; onundo: () => void; canUndo?: boolean;
  } = $props();
  const shown = $derived(waiting ? '3d' : view);
  const views = $derived<{ key: DesignView | '3d'; name: string; hint: string; digit: string }[]>([
    { key: 'front', name: 'Front', hint: 'Von vorn', digit: '1' }, { key: 'side', name: 'Seite', hint: 'Von der Seite', digit: '2' },
    { key: 'top', name: memorial ? 'Oben' : 'Grundriss', hint: 'Von oben', digit: '3' }, { key: '3d', name: '3D', hint: 'Räumlich', digit: '4' },
  ]);
</script>

<div class="studio-dock" class:part bind:clientHeight={height}>
  <div class="studio-tools" role="group" aria-label="Planungswerkzeuge">
    <div class="tools" role="group" aria-label="Werkzeuge">
      <button id="studio-select-tool" type="button" class="tool" aria-pressed={tool === 'select'} aria-keyshortcuts="V" data-hint="Antippen und ziehen" data-key="V" onclick={onselect}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 3.5 19 11l-6 1.7L9.7 18.5z"/></svg><span>Auswählen</span></button>
      <button id="studio-add-element" type="button" class="tool" aria-label="Hinzufügen" aria-keyshortcuts="A" data-hint={memorial ? 'Stein, Inschrift, Zubehör' : 'Raum, Tür, Bauteil, Belag'} data-key="A" popovertarget="studio-add-menu" disabled={!editable}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Hinzufügen</span></button>
      {#if memorial}<button id="studio-lettering-tool" type="button" class="tool" aria-pressed={letteringActive} aria-keyshortcuts="T" data-hint="Text auf dem Stein" data-key="T" onclick={onlettering}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19 10.5 5h1L18 19M6.5 14h9M2.5 19h3.5M15.5 19h5"/></svg><span>Inschrift</span></button>
      {:else}<button id="studio-material-tool" type="button" class="tool" aria-pressed={letteringActive} aria-keyshortcuts="T" data-hint="Stein für Bauteil oder Belag" data-key="T" onclick={onlettering}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5 14 4.5l6.5 3-10.5 4.5zM3.5 8.5v4.5l6.5 3.5 10.5-4.5V7.5M10 12v4.5"/></svg><span>Material</span></button>{/if}
      <button id="studio-measure-tool" type="button" class="tool" aria-pressed={tool === 'measure'} aria-keyshortcuts="M" data-hint="Maße ändern und nachmessen" data-key="M" onclick={onmeasure}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12M20 6v12M4.5 12h15M8 8.5 4.5 12 8 15.5M16 8.5l3.5 3.5-3.5 3.5"/></svg><span>Maß</span></button>
      <button type="button" class="tool undo-tool" aria-label="Zurück: letzte Änderung rückgängig machen" onclick={onundo} disabled={!canUndo}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6 4 11l5 5M4.6 11H14a5.5 5.5 0 0 1 0 11h-2"/></svg><span>Zurück</span></button>
    </div>
    <div class="view-toggle" role="group" aria-label="Ansicht wählen">
      {#each views as item (item.key)}<button type="button" class:active={shown === item.key} aria-pressed={shown === item.key} aria-busy={waiting && item.key === '3d' ? true : undefined} aria-keyshortcuts={item.digit} data-hint={item.hint} data-key={item.digit} onpointerenter={item.key === '3d' ? onpreview : undefined} onfocus={item.key === '3d' ? onpreview : undefined} onclick={() => onview(item.key)}>{item.name}</button>{/each}
    </div>
    <div class="zoom-control" role="group" aria-label="Vergrößerung">
      <button type="button" class="step" aria-label="Verkleinern" data-hint="Verkleinern" data-key="−" onclick={() => onzoom(false)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button><span>{Math.round(zoom * 100)} %</span><button type="button" class="step" aria-label="Vergrößern" data-hint="Vergrößern" data-key="+" onclick={() => onzoom(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button>
      <button type="button" class="fit-button" aria-label="Einpassen" aria-keyshortcuts="0" data-hint="Ganzen Plan zeigen" data-key="0" onclick={onfit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9.5h6v5H9z"/></svg></button>
    </div>
    <button id="studio-more" type="button" class="tool more-tool" aria-expanded={moreOpen} aria-controls="studio-more-menu" popovertarget="studio-more-menu"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.1"/><circle cx="12" cy="12" r="1.1"/><circle cx="18.5" cy="12" r="1.1"/></svg><span>Mehr</span></button>
  </div>
</div>

<style>
  .studio-dock { container: dock / inline-size; position: absolute; inset: auto 0 0; z-index: 5; box-sizing: border-box; display: grid; justify-items: center; padding: 10px 12px 16px; pointer-events: none; }
  /* A capsule of glass over the drawing, like every bar that floats in the suite. */
  .studio-tools { display: flex; align-items: center; gap: 6px; box-sizing: border-box; max-width: 100%; padding: 6px; border-radius: 30px; background: var(--glass); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--glass-rim); color: var(--ink); pointer-events: auto; }
  .tools, .view-toggle, .zoom-control { display: flex; align-items: center; gap: 2px; }
  .view-toggle, .zoom-control, .more-tool { position: relative; }
  .view-toggle, .zoom-control { margin-left: 6px; padding-left: 13px; }
  .view-toggle::before, .zoom-control::before { content: ''; position: absolute; top: 8px; bottom: 8px; left: 0; width: 1px; background: var(--line); }
  button { position: relative; display: inline-flex; align-items: center; justify-content: center; flex: none; gap: 8px; min-width: 44px; min-height: 44px; padding: 6px 14px; border-radius: 24px; color: var(--ink); font-size: 1rem; font-weight: 500; line-height: 1.2; white-space: nowrap; transition: background var(--move-fast) var(--ease); }
  button svg { width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; }
  .tool { padding-left: 12px; }
  #studio-add-element svg { color: var(--forest); stroke-width: 2; }
  button:disabled { opacity: .4; }
  button[aria-pressed=true], .more-tool[aria-expanded=true] { background: color-mix(in srgb, var(--ink) 9%, transparent); font-weight: 600; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .view-toggle button { min-width: 50px; }
  .zoom-control { gap: 0; }
  .zoom-control > span { min-width: 54px; font-variant-numeric: tabular-nums; text-align: center; white-space: nowrap; }
  .zoom-control button { padding: 0; color: var(--muted); }
  .undo-tool { display: none; }
  @media (hover: hover) { button:hover:not(:disabled):not([aria-pressed=true]) { background: var(--wash); color: var(--ink); } }

  /* Name of the action and its key, on a small plate above the tool. */
  @media (hover: hover) and (pointer: fine) {
    button[data-hint]::after { content: attr(data-hint) '\2002' attr(data-key); position: absolute; bottom: calc(100% + 13px); left: 50%; z-index: 3; padding: 6px 11px; border-radius: var(--radius-control); background: var(--ink); color: var(--canvas); font-size: var(--type-note); font-weight: 500; line-height: 1.35; box-shadow: var(--contact); opacity: 0; visibility: hidden; translate: -50% 3px; pointer-events: none; transition: opacity var(--move-fast) var(--ease), translate var(--move-fast) var(--ease), visibility 0s var(--move-fast); }
    button[data-hint]:is(:hover, :focus-visible)::after { opacity: 1; visibility: visible; translate: -50% 0; transition: opacity var(--move-fast) var(--ease) .45s, translate var(--move-fast) var(--ease) .45s, visibility 0s .45s; }
    button[data-hint]:active::after { opacity: 0; transition-delay: 0s; }
  }

  /* Less room: names move below their symbols, then the zoom steps leave (wheel and two fingers zoom as well). */
  @container dock (max-width: 1190px) {
    .tool { flex-direction: column; gap: 1px; min-width: 60px; min-height: 50px; padding: 4px 8px 3px; font-size: var(--type-note); }
    .tool :global(svg) { width: 20px; height: 20px; }
    .view-toggle button { min-height: 50px; padding-inline: 10px; }
  }
  @container dock (max-width: 925px) {
    .zoom-control .step { display: none; }
    .zoom-control > span { min-width: 48px; }
  }
  @container dock (max-width: 840px) {
    .zoom-control > span { display: none; }
    .view-toggle, .zoom-control { margin-left: 2px; padding-left: 7px; }
    .tool { min-width: 54px; padding-inline: 5px; }
    .view-toggle button { min-width: 44px; padding-inline: 8px; font-size: var(--type-note); }
  }

  /* A low window: every line of height belongs to the plan. */
  @media (max-height: 480px) and (min-width: 761px) { .studio-dock { padding-block: 4px 8px; } .tool.tool, .view-toggle button { min-height: 46px; } .studio-tools { padding: 4px 6px; } }

  /* Phone: a firm bar at the thumb. Views above, tools below. */
  @media (max-width: 760px) {
    .studio-dock { position: relative; inset: auto; flex: none; padding: 0; background: var(--surface-raised); box-shadow: 0 -1px 0 var(--line), 0 -6px 20px #1d1f1e14; pointer-events: auto; }
    .studio-tools { display: grid; grid-template: "views zoom" auto "tools more" auto / minmax(0, 1fr) auto; gap: 2px 0; width: 100%; padding: 6px 6px calc(4px + env(safe-area-inset-bottom)); border-radius: 0; background: none; -webkit-backdrop-filter: none; backdrop-filter: none; box-shadow: none; }
    .tools { grid-area: tools; gap: 0; }
    .tool { flex: 1 1 auto; min-width: 0; min-height: 54px; padding-inline: 2px; }
    .more-tool { grid-area: more; width: 66px; }
    .view-toggle { grid-area: views; display: grid; grid-template-columns: repeat(4, auto); margin: 0; padding: 0; }
    .view-toggle::before, .zoom-control::before { display: none; }
    .view-toggle button { min-width: 0; min-height: 44px; font-size: 1rem; }
    .zoom-control { grid-area: zoom; justify-content: center; width: 66px; margin: 0; padding: 0; }
    #studio-select-tool { display: none; }
    .part .tools, .part .more-tool { display: none; } .part .studio-tools { grid-template: "views zoom" auto / minmax(0, 1fr) auto; padding-bottom: 2px; }
    .undo-tool { display: inline-flex; }
  }
  @media (max-width: 359px) { .more-tool, .zoom-control { width: 46px; } }
</style>
