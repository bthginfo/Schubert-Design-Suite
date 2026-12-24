import { rows, type DbClient, withTenant } from '@schubert/db';
import type { ActorContext, DesignSnapshot } from '@schubert/contracts';
import { requireRule } from '@schubert/domain';
import { localPlanCard, pictureStone, planPicture, type PlanCard, type PlanPicture } from '@schubert/geometry';
import { needsAssignedOrder } from './core.js';
import { materialIds, publicMaterials, publicSnapshot } from './planning-share-view.js';

/**
 * Pictures of plans beside lists, records and assignments. A page asks once for all its rows. Whoever may open
 * a plan sees its picture. Fitters, the workshop and everybody without planning access see the approved plan of the
 * own assignment, exactly like the assignment page itself. Nothing else of the plan leaves the server here.
 */
type Reference = { record: string; source: 'project' | 'order' | 'inquiry' | 'assignment'; id: string };
type FoundPlan = { source: Reference['source']; ref: string; project_id: string; kind: DesignSnapshot['kind']; revision_id: string; revision_number: number };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const can = (ctx: ActorContext, permission: string) => ctx.permissions.includes(permission) || ctx.permissions.includes(permission + '.read');
/** Pages whose rows gain from a picture. Everything else stays without a further query. */
const pictured = new Set(['orders', 'quotes', 'inquiries', 'customers', 'dispatch', 'work-packages', 'studio', 'office', 'assignments', 'time', '']);
const PICTURE_LIMIT = 80;

/** Revisions never change, so a drawn picture stays valid for as long as the process lives. */
const drawn = new Map<string, PlanPicture | null>();
function remember(key: string, picture: PlanPicture | null) {
  drawn.delete(key); drawn.set(key, picture);
  if (drawn.size > 400) drawn.delete(drawn.keys().next().value!);
}

/** Which plan belongs to which row of the page. The first mention of a record wins. */
function references(data: any): Reference[] {
  const found = new Map<string, Reference>(), slug = String(data.path ?? '').split('/')[0] ?? '';
  const add = (record: unknown, source: Reference['source'], id: unknown) => { if (typeof record === 'string' && uuid.test(record) && typeof id === 'string' && uuid.test(id) && !found.has(record)) found.set(record, { record, source, id }); };
  const row = (item: any, kind: string) => {
    if (!item?.id) return;
    if (kind === 'studio' || kind === 'planning_projects') add(item.id, 'project', item.id);
    else if (item.planning_project_id) add(item.id, 'project', item.planning_project_id);
    else if (kind === 'orders') add(item.id, 'order', item.id);
    else if (kind === 'inquiries') add(item.id, 'inquiry', item.id);
    else if (kind === 'dispatch' || kind === 'dispatch_assignments') add(item.id, 'assignment', item.id);
    else if (item.order_id) add(item.id, 'order', item.order_id);
  };
  if (data.detail && data.view !== 'studio') row(data.detail, slug);
  for (const item of data.records ?? []) row(item, slug);
  for (const kind of ['orders', 'dispatch_assignments', 'work_packages', 'planning_projects', 'quotes', 'inquiries']) for (const item of data.related?.[kind] ?? []) row(item, kind);
  for (const item of [...data.summary?.dispatchBoard?.contexts ?? [], ...data.summary?.dispatchBoard?.work ?? []]) add(item?.plan_id, 'project', item?.plan_id);
  if (data.summary?.assignment) row(data.summary.assignment, 'dispatch');
  // A customer record groups its work in sections named after their area.
  for (const section of data.summary?.customerWorkspace?.sections ?? []) for (const item of section.items ?? []) row(item, section.slug);
  // Working time names orders only in its choice list: those a person has worked on or is booked for.
  if (slug === 'time') for (const item of data.lookups?.orders ?? []) row(item, 'orders');
  return [...found.values()];
}

/**
 * The plan behind each reference that this person may see; the first one found for a reference counts. The current
 * state belongs to those who plan. Fitters and the workshop build from what was approved, so beside their work they
 * never see a later draft, even where they may plan themselves: that one shows in the list of the studio, which opens
 * it. The page of an assignment offers everybody the approved plan, so its picture shows that one first as well.
 */
