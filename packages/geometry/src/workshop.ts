import { densityOf, edgeProfile, layingPatternLabel, surfaceFinishLabel, type Contour, type DesignSnapshot, type StonePieceElement, type TileLayout } from '@schubert/contracts';
import { contourAreaMm2, contourBounds, contourEdges } from './contours.js';
import { hostMachining, machiningDepth, machiningNames, machiningVolumeMm3 } from './machining.js';
import { measureValue } from './model.js';
import { D, decimalString } from './precision.js';
import { contourPolygon, insetRing } from './polygon-view.js';
import { surfaceAreaMm2, surfaceEdgeLengthMm } from './slope.js';
import { isStripLayout, layTiles, roomFloorContour } from './tiles.js';
import { wallTopLine } from './ceiling.js';
import { wallLayerMeshes, wallMeshVolumeMm3 } from './walls.js';

/**
 * Work list of the stonemason: every stone with its finished size, visible
 * faces, edges, cutouts and approximate weight. The approved parts list stays
 * separate; this list reads the wishes of the design and never adds waste.
 */
export type WorkshopEdge = { text: string; side: string; profile: string; lengthMm: string };
export type WorkshopRow = {
  position: number; elementId: string; label: string; use: string; materialId: string | null; material: string | null; pieces: number;
  lengthMm: string; widthMm: string; thicknessMm: string | null; roughMm: string | null; areaM2: string; finishes: string[]; edges: WorkshopEdge[];
  edgeLengthM: string; machining: string[]; weightKg: string | null; densityKgM3: number | null; densityDocumented: boolean; notes: string[];
};
export type WorkshopList = { rows: WorkshopRow[]; weightKg: string; heaviestKg: string | null; withoutWeight: number; estimatedDensity: boolean };
export type WorkshopMaterial = { name?: string; density_kg_m3?: unknown; properties?: any } | null | undefined;

const uses: Record<StonePieceElement['purpose'], string> = { floor: 'Bodenplatte', wall: 'Wandplatte', sill: 'Fensterbank', step: 'Stufe', countertop: 'Arbeitsplatte', memorial: 'Grabstein', base: 'Sockel', other: 'Werkstück' };
/** Position of an edge as seen on the drawing: the reader finds it without counting. */
export function edgeSide(contour: Contour, index: number): string {
  const edge = contourEdges(contour)[index]; if (!edge) return 'Kante'; if (index >= contour.outer.length) return 'Ausschnitt';
  const box = contourBounds(contour), x = (Number(edge.from.xMm) + Number(edge.to.xMm)) / 2, y = (Number(edge.from.yMm) + Number(edge.to.yMm)) / 2;
  if (edge.kind === 'circular_arc') return 'Bogen';
  const dx = Math.abs(Number(edge.to.xMm) - Number(edge.from.xMm)), dy = Math.abs(Number(edge.to.yMm) - Number(edge.from.yMm));
  if (dx > dy * 6) return y < (Number(box.minY) + Number(box.maxY)) / 2 ? 'unten' : 'oben';
  if (dy > dx * 6) return x < (Number(box.minX) + Number(box.maxX)) / 2 ? 'links' : 'rechts';
  return 'schräg';
}
const ringArea = (ring: [number, number][]) => Math.abs(ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]!; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const plain = (value: string | null | undefined, digits = 1) => value == null ? null : new D(value).toDecimalPlaces(digits).toFixed();
const kilograms = (volumeMm3: string, density: number) => new D(volumeMm3).div(1e9).times(density).toDecimalPlaces(1).toFixed();

