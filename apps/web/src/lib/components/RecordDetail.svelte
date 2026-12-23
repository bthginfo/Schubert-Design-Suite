<script lang="ts">
  import {scrollRegion} from '#lib/client/scroll-region.ts';
  import { untrack } from "svelte";
  import LeaveDecision from "./LeaveDecision.svelte";
  import { actionDoneText } from "#lib/client/action-done.ts";
 import StockReservations from './StockReservations.svelte';
  import { dec } from '@schubert/domain';
 import StockMovements from './StockMovements.svelte';
 import TaskContext from './TaskContext.svelte';
 import TraceDetails from './TraceDetails.svelte';
 import JobDiagnosis from './JobDiagnosis.svelte';
 import WorkReport from './WorkReport.svelte';
  import { afterNavigate, refreshAll, goto, replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { createHref, paymentHref } from "#lib/client/create-context.ts";
  import type { AppData, Action, Row, Field } from "#lib/client/types.ts";
  import { currencyAmount } from "#lib/client/finance.ts";
  import {
    advancedInvoiceKeys,
    command,
    display,
    label,
    recordName,
    permitted,
  } from "#lib/client/api.ts";
  import DriveImportPanel from "./DriveImportPanel.svelte";
  import CutoverPanel from "./CutoverPanel.svelte";
  import { noteParts } from "#lib/client/note-links.ts";
  import Icon from "./Icon.svelte";
  import Status from "./Status.svelte";
  import { showSavedToast } from "#lib/client/saved-toast.ts";
  import RecordEditor from "./RecordEditor.svelte";
  import ActionDialog from "./ActionDialog.svelte";
  import DeliverySummary from "./DeliverySummary.svelte";
  import ReceiptDeclaration from "./ReceiptDeclaration.svelte";
  import UploadPanel from "./UploadPanel.svelte";
  import Communication from "./Communication.svelte";
  import PortalManagement from "./PortalManagement.svelte";
  import InventoryCounter from "./InventoryCounter.svelte";
  import ImportReview from "./ImportReview.svelte";
  import FontReference from "./FontReference.svelte";
  import InvoiceReadiness from "./InvoiceReadiness.svelte";
  import FinancialDetails from "./FinancialDetails.svelte";
  import PaymentUses from "./PaymentUses.svelte";
  import FieldOrderView from "./FieldOrderView.svelte";
  import QuoteProgress from "./QuoteProgress.svelte";
  import QuotePlanChanges from "./QuotePlanChanges.svelte";
  import QuoteOutput from "./QuoteOutput.svelte";
  let { data }: { data: AppData } = $props();
  let tab = $state("overview");
  let editor = $state(false);
  let takePlan = $state(false);
  let activeAction: Action | null = $state(null);
  let actionBusy = $state(false);
  let actionError = $state("");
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
  const module = $derived(data.module!);
  const record = $derived(data.detail || {});
  const isOrder = $derived(module.slug === "orders");
  const isQuote = $derived(module.slug === "quotes");
  /** The amount belongs to the name of a document, not to the end of the page. */
  const documentTotal = $derived.by(() => {
    if (!["quotes", "invoices", "supplier-invoices", "purchase-orders", "change-orders"].includes(module.slug)) return "";
    const gross = record.gross_total || record.total_gross, net = record.net_total || record.total_net, currency = record.currency || data.settings?.currency || "EUR";
    return Number(gross) ? `${currencyAmount(gross, currency)} brutto` : Number(net) ? `${currencyAmount(net, currency)} netto` : "";
  });
  // Field roles get a worker view of the order (place, own assignments, open work, time) instead of the office file.
  const fieldOrder = $derived(isOrder && ["Employee", "Workshop"].includes(data.context?.role ?? ""));
  /** Notifications can open the tab they are about, for example a customer message. */
  const wantedTab = $derived(page.url.searchParams.get("tab") || "overview");
  let shownRecordId = $state("");
  $effect(() => {
    if (record.id + wantedTab !== shownRecordId) {
      shownRecordId = record.id + wantedTab;
      // An outdated address may name a tab this role or record does not have.
      tab = untrack(() => tabs).some((item) => item.id === wantedTab) ? wantedTab : "overview";
      editor = false;
      activeAction = null;
      actionError = "";
      }
  });
  // Back from creating the slab a delivery belongs to: the booking goes on where it was left.
  afterNavigate(() => untrack(() => {
    const requested = new URL(window.location.href);
    if (module.slug !== "purchase-orders" || !requested.searchParams.has("receive")) return;
    requested.searchParams.delete("receive");
    const booking = actionList.find((action) => action.name === "purchasing.goods.receive");
    if (booking) void perform(booking);
    void replaceState(requested, page.state).catch(() => {});
  }));
  function areaAllowed(slug: string) {
    return (data.navigation || []).some(
      (item: { slug: string }) => item.slug === slug,
    );
  }
  const downstreamContext = $derived({
    customer_id: module.slug === "customers" ? record.id : record.customer_id,
    order_id: isOrder ? record.id : record.order_id,
    supplier_id: module.slug === "suppliers" ? record.id : record.supplier_id,
    purchase_order_id:
      module.slug === "purchase-orders" ? record.id : undefined,
    inquiry_id: module.slug === "inquiries" ? record.id : undefined,
  });
  const orderAreas = $derived(
    [
      {
        id: "planning",
        name: "Planung",
        slug: "studio",
        icon: "pen",
        label: "Planungen zu diesem Auftrag öffnen",
        description:
          "Entwürfe und Planstände dieses Auftrags im Planungsstudio.",
        permission: "planning",
        create: "",
      },
      {
        id: "services",
        name: "Leistungen",
        slug: "work-packages",
        icon: "briefcase",
        label: "Arbeitspakete zu diesem Auftrag öffnen",
        description:
          "Aufmaß, Werkstatt und Montage als einzelne Arbeitspakete.",
        permission: "orders",
        create: "Arbeitspaket anlegen",
      },
      {
        id: "dispatch",
        name: "Termine & Team",
        slug: "dispatch",
        icon: "calendar",
        label: "Einsätze zu diesem Auftrag öffnen",
        description:
          "Wer wann für diesen Auftrag eingeteilt ist.",
        permission: "dispatch",
        create: "Einsatz anlegen",
      },
      {
        id: "purchasing",
        name: "Einkauf & Material",
        slug: "purchase-orders",
        icon: "box",
        label: "Bestellungen zu diesem Auftrag öffnen",
        description:
          "Bestellungen und reserviertes Material für diesen Auftrag.",
        permission: "purchasing",
        create: "Bestellung anlegen",
      },
      {
        id: "billing",
        name: "Abrechnung",
        slug: "invoices",
        icon: "file",
        label: "Rechnungen zu diesem Auftrag öffnen",
        description:
          "Ein neuer Beleg bleibt Entwurf, bis Sie ihn ausdrücklich ausstellen.",
        permission: "billing",
        create: "Rechnungsentwurf anlegen",
      },
    ].filter((area) =>
      area.slug === "studio"
        ? permitted(data, "planning") || permitted(data, "planning.read")
        : areaAllowed(area.slug),
    ),
  );
  const selectedOrderArea = $derived(
    isOrder ? orderAreas.find((area) => area.id === tab) : undefined,
  );
  const areaRelations: Record<string, string> = { planning: "planning_projects", services: "work_packages", dispatch: "dispatch_assignments", purchasing: "purchase_orders", billing: "invoices" };
  /** Number of the order's own records in a tab, or null when they were not loaded for this role. */
  const areaCount = (id: string) => isOrder && Array.isArray(data.related?.[areaRelations[id]]) ? data.related[areaRelations[id]].length : null;
  function orderAreaHref(slug: string) {
    return slug === "studio"
      ? `/studio?order=${record.id}`
      : `/${slug}?order_id=${record.id}`;
  }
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
            {
              slug: "purchase-orders",
              label: "Bestellung anlegen",
              permission: "purchasing",
            },
            {
              slug: "supplier-invoices",
              label: "Eingangsrechnung erfassen",
              permission: "finance",
            },
          ]
        : module.slug === "purchase-orders"
          ? [
              {
                slug: "supplier-invoices",
                label: "Eingangsrechnung zuordnen",
                permission: "finance",
              },
            ]
          : module.slug === "inquiries" && record.customer_id && !["won", "lost"].includes(record.status)
            ? [
                { slug: "studio", label: "Planung beginnen", permission: "planning", href: "/studio?inquiry_id=" + record.id },
                {
                  slug: "quotes",
                  label: "Angebot aus Anfrage anlegen",
                  permission: "sales",
                },
              ]
            : []
    ).filter(
      (action) =>
        (action.slug === "studio" || areaAllowed(action.slug)) && permitted(data, action.permission),
    ),
  );
  const tabs = $derived(
    isOrder
      ? [
          { id: "overview", name: "Übersicht" },
          ...orderAreas.map((area) => ({ id: area.id, name: area.name })),
          { id: "documents", name: "Dokumente" },
          { id: "communication", name: "Kommunikation" },
          { id: "timeline", name: "Verlauf" },
        ]
      : ["audit", "jobs", "document-versions"].includes(module.slug)
        // A trace is one entry: it has no files, relations or history of its own.
        ? [{ id: "overview", name: "Übersicht" }]
      : [
          { id: "overview", name: "Übersicht" },
          { id: "linked", name: "Verknüpfte Vorgänge" },
          ...(["customers", "suppliers"].includes(module.slug)
            ? [{ id: "communication", name: "Kommunikation" }]
            : []),
          { id: "documents", name: "Dokumente" },
          { id: "timeline", name: "Verlauf" },
        ],
  );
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
  const statusKeys = $derived(
    [
      "status",
      "legal_status",
      "artifact_status",
      "delivery_status",
      "payment_status",
      "planning_status",
      "procurement_status",
      "execution_status",
      "acceptance_status",
      "financial_status",
    ].filter((k) => module.slug !== "audit" && record[k] && !(k === "legal_status" && record.legal_status === record.status)),
  );
  const visibleFields = $derived(
    (module.fields || []).filter((f) => !f.key.includes("status") && !(module.slug === "dunning" && (["receivable_id", "next_due_date"].includes(f.key) || (["fee", "rule_version_id"].includes(f.key) && !Number(record.fee))))).toSorted((a,b)=>{
      const priority=['completion_criteria','notes','description','due_date','order_id','name','title','kind','assigned_to'];
      return ['Employee','Workshop'].includes(data.context?.role??'')?(priority.includes(a.key)?priority.indexOf(a.key):99)-(priority.includes(b.key)?priority.indexOf(b.key):99):0;
    }),
  );
  /** Empty fields shrink to one line, so what is known stands out and what is missing stays visible. */
  const isFilled = (field: Field) => !["", "—"].includes(String(display(record[field.key], field.key, data) ?? ""));
  const filledFields = $derived(visibleFields.filter(isFilled).toSorted((a, b) => Number(a.key === "currency") - Number(b.key === "currency")));
  const emptyFields = $derived(visibleFields.filter((field) => field.key in record && !isFilled(field) && !(module.slug === "invoices" && advancedInvoiceKeys.includes(field.key))));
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
  const documentsLoaded = $derived(Array.isArray(data.related?.documents));
  const documents = $derived(data.related?.documents || []);
  const events = $derived(
    data.related?.timeline || data.related?.audit_events || [],
  );
  const lineRows = $derived(
    module.slug === "inventory"
      ? []
      : record.lines || data.related?.lines || [],
  );
  const relationRoutes: Record<string, string> = {
    quotes: "quotes",
    orders: "orders",
    inquiries: "inquiries",
    work_packages: "work-packages",
    change_orders: "change-orders",
    delivery_notes: "deliveries",
    deliveries: "deliveries",
    acceptance_reports: "acceptances",
    defects: "defects",
    invoices: "invoices",
    payments: "payments",
    purchase_orders: "purchase-orders",
    supplier_invoices: "supplier-invoices",
    stock_items: "stock",
    stock_reservations: "stock",
    sites: "sites",
    grave_plots: "graves",
    graves: "graves",
    documents: "documents",
    tasks: "tasks",
    dispatch_assignments: "dispatch",
    employees: "team",
    notifications: "notifications",
    planning_projects: "studio",
    design_variants: "studio",
    customers: "customers",
  };
  /** Quote → Order: say why the resulting order is still missing instead of a generic dead end. */
  function relationEmpty(key: string) {
    if (isQuote && key === "orders") return "Der Auftrag entsteht mit der dokumentierten Annahme der veröffentlichten Version.";
    return "Noch keine verknüpften Einträge vorhanden.";
  }
  function relationUrl(key: string, item: Row) {
    if (key === "stock_reservations")
      return item.stock_item_id ? "/stock/" + item.stock_item_id : undefined;
    if (key === "design_variants")
      return item.planning_project_id
        ? `/studio/${item.planning_project_id}?variant=${item.id}`
        : undefined;
    if (key === "planning_projects") return "/studio/" + item.id;
    const route = relationRoutes[key];
    return route && item.id ? "/" + route + "/" + item.id : undefined;
  }
  function fieldHref(field: Field) {
    const target = field.reference;
    if (field.type !== "reference" || !record[field.key] || !target)
      return null;
    return (data.navigation || []).some(
      (item: { slug: string }) => item.slug === target,
    )
      ? `/${target}/${encodeURIComponent(record[field.key])}`
      : null;
  }
  function relationColumns(items: Row[]) {
    const preferred = [
      "number",
      "title",
      "name",
      "description",
      "status",
      "legal_status",
      "amount",
      "amount_net",
      "net_total",
      "gross_total",
      "due_date",
      "quantity",
      "activity",
      "starts_at",
      "ends_at",
      "created_at",
    ];
    const hidden = [
      "id",
      "tenant_id",
      "legal_entity_id",
      "created_by",
      "updated_by",
      "payload",
      "snapshot",
      "metadata",
      "version",
      "thread_id",
      "currency",
      "assigned_to",
    ];
    return Object.keys(items[0] || {})
      .filter(
        (key) =>
          !hidden.includes(key) &&
          !key.endsWith("_hash") &&
          typeof items[0][key] !== "object",
      )
      .sort(
        (a, b) =>
          (preferred.includes(a) ? preferred.indexOf(a) : 99) -
          (preferred.includes(b) ? preferred.indexOf(b) : 99),
      )
      .slice(0, 6);
  }
  function relationVisible(key: string) {
    // Portal panel and communication tab show these with their meaning; a second raw table would only repeat them.
    if (/^(portal_|messages$|threads$)/.test(key)) return false;
    // On the quote overview the progress panel and the reference fields already lead to customer and order.
    if (isQuote && tab === "overview" && ["customers", "orders"].includes(key)) return false;
    // The order overview stays short: these records have their own tab with a count.
    if (isOrder && tab === "overview" && ["planning_projects", "change_orders", "purchase_orders", "invoices"].includes(key)) return false;
    if (tab === "linked" || tab === "overview") return true;
    if (tab === "planning")
      return /planning|design|surveys|measurements/.test(key);
    if (tab === "services")
      return /work_packages|lines|change_orders/.test(key);
    if (tab === "dispatch")
      return /dispatch|team|assignment|resource/.test(key);
    if (tab === "purchasing")
      return /purchase|supplier|stock|material|goods/.test(key);
    if (tab === "billing")
      return /invoice|payment|receivable|payable/.test(key);
    if (tab === "communication")
      return /message|thread|publication|portal/.test(key);
    return false;
  }
  const relationNames: Record<string, string> = {
    portal_accesses: "Kundenzugänge",
    threads: "Gespräche",
    outgoing_messages: "E-Mail-Ausgang",
    goods_receipts: "Wareneingänge",
    receivables: "Forderungen",
    payables: "Verbindlichkeiten",
    work_packages: "Arbeitspakete",
    inquiries:"Anfragen",quotes:"Angebote",orders:"Aufträge",work_reports:"Arbeitsrückmeldungen",
    customers: "Kunde",
    change_orders: "Nachträge",
    delivery_notes: "Lieferungen",
    acceptance_reports: "Abnahmen",
    purchase_orders: "Bestellungen",
    invoices: "Rechnungen",
    supplier_invoices: "Eingangsrechnungen",
    stock_items: "Lagerbestand",
    stock_reservations: "Reservierungen",
    dispatch_assignments: "Einsätze",
    planning_projects: "Planungsprojekte",
    design_variants: "Planungsvarianten",
    grave_plots: "Grabstätten",
    audit_events: "Änderungsnachweise",
    messages: "Nachrichten",
    time_segments: "Zeitintervalle",
    time_allocations: "Zeitzuordnungen",
    rows: "Importzeilen",
    price_import_rows: "Preisvergleich",
    staging_records: "Prüfdatensätze",
    portal_publications: "Portalveröffentlichungen",
  };

  type OrderStep = { title: string; detail: string; label?: string; href?: string; action?: Action; owner?: string };
  const orderStep = $derived.by((): OrderStep | null => {
    if (!isOrder) return null;
    const briefing = data.summary?.orderHandoff;
    const owner = briefing?.owner_name;
    const plans = briefing?.plans || [];
    const canPlan = orderAreas.some(area => area.slug === "studio");
    const planHref = plans.length === 1 ? "/studio/" + plans[0].id : orderAreaHref("studio");
    const work = (data.related.work_packages || []).filter(item => ["open","in_progress"].includes(item.status));
    const current = work.find(item => item.status === "in_progress") ?? work[0];
    const assignment = briefing?.assignment;
    const confirm = actionList.find(item => item.name === "sales.order.confirm");
    const complete = actionList.find(item => item.name === "sales.order.complete");
    if (record.status === "draft") {
      return { title: "Auftrag bestätigen", detail: "Der Auftrag steht noch als Entwurf.", owner,
        ...(confirm ? { action: confirm, label: confirm.label } : {}) };
    }
    if (["cancelled","deleted","archived","closed"].includes(record.status)) {
      return { title: "Auftragsverlauf ansehen", detail: "Die bisherigen Schritte stehen in der Akte.", owner,
        label: "Verlauf öffnen" };
    }
    if (record.status === "completed") {
      const billing = orderAreas.some(area => area.slug === "invoices");
      return { title: billing ? "Abrechnung prüfen" : "Auftrag abgeschlossen",
        detail: billing ? "Rechnungsstände und offene Entwürfe zum Auftrag prüfen." : "Die zugehörigen Unterlagen stehen in der Akte.", owner,
        ...(billing ? { label: "Abrechnung öffnen", href: orderAreaHref("invoices") } : {}) };
    }
    if (current && canPlan && ["survey","planning"].includes(current.kind)) {
      return { title: current.kind === "survey" ? (current.status === "in_progress" ? "Aufmaß in Arbeit" : "Aufmaß offen") : "Planung bearbeiten",
        detail: current.kind === "survey" ? "Die Aufmaßangaben zum Arbeitspaket ergänzen." : "Den Entwurf zum Arbeitspaket weiterführen.",
        owner: current.assigned_name || owner, label: plans.length === 1 ? "Plan öffnen" : "Auftragsplanung öffnen", href: planHref };
    }
    if (assignment && (!current || !assignment.work_package_id || assignment.work_package_id === current.id)) {
      if (assignment.status === "draft") {
        const canDispatch = permitted(data, "dispatch");
        return { title: canDispatch ? "Einsatz bestätigen" : "Einsatz noch nicht bestätigt", detail: assignment.title + " · " + display(assignment.starts_at, "starts_at") + (canDispatch ? "" : " · Termin kann sich noch ändern"),
          owner: assignment.employee_name, label: "Einsatz öffnen", href: (canDispatch ? "/dispatch/" : "/assignments/") + assignment.id };
      }
      return { title: "Einsatz vorbereiten", detail: assignment.title + " · " + display(assignment.starts_at, "starts_at"),
        owner: assignment.employee_name, label: "Einsatz öffnen", href: "/assignments/" + assignment.id };
    }
    if (current) {
      const canDispatch = permitted(data, "dispatch") && orderAreas.some(area => area.slug === "dispatch");
      if (!assignment && canDispatch && ["confirmed","in_progress"].includes(record.status) &&
        ["survey","cutting","workshop","transport","assembly","rework","service"].includes(current.kind)) {
        return { title: "Einsatz einteilen", detail: "Für „" + current.name + "“ einen Termin und die Person festlegen.",
          owner: current.assigned_name || owner, label: "Einsatz anlegen", href: createHref("dispatch", downstreamContext) };
      }
      return { title: current.name, detail: current.status === "in_progress" ? "Das Arbeitspaket ist in Arbeit." : "Das Arbeitspaket ist offen.",
        owner: current.assigned_name || owner, ...(areaAllowed("work-packages") ? { label: "Arbeitspaket öffnen", href: "/work-packages/" + current.id } : {}) };
    }
    if (complete && data.related.work_packages?.length && data.related.work_packages.every(item => item.status === 'done')) {
      return { title: "Abschluss prüfen", detail: "Die angezeigten Arbeitspakete sind erledigt.", owner, action: complete, label: complete.label };
    }
    if (canPlan && plans.length && ["in_planning", "changed_after_release"].includes(record.planning_status)) {
      return { title: "Planung weiterführen", detail: record.planning_status === "changed_after_release" ? "Der Plan wurde nach der Freigabe geändert und braucht eine neue Freigabe." : "Der Plan ist noch nicht zur Fertigung freigegeben.", owner,
        label: plans.length === 1 ? "Plan öffnen" : "Auftragsplanung öffnen", href: planHref };
    }
    return { title: "Nächsten Schritt abstimmen", detail: "Legen Sie die nächste Leistung für diesen Auftrag fest.", owner,
      ...(areaAllowed("work-packages") && permitted(data, "orders")
        ? { label: "Arbeitspaket anlegen", href: createHref("work-packages", downstreamContext) }
        : { label: "Übersicht prüfen", href: "#order-details" }) };
  });
  // The quote progress panel names and offers the one next step; the header and side list do not repeat it.
  const quoteNextAction = $derived(isQuote && tab === "overview"
    ? actionList.find(action => action.name === ({draft:"sales.quote.review",under_review:"sales.quote.approve",approved:"sales.quote.publish",published:quoteExpired?"sales.quote.revise":"sales.quote.accept",rejected:"sales.quote.revise",expired:"sales.quote.revise"} as Record<string,string>)[record.status])
    : undefined);
  // Responsibility and date stay editable in the header where other records have „Bearbeiten“.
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
  /** Corrections and holds are exceptions. They never look like the expected next step. */
  const exceptional = new Set(["billing.invoice.correct", "workforce.leave.withdraw", "sales.quote.reject", "finance.receivable.dispute", "finance.dunning.case.block", "finance.dunning.case.close", "workforce.dispatch.draft", "billing.payment.update"]);
  /** An approved purchase order waits for its goods; without any stocked product it can only be closed after delivery. */
  const goodsLines = $derived(module.slug === "purchase-orders" ? lineRows.filter((line: Row) => line.product_id) : []);
  /** Without the right to see prices the columns would only hold dashes. */
  const linePrices = $derived(lineRows.some((line: Row) => "unit_price" in line || "net_amount" in line));
  const purchaseStep = $derived(module.slug === "purchase-orders" ? actionList.find(action => action.name === (goodsLines.length ? "purchasing.goods.receive" : "purchasing.order.close")) : undefined);
  const primaryAction = $derived(paymentStart || isOrder || quoteNextAction || exceptional.has(actionList[0]?.name) ? undefined : purchaseStep ?? actionList[0]);
  const secondaryActions = $derived(paymentStart ? actionList : isOrder
    ? actionList.filter(action => action !== organize && (tab !== "overview" || action.name !== orderStep?.action?.name))
    : quoteNextAction ? actionList.filter(action => action.name !== quoteNextAction.name)
    : actionList.filter(action => action !== primaryAction && !(module.slug === "purchase-orders" && !goodsLines.length && action.name === "purchasing.goods.receive")));
  const relationTitle = (key: string) => isQuote ? ({orders:"Daraus entstandener Auftrag",customers:"Kunde"} as Record<string,string>)[key] || relationNames[key] || label(key) : relationNames[key] || label(key);
