<script lang="ts">
  /** A hollow in the stone that fills when the work is done. */
  let {checked = false, label, disabled = false, onchange}: {checked?: boolean; label: string; disabled?: boolean; onchange: (checked: boolean) => void} = $props();
</script>
<button type="button" class="tick" role="checkbox" aria-checked={checked} aria-label={label} title={checked ? 'Doch nicht erledigt' : 'Erledigen'} {disabled} onclick={() => onchange(!checked)}>
  <span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
</button>
<style>
  .tick { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 50%; }
  span { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--input-surface); box-shadow: inset 0 0 0 1.5px var(--field-edge), var(--pressed); color: var(--on-accent); transition: background var(--move-fast) var(--ease), box-shadow var(--move-fast) var(--ease); }
  path { stroke-dasharray: 22; stroke-dashoffset: 22; transition: stroke-dashoffset var(--move) var(--ease); }
  [aria-checked=true] span { background: var(--forest); box-shadow: inset 1px 1px 0 rgb(255 255 255 / .22), var(--contact); }
  [aria-checked=true] path { stroke-dashoffset: 0; }
  @media (hover: hover) { .tick:hover:not([aria-checked=true]) span { color: var(--forest); } .tick:hover path { stroke-dashoffset: 0; } .tick:hover:not([aria-checked=true]) path { opacity: .55; } }
  @media (prefers-reduced-motion: reduce) { span, path { transition: none; } }
</style>
