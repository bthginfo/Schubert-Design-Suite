<script lang="ts">
  import { tick, untrack } from "svelte";
  import { dec } from "@schubert/domain";
  import type { HistoryEntry } from "@schubert/contracts";
  import { afterNavigate, goto, refreshAll } from "$app/navigation";
  import { openPart } from "#lib/client/open-part.ts";
  import { page } from "$app/state";
  import { actionDoneText } from "#lib/client/action-done.ts";
  import { createHref, paymentHref } from "#lib/client/create-context.ts";
  import type { AppData, Action, Row, Field } from "#lib/client/types.ts";
  import { currencyAmount } from "#lib/client/finance.ts";
  import { advancedInvoiceKeys, command, display, label, recordName, permitted } from "#lib/client/api.ts";
  import { showSavedToast } from "#lib/client/saved-toast.ts";
  import { nextStep, orderFields, owed, type OrderField } from "#lib/client/next-step.ts";
  import { orderDoor } from "#lib/client/record-step.ts";
  import { kin } from "#lib/client/record-view.ts";
  import { keepDots } from "#lib/client/text.ts";
  import { dayOf, dayWord, daysUntil } from "#lib/client/today.ts";
  import ActionDialog from "./ActionDialog.svelte";
  import Communication from "./Communication.svelte";
  import CutoverPanel from "./CutoverPanel.svelte";
  import DeliverySummary from "./DeliverySummary.svelte";
  import DriveImportPanel from "./DriveImportPanel.svelte";
  import FieldOrderView from "./FieldOrderView.svelte";
  import FinancialDetails from "./FinancialDetails.svelte";
  import FontReference from "./FontReference.svelte";
  import Icon from "./Icon.svelte";
  import ImportReview from "./ImportReview.svelte";
  import InventoryCounter from "./InventoryCounter.svelte";
  import InvoiceReadiness from "./InvoiceReadiness.svelte";
  import JobDiagnosis from "./JobDiagnosis.svelte";
  import LeaveDecision from "./LeaveDecision.svelte";
  import PaymentUses from "./PaymentUses.svelte";
  import PortalManagement from "./PortalManagement.svelte";
  import QuoteOutput from "./QuoteOutput.svelte";
  import QuotePlanChanges from "./QuotePlanChanges.svelte";
  import QuoteProgress from "./QuoteProgress.svelte";
  import ReceiptDeclaration from "./ReceiptDeclaration.svelte";
  import RecordEditor from "./RecordEditor.svelte";
  import Status from "./Status.svelte";
  import StockMovements from "./StockMovements.svelte";
  import StockReservations from "./StockReservations.svelte";
  import TaskContext from "./TaskContext.svelte";
  import TraceDetails from "./TraceDetails.svelte";
  import UploadPanel from "./UploadPanel.svelte";
  import WorkReport from "./WorkReport.svelte";
  import Facts from "./record/Facts.svelte";
  import History from "./record/History.svelte";
  import MoreMenu, { type MenuItem } from "./record/MoreMenu.svelte";
  import NextStep from "./record/NextStep.svelte";
  import Place from "./record/Place.svelte";
  import Positions from "./record/Positions.svelte";
  import QuickNote from "./record/QuickNote.svelte";
  import RecordHead from "./record/RecordHead.svelte";
  import Registers from "./record/Registers.svelte";
  import Related from "./record/Related.svelte";
  import Shelf from "./record/Shelf.svelte";

  let { data }: { data: AppData } = $props();
  let editor = $state(false);
  let takePlan = $state(false);
  let startAt = $state("");
  let activeAction: Action | null = $state(null);
  let actionBusy = $state(false);
  let actionError = $state("");
  const module = $derived(data.module!);
  const record = $derived(data.detail || {});
  const isOrder = $derived(module.slug === "orders");
  const isQuote = $derived(module.slug === "quotes");
  const now = $derived.by(() => { void data.detail; return Date.now(); });
  const today = $derived(dayOf(now));

  /** Why an action would be refused right now, in words; empty when it can go ahead. */
  function blockedReason(action: Action) {
    if (
      action.name === "inventory.count.close" &&
      (Number(data.summary?.inventoryCountIncomplete ?? 0) > 0 ||
        (data.related?.inventory_count_lines || []).some(
          (line) => line.counted_quantity === null || line.status !== "counted",
        ))
    )
      return "Erst alle Artikel zählen und Abweichungen klären.";
    if (action.name === "billing.invoice.issue" && (!record.validation_report?.formatValidated || record.validation_report?.warnings?.length))
      return "Vor dem Ausstellen ist noch etwas offen. Den Stand sehen Sie in der Übersicht.";
    if (module.slug === "stock") {
      const empty = !(Number(record.quantity) > 0);
      if (action.name === "inventory.stock.reserve" && !dec(record.quantity ?? 0).gt(record.reserved_quantity ?? 0)) return empty ? "Es ist kein Bestand mehr da." : "Der gesamte Bestand ist schon reserviert.";
      if (action.name === "inventory.cutting.complete") return empty ? "Diese Platte ist bereits verbraucht." : record.cost_known === false ? "Für diese Platte sind noch keine Istkosten erfasst. Ohne sie lassen sich die Kosten nicht auf die Teile verteilen." : "";
    }
    return "";
  }
  const actionBlocked = (action: Action) => !!blockedReason(action);
  async function perform(action: Action) {
    if (actionBlocked(action)) {
      actionError = blockedReason(action);
      return;
    }
    if (action.confirmation || action.requiresReason || action.fields?.length) {
      activeAction = action;
      return;
    }
    if (actionBusy) return;
    actionBusy = true;
    actionError = "";
    try {
      const result = await command(action.name, data.detail?.id, {}, data.detail?.version);
      showSavedToast(actionDoneText(action, result, record.number));
      await refreshAll().catch(() => {});
    } catch (e) {
      actionError =
        e instanceof Error
          ? e.message
          : "Der Arbeitsschritt konnte nicht ausgeführt werden.";
    } finally {
      actionBusy = false;
    }
  }
  async function actionSaved(results: Row[]) {
    const name = activeAction?.name || "",
      result = results[0]?.record || results[0],
      id = result?.id;
    // Acceptance creates the order in the same transaction; the progress card above leads there.
    showSavedToast(activeAction ? actionDoneText(activeAction, result, record.number) : "Erledigt.");
    if (
      id &&
      id !== data.detail?.id &&
      (name.endsWith(".revise") || name === "billing.invoice.correct")
    )
      await goto(`/${data.module!.slug}/${id}`);
  }
  /** The amount belongs to the name of a document, not to the end of the page. */
  const documentTotal = $derived.by(() => {
    if (!["quotes", "invoices", "supplier-invoices", "purchase-orders", "change-orders"].includes(module.slug)) return "";
    const gross = record.gross_total || record.total_gross, net = record.net_total || record.total_net, currency = record.currency || data.settings?.currency || "EUR";
    return Number(gross) ? `${currencyAmount(gross, currency)} brutto` : Number(net) ? `${currencyAmount(net, currency)} netto` : "";
  });
  // Field roles get a worker view of the order (place, own assignments, open work, time) instead of the office file.
  const fieldOrder = $derived(isOrder && ["Employee", "Workshop"].includes(data.context?.role ?? ""));
  $effect(() => { void record.id; editor = false; activeAction = null; actionError = ""; });
  // Back from creating the slab a delivery belongs to: the booking goes on where it was left.
  afterNavigate(() => untrack(() => {
    const requested = new URL(window.location.href);
    if (module.slug !== "purchase-orders" || !requested.searchParams.has("receive")) return;
    requested.searchParams.delete("receive");
    const booking = actionList.find((action) => action.name === "purchasing.goods.receive");
    if (booking) void perform(booking);
    void goto(requested, { shallow: true, replace: true, state: page.state }).catch(() => {});
  }));
  const areaAllowed = (slug: string) => (data.navigation || []).some((item: { slug: string }) => item.slug === slug);
  const canPlan = $derived(permitted(data, "planning") || permitted(data, "planning.read"));
  const opens = (slug: string) => slug === "studio" ? canPlan : areaAllowed(slug);

  /* ------------------------------------------------------- Pages of the file */
  const downstreamContext = $derived({
    customer_id: module.slug === "customers" ? record.id : record.customer_id,
    order_id: isOrder ? record.id : record.order_id,
    supplier_id: module.slug === "suppliers" ? record.id : record.supplier_id,
    purchase_order_id: module.slug === "purchase-orders" ? record.id : undefined,
    inquiry_id: module.slug === "inquiries" ? record.id : undefined,
  });
  const trace = $derived(["audit", "jobs", "document-versions"].includes(module.slug));
  const talks = $derived(isOrder || ["customers", "suppliers"].includes(module.slug));
  const lineRows = $derived<Row[]>(module.slug === "inventory" ? [] : record.lines || data.related?.lines || []);
  /** The six parts of an order open the page with what belongs to them, as far as this person may see it. */
  const partPages = $derived<Partial<Record<OrderField, string>>>(isOrder ? {
    ...(areaAllowed("quotes") || lineRows.length ? { offer: "offer" } : {}),
    ...(canPlan ? { planning: "planning" } : {}),
    ...(areaAllowed("purchase-orders") || data.related?.stock_reservations ? { material: "purchasing" } : {}),
    work: "services",
    ...(areaAllowed("deliveries") || areaAllowed("acceptances") ? { acceptance: "acceptance" } : {}),
    ...(areaAllowed("invoices") ? { invoice: "billing" } : {}),
  } : {});
  const pages = $derived(["overview", ...Object.values(partPages), ...(trace ? [] : ["documents"]), ...(talks ? ["communication"] : [])]);
  /** Older addresses keep working; notifications name the page they are about. */
  const formerly: Record<string, string> = { dispatch: "services", timeline: "overview", linked: "overview" };
  const wanted = $derived(page.state.tab ?? page.url.searchParams.get("tab") ?? "overview");
  const tab = $derived(pages.includes(formerly[wanted] ?? wanted) ? formerly[wanted] ?? wanted : "overview");
  const address = $derived((id: string) => { const url = new URL(page.url.href); url.hash = ""; if (id === "overview") url.searchParams.delete("tab"); else url.searchParams.set("tab", id); return url.pathname + url.search; });
  async function open(id: string) {
    await openPart(address(id), { ...page.state, tab: id });
    await tick();
    const heading = document.getElementById("file-page");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }
  const back = (event: MouseEvent) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); void open("overview"); };

  type Way = { label: string; href: string };
  const create = (slug: string, permission: string, name: string): Way | undefined => opens(slug) && permitted(data, permission) && !["completed", "cancelled"].includes(isOrder ? record.status : "") ? { label: name, href: createHref(slug, downstreamContext) } : undefined;
  const listOf = (slug: string, name: string): Way | undefined => opens(slug) ? { label: name, href: slug === "studio" ? `/studio?order=${record.id}` : `/${slug}?order_id=${record.id}` } : undefined;
  const actionHref = (action: { slug: string; href?: string }) => action.href ?? createHref(action.slug, downstreamContext);
  const contextActions = $derived<{ slug: string; label: string; permission: string; href?: string }[]>(
    (module.slug === "customers"
      ? [
          { slug: "inquiries", label: "Anfrage anlegen", permission: "crm" },
          { slug: "studio", label: "Planung beginnen", permission: "planning", href: "/studio?customer_id=" + record.id },
          { slug: "quotes", label: "Angebot anlegen", permission: "sales" },
          { slug: "orders", label: "Auftrag anlegen", permission: "orders" },
        ]
      : module.slug === "suppliers"
        ? [
            { slug: "purchase-orders", label: "Bestellung anlegen", permission: "purchasing" },
            { slug: "supplier-invoices", label: "Eingangsrechnung erfassen", permission: "finance" },
          ]
        : module.slug === "purchase-orders"
          ? [{ slug: "supplier-invoices", label: "Eingangsrechnung zuordnen", permission: "finance" }]
          : module.slug === "inquiries" && record.customer_id && !["won", "lost"].includes(record.status)
            ? [
                { slug: "studio", label: "Planung beginnen", permission: "planning", href: "/studio?inquiry_id=" + record.id },
                { slug: "quotes", label: "Angebot aus Anfrage anlegen", permission: "sales" },
              ]
            : []
    ).filter((action) => opens(action.slug) && permitted(data, action.permission)),
  );
  /** What people usually do next stands in the head, the rest waits in the menu. */
  const shownContext = $derived(module.slug === "inquiries" ? 2 : ["customers", "suppliers"].includes(module.slug) ? 1 : 0);

  const protectedStand = $derived(
    (module.slug === "inventory" && record.status === "completed") ||
      (module.slug === "cutovers" && record.status !== "draft") ||
      (module.slug === "payments" &&
        ["allocated", "partially_allocated"].includes(record.status)) ||
      (module.slug === "accounting-periods" && record.status === "locked") ||
      (["bank-imports", "datev", "purchase-orders", "quotes", "orders"].includes(module.slug) &&
        record.status !== "draft") ||
      (module.slug === "leave" && record.status !== "requested") ||
      (module.slug === "dunning" && !["draft", "ready"].includes(record.status)) ||
      [record.legal_status, record.status].some((status) =>
        [
          "issued",
          "accepted",
          "archived",
          "published",
          "exported",
          "approved",
          "confirmed",
          "under_review",
        ].includes(status),
      ),
  );
  const editable = $derived(
    permitted(data, module.permission || `${module.commandPrefix}.update`) &&
      !module.readOnly &&
      !module.readonly &&
      !(isOrder && ["Employee", "Workshop", "Dispatcher"].includes(data.context?.role ?? "")) &&
      !protectedStand,
  );
  /** The state itself stands in the head; only further states of the same record are listed. */
  const statusKeys = $derived(
    ["legal_status", "artifact_status", "delivery_status", "payment_status", "planning_status", "procurement_status", "execution_status", "acceptance_status", "financial_status"]
      .filter((key) => module.slug !== "audit" && record[key] && record[key] !== record.status),
  );
  const visibleFields = $derived(
    (module.fields || []).filter((f) => !f.key.includes("status") && !(module.slug === "dunning" && (["receivable_id", "next_due_date"].includes(f.key) || (["fee", "rule_version_id"].includes(f.key) && !Number(record.fee))))).toSorted((a,b)=>{
      const priority=['completion_criteria','notes','description','due_date','order_id','name','title','kind','assigned_to'];
      return ['Employee','Workshop'].includes(data.context?.role??'')?(priority.includes(a.key)?priority.indexOf(a.key):99)-(priority.includes(b.key)?priority.indexOf(b.key):99):0;
    }),
  );
  /** What the head and the place already say is not repeated among the facts. */
  const told = $derived(new Set(["title", "name", "currency", "customer_id", ...(isOrder ? ["site_id", "grave_plot_id", "due_date", "budget_net"] : ["order_id", "supplier_id"])]));
  const isFilled = (field: Field) => !["", "—"].includes(String(display(record[field.key], field.key, data) ?? ""));
  const filledFields = $derived(visibleFields.filter((field) => isFilled(field) && (!told.has(field.key) || (field.key === "currency" && record.currency !== "EUR"))));
  const emptyFields = $derived(visibleFields.filter((field) => field.key in record && !isFilled(field) && !(module.slug === "invoices" && advancedInvoiceKeys.includes(field.key))));
  /** A missing fact is entered right where it is missed: in the form, or in the short dialog of a running order. */
  const fillable = (field: Field) => editable || !!organize?.fields?.some((item) => item.key === field.key);
  // Nobody can add anything to a frozen document, so it does not list what it lacks. The place of an order has its own section.
  const missingFields = $derived(emptyFields.filter((field) => fillable(field) ? !(isOrder && ["site_id", "grave_plot_id"].includes(field.key)) : !protectedStand));
  function fill(key: string) { if (editable) { startAt = key; editor = true; } else if (organize) void perform(organize); }
  /** On one record a switch is named after what it does next, so nobody has to interpret a checkbox. */
  function named(a: Action): Action {
    if (a.name === "finance.dunning.case.block") return { ...a, label: record.blocked ? "Mahnsperre aufheben" : "Mahnverfahren sperren", preset: { blocked: !record.blocked } };
    if (a.name === "finance.receivable.dispute") return { ...a, label: record.disputed ? "Strittigkeit aufheben" : "Als strittig vermerken", preset: { disputed: !record.disputed } };
    if (a.name === "finance.dunning.case.advance") return { ...a, ...(Number(record.stage) ? { label: "Nächste Mahnung erstellen", fields: [{ key: "next_due_date", label: "Neue Zahlungsfrist", type: "date" as const, required: true }] } : { label: "Schreiben erstellen" }) };
    return a;
  }
  const deadlineRunning = $derived(module.slug === "dunning" && Number(record.stage) > 0 && String(record.next_due_date ?? "").slice(0, 10) >= new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
  const quoteExpired = $derived(isQuote && record.status === "published" && !!record.valid_until && String(record.valid_until).slice(0, 10) < new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
  const actionList = $derived(
    module.actions.map(named).filter(
      (a) =>
        // The deadline of the last letter comes first.
        !(deadlineRunning && a.name === "finance.dunning.case.advance") &&
        // A statement that is being read needs no second start.
        !(a.name === "finance.bank.import.restart" && !data.summary?.importStuck) &&
        // Only a single slab can be cut.
        !(a.name === "inventory.cutting.complete" && !["slab", "remnant"].includes(record.kind)) &&
        // The cost is entered once, while it is still unknown.
        !(a.name === "inventory.stock.value" && (record.cost_known !== false || !(Number(record.quantity) > 0))) &&
        // A withdrawn request is the own one.
        !(a.name === "workforce.leave.withdraw" && (!data.context?.employeeId || record.employee_id !== data.context.employeeId)) &&
        // A correction corrects an original once; a draft that already exists is opened instead.
        !(a.name === "billing.invoice.correct" && (["correction", "credit"].includes(record.kind) || data.summary?.correction?.complete || data.summary?.correction?.draft_id)) &&
        // An offer that ran out can no longer be accepted.
        !(a.name === "sales.quote.accept" && quoteExpired) &&
        // Nobody approves their own absence.
        !(module.slug === "leave" && data.summary?.leaveDecision?.own && a.name.endsWith(".approve")) &&
        (!(isOrder && ["Employee", "Workshop", "Dispatcher"].includes(data.context?.role ?? ""))) && (a.permission
          ? permitted(data, a.permission)
          : permitted(data, module.permission || "")) &&
        !["catalog.price_import.approve", "migration.import.commit"].includes(
          a.name,
        ) &&
        (!a.statuses?.length ||
          a.statuses.includes(record.status || record.legal_status)),
    ).map((a): Action =>
      a.name === "documents.document.archive" && record.archived
        ? { name: "documents.document.unarchive", label: "Aus dem Archiv zurückholen" }
        : a,
    ),
  );
  const related = $derived(
    Object.entries(data.related || {}).filter(
      ([key]) =>
        ![
          "mail_attachments",
          "count_observations",
          "documents",
          "threads",
          "messages",
          "outgoing_messages",
          "timeline",
          "audit_events",
          "lines",
          "price_import_rows",
          "staging_records",
          "import_rows",
          "rows",
          "inventory_count_lines",
          "count_lines",
          "portal_accesses",
          "bank_transactions",
          "candidates",
          "datev_export_items",
          "dunning_events",
          "open_items",
          "archive_entries",
          "cutover_batches",
        ].includes(key),
    ),
  );
  const documents = $derived<Row[]>(data.related?.documents || []);
  const history = $derived((data.related?.history || []) as unknown as HistoryEntry[]);
  /** Quote to order: say why the resulting order is still missing instead of a generic dead end. */
  const relationTitle = (key: string) => (isQuote ? ({ orders: "Daraus entstandener Auftrag", customers: "Kunde" } as Record<string, string>)[key] : undefined) || kin[key]?.title || label(key);
  function relationUrl(key: string, item: Row): string | undefined {
    if (key === "design_variants") return item.planning_project_id && canPlan ? `/studio/${item.planning_project_id}?variant=${item.id}` : undefined;
    if (key === "dispatch_assignments") return areaAllowed("dispatch") ? "/dispatch/" + item.id : item.employee_id && item.employee_id === data.context?.employeeId ? "/assignments/" + item.id : undefined;
    const slug = kin[key]?.slug;
    return slug && item.id && opens(slug) ? `/${slug}/${item.id}` : undefined;
  }
  /** Portal and messages have their own places; reservations and movements are told with their meaning. */
  const relationVisible = (key: string) => !/^(portal_|messages$|threads$|history$|stock_reservations$|stock_movements$)/.test(key) && !(isQuote && ["customers", "orders"].includes(key));
  const relations = $derived(isOrder ? [] : related.filter(([key, items]) => relationVisible(key) && items.length));
  function fieldHref(field: Field) {
    const target = field.reference;
    if (field.type !== "reference" || !record[field.key] || !target) return null;
    return areaAllowed(target) ? `/${target}/${encodeURIComponent(record[field.key])}` : null;
  }
  const rows = (key: string): Row[] => data.related?.[key] || [];

  /* ---------------------------------------------------------- What comes next */
  const step = $derived(isOrder ? nextStep("orders", record, today, (permission) => permitted(data, permission)) : null);
  const door = $derived(step ? orderDoor(step, { record, data, actions: actionList, may: (permission) => permitted(data, permission), opens, canPlan }) : {});
  const facts = $derived(isOrder ? orderFields(record, today) : []);
  // The quote progress panel names and offers the one next step; the head and the menu do not repeat it.
  const quoteNextAction = $derived(isQuote
    ? actionList.find(action => action.name === ({draft:"sales.quote.review",under_review:"sales.quote.approve",approved:"sales.quote.publish",published:quoteExpired?"sales.quote.revise":"sales.quote.accept",rejected:"sales.quote.revise",expired:"sales.quote.revise"} as Record<string,string>)[record.status])
    : undefined);
  // Responsibility and date stay editable in the head where other records have „Bearbeiten“.
  const organize = $derived(actionList.find(action => action.name === "sales.order.organize"));
  // An open document is waiting for its payment; corrections and holds stay available as further steps.
  const paymentStart = $derived.by(() => {
    if (!permitted(data, "finance")) return undefined;
    const openItem = data.summary?.openItem;
    if (openItem) return paymentHref(openItem.kind, openItem.id);
    if (["receivables", "payables"].includes(module.slug) && !["0", "0.00"].includes(String(record.open_amount ?? "0")) && !record.transferred_to_id)
      return paymentHref(module.slug === "receivables" ? "receivable" : "payable", record.id);
    return undefined;
  });
  /** An overdue invoice can be reminded; a running reminder is opened instead of starting a second one. */
  const reminderStep = $derived.by(() => {
    const state = data.summary?.reminderState;
    if (module.slug !== "receivables" || !state) return undefined;
    if (state.case_id) return { href: "/dunning/" + state.case_id, label: "Zahlungserinnerung öffnen" };
    return state.overdue ? { href: "/dunning?" + new URLSearchParams({ create: "1", receivable_id: record.id }), label: "Zahlungserinnerung vorbereiten" } : undefined;
  });
  /** Corrections, holds and endings are exceptions. They never look like the expected next step. */
  const exceptional = new Set(["billing.invoice.correct", "workforce.leave.withdraw", "sales.quote.reject", "finance.receivable.dispute", "finance.dunning.case.block", "finance.dunning.case.close", "workforce.dispatch.draft", "billing.payment.update", "sales.order.cancel", "workforce.dispatch.cancelled", "documents.document.rename", "documents.document.archive"]);
  const ending = /\.(cancel|cancelled|reject|archive|lost)$/;
  /** An approved purchase order waits for its goods; without any stocked product it can only be closed after delivery. */
  const goodsLines = $derived(module.slug === "purchase-orders" ? lineRows.filter((line: Row) => line.product_id) : []);
  const purchaseStep = $derived(module.slug === "purchase-orders" ? actionList.find(action => action.name === (goodsLines.length ? "purchasing.goods.receive" : "purchasing.order.close")) : undefined);
  /** An inquiry moves on by itself as soon as a plan or an offer exists: that is its next step, not the marking of a state. */
  const leading = $derived(module.slug !== "inquiries" || ["quoted", "paused"].includes(record.status) ? undefined
    : (canPlan && ["new", "qualifying"].includes(record.status) ? contextActions.find(action => action.slug === "studio") : undefined) ?? contextActions.find(action => action.slug === "quotes") ?? contextActions[0]);
  /** A task is there to get done; whoever wants to mark the beginning finds that in the menu. */
  const taskDone = $derived(module.slug === "tasks" ? actionList.find(action => action.name.endsWith(".done")) : undefined);
  const primaryAction = $derived(paymentStart || isOrder || quoteNextAction || module.slug === "inquiries" || exceptional.has(actionList[0]?.name) ? undefined : purchaseStep ?? taskDone ?? actionList[0]);
  const secondaryActions = $derived(paymentStart ? actionList : isOrder
    ? actionList.filter(action => action !== organize && action.name !== door.action?.name)
    : quoteNextAction ? actionList.filter(action => action.name !== quoteNextAction.name)
    : actionList.filter(action => action !== primaryAction && !(module.slug === "purchase-orders" && !goodsLines.length && action.name === "purchasing.goods.receive")));
  const menu = $derived.by((): MenuItem[] => {
    const items: MenuItem[] = [];
    // On the phone the head keeps its room for the next step.
    if (organize && !editable) items.push({ label: organize.label, onpick: () => void perform(organize), disabled: actionBusy, narrow: true });
    items.push(...contextActions.slice(0, shownContext).filter(action => action !== leading).map(action => ({ label: action.label, href: actionHref(action), narrow: true })));
    const ways = items.length; items.push(...contextActions.slice(shownContext).map(action => ({ label: action.label, href: actionHref(action) })));
    if (isOrder) for (const way of [create("change-orders", "sales", "Nachtrag anlegen"), create("defects", "orders", "Mangel aufnehmen"), create("tasks", "tasks", "Aufgabe anlegen")]) if (way) items.push(way);
    if (reminderStep) items.push(reminderStep);
    const item = (action: Action): MenuItem => ({ label: action.label, onpick: () => void perform(action), disabled: actionBusy || actionBlocked(action), danger: ending.test(action.name), ...(blockedReason(action) ? { note: blockedReason(action) } : {}) });
    const usual = secondaryActions.filter(action => !ending.test(action.name)).map(item), last = secondaryActions.filter(action => ending.test(action.name)).map(item);
    if (ways && items[ways]) items[ways]!.apart = true;
    if (items.length && usual[0]) usual[0].apart = true;
    if ((items.length || usual.length) && last[0]) last[0].apart = true;
    return [...items, ...usual, ...last];
  });

  /* ---------------------------------------------------- What the head tells */
  const worded = (key: string) => { const text = record[key] ? String(display(record[key], key, data)) : ""; return ["", "—", "Bezeichnung nicht verfügbar"].includes(text) ? "" : text; };
  const customer = $derived(data.summary?.place?.person?.name || (typeof record.customer_name === "string" ? record.customer_name : "") || worded("customer_id"));
  /** Whose record it is and what it belongs to, as links where this person may follow them. */
  const belongs = $derived([
    customer && module.slug !== "customers" ? { label: customer, href: record.customer_id && areaAllowed("customers") ? "/customers/" + record.customer_id : undefined } : null,
    record.supplier_id && module.slug !== "suppliers" ? { label: worded("supplier_id"), href: areaAllowed("suppliers") ? "/suppliers/" + record.supplier_id : undefined } : null,
    record.order_id && !isOrder ? { label: record.order_title || worded("order_id"), href: areaAllowed("orders") ? "/orders/" + record.order_id : undefined } : null,
  ].filter((item): item is { label: string; href: string | undefined } => !!item?.label));
  const deadline = $derived.by(() => {
    const key = isQuote ? "valid_until" : module.slug === "purchase-orders" ? record.confirmed_delivery_date ? "confirmed_delivery_date" : "delivery_date" : "due_date", day = record[key] ? String(record[key]).slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const over = module.slug === "invoices" ? !owed({ ...record, corrected: data.summary?.correction?.complete })
      : ["completed", "done", "cancelled", "paid", "closed", "received", "accepted", "rejected"].includes(record.status) || record.payment_status === "paid", word = dayWord(day, today);
    const name = isQuote ? "Gültig bis" : key.endsWith("delivery_date") ? "Lieferung" : isOrder ? "Zieltermin" : "Fällig";
    return { text: `${name} ${isQuote || !/^\d/.test(word) ? word : isOrder ? word : "am " + word}`, late: !over && daysUntil(day, today) < 0 };
  });
  const amount = $derived(isOrder && Number(record.budget_net) ? currencyAmount(record.budget_net, record.currency || "EUR") + " netto" : documentTotal);
  const summaryText = $derived(typeof record.description === "string" && record.description.trim() && record.description.length <= 160 ? record.description : "");
  /** Pictures only where a plan can stand behind the record. */
  const pictured = $derived(["orders", "quotes", "inquiries", "dispatch", "work-packages"].includes(module.slug) && (isOrder || !!data.pictures?.[record.id]));
  const phoneNumber = $derived(String(data.summary?.place?.person?.phone ?? "").replace(/[^+\d]/g, ""));
</script>

{#snippet ways(list: (Way | undefined)[])}{@const known = list.filter((way): way is Way => !!way)}{#if known.length}<p class="ways">{#each known as way (way.href)}<a class="text-link" href={way.href}>{way.label}</a>{/each}</p>{/if}{/snippet}
{#snippet pageHead(title: string, text = "")}<header class="file-page"><div><h2 id="file-page" tabindex="-1">{title}</h2>{#if text}<p>{text}</p>{/if}</div><a class="btn small" href={address("overview")} onclick={back}><Icon name="back" size={16} />{isOrder ? "Zum Verlauf" : "Zur Übersicht"}</a></header>{/snippet}

{#if fieldOrder}<FieldOrderView {data} />{:else}
<RecordHead {data} id={record.id} slug={module.slug} title={keepDots(recordName(record, data))} person={customer} kind={record.business_unit === "memorial" ? "memorial" : undefined} picture={pictured}>
  {#snippet about()}
    {#each belongs as item (item.label)}<p class="whose">{#if item.href}<a href={item.href}>{keepDots(item.label)}</a>{:else}{keepDots(item.label)}{/if}</p>{/each}
    <p class="line">{#if record.status && module.slug !== "audit"}<Status value={record.status} />{/if}<span>{module.singular}{record.number ? ` ${record.number}` : ""}</span>{#if deadline}<span class:late={deadline.late}>{deadline.text}{deadline.late ? (isQuote ? ", abgelaufen" : ", überfällig") : ""}</span>{/if}{#if amount}<strong>{amount}</strong>{/if}</p>
    {#if summaryText}<p>{summaryText}</p>{/if}
  {/snippet}
  {#snippet actions()}
    {#if module.slug === "dispatch"}<a class="btn" href={"/assignments/" + record.id}>Einsatzansicht öffnen</a>{/if}
    {#if editable}<button class="btn" onclick={() => (editor = true)}><Icon name="edit" size={16} />Bearbeiten</button>{:else if organize}<button class="btn beside" disabled={actionBusy} onclick={() => organize && perform(organize)}><Icon name="user" size={16} />{organize.label}</button>{/if}
    <MoreMenu items={menu} />
    {#each contextActions.slice(0, shownContext).toSorted((a, b) => Number(a === leading) - Number(b === leading)) as action (action.slug)}<a class="btn" class:primary={action === leading} class:beside={action !== leading} href={actionHref(action)}><Icon name="plus" size={16} />{action.label}</a>{/each}
    {#if paymentStart}<a class="btn primary" href={paymentStart}>Zahlung erfassen</a>{:else if primaryAction}<button class="btn primary" disabled={actionBusy || actionBlocked(primaryAction)} title={blockedReason(primaryAction) || undefined} onclick={() => perform(primaryAction)}>{primaryAction.label}</button>{/if}
  {/snippet}
  {#snippet next()}
    {#if step}<NextStep {step} {door} busy={actionBusy} onaction={perform} />
      {#if phoneNumber || data.summary?.place?.map}<p class="reach-now">{#if phoneNumber}<a class="btn" href={"tel:" + phoneNumber}><Icon name="phone" size={18} />Anrufen</a>{/if}{#if data.summary?.place?.map}<a class="btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.summary.place.map)}`} target="_blank" rel="noreferrer"><Icon name="map" size={18} />Route</a>{/if}</p>{/if}{/if}
  {/snippet}
</RecordHead>
{#each data.summary?.warnings || [] as warning}<div class="notice warning"><Icon name="alert" /><div>{typeof warning === "string" ? warning : warning.message}</div></div>{/each}
{#if isQuote && tab === "overview"}{#if data.summary?.planChanges}<QuotePlanChanges plan={data.summary.planChanges} status={record.status} revise={actionList.find(action => action.name === "sales.quote.revise")} {editable} busy={actionBusy} ontake={() => { takePlan = true; editor = true; }} onaction={perform} />{/if}<QuoteProgress {data} actions={actionList} busy={actionBusy} onaction={perform} />{/if}
{#if module.slug === "team" && record.id && permitted(data, "hr")}<nav class="ways mb" aria-label="Personalangaben zu dieser Person"><a class="text-link" href={`/leave-entitlements?employee_id=${record.id}`}>Urlaubsansprüche</a><a class="text-link" href={`/work-schedules?employee_id=${record.id}`}>Arbeitsmodelle</a><a class="text-link" href={`/leave?employee_id=${record.id}`}>Abwesenheiten</a></nav>{/if}
{#if protectedStand && !isQuote && !isOrder}<div class="notice info">
    <Icon name="lock" />
    <div>
      {#if module.slug === "dispatch" && record.status === "confirmed"}Dieser Einsatz ist bestätigt. Zum Ändern „Zur Umplanung öffnen“ wählen, zum Absagen „Einsatz stornieren“.{:else if module.slug === "bank-imports" && record.status === "processing"}{data.summary?.importStuck ? "Das Einlesen wurde unterbrochen. „Erneut einlesen“ startet es neu; dabei wird nichts doppelt gebucht." : "Der Auszug wird gerade eingelesen."}{:else if module.slug === "payments"}{record.status === "allocated" ? "Die Zahlung ist vollständig zugeordnet. Verwendungszweck und Notiz lassen sich noch ändern." : "Ein Teil der Zahlung ist zugeordnet. Den Rest ordnen Sie mit „Zahlung zuordnen“ zu."}{:else if module.slug === "purchase-orders"}{goodsLines.length ? "Die Bestellung ist freigegeben. Artikel, Mengen und Preise bleiben unverändert, Lieferungen buchen Sie als Wareneingang." : "Die Bestellung ist freigegeben und bleibt unverändert. Ihre Positionen sind keine Lagerartikel: Nach der Lieferung „Bestellung abschließen“."}{:else if actionList.length}Dieser Stand ist geschützt. Zum Ändern gibt es „{actionList[0].label}“.{:else if module.slug === "leave" && record.status === "cancelled"}Dieser Antrag gilt nicht mehr. Für einen anderen Zeitraum stellen Sie einen neuen Antrag.{:else if module.slug === "leave"}Über diesen Antrag ist entschieden. Für einen anderen Zeitraum stellen Sie einen neuen Antrag.{:else}Dieser Stand ist abgeschlossen und bleibt unverändert.{/if}
    </div>
  </div>{/if}
{#if isOrder && record.status === "cancelled"}<div class="notice info"><Icon name="lock" /><div>Dieser Auftrag ist storniert{record.cancelled_at ? ` (${display(record.cancelled_at, "date")})` : ""}.{#if record.cancellation_reason}{" "}Grund: {record.cancellation_reason}{/if}</div></div>{/if}
{#if data.summary?.correction?.draft_id}<div class="notice info"><Icon name="file" /><div>Zu dieser Rechnung ist eine Korrektur in Arbeit. <a class="text-link" href={`/invoices/${data.summary.correction.draft_id}`}>Korrekturentwurf öffnen</a></div></div>{:else if data.summary?.correction?.complete}<div class="notice info"><Icon name="check" /><div>Diese Rechnung ist vollständig berichtigt. Soll die Leistung noch berechnet werden, erstellen Sie eine neue Rechnung.</div></div>{/if}
{#if actionError}<div class="notice error" role="alert">
    {actionError}
  </div>{/if}
{#if isOrder}<Registers {facts} pages={partPages} open={tab} onopen={open} />{/if}

<div class="detail-grid file-grid" class:single={trace} id={isOrder ? "order-details" : undefined}>
  <div class="main-column stack">
    {#if tab === "documents"}
      {@render pageHead("Unterlagen")}
      {#if permitted(data, "documents.upload")}<UploadPanel {data} entityType={module.slug} entityId={record.id} />{/if}
      <Shelf {documents} loaded={Array.isArray(data.related?.documents)} {data} {now} />
    {:else if tab === "communication"}
      {@render pageHead("Nachrichten")}
      {#key record.id}<Communication {data} />{/key}
    {:else if tab === "offer"}
      {@render pageHead("Angebot und Umfang")}
      {#if lineRows.length}<Positions lines={lineRows} {record} currency={record.currency || data.settings?.currency || "EUR"} level={3}>{#snippet note()}{#if protectedStand}Mit der Bestätigung verbindlich.{#if create("change-orders", "sales", "")}{" "}Mehr oder weniger Leistung als <a class="text-link" href={createHref("change-orders", downstreamContext)}>Nachtrag</a> erfassen.{/if}{:else}Noch ein Entwurf, alles lässt sich ändern.{/if}{/snippet}</Positions>{/if}
      <Related name="change_orders" items={rows("change_orders")} {data} {now} level={3} hrefOf={(item) => relationUrl("change_orders", item)} create={create("change-orders", "sales", "Nachtrag anlegen")} nothing="Kein Nachtrag. Der vereinbarte Umfang gilt unverändert." />
      <Related name="quotes" items={rows("quotes")} {data} {now} level={3} hrefOf={(item) => relationUrl("quotes", item)} nothing="Dieser Auftrag wurde ohne Angebot angelegt." />
    {:else if tab === "planning"}
      {@render pageHead("Planung")}
      <Related name="planning_projects" items={rows("planning_projects")} {data} {now} level={3} title="Pläne" hrefOf={(item) => relationUrl("planning_projects", item)} nothing="Noch kein Plan. Im Planungsstudio entsteht der Entwurf mit Maßen und Material." />
      {@render ways([permitted(data, "planning") && !rows("planning_projects").length ? { label: "Planung beginnen", href: `/studio?order=${record.id}` } : listOf("studio", "Planungen zu diesem Auftrag öffnen")])}
    {:else if tab === "purchasing"}
      {@render pageHead("Material")}
      <Related name="purchase_orders" items={rows("purchase_orders")} {data} {now} level={3} hrefOf={(item) => relationUrl("purchase_orders", item)} create={create("purchase-orders", "purchasing", "Bestellung anlegen")} nothing="Noch nichts bestellt." />
      {#if data.related?.stock_reservations}<StockReservations items={data.related.stock_reservations} {data} />{/if}
      {@render ways([rows("purchase_orders").length ? listOf("purchase-orders", "Bestellungen zu diesem Auftrag öffnen") : undefined])}
    {:else if tab === "services"}
      {@render pageHead("Ausführung")}
      <Related name="work_packages" items={rows("work_packages")} {data} {now} level={3} hrefOf={(item) => relationUrl("work_packages", item)} create={create("work-packages", "orders", "Arbeitspaket anlegen")} nothing="Noch keine Arbeit eingeplant. Aufmaß, Werkstatt und Montage werden als einzelne Arbeitspakete angelegt." />
      <Related name="dispatch_assignments" items={rows("dispatch_assignments")} {data} {now} level={3} hrefOf={(item) => relationUrl("dispatch_assignments", item)} create={create("dispatch", "dispatch", "Einsatz anlegen")} nothing="Noch niemand eingeteilt." />
      <Related name="defects" items={rows("defects")} {data} {now} level={3} hrefOf={(item) => relationUrl("defects", item)} create={create("defects", "orders", "Mangel aufnehmen")} nothing="Kein Mangel bekannt." />
      {#if rows("work_reports").length}<Related name="work_reports" items={rows("work_reports")} {data} {now} level={3} hrefOf={() => undefined} />{/if}
      {@render ways([rows("work_packages").length ? listOf("work-packages", "Arbeitspakete zu diesem Auftrag öffnen") : undefined, rows("dispatch_assignments").length ? listOf("dispatch", "Einsätze zu diesem Auftrag öffnen") : undefined])}
    {:else if tab === "acceptance"}
      {@render pageHead("Abnahme")}
      <Related name="acceptance_reports" items={rows("acceptance_reports")} {data} {now} level={3} hrefOf={(item) => relationUrl("acceptance_reports", item)} create={create("acceptances", "orders", "Abnahme vorbereiten")} nothing="Noch nicht abgenommen. Die Unterschrift des Kunden wird hier festgehalten." />
      <Related name="delivery_notes" items={rows("delivery_notes")} {data} {now} level={3} hrefOf={(item) => relationUrl("delivery_notes", item)} create={create("deliveries", "orders", "Lieferschein anlegen")} nothing="Kein Lieferschein." />
    {:else if tab === "billing"}
      {@render pageHead("Rechnung")}
      <Related name="invoices" items={rows("invoices")} {data} {now} level={3} hrefOf={(item) => relationUrl("invoices", item)} create={create("invoices", "billing", "Rechnungsentwurf anlegen")} nothing="Noch keine Rechnung. Ein neuer Beleg bleibt Entwurf, bis Sie ihn ausdrücklich ausstellen." />
      {@render ways([rows("invoices").length ? listOf("invoices", "Rechnungen zu diesem Auftrag öffnen") : undefined])}
    {:else}
      {#if isOrder}<section aria-labelledby="record-history"><header class="panel-header"><h2 id="record-history">Verlauf</h2></header>
        {#if permitted(data, "tasks") && record.status !== "cancelled"}<QuickNote target={{ order_id: record.id }} />{/if}
        <History entries={history} {now} onopen={open} /></section>
      {:else}
        {#if module.slug === "tasks"}<TaskContext {record} {data} />{/if}
        {#if module.slug === "jobs"}<JobDiagnosis {record} />{/if}
        {#if ["audit", "document-versions"].includes(module.slug)}<TraceDetails {record} kind={module.slug} />{/if}
        {#if isQuote}<QuoteOutput {data} />{/if}
        {#if module.slug === "invoices"}<InvoiceReadiness {data} {record} onedit={editable ? () => (editor = true) : undefined} />{/if}
        <FinancialDetails {data} />
        {#if data.summary?.paymentUses}<PaymentUses {data} onaction={perform} />{/if}
        {#if module.slug === "fonts"}<FontReference {data} />{/if}
        {#if ["price-imports", "imports"].includes(module.slug)}<ImportReview {data} />{/if}
        {#if module.slug === "imports"}<DriveImportPanel {data} />{/if}
        {#if module.slug === "cutovers"}<CutoverPanel {data} />{/if}
        {#if module.slug === "inventory"}<InventoryCounter {data} />{/if}
        {#if module.slug !== "deliveries" && lineRows.length}<Positions lines={lineRows} {record} currency={record.currency || data.settings?.currency || "EUR"} title={module.slug === "purchase-orders" ? "Bestellte Positionen" : "Leistungsumfang"} />{/if}
        {#if filledFields.length || missingFields.length}<Facts fields={filledFields} empty={missingFields} onfill={editable ? (field) => fill(field.key) : undefined} {record} {data} {now} hrefOf={fieldHref} wide />{/if}
        {#if module.slug === "work-packages" && data.context?.employeeId}<details class="report"><summary class="btn">Arbeitsrückmeldung erfassen</summary><WorkReport {data} initialOrderId={record.order_id} initialWorkPackageId={record.id} /></details>{/if}
        {#if module.slug === "deliveries"}<DeliverySummary rows={lineRows} /><ReceiptDeclaration {record} />{:else if module.slug === "acceptances"}<ReceiptDeclaration {record} acceptance />{/if}
        {#if data.summary?.leaveDecision}<section class="panel" aria-labelledby="leave-decision-title"><header class="panel-header" style="border-bottom:0"><h2 id="leave-decision-title">Für die Entscheidung</h2></header>
          <div class="panel-body">{#if data.summary.leaveDecision.own}<p class="field-help mb">Das ist Ihr eigener Antrag. Genehmigen kann ihn nur eine andere berechtigte Person.</p>{/if}<LeaveDecision decision={data.summary.leaveDecision} employeeId={permitted(data, "hr") ? record.employee_id : undefined} linked={permitted(data, "dispatch")} /></div></section>{/if}
        {#if data.related?.stock_reservations}<StockReservations items={data.related.stock_reservations} {data} />{/if}
        {#if data.related?.stock_movements}<StockMovements items={data.related.stock_movements} {data} />{/if}
        {#each relations as [key, items] (key)}<Related name={key} {items} {data} {now} title={relationTitle(key)} hrefOf={(item) => relationUrl(key, item)} />{/each}
        {#if ["customers", "suppliers"].includes(module.slug) && (!areaAllowed("orders") || !areaAllowed("quotes"))}<p class="field-help">Hier erscheinen nur Vorgänge Ihrer freigegebenen Fachbereiche. Für weitere Angebote oder Aufträge benötigen Sie Leserechte.{#if permitted(data, "reports") || permitted(data, "reports.read")}{" "}<a class="text-link" href="/reports">Finanznachweise in der Auswertung</a>{/if}</p>{/if}
        {#if !trace && history.length}<section aria-labelledby="record-history"><header class="panel-header"><h2 id="record-history">Verlauf</h2></header><History entries={history} {now} onopen={open} first={6} /></section>{/if}
      {/if}
    {/if}
  </div>
  {#if !trace}<aside class="stack">
    {#if isOrder && data.summary?.place}<Place place={data.summary.place} {today} onfill={editable ? fill : undefined} />{/if}
    {#if statusKeys.length && !isOrder || module.slug === "stock"}<section class="panel" aria-labelledby="record-state"><header class="panel-header"><h2 id="record-state">Stand</h2></header>
      <dl class="states">
        {#each statusKeys as key}<div><dt>{key === "artifact_status" && module.slug === "supplier-invoices" ? "Eingangsbeleg" : label(key)}</dt><dd><Status value={record[key]} /></dd></div>{/each}
        {#if module.slug === "stock"}<div><dt>Vorhanden</dt><dd>{display(record.quantity, "quantity")} {display(record.unit)}</dd></div>
          {#if Number(record.reserved_quantity)}<div><dt>Reserviert</dt><dd>{display(record.reserved_quantity, "quantity")} {display(record.unit)}</dd></div>
          <div><dt>Frei</dt><dd>{display(dec(record.quantity ?? 0).minus(record.reserved_quantity).toString(), "quantity")} {display(record.unit)}</dd></div>{/if}{/if}
      </dl></section>{/if}
    {#if isOrder}<Facts fields={filledFields} empty={missingFields} onfill={editable || organize ? (field) => fill(field.key) : undefined} {record} {data} {now} hrefOf={fieldHref} />{/if}
    {#if module.slug === "stock"}<section class="panel" aria-labelledby="record-label"><header class="panel-header"><h2 id="record-label">Lageretikett</h2></header>
      <p class="small mt mb">Mit dem Handy gescannt, öffnet das Etikett diesen Bestand.</p>
      <a class="btn full" data-sveltekit-reload href={`/api/v1/stock/${record.id}/label`} target="_blank" rel="noreferrer"><Icon name="download" size={16} />QR-Etikett öffnen</a></section>{/if}
    {#if module.slug === "documents"}<section class="panel" aria-labelledby="record-file"><header class="panel-header"><h2 id="record-file">Originaldatei</h2></header>
      {#if record.status === "available"}<p class="small mt mb">Die Sicherheitsprüfung ist abgeschlossen.</p>
        <a class="btn full" data-sveltekit-reload download href={`/api/v1/documents/${record.id}/download`}><Icon name="download" size={16} />Original herunterladen</a>
      {:else}<p class="small mt">{["quarantine", "scanning", "pending"].includes(record.status) ? "Die Datei wird noch auf Schadsoftware geprüft. Danach lässt sie sich öffnen." : "Diese Datei lässt sich in ihrem jetzigen Stand nicht öffnen."}</p><button class="btn full mt" onclick={() => refreshAll()}>Prüfstand aktualisieren</button>{/if}</section>{/if}
    {#if module.slug !== "documents" && tab !== "documents"}<Shelf {documents} loaded={Array.isArray(data.related?.documents)} {data} {now} short onall={() => open("documents")} adding={permitted(data, "documents.upload")} />{/if}
    {#if talks && tab !== "communication"}<p class="ways talk"><a class="text-link" href={address("communication")} onclick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); void open("communication"); }}><Icon name="chat" size={18} />Nachrichten und E-Mails</a></p>{/if}
    {#if permitted(data, "portal.publish") && ["customers", "quotes", "invoices", "orders", "documents", "deliveries", "acceptances", "change-orders"].includes(module.slug)}<PortalManagement {data} />{/if}
  </aside>{/if}
</div>
{/if}
{#if editor}<RecordEditor {data} {record} planChanges={takePlan ? data.summary?.planChanges : null} {startAt} onclose={() => { editor = false; takePlan = false; startAt = ""; }} />{/if}
{#if activeAction}<ActionDialog {data} action={activeAction} records={[record]} onclose={() => (activeAction = null)} onsaved={actionSaved} />{/if}

<style>
  .whose { color: var(--ink); font-size: var(--type-card); font-weight: 500; overflow-wrap: anywhere; }
  .whose a { text-decoration: underline; text-decoration-color: var(--line); text-decoration-thickness: 1px; text-underline-offset: 4px; }
  .line { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 20px; }
  .line strong { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  .late { color: var(--danger); }
  .file-grid { grid-template-columns: minmax(0, 1fr) 340px; }
  .file-grid.single { grid-template-columns: minmax(0, 1fr); }
  .file-page { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: -6px; }
  .file-page h2 { font-size: var(--type-list); font-stretch: 104%; line-height: 1.2; outline-offset: 6px; scroll-margin: 90px 0; }
  .file-page p { margin-top: 4px; color: var(--muted); }
  .file-page .btn { flex: none; }
  .ways { display: flex; flex-wrap: wrap; gap: 0 24px; } .ways .text-link { min-height: 44px; }
  .talk { border-block: 1px solid var(--line-soft); }
  .states { margin: 0; } .states > div { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding: 11px 0; border-bottom: 1px solid var(--line-soft); }
  .states dt { color: var(--muted); } .states dd { margin: 0; }
  .report > summary { width: max-content; list-style: none; } .report > summary::-webkit-details-marker { display: none; }
  @media (max-width: 760px) { .report > summary { width: 100%; } }
  .reach-now { display: none; }
  @media (max-width: 760px) { .beside { display: none; } }
  @media (hover: hover) { .whose a:hover { color: var(--forest); text-decoration-color: currentColor; } }
  @media (max-width: 1180px) { .file-grid { grid-template-columns: minmax(0, 1fr) 300px; gap: 40px; } }
  @media (max-width: 1000px) { .file-grid { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) { .reach-now { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin-top: 10px; } .file-page h2 { font-size: 1.5rem; } }
</style>