export function workshopList(snapshot: DesignSnapshot, materials: Record<string, WorkshopMaterial> = {}): WorkshopList {
  const rows: WorkshopRow[] = [];
  const add = (row: Omit<WorkshopRow, 'position' | 'material' | 'weightKg' | 'densityKgM3' | 'densityDocumented'> & { volumeMm3: string | null }) => {
    const { volumeMm3, ...rest } = row, material = row.materialId ? materials[row.materialId] : null, density = densityOf(material);
    rows.push({ ...rest, position: rows.length + 1, material: material?.name?.replace(/\s*·\s*Katalogreferenz$/, '') ?? null, weightKg: volumeMm3 === null || !density ? null : kilograms(volumeMm3, density.kgM3), densityKgM3: density?.kgM3 ?? null, densityDocumented: density?.documented ?? false });
  };
  const covering = (id: string, label: string, contour: Contour, area: string, layout: TileLayout | null | undefined, layer: { materialSpecVersionId: string; thicknessMeasureId: string; surfaceFinish?: string | null } | undefined) => {
    if (!layer) return; const box = contourBounds(contour), thickness = measureValue(snapshot, layer.thicknessMeasureId), plan = layout ? layTiles(contour, layout) : null, counted = plan && !plan.limited;
    add({ elementId: id, label, use: 'Belag', materialId: layer.materialSpecVersionId, pieces: counted ? plan.full + plan.cut : 1, lengthMm: plain(layout?.lengthMm ?? box.width)!, widthMm: plain(layout?.widthMm ?? box.height)!, thicknessMm: thickness, roughMm: null,
      areaM2: new D(area).div(1e6).toDecimalPlaces(3).toFixed(), finishes: layer.surfaceFinish ? [surfaceFinishLabel(layer.surfaceFinish)!] : [], edges: [], edgeLengthM: '0', machining: [], volumeMm3: thickness === null ? null : new D(area).times(thickness).toFixed(),
      notes: layout && isStripLayout(contour, layout) ? [`Senkrechte Bahnen auf Stoß${counted ? `, ${plan.full + plan.cut} Stück` : ''}, ohne Zugabe für Beschnitt und Musteransatz`] : layout ? [`${layingPatternLabel(layout.pattern)}, Fuge ${plain(layout.jointMm)} mm`, ...(counted ? [`${plan.full} ganze Platten, ${plan.cut} Zuschnitte, ohne Reserve`] : ['Stückzahl für diese Fläche nicht einzeln gezählt'])] : ['Plattenformat noch offen'] });
  };
  for (const element of snapshot.elements) {
    if (element.phase !== 'planned') continue;
    if (element.kind === 'stone_piece') {
      const box = contourBounds(element.finishedContour), edges = contourEdges(element.finishedContour), features = hostMachining(snapshot, element.id), rough = [element.roughWidthMeasureId, element.roughHeightMeasureId, element.roughThicknessMeasureId].map(id => measureValue(snapshot, id ?? null));
      const treated = (element.edgeProfiles ?? []).flatMap(use => { const edge = edges[use.edgeIndex], profile = edgeProfile(use.profile); if (!edge || !profile) return []; const lengthMm = surfaceEdgeLengthMm(snapshot, element.id, edge).toString(); return [{ lengthMm, side: edgeSide(element.finishedContour, use.edgeIndex), profile: profile.label + (profile.sized ? ` ${plain(use.sizeMm)} mm` : '') + (use.bothSides ? ', beidseitig' : ''), text: '' }]; });
      const grouped = new Map<string, WorkshopEdge>();
      for (const edge of treated) { const key = edge.profile + '|' + edge.side, known = grouped.get(key), lengthMm = new D(known?.lengthMm ?? 0).plus(edge.lengthMm).toDecimalPlaces(1).toFixed(); grouped.set(key, { ...edge, lengthMm, text: `${edge.side}: ${edge.profile} (${plain(lengthMm, 0)} mm)` }); }
      const front = surfaceFinishLabel(element.surfaceFinish), side = surfaceFinishLabel(element.sideFinish), back = surfaceFinishLabel(element.backFinish);
      add({ elementId: element.id, label: element.label, use: uses[element.purpose], materialId: element.materialSpecVersionId, pieces: 1, lengthMm: plain(box.width)!, widthMm: plain(box.height)!, thicknessMm: plain(measureValue(snapshot, element.thicknessMeasureId)),
        roughMm: rough.some(value => value !== null) ? rough.map(value => plain(value) ?? 'offen').join(' × ') : null, areaM2: new D(surfaceAreaMm2(snapshot, element.id, element.finishedContour)).div(1e6).toDecimalPlaces(3).toFixed(),
        finishes: [front && `Ansicht ${front.toLowerCase()}`, side && `Seiten ${side.toLowerCase()}`, back && `Rückseite ${back.toLowerCase()}`].filter((text): text is string => !!text), edges: [...grouped.values()],
        edgeLengthM: treated.reduce((sum, edge) => sum.plus(edge.lengthMm), new D(0)).div(1000).toDecimalPlaces(2).toFixed(),
        machining: features.map(feature => { const size = contourBounds(feature.contour), depth = machiningDepth(snapshot, feature), through = feature.machiningType === 'cutout'; return `${feature.label === machiningNames[feature.machiningType] ? '' : feature.label + ': '}${machiningNames[feature.machiningType]} ${feature.machiningType === 'borehole' && size.width === size.height ? '⌀ ' + plain(size.width) : plain(size.width) + ' × ' + plain(size.height)} mm${through ? ' durchgehend' : `, Tiefe ${plain(depth) ?? 'offen'} mm`}${feature.face === 'back' ? ', Rückseite' : ''}`; }),
        volumeMm3: machiningVolumeMm3(snapshot, element), notes: [...(front ? [] : ['Oberfläche der Ansicht noch offen']), ...(element.grainDirectionDeg ? [`Maserung ${plain(element.grainDirectionDeg)}°`] : [])] });
    } else if (element.kind === 'grave_border') {
      // The contour is the outer edge of the border; the stone lies inside it.
      const width = measureValue(snapshot, element.widthMeasureId), height = measureValue(snapshot, element.heightMeasureId), outer = contourPolygon(element.contour, .5)[0]?.outer, inner = outer && width ? insetRing(outer, Number(width)) : null;
      const area = outer && inner ? ringArea(outer) - ringArea(inner) : null, box = contourBounds(element.contour);
      add({ elementId: element.id, label: element.label, use: 'Grabeinfassung', materialId: element.materialSpecVersionId, pieces: 1, lengthMm: plain(box.width)!, widthMm: plain(box.height)!, thicknessMm: plain(height), roughMm: null, areaM2: area === null ? '0' : (area / 1e6).toFixed(3), finishes: [], edges: [], edgeLengthM: '0', machining: [], volumeMm3: area === null || height === null ? null : new D(area).times(height).toFixed(),
        notes: [`Außenmaße der Einfassung, Randbreite ${plain(width) ?? 'offen'} mm`, 'Aufteilung in einzelne Steine noch festlegen'] });
    } else if (element.kind === 'wall') {
      for (const { layerId, mesh } of wallLayerMeshes(snapshot, element.id)) { const layer = element.layers.find(item => item.id === layerId), thickness = layer && measureValue(snapshot, layer.thicknessMeasureId); if (!layer || !thickness || !(Number(thickness) > 0) || mesh.unresolvedOpeningIds.length || !densityOf(materials[layer.materialSpecVersionId]) && !layer.surfaceFinish) continue;
        const volume = wallMeshVolumeMm3(mesh), start = snapshot.elements.find(item => item.id === element.startNodeId), end = snapshot.elements.find(item => item.id === element.endNodeId), area = new D(volume).div(thickness), height = measureValue(snapshot, element.heightMeasureId); if (start?.kind !== 'node' || end?.kind !== 'node') continue;
        add({ elementId: element.id, label: element.label + ', Wandbelag', use: 'Belag', materialId: layer.materialSpecVersionId, pieces: 1, lengthMm: height ? plain(area.div(height).toFixed(), 0)! : 'offen', widthMm: plain(height) ?? 'offen', thicknessMm: plain(thickness), roughMm: null, areaM2: area.div(1e6).toDecimalPlaces(3).toFixed(), finishes: layer.surfaceFinish ? [surfaceFinishLabel(layer.surfaceFinish)!] : [], edges: [], edgeLengthM: '0', machining: [], volumeMm3: new D(volume).toFixed(), notes: [`Fläche nach Abzug der Öffnungen${wallTopLine(snapshot, element.id) ? ' und unter der Dachschräge' : ''}, Länge rechnerisch`, 'Plattenaufteilung noch offen'] }); }
    } else if (element.kind === 'surface') covering(element.id, element.label, element.contour, surfaceAreaMm2(snapshot, element.id, element.contour), element.tileLayout, [...element.layers].reverse().find(layer => densityOf(materials[layer.materialSpecVersionId]) || layer.surfaceFinish) ?? (element.tileLayout ? element.layers.at(-1) : undefined));
    else if (element.kind === 'room') {
      const contour = roomFloorContour(snapshot, element.id), layer = element.floorLayers.find(item => densityOf(materials[item.materialSpecVersionId]) || item.surfaceFinish) ?? (element.tileLayout ? element.floorLayers[0] : undefined);
      if (contour) covering(element.id, element.label + ', Bodenbelag', contour, contourAreaMm2(contour), element.tileLayout, layer);
    }
  }
  const weights = rows.flatMap(row => row.weightKg === null ? [] : [new D(row.weightKg)]), single = rows.flatMap(row => row.weightKg === null || row.use === 'Belag' ? [] : [new D(row.weightKg)]);
  return { rows, weightKg: decimalString(weights.reduce((sum, value) => sum.plus(value), new D(0))), heaviestKg: single.length ? decimalString(single.reduce((max, value) => value.gt(max) ? value : max)) : null, withoutWeight: rows.filter(row => row.weightKg === null).length, estimatedDensity: rows.some(row => row.weightKg !== null && !row.densityDocumented) };
}

