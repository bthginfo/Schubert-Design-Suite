import type { Contour, DesignElement, DesignOperation, DesignSnapshot, EdgeProfileUse, Measure, StonePieceElement } from '@schubert/contracts';
import { roomFloorLevel } from './ceiling.js';
import { polygonContour, rectangleContour } from './contours.js';
import { mm, targetMeasure } from './precision.js';
import { memorialContour } from './presets.js';
import { insideOutline, roomClearEdges } from './room-dimensions.js';
import { measureValue } from './model.js';
import { worldPoint } from './transforms.js';
import { projectDesign } from './views.js';

/**
 * Complete stonework from a few measures: every part is an ordinary, separately
 * editable stone. All values stay unconfirmed design targets; load bearing,
 * fixing and the site survey are never derived here.
 */
export type AssemblyKind = 'stairs' | 'window_sill' | 'worktop' | 'coping' | 'skirting' | 'grave_cover';
export type AssemblyField = { key: string; label: string; type: 'length' | 'count' | 'choice' | 'switch'; value: string; options?: [string, string][]; when?: [string, string[]]; hint?: string };
export type AssemblyDefinition = { key: AssemblyKind; label: string; hint: string; context: 'memorial' | 'room_plan' | 'both'; fields: AssemblyField[]; edge: string; edgeMm: string };
const length = (key: string, label: string, value: number, more: Partial<AssemblyField> = {}): AssemblyField => ({ key, label, type: 'length', value: String(value), ...more });
const choice = (key: string, label: string, value: string, options: [string, string][], more: Partial<AssemblyField> = {}): AssemblyField => ({ key, label, type: 'choice', value, options, ...more });
export const assemblies: AssemblyDefinition[] = [
  { key: 'stairs', label: 'Treppe', hint: 'Blockstufen oder Tritt- und Setzstufen', context: 'both', edge: 'chamfer', edgeMm: '3', fields: [
    choice('style', 'Ausführung', 'clad', [['clad', 'Tritt- und Setzstufen'], ['block', 'Blockstufen'], ['open', 'Nur Trittstufen']]),
    { key: 'steps', label: 'Anzahl Stufen', type: 'count', value: '5' }, length('rise', 'Gesamthöhe', 850), length('width', 'Laufbreite', 1200), length('going', 'Auftritt', 290),
    length('nosing', 'Unterschneidung', 30), length('thickness', 'Stärke Trittstufe', 30, { when: ['style', ['clad', 'open']] }), length('riser', 'Stärke Setzstufe', 20, { when: ['style', ['clad']] }) ] },
  { key: 'window_sill', label: 'Fensterbank', hint: 'Innen oder außen mit Tropfnut, passend zum Fenster', context: 'room_plan', edge: 'round', edgeMm: '3', fields: [
    choice('style', 'Lage', 'inside', [['inside', 'Innen'], ['outside', 'Außen mit Tropfnut']]), length('width', 'Lichte Fensterbreite', 1010), length('depth', 'Tiefe gesamt', 220), length('front', 'Überstand vor der Wand', 40),
    length('ears', 'Seitlicher Überstand', 40, { hint: 'Ohren je Seite. 0 bei Einbau nur in der Laibung.' }), length('thickness', 'Stärke', 30), length('dripInset', 'Tropfnut Abstand zur Vorderkante', 15, { when: ['style', ['outside']] }) ] },
  { key: 'worktop', label: 'Arbeitsplatte', hint: 'Küche oder Waschtisch mit Ausschnitten und Rückwand', context: 'room_plan', edge: 'chamfer', edgeMm: '2', fields: [
    length('width', 'Länge', 2400), length('depth', 'Tiefe', 600), length('thickness', 'Stärke', 30), length('top', 'Höhe Oberkante', 920),
    choice('basin', 'Becken', 'under', [['none', 'Keines'], ['under', 'Unterbau, Ausschnitt gerundet'], ['inset', 'Einbau von oben'], ['round', 'Runder Ausschnitt']]), length('basinWidth', 'Beckenbreite', 500, { when: ['basin', ['under', 'inset', 'round']] }), length('basinDepth', 'Beckentiefe', 400, { when: ['basin', ['under', 'inset']] }), length('basinCenter', 'Mitte Becken von links', 650, { when: ['basin', ['under', 'inset', 'round']] }),
    choice('tap', 'Hahnloch', '35', [['0', 'Keines'], ['35', '35 mm'], ['28', '28 mm']], { when: ['basin', ['under', 'inset', 'round']] }),
    choice('hob', 'Kochfeld', 'none', [['none', 'Keines'], ['cutout', 'Ausschnitt']]), length('hobWidth', 'Kochfeld Breite', 560, { when: ['hob', ['cutout']] }), length('hobDepth', 'Kochfeld Tiefe', 490, { when: ['hob', ['cutout']] }), length('hobCenter', 'Mitte Kochfeld von links', 1750, { when: ['hob', ['cutout']] }),
    length('upstand', 'Höhe Wischleiste oder Rückwand', 60, { hint: '0, wenn keine geplant ist.' }), length('upstandThickness', 'Stärke Wischleiste', 20),
    choice('cheek', 'Seitenwangen bis zum Boden', 'none', [['none', 'Keine'], ['left', 'Links'], ['right', 'Rechts'], ['both', 'Beidseitig']]) ] },
  { key: 'coping', label: 'Mauerabdeckung', hint: 'Platten mit Überstand und Tropfnut auf beiden Seiten', context: 'both', edge: 'chamfer', edgeMm: '3', fields: [
    length('width', 'Mauerlänge', 3000), length('wall', 'Mauerstärke', 240), length('overhang', 'Überstand je Seite', 40), length('thickness', 'Stärke', 40), length('top', 'Höhe der Mauer', 1000), length('maxLength', 'Längste Platte', 1000), length('joint', 'Fuge', 5), length('dripInset', 'Tropfnut Abstand zur Kante', 15) ] },
  { key: 'skirting', label: 'Sockelleisten', hint: 'Entlang aller Wände, Türen bleiben frei', context: 'room_plan', edge: 'chamfer', edgeMm: '2', fields: [
    length('height', 'Höhe', 80), length('thickness', 'Stärke', 10), length('maxLength', 'Längste Leiste', 1200) ] },
  { key: 'grave_cover', label: 'Grababdeckung', hint: 'Voll- oder Teilabdeckung, auf Wunsch mit Pflanzfläche', context: 'memorial', edge: 'chamfer', edgeMm: '5', fields: [
    length('width', 'Breite', 800), length('depth', 'Länge', 1600), length('thickness', 'Stärke', 50), length('top', 'Höhe Oberkante', 180), choice('split', 'Teilung', '1', [['1', 'Eine Platte'], ['2', 'Zwei Platten'], ['3', 'Drei Platten']]), length('joint', 'Fuge', 5, { when: ['split', ['2', '3']] }),
    choice('opening', 'Pflanzfläche', 'none', [['none', 'Keine'], ['rounded', 'Rechteck gerundet'], ['circle', 'Kreis']]), length('openingWidth', 'Breite der Pflanzfläche', 350, { when: ['opening', ['rounded', 'circle']] }), length('openingDepth', 'Länge der Pflanzfläche', 500, { when: ['opening', ['rounded']] }) ] },
];
export const assemblyDefaults = (kind: AssemblyKind): Record<string, string> => Object.fromEntries(assemblies.find(item => item.key === kind)!.fields.map(field => [field.key, field.value]));
export const fieldVisible = (field: AssemblyField, values: Record<string, string>) => !field.when || field.when[1].includes(values[field.when[0]] ?? '');
export type AssemblyInput = { kind: AssemblyKind; id: string; label?: string; values: Record<string, string>; materialId?: string | null; surfaceFinish?: string | null; edge?: string | null; edgeMm?: string; position?: { xMm: string; yMm: string; zMm: string }; rotationDeg?: string; hostId?: string | null };
export type AssemblyResult = { operations: DesignOperation[]; id: string; pieces: number; notes: string[] };

