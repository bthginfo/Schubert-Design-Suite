<script module lang="ts">
  export type ProjectAction = 'undo' | 'redo' | 'save' | 'share' | 'quote' | 'pdf' | 'images' | 'checks' | 'text' | 'bom' | 'pdf-review' | 'compare' | 'versions' | 'source' | 'manufacturer' | 'constraints' | 'assign';
</script>
<script lang="ts">
  import Icon from '../Icon.svelte';
  /** Everything about the plan as a whole, ordered by what somebody wants: hand it on, check it, weigh variants. Rare things lie one step deeper. */
  let { customer = '', state: note, listHref, orderHref = '', canEdit, canQuote, readonly, busy, blocked, exporting, canUndo, canRedo, canSave, openPoints, otherVariants, stand, onaction }: {
    customer?: string; state: string; listHref: string; orderHref?: string; canEdit: boolean; canQuote: boolean; /** An earlier state is open. */ readonly: boolean; busy: boolean; /** Saving runs or two states collide. */ blocked: boolean; exporting: boolean;
    canUndo: boolean; canRedo: boolean; canSave: boolean; openPoints: number; otherVariants: number; stand: string; onaction: (action: ProjectAction) => void;
  } = $props();
  let more = $state(false);
  /** Every opening starts with the same overview. */
  function startClosed(node: HTMLElement) { const host = node.closest('[popover]'), close = () => more = false; host?.addEventListener('beforetoggle', close); return () => host?.removeEventListener('beforetoggle', close); }
</script>

{#snippet item(action: ProjectAction, icon: string, name: string, hint = '', disabled = false)}<button type="button" {disabled} onclick={() => onaction(action)}><Icon name={icon} size={19}/><span>{name}{#if hint}{' '}<small>{hint}</small>{/if}</span></button>{/snippet}
<div class="project-actions" {@attach startClosed}>
  <div class="history"><button type="button" onclick={() => onaction('undo')} disabled={!canUndo}><Icon name="rotate-ccw" size={17}/>Rückgängig</button><button type="button" onclick={() => onaction('redo')} disabled={!canRedo}><Icon name="refresh" size={17}/>Wiederholen</button>{#if canSave}<button type="button" onclick={() => onaction('save')} disabled={busy}>Jetzt speichern</button>{/if}</div>
  <section class="hand-on"><h3>Weitergeben</h3>
    {@render item('share', 'link', 'Planung zeigen', 'Link für Ihre Kunden')}
    {#if canQuote}{@render item('quote', 'file', 'Angebot erstellen', 'Mit Steinen und Produkten', blocked)}{/if}
    {@render item('pdf', 'download', 'Planungs-PDF', 'Ansichten, Maße, Stückliste', blocked || exporting)}
    {@render item('images', 'image', 'Bilder & Exporte', 'Fotos, Ansichten, Dateien')}
  </section>
  <section class="variants"><h3>Varianten</h3>
    {@render item('compare', 'beside', 'Varianten vergleichen', otherVariants ? otherVariants === 1 ? 'Beide nebeneinander sehen' : `Diese und ${otherVariants} weitere` : 'Noch keine zweite angelegt')}
    {@render item('versions', 'clock', 'Varianten & Stände', stand)}
  </section>
  <section class="check"><h3>Prüfen</h3>
    {@render item('checks', 'check', 'Prüfen & freigeben', openPoints ? `${openPoints} ${openPoints === 1 ? 'Punkt' : 'Punkte'} noch offen` : 'Nichts mehr offen')}
    {@render item('text', 'pen', 'Inschriften prüfen', 'Zeichen für Zeichen lesen')}
    {@render item('bom', 'list', 'Stückliste', 'Maße, Kanten, Gewicht')}
    {@render item('pdf-review', 'search', 'PDF-Vorschau prüfen', 'Sind alle Maße gut lesbar?', blocked)}
  </section>
  <section class="project"><h3>Projekt</h3>
    {#if canEdit}{@render item('assign', 'edit', 'Name & Zuordnung', customer ? `Für ${customer}` : 'Noch ohne Kunde')}{:else if customer}<p class="for">Für {customer}</p>{/if}
    <details bind:open={more}><summary>Mehr</summary><div class="rare">
      {@render item('source', 'upload', 'Skizze oder Foto unterlegen')}
      {@render item('manufacturer', 'file', 'Herstellerdaten')}
      {@render item('constraints', 'lock', 'Abstände festhalten', '', !canEdit || readonly)}
      {#if orderHref}<a href={orderHref}><Icon name="briefcase" size={19}/><span>Zum Auftrag</span></a>{/if}
      <a href={listHref}><Icon name="back" size={19}/><span>Zur Projektübersicht</span></a>
    </div></details>
  </section>
  <p class="state">{note}</p>
</div>

<style>
  .project-actions { display: grid; grid-template: "hand check" auto "variants project" 1fr "state project" auto / 1fr 1fr; gap: 4px 12px; }
  .hand-on { grid-area: hand; } .check { grid-area: check; } .variants { grid-area: variants; } .project { grid-area: project; } .history { display: none; }
  h3 { margin: 8px 12px 4px; color: var(--muted); font-size: var(--type-note); font-weight: 600; line-height: 1.4; }
  section button, section a { display: flex; align-items: center; gap: 13px; box-sizing: border-box; width: 100%; min-height: 48px; padding: 5px 12px; border-radius: var(--radius-control); color: var(--ink); font-size: 1rem; font-weight: 500; line-height: 1.3; text-align: left; }
  .project-actions :is(button, a) > :global(svg) { flex: none; color: var(--forest); } span { flex: 1; min-width: 0; } small { display: block; color: var(--muted); font-size: var(--type-note); font-weight: 400; line-height: 1.35; }
  button:disabled { opacity: .5; }
  .project-actions details > summary { min-height: 48px; margin: 0; padding: 6px 12px 6px 44px; border: 0; border-radius: var(--radius-control); font-size: 1rem; font-weight: 500; cursor: pointer; } .project-actions .rare :is(button, a) { min-height: 44px; padding-block: 3px; }
  .state, .for { margin: 6px 12px 8px; color: var(--muted); font-size: var(--type-note); line-height: 1.4; overflow-wrap: anywhere; } .state { grid-area: state; align-self: end; }
  :is(button, a, summary):focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (hover: hover) { :is(section, .history) :is(button, a, summary):hover:not(:disabled) { background: var(--wash); } }
  /* A phone shows one group after the other; what lies deeper takes the place of the rest. */
  @media (max-width: 760px) {
    .project-actions { display: flex; flex-direction: column; gap: 2px; } .check { order: 1; } .variants { order: 2; } .project { order: 3; } .state { order: 4; align-self: flex-start; margin: 0 12px 4px; }
    .history { display: flex; gap: 6px; padding-bottom: 6px; border-bottom: 1px solid var(--line-soft); } .history button { display: flex; flex: 1; align-items: center; justify-content: center; gap: 7px; min-height: 48px; padding: 6px; border-radius: var(--radius-control); font-size: 1rem; font-weight: 500; line-height: 1.2; }
    h3 { margin: 4px 12px 2px; } section button, section a { min-height: 46px; } section small { display: none; } .check > button:first-of-type small { display: block; } .project-actions .rare :is(button, a) { min-height: 50px; }
    .project-actions:has(details[open]) > :is(section:not(.project), .history) { display: none; }
  }
</style>
