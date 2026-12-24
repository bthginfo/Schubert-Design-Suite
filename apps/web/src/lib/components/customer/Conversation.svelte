<script lang="ts">
  import {displayTimestamp} from '#lib/client/api.ts';
  import type {Row} from '#lib/client/types.ts';
  /** The talk with the workshop, oldest first, the field to write in at its end. */
  let {messages, shared = false, busy = false, ready = true, error = '', sent = '', body = $bindable(''), sender = $bindable(''), onsend}: {messages: Row[]; shared?: boolean; busy?: boolean; ready?: boolean; error?: string; sent?: string; body?: string; sender?: string; onsend: (event: SubmitEvent) => void} = $props();
  const FEW = 4;
  let all = $state(false);
  const shown = $derived(all ? messages : messages.slice(-FEW));
</script>

<section aria-label="Nachrichten">
  <h2>Nachrichten</h2>
  {#if messages.length > FEW && !all}<button type="button" class="btn small older" onclick={() => all = true}>{`${messages.length - FEW} ältere zeigen`}</button>{/if}
  {#if messages.length}<div class="talk">{#each shown as message (message.id)}<article class="portal-message" class:company={message.from_company}><p class="who"><strong>{message.from_company ? 'Schubert' + (message.sender_name ? `, ${message.sender_name}` : '') : message.sender_name || 'Sie'}</strong><span>{displayTimestamp(message.created_at)}</span></p><div>{message.body}</div></article>{/each}</div>
  {:else}<p class="empty">Fragen Sie uns, was Sie wissen möchten. Wir antworten hier.</p>{/if}
  <form onsubmit={onsend}>
    {#if shared}<div class="field"><label for="portal-name">Ihr Name *</label><input id="portal-name" bind:value={sender} autocomplete="name" required/></div>{/if}
    <div class="field"><label for="portal-message">Ihre Nachricht *</label><textarea id="portal-message" bind:value={body} rows="3" required></textarea></div>
    {#if error}<p class="field-error" role="alert">{error}</p>{/if}
    <div class="foot"><button class="btn primary" type="submit" disabled={busy || !ready}>{busy ? 'Wird gesendet …' : 'Nachricht senden'}</button><p role="status">{sent}</p></div>
  </form>
</section>

<style>
  h2 { font-size: var(--type-section, 1.25rem); } .older { margin-top: 12px; }
  .talk { display: grid; gap: 12px; margin: 16px 0 4px; } .talk .portal-message { max-width: 92%; padding: 14px 16px 15px; border: 0; border-radius: var(--radius-control); background: var(--well); box-shadow: var(--pressed); justify-self: end; }
  .talk .portal-message.company { background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); justify-self: start; } .who { display: flex; flex-wrap: wrap; gap: 0 10px; margin: 0; } .who span { color: var(--muted); font-size: var(--type-note); }
  .portal-message > div { margin-top: 4px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; } .empty { margin-top: 10px; color: var(--muted); }
  form { display: grid; gap: 14px; margin-top: 18px; } .field { margin: 0; } .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; } .foot p { color: var(--success, var(--forest)); font-weight: 600; }
  @media (max-width: 760px) { .talk .portal-message { max-width: 100%; } }
</style>
