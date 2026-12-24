import { one, type DbClient } from '@schubert/db';
import type { ActorContext, RecordPlace } from '@schubert/contracts';

/** Where the work happens and what has to be observed there: address, grave, cemetery and the state of its rules. */
const has = (ctx: ActorContext, permission: string) => ctx.permissions.includes(permission) || ctx.permissions.includes(permission + '.read');
const line = (street: unknown, code: unknown, city: unknown) => [street, [code, city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/** Reads only what hangs on the order that has already passed its access check; customer data needs the customer right. */
export async function recordPlace(db: DbClient, ctx: ActorContext, order: { id: string }): Promise<RecordPlace | null> {
  const row = await one<any>(db, `SELECT s.id site_id,s.name site_name,s.street,s.postal_code,s.city,
    g.id grave_id,g.name grave_name,g.grave_number,g.grave_type,g.usage_until,g.permit_required,
    c.id cemetery_id,c.name cemetery_name,c.city cemetery_city,c.administration,c.source_url,c.rules_valid_until,
    p.id person_id,p.name person_name,p.phone,p.email,p.street person_street,p.postal_code person_code,p.city person_city
    FROM orders o LEFT JOIN sites s ON s.id=o.site_id AND(s.legal_entity_id=o.legal_entity_id OR s.legal_entity_id IS NULL)
    LEFT JOIN grave_plots g ON g.id=o.grave_plot_id AND(g.legal_entity_id=o.legal_entity_id OR g.legal_entity_id IS NULL)
    LEFT JOIN cemeteries c ON c.id=g.cemetery_id AND(c.legal_entity_id=o.legal_entity_id OR c.legal_entity_id IS NULL)
    LEFT JOIN parties p ON p.id=o.customer_id AND(p.legal_entity_id=o.legal_entity_id OR p.legal_entity_id IS NULL)
    WHERE o.id=$1 AND o.legal_entity_id=$2`, [order.id, ctx.legalEntityId]);
  if (!row) return null;
  const crm = has(ctx, 'crm'), planning = has(ctx, 'planning'), home = crm ? line(row.person_street, row.person_code, row.person_city) : '';
  const address = line(row.street, row.postal_code, row.city);
  return {
    ...(row.site_id ? { site: { id: row.site_id, name: row.site_name, address } } : {}),
    ...(row.grave_id ? { grave: { id: row.grave_id, name: row.grave_name, number: row.grave_number, kind: row.grave_type, until: row.usage_until, permit: !!row.permit_required } } : {}),
    ...(row.cemetery_id ? { cemetery: { id: row.cemetery_id, name: row.cemetery_name, city: row.cemetery_city, administration: row.administration, source: row.source_url, checkBy: row.rules_valid_until } } : {}),
    ...(crm && row.person_id ? { person: { id: row.person_id, name: row.person_name, phone: row.phone, email: row.email, address: home } } : {}),
    // What a map looks for: the place of work, otherwise the cemetery, otherwise the customer's address.
    map: address || [row.cemetery_name, row.cemetery_city].filter(Boolean).join(', ') || home || null,
    readable: { sites: has(ctx, 'orders'), graves: planning, cemeteries: planning }
  };
}
