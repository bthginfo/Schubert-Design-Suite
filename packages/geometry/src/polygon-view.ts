import type { Contour } from '@schubert/contracts';
import { contourAreaMm2, contourParts, sampleRing } from './contours.js';
/** Sampled contour as plain numbers for drawing and counting. */
export type Polygon = { outer: [number, number][]; holes: [number, number][][] }[];
export function contourPolygon(contour: Contour, chordErrorMm = .15): Polygon {
  const ring = (edges: Contour['outer']) => sampleRing(edges, chordErrorMm).map(p => [Number(p.xMm), Number(p.yMm)] as [number, number]);
  return contourParts(contour).map(part => ({ outer: ring(part.outer), holes: part.holes.map(ring) }));
}
export const contourArea = (contour: Contour) => Number(contourAreaMm2(contour));
/** Parallel ring inside a border; null when the border would close the opening. */
export function insetRing(points:[number,number][],distance:number):[number,number][]|null{
 let area=0;points.forEach((p,i)=>{const q=points[(i+1)%points.length]!;area+=p[0]*q[1]-q[0]*p[1];});const sign=area>0?1:-1,ring:[number,number][]=[];
 const edges=points.map((p,i)=>{const q=points[(i+1)%points.length]!,l=Math.hypot(q[0]-p[0],q[1]-p[1]);return{p,l,dx:(q[0]-p[0])/l,dy:(q[1]-p[1])/l};}).filter(e=>e.l>1e-6);
 for(let i=0;i<edges.length;i++){const a=edges[(i+edges.length-1)%edges.length]!,b=edges[i]!,nx=-(a.dy+b.dy)*sign,ny=(a.dx+b.dx)*sign,l=Math.hypot(nx,ny)||1,cos=Math.max(.2,(nx*-b.dy*sign+ny*b.dx*sign)/l);ring.push([b.p[0]+nx/l*distance/cos,b.p[1]+ny/l*distance/cos]);}
 for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!,e=edges[i]!;if((b[0]-a[0])*e.dx+(b[1]-a[1])*e.dy<=0)return null;}
 return ring;
}
