import type { Contour, DesignSnapshot, PathEdge, StonePieceElement } from '@schubert/contracts';
import { arcSweep, contourBounds, contourParts } from './contours.js';
import { hostMachining, machiningDepth, machiningNames, type MachiningElement } from './machining.js';
import { measureValue } from './model.js';

/**
 * Flat parts drawing in the plain AC1009 (R12) format every CAD and saw program
 * reads: one unit is one millimetre, every stone lies unrotated beside the next.
 * Circular arcs stay true arcs. Lettering is a position note, not a contour.
 */
export const dxfLayers = { KONTUR: 7, AUSSCHNITT: 1, BOHRUNG: 5, NUT: 3, TROPFNUT: 4, GEHRUNG: 6, INSCHRIFT_LAGE: 2, BESCHRIFTUNG: 8 } as const;
type Layer = keyof typeof dxfLayers;
const layerOf: Record<MachiningElement['machiningType'], Layer> = { cutout: 'AUSSCHNITT', borehole: 'BOHRUNG', groove: 'NUT', drip_edge: 'TROPFNUT', miter: 'GEHRUNG' };
const GAP = 250;
const fixed = (value: number) => { const text = value.toFixed(6).replace(/\.?0+$/, ''); return text === '-0' ? '0' : text; };
/** R12 files are plain ASCII; other characters use the standard \U+ notation. */
const ascii = (value: string) => value.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/gu, char => [...Array(char.length)].map((_, i) => '\\U+' + char.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join(''));

export function partsDxf(snapshot: DesignSnapshot, elementIds?: string[]): string {
  const out: string[] = [], put = (code: number, value: string | number) => { out.push(String(code), String(value)); };
  const text = (layer: Layer, x: number, y: number, height: number, value: string) => { put(0, 'TEXT'); put(8, layer); put(10, fixed(x)); put(20, fixed(y)); put(30, 0); put(40, fixed(height)); put(1, ascii(value).slice(0, 250)); };
  const ring = (layer: Layer, edges: PathEdge[], dx: number, dy: number) => {
    if (edges.length === 1 && edges[0]!.kind === 'circular_arc') { const edge = edges[0]!, r = Math.hypot(Number(edge.from.xMm) - Number(edge.center.xMm), Number(edge.from.yMm) - Number(edge.center.yMm)); put(0, 'CIRCLE'); put(8, layer); put(10, fixed(Number(edge.center.xMm) + dx)); put(20, fixed(Number(edge.center.yMm) + dy)); put(30, 0); put(40, fixed(r)); return; }
    put(0, 'POLYLINE'); put(8, layer); put(66, 1); put(10, 0); put(20, 0); put(30, 0); put(70, 1);
    for (const edge of edges) { put(0, 'VERTEX'); put(8, layer); put(10, fixed(Number(edge.from.xMm) + dx)); put(20, fixed(Number(edge.from.yMm) + dy)); put(30, 0); if (edge.kind === 'circular_arc') put(42, Math.tan(arcSweep(edge) / 4).toFixed(12)); }
    put(0, 'SEQEND'); put(8, layer);
  };
  const contour = (layer: Layer, shape: Contour, dx: number, dy: number, holes: Layer = layer) => { for (const part of contourParts(shape)) { ring(layer, part.outer, dx, dy); for (const hole of part.holes) ring(holes, hole, dx, dy); } };
  const stones = snapshot.elements.filter((element): element is StonePieceElement => element.kind === 'stone_piece' && element.phase === 'planned' && (!elementIds || elementIds.includes(element.id)));
  const boxes = stones.map(stone => { const box = contourBounds(stone.finishedContour); return { x: Number(box.minX), y: Number(box.minY), w: Number(box.width), h: Number(box.height) }; }), rowWidth = Math.max(4000, ...boxes.map(box => box.w));
  put(0, 'SECTION'); put(2, 'HEADER'); put(9, '$ACADVER'); put(1, 'AC1009'); put(0, 'ENDSEC');
  put(0, 'SECTION'); put(2, 'TABLES'); put(0, 'TABLE'); put(2, 'LTYPE'); put(70, 1); put(0, 'LTYPE'); put(2, 'CONTINUOUS'); put(70, 0); put(3, 'Solid line'); put(72, 65); put(73, 0); put(40, 0); put(0, 'ENDTAB');
  put(0, 'TABLE'); put(2, 'LAYER'); put(70, Object.keys(dxfLayers).length); for (const [name, color] of Object.entries(dxfLayers)) { put(0, 'LAYER'); put(2, name); put(70, 0); put(62, color); put(6, 'CONTINUOUS'); } put(0, 'ENDTAB'); put(0, 'ENDSEC');
  put(0, 'SECTION'); put(2, 'ENTITIES');
  let x = 0, y = 0, rowHeight = 0;
  stones.forEach((stone, index) => {
    const box = boxes[index]!; if (x > 0 && x + box.w > rowWidth) { x = 0; y -= rowHeight + GAP; rowHeight = 0; }
    const dx = x - box.x, dy = y - box.h - box.y, thickness = measureValue(snapshot, stone.thicknessMeasureId), size = Math.max(12, Math.min(40, box.w / 16));
    contour('KONTUR', stone.finishedContour, dx, dy, 'AUSSCHNITT');
    const features = hostMachining(snapshot, stone.id); for (const feature of features) contour(layerOf[feature.machiningType], feature.contour, dx, dy);
    text('BESCHRIFTUNG', x, y + size * 1.9, size, `Pos. ${index + 1}  ${stone.label}`); text('BESCHRIFTUNG', x, y + size * .5, size * .7, `${fixed(box.w)} x ${fixed(box.h)} x ${thickness === null ? 'Stärke offen' : fixed(Number(thickness))} mm`);
    features.filter(feature => feature.machiningType !== 'cutout').forEach((feature, i) => { const depth = machiningDepth(snapshot, feature); text('BESCHRIFTUNG', x, y - box.h - size * (1.1 + i), size * .6, `${machiningNames[feature.machiningType]}${feature.face === 'back' ? ' Rückseite' : ''}: Tiefe ${depth === null ? 'offen' : fixed(Number(depth)) + ' mm'}`); });
    for (const element of snapshot.elements) if (element.kind === 'inscription' && element.surfaceElementId === stone.id && element.phase === 'planned') { const height = Number(measureValue(snapshot, element.requestedHeightMeasureId) ?? 20); put(0, 'POINT'); put(8, 'INSCHRIFT_LAGE'); put(10, fixed(Number(element.originUV.uMm) + dx)); put(20, fixed(Number(element.originUV.vMm) + dy)); put(30, 0); text('INSCHRIFT_LAGE', Number(element.originUV.uMm) + dx + 4, Number(element.originUV.vMm) + dy, Math.max(8, Math.min(20, height * .4)), `${element.exactText.replace(/\s*\n\s*/g, ' / ')} (${element.alignment === 'center' ? 'Mitte' : element.alignment === 'right' ? 'rechts' : 'links'}, Höhe ${fixed(height)} mm)`); }
    x += box.w + GAP; rowHeight = Math.max(rowHeight, box.h + size * (2.6 + features.length));
  });
  put(0, 'ENDSEC'); put(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
