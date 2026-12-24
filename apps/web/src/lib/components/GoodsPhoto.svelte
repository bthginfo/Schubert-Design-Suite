<script module lang="ts">
  type Page = { id: string; name: string; ready: boolean };
  /** A new slab is created on another page in the middle of a booking; the pages already taken are still there afterwards. */
  const taken = new Map<string, Page[]>();
  export const forgetPages = (order: string) => { taken.delete(order); };
</script>
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { request } from "#lib/client/api.ts";
  import { uploadOriginal } from "#lib/client/uploads.ts";
  import type { Row } from "#lib/client/types.ts";
  import Icon from "./Icon.svelte";
  let { order, uploading = $bindable(false), onready }: { order: Row; uploading?: boolean; onready: (document: { id: string; name: string }) => void } = $props();
  let pages: Page[] = $state(untrack(() => (taken.get(order.id) ?? []).map((page) => ({ ...page }))));
  let error = $state("");
  let camera: HTMLInputElement;
  let file: HTMLInputElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let checks = 0;
  const open = $derived(pages.filter((page) => !page.ready).length);
  const types = "image/jpeg,image/png,image/webp,image/tiff";
  onMount(() => {
    for (const page of pages) if (page.ready) onready({ id: page.id, name: page.name });
    if (open) watch();
  });
  onDestroy(() => clearTimeout(timer));
  const remember = () => taken.set(order.id, pages.map((page) => ({ ...page })));
  /** Cameras name every picture alike; the order number makes it findable. */
  function named(source: File) {
    const day = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date());
    const ending = source.name.match(/\.[a-z0-9]{2,5}$/i)?.[0].toLowerCase() ?? "";
    return new File([source], ["Lieferschein", order.number, day].filter(Boolean).join(" ") + (pages.length ? ` Seite ${pages.length + 1}` : "") + ending, { type: source.type });
  }
  async function take(input: HTMLInputElement) {
    const chosen = input.files?.[0];
    input.value = "";
    if (!chosen || uploading) return;
    uploading = true;
    error = "";
    try {
      const document = await uploadOriginal(named(chosen), "purchase-orders", order.id);
      if (!pages.some((page) => page.id === document.id)) pages.push({ id: document.id, name: document.name, ready: document.status === "available" });
      remember();
      if (document.status === "available") onready(document);
      else { checks = 0; watch(); }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Die Datei konnte nicht hochgeladen werden. Ihre Angaben bleiben erhalten.";
    } finally {
      uploading = false;
    }
  }
  /** The check usually takes seconds. Nobody has to wait for it: the goods can be booked meanwhile. */
  function watch() {
    clearTimeout(timer);
    if (checks++ > 40) return;
    timer = setTimeout(async () => {
      for (const page of pages.filter((item) => !item.ready))
        try {
          const choices: Row[] = await request("/api/v1/lookups/documents?include_id=" + page.id, undefined, "GET");
          const found = choices.find((choice) => choice.id === page.id);
          if (found) { page.ready = true; remember(); onready({ id: page.id, name: found.name ?? page.name }); }
        } catch { /* The next round asks again. */ }
      if (open) watch();
    }, 3000);
  }
</script>
<div class="field full goods-photo" role="group" aria-labelledby="goods-photo-label">
  <span class="label" id="goods-photo-label">Lieferschein</span>
  <input bind:this={camera} class="sr-only" type="file" tabindex="-1" aria-hidden="true" accept={types} capture="environment" onchange={(event) => take(event.currentTarget)} />
  <input bind:this={file} class="sr-only" type="file" tabindex="-1" aria-label="Lieferschein als Datei auswählen" accept={types + ",application/pdf"} onchange={(event) => take(event.currentTarget)} />
  <div class="buttons">
    <button type="button" class="btn camera" disabled={uploading} onclick={() => camera.click()}><Icon name="camera" size={17} />{pages.length ? "Weitere Seite fotografieren" : "Foto aufnehmen"}</button>
    <button type="button" class="btn" disabled={uploading} onclick={() => file.click()}><Icon name="upload" size={17} />{pages.length ? "Weitere Datei" : "Datei auswählen"}</button>
  </div>
  <div aria-live="polite">
    {#if uploading}<p class="field-help">Wird hochgeladen …</p>{/if}
    {#if pages.length}<ul>{#each pages as page (page.id)}<li><Icon name="check" size={16} /><span>{page.name}</span></li>{/each}</ul>
      <p class="field-help">{open ? "Bei der Bestellung abgelegt. Die Sicherheitsprüfung steht noch aus; Sie können schon buchen." : "Bei der Bestellung abgelegt und geprüft."}</p>{/if}
  </div>
  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
</div>

<style>
  .label { font-weight: 600; font-size: var(--type-note); }
  .buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  .camera { display: none; }
  @media (pointer: coarse) { .camera { display: inline-flex; } }
  @media (max-width: 560px) { .buttons .btn { flex: 1 1 100%; justify-content: center; } }
  ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 6px; }
  li { display: flex; gap: 8px; align-items: center; font-size: var(--type-note); overflow-wrap: anywhere; }
</style>
