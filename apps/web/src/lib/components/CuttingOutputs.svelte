<script lang="ts">
  import { searchableSelect } from "#lib/client/searchable-select.ts";
  import { onMount } from "svelte";
  import type { Row } from "#lib/client/types.ts";
  import { cutPayload, cutRemainder, emptyPart, formatArea, slabArea, squareMetres, type CutPart } from "#lib/client/cutting.ts";
  import ReferencePicker from "./ReferencePicker.svelte";
  import Icon from "./Icon.svelte";
  let { value = $bindable(), source, lookups = {} }: { value?: any; source?: Row; lookups?: Record<string, { id: string; name: string }[]> } = $props();
  let rows: CutPart[] = $state([]);
  const kinds = [{ value: "finished", label: "Fertigteil" }, { value: "remnant", label: "Reststück für später" }, { value: "scrap", label: "Verschnitt" }];
  const slab = $derived(slabArea(source));
  const rest = $derived(slab === null ? null : cutRemainder(slab, rows));
  const balanced = $derived(rest !== null && Number(rest) === 0);
  onMount(() => (rows = [emptyPart("finished"), emptyPart("scrap")]));
  $effect(() => { if (rows.length) value = JSON.stringify(cutPayload(rows)); });
  function remove(key: string) { rows = rows.filter((row) => row.key !== key); }
  /** What is left becomes scrap: in an empty scrap row if there is one, otherwise in a new one. */
  function restAsScrap() {
    if (rest === null || Number(rest) <= 0) return;
    const free = rows.find((row) => row.kind === "scrap" && !row.area && !row.width_mm && !row.height_mm);
    if (free) free.area = squareMetres(rest).replace(".", ",");
    else rows = [...rows, { ...emptyPart("scrap"), area: squareMetres(rest).replace(".", ",") }];
  }
</script>
<section class="cutting-outputs full">
  <h3>Was entsteht aus dieser Platte?</h3>
  <p class="small">Jedes Teil und den Verschnitt mit Maßen oder Fläche eintragen. Zusammen müssen sie die ganze Platte ergeben.</p>
  {#each rows as row, index (row.key)}<div class="cutting-output">
    <div class="cutting-output-header"><h4>{index + 1}. {kinds.find((kind) => kind.value === row.kind)?.label ?? "Teil"}</h4><button type="button" class="icon-button" aria-label={`Teil ${index + 1} entfernen`} disabled={rows.length <= 2} onclick={() => remove(row.key)}><Icon name="trash" size={16} /></button></div>
    <div class="field-grid">
      <div class="field"><label for={`cut-kind-${row.key}`}>Was ist es? *</label><select use:searchableSelect={row.kind} id={`cut-kind-${row.key}`} bind:value={row.kind} required><option value="">Bitte auswählen</option>{#each kinds as kind}<option value={kind.value}>{kind.label}</option>{/each}</select></div>
      {#if row.kind !== "scrap"}<div class="field"><label for={`cut-name-${row.key}`}>Bezeichnung *</label><input id={`cut-name-${row.key}`} bind:value={row.name} required placeholder={row.kind === "remnant" ? "Zum Beispiel Rest hell 60 × 40" : "Zum Beispiel Küchenplatte links"} /></div>
        <div class="field"><label for={`cut-width_mm-${row.key}`}>Breite (mm)</label><input id={`cut-width_mm-${row.key}`} inputmode="decimal" bind:value={row.width_mm} /></div>
        <div class="field"><label for={`cut-height_mm-${row.key}`}>Länge (mm)</label><input id={`cut-height_mm-${row.key}`} inputmode="decimal" bind:value={row.height_mm} /></div>
        <div class="field"><label for={`cut-quantity-${row.key}`}>Anzahl *</label><input id={`cut-quantity-${row.key}`} inputmode="decimal" bind:value={row.quantity} required /></div>{/if}
      <div class="field"><label for={`cut-area-${row.key}`}>Fläche gesamt (m²)</label><input id={`cut-area-${row.key}`} inputmode="decimal" bind:value={row.area} aria-describedby={`cut-area-help-${row.key}`} /><span class="field-help" id={`cut-area-help-${row.key}`}>{row.kind === "scrap" ? "Oder unten den Rest übernehmen." : "Nur bei unregelmäßigen Teilen, sonst zählt Breite × Länge."}</span></div>
      {#if row.kind !== "scrap"}<div class="field"><label for={`cut-order-${row.key}`}>Für Auftrag</label><ReferencePicker id={`cut-order-${row.key}`} bind:value={row.order_id} reference="orders" initial={lookups.orders || []} placeholder={row.kind === "finished" && Number(source?.reserved_quantity) > 0 ? "Wie die Reservierung" : "Ohne Auftrag"} /></div>
        <div class="field"><label for={`cut-thickness_mm-${row.key}`}>Stärke (mm)</label><input id={`cut-thickness_mm-${row.key}`} inputmode="decimal" bind:value={row.thickness_mm} placeholder={source?.thickness_mm ? `Wie Platte: ${Number(source.thickness_mm).toLocaleString("de-DE")}` : ""} /></div>{/if}
    </div>
  </div>{/each}
  <div class="cut-balance" class:done={balanced}>
    <div role="status">{#if slab === null}<strong>Plattenmaße fehlen</strong><p>Tragen Sie zuerst Breite und Länge der Platte im Bestandsartikel ein.</p>{:else}<strong>{balanced ? "Die Platte ist vollständig aufgeteilt" : Number(rest) > 0 ? `Noch ${formatArea(rest!)} offen` : `${formatArea(rest!.replace("-", ""))} zu viel eingetragen`}</strong><p>Platte {formatArea(slab)}</p>{/if}</div>
    <div class="cut-actions"><button type="button" class="btn" disabled={rows.length >= 100} onclick={() => (rows = [...rows, emptyPart("finished")])}><Icon name="plus" size={16} />Teil hinzufügen</button>{#if rest !== null && Number(rest) > 0}<button type="button" class="btn" onclick={restAsScrap}>Rest ist Verschnitt</button>{/if}</div>
  </div>
</section>
<style>
  .cutting-outputs{grid-column:1/-1}.cutting-outputs>h3{font-size:17px;margin-bottom:8px}
  .cutting-output{margin-top:18px;border-top:1px solid var(--line);padding-top:12px}.cutting-output-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.cutting-output-header h4{font-size:15px;font-weight:600}.cutting-outputs .field-grid{gap:16px}
  .cut-balance{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between;margin-top:20px;padding:14px 16px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--wash)}
  .cut-balance strong{font-size:15px;font-variant-numeric:tabular-nums}.cut-balance p{font-size: var(--type-note);color:var(--muted);margin-top:3px}.cut-balance.done{border-color:var(--forest)}.cut-actions{display:flex;flex-wrap:wrap;gap:8px}
</style>
