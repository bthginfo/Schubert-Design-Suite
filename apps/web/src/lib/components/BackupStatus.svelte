<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import { command, request } from "#lib/client/api.ts";
  import type { BackupStatus } from "@schubert/contracts";
  import Icon from "./Icon.svelte";
  import Status from "./Status.svelte";
  let { backup }: { backup: BackupStatus } = $props();
  let asking = $state(false);
  let password = $state("");
  let busy = $state(false);
  let error = $state("");
  let notice = $state("");
  const moment = (value: string) => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(value)) + " Uhr";
  const count = (value: number, one: string, many: string) => value.toLocaleString("de-DE") + " " + (value === 1 ? one : many);
  const age = $derived(backup.lastAt ? Math.floor((Date.now() - Date.parse(backup.lastAt)) / 86_400_000) : 0);
  const content = $derived(backup.records === null ? "" : count(backup.records, "Datensatz", "Datensätze") + (backup.files === null ? "" : " und " + count(backup.files, "Datei", "Dateien")));
  const level = $derived(!backup.configured ? "not_configured" : backup.failedJob ? "failed" : backup.late ? "overdue" : backup.running ? "running" : backup.lastAt ? "secured" : "pending");
  async function start(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      await request("/api/v1/reauth", { password });
      await command("system.backup.create", undefined);
      asking = false;
      notice = "Die Sicherung ist angestoßen. Der neue Stand erscheint hier, sobald sie geprüft ist.";
      await refreshAll().catch(() => {});
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Die Sicherung konnte nicht angestoßen werden.";
    } finally {
      password = "";
      busy = false;
    }
  }
</script>
<section class="panel mb" aria-labelledby="backup-title">
  <header class="panel-header"><div><h2 id="backup-title">Datensicherung</h2><p>Verschlüsselte Kopie aller Daten und Dateien in einer getrennten Ablage.</p></div><Status value={level} /></header>
  <div class="panel-body">
    {#if !backup.configured}
      <p>Die getrennte Ablage ist nicht eingerichtet. Es entstehen keine Sicherungen.</p>
    {:else}
      {#if backup.failedJob}<div class="notice error mb" role="alert"><Icon name="alert" /><div>Der letzte Versuch ist gescheitert. <a class="text-link" href={"/jobs/" + backup.failedJob}>Ursache ansehen</a></div></div>
      {:else if backup.late}<div class="notice error mb" role="alert"><Icon name="alert" /><div>{backup.lastAt ? `Seit ${age} Tagen ist keine neue Sicherung entstanden.` : "Es ist noch keine Sicherung entstanden."} Normal ist mindestens eine pro Woche. {backup.running ? "Ein neuer Versuch läuft bereits." : "Stoßen Sie eine an und prüfen Sie danach diesen Stand."}</div></div>{/if}
      <dl class="definition-list">
        <div><dt>Letzte Sicherung</dt><dd>{backup.lastAt ? moment(backup.lastAt) : "Noch keine"}</dd></div>
        {#if content}<div><dt>Inhalt</dt><dd>{content}</dd></div>{/if}
        {#if backup.lastAt || backup.running}<div><dt>{backup.lastAt ? "Seitdem" : "Stand"}</dt><dd>{backup.running ? "Neue Sicherung läuft oder ist eingeplant" : !backup.changed ? "Keine Änderungen" : backup.late || backup.failedJob ? "Es gibt Änderungen, die noch nicht gesichert sind." : "Es gibt neue Änderungen. Sie werden automatisch gesichert."}</dd></div>{/if}
      </dl>
      {#if notice}<div class="notice info mt" role="status"><Icon name="check" /><div>{notice}</div></div>{/if}
      {#if asking}
        <form method="post" class="mt" onsubmit={start}>
          <div class="field"><label for="backup-password">Eigenes Passwort bestätigen *</label><input id="backup-password" type="password" autocomplete="current-password" bind:value={password} required aria-describedby={error ? "backup-error" : undefined} /></div>
          {#if error}<p class="field-error" id="backup-error" role="alert">{error}</p>{/if}
          <div class="buttons"><button class="btn" type="button" disabled={busy} onclick={() => { asking = false; error = ""; password = ""; }}>Abbrechen</button><button class="btn primary" disabled={busy}>{busy ? "Wird angestoßen …" : "Sicherung starten"}</button></div>
        </form>
      {:else if !backup.running}<button class="btn mt" type="button" onclick={() => { asking = true; notice = ""; }}>Jetzt sichern</button>{/if}
    {/if}
  </div>
</section>

<style>
  .buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
</style>
