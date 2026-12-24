<script lang="ts" module>
  export type SaveState = 'conflict' | 'failed' | 'saving' | 'pending' | 'saved';
</script>
<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from '../Icon.svelte';
  /**
   * The one line above the plan: where you are, how far it is saved, the four steps, and what concerns the whole
   * plan. Everything about a single part stands beside that part.
   */
  let { name, listHref, saveState, lastSaved = '', revision, variantName = '', manyVariants = false, training = false, fullscreen = false, readonly = false, busy = false, canUndo, canRedo, canSave, steps, onundo, onredo, onshare, onsave, onretry }: {
    name: string; listHref: string; saveState: SaveState; lastSaved?: string; revision: string | number;
    variantName?: string; manyVariants?: boolean; /** Test business: on a phone the mark stands beside the save state, elsewhere in the rail. */ training?: boolean; fullscreen?: boolean; readonly?: boolean; busy?: boolean; canUndo: boolean; canRedo: boolean; canSave: boolean;
    steps: Snippet; onundo: () => void; onredo: () => void; onshare: () => void; onsave: () => void; onretry: () => void;
  } = $props();
  const words: Record<SaveState, string> = { conflict: 'Konflikt', failed: 'Erneut speichern', saving: 'Speichert …', pending: 'Ungespeichert', saved: 'Gespeichert' };

  /** The suite keeps its marks at the right end of this line; the header ends where they begin. On a phone they stand on the line of the save state, wherever a long name moves it. */
  function besideSuite(node: HTMLElement) {
    void [name, variantName];
    const inFullscreen = fullscreen, title = node.querySelector('.studio-project-title')!, variant = node.querySelector<HTMLElement>('.variant-switch span');
    /** A variant with a long name gets a second line instead of an ending in dots. */
    const makeRoom = () => { title.classList.remove('long'); if (variant && variant.scrollWidth > variant.clientWidth + 1) title.classList.add('long'); };
    const phone = matchMedia('(max-width: 760px)'), actions = document.querySelector<HTMLElement>('.topbar .top-actions'), bar = actions?.closest<HTMLElement>('.topbar');
    const measure = () => {
      if (phone.matches) {
        const line = node.querySelector('p')!.getBoundingClientRect().top - node.getBoundingClientRect().top;
        node.style.setProperty('--suite-marks', '0px'); node.style.setProperty('--line-marks', `${inFullscreen ? 0 : Math.ceil(actions?.getBoundingClientRect().width ?? 0)}px`);
        bar?.style.setProperty('--save-line', `${Math.round(line) - 1}px`); makeRoom();
        return;
      }
      const edge = node.getBoundingClientRect().right;
      const marks = [...(inFullscreen ? [] : [actions]), document.querySelector('.assistant-trigger')];
      const left = marks.reduce((least, mark) => { const box = mark?.getBoundingClientRect(); return box?.width ? Math.min(least, box.left) : least; }, Infinity);
      node.style.setProperty('--suite-marks', `${Math.max(0, Math.ceil(edge - left))}px`); makeRoom();
    };
    const sizes = new ResizeObserver(measure), host = document.querySelector('.assistant-host');
    sizes.observe(node); sizes.observe(node.querySelector('h1')!); if (actions) sizes.observe(actions);
    const opened = new MutationObserver(measure); if (host) opened.observe(host, { childList: true });
    measure();
    return () => { sizes.disconnect(); opened.disconnect(); bar?.style.removeProperty('--save-line'); };
  }
</script>