async function visiblePlans(db: DbClient, ctx: ActorContext, wanted: Reference[], page: { studio?: boolean; assignment?: boolean } = {}): Promise<FoundPlan[]> {
  const planning = can(ctx, 'planning'), field = needsAssignedOrder(ctx.role), found: FoundPlan[] = [];
  const work = wanted.filter(item => item.source === 'assignment' || item.source === 'order');
  const approved = field || !planning ? work : page.assignment ? work.filter(item => item.source === 'assignment') : [];
  const current = !planning ? [] : field ? wanted.filter(item => page.studio && item.source === 'project') : wanted;
  const among = (list: Reference[]) => (source: Reference['source']) => [...new Set(list.filter(item => item.source === source).map(item => item.id))];
  if (approved.length && can(ctx, 'orders') && (ctx.employeeId || planning && !field)) {
    const ids = among(approved);
    found.push(...await rows<FoundPlan>(db, `
    WITH own AS (
      SELECT a.id, a.order_id FROM dispatch_assignments a
      WHERE a.legal_entity_id = $1 AND (a.employee_id = $2 OR $5::boolean) AND a.status NOT IN ('draft', 'cancelled', 'deleted') AND (a.id = ANY($3::uuid[]) OR a.order_id = ANY($4::uuid[]))
    ), linked AS (
      SELECT 'assignment' source, id ref, order_id FROM own WHERE id = ANY($3::uuid[])
      UNION SELECT 'order', order_id, order_id FROM own WHERE order_id = ANY($4::uuid[])
    )
    SELECT DISTINCT ON (l.source, l.ref) l.source, l.ref, p.id project_id, p.kind, r.id revision_id, r.revision_number
    FROM linked l JOIN planning_projects p ON p.order_id = l.order_id AND p.legal_entity_id = $1
    JOIN design_variants v ON v.planning_project_id = p.id JOIN design_revisions r ON r.variant_id = v.id
    JOIN design_approvals f ON f.variant_id = v.id AND f.revision_id = r.id AND f.content_hash = r.content_hash AND f.kind = 'design' AND f.status = 'approved'
    ORDER BY l.source, l.ref, f.created_at DESC, r.id DESC`,
    [ctx.legalEntityId, ctx.employeeId, ids('assignment'), ids('order'), planning && !field]));
  }
  if (current.length) {
    const ids = among(current);
    found.push(...await rows<FoundPlan>(db, `
    WITH linked AS (
      SELECT 'project' source, p.id ref, p.id project_id FROM planning_projects p WHERE p.id = ANY($3::uuid[])
      UNION ALL SELECT 'order', p.order_id, p.id FROM planning_projects p WHERE p.order_id = ANY($4::uuid[]) AND p.status NOT IN ('deleted', 'cancelled', 'archived')
      UNION ALL SELECT 'inquiry', p.inquiry_id, p.id FROM planning_projects p WHERE p.inquiry_id = ANY($5::uuid[]) AND p.status NOT IN ('deleted', 'cancelled', 'archived')
      UNION ALL SELECT 'assignment', a.id, p.id FROM dispatch_assignments a JOIN planning_projects p ON p.order_id = a.order_id
        WHERE a.id = ANY($6::uuid[]) AND a.legal_entity_id = $2 AND p.status NOT IN ('deleted', 'cancelled', 'archived')
    )
    SELECT DISTINCT ON (l.source, l.ref) l.source, l.ref, p.id project_id, p.kind, r.id revision_id, r.revision_number
    FROM linked l JOIN planning_projects p ON p.id = l.project_id
    JOIN LATERAL (SELECT v.head_revision_id FROM design_variants v WHERE v.planning_project_id = p.id AND v.head_revision_id IS NOT NULL ORDER BY v.created_at, v.id LIMIT 1) v ON true
    JOIN design_revisions r ON r.id = v.head_revision_id
    WHERE p.tenant_id = $1 AND p.legal_entity_id = $2
      AND (NOT $7::boolean OR p.order_id IS NULL OR EXISTS (SELECT 1 FROM dispatch_assignments d WHERE d.order_id = p.order_id AND d.employee_id = $8 AND d.status NOT IN ('cancelled', 'deleted')))
    ORDER BY l.source, l.ref, p.updated_at DESC, p.id`,
    [ctx.tenantId, ctx.legalEntityId, ids('project'), ids('order'), ids('inquiry'), ids('assignment'), field, ctx.employeeId]));
  }
  return found;
}
const materialsOf = (db: DbClient, ctx: ActorContext, ids: string[]) => ids.length ? rows<{ id: string; name: string; properties: any }>(db, 'SELECT id, name, properties FROM material_spec_versions WHERE id = ANY($1::uuid[]) AND (legal_entity_id = $2 OR legal_entity_id IS NULL)', [ids, ctx.legalEntityId]) : [];

/** The plan that is being opened is already part of the page. Its picture bridges the time until the drawing tools have arrived. */
function openedPlan(data: any): Record<string, PlanCard> {
  const variant = (data.related?.variants ?? []).find((item: any) => item.id === data.summary?.selectedVariantId);
  const revision = (data.related?.revisions ?? []).find((item: any) => item.id === variant?.head_revision_id);
  try { const card = revision && localPlanCard(revision.snapshot, data.related.materials ?? []); return card ? { [data.detail.id]: { ...card, n: revision.revision_number } } : {}; } catch { return {}; }
}

