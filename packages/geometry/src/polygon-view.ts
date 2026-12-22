import type { Contour } from '@schubert/contracts';
import { contourAreaMm2, contourParts, sampleRing } from './contours.js';
/** Sampled contour as plain numbers for drawing and counting. */
export type Polygon = { outer: [number, number][]; holes: [number, number][][] }[];
export function contourPolygon(contour: Contour, chordErrorMm = .15): Polygon {
  const ring = (edges: Contour['outer']) => sampleRing(edges, chordErrorMm).map(p => [Number(p.xMm), Number(p.yMm)] as [number, number]);
  return contourParts(contour).map(part => ({ outer: ring(part.outer), holes: part.holes.map(ring) }));
}
export const contourArea = (contour: Contour) => Number(contourAreaMm2(contour));