type Box = { x0: number; y0: number; x1: number; y1: number };
const hits = (a: Box, b: Box) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1;
/** A free starting place: a worktop goes to a wall with room for it, everything else beside the plan. */
export function assemblyPlace(snapshot: DesignSnapshot, size: { width: number; depth: number }, atWall: boolean): { position: { xMm: string; yMm: string; zMm: string }; rotationDeg: string; beside: boolean } {
  const boxes = new Map<string, Box>(); for (const shape of projectDesign(snapshot, 'top').shapes) { if (!['stone_piece', 'catalog_object', 'grave_border', 'wall', 'room', 'opening'].includes(shape.kind)) continue; const box = boxes.get(shape.elementId) ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const point of shape.points) { const x = Number(point.xMm), y = Number(point.yMm); box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y); } boxes.set(shape.elementId, box); }
  if (!boxes.size) return { position: { xMm: '0', yMm: '0', zMm: '0' }, rotationDeg: '0', beside: false };
  const blocked = snapshot.elements.filter(item => (item.kind === 'stone_piece' && item.purpose !== 'floor' && item.purpose !== 'wall') || item.kind === 'catalog_object' || (item.kind === 'opening' && item.openingType === 'door')).flatMap(item => boxes.get(item.id) ?? []);
  if (atWall) for (const room of snapshot.elements) {
    const edges = room.kind === 'room' ? roomClearEdges(snapshot, room.id) : null; if (!edges) continue;
    const outline = edges.flatMap(edge => [edge.from, edge.to]).map(point => ({ x: Number(point.xMm), y: Number(point.yMm) }));
    for (const { from, to } of edges) {
      const dx = Number(to.xMm) - Number(from.xMm), dy = Number(to.yMm) - Number(from.yMm), long = Math.hypot(dx, dy), ux = dx / long, uy = dy / long; if (long + .5 < size.width) continue;
      for (const start of [(long - size.width) / 2, 0, long - size.width]) {
        // Back edge on the wall, front edge towards the room.
        const ox = Number(from.xMm) + ux * (start + size.width) - uy * size.depth, oy = Number(from.yMm) + uy * (start + size.width) + ux * size.depth, xs = [ox, ox - ux * size.width, ox + uy * size.depth, ox - ux * size.width + uy * size.depth], ys = [oy, oy - uy * size.width, oy - ux * size.depth, oy - uy * size.width - ux * size.depth], area = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
        if (insideOutline(outline, [0, 1, 3, 2].map(k => ({ x: xs[k]!, y: ys[k]! }))) && !blocked.some(box => hits(box, area))) return { position: { xMm: mm(ox), yMm: mm(oy), zMm: mm(Number(from.zMm) + (room.kind === 'room' ? roomFloorLevel(snapshot, room) : 0)) }, rotationDeg: angle(Math.atan2(-uy, -ux) * 180 / Math.PI), beside: false };
      }
    }
  }
  const all = [...boxes.values()]; return { position: { xMm: mm(Math.max(...all.map(box => box.x1)) + 500), yMm: mm(Math.min(...all.map(box => box.y0))), zMm: '0' }, rotationDeg: '0', beside: true };
}

