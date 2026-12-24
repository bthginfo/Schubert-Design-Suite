import {createHref} from './create-context.ts';
import type {Step} from './next-step.ts';
import type {Action, AppData, Row} from './types.ts';

/** Where the next step of an order is done: what it means, whose it is, and the one button that leads there. */
export type Door = {detail?: string; owner?: string; label?: string; href?: string; action?: Action};
type Facts = {record: Row; data: AppData; actions: Action[]; /** Right to act, not only to read. */ may: (permission: string) => boolean; /** Areas this person may open. */ opens: (slug: string) => boolean; canPlan: boolean};

export function orderDoor(step: Step, {record, data, actions, may, opens, canPlan}: Facts): Door {
  const brief = data.summary?.orderHandoff ?? {}, plans: Row[] = brief.plans ?? [], visit = brief.assignment, related = data.related ?? {};
  const packages = (related.work_packages ?? []).filter((item: Row) => ['open', 'in_progress'].includes(item.status)), current: Row | undefined = packages.find((item: Row) => item.status === 'in_progress') ?? packages[0];
  const owner: string | undefined = brief.owner_name || undefined, context = {order_id: record.id, customer_id: record.customer_id};
  const action = (name: string): Door => { const found = actions.find(item => item.name === name); return found ? {action: found, label: found.label} : {}; };
  const create = (slug: string, permission: string, label: string): Door => opens(slug) && may(permission) ? {label, href: createHref(slug, context)} : {};
  const tab = (slug: string, id: string, label: string): Door => opens(slug) ? {label, href: `?tab=${id}`} : {};
  const plan: Door = !canPlan ? {} : plans.length === 1 ? {label: 'Plan öffnen', href: '/studio/' + plans[0]!.id} : {label: plans.length ? 'Planungen ansehen' : 'Planung beginnen', href: `/studio?order=${record.id}`};
  const doors: Record<string, () => Door> = {
    'Auftrag bestätigen': () => ({detail: 'Der Auftrag steht noch als Entwurf.', owner, ...action('sales.order.confirm')}),
    'Noch nicht bestätigt': () => ({detail: 'Das Büro bestätigt den Auftrag, dann kann die Arbeit beginnen.', owner}),
    'Angebot beim Kunden': () => ({detail: 'Die Antwort des Kunden steht noch aus.', owner, ...(related.quotes?.length === 1 && opens('quotes') ? {label: 'Angebot öffnen', href: '/quotes/' + related.quotes[0].id} : tab('quotes', 'offer', 'Angebote ansehen'))}),
    'Plan beim Kunden': () => ({detail: 'Der Kunde kann den Entwurf ansehen und hat noch nicht zugestimmt.', owner, ...plan}),
    'Aufmaß offen': () => ({detail: 'Maße aufnehmen und in den Plan übertragen.', owner: current?.assigned_name || owner, ...plan}),
    'Aufmaß in Arbeit': () => ({detail: 'Maße aufnehmen und in den Plan übertragen.', owner: current?.assigned_name || owner, ...plan}),
    'Geänderten Plan freigeben': () => ({detail: 'Der Plan wurde nach der Freigabe geändert und braucht eine neue Freigabe.', owner, ...plan}),
    'Plan geändert': () => ({detail: 'Der Plan wurde nach der Freigabe geändert.', owner, ...plan}),
    'Planung fertigstellen': () => ({detail: 'Der Plan ist noch nicht zur Fertigung freigegeben.', owner, ...plan}),
    'Planung läuft': () => ({detail: 'Der Plan ist noch nicht zur Fertigung freigegeben.', owner, ...plan}),
    'Planung beginnen': () => ({detail: 'Zu diesem Auftrag gibt es noch keinen Plan.', owner, ...plan}),
    'Planung noch offen': () => ({detail: 'Zu diesem Auftrag gibt es noch keinen Plan.', owner}),
    'Material bestellen': () => ({detail: 'Für diesen Auftrag fehlt noch Material.', owner, ...create('purchase-orders', 'purchasing', 'Bestellung anlegen')}),
    'Bestellung absenden': () => ({detail: 'Die Bestellung ist vorbereitet, aber noch nicht beim Lieferanten.', owner, ...tab('purchase-orders', 'purchasing', 'Bestellung ansehen')}),
    'Restliches Material bestellen': () => ({detail: 'Ein Teil ist bestellt, der Rest fehlt noch.', owner, ...tab('purchase-orders', 'purchasing', 'Material ansehen')}),
    'Material noch nicht bestellt': () => ({detail: 'Der Einkauf kümmert sich um das Material.', owner}),
    'Material ist bestellt': () => ({detail: 'Die Lieferung steht noch aus.', owner, ...tab('purchase-orders', 'purchasing', 'Bestellungen ansehen')}),
    'Restlieferung fehlt': () => ({detail: 'Ein Teil der Lieferung ist da.', owner, ...tab('purchase-orders', 'purchasing', 'Bestellungen ansehen')}),
    'Nacharbeit erledigen': () => ({detail: 'Zu diesem Auftrag ist ein Mangel offen.', owner, ...tab('defects', 'services', 'Mangel ansehen')}),
    'Abnahme vereinbaren': () => ({detail: 'Alle Arbeiten sind erledigt.', owner, ...create('acceptances', 'orders', 'Abnahme vorbereiten')}),
    'Rechnung schreiben': () => ({detail: 'Die Arbeit ist fertig und noch nicht berechnet.', owner, ...create('invoices', 'billing', 'Rechnung anlegen')}),
    'Rechnung offen': () => ({detail: 'Das Büro schreibt die Rechnung.', owner}),
    'Rechnung klären': () => ({detail: 'Eine Rechnung ist strittig.', owner, ...tab('invoices', 'billing', 'Rechnungen ansehen')}),
    'Zahlung des Kunden': () => ({detail: 'Die Rechnung ist beim Kunden.', ...tab('invoices', 'billing', 'Rechnungen ansehen')}),
    'Restzahlung des Kunden': () => ({detail: 'Ein Teil ist bezahlt.', ...tab('invoices', 'billing', 'Rechnungen ansehen')}),
    'Einsatz einteilen': () => ({detail: current ? `Für „${current.name}“ Tag und Person festlegen.` : 'Tag und Person festlegen.', owner: current?.assigned_name || owner, ...create('dispatch', 'dispatch', 'Einsatz anlegen')}),
    'Einsatz noch offen': () => ({detail: 'Tag und Person stehen noch nicht fest.', owner})
  };
  if (doors[step.title]) return doors[step.title]!();
  // Visits and running work carry their own names, so they are told by their part of the order.
  if (/^Einsatz/.test(step.title) && visit) return {detail: visit.title, owner: visit.employee_name || undefined, label: 'Einsatz öffnen', href: (may('dispatch') && visit.status === 'draft' ? '/dispatch/' : '/assignments/') + visit.id};
  if (step.field === 'work' && current) return {detail: 'Die Arbeit läuft.', owner: current.assigned_name || owner, ...(opens('work-packages') ? {label: 'Arbeitspaket öffnen', href: '/work-packages/' + current.id} : {})};
  return {};
}
