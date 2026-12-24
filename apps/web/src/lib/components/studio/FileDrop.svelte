<script lang="ts">
  import Icon from '../Icon.svelte';
  /** A place to drop a file on; a click opens the file choice. The real file field lies over it, so keyboard and screen readers use it as usual. */
  let { label, title, hint = '', accept, busy = false, disabled = false, big = false, onfile }: {
    /** Name of the field for screen readers. */ label: string; title: string; hint?: string; accept: string;
    /** The file is on its way. */ busy?: boolean; disabled?: boolean; /** Fills its place, as the start of a dialog. */ big?: boolean;
    onfile: (file: File) => void;
  } = $props();
  let over = $state(false);
  function take(event: Event) { const input = event.currentTarget as HTMLInputElement, file = input.files?.[0]; over = false; if (file) onfile(file); input.value = ''; }
</script>

<div class={['file-drop', { over, big, off: disabled }]} role="presentation" ondragenter={() => over = true} ondragover={() => over = true} ondragleave={() => over = false} ondrop={() => over = false}>
  <Icon name={busy ? 'refresh' : 'upload'} size={big ? 34 : 22} class={busy ? 'spin' : ''}/>
  <span><strong>{busy ? 'Wird übertragen …' : over ? 'Loslassen zum Ablegen' : title}</strong>{#if hint}<small>{hint}</small>{/if}</span>
  <input type="file" aria-label={label} {accept} disabled={disabled || busy} onchange={take}/>
</div>

<style>
  .file-drop { position: relative; display: flex; align-items: center; gap: 14px; min-height: 64px; padding: 12px 16px; box-sizing: border-box; border: 1.5px dashed var(--field-edge); border-radius: var(--radius-control); background: var(--surface-raised); color: var(--ink); transition: background var(--move-fast) var(--ease), border-color var(--move-fast) var(--ease); }
  .file-drop > :global(svg) { flex: none; color: var(--forest); }
  span { min-width: 0; }
  strong { display: block; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); line-height: 1.45; }
  input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; font-size: 0; }
  input:disabled { cursor: not-allowed; }
  .over { border-color: var(--forest); border-style: solid; background: var(--accent-wash); }
  /* Waits for something else; its words stay readable. */
  .off { background: transparent; } .off :global(:is(svg, strong)) { color: var(--muted); }
  .file-drop:has(input:focus-visible) { outline: 2px solid var(--forest); outline-offset: 3px; }
  @media (hover: hover) { .file-drop:not(.off):hover { border-color: var(--forest); } }
  .big { flex-direction: column; justify-content: center; gap: 16px; height: 100%; padding: 28px; border-radius: var(--radius-panel); text-align: center; }
  .big strong { font: 620 1.375rem/1.3 var(--font-display); font-stretch: 108%; }
  .big small { max-width: 46ch; margin-top: 6px; font-size: 1rem; }
  @media (max-width: 860px) { .big { gap: 10px; padding: 18px; } .big strong { font-size: 1.1875rem; } }
</style>
