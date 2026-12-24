<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { currencyAmount } from "#lib/client/finance.ts";
  import { countBasis } from "#lib/client/inventory-count.ts";
  import { focusTrap } from "#lib/client/focus-trap.ts";
  import { payloadNumber } from "#lib/client/number-input.ts";
  import { dec, money } from "@schubert/domain";
  import { refreshAll } from "$app/navigation";
  import {
    permitted,
    command,
    display,
    recordName,
    request,
    RequestError,
  } from "#lib/client/api.ts";
  import type { Action, AppData, Row, Field } from "#lib/client/types.ts";
  import LeaveDecision from "./LeaveDecision.svelte";
  import OrderCancelFacts from "./OrderCancelFacts.svelte";
  import DeliverySummary from "./DeliverySummary.svelte";
  import GoodsPhoto, { forgetPages } from "./GoodsPhoto.svelte";
  import FieldInput from "./FieldInput.svelte";
  import Icon from "./Icon.svelte";
  import Status from "./Status.svelte";
  import BankCandidates from "./BankCandidates.svelte";
  let {
    data,
    action,
    records,
    onclose,
    onsaved,
  }: {
    data: AppData;
    action: Action;
    records: Row[];
    onclose: () => void;
    onsaved?: (results: Row[]) => void | Promise<void>;
  } = $props();
  const rangeFormat = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  const timeOnly = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  function displayRange(start: unknown, end: unknown) {
    const from = new Date(String(start)), to = end ? new Date(String(end)) : null;
    if (!Number.isFinite(from.getTime())) return "—";
    if (!to || !Number.isFinite(to.getTime())) return rangeFormat.format(from);
    const sameDay = from.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }) === to.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
    return `${rangeFormat.format(from)} – ${sameDay ? timeOnly.format(to) : rangeFormat.format(to)} Uhr`;
  }
  const isMoneyKey = (key: string) => /amount|total/.test(key);
  const previewLabels: Record<string, string> = { gross_total: "Betrag", total_gross: "Betrag", gross_amount: "Betrag", amount: "Betrag", service_date: "Leistungsdatum", due_date: "Fälligkeit", customer_id: "Kunde", supplier_id: "Lieferant", order_id: "Auftrag" };
  let payload: Row = $state({});
  // Allocating a single payment starts from its direction. An empty amount allocates what payment and document still allow.
  let paymentDefaults = false;
  $effect(() => {
    if (paymentDefaults || action.name !== "billing.payment.allocate" || records.length !== 1) return;
    paymentDefaults = true;
    const payment = records[0];
    if (!payload.target_kind) payload.target_kind = payment.direction === "outgoing" ? "payable" : "receivable";
    // The reference names the document: propose it, the person checks and confirms.
    const reference = String(payment.reference ?? "").trim();
    const named = reference ? (data.lookups?.[payload.target_kind === "payable" ? "payables" : "receivables"] || []).filter((item) => item.name.startsWith(reference + " · ")) : [];
    if (!payload.target_id && named.length === 1) payload.target_id = named[0].id;
  });
  let shownTarget: unknown;
  $effect(() => {
    const kind = payload.target_kind;
    // A receivable cannot stay selected once the payment settles a liability.
    if (shownTarget !== undefined && shownTarget !== kind && action.name !== "finance.bank.transaction.confirm") payload.target_id = "";
    shownTarget = kind;
  });
  // Corrections start from the stored values of one record; several records only take what is typed.
  const prefilled = $derived(!!action.prefill && records.length === 1);
  let prefillDone = false;
  const prefilledFrom: Row = {};
  /** The records chosen when the dialog opened: a refresh of the list must not shorten a running batch. */
  const batch = untrack(() => [...records]);
  let presetDone = false;
  $effect.pre(() => {
    if (presetDone) return;
    presetDone = true;
    Object.assign(payload, action.preset);
  });
  $effect.pre(() => {
    if (!prefilled || prefillDone) return;
    prefillDone = true;
    for (const field of action.fields || []) if (field.key in records[0]) payload[field.key] = prefilledFrom[field.key] = records[0][field.key] ?? "";
  });
  /** After a colleague's change only what was typed here stays; everything else shows the current values. */
  function followCurrentValues() {
    if (!prefilled || !records[0]) return;
    for (const key of Object.keys(prefilledFrom)) {
      const current = records[0][key] ?? "";
      if (payload[key] === prefilledFrom[key]) payload[key] = current;
      prefilledFrom[key] = current;
    }
  }
  // The customer's choice of optional positions is part of the acceptance and must be visible here.
  // Outside the opened quote its positions are not on the page yet, so the options are fetched.
  const fetchOptions = untrack(() => action.name === "sales.quote.accept" && records.length === 1 && data.detail?.id !== records[0].id);
  let fetchedOptions: Row[] | null = $state(null);
  let optionsError = $state("");
  async function loadOptions() {
    optionsError = "";
    try {
      const found = await request("/api/v1/lookups/quote-options?" + new URLSearchParams({ parent_id: batch[0].id }), undefined, "GET");
      fetchedOptions = Array.isArray(found) ? found : [];
    } catch (cause) {
      optionsError = cause instanceof Error ? cause.message : "Die Optionen konnten nicht geladen werden.";
    }
  }
  if (fetchOptions) onMount(loadOptions);
  const quoteOptions = $derived(
    action.name === "sales.quote.accept" && records.length === 1
      ? fetchOptions
        ? (fetchedOptions ?? [])
        : ((data.related?.lines || []) as Row[]).filter(
          (line) => line.optional && (line.line_type ?? "item") === "item",
        )
      : [],
  );
  let selectedOptions: number[] = $state([]);
  // An option that is not selected has no net amount in the quote, so its price is calculated here.
  const optionNet = (line: Row) => money(dec(line.quantity ?? 0).mul(line.unit_price ?? 0).mul(dec(100).minus(line.discount_percent ?? 0)).div(100));
  let reason = $state("");
  let confirmed = $state(false);
  let password = $state("");
  let busy = $state(false);
  let error = $state("");
  let fieldErrors: Record<string, string> = $state({});
  let completed = $state(0);
  let results: Row[] = $state([]);
  // The server refuses an approval without entitlement or working pattern, so nobody types a password for it first.
  const leaveBlocked = $derived(action.name === "workforce.leave.approve" && records.length === 1 && !!data.summary?.leaveDecision?.balance && (!data.summary.leaveDecision.balance.enough || !!data.summary.leaveDecision.balance.obstacle));
  const goodsReceipt = $derived(action.name === "purchasing.goods.receive");
  const orderedGoods = $derived(goodsReceipt ? ((data.related?.lines || []) as Row[]).filter((line) => line.product_id && (line.line_type ?? "item") === "item" && (!line.optional || line.selected)) : []);
  /** Starts from what is still missing. The person counts and corrects it before confirming. */
  const openGoods = $derived(orderedGoods.filter((line) => dec(line.open_quantity ?? line.quantity ?? 0).gt(0)));
  function takeGoods(line: Row) {
    payload.stock_item_id = line.stock_item_id ?? "";
    payload.quantity = line.stock_item_id && line.proposed_quantity ? dec(line.proposed_quantity).toString().replace(".", ",") : "";
    payload.purchase_order_line_id = orderedGoods.length > 1 ? line.id : "";
  }
  // A further slab is a stock item of its own, so the way there keeps the ordered product.
  const newItemHref = $derived.by(() => {
    const line = openGoods.find((item) => item.id === payload.purchase_order_line_id) ?? openGoods[0];
    return line && permitted(data, "inventory") ? "/stock?" + new URLSearchParams({ create: "1", product_id: line.product_id, unit: line.unit, quantity: "0", ...(records.length === 1 ? { purchase_order_id: records[0].id } : {}) }) : "";
  });
  let goodsStarted = false;
  let conversionOpen = $state(false);
  let photoUploading = $state(false);
  let goodsDocuments: { id: string; name: string }[] = $state([]);
  const goodsLookups = $derived(goodsDocuments.length ? { ...data.lookups, documents: [...(data.lookups.documents || []).filter((item) => !goodsDocuments.some((page) => page.id === item.id)), ...goodsDocuments] } : data.lookups);
  $effect.pre(() => {
    const line = openGoods.find((item) => item.created_for) ?? (openGoods.length === 1 ? openGoods[0] : undefined);
    if (goodsStarted || !goodsReceipt || !line) return;
    goodsStarted = true;
    if (line.stock_item_id) takeGoods(line);
    // A slab counted in pieces but ordered by area: the quantity follows from the conversion.
    if (line.created_for && !line.proposed_quantity) conversionOpen = true;
  });
  const stockAction = $derived(/^inventory\.(stock\.(reserve|move)|cutting\.complete)$/.test(action.name));
  const stockFree = (record: Row) => dec(record.quantity ?? 0).minus(record.reserved_quantity ?? 0).toString();
  // A single slab can only be reserved as a whole, so its quantity is not a question.
  const wholeSlab = $derived(action.name === "inventory.stock.reserve" && records.length === 1 && ["slab", "remnant"].includes(records[0].kind));
  const stockHelp = (key: string) => {
    if (!stockAction) return undefined;
    if (key === "quantity") return records.length === 1 && ["", "consume", "scrap", "transfer"].includes(payload.kind ?? "") ? `Frei: ${display(stockFree(records[0]), "quantity")} ${display(records[0].unit)}` : "";
    if (key === "reason") return "Zum Beispiel „Zuschnitt Arbeitsplatte“ oder „beim Transport gebrochen“.";
    if (key === "source_movement_id") return "Der Auftrag wird von der ursprünglichen Buchung übernommen.";
    return undefined;
  };
  const countDifferences = $derived(
    action.name !== "inventory.count.close" ? [] : ((data.related?.inventory_count_lines || []) as Row[]).flatMap((line) => {
      const deviation = countBasis(line, ((data.related?.count_observations || []) as Row[]).filter((item) => item.line_id === line.id))?.deviation;
      return deviation ? [{ name: line.name || line.stock_name || "Bestandsartikel", difference: `${deviation > 0 ? "+" : "−"}${display(String(Math.abs(deviation)), "quantity")} ${display(line.unit)}` }] : [];
    }),
  );
  const conversionKeys = ["ordered_quantity", "unit_conversion_statement"];
  const goodsHelp: Record<string, string> = {
    stock_item_id: "Nur Bestandsartikel der bestellten Produkte.",
    purchase_order_line_id: "Nur nötig, wenn derselbe Artikel mehrfach bestellt ist.",
    quantity: "In der Einheit des Bestandsartikels. Tragen Sie ein, was tatsächlich angekommen ist.",
    reason: "", source_document_id: "Wird mit dem Wareneingang verknüpft. Ein neues Foto erscheint hier nach der Sicherheitsprüfung.", ordered_quantity: "",
    unit_conversion_statement: "Zum Beispiel „2 Platten je 2,80 × 0,65 m, Lieferschein 4711“.",
  };
  const documentaryAction = $derived(
    ["sales.delivery.confirmed", "projects.acceptance.confirmed"].includes(
      action.name,
    ),
  );
  const bankChange = $derived(
    /bank_account\.(create|update|approve|activate)/.test(action.name),
  );
  const requiresReauth = $derived(
    [
      "catalog.sales_price.approve",
      "billing.recipient_profile.approve",
      "finance.tax_decision.approve",
      "finance.datev.prepare",
      "finance.datev.confirm",
      "finance.datev.cancel",
      "finance.period.lock",
      "finance.period.unlock",
      "system.backup.create",
    ].includes(action.name) ||
      bankChange ||
      /^reports\.(cost_estimate|valuation|liquidity)\.approve$/.test(
        action.name,
      ) ||
      /^workforce\..*\.approve$/.test(action.name),
  );
  const actionFields = $derived(
    action.name === "finance.bank.import.stage" &&
      !(action.fields || []).some((field) => field.key === "mapping")
      ? [
          ...(action.fields || []),
          {
            key: "mapping",
            label: "CSV-Spalten zuordnen (optional)",
            type: "textarea" as const,
          },
        ]
      : action.fields || [],
  );
  const fields = $derived(
    actionFields
      .filter(
        (field) =>
          !(action.preset && field.key in action.preset) &&
          !(field.key === "reason" && action.requiresReason) &&
          !(field.key === "confirm_affected_assignments" && records.length === 1 && data.summary?.leaveDecision && !data.summary.leaveDecision.assignments.length) &&
          !(field.key === "purchases_settled" && records.length === 1 && data.summary?.orderCancel && !data.summary.orderCancel.purchases.length) &&
          !(field.key === "purchase_order_line_id" && action.name === "purchasing.goods.receive" && orderedGoods.length < 2) &&
          // A first date needs no explanation, a changed one does.
          !(field.key === "reason" && action.name === "sales.order.organize" && (!records.some((record) => record.due_date) || (prefilled && (payload.due_date || "") === records[0].due_date))) &&
          !(
            field.key === "duplicate_confirmed" &&
            !records.some((record) => record.duplicate_review)
          ) &&
          // Every kind of movement asks only for what it needs; a return takes its order from the original consumption.
          !(
            action.name === "inventory.stock.move" &&
            ((field.key === "source_movement_id" && payload.kind !== "return") ||
              (field.key === "receipt_cost" && payload.kind !== "receipt") ||
              (field.key === "target_location_id" && payload.kind !== "transfer") ||
              (field.key === "order_id" && !["consume", "scrap"].includes(payload.kind)))
          ) &&
          !(field.key === "quantity" && wholeSlab) &&
          !(
            field.key === "target_id" &&
            action.name === "finance.bank.transaction.confirm" &&
            payload.target_kind === "unallocated"
          ) &&
          // The written basis belongs to a split and appears together with it.
          !(field.key === "tax_basis" && !(Array.isArray(payload.tax_splits) && payload.tax_splits.length)),
      )
      .map((field) =>
        action.name === "inventory.stock.move" && field.key === "source_movement_id"
          ? { ...field, required: true }
          : field.key === "target_id" &&
        [
          "billing.payment.allocate",
          "finance.bank.transaction.confirm",
        ].includes(action.name)
          ? {
              ...field,
              label:
                payload.target_kind === "payable"
                  ? "Verbindlichkeit"
                  : "Offene Forderung",
              type: "reference" as const,
              required: true,
              reference:
                payload.target_kind === "payable" ? "payables" : "receivables",
            }
          : field.key==='quantity'&&['inventory.stock.reserve','inventory.stock.move'].includes(action.name)?{...field,label:`${field.label} (${records.every(record=>record.unit&&record.unit===records[0]?.unit)?display(records[0].unit):'Einheit je Bestandsartikel'})`}:field,
      ),
  );
  const actionLookups = $derived.by(() => {
    if (action.name !== "finance.bank.transaction.confirm") return goodsLookups;
    const lookup = { ...data.lookups };
    const candidates = data.related?.candidates || records[0]?.candidates || [];
    for (const candidate of candidates) {
      const target =
        candidate.target_kind === "payable" ? "payables" : "receivables";
      if (
        !(lookup[target] || []).some((item) => item.id === candidate.target_id)
      )
        lookup[target] = [
          ...(lookup[target] || []),
          {
            id: candidate.target_id,
            name:
              (candidate.document_number || "Offener Beleg") +
              " · " +
              (candidate.party_name || "Geschäftspartner"),
          },
        ];
      if (
        !(lookup.parties || []).some((item) => item.id === candidate.party_id)
      )
        lookup.parties = [
          ...(lookup.parties || []),
          {
            id: candidate.party_id,
            name: candidate.party_name || "Geschäftspartner",
          },
        ];
    }
    return lookup;
  });
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    if (action.confirmation && !confirmed) {
      error = "Bitte bestätigen Sie die geprüfte Aktion.";
      return;
    }
    busy = true;
    error = "";
    fieldErrors = {};
    try {
      if (requiresReauth) await request("/api/v1/reauth", { password });
      const input = { ...payload };
      for (const field of fields)
        if (!field.required && input[field.key] === "") {
          if (prefilled && (records[0][field.key] ?? "") !== "") input[field.key] = null;
          else delete input[field.key];
        }
      // A value typed before its field was hidden (other movement kind) is no longer part of the input.
      for (const field of actionFields)
        if (!fields.some((shown) => shown.key === field.key)) delete input[field.key];
      // The chosen action decides these values; they are not shown but always sent.
      Object.assign(input, action.preset);
      for (const field of fields)
        if (["money", "number"].includes(field.type) && input[field.key] !== undefined)
          input[field.key] = payloadNumber(input[field.key], field.type === "money" ? "money" : "decimal", "");
      if (wholeSlab) input.quantity = String(records[0].quantity);
      if (quoteOptions.length) input.selected_options = [...selectedOptions];
      for (const field of fields)
        if (field.type === "datetime-local" && input[field.key])
          input[field.key] = new Date(String(input[field.key])).toISOString();
      for (const key of ["mapping", "outputs", "work_pattern", "datev_mapping"])
        if (typeof input[key] === "string" && input[key].trim()) {
          try {
            input[key] = JSON.parse(input[key]);
          } catch {
            throw new Error(
              "Die strukturierte Eingabe ist unvollständig. Bitte prüfen Sie die ausgefüllten Zeilen.",
            );
          }
        }
      for (const record of batch.slice(completed).map((item) => records.find((current) => current.id === item.id) ?? item)) {
        const result = await command(
          action.name,
          record.id,
          {
            ...input,
            ...(reason ? { reason } : {}),
            ...(action.confirmation ? { confirmed: true } : {}),
          },
          record.version,
        );
        results = [...results, result];
        completed += 1;
      }
      await refreshAll().catch(() => {});
      if (goodsReceipt) records.forEach((order) => forgetPages(order.id));
      const next = onsaved?.(results);
      onclose();
      await next;
    } catch (e) {
      error =
        (completed
          ? `${completed} von ${batch.length} Datensätzen erfolgreich verarbeitet. `
          : "") + (e instanceof Error ? e.message : "Aktion fehlgeschlagen.");
      if (e instanceof RequestError) fieldErrors = e.fields;
      if (
        completed ||
        (e instanceof RequestError && e.code === "VERSION_CONFLICT")
      )
      {
        await refreshAll().catch(() => {});
        await tick();
        followCurrentValues();
      }
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="modal-backdrop"
  role="presentation"
  onclick={(e) => {
    if (e.target === e.currentTarget && !busy) onclose();
  }}
>
  <div
    class="modal"
    role="dialog"
    use:focusTrap
    aria-modal="true"
    aria-labelledby="action-title"
    tabindex="-1"
    onkeydown={(e) => {
      if (e.key === "Escape" && !busy) onclose();
    }}
  >
    <header class="modal-header">
      <div>
        <h2 id="action-title">{action.label}</h2>
        <p>
          {#if action.name === "sales.order.cancel"}Angebot, Belege und erfasste Zeiten bleiben erhalten.{:else if action.name === "sales.order.organize"}Leistungsumfang, Preise und die bereits erstellte Auftragsbestätigung bleiben unverändert.{:else if stockAction}Die Buchung bleibt dauerhaft im Bestandsverlauf stehen.{:else}Prüfen Sie den angezeigten Stand. Die Aktion wird erst nach Ihrer
          Bestätigung ausgeführt.{/if}
        </p>
      </div>
      <button
        class="icon-button"
        aria-label="Schließen"
        disabled={busy}
        onclick={onclose}><Icon name="close" /></button
      >
    </header>
    <form method="post" onsubmit={submit} style="display:contents">
      <div class="modal-body">
        {#if error}<div class="notice error" role="alert">
            <Icon name="alert" />
            <div>{error}</div>
          </div>{/if}{#each records as record, index}<div
            class="action-preview"
          >
            <h3>{recordName(record, { lookups: data.lookups, module: data.module })}</h3>
            <dl>{#if action.name === "billing.payment.allocation.reverse"}{@const use = data.summary?.paymentUses?.allocations?.find((item: Row) => item.id === action.preset?.allocation_id)}
              {#if use}<dt>{data.module?.slug === "payments" ? "Zugeordneter Beleg" : "Zugeordnete Zahlung"}</dt><dd>{(data.module?.slug === "payments" ? use.document_number : use.payment_number) || "Ohne Nummer"}</dd>
              <dt>Wird wieder offen</dt><dd>{currencyAmount(use.amount, record.currency || data.settings?.currency || "EUR")}</dd>{/if}{/if}{#if action.name === "finance.dunning.case.advance" && data.summary?.reminder}{@const bill = data.summary.reminder}
              <dt>An</dt><dd>{bill.party_name}</dd>
              <dt>Offen</dt><dd>{currencyAmount(bill.open_amount, bill.currency)}, fällig seit {display(bill.due_date, "date")}</dd>
              {#if Number(record.fee)}<dt>Mahngebühr</dt><dd>{currencyAmount(record.fee, bill.currency)}</dd>{/if}
              {#if !Number(record.stage)}<dt>Zahlbar bis</dt><dd>{display(record.next_due_date, "date")}</dd>{/if}
              {#if record.reason}<dt>Zusatztext</dt><dd>{record.reason}</dd>{/if}{/if}
              {#if record.employee_id}<dt>Person</dt>
                <dd>{display(record.employee_id, "employee_id", data)}</dd>{/if}
              {#if record.kind && (record.starts_on || record.starts_at)}<dt>Art</dt>
                <dd>{display(record.kind, "kind", data)}</dd>{/if}
              {#if data.module?.hr && action.name.endsWith(".approve")}{#each data.module.fields.filter((field) => !["employee_id", "starts_on", "ends_on"].includes(field.key) && !["", null, undefined].includes(record[field.key])) as field}<dt>{field.label.split(" · ")[0]}</dt>
                <dd>{field.options?.find((option) => option.value === record[field.key])?.label ?? (field.type === "number" ? (field.key === "year" ? record[field.key] : new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(Number(record[field.key]))) : display(record[field.key], field.type === "date" ? "date" : field.key))}</dd>{/each}{/if}
              {#if record.starts_on}<dt>Zeitraum</dt>
                <dd>{display(record.starts_on, "date")}{record.ends_on && record.ends_on !== record.starts_on ? " – " + display(record.ends_on, "date") : ""}{record.days ? `, ${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(Number(record.days))} Arbeitstage` : ""}</dd>{/if}
              {#if record.starts_at}<dt>Zeitraum</dt>
                <dd>{displayRange(record.starts_at, record.ends_at)}</dd>{/if}
              {#if record.location}<dt>Ort</dt>
                <dd>{record.location}</dd>{/if}
              {#if record.status || record.legal_status}<dt>Status</dt>
                <dd>
                  <Status value={record.status || record.legal_status} />
                </dd>{/if}{#each ["gross_total", "total_gross", "gross_amount", "amount", "service_date", "due_date", "customer_id", "supplier_id", "order_id"].filter((key, position, keys) => record[key] !== undefined && record[key] !== null && record[key] !== "" && !(["total_gross", "gross_amount", "amount"].includes(key) && keys.slice(0, position).some((earlier) => isMoneyKey(earlier) && record[earlier] != null && record[earlier] !== ""))) as key}<dt>{key === "due_date" && data.module?.slug === "orders" ? "Zieltermin" : previewLabels[key]}</dt>
                  <dd>
                    {isMoneyKey(key)
                      ? currencyAmount(
                          record[key],
                          record.currency || data.settings?.currency || "EUR",
                        )
                      : display(record[key], key.endsWith("_date") ? "date" : key, data)}
                  </dd>{/each}{#if index < completed}<dt>Ergebnis</dt>
                <dd>Erfolgreich verarbeitet</dd>{/if}
              {#if stockAction}<dt>Vorhanden</dt><dd>{display(record.quantity, "quantity")} {display(record.unit)}</dd>
                {#if Number(record.reserved_quantity)}<dt>Reserviert</dt><dd>{display(record.reserved_quantity, "quantity")} {display(record.unit)}</dd>{/if}
                {#if record.location_id}<dt>Lagerort</dt><dd>{display(record.location_id, "location_id", data)}</dd>{/if}{/if}
            </dl>{#if wholeSlab}<p class="field-help mt">Eine einzelne Platte wird immer ganz reserviert. Brauchen Sie nur einen Teil, dokumentieren Sie zuerst den Zuschnitt.</p>{/if}
            {#if documentaryAction}<dl class="mt">
                <dt>
                  {action.name === "sales.delivery.confirmed"
                    ? "Liefertag"
                    : "Abnahmetag"}
                </dt>
                <dd>
                  {display(
                    record.delivery_date || record.acceptance_date,
                    "date",
                  )}
                </dd>
                {#if record.recipient}<dt>Vorgesehener Empfänger</dt>
                  <dd>{record.recipient}</dd>{/if}
              </dl>
              {#if action.name === "projects.acceptance.confirmed"}<div
                  class="notice warning mt"
                >
                  <div>
                    <strong>Festgehaltene Vorbehalte / Mängel</strong>
                    <p style="white-space:pre-wrap">
                      {record.reservations ||
                        "In diesem Entwurf sind keine Vorbehalte hinterlegt. Prüfen Sie dies vor der Bestätigung."}
                    </p>
                  </div>
                </div>{/if}{/if}{#if record.terms}<p
                class="small mt"
                style="white-space:pre-wrap"
              >
                {record.terms}
              </p>{/if}
          </div>{/each}{#if action.name === "sales.delivery.confirmed" && records.length === 1}<DeliverySummary
            rows={data.related?.lines || []}
            compact
          />{:else if records.length === 1 && data.related?.lines?.length && !action.prefill && !goodsReceipt}<div
            class="table-scroll mb"
          >
            <table class="data-table">
              <thead
                ><tr
                  ><th>Leistung</th><th>Menge</th><th>Einheit</th><th
                    class="number">Netto</th
                  ></tr
                ></thead
              ><tbody
                >{#each data.related.lines as line}<tr
                    ><td
                      >{line.description}{#if line.optional}<p
                          class="record-subtitle"
                        >
                          Auf Wunsch, {(quoteOptions.length ? selectedOptions.includes(Number(line.position)) : line.selected)
                            ? "im Umfang enthalten"
                            : "nicht ausgewählt"}
                        </p>{/if}</td
                    ><td>{display(line.quantity, "quantity")}</td><td
                      >{display(line.unit)}</td
                    ><td class="number"
                      >{currencyAmount(
                        line.net_amount,
                        records[0]?.currency ||
                          data.settings?.currency ||
                          "EUR",
                      )}</td
                    ></tr
                  >{/each}</tbody
              >
            </table>
          </div>{/if}{#if documentaryAction}<p class="field-help mb">
            Tragen Sie die tatsächlich erklärende Person und ihre konkrete
            Erklärung ein. Ihr eigener Zugang dokumentiert den Nachweis; ein
            Empfang bestätigt noch keine mangelfreie Abnahme. Prüfen Sie
            Lieferumfang und festgehaltene Vorbehalte vor der Bestätigung.
          </p>
          {#if action.name === "projects.acceptance.confirmed"}<p
              class="field-help mb"
            >
              Eine Frist wird nur aus einer passenden freigegebenen
              Vertragstypregel berechnet. Ohne diese Grundlage bleibt sie
              ausdrücklich unbestätigt.
            </p>{/if}{/if}{#if action.name === "finance.bank.transaction.confirm" && records.length === 1}<BankCandidates
            {data}
            record={records[0]}
            bind:payload
          />{/if}{#if action.name === "purchasing.invoice.allocate"}<p
            class="field-help mb"
          >
            Verteilen Sie höchstens den bestätigten Nettobetrag. Lagerkäufe
            gehören zum tatsächlich erhaltenen Bestand; direkte Fremd-,
            Maschinen- und Transportleistungen zum Auftrag. Eine Gutschrift wird
            mit negativem Betrag verrechnet. Diese Zuordnung erzeugt keine
            zweite Zahlung.
          </p>{/if}{#if action.name === "workforce.leave.approve" && records.length === 1 && data.summary?.leaveDecision}<div class="mb"><LeaveDecision decision={data.summary.leaveDecision} employeeId={permitted(data, "hr") ? records[0]!.employee_id : undefined} /></div>{/if}{#if action.name === "sales.order.cancel" && records.length === 1 && data.summary?.orderCancel}<OrderCancelFacts facts={data.summary.orderCancel} />{/if}{#if goodsReceipt}{#if orderedGoods.length}<ul class="goods-open" aria-label="Offene Mengen">{#each orderedGoods as line}<li><span>{line.description}</span><strong>{display(line.received_quantity ?? "0", "quantity")} von {display(line.quantity, "quantity")} {display(line.unit)} erhalten</strong>{#if openGoods.length > 1 && line.stock_item_id}<button type="button" class="btn small" aria-pressed={payload.purchase_order_line_id === line.id} onclick={() => takeGoods(line)}>{payload.purchase_order_line_id === line.id ? "Ausgewählt" : "Diese Position buchen"}</button>{/if}</li>{/each}</ul>{:else}<div class="notice warning mb"><Icon name="alert" /><div><strong>Keine Position mit Lagerartikel</strong><p>Der Wareneingang bucht Lagerbestand und braucht dafür ein Produkt aus „Produkte & Leistungen“. Diese Bestellung enthält nur frei beschriebene Positionen. Ist die Lieferung da, beenden Sie die Bestellung mit „Bestellung abschließen“.</p></div></div>{/if}{/if}{#if action.name === "workforce.leave.cancel"}<p
            class="field-help mb"
          >
            Die bestätigte Abwesenheit erhält nachvollziehbare Gegenbuchungen.
            Urlaub und Zeitkonto werden anhand ihrer ursprünglichen Grundlagen
            berichtigt.
          </p>{/if}{#if action.name === "finance.bank.import.stage"}<p
            class="field-help mb"
          >
            Für CSV ordnen Sie die Spaltennamen der Bankdatei den passenden
            Angaben zu. Ein CAMT-Auszug enthält bereits strukturierte Angaben.
            Hierdurch wird noch keine Zahlung gebucht.
          </p>{#if records[0]?.validation_report?.error}<div class="notice warning mb"><Icon name="alert" /><div><strong>Letzter Versuch fehlgeschlagen</strong><p>{records[0].validation_report.error}</p></div></div>{/if}{/if}
        {#if action.name === "inventory.count.close" && records.length === 1}<div class="mb">{#if records[0].blind}<p class="field-help">Bei einer Blindzählung sehen Sie die Differenzen nach dem Abschluss.</p>{:else if countDifferences.length}<strong>Diese Differenzen werden gebucht</strong><ul class="goods-open mt" aria-label="Differenzen">{#each countDifferences as line}<li><span>{line.name}</span><strong>{line.difference}</strong></li>{/each}</ul>{:else}<p>Alle Mengen stimmen mit dem Bestand überein. Es wird nichts gebucht.</p>{/if}</div>{/if}{#if fetchOptions && !fetchedOptions}{#if optionsError}<div class="notice error mb" role="alert"><Icon name="alert" /><div>{optionsError}<div class="inline-actions mt"><button type="button" class="btn small" onclick={loadOptions}>Erneut laden</button></div></div></div>{:else}<p class="field-help mb" role="status">Optionen des Angebots werden geladen …</p>{/if}{/if}{#if quoteOptions.length}<fieldset class="mb" style="border:0;padding:0;margin-inline:0">
            <legend><strong>Vom Kunden beauftragte Optionen</strong></legend>
            <p class="field-help">
              Nur angekreuzte Optionen werden in den Auftrag übernommen. Ohne Auswahl gilt das Angebot ohne Optionen als angenommen.
            </p>
            {#each quoteOptions as option}<label class="check-field"
                ><input type="checkbox" value={Number(option.position)} bind:group={selectedOptions} /><span
                  >{option.description}, {currencyAmount(optionNet(option), records[0]?.currency || data.settings?.currency || "EUR")} netto</span
                ></label
              >{/each}
          </fieldset>{/if}
        <div class="field-grid">
          {#snippet input(field: Field)}<FieldInput
              {field}
              bind:value={payload[field.key]}
              lookups={actionLookups}
              error={fieldErrors[field.key]}
              prefix="action"
              helpText={goodsReceipt ? goodsHelp[field.key] : stockHelp(field.key)}
              source={records.length === 1 ? records[0] : undefined}
              referenceParentId={field.key === "source_movement_id" && records.length === 1
                ? records[0].id
                : goodsReceipt && field.reference === "stock"
                ? records[0]?.id
                : field.reference === "purchase-order-lines"
                ? data.module?.slug === "purchase-orders"
                  ? records[0]?.id
                  : payload.purchase_order_id || records[0]?.purchase_order_id
                : action.name === "billing.payment.allocate" && field.key === "target_id"
                  ? records[0]?.party_id
                  : undefined}
              referenceKind={field.key === "warranty_rule_version_id"
                ? "warranty"
                : undefined}
              referenceAsOf={field.key === "warranty_rule_version_id"
                ? records[0]?.acceptance_date
                : undefined}
              mappingKind={action.name === "finance.bank.import.stage"
                ? "bank"
                : undefined}
            />{/snippet}{#each fields.filter((field) => !conversionKeys.includes(field.key)) as field}{#if goodsReceipt && field.key === "source_document_id" && records.length === 1 && permitted(data, "documents.upload")}<GoodsPhoto order={records[0]} bind:uploading={photoUploading} onready={(page) => { goodsDocuments = [...goodsDocuments, page]; payload.source_document_id ||= page.id; }} />{/if}{#if !(goodsReceipt && field.key === "source_document_id") || goodsLookups.documents?.length || !permitted(data, "documents.upload")}{@render input(field)}{/if}{#if goodsReceipt && field.key === "stock_item_id" && newItemHref}<p class="field-help new-item"><a class="text-link" href={newItemHref}>Neue Platte oder neuen Artikel im Lager anlegen</a></p>{/if}{/each}{#if goodsReceipt}<details class="field full conversion" bind:open={conversionOpen}><summary>In einer anderen Einheit bestellt</summary><p class="field-help">Nur nötig, wenn zum Beispiel m² bestellt sind und Platten eingelagert werden. Die Menge wird mit den Maßen des Bestandsartikels abgeglichen; der geprüfte Lieferschein gehört dann dazu.</p><div class="field-grid mt">{#each fields.filter((field) => conversionKeys.includes(field.key)) as field}{@render input(field)}{/each}</div></details>{/if}{#if action.requiresReason}<div class="field full">
              <label for="action-reason">Begründung *</label><textarea
                id="action-reason"
                bind:value={reason}
                required
                minlength={action.name.startsWith("reports.") ||
                [
                  "workforce.leave.cancel",
                  "purchasing.invoice.allocate",
                  "catalog.sales_price.approve",
                  "catalog.sales_price.revise",
                  "billing.recipient_profile.approve",
                  "finance.tax_decision.approve",
                ].includes(action.name)
                  ? 10
                  : 5}></textarea>
            </div>{/if}{#if requiresReauth && !leaveBlocked}<div class="field full">
              <label for="action-password"
                >Eigenes Passwort zur Bestätigung *</label
              ><input
                id="action-password"
                type="password"
                autocomplete="current-password"
                bind:value={password}
                required
              />
            </div>{/if}
        </div>
        {#if action.confirmation && !leaveBlocked}<label class="check-field mt"
            ><input type="checkbox" bind:checked={confirmed} required /><span
              >{records.length === 1 ? "Ich habe den angezeigten Stand geprüft." : `Ich habe alle ${records.length} Einträge geprüft.`}</span
            ></label
          >{/if}
      </div>
      <footer class="modal-footer">
        <button type="button" class="btn" onclick={onclose} disabled={busy}
          >Abbrechen</button
        ><button
          class="btn primary"
          type="submit"
          disabled={busy || photoUploading || leaveBlocked || (fetchOptions && !fetchedOptions) || !!(action.confirmation && !confirmed)}
          >{busy ? "Wird ausgeführt …" : action.prefill ? "Speichern" : action.label}<Icon
            name={busy ? "refresh" : "arrow"}
            size={16}
            class={busy ? "spin" : ""}
          /></button
        >
      </footer>
    </form>
  </div>
</div>

<style>
  .goods-open { list-style: none; margin: 0 0 18px; padding: 0; border-block: 1px solid var(--line); }
  .goods-open li { display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 10px 0; font-size: var(--type-note); }
  .goods-open li + li { border-top: 1px solid var(--line); }
  .goods-open strong { font-weight: 600; font-variant-numeric: tabular-nums; }
  .conversion summary { min-height: 44px; display: flex; align-items: center; color: var(--forest); font-weight: 600; cursor: pointer; }
  .conversion > .field-help { margin-top: 0; }
</style>
