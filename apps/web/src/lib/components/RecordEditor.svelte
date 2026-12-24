<script lang="ts">
 import QuickCustomer from './QuickCustomer.svelte';
 import InlineOriginal from './InlineOriginal.svelte';
  import {
    searchableSelect,
    visibleFieldControl,
  } from "#lib/client/searchable-select.ts";
  import { page } from "$app/state";
  import DraftReview from "./DraftReview.svelte";
  import DocumentTotals from "./DocumentTotals.svelte";
  import DocumentSheet from "./record/DocumentSheet.svelte";
  import FormOutline, { type OutlineItem } from "./record/FormOutline.svelte";
  import { enteredWord, problemPlace, sectionState } from "#lib/client/form-summary.ts";
  import { assistantDraftModules } from "@schubert/contracts";
  import { dec, statutoryHolidays } from "@schubert/domain";
  import { formSections } from "#lib/client/form-sections.ts";
  import { createContext } from "#lib/client/create-context.ts";
  import { focusTrap } from "#lib/client/focus-trap.ts";
  import { lineNet } from "#lib/client/sales-line.ts";
  import { currencyAmount } from "#lib/client/finance.ts";
  import { onMount, onDestroy, tick, untrack } from "svelte";
  import { refreshAll, beforeNavigate, goto, preloadData } from "$app/navigation";
  import {
    canonicalNumber,
    formatNumberInput,
    lineNumberKinds,
    lineNumberProblem,
    lineProblems,
    parseNumberInput,
    payloadNumber,
    weekdaysBetween,
    type LineNumberKey,
  } from "#lib/client/number-input.ts";
  import {advancedInvoiceKeys,
    command,
    RequestError,
    permitted,
    display,
  } from "#lib/client/api.ts";
  import type { AppData, Row } from "#lib/client/types.ts";
  import { takePlanChanges, type PlanChanges } from "#lib/client/plan-changes.ts";
  import {
    deliveryLinePayload,
    deliveryLineProblem,
  } from "#lib/client/delivery-lines.ts";
  import DeliveryLines from "./DeliveryLines.svelte";
  import ReferencePicker from "./ReferencePicker.svelte";
  import SalesPricePicker from "./SalesPricePicker.svelte";
  import FieldInput from "./FieldInput.svelte";
  import Icon from "./Icon.svelte";
  import { showSavedToast } from "#lib/client/saved-toast.ts";
  let {
    data,
    record = null,
    initialValues = {},
    planChanges = null,
    startAt = "",
    returnTo,
    onclose,
    onsaved,
  }: {
    data: AppData;
    record?: Row | null;
    initialValues?: Row;
    /** Takes the current plan over into the open form, where a draft saves itself as with any other edit. */
    planChanges?: PlanChanges | null;
    /** The field a person tapped to fill in; the form opens right there. */
    startAt?: string;
    /** Where the work goes on after creating, for example the delivery the new slab belongs to. */
    returnTo?: (id: string) => string;
    onclose: () => void;
    onsaved?: (result: any) => void;
  } = $props();
  let values: Row = $state({});
  let addedChoices:Record<string,{id:string;name:string}[]>=$state({});
  const editorLookups=$derived.by(()=>Object.fromEntries([...new Set([...Object.keys(data.lookups),...Object.keys(addedChoices)])].map(key=>[key,[...new Map([...(data.lookups[key]??[]),...(addedChoices[key]??[])].map(choice=>[choice.id,choice])).values()]])));
  let lines: Row[] = $state([]);
  let busy = $state(false);
  let error = $state("");
  let fieldErrors: Record<string, string> = $state({});
  function lineFieldError(index:number,key:string){return fieldErrors[`lines.${index}.${key}`]||'';}
  function removeLine(index:number){
    lines=lines.filter((_,i)=>i!==index);
    fieldErrors=Object.fromEntries(Object.entries(fieldErrors).flatMap(([key,value])=>{const match=key.match(/^lines\.(\d+)\.(.+)$/);if(!match)return [[key,value]];const old=Number(match[1]);return old===index?[]:[[`lines.${old>index?old-1:old}.${match[2]}`,value]];}));
    if(!Object.keys(fieldErrors).length)error='';
  }
  let form: HTMLFormElement;
  let activeSection = $state('0');
  function trackSections(node: HTMLElement) {
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const top = Math.max(0, node.getBoundingClientRect().top) + 80;
        const sections = [...node.querySelectorAll<HTMLElement>('[data-editor-section],[data-editor-lines]')]
          .filter(section => section.getBoundingClientRect().height > 0);
        const current = sections.filter(section => section.getBoundingClientRect().top <= top).at(-1) ?? sections[0];
        if (current) activeSection = current.dataset.editorSection ?? 'lines';
      });
    };
    // On low screens the whole dialog scrolls instead of its body; capturing hears both.
    const dialog = node.closest<HTMLElement>('.modal') ?? node;
    dialog.addEventListener('scroll', refresh, { passive: true, capture: true });
    refresh();
    return { destroy() { cancelAnimationFrame(frame); dialog.removeEventListener('scroll', refresh, { capture: true }); } };
  }
  let initialized = $state(false);
  let localVersion: number | undefined = $state();
  let savedFingerprint = $state("");
  let autosavePaused = $state(false);
  // A server-confirmed save in this dialog; closing then shows the save receipt.
  let savedInSession = false;
  let saveLabel = $state("");
  let previousInputs: { input: Row; lineRevisionId?: string }[] = $state([]);
  let lastSavedInput: Row = {};
  let debounce: ReturnType<typeof setTimeout>;
  let closingSave = $state(false);
  let discardRequested = $state(false);
  let discardPanel = $state<HTMLElement>();
  let pendingNavigation: string | null = null;
  let leaving = false;
  const isDelivery = $derived(data.module?.slug === "deliveries");
  const frozenOrder = $derived(
    data.module?.slug === "orders" && !!record?.quote_version_id,
  );
  // Own leave requests: the command always uses the signed-in employee.
  const ownLeaveOnly = $derived(
    data.module?.slug === "leave" &&
      ["Employee", "Workshop"].includes(data.context?.role || ""),
  );
  type EditorSection = ReturnType<typeof formSections>[number];
  const advancedInvoiceTitle = "Erweitert (Steuerberatung / E-Rechnung)";
  /** Tax-advisor and e-invoice details stay in one closed disclosure unless the invoice type needs them. */
  function arrangeInvoiceSections(base: EditorSection[]): EditorSection[] {
    const kind = String(values.kind || "");
    const promoted = new Set([
      ...(kind === "final" ? ["settlement_rule_version_id"] : []),
      ...(["correction", "credit"].includes(kind) ? ["corrects_invoice_id"] : []),
    ]);
    const all = base.flatMap((section) => section.fields);
    const advanced = advancedInvoiceKeys
      .filter((key) => !promoted.has(key))
      .flatMap((key) => all.filter((field) => field.key === key));
    const moved = new Set(advanced.map((field) => field.key));
    const settlement = all.filter(
      (field) => promoted.has(field.key) && field.key === "settlement_rule_version_id",
    );
    for (const field of settlement) moved.add(field.key);
    const arranged = base
      .map((section, index) => ({
        ...section,
        fields: [
          ...section.fields.filter((field) => !moved.has(field.key)),
          ...(index === 0 ? settlement : []),
        ],
      }))
      .filter((section) => section.fields.length);
    if (!advanced.length) return arranged;
    const disclosure: EditorSection = {
      title: advancedInvoiceTitle,
      description:
        "Nur bei Bedarf, meist nach Rücksprache mit der Steuerberatung. Ohne Angaben gelten die aktuell freigegebene Rechnungsregel und der Kundentyp. Für öffentliche Auftraggeber (XRechnung) hier das Empfängerprofil wählen.",
      keys: advanced.map((field) => field.key),
      fields: advanced,
      optional: true,
    };
    const notes = arranged.findIndex((section) => section.optional);
    return notes < 0
      ? [...arranged, disclosure]
      : [...arranged.slice(0, notes), disclosure, ...arranged.slice(notes)];
  }
  const sections = $derived.by(() => {
    const base = formSections(
      data.module?.slug || "",
      (data.module?.fields || []).filter(
        (field) =>
          !(data.module?.slug === "orders" && field.key === "budget_net") &&
          !(frozenOrder && ["currency", "customer_id"].includes(field.key)) &&
          !(ownLeaveOnly && field.key === "employee_id"),
      ),
    );
    // Beside positions every part needs a name of its own, also the first one.
    if (hasLines && base[0] && !base[0].title) base[0] = { ...base[0], title: data.module?.singular || "Angaben" };
    return data.module?.slug === "invoices" ? arrangeInvoiceSections(base) : base;
  });
  // Disclosures open for values and errors but never close while the person clears a value.
  function openWhen(node: HTMLDetailsElement, open: boolean) {
    if (open) node.open = true;
    return {
      update(next: boolean) {
        if (next) node.open = true;
      },
    };
  }
  function sectionOpen(section: EditorSection) {
    return section.fields.some(
      (field) =>
        !!fieldErrors[field.key] ||
        (!!values[field.key] &&
          !(
            ["quotes", "invoices"].includes(data.module?.slug || "") &&
            field.key === "currency" &&
            values.currency === (data.settings?.currency || "EUR")
          )),
    );
  }
  const quoteHelp: Record<string, string> = {
    order_id:
      "Optional mit einem bestehenden Auftrag dieses Kunden verbinden. Für ein neues Vorhaben leer lassen.",
    service_date:
      "Nur einen bereits vereinbarten Leistungstermin eintragen. Ist er noch offen, lassen Sie das Feld leer.",
    due_date:
      "Nur einen bereits vereinbarten Zahlungstermin eintragen. Für den ersten Entwurf kann er offen bleiben.",
    valid_until:
      "Für „Zur Prüfung“ erforderlich. Vorgeschlagen sind 30 Tage ab heute; bei Bedarf anpassen.",
  };
  function editorHelp(field: import("#lib/client/types.ts").Field) {
    const slug = data.module?.slug;
    if (slug === "quotes") return quoteHelp[field.key];
    if (slug === "invoices" && field.key === "rule_version_id")
      return "Meist leer lassen. Ohne Auswahl verwendet die Prüfung automatisch die aktuell freigegebene Rechnungsregel.";
    if (slug === "invoices" && field.key === "tax_category")
      return "Für normale Rechnungen mit 19 % oder 7 % leer lassen. Einen besonderen Steuerfall wie Reverse Charge nur nach Rücksprache mit der Steuerberatung wählen.";
    if (slug === "inventory" && field.key === "location_id") return "Ohne Auswahl wird das ganze Lager gezählt.";
    if (slug === "inventory" && field.key === "blind") return "Wer zählt, sieht den erwarteten Bestand nicht.";
    if (slug === "leave" && field.key === "days")
      return "Vorgeschlagen aus den Tagen Montag bis Freitag im Zeitraum. Feiertage ggf. abziehen. Einen halben Urlaubstag als eigenen eintägigen Antrag mit 0,5 Tagen erfassen.";
    return undefined;
  }
  /** Default VAT for new selling positions; a small business keeps the rate as a conscious entry. */
  const defaultTaxRate = $derived(
    data.settings?.tax_profile === "small_business" ? "" : "19",
  );
  function berlinDate(offsetDays = 0) {
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Berlin",
    }).format(new Date());
    const date = new Date(today + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + offsetDays);
    return date.toISOString().slice(0, 10);
  }
  const missingRequired = $derived(
    sections
      .flatMap((section) => section.fields)
      .filter(
        (field) =>
          field.required &&
          !(
            field.key === "settlement_rule_version_id" &&
            values.kind !== "final"
          ) &&
          (values[field.key] === undefined ||
            values[field.key] === null ||
            String(values[field.key]).trim() === ""),
      ),
  );
  function jumpToSection(index: number) {
    const node = form?.querySelector<HTMLElement>(
      `[data-editor-section="${index}"]`,
    );
    if (!node) return;
    if (node instanceof HTMLDetailsElement) node.open = true;
    node.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
    visibleFieldControl(
      node.querySelector<HTMLElement>("input,select,textarea"),
    )?.focus({ preventScroll: true });
  }
  function jumpToLines() {
    const node = form?.querySelector<HTMLElement>("[data-editor-lines]");
    if (!node) return;
    node.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
    (
      visibleFieldControl(
        node.querySelector<HTMLElement>("textarea,input,select"),
      ) ?? node.querySelector<HTMLButtonElement>("button")
    )?.focus({ preventScroll: true });
  }
  function focusMissing() {
    const field = missingRequired[0];
    if (!field) return;
    const input = document.getElementById("field-" + field.key);
    revealField(input);
    visibleFieldControl(input)?.focus();
  }
  function revealField(element: HTMLElement | null) {
    const section = element?.closest("details");
    if (section) section.open = true;
  }
  const hasLines = $derived(
    [
      "quotes",
      "invoices",
      "purchase-orders",
      "supplier-invoices",
      "change-orders",
      "deliveries",
      "orders",
    ].includes(data.module?.slug || ""),
  );
  /** Positions are the core of a document: they follow the basic details, before anything optional. */
  const leadingSections = $derived(hasLines ? sections.findLastIndex((section) => !section.optional) + 1 : sections.length);
  const buying = $derived(data.module?.slug === "purchase-orders");
  /** A chosen product names an empty line; typed text always stays. */
  function adoptProduct(line: Row, choice?: { name: string; unit?: string }) {
    if (!choice || String(line.description ?? "").trim()) return;
    line.description = choice.name;
    if (choice.unit) line.unit = choice.unit;
  }
  const selling = $derived(
    ["quotes", "invoices", "change-orders", "orders"].includes(
      data.module?.slug || "",
    ),
  );
  /** Names of what was chosen by searching; the form itself only keeps the identity. */
  let chosenNames: Record<string, string> = $state({});
  function rememberChoice(event: Event) {
    const select = event.target as HTMLSelectElement;
    if (select.tagName !== "SELECT" || !select.id.startsWith("field-")) return;
    chosenNames[select.id.slice(6)] = select.value ? (select.selectedOptions[0]?.textContent?.trim() ?? "") : "";
  }
  type FormField = import("#lib/client/types.ts").Field;
  function referenceName(field: FormField) {
    const value = values[field.key];
    if (!value) return "";
    const known = editorLookups[field.reference || field.key.replace(/_id$/, "")]?.find((item) => item.id === value)?.name;
    if (known || chosenNames[field.key]) return known || chosenNames[field.key]!;
    const shown = record && record[field.key] === value ? String(display(value, field.key, data)) : "";
    return shown === value ? "" : shown;
  }
  const missingKeys = $derived(new Set(missingRequired.map((field) => field.key)));
  /** An untouched form does not begin with a reproach: a part only names its gaps once a field was left empty, or after „Speichern“. */
  let left = $state<string[]>([]), attempted = $state(false);
  const headed = $derived(sections.filter((section) => section.title).length);
  /** Longer forms get the whole page: their parts on the left, the emerging document on the right. Short ones slide in from the side. */
  const paged = $derived(headed > 1 || hasLines);
  const outline = $derived.by((): OutlineItem[] => {
    const parts = sections.flatMap((section, index) => {
      if (!section.title) return [];
      const state = sectionState(section.fields, values, missingKeys, referenceName);
      const missing = section.fields.filter((field) => missingKeys.has(field.key) && (attempted || left.includes(field.key))).length;
      return [{ key: String(index), title: section.title, mark: state.mark === "missing" && !missing ? "empty" : state.mark, words: state.words, missing, index }];
    });
    if (!hasLines) return parts;
    const items = lines.filter((line) => (line.line_type ?? "item") === "item").length;
    const positions: OutlineItem = {
      key: "lines", title: "Positionen", mark: items ? "filled" : "empty",
      words: items ? (items === 1 ? "Eine Position" : `${items} Positionen`) : "",
    };
    return [...parts.filter((part) => part.index < leadingSections), positions, ...parts.filter((part) => part.index >= leadingSections)];
  });
  /** Documents this company writes itself. What a supplier sends, or what only counts goods, has no sheet of its own. */
  const sheetKind = $derived(isDelivery ? "" : ({
    quotes: "Angebot", orders: "Auftrag", "purchase-orders": "Bestellung", "change-orders": "Nachtrag",
    invoices: ({ advance: "Abschlagsrechnung", final: "Schlussrechnung", credit: "Gutschrift", correction: "Rechnungskorrektur" } as Record<string, string>)[values.kind] ?? "Rechnung",
  } as Record<string, string>)[data.module?.slug || ""] ?? "");
  const sheetDates = $derived.by(() => {
    const fields = data.module?.fields || [];
    const wanted: Record<string, [string, string][]> = {
      quotes: [["valid_until", "Gültig bis"]],
      invoices: [["invoice_date", "Datum"], ["service_date", "Leistung"], ["due_date", "Zahlbar bis"]],
      orders: [["due_date", "Fertig bis"]],
      "purchase-orders": [["due_date", "Lieferung bis"], ["expected_on", "Lieferung bis"], ["delivery_date", "Lieferung bis"]],
    };
    return (wanted[data.module?.slug || ""] ?? []).flatMap(([key, label]) => {
      const field = fields.find((item) => item.key === key);
      return field ? [{ key, label, value: enteredWord(field, values[key]) }] : [];
    });
  });
  const recipientField = $derived((data.module?.fields || []).find((field) => ["customer_id", "supplier_id"].includes(field.key)));
  /** On narrow screens the document takes the place of the form for a moment. */
  let viewing = $state(false);
  let cursorAt = $state("");
  function followCursor(event: FocusEvent) {
    const id = (event.target as HTMLElement).id ?? "";
    const line = id.match(/^line-[a-z]+-(\d+)/);
    cursorAt = line ? `line-${line[1]}` : id.startsWith("field-") ? id.slice(6).replace(/-.*$/, "") : cursorAt;
  }
  /** Everything that has to be looked at once more, each one a way to its field. */
  const problems = $derived(Object.entries(fieldErrors).map(([key, message]) => ({ key, message, place: problemPlace(key, data.module?.fields || []) })));
  const lineControls: Record<string, string> = { unit_price: "price", tax_rate: "tax", discount_percent: "discount", cost_unit: "cost", line_type: "type" };
  function focusProblem(key: string) {
    const line = key.match(/^lines\.(\d+)\.(.+)$/);
    const control = document.getElementById(line ? `line-${lineControls[line[2]!] ?? line[2]}-${line[1]}` : "field-" + key);
    revealField(control);
    visibleFieldControl(control)?.focus();
  }
  const contextReferences = $derived(
    !record
      ? (data.module?.fields || [])
          .filter((field) => field.type === "reference" && values[field.key])
          .flatMap((field) => {
            const selected = (data.lookups[field.reference || ""] || []).find(
              (item) => item.id === values[field.key],
            );
            return selected
              ? [{ label: field.label, name: selected.name }]
              : [];
          })
      : [],
  );
  function applyPrice(line: Row, price: Row) {
    line.price_version_id = price.id;
    line.unit = price.unit;
    line.unit_price = decimalInput(
      dec(price.amount).div(price.basis_quantity).toFixed(6),
    );
    line.tax_rate = decimalInput(price.tax_rate);
  }
  const autosave = $derived(
    !!record &&
      ["draft", "new"].includes(record.status) &&
      ["quotes", "invoices", "orders", "purchase-orders", "inquiries"].includes(
        data.module?.slug || "",
      ),
  );
  function dateInput(value: unknown) {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))
      return value;
    const parsed = new Date(value as string);
    return Number.isFinite(parsed.getTime())
      ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
          parsed,
        )
      : "";
  }
  function localDateTime(value: string) {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  }
  function cloneInputs<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
  }
  function decimalInput(value: unknown) {
    return String(value ?? "")
      .replace(/(\.\d*?)0+$/, "$1")
      .replace(/\.$/, "")
      .replace(".", ",");
  }
  function payload() {
    const result = Object.fromEntries(
      Object.entries(values).filter(
        ([key, value]) =>
          value !== "" ||
          !!record ||
          !!data.module?.fields.find((f) => f.key === key)?.required,
      ),
    );
    for (const field of data.module?.fields || []) {
      if (field.type === "datetime-local" && result[field.key])
        result[field.key] = new Date(String(result[field.key])).toISOString();
      // German entry ("2.400,00", "2,5") becomes the canonical decimal string.
      if (
        (field.type === "money" || field.type === "number") &&
        typeof result[field.key] === "string" &&
        result[field.key].trim()
      )
        result[field.key] =
          canonicalNumber(result[field.key], numberKind(field)) ??
          result[field.key];
    }
    if (frozenOrder)
      for (const key of ["customer_id", "currency", "budget_net"])
        delete result[key];
    const source = !record && data.module?.slug === "quotes" ? data.summary?.createSource : null;
    if (source?.kind === "planning") result.planning_project_id = source.project_id;
    else if (source?.id) result.inquiry_id = source.id;
    if (isDelivery) result.lines = deliveryLinePayload(lines);
    else if (hasLines && lines.length && !frozenOrder)
      result.lines = lines.map((l) => {
        // Hidden values of headings, texts and subtotals never block saving.
        const item = (l.line_type ?? "item") === "item";
        const number = (key: LineNumberKey, value: unknown, fallback: string) =>
          item
            ? payloadNumber(value, lineNumberKinds[key], fallback)
            : (canonicalNumber(value, lineNumberKinds[key]) ?? "0");
        return {
        ...(l.id ? { id: l.id } : {}),
        description: l.description,
        quantity: number("quantity", l.quantity ?? "0", ""),
        unit: l.unit || "piece",
        unit_price: number("unit_price", l.unit_price, "0"),
        tax_rate: number("tax_rate", l.tax_rate, "0"),
        discount_percent: number("discount_percent", l.discount_percent, "0"),
        line_type: l.line_type,
        optional: !!l.optional,
        selected: !!l.selected,
        ...(l.product_id ? { product_id: l.product_id } : {}),
        ...(l.price_version_id ? { price_version_id: l.price_version_id } : {}),
        ...(permitted(data, "finance") && l.cost_unit !== undefined
          ? {
              cost_unit:
                l.cost_unit === null || String(l.cost_unit).trim() === ""
                  ? null
                  : payloadNumber(l.cost_unit, "money", ""),
            }
          : {}),
        ...(l.tax_category ? { tax_category: l.tax_category } : {}),
        ...(l.tax_exemption_reason
          ? { tax_exemption_reason: l.tax_exemption_reason }
          : {}),
      };
      });
    return result;
  }
  function numberKind(field: { type: string }) {
    return field.type === "money" ? ("money" as const) : ("decimal" as const);
  }
  /** Numeric problems the editor can explain before sending anything. */
  function inputProblems() {
    const problems: { key: string; message: string; summary: string }[] = [];
    for (const section of sections)
      for (const field of section.fields) {
        if (field.type !== "money" && field.type !== "number") continue;
        const value = String(values[field.key] ?? "").trim();
        if (value && !parseNumberInput(value, numberKind(field)).ok)
          problems.push({
            key: field.key,
            message: headerNumberMessage(field),
            summary: `${field.label} prüfen`,
          });
      }
    if (hasLines && !isDelivery && !frozenOrder)
      for (const problem of lineProblems(
        lines,
        permitted(data, "finance")
          ? undefined
          : ["quantity", "unit_price", "tax_rate", "discount_percent"],
      ))
        problems.push({
          key: `lines.${problem.index}.${problem.key}`,
          message: problem.message,
          summary: problem.summary,
        });
    return problems;
  }
  function headerNumberMessage(field: { type: string }) {
    return field.type === "money"
      ? "Einen eindeutigen Betrag eingeben, zum Beispiel 2.400,00 oder 2400,50."
      : "Eine eindeutige Zahl eingeben, zum Beispiel 12,5.";
  }
  // Inline messages from blur checks; server messages stay until the person edits the field.
  let clientErrorKeys = new Set<string>();
  function setClientError(key: string, message: string) {
    if (message) {
      clientErrorKeys.add(key);
      if (fieldErrors[key] !== message)
        fieldErrors = { ...fieldErrors, [key]: message };
    } else if (clientErrorKeys.has(key) && fieldErrors[key]) {
      clientErrorKeys.delete(key);
      const next = { ...fieldErrors };
      delete next[key];
      fieldErrors = next;
    }
  }
  const lineInputKeys: Record<string, LineNumberKey> = {
    quantity: "quantity",
    price: "unit_price",
    tax: "tax_rate",
    discount: "discount_percent",
    cost: "cost_unit",
  };
  function validateOnBlur(event: FocusEvent) {
    const target = event.target as HTMLElement | null;
    const id = target?.id || "";
    // A chooser consists of several elements; the field is only left once the focus leaves all of them.
    const place = target?.closest(".field, .check-field");
    if (place && !place.contains(event.relatedTarget as Node | null)) {
      const key = data.module?.fields.find((item) => item.required && place.querySelector("#field-" + item.key))?.key;
      if (key && !left.includes(key)) left = [...left, key];
    }
    const line = id.match(/^line-(quantity|price|tax|discount|cost)-(\d+)$/);
    if (line) {
      const index = Number(line[2]),
        key = lineInputKeys[line[1]],
        current = lines[index];
      if (!current) return;
      // An empty required value is reported by the form itself when saving.
      setClientError(
        `lines.${index}.${key}`,
        String(current[key] ?? "").trim() ? lineNumberProblem(current, key) : "",
      );
      return;
    }
    const field = data.module?.fields.find((item) => "field-" + item.key === id);
    if (field && (field.type === "money" || field.type === "number")) {
      const value = String(values[field.key] ?? "").trim();
      setClientError(
        field.key,
        value && !parseNumberInput(value, numberKind(field)).ok
          ? headerNumberMessage(field)
          : "",
      );
    }
  }
  /** "1.000" as a quantity means 1; say so instead of silently guessing. */
  function quantityHint(value: unknown) {
    const parsed = parseNumberInput(value, "decimal");
    return parsed.ok && parsed.ambiguous
      ? `Verstanden als ${formatNumberInput(parsed.value)}. Tausender bitte ohne Punkt eingeben, zum Beispiel 1000.`
      : "";
  }
  async function focusFirstInvalid() {
    await tick();
    const invalid = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    revealField(invalid || null);
    await tick();
    if (invalid) {
      const visible = visibleFieldControl(invalid);
      visible?.focus();
      visible?.scrollIntoView({ block: "nearest" });
    } else
      form?.querySelector(".notice.error")?.scrollIntoView({ block: "nearest" });
  }
  onMount(() => {
    values = Object.fromEntries(
      (data.module?.fields || []).map((f) => [
        f.key,
        f.type === "datetime-local" && record?.[f.key]
          ? localDateTime(record[f.key])
          : record?.[f.key] !== undefined && record?.[f.key] !== null
            ? f.type === "date"
              ? dateInput(record[f.key])
              : ["number", "money"].includes(f.type)
                ? decimalInput(record[f.key])
                : record[f.key]
            : f.type === "checkbox"
              ? f.key === "active"
              : "",
      ]),
    );
    lines = (record?.lines || data.related?.lines || []).map((line: Row) => ({
      ...line,
      client_key: crypto.randomUUID(),
      quantity: decimalInput(line.quantity),
      unit_price: decimalInput(line.unit_price),
      tax_rate: decimalInput(line.tax_rate),
      discount_percent: decimalInput(line.discount_percent),
      ...(line.cost_unit !== undefined && line.cost_unit !== null
        ? { cost_unit: decimalInput(line.cost_unit) }
        : {}),
    }));
    if (!record) {
      lines = [];
      const has = (key: string) =>
        !!data.module?.fields.some((field) => field.key === key);
      if (has("currency")) values.currency = data.settings?.currency || "EUR";
      const proposed = new URLSearchParams(page.url.search);
      if (data.module?.slug === "datev") {
        if (proposed.has("from"))
          proposed.set("starts_on", proposed.get("from")!);
        if (proposed.has("to")) proposed.set("ends_on", proposed.get("to")!);
      }
      Object.assign(
        values,
        createContext(
          data.module?.fields || [],
          data.lookups,
          proposed,
          initialValues,
        ),
      );
      const plan = data.module?.slug === "quotes" && data.summary?.createSource?.kind === "planning" ? (data.summary.createSource.lines as Row[]) : [];
      lines = plan.map((line) => ({
        client_key: crypto.randomUUID(),
        description: line.description,
        quantity: decimalInput(line.quantity),
        unit: line.unit,
        unit_price: line.unit_price ? decimalInput(line.unit_price) : "",
        tax_rate: line.tax_rate ? decimalInput(line.tax_rate) : defaultTaxRate,
        discount_percent: "0",
        line_type: "item",
        optional: false,
        selected: true,
        ...(line.product_id ? { product_id: line.product_id } : {}),
        ...(line.price_version_id ? { price_version_id: line.price_version_id } : {}),
      }));
      // Editable proposals for a new record; nothing is saved without "Speichern".
      if (data.module?.slug === "quotes" && has("valid_until") && !values.valid_until)
        values.valid_until = berlinDate(30);
      if (data.module?.slug === "invoices" && has("kind") && !values.kind)
        values.kind = "normal";
      if (data.module?.slug === "payments" && has("direction") && !values.direction)
        values.direction = "incoming";
      if (data.module?.slug === "customers" && has("country") && !values.country)
        values.country = "DE";
      if (data.module?.slug === "inventory") {
        values.count_date ||= berlinDate();
        values.name ||= `Inventur ${berlinDate().split("-").reverse().join(".")}`;
      }
      if (data.module?.slug === "leave" && has("kind") && !values.kind)
        values.kind = "vacation";
    }
    leaveRange = `${values.starts_on || ""}|${values.ends_on || ""}`;
    leaveDaysManual = !!record && !!String(values.days ?? "").trim();
    localVersion = record?.version;
    lastSavedInput = cloneInputs(payload());
    if (record && planChanges) {
      const taken = takePlanChanges(lines, planChanges, defaultTaxRate);
      lines = taken.lines;
      values.notes = taken.notes(String(values.notes ?? ""));
    }
    savedFingerprint = JSON.stringify(lastSavedInput);
    initialized = true;
    if (startAt) void tick().then(() => {
      const field = document.getElementById("field-" + startAt);
      revealField(field);
      // The dialog itself puts the focus: on an explicit first field before any other, on touch devices too.
      visibleFieldControl(field)?.setAttribute("autofocus", "");
    });
    else visibleFieldControl(
      form?.querySelector<HTMLElement>("input,select,textarea"),
    )?.focus();
    if (
      !record &&
      data.module?.slug === "invoices" &&
      values.order_id &&
      !lines.length
    )
      void prefillFromOrder(String(values.order_id), true);
  });
  // Leave: propose Mon–Fri days for the chosen range until the person types their own value.
  let leaveRange = "";
  let leaveDaysManual = false;
  $effect(() => {
    if (data.module?.slug !== "leave" || !initialized) return;
    const range = `${values.starts_on || ""}|${values.ends_on || ""}`;
    if (range === leaveRange) return;
    leaveRange = range;
    if (leaveDaysManual) return;
    const count = weekdaysBetween(values.starts_on, values.ends_on);
    if (count !== null) values.days = count > 0 ? String(count) : "";
  });
  const holidayProposal = $derived(data.module?.slug === "work-calendars" ? statutoryHolidays(values.region, Number(values.year)) : null);
  // Invoice from an order: copy title and positions from the order as an editable proposal.
  let orderPrefill: {
    number: string;
    href: string;
    count: number;
    changes: Row[];
    billed: Row[];
  } | null = $state(null);
  let orderPrefillBusy = $state(false);
  let orderPrefillError = $state("");
  async function prefillFromOrder(orderId: string, automatic = false) {
    if (orderPrefillBusy || !/^[0-9a-f-]{36}$/i.test(orderId)) return;
    orderPrefillBusy = true;
    orderPrefillError = "";
    const before = JSON.stringify(payload());
    try {
      // Billing reads the agreed positions through the invoice workspace, also without access to the order page.
      const result = await preloadData(`/invoices?source=order&order_id=${encodeURIComponent(orderId)}`);
      const page = result.type === "loaded" ? result.data : null;
      const orderSource = page?.summary?.orderSource as { order: Row; lines: Row[]; changes?: Row[]; billed?: Row[] } | undefined;
      const order = orderSource?.order ?? null;
      if (!page || !order || order.id !== orderId)
        throw new Error("Auftrag nicht lesbar");
      // The person may have chosen another order or started positions meanwhile.
      if (values.order_id !== orderId || lines.length) return;
      const untouched =
        before === savedFingerprint && JSON.stringify(payload()) === before;
      const source = orderSource?.lines ?? [];
      if (!String(values.title ?? "").trim() && order.title)
        values.title = String(order.title);
      if (typeof order.currency === "string" && /^[A-Z]{3}$/.test(order.currency))
        values.currency = order.currency;
      if (
        !values.customer_id &&
        order.customer_id &&
        editorLookups.customers?.some((item) => item.id === order.customer_id)
      )
        values.customer_id = order.customer_id;
      lines = source.map((line) => ({
        client_key: crypto.randomUUID(),
        description: String(line.description ?? ""),
        quantity: decimalInput(line.quantity),
        unit: line.unit || "piece",
        unit_price: decimalInput(line.unit_price),
        tax_rate: decimalInput(line.tax_rate),
        discount_percent: decimalInput(line.discount_percent) || "0",
        line_type: line.line_type || "item",
        optional: !!line.optional,
        selected: line.selected !== false,
        // The agreed order price is kept; a price-list binding is not carried over.
        ...(line.product_id ? { product_id: line.product_id } : {}),
        ...(line.tax_category ? { tax_category: line.tax_category } : {}),
        ...(line.tax_exemption_reason
          ? { tax_exemption_reason: line.tax_exemption_reason }
          : {}),
      }));
      orderPrefill = {
        number: String(order.number || order.title || "ohne Nummer"),
        href: "/orders/" + order.id,
        count: lines.length,
        changes: orderSource?.changes ?? [],
        billed: orderSource?.billed ?? [],
      };
      if (untouched) {
        lastSavedInput = cloneInputs(payload());
        savedFingerprint = JSON.stringify(lastSavedInput);
      }
    } catch {
      orderPrefillError = automatic
        ? "Die Positionen des Auftrags konnten nicht automatisch übernommen werden. Bitte die Leistungen selbst erfassen oder es über „Positionen aus Auftrag übernehmen“ erneut versuchen."
        : "Die Positionen des Auftrags konnten nicht geladen werden. Bitte später erneut versuchen oder die Leistungen selbst erfassen.";
    } finally {
      orderPrefillBusy = false;
    }
  }
  const moneySign = $derived((values.currency || record?.currency || "EUR") === "EUR" ? "€" : values.currency || record?.currency);
  function lineAmount(line: Row) {
    const net = lineNet(line);
    return net === null ? "–" : currencyAmount(net, values.currency || record?.currency || "EUR");
  }
  const quickCustomerModules = new Set(["inquiries", "quotes", "orders"]);
  const continuedRecords = new Set(["customers", "suppliers", "inquiries", "quotes", "orders", "work-packages", "change-orders", "deliveries", "acceptances", "defects", "invoices", "supplier-invoices", "payments", "purchase-orders", "inventory", "dunning"]);
  beforeNavigate((navigation) => {
    if (
      leaving ||
      !initialized ||
      (!busy && JSON.stringify(payload()) === savedFingerprint)
    )
      return;
    navigation.cancel();
    if (navigation.type === "leave" || busy) return;
    pendingNavigation = navigation.to?.url.href || null;
    clearTimeout(debounce);
    discardRequested = true;
    tick().then(() => discardPanel?.focus());
  });
  onDestroy(() => clearTimeout(debounce));
  $effect(() => {
    const fingerprint = JSON.stringify(payload());
    if (
      initialized &&
      autosave &&
      !busy &&
      !autosavePaused &&
      !discardRequested &&
      fingerprint !== savedFingerprint
    ) {
      saveLabel = "Wird gleich gespeichert";
      debounce = setTimeout(() => {
        if (form?.checkValidity()) persist(false);
      }, 1400);
    } else if (
      initialized &&
      autosave &&
      fingerprint === savedFingerprint &&
      untrack(() => saveLabel.startsWith("Noch nicht gespeichert"))
    )
      // A corrected value equal to the saved draft leaves nothing to save.
      saveLabel = "Gespeichert";
    return () => clearTimeout(debounce);
  });
  function addLine() {
    lines = [
      ...lines,
      {
        client_key: crypto.randomUUID(),
        description: "",
        quantity: "1",
        unit: "piece",
        unit_price: "",
        tax_rate: selling ? defaultTaxRate : "",
        discount_percent: "0",
        line_type: "item",
        optional: false,
        selected: true,
      },
    ];
  }
  function serverIdentities(result: Row, input: Row, submittedKeys: string[]) {
    const identities = new Map<number, string>(
      (result.line_identities || result.record?.line_identities || []).map(
        (item: Row) => [Number(item.position), item.id],
      ),
    );
    const saved = cloneInputs(input);
    for (const [index, key] of submittedKeys.entries()) {
      const id = identities.get(index + 1);
      if (!id) continue;
      const current = lines.find((line) => line.client_key === key);
      if (current) current.id = id;
      if (saved.lines?.[index]) saved.lines[index].id = id;
    }
    return saved;
  }
  async function persist(close: boolean) {
    if (busy || !data.module) return;
    discardRequested = false;
    if (isDelivery) {
      const problem = deliveryLineProblem(lines);
      if (problem) {
        error = problem;
        return;
      }
    }
    const problems = inputProblems();
    if (problems.length) {
      const first = problems[0];
      if (!close) {
        // Autosave never interrupts typing; the status names the value to check.
        saveLabel = `Noch nicht gespeichert: ${first.summary}`;
        return;
      }
      for (const problem of problems) setClientError(problem.key, problem.message);
      error =
        `${first.summary}: ${first.message}` +
        (problems.length > 1 ? " Weitere markierte Felder ebenfalls prüfen." : "");
      await focusFirstInvalid();
      return;
    }
    const input = payload();
    const submittedKeys = lines.map((line) => line.client_key);
    const fingerprint = JSON.stringify(input);
    if (close && record && fingerprint === savedFingerprint) {
      onclose();
      if (savedInSession) showSavedToast("Gespeichert.");
      await refreshAll().catch(() => {});
      return;
    }
    busy = true;
    closingSave = close;
    error = "";
    fieldErrors = {};
    saveLabel = "Wird gespeichert …";
    try {
      const result = await command(
        data.module.commandPrefix + "." + (record ? "update" : "create"),
        record?.id,
        input,
        localVersion ?? record?.version,
      );
      localVersion = result.version ?? result.record?.version ?? localVersion;
      if (!close)
        previousInputs = [
          ...previousInputs.slice(-9),
          {
            input: cloneInputs(lastSavedInput),
            lineRevisionId:
              result.line_undo_revision_id ||
              result.record?.line_undo_revision_id,
          },
        ];
      lastSavedInput = serverIdentities(result, input, submittedKeys);
      savedFingerprint = JSON.stringify(lastSavedInput);
      saveLabel = "Gespeichert";
      autosavePaused = false;
      savedInSession = true;
      onsaved?.(result);
      if (close) {
        const createdId = result.record?.id ?? result.id;
        const back = !record && createdId ? returnTo?.(createdId) : undefined;
        onclose();
        const number = result.number ?? result.record?.number;
        const id = result.record?.id ?? result.id;
        const href = !record && id ? `/${data.module.slug}/${id}` : undefined;
        const opens = Boolean(href && (back || continuedRecords.has(data.module.slug)));
        showSavedToast(record ? "Gespeichert." : `Gespeichert. ${data.module.singular}${number ? " " + number : ""} angelegt.`, opens ? undefined : href);
        // The work goes on in the new record; short entries stay in their list.
        if (opens && href) { leaving = true; await goto(back ?? href); }
        else await refreshAll().catch(() => {});
      }
    } catch (e) {
      error = e instanceof Error ? e.message : "Speichern fehlgeschlagen.";
      if (e instanceof RequestError) fieldErrors = e.fields;
      saveLabel = "Speichern hat nicht geklappt, Ihre Eingaben bleiben stehen";
      autosavePaused = true;
    } finally {
      busy = false;
      closingSave = false;
      if (error) await focusFirstInvalid();
    }
  }
  async function undoAutosave() {
    const previous = previousInputs.at(-1);
    if (!previous || busy || !record || !data.module) return;
    busy = true;
    closingSave = true;
    error = "";
    try {
      const input = cloneInputs(previous.input),
        knownIds = new Set(lines.map((line) => line.id).filter(Boolean));
      let restored = false;
      if (input.lines)
        input.lines = input.lines.map((line: Row) => {
          if (line.id && !knownIds.has(line.id)) {
            restored = true;
            if (!previous.lineRevisionId) {
              const { id, ...newLine } = line;
              return newLine;
            }
          }
          return line;
        });
      const result = await command(
        data.module.commandPrefix + ".update",
        record.id,
        {
          ...input,
          ...(previous.lineRevisionId
            ? { restore_line_revision_id: previous.lineRevisionId }
            : {}),
        },
        localVersion ?? record.version,
      );
      localVersion = result.version ?? localVersion;
      // Canonical saved numbers are shown in German again and parse back to the same value.
      const display = (value: unknown, kind: "money" | "decimal" | "percent") =>
        typeof value === "string" && canonicalNumber(value, "decimal") === value
          ? formatNumberInput(value, kind)
          : value;
      values = Object.fromEntries(
        (data.module.fields || []).map((field) => [
          field.key,
          field.type === "datetime-local" && input[field.key]
            ? localDateTime(input[field.key])
            : field.type === "money" || field.type === "number"
              ? (display(input[field.key], numberKind(field)) ?? "")
              : (input[field.key] ?? (field.type === "checkbox" ? false : "")),
        ]),
      );
      lines = (input.lines || []).map((line: Row) => ({
        ...line,
        client_key: crypto.randomUUID(),
        ...Object.fromEntries(
          (Object.keys(lineNumberKinds) as LineNumberKey[])
            .filter((key) => line[key] !== undefined && line[key] !== null)
            .map((key) => [key, display(line[key], lineNumberKinds[key])]),
        ),
      }));
      lastSavedInput = serverIdentities(
        result,
        input,
        lines.map((line) => line.client_key),
      );
      savedFingerprint = JSON.stringify(lastSavedInput);
      previousInputs = previousInputs.slice(0, -1);
      saveLabel = restored
        ? "Zurückgenommen. Bitte die wiederhergestellten Positionen und internen Kosten prüfen"
        : "Letzte Änderung zurückgenommen";
      autosavePaused = false;
    } catch (e) {
      error =
        e instanceof Error
          ? e.message
          : "Die Rücknahme konnte nicht gespeichert werden.";
    } finally {
      busy = false;
      closingSave = false;
    }
  }
  async function closeEditor() {
    if (busy) return;
    clearTimeout(debounce);
    const dirty = initialized && JSON.stringify(payload()) !== savedFingerprint;
    if (dirty && (!autosave || !form.checkValidity() || autosavePaused)) {
      discardRequested = true;
      await tick();
      discardPanel?.focus();
      return;
    }
    if (dirty && autosave) {
      await persist(true);
    } else {
      onclose();
      if (savedInSession) showSavedToast("Gespeichert.");
      if (autosave) await refreshAll().catch(() => {});
    }
  }
  async function discard() {
    clearTimeout(debounce);
    leaving = true;
    const destination = pendingNavigation;
    onclose();
    if (destination) await goto(destination);
    else if (autosave) await refreshAll().catch(() => {});
  }
  async function continueEditing() {
    pendingNavigation = null;
    discardRequested = false;
    await tick();
    visibleFieldControl(
      form?.querySelector<HTMLElement>(
        '[aria-invalid="true"],input,select,textarea',
      ),
    )?.focus();
  }
  function save(event: SubmitEvent) {
    event.preventDefault();
    persist(true);
  }
