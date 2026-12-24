import {createHref} from './create-context.ts';
import type {Step} from './next-step.ts';
import {capital, number} from './today.ts';
import type {Action, AppData, Row} from './types.ts';

/** Where the next step of an order is done: what it means, whose it is, and the one button that leads there. */
export type Door = {detail?: string; owner?: string; label?: string; href?: string; action?: Action};
type Facts = {record: Row; data: AppData; actions: Action[]; /** Right to act, not only to read. */ may: (permission: string) => boolean; /** Areas this person may open. */ opens: (slug: string) => boolean; canPlan: boolean};

export function orderDoor(step: Step, {record, data, actions, may, opens, canPlan}: Facts): Door {
  const brief = data.summary?.orderHandoff ?? {}, plans: Row[] = brief.plans ?? [], related = data.related ?? {};
  // The visit the step was derived from, so the button never opens another one.
  const visit = record.visit_id ? {id: record.visit_id, title: record.visit_title, status: record.visit_status, employee_name: record.visit_person} : brief.assignment;
  const packages = (related.work_packages ?? []).filter((item: Row) => ['open', 'in_progress'].includes(item.status)), current: Row | undefined = packages.find((item: Row) => item.status === 'in_progress') ?? packages[0];
  const owner: string | undefined = brief.owner_name || undefined, context = {order_id: record.id, customer_id: record.customer_id};
  const action = (name: string): Door => { const found = actions.find(item => item.name === name); return found ? {action: found, label: found.label} : {}; };
  const create = (slug: string, permission: string, label: string): Door => opens(slug) && may(permission) ? {label, href: createHref(slug, context)} : {};
  const tab = (slug: string, id: string, label: string): Door => opens(slug) ? {label, href: `?tab=${id}`} : {};
  /** What somebody has already prepared is opened again; an empty form beside it would lead to two of them. */
  const prepared = (slug: 'invoices' | 'acceptances', kinds: string[], fresh: Door): Door => {
    const items: Row[] = (slug === 'invoices' ? related.invoices : related.acceptance_reports) ?? [], found = items.find(item => ['draft', 'validated'].includes(item.status) && (!item.kind || kinds.includes(item.kind)));
    if (!found || !fresh.href) return fresh;
    return {href: `/${slug}/${found.id}`, ...(slug === 'acceptances' ? {label: 'Entwurf der Abnahme öffnen', detail: 'Die Abnahme ist vorbereitet, die Erklärung des Kunden fehlt noch.'}
      : found.status === 'validated' ? {label: 'Geprüfte Rechnung öffnen', detail: 'Die Rechnung ist geprüft und noch nicht ausgestellt.'} : {label: 'Entwurf der Rechnung öffnen', detail: 'Ein Entwurf der Rechnung liegt schon bereit.'})};
  };
  const bill = () => prepared('invoices', ['normal', 'advance', 'progress', 'partial', 'final'], create('invoices', 'billing', 'Rechnung anlegen'));
  /** The form opens as the final invoice right away: as a normal one it would bill again what the paid advances already cover. */
  const settle = (): Door => { const fresh = create('invoices', 'billing', 'Schlussrechnung anlegen'); return prepared('invoices', ['final'], fresh.href ? {...fresh, href: fresh.href + '&kind=final'} : fresh); };
  const flaws: Row[] = (related.defects ?? []).filter((item: Row) => item.status !== 'done');
  const open = Math.max(flaws.length, Number(record.open_defects ?? 0));
  const repair = (): Door => ({detail: open > 1 ? `${capital(number(open))} Mängel sind noch offen.` : flaws[0] ? `„${flaws[0].title}“ ist noch offen.` : 'Ein Mangel ist noch offen.', owner,
    ...(open === 1 && flaws[0] && opens('defects') ? {label: 'Mangel öffnen', href: '/defects/' + flaws[0].id} : tab('defects', 'services', 'Mängel ansehen'))});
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
    'Mangel beheben': repair,
    'Mängel beheben': repair,
    'Mangel offen': () => ({detail: repair().detail, owner}),
    'Mängel offen': () => ({detail: repair().detail, owner}),
    'Abnahme vereinbaren': () => ({detail: record.execution_status === 'work_done' ? 'Alle Arbeiten sind erledigt.' : 'Der Einsatz ist vorbei.', owner, ...prepared('acceptances', [], create('acceptances', 'orders', 'Abnahme vorbereiten'))}),
    'Rechnung schreiben': () => ({detail: record.payment_status === 'corrected' ? 'Die bisherige Rechnung ist vollständig berichtigt. Wird nichts mehr berechnet, schließen Sie den Auftrag unter „Weitere Schritte“ ab.' : 'Die Arbeit ist fertig und noch nicht berechnet.', owner, ...bill()}),
    'Rechnung offen': () => ({detail: 'Das Büro schreibt die Rechnung.', owner}),
    'Schlussrechnung schreiben': () => ({detail: 'Die bisherigen Rechnungen sind bezahlt, die Schlussrechnung fehlt noch.', owner, ...settle()}),
    'Schlussrechnung offen': () => ({detail: 'Das Büro schreibt die Schlussrechnung.', owner}),
    'Rest berechnen': () => ({detail: 'Alles Berechnete ist bezahlt, der Auftrag ist aber mehr wert, zum Beispiel durch einen Nachtrag.', owner, ...bill()}),
    'Rest noch nicht berechnet': () => ({detail: 'Das Büro berechnet den Rest des Auftrags.', owner}),
    'Auftrag abschließen': () => ({detail: record.payment_status === 'paid' ? 'Alles erledigt und bezahlt.' : 'Alles erledigt, zu berechnen ist nichts.', owner, ...action('sales.order.complete')}),
    'Abschluss durch das Büro': () => ({detail: 'Die Arbeit ist erledigt und abgenommen.', owner}),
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
