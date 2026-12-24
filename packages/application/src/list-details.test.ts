import { describe, expect, it } from 'vitest';
import type { ActorContext } from '@schubert/contracts';
import type { DbClient } from '@schubert/db';
import { rolePermissions } from '@schubert/domain';
import { customerWorkspace } from './customer-workspace';
import { listDetails } from './list-details';
import { todayDetails } from './today';

const me = '4f495fd8-6518-4b60-8142-8bd541102738', company = '7e140ebf-5d63-4349-8ba8-1c178e5726ea', order = 'd5a4211b-1f01-4067-a735-15232594fa1d';
const actor = (role: string, more: string[] = []) => ({ actorId: 'u', tenantId: company, legalEntityId: company, employeeId: me, role, permissions: [...rolePermissions[role]!, ...more] }) as unknown as ActorContext;
/** Keeps what is asked of the database and answers with the given rows. */
function database(answer: (sql: string) => Record<string, unknown>[] = () => []) {
  const asked: { sql: string; params: unknown[] }[] = [];
  return { asked, db: { query: async (sql: string, params: unknown[] = []) => { asked.push({ sql, params }); return { rows: answer(sql) }; } } as unknown as DbClient };
}

describe('names beside the work', () => {
  const lists = ['work-packages', 'defects', 'deliveries', 'acceptances', 'change-orders'];
  it('gives workshop and assembly the customer only where they have a visit or a work package themselves', async () => {
    for (const role of ['Employee', 'Workshop']) for (const slug of lists) {
      const { asked, db } = database(); await listDetails(db, actor(role), slug, [{ id: me, order_id: order }]);
      expect(asked, slug).toHaveLength(1);
      const { sql, params } = asked[0]!, name = /CASE WHEN (.*?) THEN c\.name END customer_name/s.exec(sql)?.[1] ?? '';
      expect(name, slug).toMatch(/dispatch_assignments d WHERE d\.order_id=o\.id AND d\.employee_id=\$3/); expect(name, slug).toMatch(/work_packages w WHERE w\.order_id=o\.id AND w\.assigned_to=\$3/);
      expect(params[2]).toBe(me);
    }
  });
  it('gives nobody the name whose account has no employee behind it', async () => {
    const { asked, db } = database(); await listDetails(db, { ...actor('Employee'), employeeId: undefined } as unknown as ActorContext, 'defects', [{ id: me, order_id: order }]);
    expect(asked[0]!.params[2]).toBeNull();
  });
  it('names the customer to the office as before', async () => {
    const { asked, db } = database(sql => sql.includes('order_title') ? [{ id: order, order_title: 'Grabmal', order_number: 'AUF-1', customer_name: 'Familie Muster' }] : []);
    const record: Record<string, unknown> = { id: me, order_id: order }; await listDetails(db, actor('Office'), 'defects', [record]);
    expect(asked[0]!.sql).not.toContain('CASE WHEN'); expect(record).toMatchObject({ order_title: 'Grabmal', customer_name: 'Familie Muster' });
  });
});

describe('facts for the next step', () => {
  it('names the very visit the step speaks of', async () => {
    const { asked, db } = database(); await listDetails(db, actor('Office'), 'orders', [{ id: order }]);
    expect(asked.at(-1)!.sql).toContain('v.id visit_id,v.title visit_title,v.starts_at visit_at');
  });
  it('tells the customer file whether an order needs a plan at all', async () => {
    const { asked, db } = database(); await customerWorkspace(db, actor('Office'), me).catch(() => null);
    expect(asked.find(item => /FROM "?orders"?\s+WHERE/.test(item.sql))!.sql).toContain('business_unit');
  });
});

describe('what waits for a person', () => {
  const kinds = async (ctx: ActorContext) => { const { asked, db } = database(() => [{ waiting: [], assignments: [], tasks: [], packages: [], plans: [], away: [], overdue: [], backlog: [], today: '2026-12-24' }]); await todayDetails(db, ctx).catch(() => null); return [...asked[0]!.sql.matchAll(/SELECT '(\w+)' kind/g)].map(match => match[1]); };
  it('is only what this person may decide', async () => {
    expect(await kinds(actor('TaxAdvisor'))).toEqual([]);
    expect(await kinds(actor('TechAdmin', ['sales.read', 'crm.read']))).toEqual([]);
    expect(await kinds(actor('Finance'))).toEqual(expect.arrayContaining(['supplier_invoice', 'overdue', 'payment', 'payment_rest', 'invoice_issue', 'inquiry_new']));
    expect(await kinds(actor('Office'))).toEqual(expect.arrayContaining(['quote_review', 'quote_send', 'quote_expiring', 'inquiry_new', 'inquiry_contact']));
  });
});
