<script lang="ts">
  import type {AppData} from '#lib/client/types.ts';
  import {permitted} from '#lib/client/api.ts';
  /** The first way through an empty company: three steps in the order in which they are needed, nothing else on the page. */
  let {data}: {data: AppData} = $props();
  const steps = $derived([
    {show: permitted(data, 'admin.company') || permitted(data, 'admin'), href: '/settings?tab=company', title: 'Betriebsdaten eintragen', text: 'Anschrift, Steuernummer und Bankverbindung erscheinen später auf Angeboten und Rechnungen.', action: 'Eintragen'},
    {show: permitted(data, 'hr'), href: '/team', title: 'Personalakten anlegen', text: 'Danach können Sie Einsätze planen, Zeiten erfassen und Urlaub genehmigen.', action: 'Zum Team'},
    {show: permitted(data, 'crm'), href: '/customers?create=1', title: 'Ersten Kunden anlegen', text: 'Name und Telefonnummer genügen für den Anfang.', action: 'Kunde anlegen'},
    {show: permitted(data, 'planning'), href: '/studio', title: 'Raum oder Grabmal planen', text: 'Mit einer Vorlage steht der erste Entwurf nach wenigen Minuten.', action: 'Planung beginnen'},
    {show: permitted(data, 'sales'), href: '/quotes?create=1', title: 'Erstes Angebot schreiben', text: 'Nimmt der Kunde es an, entsteht daraus der Auftrag.', action: 'Angebot anlegen'}
  ].filter(step => step.show).slice(0, 3));
</script>
{#if steps.length}
  <section class="start-guide" aria-labelledby="start-title">
    <h2 id="start-title">So legen Sie los</h2>
    <ol>
      {#each steps as step, index}
        <li><span class="count" aria-hidden="true">{index + 1}</span><div><h3>{step.title}</h3><p>{step.text}</p></div><a class="btn large" class:primary={index === 0} href={step.href}>{step.action}</a></li>
      {/each}
    </ol>
  </section>
{/if}
<style>
  .start-guide { max-width: 860px; }
  ol { margin: 0; padding: 0; list-style: none; }
  h2 { margin-bottom: 12px; }
  li { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; align-items: center; gap: 20px; padding: 24px 0; border-top: 1px solid var(--line); }
  li:last-child { border-bottom: 1px solid var(--line); }
  .count { color: var(--muted); font-family: var(--font-display); font-size: 2.5rem; font-stretch: 112%; font-weight: 600; line-height: 1; }
  h3 { font-family: var(--font-display); font-size: var(--type-section); font-stretch: 108%; font-weight: 620; }
  p { margin-top: 3px; }
  @media (max-width: 760px) { li { grid-template-columns: 34px minmax(0, 1fr); gap: 6px 14px; align-items: start; } .count { font-size: 1.75rem; } li .btn { grid-column: 1 / -1; margin-top: 10px; } }
</style>