/** Picture cards for everything a page shows, by the id of the row they belong to. */
export async function planCards(db: DbClient, ctx: ActorContext, data: any): Promise<Record<string, PlanCard>> {
  const slug = String(data.path ?? '').split('/')[0] ?? '';
  if (!pictured.has(slug)) return {};
  if (data.view === 'studio' && data.detail) return openedPlan(data);
  const wanted = references(data).slice(0, PICTURE_LIMIT); if (!wanted.length) return {};
  // One record with its own page may show the lettering in its real font; lists only show its lines.
  const text = !!data.detail || data.view === 'assignment', plans = await visiblePlans(db, ctx, wanted, { studio: slug === 'studio', assignment: data.view === 'assignment' }), key = (revision: string) => revision + (text ? ':text' : '');
  const missing = [...new Set(plans.map(plan => plan.revision_id))].filter(id => !drawn.has(key(id)));
  if (missing.length) for (const revision of await rows<{ id: string; snapshot: DesignSnapshot }>(db, 'SELECT id, snapshot FROM design_revisions WHERE id = ANY($1::uuid[])', [missing])) {
    // An old or incomplete plan simply has no picture; the page itself must not fail because of it.
    try { remember(key(revision.id), planPicture(revision.snapshot, { text })); } catch { remember(key(revision.id), null); }
  }
  const pictures = new Map(plans.map(plan => [plan.revision_id, drawn.get(key(plan.revision_id)) ?? null]));
  const materials = new Map((await materialsOf(db, ctx, [...new Set([...pictures.values()].flatMap(picture => picture?.stones.map(stone => stone.materialId) ?? []))].filter((id): id is string => !!id && uuid.test(id)))).map(material => [material.id, material]));
  const cards = new Map<string, PlanCard>();
  for (const plan of plans) {
    const picture = pictures.get(plan.revision_id); if (!picture || cards.has(plan.source + plan.ref)) continue;
    cards.set(plan.source + plan.ref, { ...picture, id: plan.project_id, rev: plan.revision_id, n: plan.revision_number, stones: picture.stones.map(stone => pictureStone(stone, stone.materialId ? materials.get(stone.materialId) : null)) });
  }
  return Object.fromEntries(wanted.flatMap(item => { const card = cards.get(item.source + item.id); return card ? [[item.record, card]] : []; }));
}

/**
 * The plan behind a large picture: what the drawing surface needs to show the stone, under the same rules as
 * the picture card. An unknown, foreign or closed plan answers like one that does not exist.
 */
export async function planPictureSource(ctx: ActorContext, id: string, assignmentId?: string | null) {
  requireRule(uuid.test(id) && (!assignmentId || uuid.test(assignmentId)), 'NOT_FOUND', 'Dieser Plan ist nicht verfügbar.', 404);
  return withTenant(ctx, async db => {
    const plans = await visiblePlans(db, ctx, [{ record: id, source: 'project', id }, ...(assignmentId ? [{ record: assignmentId, source: 'assignment' as const, id: assignmentId }] : [])], { studio: !assignmentId, assignment: !!assignmentId }), plan = plans.find(item => item.project_id === id);
    requireRule(plan, 'NOT_FOUND', 'Dieser Plan ist nicht verfügbar.', 404);
    const revision = (await rows<{ snapshot: DesignSnapshot }>(db, 'SELECT snapshot FROM design_revisions WHERE id = $1', [plan.revision_id]))[0];
    requireRule(revision, 'NOT_FOUND', 'Dieser Plan ist nicht verfügbar.', 404);
    // Whoever may open the plan gets it whole. On the way to an assignment only what can be seen leaves the server.
    const whole = can(ctx, 'planning'), snapshot = whole ? revision.snapshot : { ...publicSnapshot(revision.snapshot), slabPhotos: undefined };
    const glyphIds = whole ? [...new Set(revision.snapshot.elements.flatMap(element => element.kind === 'inscription' ? element.glyphPlacements.map(item => item.glyphAssetVersionId) : []))].filter(item => uuid.test(item)) : [];
    return {
      id, rev: plan.revision_id, n: plan.revision_number, snapshot, materials: publicMaterials(await materialsOf(db, ctx, materialIds(revision.snapshot).filter(item => uuid.test(item)))),
      glyphs: glyphIds.length ? await rows(db, 'SELECT id, approved_at, contour, validation_report, text, content_hash, rights_verified, geometry_verified FROM glyph_assets WHERE id = ANY($1::uuid[])', [glyphIds]) : [],
    };
  });
}
