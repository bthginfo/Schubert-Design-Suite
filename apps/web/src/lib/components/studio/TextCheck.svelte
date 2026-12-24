<script lang="ts">
  import { lengthLabel, measureValue } from '@schubert/geometry';
  import type { DesignSnapshot } from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  /** Reading the wording like a proof: large, exactly as entered, and on request letter by letter. */
  let { snapshot, selected, unit, canAdd, onopen, onadd }: { snapshot: DesignSnapshot; selected: string[]; unit: 'mm' | 'cm' | 'm'; canAdd: boolean; onopen: (id: string) => void; onadd: () => void } = $props();
  const texts = $derived(snapshot.elements.filter(element => element.kind === 'inscription')); let single = $state(false);
  const size = (id: string | null) => { const value = measureValue(snapshot, id); return value === null ? null : `${lengthLabel(value, unit)} ${unit}`; };
  const cells = (line: string) => [...new Intl.Segmenter('de', { granularity: 'grapheme' }).segment(line)].map(part => part.segment);
</script>

{#if texts.length}<div class="text-check">
  <p>Lesen Sie Namen und Daten hier noch einmal langsam. Genau so kommen sie auf den Stein.</p>
  <label class="toggle"><input type="checkbox" bind:checked={single}/>Buchstabe für Buchstabe zeigen</label>
  {#each texts as text (text.id)}<article class:selected={selected.includes(text.id)}>
    <blockquote>{#if text.exactText.trim()}{#if single}{#each text.exactText.split('\n') as line}<span class="line"><span class="sr-only">{line}</span>{#each cells(line) as cell}<i class:gap={!cell.trim()} aria-hidden="true">{cell.trim() ? cell : ''}</i>{/each}</span>{/each}{:else}{text.exactText}{/if}{:else}<em>Noch kein Text</em>{/if}</blockquote>
    <footer><span>{size(text.requestedHeightMeasureId) ? `${size(text.requestedHeightMeasureId)} hoch` : 'Schrifthöhe offen'}{size(text.requestedMaxWidthMeasureId) ? `, höchstens ${size(text.requestedMaxWidthMeasureId)} breit` : ''}{#if text.locked}<Icon name="lock" size={15}/><span class="sr-only">gesperrt</span>{/if}</span><button type="button" aria-label={`${text.label} im Plan auswählen`} onclick={() => onopen(text.id)}>{text.locked || !canAdd ? 'Ansehen' : 'Ändern'}</button></footer>
  </article>{/each}
  <p class="quiet">Die Schrift hier dient dem Lesen. Wie sie auf dem Stein aussieht, zeigt der Plan.</p>
</div>{:else}<div class="none"><h3>Noch keine Inschrift</h3><p>Sobald Namen und Daten auf dem Stein stehen, lesen Sie sie hier Zeichen für Zeichen.</p><button type="button" class="btn primary" onclick={onadd} disabled={!canAdd}>Inschrift hinzufügen</button></div>{/if}

<style>
  .text-check, .none { display: grid; gap: 14px; font-size: 1rem; line-height: 1.5; } p { margin: 0; color: var(--muted); } .toggle { display: flex; align-items: center; gap: 12px; min-height: 48px; font-weight: 500; cursor: pointer; } .toggle input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--forest); }
  article { min-width: 0; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); overflow: hidden; } .selected { outline: 2px solid var(--forest); }
  blockquote { margin: 0; padding: 20px 18px; font-family: Georgia, 'Noto Serif', serif; font-size: 1.625rem; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; } blockquote em { color: var(--muted); font-family: var(--font-body, sans-serif); font-size: 1rem; font-style: normal; }
  .line { display: flex; flex-wrap: wrap; gap: 3px; min-height: 40px; margin-bottom: 8px; } i { display: grid; place-items: center; min-width: 27px; height: 38px; padding: 0 3px; border-radius: 4px; background: var(--well); font-style: normal; font-size: 1.375rem; line-height: 1; } .gap { min-width: 18px; background: none; box-shadow: inset 0 -2px 0 var(--line); }
  footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 6px 4px 18px; border-top: 1px solid var(--line-soft); color: var(--muted); } footer > span { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } footer button { min-height: 44px; padding: 4px 12px; border-radius: var(--radius-control); color: var(--forest); font-size: 1rem; font-weight: 600; } @media (hover: hover) { footer button:hover { background: var(--wash); } }
  .none h3 { margin: 12px 0 0; font: 620 var(--type-section)/1.3 var(--font-display); } .none .btn { justify-self: start; } .quiet { font-size: var(--type-note); }
  :is(button, input):focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
</style>