const shift = (contour: Contour, x: number, y: number): Contour => {
  const p = (point: { xMm: string; yMm: string }) => ({ xMm: mm(Number(point.xMm) + x), yMm: mm(Number(point.yMm) + y) });
  return { outer: contour.outer.map(edge => edge.kind === 'line' ? { ...edge, from: p(edge.from), to: p(edge.to) } : { ...edge, from: p(edge.from), to: p(edge.to), center: p(edge.center) }), holes: [] };
};
const circleContour = (diameter: string): Contour => { const point = { xMm: mm(Number(diameter) / 2), yMm: '0' }; return { outer: [{ kind: 'circular_arc', from: { ...point }, to: { ...point }, center: { xMm: '0', yMm: '0' }, clockwise: false }], holes: [] }; };
const angle = (degrees: number) => { const value = Number(degrees.toFixed(6)); return Object.is(value, -0) ? '0' : String(value); };
const longest = 100000;
export function buildAssembly(snapshot: DesignSnapshot, input: AssemblyInput): AssemblyResult {
  const definition = assemblies.find(item => item.key === input.kind); if (!definition) throw new Error('Diese Baugruppe ist unbekannt.');
  const values = { ...assemblyDefaults(input.kind), ...input.values }, notes: string[] = [], operations: DesignOperation[] = [], measurements: Record<string, Measure> = {}, id = input.id, label = input.label?.trim() || definition.label;
  const size = (key: string, zero = false) => { const field = definition.fields.find(item => item.key === key)!, value = Number(values[key]); if (!Number.isFinite(value) || value > longest || (zero ? value < 0 : value <= 0)) throw new Error(`${field.label}: Bitte ein Maß ${zero ? 'ab 0' : 'größer als 0'} eingeben.`); return value; };
  const measure = (key: string, value: number) => { const measureId = `${id}:${key}`; measurements[measureId] ??= targetMeasure(mm(value)); return measureId; };
  const frame = { parentId: id, phase: 'planned' as const, locked: false, sourceEvidenceVersionIds: [] as string[] }, shared = new Map<string, { ids: string[]; feature: 'width' | 'height'; label: string; measureId: string }>();
  let pieces = 0, rotation = Number(input.rotationDeg ?? 0), origin = input.position ?? { xMm: '0', yMm: '0', zMm: '0' };
  type Part = { key: string; label: string; purpose: StonePieceElement['purpose']; x: number; y: number; z: number; contour: Contour; thickness: number; thicknessKey?: string; upright?: boolean; turn?: number; edges?: number[]; both?: boolean; sizes?: { width?: string; height?: string } };
  const part = (p: Part) => {
    const partId = `${id}:${p.key}`, xs = p.contour.outer.map(edge => Number(edge.from.xMm)), ys = p.contour.outer.map(edge => Number(edge.from.yMm)), profile: EdgeProfileUse[] = input.edge ? (p.edges ?? [0]).map(edgeIndex => ({ edgeIndex, profile: input.edge as EdgeProfileUse['profile'], sizeMm: mm(input.edgeMm || definition.edgeMm), ...(p.both ? { bothSides: true } : {}) })) : [];
    pieces++;
    operations.push({ type: 'add_element', measurements, element: { ...frame, id: partId, label: p.label, kind: 'stone_piece', purpose: p.purpose, transform: { position: { xMm: mm(p.x), yMm: mm(p.y), zMm: mm(p.z) }, rotationDeg: { x: p.upright ? '90' : '0', y: '0', z: angle(p.turn ?? 0) } }, finishedContour: p.contour, thicknessMeasureId: measure(p.thicknessKey ?? 'thickness', p.thickness), materialSpecVersionId: input.materialId || 'unassigned:material', stockItemId: null, grainDirectionDeg: null, edgeTreatments: [], machiningFeatureIds: [], ...(input.surfaceFinish ? { surfaceFinish: input.surfaceFinish as StonePieceElement['surfaceFinish'] } : {}), ...(profile.length ? { edgeProfiles: profile } : {}) } });
    for (const [feature, all, name] of [['width', xs, 'Breite'], ['height', ys, p.upright ? 'Höhe' : 'Tiefe']] as const) {
      const value = Math.max(...all) - Math.min(...all), group = p.sizes?.[feature] ?? `${p.key}:${feature}`, known = shared.get(group);
      if (known) known.ids.push(partId); else shared.set(group, { ids: [partId], feature, label: group === 'step-width' ? 'Laufbreite' : `${p.sizes?.[feature] ? p.label.replace(/ \d+$/, '') : p.label}, ${name}`, measureId: measure(group, value) });
    }
    return partId;
  };
  const machining = (key: string, name: string, hostElementId: string, machiningType: 'cutout' | 'borehole' | 'drip_edge', contour: Contour, depth?: { key: string; value: number }, face: 'front' | 'back' = 'front') => operations.push({ type: 'add_element', measurements, element: { ...frame, id: `${id}:${key}`, label: name, kind: 'machining', hostElementId, machiningType, face, contour, depthMeasureId: machiningType === 'cutout' ? null : depth ? measure(depth.key, depth.value) : `${id}:thickness`, minimumWebMeasureId: null, confirmedFasteningAssetVersionId: null } });
  /** Groove on the underside, set in from both ends so that water cannot run round the corner. */
  const drip = (key: string, host: string, from: number, long: number, at: number) => { if (long > 60) machining(key, 'Tropfnut', host, 'drip_edge', shift(rectangleContour(mm(long - 40), '8'), from + 20, at), { key: 'drip', value: 6 }, 'back'); };

  if (input.kind === 'stairs') {
    const steps = Math.round(Number(values.steps)); if (!(steps >= 1 && steps <= 40)) throw new Error('Bitte 1 bis 40 Stufen angeben.');
    const width = size('width'), going = size('going'), rise = size('rise') / steps, nosing = size('nosing', true), block = values.style === 'block', clad = values.style === 'clad', thickness = block ? rise : size('thickness'), riser = clad ? size('riser') : 0;
    if (!block && thickness >= rise) throw new Error('Die Trittstufe ist dicker als die Steigung.');
    for (let i = 0; i < steps; i++) {
      if (clad) part({ key: `riser${i + 1}`, label: `Setzstufe ${i + 1}`, purpose: 'step', x: 0, y: i * going, z: i * rise, contour: rectangleContour(mm(width), mm(rise - thickness)), thickness: riser, thicknessKey: 'riser', upright: true, edges: [], sizes: { width: 'step-width', height: 'riser-height' } });
      part({ key: `tread${i + 1}`, label: `${block ? 'Blockstufe' : 'Trittstufe'} ${i + 1}`, purpose: 'step', x: 0, y: i * going - (block ? 0 : nosing), z: (i + 1) * rise, contour: rectangleContour(mm(width), mm(going + nosing + riser)), thickness, both: !block, sizes: { width: 'step-width', height: 'tread-depth' } });
    }
    const stride = 2 * rise + going; notes.push(`Steigung ${(rise / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })} cm, Schrittmaß ${(stride / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })} cm. Üblich sind 59 bis 65 cm.`);
    if (stride < 590 || stride > 650) notes.push('Das Schrittmaß liegt außerhalb dieses Bereichs. Anzahl der Stufen oder Auftritt prüfen.');
    notes.push('Unterbau, Geländer und Rutschhemmung fachlich prüfen.');
  } else if (input.kind === 'window_sill') {
    const outside = values.style === 'outside', width = size('width'), depth = size('depth'), front = size('front', true), ears = front > 0 ? size('ears', true) : 0, thickness = size('thickness'); if (front >= depth) throw new Error('Der Überstand muss kleiner als die gesamte Tiefe sein.');
    const opening = input.hostId ? snapshot.elements.find(item => item.id === input.hostId) : null;
    if (opening?.kind === 'opening') {
      const wall = snapshot.elements.find(item => item.id === opening.wallId); if (wall?.kind !== 'wall') throw new Error('Die Wand dieses Fensters fehlt.');
      const a = worldPoint(snapshot, wall.startNodeId), b = worldPoint(snapshot, wall.endNodeId), dx = Number(b.xMm) - Number(a.xMm), dy = Number(b.yMm) - Number(a.yMm), long = Math.hypot(dx, dy), offset = Number(measureValue(snapshot, opening.offsetAlongWallMeasureId)), sill = Number(measureValue(snapshot, opening.sillHeightMeasureId) ?? 0), core = Number(measureValue(snapshot, wall.coreThicknessMeasureId) ?? 0), open = Number(measureValue(snapshot, opening.widthMeasureId));
      if (!(long > 0) || !Number.isFinite(offset) || !(open > 0)) throw new Error('Lage und Breite des Fensters zuerst festlegen.');
      const room = snapshot.elements.flatMap(item => item.kind === 'room' ? item.boundary.filter(entry => entry.wallId === wall.id) : [])[0]?.side ?? 'left', side = outside === (room === 'left') ? -1 : 1, face = wall.layers.filter(layer => layer.side === (side === 1 ? 'left' : 'right')).reduce((sum, layer) => sum + Number(measureValue(snapshot, layer.thicknessMeasureId) ?? 0), 0);
      // The front edge looks along the wall normal of the chosen side.
      const ux = dx / long, uy = dy / long, nx = -uy * side, ny = ux * side, reach = core / 2 + face + front, along = offset + open / 2, turn = Math.atan2(nx, -ny), cx = Number(a.xMm) + ux * along + nx * reach, cy = Number(a.yMm) + uy * along + ny * reach, half = width / 2 + ears;
      rotation = turn * 180 / Math.PI; origin = { xMm: mm(cx - Math.cos(turn) * half), yMm: mm(cy - Math.sin(turn) * half), zMm: mm(Number(a.zMm) + sill + thickness) }; notes.push('Die Bank liegt auf der Brüstung auf. Mörtelbett oder Unterlage bei der Höhe berücksichtigen.');
      if (Math.abs(open - width) > .5) notes.push(`Das Fenster ist ${(open / 10).toLocaleString('de-DE')} cm breit. Die Bank rechnet mit ${(width / 10).toLocaleString('de-DE')} cm.`);
    }
    const total = width + 2 * ears, p = (x: number, y: number) => ({ xMm: mm(x), yMm: mm(y) });
    const contour = ears > 0 ? polygonContour([p(0, 0), p(total, 0), p(total, front), p(total - ears, front), p(total - ears, depth), p(ears, depth), p(ears, front), p(0, front)]) : rectangleContour(mm(total), mm(depth));
    const sill = part({ key: 'sill', label, purpose: 'sill', x: 0, y: 0, z: 0, contour, thickness, edges: ears > 0 ? [0, 1, 7] : [0], both: true });
    if (outside) { const inset = size('dripInset'); if (inset + 8 >= front) throw new Error('Die Tropfnut muss vor der Wand liegen. Überstand vergrößern oder Abstand verringern.'); drip('drip', sill, 0, total, inset); notes.push('Gefälle nach außen, Aufkantungen und Abdichtung sind noch festzulegen.'); }
  } else if (input.kind === 'worktop') {
    const width = size('width'), depth = size('depth'), thickness = size('thickness'), top = size('top'), edges = [0, 1, 3], plate = part({ key: 'top', label, purpose: 'countertop', x: 0, y: 0, z: top, contour: rectangleContour(mm(width), mm(depth)), thickness, edges });
    const upstand = size('upstand', true), behind = upstand > 0 ? size('upstandThickness') : 0, cuts: { name: string; from: number; to: number; front: number; back: number }[] = [];
    if (values.basin !== 'none') {
      const w = size('basinWidth'), round = values.basin === 'round', d = round ? w : size('basinDepth'), center = size('basinCenter'), y = (depth - behind - d) / 2 - (values.tap !== '0' ? 15 : 0); cuts.push({ name: 'Becken', from: center - w / 2, to: center + w / 2, front: y, back: y + d });
      machining('basin', 'Ausschnitt Becken', plate, 'cutout', round ? shift(circleContour(mm(w)), center, y + d / 2) : shift(memorialContour('rounded', mm(w), mm(d), { radiusMm: values.basin === 'under' ? '20' : '10' }), center - w / 2, y));
      const tap = Number(values.tap); if (tap > 0) { const at = y + d + Math.max(35, (depth - behind - y - d) / 2); if (at + tap / 2 > depth - behind) throw new Error('Hinter dem Becken ist kein Platz für das Hahnloch. Beckentiefe verkleinern.'); machining('tap', 'Hahnloch', plate, 'borehole', shift(circleContour(mm(tap)), center, at)); }
    }
    if (values.hob !== 'none') { const w = size('hobWidth'), d = size('hobDepth'), center = size('hobCenter'), y = (depth - d) / 2; cuts.push({ name: 'Kochfeld', from: center - w / 2, to: center + w / 2, front: y, back: y + d }); machining('hob', 'Ausschnitt Kochfeld', plate, 'cutout', shift(memorialContour('rounded', mm(w), mm(d), { radiusMm: '6' }), center - w / 2, y)); }
    for (const cut of cuts) { if (cut.from <= 0 || cut.to >= width || cut.front <= 0 || cut.back >= depth) throw new Error(`${cut.name}: Der Ausschnitt liegt nicht vollständig in der Platte.`); const web = Math.min(cut.front, depth - cut.back, cut.from, width - cut.to); if (web < 50) notes.push(`${cut.name}: Der schmalste Steg hat nur ${Math.round(web)} mm. Bruchgefahr bei Transport und Einbau prüfen.`); }
    if (cuts.length === 2) { const gap = Math.max(cuts[0]!.from, cuts[1]!.from) - Math.min(cuts[0]!.to, cuts[1]!.to); if (gap <= 0) throw new Error('Becken und Kochfeld überschneiden sich.'); if (gap < 100) notes.push(`Zwischen den Ausschnitten bleiben nur ${Math.round(gap)} mm.`); }
    if (upstand > 0) part({ key: 'upstand', label: upstand > 200 ? 'Rückwand' : 'Wischleiste', purpose: 'wall', x: 0, y: depth - behind, z: top, contour: rectangleContour(mm(width), mm(upstand)), thickness: behind, thicknessKey: 'upstand-thickness', upright: true, edges: [2] });
    // A cheek stands under the slab with its face to the outside.
    for (const side of ['left', 'right'] as const) if (values.cheek === side || values.cheek === 'both') part({ key: 'cheek-' + side, label: side === 'left' ? 'Wange links' : 'Wange rechts', purpose: 'other', x: side === 'left' ? 0 : width, y: side === 'left' ? depth : 0, z: 0, contour: rectangleContour(mm(depth), mm(top - thickness)), thickness, upright: true, turn: side === 'left' ? -90 : 90, edges: [] });
    if (width > 3000) notes.push('Über 3 m: Rohplattenlänge, Transport und Stoßfuge klären.');
  } else if (input.kind === 'coping') {
    const total = size('width'), wall = size('wall'), overhang = size('overhang', true), thickness = size('thickness'), top = size('top', true), max = size('maxLength'), joint = size('joint', true), depth = wall + 2 * overhang, count = Math.max(1, Math.ceil((total + joint) / (max + joint))), long = (total - joint * (count - 1)) / count, inset = size('dripInset'); if (count > 60) throw new Error('Bitte höchstens 60 Platten planen.');
    for (let i = 0; i < count; i++) {
      const slab = part({ key: `slab${i + 1}`, label: `Abdeckplatte ${i + 1}`, purpose: 'other', x: i * (long + joint), y: -overhang, z: top + thickness, contour: rectangleContour(mm(long), mm(depth)), thickness, edges: [0, 2, ...(i === 0 ? [3] : []), ...(i === count - 1 ? [1] : [])], sizes: { width: 'slab-length', height: 'slab-depth' } });
      if (overhang >= inset + 8) { drip(`drip${i + 1}a`, slab, 0, long, inset); drip(`drip${i + 1}b`, slab, 0, long, depth - inset - 8); }
    }
    if (overhang < inset + 8) notes.push('Der Überstand ist zu klein für eine Tropfnut vor der Mauer.'); notes.push(`${count} ${count === 1 ? 'Platte' : 'Platten'} mit je ${(long / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 })} cm. Gefälle und Befestigung festlegen.`);
  } else if (input.kind === 'skirting') {
    const room = snapshot.elements.find(item => item.id === input.hostId) ?? snapshot.elements.find(item => item.kind === 'room' && item.phase !== 'demolition'), sides = room?.kind === 'room' ? roomClearEdges(snapshot, room.id) : null; if (room?.kind !== 'room' || !sides) throw new Error('Sockelleisten brauchen einen geschlossenen Raum mit festgelegten Wandstärken.');
    const height = size('height'), thickness = size('thickness'), max = size('maxLength'), floor = Number(measureValue(snapshot, room.finishedFloorLevelMeasureId) ?? sides[0]!.from.zMm); rotation = 0; origin = { xMm: '0', yMm: '0', zMm: '0' }; let number = 0;
    // Turn from one wall to the next: 90° in a room corner, -90° where the room steps back.
    const turnAt = (index: number) => { const [a, b] = [sides[(index + sides.length - 1) % sides.length]!, sides[index]!].map(side => Math.atan2(Number(side.to.yMm) - Number(side.from.yMm), Number(side.to.xMm) - Number(side.from.xMm))) as [number, number]; return Math.atan2(Math.sin(b - a), Math.cos(b - a)); };
    const reach = (index: number) => { const turn = turnAt(index), sin = Math.sin(turn), cos = -Math.cos(turn); return Math.abs(turn) < .01 ? { start: 0, end: 0 } : turn < 0 ? { start: 0, end: thickness * Math.tan(-turn / 2) } : { start: thickness * (1 + Math.max(0, cos)) / sin, end: -thickness * Math.max(0, cos) / sin }; };
    sides.forEach(({ wallId, from, to }, index) => {
      const dx = Number(to.xMm) - Number(from.xMm), dy = Number(to.yMm) - Number(from.yMm), long = Math.hypot(dx, dy), ux = dx / long, uy = dy / long, wall = snapshot.elements.find(item => item.id === wallId), finish = long + reach((index + 1) % sides.length).end, gaps: [number, number][] = [];
      if (wall?.kind === 'wall') for (const item of snapshot.elements) if (item.kind === 'opening' && item.wallId === wall.id && item.phase !== 'demolition' && item.openingType !== 'recess' && Number(measureValue(snapshot, item.sillHeightMeasureId) ?? 0) < height) {
        const a = worldPoint(snapshot, wall.startNodeId), b = worldPoint(snapshot, wall.endNodeId), run = Math.hypot(Number(b.xMm) - Number(a.xMm), Number(b.yMm) - Number(a.yMm)), offset = Number(measureValue(snapshot, item.offsetAlongWallMeasureId)), open = Number(measureValue(snapshot, item.widthMeasureId)); if (!Number.isFinite(offset) || !(open > 0)) { notes.push(`${item.label}: Lage oder Breite fehlt, deshalb läuft die Leiste durch.`); continue; }
        const at = (t: number) => (Number(a.xMm) + (Number(b.xMm) - Number(a.xMm)) * t / run - Number(from.xMm)) * ux + (Number(a.yMm) + (Number(b.yMm) - Number(a.yMm)) * t / run - Number(from.yMm)) * uy, ends = [at(offset), at(offset + open)].sort((x, y) => x - y); gaps.push([ends[0]!, ends[1]!]);
      }
      // Each strip butts against the face of the one before it; around an outer corner the first one covers the end of the next.
      let cursor = reach(index).start; const runs: [number, number][] = []; for (const [start, end] of gaps.sort((x, y) => x[0] - y[0])) { if (start > cursor) runs.push([cursor, Math.min(start, finish)]); cursor = Math.max(cursor, end); } if (cursor < finish) runs.push([cursor, finish]);
      for (const [start, end] of runs) { const count = Math.ceil((end - start) / max); if (end - start < 5) continue; for (let i = 0; i < count; i++) { const step = (end - start) / count, last = start + step * (i + 1); number++; if (number > 300) throw new Error('Bitte längere Leisten wählen, es entstehen über 300 Teile.');
        part({ key: `strip${number}`, label: `Sockelleiste ${number}`, purpose: 'wall', x: Number(from.xMm) + ux * last - uy * thickness, y: Number(from.yMm) + uy * last + ux * thickness, z: floor, contour: rectangleContour(mm(step), mm(height)), thickness, upright: true, turn: Math.atan2(-uy, -ux) * 180 / Math.PI, edges: [2], sizes: { height: 'strip-height' } }); } }
    });
    if (sides.some((_, index) => { const turn = Math.abs(turnAt(index)); return turn > .01 && Math.abs(turn - Math.PI / 2) > .01; })) notes.push('An schrägen Ecken die Leisten auf Gehrung schneiden.');
    notes.push(`${number} Leisten. Türen sind ausgespart, Fugen zwischen den Leisten kommen beim Versetzen dazu.`);
  } else {
    const width = size('width'), depth = size('depth'), thickness = size('thickness'), top = size('top'), count = Number(values.split), joint = count > 1 ? size('joint', true) : 0, long = (depth - joint * (count - 1)) / count, middle = Math.floor(count / 2);
    for (let i = 0; i < count; i++) {
      const slab = part({ key: `slab${i + 1}`, label: count === 1 ? 'Abdeckplatte' : `Abdeckplatte ${i + 1}`, purpose: 'memorial', x: 0, y: i * (long + joint), z: top, contour: rectangleContour(mm(width), mm(long)), thickness, edges: [...(i === 0 ? [0] : []), 1, ...(i === count - 1 ? [2] : []), 3], sizes: { width: 'slab-width', height: 'slab-length' } });
      if (values.opening !== 'none' && i === middle) { const w = size('openingWidth'), circle = values.opening === 'circle', d = circle ? w : size('openingDepth'); if (w + 100 > width || d + 100 > long) throw new Error('Die Pflanzfläche braucht rundherum mindestens 5 cm Stein.'); machining('opening', 'Pflanzfläche', slab, 'cutout', circle ? shift(circleContour(mm(w)), width / 2, long / 2) : shift(memorialContour('rounded', mm(w), mm(d), { radiusMm: '40' }), (width - w) / 2, (long - d) / 2)); }
    }
    notes.push('Zulässige Abdeckung des Grabes in der Friedhofssatzung prüfen.');
  }
  const parent = snapshot.frames[0]!.id, group: DesignElement = { ...frame, id, parentId: parent, label, kind: 'group', transform: { position: origin, rotationDeg: { x: '0', y: '0', z: angle(rotation) } } };
  const dimensions: DesignOperation[] = [];
  // Equal parts share one driving measure, so changing it changes all of them. Sizes that also set the
  // position of the next part stay with the single part: driving them together would open gaps.
  const positional = new Set(['riser-height', 'tread-depth', 'slab-length']);
  for (const [key, use] of shared) for (let i = 0; i < use.ids.length; i += positional.has(key) ? use.ids.length : 20) dimensions.push({ type: 'add_element', measurements, element: { ...frame, id: `${id}:dimension:${key}:${i / 20}`, label: use.label, kind: 'dimension', refs: use.ids.slice(i, i + (positional.has(key) ? 1 : 20)).map(elementId => ({ elementId, feature: use.feature })), measureId: use.measureId, mode: 'driving', offsetMm: '30' } });
  return { operations: [{ type: 'add_element', element: group }, ...operations, ...dimensions], id, pieces, notes };
}