/** Spreadsheet version with German decimals. Text that a spreadsheet would run as a formula stays text. */
export function workshopCsv(list: WorkshopList): string {
  const number = (value: string | null) => value === null ? '' : /^-?\d+(\.\d+)?$/.test(value) ? value.replace('.', ',') : value, text = (value: string | null | undefined) => { const safe = (value ?? '').replace(/\r?\n/g, ' '); return `"${(/^[=+\-@\t]/.test(safe) ? "'" + safe : safe).replaceAll('"', '""')}"`; };
  const head = ['Pos.', 'Bauteil', 'Verwendung', 'Material', 'Stück', 'Länge mm', 'Breite mm', 'Stärke mm', 'Rohmaß mm', 'Fläche m²', 'Oberflächen', 'Kanten', 'Kanten m', 'Bearbeitungen', 'Richtgewicht kg', 'Rohdichte kg/m³', 'Dichte aus Datenblatt', 'Hinweise'];
  const lines = list.rows.map(row => [row.position, text(row.label), text(row.use), text(row.material ?? 'offen'), row.pieces, number(row.lengthMm), number(row.widthMm), number(row.thicknessMm), text(row.roughMm), number(row.areaM2), text(row.finishes.join(', ')), text(row.edges.map(edge => edge.text).join(' | ')), number(row.edgeLengthM), text(row.machining.join(' | ')), number(row.weightKg), row.densityKgM3 ?? '', row.densityKgM3 === null ? '' : row.densityDocumented ? 'ja' : 'nein, Richtwert der Gesteinsart', text(row.notes.join(' | '))].join(';'));
  return '\ufeff' + [head.map(text).join(';'), ...lines].join('\r\n') + '\r\n';
}
