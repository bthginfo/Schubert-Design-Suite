import {mayRead, moduleBySlug, type ActorContext, type MoneyEntry, type MoneyGroup, type MoneyKey, type MoneyStage} from '@schubert/contracts';
import {ident, rows, type DbClient} from '@schubert/db';
import {berlinDay} from './business-day.js';
import {amountsHidden} from './queries.js';
import {filteredWhere} from './read-filters.js';

type Rule = {key: MoneyKey; slug: string; query: string; amount: string; missing?: string; party: string; title?: string; number?: string; day: string; order: string; beside: string | null};
/** Refunds to customers count against what came in, exactly as in the reports. */
const received = `CASE WHEN direction='incoming' THEN amount ELSE -(SELECT COALESCE(sum(pa.amount),0) FROM effective_payment_allocations pa WHERE pa.payment_id=payments.id AND pa.receivable_id IS NOT NULL)-(SELECT COALESCE(sum(t.amount),0) FROM payment_returns t WHERE t.return_payment_id=payments.id) END`;
const rules = (year: string): Rule[] => [
  {key: 'offered', slug: 'quotes', query: 'status=published', amount: 'net_total', party: 'customer_id', day: 'valid_until', order: 'valid_until NULLS LAST', beside: 'status=draft'},
  {key: 'ordered', slug: 'orders', query: 'status=active', amount: 'budget_net', missing: 'budget_net IS NULL', party: 'customer_id', day: 'due_date', order: 'due_date NULLS LAST', beside: null},
  {key: 'invoiced', slug: 'invoices', query: `metric=invoiced_net&from=${year}-01-01&to=${year}-12-31`, amount: 'net_total', party: 'customer_id', day: "(issued_at AT TIME ZONE 'Europe/Berlin')::date", order: 'issued_at DESC', beside: 'status=draft'},
  {key: 'paid', slug: 'payments', query: `metric=received_payments&from=${year}-01-01&to=${year}-12-31`, amount: received, party: 'party_id', number: 'NULL::text', title: 'COALESCE(reference,title,name)', day: 'booking_date', order: 'booking_date DESC', beside: 'status=unallocated'},
  {key: 'overdue', slug: 'receivables', query: 'due=late', amount: 'open_amount', party: 'party_id', number: '(SELECT i.number FROM invoices i WHERE i.id=receivables.invoice_id)', title: '(SELECT i.title FROM invoices i WHERE i.id=receivables.invoice_id)', day: 'due_date', order: 'due_date', beside: 'status=open'},
];

/**
 * Where the money stands. Every sum is built with the filter of the list its link opens, so both always show the same entries.
 * Areas a person may not read are left out; amounts are never added across currencies.
 */
export async function moneyStages(db: DbClient, ctx: ActorContext, today = berlinDay()): Promise<MoneyStage[]> {
  if (amountsHidden(ctx)) return [];
  const stages: MoneyStage[] = [];
  for (const rule of rules(today.slice(0, 4))) {
    const module = moduleBySlug(rule.slug);
    if (!module || !mayRead(ctx.permissions, module)) continue;
    const table = ident(module.table), href = (query: string) => `/${rule.slug}?${query}`;
    const scope = (query: string) => { const params: unknown[] = [ctx.legalEntityId]; const where = '(legal_entity_id=$1 OR legal_entity_id IS NULL)' + filteredWhere(module, new URL(href(query), 'http://list.local'), params); return {where, params}; };
    const group = async (query: string): Promise<MoneyGroup> => {
      const {where, params} = scope(query);
      const found = await rows<{currency: string | null; count: number; open: number; amount: string | null}>(db, `SELECT currency,count(*)::int count,(count(*) FILTER(WHERE ${rule.missing ?? 'false'}))::int open,sum(${rule.amount})::text amount FROM ${table} WHERE ${where} GROUP BY currency ORDER BY count(*) DESC,currency`, params);
      return {href: href(query), count: found.reduce((sum, row) => sum + row.count, 0), open: found.reduce((sum, row) => sum + row.open, 0), sums: found.filter(row => row.currency && row.amount !== null).map(row => ({currency: row.currency!, amount: row.amount!}))};
    };
    const {where, params} = scope(rule.query);
    const entries = await rows<MoneyEntry>(db, `SELECT id,${rule.title ?? 'COALESCE(title,name)'} title,${rule.number ?? 'number'} number,(SELECT p.name FROM parties p WHERE p.id=${table}.${rule.party}) party,(${rule.amount})::text amount,currency,(${rule.day})::text "day",status FROM ${table} WHERE ${where} ORDER BY ${rule.order},id LIMIT 6`, params);
    stages.push({key: rule.key, slug: rule.slug, ...await group(rule.query), beside: rule.beside ? await group(rule.beside) : null, entries});
  }
  return stages;
}
