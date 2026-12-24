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
  function keys(event: KeyboardEvent) { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') return; event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); done = true; onclose(); } if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); take(); } }
  const start = (node: HTMLTextAreaElement) => { node.focus({ preventScroll: true }); /* Behind the last letter: a name is corrected more often than replaced. */ node.setSelectionRange(node.value.length, node.value.length); };
</script>

{#if matrix}<div class="on-stone" style="transform:{matrix} scale({layout.scale},1);--px:{placed.scale}px">
  <div class="writing" style="left:{left}px;top:{-(rows - 1) * advance - baseline}px;width:{wide}px;height:{rows * advance}px">
    <textarea aria-label="Inschrift auf dem Stein schreiben" title="Strg + Enter übernimmt, Escape verwirft" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" rows={rows} bind:value={draft} onkeydown={keys} onblur={take} onpointerdown={event => event.stopPropagation()} {@attach start}
      style="font:400 {layout.fontSize}px/{advance}px '{layout.font.family}',serif;color:{layout.color};text-align:{element.alignment};padding-inline:{room}px"></textarea>
  </div>
</div>{/if}

<style>
  .on-stone { position: absolute; top: 0; left: 0; z-index: 5; width: 0; height: 0; transform-origin: 0 0; }
  .writing { position: absolute; }
  /* The same frame as around a selected inscription: green between two thin white lines, so it shows on every stone. */
  .writing::after { content: ''; position: absolute; inset: calc(var(--px) * -8); border: calc(var(--px) * 2) solid #24594a; border-radius: calc(var(--px) * 3); box-shadow: 0 0 0 calc(var(--px) * 1) #fff, inset 0 0 0 calc(var(--px) * 1) #fff; pointer-events: none; }
  textarea { position: absolute; inset: 0; box-sizing: border-box; width: 100%; height: 100%; min-height: 0; margin: 0; padding-block: 0; border: 0; border-radius: 0; background: rgb(255 255 255 / .06); caret-color: currentColor; overflow: hidden; resize: none; white-space: pre; }
  textarea, textarea:focus, textarea:focus-visible { outline: 0; box-shadow: none; }
</style>
