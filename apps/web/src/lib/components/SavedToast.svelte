<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  /** Short server-confirmed save receipt that outlives the closed editor dialog. */
  let { message, href }: { message: string; href?: string } = $props();
  let shown = $state("");
  // The live region exists before its text changes, so assistive technology announces it.
  onMount(() => { const frame = requestAnimationFrame(() => (shown = message)); return () => cancelAnimationFrame(frame); });
</script>

<div class="toast saved-toast" class:pending={!shown} role="status" aria-live="polite">{#if shown}<Icon name="check" size={16} /><span>{shown}</span>{#if href}<a {href}>Öffnen</a>{/if}{/if}</div>

<style>
  .saved-toast { align-items: center; transition: opacity .15s ease; }
  .saved-toast.pending { opacity: 0; pointer-events: none; }
  .saved-toast a { margin-left: 6px; padding: 4px 6px; color: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
  :global(body:has(.modal-backdrop)) .saved-toast { display: none; }
</style>
