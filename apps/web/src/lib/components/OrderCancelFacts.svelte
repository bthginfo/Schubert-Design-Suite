<script lang="ts">
  import Icon from './Icon.svelte';
  type Document = { id: string; number: string | null };
  /** What a cancellation does, and what has to be settled first. */
  let { facts }: { facts: { invoices: Document[]; purchases: Document[]; appointments: number; running: number } } = $props();
</script>

{#snippet links(items: Document[], area: string)}{#each items as item, index (item.id)}{index ? ', ' : ''}<a class="text-link" href={`/${area}/${item.id}`}>{item.number ?? 'Beleg öffnen'}</a>{/each}{/snippet}
{#if facts.invoices.length}<div class="notice warning mb"><Icon name="alert" /><div><strong>Zuerst die Rechnungen aufheben</strong><p>{@render links(facts.invoices, 'invoices')}: Öffnen Sie jede Rechnung und wählen Sie „Korrektur erstellen“. Danach lässt sich der Auftrag stornieren.</p></div></div>{/if}
{#if facts.running}<div class="notice warning mb"><Icon name="clock" /><div>Für diesen Auftrag läuft gerade eine Zeiterfassung. Sie muss zuerst beendet werden.</div></div>{/if}
<ul class="mb">
  {#if facts.appointments}<li>{facts.appointments === 1 ? 'Der kommende Einsatz wird storniert und die Person informiert.' : `${facts.appointments} kommende Einsätze werden storniert und die Personen informiert.`}</li>{/if}
  <li>Reserviertes Material wird wieder frei, offene Arbeitspakete entfallen.</li>
  {#if facts.purchases.length}<li>Diese Bestellungen laufen weiter: {@render links(facts.purchases, 'purchase-orders')}. Bitte selbst mit dem Lieferanten klären.</li>{/if}
</ul>

<style>ul { margin: 0 0 20px; padding-left: 1.2rem; line-height: 1.6; } p { margin: 4px 0 0; }</style>
