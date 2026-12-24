<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import type { AppData } from "#lib/client/types.ts";
  import { display, permitted } from "#lib/client/api.ts";
  import Icon from "./Icon.svelte";
  import EmailOutbox from "./EmailOutbox.svelte";
  /** The published customer version: its generated PDF and the existing reviewed mail path for that exact file. */
  let { data }: { data: AppData } = $props();
  const record = $derived(data.detail || {});
  const output = $derived(data.summary?.quoteOutput as
    | { versionId: string; revision: number; validUntil?: string; document: { id: string; name: string; versionId: string } | null; job: { id: string; status: string } | null; documentsReadable: boolean }
    | null
    | undefined);
  const pdfHref = $derived(output?.document ? `/api/v1/documents/${output.document.id}/download?version=${output.document.versionId}&inline=1` : "");
  const jobState = $derived(output?.job?.status ?? "");
  const working = $derived(["pending", "running", "retry"].includes(jobState));
  const failed = $derived(["failed", "unavailable", "outcome_unknown"].includes(jobState));
  const canMail = $derived(permitted(data, "sales") && !!record.customer_id && record.status !== "rejected");
  let mailOpen = $state(false);
  let refreshing = $state(false);
  // The reviewed mail composer files the message in the customer's correspondence; attachments are limited to this quote's PDFs.
  const mailData = $derived({ ...data, module: { ...data.module!, slug: "customers" }, detail: { ...record, id: record.customer_id } } as AppData);
  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    await refreshAll().catch(() => {});
    refreshing = false;
  }
  // The finished PDF appears by itself; the button remains for longer waits.
  let automaticChecks = $state(0);
  const watching = $derived(working && automaticChecks < 10);
  $effect(() => {
    // Every finished check starts the next one.
    void automaticChecks;
    if (!watching) return;
    const timer = setTimeout(() => {
      automaticChecks++;
      if (document.visibilityState === "visible" && !document.querySelector(".modal-backdrop")) void refresh();
    }, 5000);
    return () => clearTimeout(timer);
  });
</script>

{#if output}
  <section class="panel quote-output" aria-labelledby="quote-output-heading">
    <header class="panel-header"><h2 id="quote-output-heading">PDF für den Kunden</h2></header>
    <p>{`Version ${output.revision}${output.validUntil ? `, gültig bis ${display(output.validUntil, "date")}` : ""}. Diese Fassung ändert sich nicht mehr.`}</p>
    {#if output.document}{:else if !output.documentsReadable}<p>Zum Ansehen brauchen Sie Zugriff auf „Dokumente“.</p>
    {:else if working}<div class="notice info" role="status"><Icon name="refresh" size={17} /><div>{watching ? "Das PDF wird erstellt und erscheint hier von selbst." : "Das PDF ist noch in Arbeit. Sehen Sie später noch einmal nach."}</div></div>
    {:else if failed}<div class="notice warning" role="status"><Icon name="alert" size={17} /><div><strong>Das PDF konnte nicht erstellt werden.</strong>
        <p>Das Angebot selbst ist gespeichert und unverändert.{#if permitted(data, "system")}{" "}<a class="text-link" href={`/jobs/${output.job?.id}`}>Erstellung prüfen und erneut starten</a>{:else}{" "}Bitte sagen Sie der technischen Administration Bescheid. Sie kann die Erstellung erneut starten.{/if}</p></div></div>
    {:else}<p>Zu dieser Version gibt es noch kein PDF.</p>{/if}
    <div class="inline-actions">
      {#if pdfHref}<a class="btn primary" href={pdfHref} target="_blank" rel="noreferrer" data-sveltekit-reload><Icon name="file" size={17} />PDF ansehen</a>{/if}
      {#if canMail}<button class="btn" type="button" aria-expanded={mailOpen} aria-controls="quote-mail" onclick={() => (mailOpen = !mailOpen)}><Icon name="mail" size={17} />Per E-Mail senden</button>{/if}
      {#if working}<button class="btn" type="button" disabled={refreshing} onclick={refresh}><Icon name="refresh" size={17} />Stand aktualisieren</button>{/if}
    </div>
    {#if canMail && mailOpen}<div class="mail" id="quote-mail">{#if !output.document}<p>Sie können die Nachricht schon schreiben. Anhängen lässt sich das Angebot, sobald das PDF da ist.</p>{/if}<EmailOutbox data={mailData} /></div>{/if}
  </section>
{/if}

<style>
  .quote-output { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; } .quote-output > p, .mail > p { color: var(--muted); line-height: 1.5; } .notice { margin: 0; } .notice p { margin-top: 2px; }
  .mail { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding-top: 18px; border-top: 1px solid var(--line-soft); }
</style>
