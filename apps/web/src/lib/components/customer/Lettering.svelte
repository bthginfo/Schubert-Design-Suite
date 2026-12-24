<script lang="ts">
  import type {Lettering} from '#lib/client/customer-view.ts';
  /** The wording as it will stand on the stone, large enough to read every letter and every date. */
  let {texts}: {texts: Lettering[]} = $props();
</script>

<div class="lettering">{#each texts as text (text.id)}<p>{#each text.lines as line}<span>{line || '\u00a0'}</span>{/each}</p>{/each}</div>

<style>
  .lettering { display: grid; gap: 20px; padding: 22px 20px 24px; border-radius: var(--radius-control); background: var(--well); box-shadow: var(--pressed); }
  p { display: grid; gap: 3px; color: var(--ink); font-size: clamp(1.25rem, 1.05rem + .7vw, 1.5rem); font-weight: 500; line-height: 1.4; text-align: center; font-variant-numeric: lining-nums tabular-nums; }
  span { min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
</style>