</script>

{#snippet relationTable(key: string, items: Row[])}<div class="table-scroll" use:scrollRegion={relationTitle(key)}>
              <table class="data-table">
                <thead
                  ><tr
                    >{#each relationColumns(items) as col}<th>{label(col)}</th
                      >{/each}</tr
                  ></thead
                ><tbody
                  >{#each items as item}<tr
                      >{#each relationColumns(items) as col, index}<td
                          >{#if col.includes("status")}<Status
                              value={item[col]}
                            />{:else if index === 0 && relationUrl(key, item)}<a
                              class="text-link"
                              href={relationUrl(key, item)}
                              >{col === "id"
                                ? recordName(item)
                                : display(item[col], col, data)}</a
                            >{:else}{display(item[col], col, data)}{/if}</td
                        >{/each}</tr
                    >{/each}</tbody
                >
              </table>
            </div>{/snippet}
{#if fieldOrder}<FieldOrderView {data} />{:else}
<div class="page-heading">
  <div>
    <div class="heading-line"><h1>{recordName(record,data)}</h1>{#if record.status && module.slug !== "audit"}<Status value={record.status}/>{/if}</div>
    <p>
      {module.singular}{record.number ? ` ${record.number}` : ""}{#if documentTotal}<span class="heading-total">{documentTotal}</span>{/if}{typeof record.description === "string" && record.description.trim() && record.description.length <= 160 ? ` · ${record.description}` : ""}
    </p>
  </div>
  <div class="page-heading-actions">
    {#if module.slug === "dispatch" && tab === "overview"}<a class="btn" href={"/assignments/" + record.id}><Icon name="eye" size={16}/>Einsatzansicht öffnen</a>{/if}
    {#if editable}<button class="btn" onclick={() => (editor = true)}
        ><Icon name="edit" size={15} />Bearbeiten</button
      >{/if}{#if organize}<button class="btn" disabled={actionBusy} onclick={() => organize && perform(organize)}><Icon name="user" size={15} />{organize.label}</button>{/if}{#if module.slug === "inquiries"}{#each contextActions as action}<a class="btn" href={actionHref(action)}><Icon name="plus" size={15} />{action.label}</a>{/each}{/if}{#if paymentStart}<a class="btn primary" href={paymentStart}>Zahlung erfassen<Icon name="arrow" size={16}/></a>{:else if primaryAction}<button
        class="btn primary"
        disabled={actionBusy || actionBlocked(primaryAction)}
        title={blockedReason(primaryAction) || undefined}
        onclick={() => perform(primaryAction)}
        >{primaryAction.label}<Icon name="arrow" size={16} /></button
      >{/if}
  </div>
</div>
{#if data.summary?.warnings?.length}{#each data.summary.warnings as warning}<div
      class="notice warning"
    >
      <Icon name="alert" />
      <div>{typeof warning === "string" ? warning : warning.message}</div>
    </div>{/each}{/if}
{#if isQuote && tab === "overview"}{#if data.summary?.planChanges}<QuotePlanChanges plan={data.summary.planChanges} status={record.status} revise={actionList.find(action => action.name === "sales.quote.revise")} {editable} busy={actionBusy} ontake={() => { takePlan = true; editor = true; }} onaction={perform} />{/if}<QuoteProgress {data} actions={actionList} busy={actionBusy} onaction={perform} />{/if}
{#if module.slug === "team" && record.id && permitted(data, "hr")}<nav class="hr-links" aria-label="Personalangaben zu dieser Person"><a class="btn small" href={`/leave-entitlements?employee_id=${record.id}`}>Urlaubsansprüche</a><a class="btn small" href={`/work-schedules?employee_id=${record.id}`}>Arbeitsmodelle</a><a class="btn small" href={`/leave?employee_id=${record.id}`}>Abwesenheiten</a></nav>{/if}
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
{#if isOrder && tab === "overview" && orderStep}
  <section class="panel order-next" aria-labelledby="order-next-heading">
    <div>
      <div class="order-next-kicker"><span>Nächster Schritt</span></div>
      <h2 id="order-next-heading">{orderStep.title}</h2>
      <p>{orderStep.detail}</p>
      <p class="order-next-owner"><Icon name="user" size={15}/>{orderStep.owner ? "Zuständig: " + orderStep.owner : "Zuständigkeit offen"}</p>
    </div>
    {#if orderStep.action}<button class="btn primary" disabled={actionBusy} onclick={() => orderStep?.action && perform(orderStep.action)}>{orderStep.label}<Icon name="arrow" size={16}/></button>
    {:else if orderStep.href}<a class="btn primary" href={orderStep.href}>{orderStep.label}<Icon name="arrow" size={16}/></a>
    {:else if orderStep.label}<button class="btn" onclick={() => tab = "timeline"}>{orderStep.label}<Icon name="arrow" size={16}/></button>{/if}
  </section>
{/if}
{#if tabs.length > 1}<nav class="tabs" aria-label="Bereiche der Akte">
  {#each tabs as item}<button
      class="tab"
      class:active={tab === item.id}
      onclick={() => (tab = item.id)}
      aria-current={tab === item.id ? "page" : undefined}
      >{item.name}{#if item.id === "documents" && documents.length}<span
          class="count">{documents.length}</span
        >{:else if areaCount(item.id)}<span class="count">{areaCount(item.id)}</span>{/if}</button
    >{/each}
</nav>{/if}
{#if tab === "overview" && !isOrder && contextActions.length && module.slug !== "inquiries"}<nav
    class="record-context-actions inline-actions mb"
    aria-label="Mit diesem Vorgang weiterarbeiten"
  >
    {#each contextActions as action}<a
        class="btn small"
        href={actionHref(action)}
        ><Icon name="plus" size={15} />{action.label}</a
      >{/each}
  </nav>{/if}
{#if tab==='linked'&&['customers','suppliers'].includes(module.slug)&&(!areaAllowed('orders')||!areaAllowed('quotes'))}<div class="notice info"><div>Hier erscheinen nur Vorgänge Ihrer freigegebenen Fachbereiche. Für weitere Angebots- oder Auftragsakten benötigen Sie entsprechende Leserechte.{#if permitted(data,'reports')||permitted(data,'reports.read')}{' '}<a class="text-link" href="/reports">Berechtigte Finanznachweise in der Auswertung prüfen</a>{/if}</div></div>{/if}
<div class="detail-grid" id={isOrder ? "order-details" : undefined}>
  <div class="main-column stack">
    {#if selectedOrderArea}<section class="panel">
        <header class="panel-header">
          <div>
            <h2>{selectedOrderArea.name} für diesen Auftrag</h2>
            <p>{selectedOrderArea.description}</p>
          </div>
        </header>
        <div class="panel-body">
          <div class="inline-actions">
            {#if selectedOrderArea.create && permitted(data, selectedOrderArea.permission)}<a
                class="btn primary"
                href={createHref(selectedOrderArea.slug, downstreamContext)}
                ><Icon name="plus" size={16} />{selectedOrderArea.create}</a
              >{/if}{#if !selectedOrderArea.create || areaCount(selectedOrderArea.id) !== 0}<a class="btn" href={orderAreaHref(selectedOrderArea.slug)}
              >{selectedOrderArea.label}<Icon name="arrow" size={16} /></a
            >{/if}
          </div>
        </div>
        {#if areaCount(selectedOrderArea.id)}{@render relationTable(areaRelations[selectedOrderArea.id], data.related[areaRelations[selectedOrderArea.id]])}{/if}
      </section>{/if}
    {#if tab==='overview'&&module.slug==='tasks'}<TaskContext {record} {data}/>{/if}
    {#if tab==='overview'&&module.slug==='jobs'}<JobDiagnosis {record}/>{/if}
    {#if tab==='overview'&&['audit','document-versions'].includes(module.slug)}<TraceDetails {record} kind={module.slug}/>{/if}

    {#if tab === "overview" && isQuote}<QuoteOutput {data} />{/if}
    {#if tab === "overview" && module.slug === "invoices"}<InvoiceReadiness {data} {record} onedit={editable ? () => (editor = true) : undefined} />{/if}
    {#if tab === "overview"}<FinancialDetails {data} />{/if}
    {#if tab === "overview" && data.summary?.paymentUses}<PaymentUses {data} onaction={perform} />{/if}
    {#if tab === "overview" && module.slug === "fonts"}<FontReference
        {data}
      />{/if}
    {#if tab === "overview" && ["price-imports", "imports"].includes(module.slug)}<ImportReview
        {data}
      />{/if}
    {#if tab === "overview" && module.slug === "imports"}<DriveImportPanel
        {data}
      />{/if}
    {#if tab === "overview" && module.slug === "cutovers"}<CutoverPanel
        {data}
      />{/if}
    {#if tab === "overview" && module.slug === "inventory"}<InventoryCounter
        {data}
      />{/if}
    {#if tab === "overview" && visibleFields.length}<section class="panel">
        <header class="panel-header">
          <h2>Angaben im Überblick</h2>
          {#if record.version}<span class="small muted"
              >Version {record.version}</span
            >{/if}
        </header>
        <div class="panel-body">
          <dl class="definition-list">
            {#each filledFields as field}<div
                class:full={field.type === "textarea"}
              >
                <dt>{field.label.replace(/ \(z\. B\..*\)$/, "")}{field.internal ? " · intern" : ""}</dt>
                <dd>
                  {#if fieldHref(field)}<a
                      class="text-link"
                      href={fieldHref(field)!}
                      >{display(record[field.key], field.key, data)}<Icon
                        name="arrow"
                        size={13}
                      /></a
                    >{:else if field.type === "textarea"}{#each noteParts(display(record[field.key], field.key, data)) as part}{#if part.href}<a class="text-link" href={part.href}>{part.text}<Icon name="arrow" size={13} /></a>{:else}{part.text}{/if}{/each}{:else}{field.type === "money"
                      ? currencyAmount(
                          record[field.key],
                          record.currency || "EUR",
                        )
                      : display(
                          record[field.key],
                          field.type === "date" ? "date" : field.key,
                          data,
                        )}{/if}
                </dd>
              </div>{/each}
          </dl>
          {#if emptyFields.length}<p class="empty-fields"><span>Noch ohne Angabe:</span> {emptyFields.map((field: Field) => field.label).join(", ")}</p>{/if}
          <div class="record-meta">
            <span>Erstellt {display(record.created_at, "created_at")}</span
            ><span
              >Zuletzt geändert {display(record.updated_at, "updated_at")}</span
            >
          </div>
        </div>
      </section>{/if}
    {#if tab==='overview'&&module.slug==='work-packages'&&data.context?.employeeId}<details class="panel"><summary class="panel-header">Arbeitsrückmeldung erfassen</summary><WorkReport {data} initialOrderId={record.order_id} initialWorkPackageId={record.id}/></details>{/if}
    {#if tab === "overview" && module.slug === "deliveries"}<DeliverySummary
        rows={lineRows}
      /><ReceiptDeclaration
        {record}
      />{:else if tab === "overview" && module.slug === "acceptances"}<ReceiptDeclaration
        {record}
        acceptance
      />{/if}
    {#if tab === "overview" && data.summary?.leaveDecision}<section class="panel" aria-labelledby="leave-decision-title">
        <header class="panel-header"><h2 id="leave-decision-title">Für die Entscheidung</h2></header>
        <div class="panel-body">{#if data.summary.leaveDecision.own}<p class="field-help mb">Das ist Ihr eigener Antrag. Genehmigen kann ihn nur eine andere berechtigte Person.</p>{/if}<LeaveDecision decision={data.summary.leaveDecision} employeeId={permitted(data, "hr") ? record.employee_id : undefined} linked={permitted(data, "dispatch")} /></div>
      </section>{/if}
    {#if module.slug !== "deliveries" && ["overview", "services", "billing"].includes(tab) && lineRows.length}<section
        class="panel"
      >
        <header class="panel-header">
          <h2>{module.slug === "purchase-orders" ? "Bestellte Positionen" : "Leistungsumfang"}</h2>
          <span class="count">{lineRows.length} {lineRows.length === 1 ? "Position" : "Positionen"}</span>
        </header>
        {#if isOrder && protectedStand}<p class="scope-note"><Icon name="lock" size={14} /><span>Mit der Bestätigung verbindlich.{#if areaAllowed("change-orders") && permitted(data, "orders")}{" "}Mehr- oder Minderleistung als <a class="text-link" href={createHref("change-orders", downstreamContext)}>Nachtrag</a> erfassen.{/if}</span></p>{/if}
        <div class="table-scroll line-cards" use:scrollRegion={'Positionen'}>
          <table class="data-table">
            <thead
              ><tr
                ><th>{module.slug === "purchase-orders" ? "Artikel" : "Leistung"}</th><th class="number">Menge</th><th>Einheit</th
                >{#if linePrices}<th class="number">Einzelpreis netto</th><th class="number"
                  >Steuer</th
                ><th class="number">Nettobetrag</th>{/if}</tr
              ></thead
            ><tbody
              >{#each lineRows as line}{#if ["heading", "text"].includes(line.line_type)}<tr
                    ><td colspan={linePrices ? 6 : 3}
                      >{#if line.line_type === "heading"}<strong
                          >{line.description}</strong
                        >{:else}<span style="white-space:pre-wrap"
                          >{line.description}</span
                        >{/if}</td
                    ></tr
                  >{:else if line.line_type === "subtotal"}{#if linePrices}<tr
                    ><th colspan="5" scope="row"
                      >{line.description || "Zwischensumme"}</th
                    ><td class="number"
                      ><strong
                        >{currencyAmount(
                          line.net_amount,
                          record.currency || data.settings?.currency || "EUR",
                        )}</strong
                      ></td
                    ></tr
                  >{/if}{:else}<tr
                    ><td
                      ><strong>{line.description}</strong
                      >{#if line.optional}<div class="record-subtitle">
                          Optional · {line.selected
                            ? "im Umfang enthalten"
                            : "nicht ausgewählt"}
                        </div>{/if}{#if line.received_quantity !== undefined}<div class="record-subtitle">{display(line.received_quantity, "quantity")} von {display(line.quantity, "quantity")} erhalten</div>{/if}{#if line.price_version_id}<div
                          class="record-subtitle"
                        >
                          Konkreter freigegebener Preisstand gebunden
                        </div>{/if}{#if line.cost_review_required}<div
                          class="field-help"
                        >
                          Interne Kalkulationsgrundlage nach geänderter Position
                          neu prüfen.
                        </div>{/if}</td
                    ><td class="number" data-label="Menge">{display(line.quantity, "quantity")}</td
                    ><td data-label="Einheit">{display(line.unit)}</td>{#if linePrices}<td class="number" data-label="Einzelpreis netto"
                      >{currencyAmount(
                        line.unit_price,
                        record.currency || data.settings?.currency || "EUR",
                      )}</td
                    ><td class="number" data-label="Steuer"
                      >{line.tax_rate !== null &&
                      line.tax_rate !== undefined &&
                      line.tax_rate !== ""
                        ? Number(line.tax_rate).toLocaleString("de-DE", {
                            maximumFractionDigits: 4,
                          }) + " %"
                        : "—"}</td
                    ><td class="number" data-label="Nettobetrag"
                      >{currencyAmount(
                        line.net_amount ?? line.total_net,
                        record.currency || data.settings?.currency || "EUR",
                      )}</td
                    >{/if}</tr
                  >{/if}{/each}</tbody
            >
          </table>
        </div>
        {#if ["net_total", "gross_total", "total_net", "total_gross"].some((key) => record[key] !== null && record[key] !== undefined)}<footer
            class="panel-footer"
          >
            <span class="small muted"
              >Verbindliche Berechnung des gespeicherten Stands</span
            >
            <div>
              <span class="small muted"
                >Netto {currencyAmount(
                  record.net_total ?? record.total_net,
                  record.currency || data.settings?.currency || "EUR",
                )}{" · "}</span><strong
                >{currencyAmount(
                  record.gross_total ?? record.total_gross,
                  record.currency || data.settings?.currency || "EUR",
                )} brutto</strong
              >
            </div>
          </footer>{/if}
      </section>{/if}
    {#if tab === "documents"}{#if permitted(data, "documents.upload")}<UploadPanel
          {data}
          entityType={module.slug}
          entityId={record.id}
        />{/if}
      <section class="panel">
        <header class="panel-header">
          <h2>Verknüpfte Dokumente</h2>
          {#if documentsLoaded}<span class="count">{documents.length}</span
            >{/if}
        </header>
        <div class="panel-body">
          {#each documents as document}<div class="file-row">
              <Icon name="file" />
              <div class="file-info">
                <h3>{recordName(document)}</h3>
                <p>
                  {display(
                    document.created_at,
                    "created_at",
                  )}{document.revision_id ? " · Revisionsgebunden" : ""}
                </p>
                <Status value={document.scan_status || document.status} />
              </div>
              {#if ["clean", "released", "available", "archived"].includes(document.scan_status || document.status)}<a
                  class="btn small"
                  data-sveltekit-reload
                  download
                  href={`/api/v1/documents/${document.id}/download`}
                  ><Icon name="download" size={16} />Download</a
                >{:else}{#if permitted(data, "documents")}<a
                    class="text-link"
                    href={`/documents/${document.id}`}
                    >Prüfstatus<Icon name="chevron" size={15} /></a
                  >{:else}<span class="field-help">Prüfung läuft</span
                  >{/if}{/if}
            </div>{/each}{#if !documents.length}<div
              class="empty-state compact"
            >
              <div class="empty-icon"><Icon name="file" /></div>
              <h3>
                {documentsLoaded
                  ? "Noch keine Dokumente verknüpft"
                  : "Dokumentübersicht hier nicht geladen"}
              </h3>
              <p>
                {documentsLoaded
                  ? "Fügen Sie Originale, Fotos oder Nachweise über den Upload hinzu."
                  : "Durchsuchen Sie den Dokumentbereich oder fügen Sie einen Nachweis zu diesem Vorgang hinzu."}
              </p>
              {#if !documentsLoaded && areaAllowed("documents")}<a
                  class="btn"
                  href="/documents"
                  >Dokumente durchsuchen<Icon name="arrow" size={15} /></a
                >{/if}
            </div>{/if}
        </div>
      </section>{:else if tab === "timeline"}<section class="panel">
        <header class="panel-header"><h2>Nachvollziehbarer Verlauf</h2></header>
        <div class="panel-body">
          {#each events as event}<article class="timeline-item">
              <h3>
                {event.label ||
                  event.action ||
                  event.event_type ||
                  event.command_name ||
                  event.type}
              </h3>
              <p>
                {display(event.occurred_at || event.created_at, "occurred_at")} ·
                {event.actor_name || "Berechtigter Akteur"}
              </p>
              {#if event.reason}<p>
                  {event.reason}
                </p>{/if}{#if event.aggregate_version || event.version}<p>
                  Version {event.aggregate_version || event.version}
                </p>{/if}
            </article>{/each}{#if !events.length}<div
              class="empty-state compact"
            >
              <Icon name="clock" size={28} />
              <h3>Noch kein sichtbarer Verlauf</h3>
              <p>
                Geschäftliche Änderungen und Freigaben werden mit dem jeweiligen
                Stand dokumentiert.
              </p>
            </div>{/if}
        </div>
      </section>{:else}
      {#if ['overview','linked','purchasing'].includes(tab)&&data.related?.stock_reservations}<StockReservations items={data.related.stock_reservations} {data}/>{/if}
      {#if tab==='overview'&&data.related?.stock_movements}<StockMovements items={data.related.stock_movements} {data}/>{/if}
    {#each related.filter(([key, items]) => !['stock_reservations','stock_movements'].includes(key) && relationVisible(key) && !(selectedOrderArea && key === areaRelations[selectedOrderArea.id]) && (items.length || (tab !== "overview" && !selectedOrderArea))) as [key, items]}<section
          class="panel"
        >
          <header class="panel-header">
            <h2>{relationTitle(key)}</h2>
            <span class="count">{items.length}</span>
          </header>
          {#if items.length}{@render relationTable(key, items)}{:else}<div class="empty-state compact">
              <p>{relationEmpty(key)}</p>
            </div>{/if}
        </section>{/each}
      {#if tab === "communication"}{#key record.id}<Communication
            {data}
          />{/key}{/if}
      {#if tab !== "overview" && tab !== "communication" && !related.some( ([key]) => relationVisible(key) ) && !selectedOrderArea}<div
          class="panel"
        >
          <div class="empty-state compact">
            <div class="empty-icon"><Icon name="link" /></div>
            <h3>Verknüpfungen über die Angaben öffnen</h3>
            <p>
              In der Übersicht führen verknüpfte Angaben direkt zum Kunden,
              Auftrag oder Lieferanten. Dort finden Sie die zugehörigen
              Arbeitsbereiche.
            </p>
            <button class="btn" onclick={() => (tab = "overview")}
              >Zur Übersicht<Icon name="arrow" size={15} /></button
            >
          </div>
        </div>{/if}
    {/if}
  </div>
  <aside class="stack">
    {#if module.slug !== "audit"}<section class="panel">
      <header class="panel-header"><h2>Aktueller Stand</h2></header>
      <div class="panel-body">
        <dl class="status-rows">
          {#each statusKeys as key}<div>
              <dt>{key === "artifact_status" && module.slug === "supplier-invoices" ? "Eingangsbeleg" : label(key)}</dt>
              <dd><Status value={record[key]} /></dd>
            </div>{/each}{#if !statusKeys.length}<p class="small muted">
              Noch kein gesonderter Arbeitsstatus.
            </p>{/if}{#if module.slug === "stock"}<div><dt>Vorhanden</dt><dd>{display(record.quantity, "quantity")} {display(record.unit)}</dd></div>
            {#if Number(record.reserved_quantity)}<div><dt>Reserviert</dt><dd>{display(record.reserved_quantity, "quantity")} {display(record.unit)}</dd></div>
            <div><dt>Frei</dt><dd>{display(dec(record.quantity ?? 0).minus(record.reserved_quantity).toString(), "quantity")} {display(record.unit)}</dd></div>{/if}{/if}{#if record.due_date}<div>
              <dt>{(module.fields || []).find((field) => field.key === "due_date")?.label ?? "Fällig am"}</dt>
              <dd>{display(record.due_date, "due_date")}</dd>
            </div>{/if}
        </dl>
      </div>
    </section>{/if}
    {#if secondaryActions.length || reminderStep}<section class="panel">
        <header class="panel-header"><h2>Weitere Schritte</h2></header>
        <div class="panel-body stack action-menu" style="gap:10px">
          {#if reminderStep}<a class="btn" href={reminderStep.href}>{reminderStep.label}<Icon name="arrow" size={15} /></a>{/if}
          {#each secondaryActions as action}<button
              class="btn"
              disabled={actionBusy || actionBlocked(action)}
              onclick={() => perform(action)}
              >{action.label}<Icon name="arrow" size={15} /></button
            >{#if module.slug === "stock" && blockedReason(action)}<p class="field-help">{blockedReason(action)}</p>{/if}{/each}
        </div>
      </section>{/if}{#if module.slug === "stock"}<section class="panel">
        <header class="panel-header"><h2>Lageretikett</h2></header>
        <div class="panel-body">
          <p class="small mb">Mit dem Handy gescannt, öffnet das Etikett diesen Bestand.</p>
          <a
            class="btn full"
            data-sveltekit-reload
            href={`/api/v1/stock/${record.id}/label`}
            target="_blank"
            rel="noreferrer"
            ><Icon name="download" size={16} />QR-Etikett öffnen</a
          >
        </div>
      </section>{/if}{#if module.slug === "documents"}<section class="panel">
        <header class="panel-header"><h2>Originaldatei</h2></header>
        <div class="panel-body">
          {#if record.status==='available'}<p class="small mb">Die Sicherheitsprüfung ist abgeschlossen. Das Original wird mit Ihrer bestehenden Leseberechtigung ausgeliefert.</p>
          <a class="btn full" data-sveltekit-reload download href={`/api/v1/documents/${record.id}/download`}><Icon name="download" size={16} />Original herunterladen</a>
          {:else}<p class="small">{['quarantine','scanning','pending'].includes(record.status)?'Die Sicherheitsprüfung ist noch offen. Das Original bleibt bis zur bestätigten Prüfung gesperrt.':'Das Original ist in diesem Status nicht zum Download freigegeben.'}</p><button class="btn full mt" onclick={()=>refreshAll()}>Prüfstatus aktualisieren</button>{/if}
        </div>
      </section>{/if}{#if permitted(data, "portal.publish") && ["customers", "quotes", "invoices", "orders", "documents", "deliveries", "acceptances", "change-orders"].includes(module.slug)}<PortalManagement
        {data}
      />{/if}
  </aside>
</div>
{/if}
{#if editor}<RecordEditor
    {data}
    {record}
    planChanges={takePlan ? data.summary?.planChanges : null}
    onclose={() => { editor = false; takePlan = false; }}
  />{/if}{#if activeAction}<ActionDialog
    {data}
    action={activeAction}
    records={[record]}
    onclose={() => (activeAction = null)}
    onsaved={actionSaved}
  />{/if}

<style>
  .order-next { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.15rem 1.3rem; margin-bottom: 1.1rem; }
  .order-next > div { min-width: 0; }
  .scope-note { display: flex; gap: 7px; align-items: baseline; padding: .8rem 1.2rem; color: var(--muted); font-size: 14px; }
  .status-rows { display: grid; margin: -8px 0; }
  .status-rows > div { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; padding: 9px 0; }
  .status-rows > div + div { border-top: 1px solid var(--line-soft); }
  .status-rows dt { color: var(--muted); font-size: 14px; }
  .status-rows dd { margin: 0; font-size: 15px; }
  .heading-total { margin-left: 10px; padding-left: 10px; border-left: 1px solid var(--line); color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
  .heading-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
  .heading-line h1 { min-width: 0; }
  .empty-fields { margin-top: 20px; font-size: 14.5px; line-height: 1.6; }
  .empty-fields span { color: var(--ink); font-weight: 550; }
  .order-next-kicker { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; color: var(--muted); font-size: .85rem; }
  .order-next h2 { font-size: 1.2rem; margin: .3rem 0; overflow-wrap: anywhere; }
  .order-next p { color: var(--muted); overflow-wrap: anywhere; }
  .order-next-owner { display: flex; align-items: center; gap: .4rem; margin-top: .5rem; font-size: .88rem; }
  .order-next .btn { min-height: 44px; }
  @media(max-width: 560px) { .order-next { flex-direction: column; align-items: stretch; } }
.hr-links{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}</style>
