<script lang="ts">
  import type { DesignSnapshot, InscriptionElement } from '@schubert/contracts';
  import { letteringLayout, letteringProjection, loadPlanningFont } from './lettering-layout.ts';
  import type { DesignView } from '@schubert/geometry';
  import type { Placement } from './plan-frame.ts';
  /**
   * The text is written where it stands on the stone, in its own font, height and alignment. Leaving the field or
   * Ctrl + Enter takes it, Escape leaves the wording as it was. Nothing is corrected or capitalised.
   */
  let { snapshot, element, view, placed, ontext, onclose }: {
    snapshot: DesignSnapshot; element: InscriptionElement; view: DesignView; placed: Placement; ontext: (text: string) => void; onclose: () => void;
  } = $props();
  // svelte-ignore state_referenced_locally
  let draft = $state(element.exactText), ready = $state(false), done = false;
  $effect(() => { let active = true; void loadPlanningFont(element.previewFontKey).catch(() => {}).then(() => { if (active) ready = true; }); return () => { active = false; }; });
  const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  const layout = $derived.by(() => { void ready; const next = { ...element, exactText: draft || ' ' } as InscriptionElement, family = letteringLayout(snapshot, next).font.family; return letteringLayout(snapshot, next, pen ? (text, size) => { pen.font = `400 ${size}px "${family}"`; return pen.measureText(text).width; } : undefined); });
  const rows = $derived(layout.rows.length), advance = $derived(rows > 1 ? layout.rows[0]!.baseline / (rows - 1) : layout.fontSize * 1.35);
  /** Where the browser puts the first baseline inside a line of this height. */
  const baseline = $derived.by(() => { void ready; if (!pen) return advance * .75; pen.font = `400 ${layout.fontSize}px "${layout.font.family}"`; const box = pen.measureText('H'), up = box.fontBoundingBoxAscent, down = box.fontBoundingBoxDescent; return (advance - up - down) / 2 + up; });
  const matrix = $derived.by(() => { const found = /matrix\(([^)]+)\)/.exec(letteringProjection(snapshot, element, view) ?? ''), m = found ? found[1]!.trim().split(/[\s,]+/).map(Number) : null; return m ? `matrix(${m[0]! / placed.scale},${m[1]! / placed.scale},${m[2]! / placed.scale},${m[3]! / placed.scale},${(m[4]! - placed.x) / placed.scale},${(m[5]! - placed.y) / placed.scale})` : ''; });
  const room = $derived(layout.fontSize * .6), wide = $derived(layout.width / layout.scale + room * 2), left = $derived(element.alignment === 'center' ? -wide / 2 : element.alignment === 'right' ? -wide + room : -room);
  function take() { if (done) return; done = true; if (draft.trim() && draft !== element.exactText) ontext(draft); onclose(); }
  function keys(event: KeyboardEvent) { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); done = true; onclose(); } if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); take(); } }
  const start = (node: HTMLTextAreaElement) => { node.focus({ preventScroll: true }); node.select(); };
</script>

{#if matrix}<div class="on-stone" style="transform:{matrix} scale({layout.scale},1);--px:{placed.scale}px">
  <textarea aria-label="Inschrift auf dem Stein schreiben" title="Strg + Enter übernimmt, Escape verwirft" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" rows={rows} bind:value={draft} onkeydown={keys} onblur={take} onpointerdown={event => event.stopPropagation()} {@attach start}
    style="left:{left}px;top:{-(rows - 1) * advance - baseline}px;width:{wide}px;height:{rows * advance}px;font:400 {layout.fontSize}px/{advance}px '{layout.font.family}',serif;color:{layout.color};text-align:{element.alignment};padding-inline:{room}px"></textarea>
</div>{/if}

<style>
  .on-stone { position: absolute; top: 0; left: 0; z-index: 5; width: 0; height: 0; transform-origin: 0 0; }
  textarea { position: absolute; box-sizing: border-box; min-height: 0; margin: 0; padding-block: 0; border: 0; border-radius: 0; outline: calc(var(--px) * 1.5) solid #fff; outline-offset: calc(var(--px) * 6); box-shadow: 0 0 0 calc(var(--px) * 9.5) #24594a; background: rgb(255 255 255 / .06); clip-path: inset(calc(var(--px) * -12)); caret-color: currentColor; overflow: hidden; resize: none; white-space: pre; }
</style>