</script>

<div
  class="modal-backdrop"
  class:page={paged}
  class:side={!paged}
  role="presentation"
  onclick={(e) => {
    if (e.target === e.currentTarget && !busy) closeEditor();
  }}
>
  <div
    class="modal"
    class:with-sheet={!!sheetKind}
    class:viewing={!!sheetKind && viewing}
    role="dialog"
    use:focusTrap
    aria-modal="true"
    aria-labelledby="editor-title"
    tabindex="-1"
    onkeydown={(e) => {
      if (e.key === "Escape" && !busy) closeEditor();
    }}
  >
    <header class="modal-header">
      <div>
        <h2 id="editor-title">
          {data.module?.singular}
          {record ? "bearbeiten" : "anlegen"}
        </h2>
        {#if contextReferences.length}<p class="create-context">
            {contextReferences
              .map((item) => item.label + ": " + item.name)
              .join(", ")}
          </p>{:else if record?.number}<p class="create-context">{record.number}</p>{/if}
      </div>
      {#if sheetKind}<button type="button" class="btn sheet-switch" aria-pressed={viewing} onclick={() => (viewing = !viewing)}><Icon name={viewing ? "edit" : "file"} size={18} /><span>{viewing ? "Formular" : "Blatt"}<span class="more-words">{viewing ? " ausfüllen" : " ansehen"}</span></span></button>{/if}
      <button
        class="icon-button"
        aria-label="Schließen"
        disabled={busy}
        onclick={closeEditor}><Icon name="close" /></button
      >
    </header>
    {#if paged}<FormOutline items={outline} active={activeSection} onjump={(key) => { viewing = false; if (key === "lines") jumpToLines(); else jumpToSection(Number(key)); }} />{/if}
    <form
      bind:this={form!}
      onsubmit={save}
      oninput={(event) => {
        const target=event.target as HTMLElement;
        const line=target.id?.match(/^line-(description|quantity|unit|price|tax|discount|cost|type)-(\d+)$/);
        const keys:Record<string,string>={price:'unit_price',tax:'tax_rate',discount:'discount_percent',cost:'cost_unit',type:'line_type'};
        const key = line?`lines.${line[2]}.${keys[line[1]]||line[1]}`:target.id?.replace(/^field-/, "");
        if (target.id === "field-days" && data.module?.slug === "leave")
          leaveDaysManual = !!(target as HTMLInputElement).value?.trim();
        if (key && fieldErrors[key]) {
          clientErrorKeys.delete(key);
          const next = { ...fieldErrors };
          delete next[key];
          fieldErrors = next;
          if (!Object.keys(next).length) error = "";
        }
      }}
      onfocusin={followCursor}
      onfocusout={validateOnBlur}
      onchange={rememberChoice}
      oninvalidcapture={(event) => revealField(event.target as HTMLElement)}
      style="display:contents"
    >
      <div class="modal-body" use:trackSections inert={busy && closingSave}><div class="editor-column">
        {#if discardRequested}<section
            class="discard-confirmation"
            bind:this={discardPanel!}
            tabindex="-1"
            aria-labelledby="discard-title"
          >
            <h3 id="discard-title">Ungespeicherte Eingaben</h3>
            <p>
              {autosave
                ? "Die letzten Änderungen konnten noch nicht gespeichert werden. Bereits bestätigte Entwurfsstände bleiben erhalten."
                : "Diese Eingaben sind noch nicht gespeichert. Möchten Sie weiterarbeiten oder sie verwerfen?"}
            </p>
            <div class="inline-actions">
              <button
                type="button"
                class="btn primary"
                onclick={continueEditing}>Weiter bearbeiten</button
              ><button type="button" class="btn" onclick={discard}
                >Ungespeicherte Eingaben verwerfen</button
              >
            </div>
          </section>{/if}
        {#if error}<div class="notice error" role="alert">
            <Icon name="alert" />
            <div>{error}{#if problems.length > 1}<ul class="problems">{#each problems as problem (problem.key)}<li><button type="button" class="text-link" onclick={() => focusProblem(problem.key)}>{problem.place}</button> {problem.message}</li>{/each}</ul>{/if}</div>
          </div>{/if}
        {#if record&&planChanges}<div class="notice info"><Icon name="file"/><div><strong>Stand der Planung eingesetzt</strong><p class="field-help">Geänderte Mengen und Texte stehen schon in den Positionen. Bitte Preise prüfen.</p></div></div>{/if}
        {#if !record&&data.module?.slug==='quotes'&&data.summary?.createSource?.kind==='planning'}{@const plan=data.summary.createSource}<div class="notice info"><Icon name="file"/><div><strong>{plan.lines.length?`${plan.lines.length-plan.services.length} ${plan.lines.length-plan.services.length===1?'Position':'Positionen'} aus der Planung übernommen`:'Die Planung enthält noch keine Leistungen'}</strong><p class="field-help"><a class="text-link" href={plan.href} target="_blank" rel="noreferrer">{plan.title}, {plan.state}</a></p><p class="field-help">{plan.lines.length?`Mengen und Maße stammen aus dem gespeicherten Plan${plan.waste?plan.waste.percent?`, Beläge mit ${String(plan.waste.percent).replace('.',',')} % Verschnitt`:', Beläge ohne Verschnitt':''}. ${plan.priced?`${plan.priced===1?'Ein Preis stammt':plan.priced+' Preise stammen'} aus Ihrem Preisverzeichnis. `:''}${plan.services.length?`${plan.services.map((item:string)=>item==='delivery'?'Lieferung':'Montage').join(' und ')} ${plan.services.length===1?'ist':'sind'} am Ende vorgeschlagen. `:''}${plan.skipped.length?`Nicht vorgeschlagen, ${plan.skipped.join(', ')}. `:''}${plan.priced<plan.lines.length?'Bitte die offenen Preise ergänzen.':''}`:'Erfassen Sie die Leistungen selbst oder ergänzen Sie zuerst den Plan.'}</p>{#if permitted(data,'admin')}<p class="field-help"><a class="text-link" href="/settings?tab=planning-quotes" target="_blank" rel="noreferrer">Vorgaben für Lieferung, Montage und Verschnitt</a></p>{/if}</div></div>{:else if !record&&data.module?.slug==='quotes'&&data.summary?.createSource}<div class="notice info"><Icon name="file"/><div><strong>Aus Anfrage übernommen</strong><p class="field-help"><a class="text-link" href={data.summary.createSource.href}>{data.summary.createSource.number?data.summary.createSource.number+' · ':''}{data.summary.createSource.title}</a></p><p class="field-help">Titel, Kunde und Kundenwunsch sind vorbelegt und bearbeitbar. Ergänzen Sie die tatsächlichen Leistungen und Preise.</p>{#if data.summary.createSource.truncated}<p class="field-help">Die lange Beschreibung ist im Entwurf gekürzt. Den vollständigen Text finden Sie in der verknüpften Anfrage.</p>{/if}</div></div>{/if}
        {#if !record&&data.module?.slug==='invoices'&&(orderPrefill||orderPrefillBusy||orderPrefillError)}<div class="notice" class:info={!orderPrefillError} class:warning={!!orderPrefillError} role="status"><Icon name={orderPrefillError?'alert':'file'}/><div>{#if orderPrefillBusy}<strong>Positionen aus dem Auftrag werden geladen …</strong>{:else if orderPrefillError}<strong>Positionen nicht übernommen</strong><p class="field-help">{orderPrefillError}</p>{:else if orderPrefill}<strong>{orderPrefill.count?`Positionen aus Auftrag ${orderPrefill.number} übernommen, bitte prüfen`:`Auftrag ${orderPrefill.number} enthält noch keine Positionen`}</strong><p class="field-help"><a class="text-link" href={orderPrefill.href} target="_blank" rel="noreferrer">Auftrag {orderPrefill.number} öffnen</a></p><p class="field-help">{orderPrefill.count?`Titel und ${orderPrefill.count} Position${orderPrefill.count===1?'':'en'} sind vorbelegt und bearbeitbar. Für Anzahlungs-, Abschlags- oder Teilrechnungen Mengen und Preise anpassen.`:'Bitte die abzurechnenden Leistungen unter Positionen erfassen.'}</p>{#if orderPrefill.changes.some(change=>change.line_count)}<p class="field-help">Darin enthalten: beauftragte Nachträge {orderPrefill.changes.filter(change=>change.line_count).map(change=>change.number||change.title||'ohne Nummer').join(', ')}.</p>{/if}{#if orderPrefill.changes.some(change=>!change.line_count)}<p class="field-help"><strong>Ohne eigene Positionen, bitte selbst ergänzen:</strong> {orderPrefill.changes.filter(change=>!change.line_count).map(change=>`${change.number||change.title||'Nachtrag'} (${currencyAmount(change.amount_net,values.currency||'EUR')} netto)`).join(', ')}.</p>{/if}{/if}</div></div>{/if}
        {#if !record&&data.module?.slug==='invoices'&&orderPrefill?.billed.length}<div class="notice warning" role="status"><Icon name="alert"/><div><strong>Zu diesem Auftrag gibt es bereits {orderPrefill.billed.length===1?'eine Rechnung':`${orderPrefill.billed.length} Rechnungen`}</strong><p class="field-help">{#each orderPrefill.billed as item,index}{index?', ':''}<a class="text-link" href={'/invoices/'+item.id} target="_blank" rel="noreferrer">{item.number||'Entwurf'}, {display(item.kind,'kind')}, {currencyAmount(item.gross_total,item.currency||'EUR')}</a>{/each}</p><p class="field-help">Bitte nur Leistungen aufnehmen, die dort noch nicht berechnet sind. Anzahlungen und Abschläge rechnet eine Schlussrechnung an.</p></div></div>{/if}
        {#snippet sectionFields(
          fields: import("#lib/client/types.ts").Field[],
        )}<div class="field-grid">
            {#snippet control(field: import("#lib/client/types.ts").Field)}<FieldInput
                field={field.key === "settlement_rule_version_id"
                  ? { ...field, required: values.kind === "final" }
                  : field}
                bind:value={values[field.key]}
                lookups={editorLookups}
                error={fieldErrors[field.key]}
                helpText={editorHelp(field)}
                mappingKind={field.key === "mapping" ? values.import_kind || undefined : undefined}
                referenceParentId={field.reference === "purchase-order-lines"
                  ? values.purchase_order_id || record?.purchase_order_id
                  : field.reference === "work-packages"
                    ? values.order_id || record?.order_id || undefined
                    : undefined}
                referenceKind={data.module?.slug === "invoices" &&
                field.reference === "finance-rules"
                  ? field.key === "settlement_rule_version_id"
                    ? "invoice_settlement"
                    : field.key === "rule_version_id"
                      ? "invoice_format"
                      : undefined
                  : undefined}
                referenceAsOf={["report-rules", "finance-rules"].includes(
                  field.reference || "",
                )
                  ? values.as_of ||
                    values.effective_on ||
                    values.next_due_date ||
                    (field.key === "rule_version_id"
                      ? values.planned_transmission_date
                      : undefined) ||
                    values.invoice_date
                  : undefined}
              />{/snippet}
            {#each fields as field (field.key)}{#if field.key==='customer_id'&&!record&&quickCustomerModules.has(data.module?.slug??'')&&permitted(data,'crm')}<div class="field-with-action">{@render control(field)}{#if !values.customer_id}<QuickCustomer oncreated={customer=>{addedChoices={...addedChoices,customers:[...(addedChoices.customers??[]),{id:customer.id,name:customer.name}]};values.customer_id=customer.id;}}/>{/if}</div>{:else}{@render control(field)}{/if}
              {#if field.key==='holiday_dates'&&data.module?.slug==='work-calendars'}<div class="field full holiday-proposal"><button type="button" class="btn" disabled={!holidayProposal} onclick={()=>values.holiday_dates=holidayProposal!.map(day=>day.on.split('-').reverse().join('.')).join('\n')}><Icon name="calendar" size={16}/>Gesetzliche Feiertage einsetzen</button><p class="field-help">{holidayProposal?`${holidayProposal.length} Tage: ${holidayProposal.map(day=>day.name).join(', ')}. Örtliche und einmalige Feiertage selbst ergänzen, zum Beispiel Mariä Himmelfahrt in Bayern.`:'Dafür oben Bundesland und Jahr angeben.'}</p></div>{/if}
              {#if field.key==='document_id'&&data.module?.slug==='supplier-invoices'&&permitted(data,'documents.upload')}<InlineOriginal onready={doc=>{addedChoices={...addedChoices,documents:[...(addedChoices.documents??[]),{id:doc.id,name:doc.name}]};values.document_id=doc.id;}}/>{/if}{/each}
          </div>{/snippet}
        {#snippet lineError(index:number,key:string)}{#if lineFieldError(index,key)}<span class="field-error" role="alert" id={`line-error-${index}-${key}`}>{lineFieldError(index,key)}</span>{/if}{/snippet}
        {#if data.module?.slug==='team'}<div class="notice info"><div>Für ein vorläufiges Beschäftigtenprofil genügen Name und gegebenenfalls der persönliche Zugang. Ein bestätigtes Arbeitsmodell benötigt zusätzlich Beginn, Wochenstunden, sieben Tagesstunden und Feiertagsregion. Angaben nur aus den tatsächlichen Personalgrundlagen übernehmen.</div></div>{/if}
        {#snippet sectionBlock(section: EditorSection, index: number)}
            {#if section.optional}<details
                data-editor-section={index}
                class="form-disclosure"
                use:openWhen={sectionOpen(section)}
              >
                <summary
                  ><span>{section.title}</span><span class="disclosure-hint"
                    >Optional</span
                  ><Icon name="down" size={16} /></summary
                >
                <div class="disclosure-body">
                  {#if section.description}<p class="field-help mb">
                      {section.description}
                    </p>{/if}{@render sectionFields(section.fields)}
                </div>
              </details>{:else}<section
                data-editor-section={index}
                class="editor-section"
                aria-label={section.title || undefined}
              >
                {#if section.title}<div class="editor-section-heading">
                    <h3>{section.title}</h3>
                    {#if section.description}<p>{section.description}</p>{/if}
                  </div>{/if}
                {@render sectionFields(section.fields)}
              </section>{/if}
        {/snippet}
        <div class="editor-sections">
          {#each sections.slice(0, leadingSections) as section, index (section.title + "|" + (section.fields[0]?.key || ""))}{@render sectionBlock(section, index)}{/each}
        </div>
        <div data-editor-lines>
          {#if isDelivery}<DeliveryLines
              {data}
              orderId={values.order_id}
              bind:rows={lines}
            />{:else if frozenOrder}<section class="form-section">
              <h3>Angenommener Leistungsumfang</h3>
              <p class="field-help mt">
                Dieser Auftrag stammt aus einem angenommenen Angebotsstand.
                Kunde, Währung und Positionen bleiben verbindlich. Zusätzliche
                oder geänderte Leistungen werden als eigener Nachtrag geprüft
                und bestätigt.
              </p>
              <div class="action-preview mt">
                {#each lines as line, index}<p class="small">
                    {index + 1}. {line.description}{#if line.line_type === "item"},
                      {display(line.quantity, "quantity")}
                      {display(line.unit)}{/if}
                  </p>{/each}
              </div>
              <a
                class="btn mt"
                href={"/change-orders?order_id=" + record?.id}
                target="_blank"
                rel="noreferrer"
                >Nachträge zu diesem Auftrag öffnen<Icon
                  name="arrow"
                  size={15}
                /></a
              >
            </section>{:else if hasLines}
            <section class="form-section">
              <h3>Positionen</h3>
              {#if data.module?.slug === "orders"}<p class="field-help mb">
                  Der vereinbarte Nettowert wird aus den ausgewählten Positionen
                  berechnet und beim Speichern verbindlich festgehalten. Ein
                  davon abweichender Gesamtbetrag wird nicht zusätzlich
                  eingegeben.
                </p>{/if}
              {#if !lines.length}<p class="first-line">Beginnen Sie mit der ersten Leistung. Aus Menge, Preis und Steuersatz entsteht die Summe.</p>{/if}
              <div class="line-items">
                {#each lines as line, index}<div class="line-item">
                    <div class="line-item-header">
                      <span>Position {index + 1}</span><button
                        type="button"
                        class="icon-button"
                        aria-label={`Position ${index + 1} entfernen`}
                        disabled={lines.length === 1 && !!record}
                        title={lines.length === 1 && record
                          ? "Eine gespeicherte Leistungsliste benötigt mindestens eine Position."
                          : undefined}
                        onclick={() => removeLine(index)}
                        ><Icon name="trash" size={16} /></button
                      >
                    </div>
                    <div class="line-fields">
                      <div class="field description">
                        <label for={`line-description-${index}`}
                          >Leistung *</label
                        ><textarea
                          id={`line-description-${index}`}
                          aria-invalid={!!lineFieldError(index,'description')}
                          aria-describedby={lineFieldError(index,'description')?`line-error-${index}-description`:undefined}
                          bind:value={line.description}
                          required
                          style="min-height:70px;field-sizing:content"></textarea>{@render lineError(index,'description')}
                      </div>
                      <div class="field line-type">
                        <label for={`line-type-${index}`}>Positionsart</label
                        ><select
                          use:searchableSelect={line.line_type}
                          id={`line-type-${index}`}
                          aria-invalid={!!lineFieldError(index,'line_type')}
                          aria-describedby={lineFieldError(index,'line_type')?`line-error-${index}-line_type`:undefined}
                          bind:value={line.line_type}
                          onchange={(event) => {
                            if (event.currentTarget.value !== "item") {
                              line.product_id = undefined;
                              line.price_version_id = undefined;
                              line.cost_unit = undefined;
                              line.optional = false;
                              line.selected = true;
                            }
                          }}
                          ><option value="item">Leistung</option><option
                            value="heading">Überschrift</option
                          ><option value="text">Text</option><option
                            value="subtotal">Zwischensumme</option
                          ></select
                        >{@render lineError(index,'line_type')}
                      </div>
                      {#if !["heading", "text", "subtotal"].includes(line.line_type)}
                        <div class="field line-quantity">
                          <label for={`line-quantity-${index}`}>Menge *</label
                          ><input
                            id={`line-quantity-${index}`}
                            aria-invalid={!!lineFieldError(index,'quantity')}
                            aria-describedby={lineFieldError(index,'quantity')?`line-error-${index}-quantity`:undefined}
                            inputmode="decimal"
                            bind:value={line.quantity}
                            required
                          />{@render lineError(index,'quantity')}{#if !lineFieldError(index,'quantity')&&quantityHint(line.quantity)}<span class="field-help">{quantityHint(line.quantity)}</span>{/if}
                        </div>
                        <div class="field line-unit">
                          <label for={`line-unit-${index}`}>Einheit *</label
                          ><select
                            use:searchableSelect={line.unit}
                            id={`line-unit-${index}`}
                            aria-invalid={!!lineFieldError(index,'unit')}
                            aria-describedby={lineFieldError(index,'unit')?`line-error-${index}-unit`:undefined}
                            bind:value={line.unit}
                            onchange={() => (line.price_version_id = undefined)}
                            >{#each [{ value: "piece", label: "Stück" }, { value: "mm", label: "mm" }, { value: "m", label: "m" }, { value: "m2", label: "m²" }, { value: "m3", label: "m³" }, { value: "kg", label: "kg" }, { value: "h", label: "Stunde" }, { value: "day", label: "Tag" }, { value: "package", label: "Pauschale" }] as unit}<option
                                value={unit.value}>{unit.label}</option
                              >{/each}</select
                          >{@render lineError(index,'unit')}
                        </div>
                        <div class="field line-price">
                          <label for={`line-price-${index}`}
                            >Einzelpreis in {moneySign} *</label
                          ><input
                            id={`line-price-${index}`}
                            aria-invalid={!!lineFieldError(index,'unit_price')}
                            aria-describedby={lineFieldError(index,'unit_price')?`line-error-${index}-unit_price`:undefined}
                            inputmode="decimal"
                            bind:value={line.unit_price}
                            oninput={() => (line.price_version_id = undefined)}
                            required
                          />{@render lineError(index,'unit_price')}
                        </div>
                        <div class="field line-tax">
                          <label for={`line-tax-${index}`}
                            >Steuer % *</label
                          ><input
                            id={`line-tax-${index}`}
                            aria-invalid={!!lineFieldError(index,'tax_rate')}
                            aria-describedby={lineFieldError(index,'tax_rate')?`line-error-${index}-tax_rate`:undefined}
                            inputmode="decimal"
                            bind:value={line.tax_rate}
                            oninput={() => (line.price_version_id = undefined)}
                            required
                          />{@render lineError(index,'tax_rate')}
                        </div>
                        <output class="line-net" for={`line-quantity-${index} line-price-${index}`}><span>Netto</span><strong>{lineAmount(line)}</strong></output>
                        <details
                          class="field catalog-line"
                          open={!!line.product_id || buying}
                        >
                          <summary
                            >{buying ? 'Mit Lagerartikel verbinden' : 'Aus Produkten & Leistungen übernehmen'}</summary
                          >
                          <div class="field mt">
                            <label for={`line-product-${index}`}
                              >{buying ? 'Produkt' : 'Produkt / Leistung (optional)'}</label
                            ><ReferencePicker
                              id={`line-product-${index}`}
                              bind:value={line.product_id}
                              reference="products"
                              initial={data.lookups.products || []}
                              onchange={(_, choice) => {
                                line.price_version_id = undefined;
                                adoptProduct(line, choice);
                              }}
                            /><span class="field-help"
                              >{buying ? 'Nur verbundene Positionen lassen sich als Wareneingang in den Bestand buchen.' : 'Übernimmt Bezeichnung und Einheit, solange die Position noch leer ist.'}</span
                            >
                          </div>
                          {#if selling && line.product_id}<SalesPricePicker
                              prefix={`line-${index}`}
                              productId={line.product_id}
                              priceId={line.price_version_id}
                              quantity={line.quantity}
                              currency={values.currency ||
                                record?.currency ||
                                "EUR"}
                              onapply={(price) => applyPrice(line, price)}
                              onclear={() =>
                                (line.price_version_id = undefined)}
                            />{/if}
                        </details>
                        <details
                          class="field line-advanced"
                          use:openWhen={!!line.tax_category ||
                            !!lineFieldError(index, "discount_percent") ||
                            !!lineFieldError(index, "cost_unit")}
                        >
                          <summary
                            >{[
                              "Rabatt",
                              ...(data.module?.slug === "invoices"
                                ? ["besonderer Steuerfall"]
                                : []),
                              ...(permitted(data, "finance")
                                ? ["interne Kalkulation"]
                                : []),
                            ].join(", ").replace(/, ([^,]*)$/, " & $1")}</summary
                          >
                          <div class="field-grid">
                            {#if permitted(data, "finance")}<div class="field">
                                <label for={`line-cost-${index}`}
                                  >Geplante Einzelkosten in {moneySign}</label
                                ><input
                                  id={`line-cost-${index}`}
                                  aria-invalid={!!lineFieldError(index,'cost_unit')}
                                  aria-describedby={lineFieldError(index,'cost_unit')?`line-error-${index}-cost_unit`:undefined}
                                  inputmode="decimal"
                                  bind:value={line.cost_unit}
                                />{@render lineError(index,'cost_unit')}<span class="field-help"
                                  >Interne Kalkulationsgrundlage je Einheit.
                                  Leer bedeutet unbekannt. Dies ist keine
                                  Verbrauchs- oder Lohnbuchung.</span
                                >
                              </div>{/if}
                            <div class="field">
                              <label for={`line-discount-${index}`}
                                >Rabatt in %</label
                              ><input
                                id={`line-discount-${index}`}
                                aria-invalid={!!lineFieldError(index,'discount_percent')}
                                aria-describedby={lineFieldError(index,'discount_percent')?`line-error-${index}-discount_percent`:undefined}
                                inputmode="decimal"
                                bind:value={line.discount_percent}
                              />{@render lineError(index,'discount_percent')}
                            </div>
                            {#if data.module?.slug === "invoices"}<div
                                class="field description"
                              >
                                <label for={`line-tax-category-${index}`}
                                  >Besonderer Steuerfall dieser Position (optional)</label
                                ><select
                                  use:searchableSelect={line.tax_category}
                                  id={`line-tax-category-${index}`}
                                  bind:value={line.tax_category}
                                  ><option value=""
                                    >Kein besonderer Steuerfall</option
                                  ><option value="S">Steuerpflichtig</option><option
                                    value="Z">Nullsatz</option
                                  ><option value="E">Steuerbefreit</option><option
                                    value="AE">Reverse Charge</option
                                  ><option value="K"
                                    >Innergemeinschaftliche Lieferung</option
                                  ><option value="G">Ausfuhr</option><option
                                    value="O">Nicht steuerbar</option
                                  ></select
                                ><span class="field-help"
                                  >Für normale Leistungen mit 19 % oder 7 % leer
                                  lassen. Einen besonderen Steuerfall nur nach
                                  Rücksprache mit der Steuerberatung wählen.</span
                                >
                              </div>
                              {#if line.tax_category && line.tax_category !== "S"}<div
                                  class="field description"
                                >
                                  <label for={`line-tax-reason-${index}`}
                                    >Begründung für die Rechnung (Rechtsgrundlage)</label
                                  ><textarea
                                    id={`line-tax-reason-${index}`}
                                    bind:value={line.tax_exemption_reason}
                                  ></textarea>
                                </div>{/if}{/if}
                          </div>
                        </details>{/if}
                    </div>
                    {#if line.line_type === "item" && (data.module?.slug === "quotes" || line.optional)}<div class="line-options">
                        <label class="check-field"
                          ><input
                            type="checkbox"
                            bind:checked={line.optional}
                          />Optionale Position</label
                        >{#if line.optional}<label class="check-field"
                            ><input
                              type="checkbox"
                              bind:checked={line.selected}
                            />In ausgewähltem Umfang enthalten</label
                          >{/if}
                      </div>{/if}
                  </div>{/each}
              </div>
              <div class="inline-actions mt">
                <button class="btn" type="button" onclick={addLine}
                  ><Icon name="plus" size={16} />Position hinzufügen</button
                >{#if !record && data.module?.slug === "invoices" && values.order_id && !lines.length}<button
                    class="btn"
                    type="button"
                    disabled={orderPrefillBusy}
                    onclick={() => prefillFromOrder(String(values.order_id))}
                    ><Icon name="file" size={16} />Positionen aus Auftrag übernehmen</button
                  >{/if}
              </div>
            </section>
          {/if}
        </div>
        {#if hasLines && !isDelivery && !frozenOrder && lines.length}<DocumentTotals
            {lines}
            currency={values.currency || record?.currency || "EUR"}
          />{/if}
        {#if leadingSections < sections.length}<div class="editor-sections trailing">
            {#each sections.slice(leadingSections) as section, index (section.title + "|" + (section.fields[0]?.key || ""))}{@render sectionBlock(section, leadingSections + index)}{/each}
          </div>{/if}
        {#if assistantDraftModules.includes(data.module?.slug || "")}<DraftReview
            {data}
            {record}
            {values}
            {lines}
          />{/if}
      </div></div>
      {#if sheetKind}<DocumentSheet kind={sheetKind} number={record?.number || ""} title={values.title || ""} recipient={recipientField ? referenceName(recipientField) : ""} recipientHint={buying ? "Lieferant" : "Kunde"} dates={sheetDates} {lines} currency={values.currency || record?.currency || "EUR"} terms={values.terms || ""} mark={cursorAt} />{/if}
      <footer class="modal-footer record-editor-footer">
        <div class="standing">
          {#if autosave}<span class="saving" aria-live="polite">{saveLabel || "Entwurf, speichert sich selbst"}</span>{/if}
          {#if missingRequired.length}<button type="button" class="text-link required-progress" onclick={() => { viewing = false; tick().then(focusMissing); }}>{missingRequired.length === 1 ? `Noch offen: ${missingRequired[0]!.label}` : `Noch ${missingRequired.length} Angaben mit * offen`}<Icon name="chevron" size={16} /></button>
          {:else if !autosave}<span class="required-complete"><Icon name="check" size={18} />Alles Nötige ist ausgefüllt</span>{/if}
        </div>
        <button
          type="button"
          class="btn"
          disabled={busy}
          onclick={closeEditor}>{autosave ? "Schließen" : "Abbrechen"}</button
        >{#if autosave && autosavePaused && !discardRequested}<button
            class="btn"
            type="button"
            disabled={busy}
            onclick={closeEditor}>Änderungen verwerfen …</button
          >{/if}{#if previousInputs.length}<button
            class="btn"
            type="button"
            disabled={busy}
            onclick={undoAutosave}
            ><Icon name="back" size={15} />Rückgängig</button
          >{/if}<button class="btn primary" type="submit" disabled={busy} onclick={() => (attempted = true)}
          >{#if busy}<Icon name="refresh" size={16} class="spin" />{:else}<Icon
              name="check"
              size={16}
            />{/if}{busy ? "Wird gespeichert …" : "Speichern"}</button
        >
      </footer>
    </form>
  </div>
</div>

<style>
  /* A form is a place of work, not a window: longer ones take the whole page, short ones come in from the side. */
  .modal-backdrop.page { place-items: stretch; padding: 0; background: var(--canvas); }
  .page > .modal { display: grid; grid-template: "head head head" auto "parts body rest" minmax(0, 1fr) "foot foot foot" auto / minmax(264px, 1fr) minmax(0, 840px) minmax(0, 1fr); max-width: none; max-height: none; height: 100dvh; border-radius: 0; background: var(--canvas); box-shadow: none; }
  .page > .modal.with-sheet { grid-template: "head head head" auto "parts body sheet" minmax(0, 1fr) "foot foot foot" auto / 252px minmax(0, 1fr) clamp(380px, 31vw, 580px); }
  .page .modal-header { grid-area: head; align-items: center; padding: 16px 20px 16px 38px; border-bottom: 1px solid var(--line); }
  .modal-header > div { flex: 1; min-width: 0; } .page .modal-header h2 { font-size: var(--type-list); line-height: 1.2; }
  .modal-header .icon-button { margin: 0; }
  .create-context { margin-top: 2px !important; overflow-wrap: anywhere; }
  .page > .modal > :global(.editor-outline) { grid-area: parts; }
  .page .modal-body { grid-area: body; padding: 34px 40px 72px; }
  .page .modal-body > .editor-column { width: 100%; max-width: 760px; margin-inline: auto; }
  .page > .modal :global(.document-sheet) { grid-area: sheet; }
  .page .modal-footer { grid-area: foot; padding: 14px 28px 14px 38px; }
  .sheet-switch { display: none; flex: none; } .more-words { white-space: pre; }

  .modal-backdrop.side { place-items: stretch end; padding: 0; }
  .side > .modal { max-width: 640px; max-height: none; height: 100dvh; border-radius: var(--radius-sheet) 0 0 var(--radius-sheet); background: var(--canvas); }
  .side .modal-header { padding: 26px 24px 18px 32px; } .side .modal-header h2 { font-size: var(--type-list); }
  .side .modal-body { flex: 1; padding: 10px 32px 40px; } .side .modal-footer { padding: 16px 32px; }
  .side :global(.field-grid) { grid-template-columns: minmax(0, 1fr); }

  /* Large, calm fields: one thought per part. */
  .modal :global(.field-grid) { gap: 26px 24px; }
  .modal :global(.field input:not([type=checkbox], [type=radio])), .modal :global(.field select) { min-height: 52px; font-size: 1.0625rem; }
  .modal :global(.searchable-select) { --choice-min-height: 52px; }
  .editor-sections { gap: 48px; }
  .editor-section + .editor-section { padding-top: 0; border-top: 0; }
  .editor-section-heading { margin-bottom: 20px; }
  .editor-section-heading h3, .form-section > h3 { margin: 0; font-family: var(--font-display); font-size: 1.5rem; font-stretch: 106%; font-weight: 620; line-height: 1.25; }
  .editor-section-heading p { margin-top: 6px; color: var(--muted); }
  .form-section { margin-top: 48px; padding-top: 0; border-top: 0; } .form-section > h3 { margin-bottom: 14px; }
  .editor-sections.trailing { gap: 28px; margin-top: 40px; }
  [data-editor-section], [data-editor-lines], .form-section { scroll-margin-top: 24px; }

  /* Positions lie flush on the page; a line parts one from the next. */
  .line-items { container-type: inline-size; gap: 0; border-bottom: 1px solid var(--line); }
  .line-items:empty { border: 0; } .first-line { color: var(--muted); }
  /* The name of the work is written across the whole width. */
  .modal :global(.field:has(> #field-title)) { grid-column: 1 / -1; }
  .line-item { padding: 20px 0 14px; border-top: 1px solid var(--line); border-radius: 0; background: none; box-shadow: none; }
  .line-item-header { margin-bottom: 8px; color: var(--ink); font-size: var(--type-card); font-weight: 600; }
  .line-item-header .icon-button { margin-right: -10px; color: var(--muted); }
  /* What is delivered, then the calculation in one row, then the rarely used details. */
  .line-fields { grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px 14px; align-items: end; }
  .line-fields > .field { grid-column: 1 / -1; }
  .line-fields > .description { grid-column: span 9; align-self: start; }
  .line-fields > .line-type { grid-column: span 3; align-self: start; }
  .line-fields > .line-quantity, .line-fields > .line-tax { grid-column: span 2; align-self: start; }
  .line-fields > .line-unit, .line-fields > .line-price { grid-column: span 3; align-self: start; }
  .line-net { display: grid; grid-column: span 2; justify-items: end; align-self: start; gap: 7px; min-width: 0; }
  .line-net span { color: var(--muted); }
  .line-net strong { display: flex; align-items: center; min-height: 52px; font-size: var(--type-card); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .line-fields > details.field { grid-column: span 6; align-self: start; padding: 0; border: 0; background: none; }
  .line-fields > details.catalog-line { grid-column: span 7; } .line-fields > details.line-advanced { grid-column: span 5; }
  .line-fields > details.field[open] { grid-column: 1 / -1; }
  .line-fields > details > summary { display: inline-flex; align-items: center; width: fit-content; min-height: 44px; padding: 4px 0; border: 0; background: none; color: var(--forest); font-size: 1rem; font-weight: 550; cursor: pointer; }
  .line-fields > details[open] > :global(:not(summary)) { margin-top: 8px; }
  @container (max-width: 660px) {
    .line-fields > .description, .line-fields > .line-type { grid-column: 1 / -1; }
    .line-fields > .line-quantity, .line-fields > .line-unit, .line-fields > .line-price, .line-fields > .line-tax { grid-column: span 6; align-self: end; }
    .line-net { grid-template-columns: 1fr auto; grid-column: 1 / -1; align-items: baseline; justify-items: start; padding-top: 4px; }
    .line-net strong { min-height: 0; }
  }
  @container (max-width: 560px) { .line-fields > details.field { grid-column: 1 / -1; } }

  /* The sum closes the list of positions; it needs no box of its own beside the document. */
  .modal :global(.document-totals) { margin-top: 26px; padding: 0; border: 0; background: none; }
  .modal :global(.document-totals :is(strong, span, dt, p)) { font-size: 1rem; } .modal :global(.document-totals dd) { font-size: var(--type-section); letter-spacing: 0; }

  .problems { display: grid; gap: 4px; margin: 8px 0 0; padding: 0; list-style: none; } .problems button { min-height: 32px; font-weight: 600; }
  .discard-confirmation { margin-bottom: 26px; padding: 20px 22px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); }
  .discard-confirmation h3 { margin: 0 0 6px; font-size: var(--type-card); }
  .discard-confirmation p { margin: 0 0 16px; font-size: 1rem; line-height: 1.55; }
  .discard-confirmation:focus { outline: 2px solid var(--forest); outline-offset: 3px; }
  .field-with-action { display: grid; align-content: start; gap: 6px; min-width: 0; }
  .field-with-action:has(:global(fieldset)) { grid-column: 1 / -1; }
  :global(#field-holiday_dates) { min-height: 90px; max-height: 340px; field-sizing: content; }

  .standing { display: flex; flex: 1 1 200px; flex-wrap: wrap; align-items: center; gap: 2px 20px; min-width: 0; line-height: 1.4; }
  .saving { color: var(--muted); }
  .required-progress { min-height: 44px; text-align: left; }
  .required-complete { display: flex; align-items: center; gap: 8px; color: var(--success); font-weight: 550; }
  .record-editor-footer > .btn { flex-shrink: 0; min-width: 104px; min-height: 48px; white-space: normal; overflow-wrap: normal; word-break: normal; }

  @media (min-width: 1000px) and (max-width: 1360px) {
    .page > .modal { grid-template-columns: 248px minmax(0, 1fr) 0; }
    .page > .modal.with-sheet { grid-template: "head head" auto "parts parts" auto "body sheet" minmax(0, 1fr) "foot foot" auto / minmax(0, 1fr) clamp(360px, 34vw, 440px); }
    .page .modal-header { padding: 12px 16px 12px 30px; } .page .modal-body { padding: 30px 30px 60px; } .page .modal-footer { padding-inline: 30px 20px; }
  }
  /* Less room: the document takes the place of the form on demand. */
  @media (max-width: 999px) {
    .page > .modal, .page > .modal.with-sheet { grid-template: "head" auto "parts" auto "body" minmax(0, 1fr) "foot" auto / minmax(0, 1fr); }
    .page .modal-header { gap: 10px; padding: 12px 10px 12px 24px; border-bottom: 0; }
    .page .modal-body { padding: 26px 24px 56px; } .page .modal-footer { padding: 12px 24px; }
    .sheet-switch { display: inline-flex; }
    .page > .modal :global(.document-sheet) { display: none; grid-area: body; }
    .page > .modal.viewing :global(.document-sheet) { display: block; } .page > .modal.viewing .modal-body { visibility: hidden; }
  }
  @media (max-width: 760px) {
    .page .modal-header { padding: 8px 6px 8px 16px; } .page .modal-header h2, .side .modal-header h2 { font-size: 1.375rem; }
    .page .modal-body { padding: 20px 16px 48px; }
    .sheet-switch { padding-inline: 12px; } .sheet-switch .more-words, .page .create-context { display: none; }
    .editor-sections { gap: 40px; } .form-section { margin-top: 40px; }
    .side > .modal { align-self: end; max-width: none; height: auto; max-height: 94dvh; border-radius: var(--radius-sheet) var(--radius-sheet) 0 0; }
    .side .modal-header { padding: 18px 10px 8px 16px; } .side .modal-body { padding: 10px 16px 28px; }
    .page .modal-footer, .side .modal-footer { gap: 4px 10px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); }
    .standing { flex-basis: 100%; }
    .record-editor-footer > .btn { flex: 1 1 110px; min-width: 0; } .record-editor-footer > .btn.primary { flex-grow: 2; }
  }
  @media (max-height: 480px) {
    .page > .modal, .page > .modal.with-sheet { display: block; overflow-y: auto; }
    .page > .modal.viewing .modal-body { display: none; }
  }
</style>
