<script lang="ts">
  import { lengthInput, parseLength } from '@schubert/geometry';
  /** A number typed right at its measure: Enter takes it, Tab goes on to the next one, Escape leaves everything as it was. */
  let { name, valueMm, unit, reason = '', x, y, width, height, oncommit, onnext, onclose }: {
    name: string; valueMm: string; unit: 'mm' | 'cm' | 'm'; /** Why this measure takes no number. */ reason?: string;
    x: number; y: number; /** Free part of the surface, so the field never leaves it. */ width: number; height: number;
    /** Returns what speaks against the number, or nothing when it is in the plan. */ oncommit: (valueMm: string) => string | null; onnext: (step: 1 | -1) => void; onclose: (restore: boolean) => void;
  } = $props();
  // The field starts with the measure as it stands; the parent rebuilds it for every other measure.
  // svelte-ignore state_referenced_locally
  const started = lengthInput(valueMm, unit);
  let draft = $state(started), problem = $state(''), own = $state(0), tall = $state(0), done = false;
  const uid = $props.id();
  const left = $derived(Math.max(8, Math.min(x - own / 2, width - own - 8))), top = $derived(Math.max(8, Math.min(y - 24, height - tall - 8)));
  function take(): boolean {
    if (reason || draft.trim() === started.trim()) return true;
    const parsed = parseLength(draft, unit);
    if (parsed === null || !draft.trim()) { problem = `Bitte eine Zahl eingeben, zum Beispiel 80${unit === 'mm' ? '0' : ''}.`; return false; }
    const against = oncommit(parsed); if (against) { problem = against; return false; }
    return true;
  }
  function keys(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') return;
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); done = true; onclose(true); }
    if (event.key === 'Enter') { event.preventDefault(); if (take()) { done = true; onclose(true); } }
    if (event.key === 'Tab') { event.preventDefault(); if (take()) { done = true; onnext(event.shiftKey ? -1 : 1); } }
  }
  /** Leaving the field takes a valid number, as in every other field; an invalid one is dropped. */
  function leave(event: FocusEvent) { if (done || event.currentTarget instanceof Node && event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return; done = true; take(); onclose(false); }
  const ready = (node: HTMLInputElement) => { node.focus({ preventScroll: true }); node.select(); };
</script>

<div class="measure-entry" role="group" aria-label={name} style="left:{left}px;top:{top}px" bind:offsetWidth={own} bind:offsetHeight={tall} onfocusout={leave}>
  <label for={uid}>{name}</label>
  <span class="number" class:wrong={!!problem}><input id={uid} type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" readonly={!!reason} bind:value={draft} oninput={() => problem = ''} onkeydown={keys} aria-invalid={!!problem} aria-describedby={problem || reason ? uid + '-note' : undefined} {@attach ready}/><span aria-hidden="true">{unit}</span></span>
  {#if problem}<p id={uid + '-note'} role="alert">{problem}</p>{:else if reason}<p id={uid + '-note'} class="reason">{reason}</p>{/if}
</div>

<style>
  .measure-entry { position: absolute; z-index: 6; display: grid; gap: 3px; box-sizing: border-box; width: 172px; padding: 8px 10px 10px; border-radius: var(--radius-panel); background: var(--surface-raised); color: var(--ink); box-shadow: var(--bevel), var(--cast); animation: entry-in var(--move-fast) var(--ease); }
  .measure-entry:has(p) { width: 272px; }
  @keyframes entry-in { from { opacity: 0; } }
  label { color: var(--muted); font-size: var(--type-note); line-height: 1.3; }
  .number { display: flex; align-items: center; gap: 8px; box-sizing: border-box; min-height: 48px; padding: 0 12px; border-radius: var(--radius-control); background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--forest); }
  .number.wrong { box-shadow: inset 0 0 0 2px var(--danger); }
  input { flex: 1; width: 100%; min-width: 0; padding: 0; border: 0; outline: 0; background: none; color: var(--ink); font: 600 1.25rem/1.2 var(--font-display); font-variant-numeric: tabular-nums; }
  input:read-only { color: var(--muted); }
  .number span { color: var(--muted); font-size: 1rem; }
  p { margin: 4px 0 0; color: var(--danger); font-size: var(--type-note); line-height: 1.4; } .reason { color: var(--muted); }
</style>