<header class="studio-heading" {@attach besideSuite}>
  <div class="studio-title-row">
    <a class="studio-back" href={listHref} aria-label="Alle Planungen" title="Alle Planungen"><Icon name="back" size={20}/></a>
    <div class="studio-project-title">
      <h1>{name}</h1>
      <p>
        <span class="save-chip" data-state={saveState} aria-live="polite">{#if saveState === 'failed'}<button type="button" onclick={onretry}>{words.failed}</button>{:else}{words[saveState]}{/if}</span>{#if training}<a class="training" href="/help?from=test" aria-label="Testbetrieb: Beispieldaten für den Test, Hinweise öffnen">Test</a>{/if}{#if manyVariants}<button id="studio-variant-switch" type="button" class="variant-switch" popovertarget="studio-variants-menu" aria-label={`Variante ${variantName}: wechseln`}><span>{variantName}</span><Icon name="down" size={14}/></button>{/if}<span class="revision-chip" title={lastSaved ? `Gespeichert um ${lastSaved}` : 'Gespeicherter Stand'}>Stand {revision}</span>
      </p>
    </div>
    <div class="heading-steps">{@render steps()}</div>
    <div class="heading-actions">
      <div class="header-history">
        <button type="button" aria-label="Rückgängig" title="Rückgängig · Strg Z" aria-keyshortcuts="Control+Z Meta+Z" onclick={onundo} disabled={!canUndo || busy || readonly}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6 4 11l5 5M4.6 11H14a5.5 5.5 0 0 1 0 11h-2"/></svg></button>
        <button type="button" aria-label="Wiederholen" title="Wiederholen · Strg Umschalt Z" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" onclick={onredo} disabled={!canRedo || busy || readonly}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6 5 5-5 5M19.4 11H10a5.5 5.5 0 0 0 0 11h2"/></svg></button>
      </div>
      <button id="studio-share" type="button" class="word share-plan" aria-label="Teilen: Link für Kunden erstellen" title="Link zum Ansehen für Kunden erstellen" onclick={onshare}>Teilen</button>
      <button id="studio-project-actions" type="button" class="word" popovertarget="studio-project-menu" aria-label="Projekt: Aktionen öffnen"><span class="word-text">Projekt</span><Icon name="down" size={14}/><span class="word-dots" aria-hidden="true"><Icon name="more" size={20}/></span></button>
      <!-- One place for saving: the button while there is something to save, otherwise the word that it is done. The live text for readers stands under the name. -->
      <div class="saving"><button type="button" class="save-plan" title="Speichern · Strg S. Änderungen werden auch von selbst gespeichert." aria-keyshortcuts="Control+S Meta+S" onclick={onsave} disabled={!canSave}>Speichern</button>{#if !canSave}<span class="resting" data-state={saveState} aria-hidden="true">{saveState === 'failed' ? 'Nicht gespeichert' : words[saveState]}</span>{/if}</div>
    </div>
  </div>
</header>

<style>
  .studio-heading { --side: 12px; position: relative; z-index: 6; flex: none; box-sizing: border-box; padding: 0 calc(var(--suite-marks, 196px) + 6px) 0 var(--side); color: var(--ink); }
  .studio-title-row { container: heading / inline-size; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 0 4px; min-height: var(--topbar, 64px); }
  .studio-back { display: grid; place-items: center; width: 44px; height: 44px; border-radius: var(--radius-control); color: var(--muted); }
  .studio-project-title { min-width: 0; padding: 0 8px 0 2px; }
  /* The whole name, on two lines where one is too short for it. */
  h1 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; font-size: 1rem; font-weight: 620; font-stretch: 102%; line-height: 1.2; letter-spacing: -.006em; text-wrap: pretty; overflow-wrap: anywhere; }
  /* One line: what no longer fits beside the state is left out whole instead of ending in the middle of a word. */
  p { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; height: 20px; overflow: hidden; font-size: var(--type-note); line-height: 20px; white-space: nowrap; }
  .save-chip { flex: none; color: var(--muted); }
  .save-chip[data-state=pending] { color: var(--warning); }
  .save-chip[data-state=conflict], .save-chip[data-state=failed] { color: var(--danger); font-weight: 600; }
  .save-chip button { position: relative; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: 3px; }
  .save-chip button::after { content: ''; position: absolute; inset: -12px -6px; }
  .revision-chip { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
  .training { display: none; position: relative; flex: none; color: var(--muted); font-weight: 500; }
  .variant-switch { position: relative; display: inline-flex; flex: 1 1 90px; align-items: center; gap: 3px; min-width: 0; max-width: max-content; color: var(--ink); font-size: inherit; font-weight: 500; line-height: 20px; }
  .variant-switch span { overflow: hidden; text-overflow: ellipsis; }
  /* The class is set while measuring, so it is named as global here; otherwise these rules would be dropped as unused. */
  .studio-project-title:global(.long) p { flex-wrap: nowrap; align-items: baseline; height: auto; } .studio-project-title:global(.long) .variant-switch { align-items: flex-end; text-align: left; } .studio-project-title:global(.long) .variant-switch span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; line-height: 1.2; text-wrap: pretty; white-space: normal; overflow-wrap: anywhere; } .studio-project-title:global(.long) .revision-chip { display: none; }
  .heading-steps { min-width: 0; }
  .heading-actions, .header-history { display: flex; align-items: center; }
  .heading-actions { gap: 1px; justify-self: end; }
  button svg { fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
  .header-history button { display: grid; place-items: center; width: 38px; height: 44px; border-radius: var(--radius-control); }
  .header-history button:disabled { opacity: .28; }
  .word, .save-plan { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 44px; padding: 6px 10px; border-radius: var(--radius-control); font-size: 1rem; font-weight: 550; white-space: nowrap; }
  .word > :global(svg) { color: var(--muted); }
  .word-dots { display: none; }
  .saving { display: grid; min-width: 112px; margin-left: 4px; } .saving > * { grid-area: 1 / 1; } .resting { place-self: center; color: var(--muted); font-size: 1rem; white-space: nowrap; } .resting:is([data-state=conflict], [data-state=failed]) { color: var(--danger); font-weight: 600; }
  .save-plan { min-height: 40px; background: var(--forest); color: var(--on-accent); box-shadow: inset 1px 1px 0 #ffffff2e, inset -1px -1px 0 #0000002e, var(--contact); transition: background var(--move-fast) var(--ease), color var(--move-fast) var(--ease), box-shadow var(--move-fast) var(--ease); }
  /* Nothing to save: the button leaves its place to the word that says so. */
  .save-plan:disabled { opacity: 0; }
  .studio-back:focus-visible, button:focus-visible { outline: 2px solid var(--forest); outline-offset: -1px; }
  @media (hover: hover) {
    .studio-back:hover, .word:hover, .header-history button:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 7%, transparent); color: var(--ink); }
    .save-plan:hover:not(:disabled) { background: var(--forest-dark); }
  }

  /* The row counts its own width: rail, assistant and marks of the suite are already gone. */
  @container heading (max-width: 1200px) {
    .word { padding-inline: 8px; } .saving { min-width: 104px; margin-left: 0; } h1 { font-size: .9375rem; line-height: 1.16; }
  }
  /* On a common laptop the steps move a little closer, so the name and the variant each keep their one line. */
  @container heading (min-width: 1011px) and (max-width: 1200px) { .heading-steps :global(button) { padding-inline: 9px; } }
  @container heading (max-width: 960px) {
    /* The steps get a line of their own; the name keeps its room. */
    .heading-steps { grid-column: 1 / -1; grid-row: 2; justify-self: stretch; }
  }
  @container heading (max-width: 640px) {
    /* Phone: where you are, how far it is saved, everything else in one menu. Changes are saved by themselves. */
    .header-history, .share-plan { display: none; }
    .heading-actions { padding-left: 0; }
    .word-text, #studio-project-actions > :global(svg) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .word-dots { display: grid; } #studio-project-actions { width: 48px; min-height: 48px; padding: 0; }
    .studio-project-title { padding-right: 4px; }
    .revision-chip { display: none; }
    .saving { min-width: 0; margin: 0; } .resting { display: none; }
    .save-plan:not(:focus-visible) { position: absolute; width: 1px; min-width: 0; height: 1px; min-height: 0; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); }
  }
  /* „Gespeichert“ is the quiet state: a phone keeps it in the menu, so the variant has room for its name. Whatever is still open stands here. */
  .save-chip[data-state=saved] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  @media (min-width: 761px) { .studio-project-title:global(.long) { padding-block: 5px; } .save-chip:not([data-state=failed]) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
  @media (max-width: 760px) {
    .studio-heading { --side: 2px; padding-top: 4px; padding-right: 2px; }
    /* The words of this line may be pressed above them as well, never on the steps below. */
    p { flex-wrap: nowrap; overflow: visible; padding-right: var(--line-marks, 0px); } .training { display: inline; }
    .training, .variant-switch, .save-chip button { margin: -3px -6px -2px; padding: 3px 6px 2px; }
    .training::after, .variant-switch::after, .save-chip button::after { content: ''; position: absolute; inset: -11px 0 0; }
  }
</style>
