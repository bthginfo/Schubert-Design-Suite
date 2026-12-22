import type { Contour, EdgeProfileUse, PathEdge } from '@schubert/contracts';
import { contourEdges, contourParts, sampleRing } from './contours.js';

/**
 * Display body of a stone piece with real edge profiles. The canonical contour
 * and thickness stay untouched: every profile only removes material inside the
 * finished dimensions, so outer measures in 3D equal the plan. Floating point is
 * fine here because nothing is written back.
 */
export type SolidMesh = { positions: number[]; normals: number[]; uvs: number[]; indices: number[] };
/** `rough` holds hand-broken edges, so they can carry their own surface. */
export type StoneSolid = { face: SolidMesh; side: SolidMesh; rough: SolidMesh; back: SolidMesh };
export type Triangulate = (outer: [number, number][], holes: [number, number][][]) => number[][];
type ProfileUse = { profile: string; size: number; both: boolean };
type Segment = { ax: number; ay: number; length: number; nx: number; ny: number; use: ProfileUse; start: number };

const emptyMesh = (): SolidMesh => ({ positions: [], normals: [], uvs: [], indices: [] });
const edgeKey = (e: PathEdge) => { const a = `${Number(e.from.xMm)},${Number(e.from.yMm)}`, b = `${Number(e.to.xMm)},${Number(e.to.yMm)}`; return a < b ? `${a}|${b}` : `${b}|${a}`; };
/** Edge numbers survive a change of size; a different edge sequence loses its assignment. */
export function keptEdgeProfiles(before: Contour, after: Contour, profiles: EdgeProfileUse[]): EdgeProfileUse[] {
  const rings = (c: Contour) => contourParts(c).flatMap(p => [p.outer, ...p.holes]).map(r => r.map(e => e.kind).join()).join('|');
  if (rings(before) === rings(after)) return profiles;
  // One profile all around was meant for the stone, not for a numbered edge.
  const first = profiles[0], count = contourParts(before)[0]!.outer.length, outer = new Set(profiles.filter(p => p.edgeIndex < count).map(p => p.edgeIndex));
  if (first && outer.size === count && profiles.every(p => p.profile === first.profile && p.sizeMm === first.sizeMm && !!p.bothSides === !!first.bothSides))
    return contourParts(after)[0]!.outer.map((_, edgeIndex) => ({ ...first, edgeIndex }));
  return [];
}
function hashNoise(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function valueNoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, f = (t: number) => t * t * (3 - 2 * t);
  const a = hashNoise(xi, yi), b = hashNoise(xi + 1, yi), c = hashNoise(xi, yi + 1), d = hashNoise(xi + 1, yi + 1);
  return (a + (b - a) * f(u)) * (1 - f(v)) + (c + (d - c) * f(u)) * f(v);
}
/** Profile seen from the front face downwards: [depth below the face, inset from the finished edge]. */
function profilePoints(use: ProfileUse, height: number): [number, number][] {
  const s = use.size, arc = (f: (t: number) => [number, number], n: number) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  if (s <= 0 && use.profile !== 'half_round') return [[0, 0]];
  switch (use.profile) {
    case 'arris': case 'chamfer': return [[0, s], [s, 0]];
    case 'round': return arc(t => [s - s * Math.cos(t * Math.PI / 2), s - s * Math.sin(t * Math.PI / 2)], 8);
    case 'half_round': { const r = height / 2; return arc(t => [r - r * Math.cos(t * Math.PI), r - r * Math.sin(t * Math.PI)], 18); }
    case 'ogee': return arc(t => [s * t, s * (.5 + .5 * Math.cos(Math.PI * t))], 12);
    case 'cove': return arc(t => [s * Math.sin(t * Math.PI / 2), s * Math.cos(t * Math.PI / 2)], 9);
    case 'stepped': return [[0, s], [s, s], [s, 0]];
    default: return [[0, 0]];
  }
}
/** Inset at a depth; `after` picks the value below a step. */
function insetAt(points: [number, number][], depth: number, after: boolean) {
  if (depth < points[0]![0] - 1e-9) return points[0]![1];
  const hits = points.filter(p => Math.abs(p[0] - depth) < 1e-6); if (hits.length) return (after ? hits.at(-1)! : hits[0]!)[1];
  for (let i = 1; i < points.length; i++) if (depth < points[i]![0]) { const [a, ia] = points[i - 1]!, [b, ib] = points[i]!; return ia + (ib - ia) * (depth - a) / (b - a); }
  return points.at(-1)![1];
}
function ringSegments(edges: PathEdge[], hole: boolean, useOf: (edge: PathEdge) => ProfileUse, chord: number) {
  let pieces = edges.map(edge => ({ use: useOf(edge), points: sampleRing([edge], chord).map(p => [Number(p.xMm), Number(p.yMm)] as [number, number]), end: [Number(edge.to.xMm), Number(edge.to.yMm)] as [number, number] }));
  const all = pieces.flatMap(p => p.points); let area = 0;
  for (let i = 0; i < all.length; i++) { const a = all[i]!, b = all[(i + 1) % all.length]!; area += a[0] * b[1] - b[0] * a[1]; }
  // Material lies to the left of the walking direction in outer rings and holes alike.
  if ((area > 0) === hole) pieces = pieces.map(p => ({ use: p.use, points: [p.end, ...p.points.slice(1).reverse()], end: p.points[0]! })).reverse();
  const segments: Segment[] = []; let start = 0;
  for (const piece of pieces) {
    const points = [...piece.points, piece.end];
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, ay] = points[i]!, [bx, by] = points[i + 1]!, length = Math.hypot(bx - ax, by - ay); if (length < 1e-6) continue;
      const parts = piece.use.profile === 'rock_face' && piece.use.size > 0 ? Math.min(400, Math.max(1, Math.round(length / 13))) : 1, dx = (bx - ax) / length, dy = (by - ay) / length;
      for (let k = 0; k < parts; k++) { segments.push({ ax: ax + dx * length * k / parts, ay: ay + dy * length * k / parts, length: length / parts, nx: dy, ny: -dx, use: piece.use, start }); start += length / parts; }
    }
  }
  return segments;
}
export function buildStoneSolid(input: { contour: Contour; host?: Contour; bottomMm: number; topMm: number; heightMm: number; profiles?: EdgeProfileUse[]; defaultProfile?: { profile: string; sizeMm: number };
  triangulate: Triangulate; chordErrorMm?: number; grainDeg?: number; uvOffset?: [number, number] }): StoneSolid {
  const { contour, bottomMm: bottom, topMm: top, heightMm: height, triangulate } = input, host = input.host ?? contour, grain = (input.grainDeg ?? 0) * Math.PI / 180, [ou, ov] = input.uvOffset ?? [0, 0];
  const byEdge = new Map(contourEdges(host).map((edge, index) => [edgeKey(edge), input.profiles?.find(p => p.edgeIndex === index)] as const));
  const xs = contourEdges(host).flatMap(e => [Number(e.from.xMm), Number(e.to.xMm)]), ys = contourEdges(host).flatMap(e => [Number(e.from.yMm), Number(e.to.yMm)]);
  const span = Math.max(1, Math.min(Math.max(...xs) - Math.min(...xs) || 1e9, Math.max(...ys) - Math.min(...ys) || 1e9));
  const build = (scale: number): StoneSolid | null => {
    const mesh: StoneSolid = { face: emptyMesh(), side: emptyMesh(), rough: emptyMesh(), back: emptyMesh() }; let valid = true;
    const useOf = (edge: PathEdge): ProfileUse => {
      const chosen = byEdge.get(edgeKey(edge)), fallback = input.defaultProfile ?? { profile: 'arris', sizeMm: 1.5 };
      const profile = chosen?.profile ?? fallback.profile, both = chosen ? !!chosen.bothSides || profile === 'arris' : true;
      return { profile, both, size: Math.min((chosen ? Number(chosen.sizeMm) : fallback.sizeMm), height * (both ? .45 : .9), span * .4) * scale };
    };
    for (const part of contourParts(contour)) {
      const caps: { top: [number, number][]; bottom: [number, number][] }[] = [];
      for (const [ringIndex, ring] of [part.outer, ...part.holes].entries()) {
        const segments = ringSegments(ring, ringIndex > 0, useOf, input.chordErrorMm ?? .15), count = segments.length; if (count < 3) return null;
        const profiles = new Map<ProfileUse, [number, number][]>(), pointsOf = (use: ProfileUse) => { let p = profiles.get(use); if (!p) { p = profilePoints(use, height); profiles.set(use, p); } return p; };
        // Depth levels: all bends of all profiles on this ring, a step twice.
        const levels: { depth: number; after: boolean }[] = [], add = (depth: number, step: boolean) => { if (depth < height - top - 1e-6 || depth > height - bottom + 1e-6) return; levels.push({ depth, after: false }); if (step) levels.push({ depth, after: true }); };
        const from = height - top, to = height - bottom; add(from, false); add(to, false);
        for (const use of new Set(segments.map(s => s.use))) {
          const points = pointsOf(use);
          for (const [depth] of points) { const step = points.filter(p => Math.abs(p[0] - depth) < 1e-6).length > 1; add(depth, step); if (use.both) add(height - depth, step); }
          if (use.profile === 'rock_face' && use.size > 0) { const rows = Math.min(24, Math.max(3, Math.round((to - from) / 13))); for (let i = 1; i < rows; i++) add(from + (to - from) * i / rows, false); }
        }
        const rows = levels.sort((a, b) => a.depth - b.depth || Number(a.after) - Number(b.after)).filter((row, i, list) => !i || row.depth - list[i - 1]!.depth > 1e-4 || row.after !== list[i - 1]!.after);
        const inset = (segment: Segment, row: { depth: number; after: boolean }, along: number) => {
          const use = segment.use;
          if (use.profile === 'rock_face') { if (use.size <= 0) return 0; const s = segment.start + along, z = row.depth, edge = Math.min(1, Math.min(z - 0, height - z) / 14); return use.size * Math.min(1, (.12 + .62 * valueNoise(s / 58, z / 44) + .3 * valueNoise(s / 21 + 9, z / 19) + .14 * valueNoise(s / 9, z / 9 + 4)) * (.75 + .25 * edge) + (1 - edge) * .16); }
          const points = pointsOf(use), front = insetAt(points, row.depth, row.after); return use.both ? Math.max(front, insetAt(points, height - row.depth, !row.after)) : front;
        };
        // Vertex positions per level: intersection of the two shifted neighbouring edges.
        const grid = rows.map(row => segments.map((segment, i) => {
          const before = segments[(i + count - 1) % count]!, da = inset(before, row, before.length), db = inset(segment, row, 0), cross = before.nx * segment.ny - before.ny * segment.nx;
          if (Math.abs(cross) < .02) { const nx = before.nx + segment.nx, ny = before.ny + segment.ny, l = Math.hypot(nx, ny) || 1, d = (da + db) / 2; return [segment.ax - nx / l * d, segment.ay - ny / l * d] as [number, number]; }
          return [segment.ax + (-da * segment.ny + db * before.ny) / cross, segment.ay + (-db * before.nx + da * segment.nx) / cross] as [number, number];
        }));
        for (const line of grid) for (let i = 0; i < count; i++) { const a = line[i]!, b = line[(i + 1) % count]!, s = segments[i]!; if ((b[0] - a[0]) * -s.ny + (b[1] - a[1]) * s.nx < -1e-6) valid = false; }
        if (!valid) return null;
        const smooth = (i: number) => { const a = segments[(i + count - 1) % count]!, b = segments[i]!; return a.nx * b.nx + a.ny * b.ny > .88 && a.use.profile !== 'rock_face' && b.use.profile !== 'rock_face'; };
        const corner = (i: number, own: Segment): [number, number] => { if (!smooth(i)) return [own.nx, own.ny]; const a = segments[(i + count - 1) % count]!, b = segments[i]!, x = a.nx + b.nx, y = a.ny + b.ny, l = Math.hypot(x, y); return [x / l, y / l]; };
        for (let i = 0; i < count; i++) {
          const segment = segments[i]!, next = (i + 1) % count, depths = rows.map(row => inset(segment, row, 0)), rough = segment.use.profile === 'rock_face' && segment.use.size > 0;
          const slopes = rows.slice(1).map((row, k) => { const dz = row.depth - rows[k]!.depth, di = depths[k + 1]! - depths[k]!, l = Math.hypot(dz, di); return l < 1e-7 ? null : [dz / l, -di / l] as [number, number]; });
          const side = rough ? mesh.rough : mesh.side, n0 = corner(i, segment), n1 = corner(next, segment); let v = 0;
          for (let k = 0; k + 1 < rows.length; k++) {
            const slope = slopes[k]; if (!slope) continue;
            const blend = (other: [number, number] | null | undefined) => { if (!other || other[0] * slope[0] + other[1] * slope[1] < .82) return slope; const x = other[0] + slope[0], y = other[1] + slope[1], l = Math.hypot(x, y); return [x / l, y / l] as [number, number]; };
            const a = grid[k]![i]!, b = grid[k]![next]!, c = grid[k + 1]![next]!, d = grid[k + 1]![i]!, za = height - rows[k]!.depth, zb = height - rows[k + 1]!.depth, step = Math.hypot(rows[k + 1]!.depth - rows[k]!.depth, depths[k + 1]! - depths[k]!), base = side.positions.length / 3;
            side.positions.push(a[0], a[1], za, b[0], b[1], za, c[0], c[1], zb, d[0], d[1], zb);
            const u0 = segment.start / 1000 + ou, u1 = (segment.start + segment.length) / 1000 + ou, v0 = -v / 1000 + ov, v1 = -(v + step) / 1000 + ov; v += step;
            side.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            if (rough) {
              const e1 = [c[0] - a[0], c[1] - a[1], zb - za], e2 = [d[0] - b[0], d[1] - b[1], zb - za], n = [e2[1]! * e1[2]! - e2[2]! * e1[1]!, e2[2]! * e1[0]! - e2[0]! * e1[2]!, e2[0]! * e1[1]! - e2[1]! * e1[0]!], l = Math.hypot(...n) || 1, sign = n[0]! * segment.nx + n[1]! * segment.ny < 0 ? -1 : 1;
              for (let q = 0; q < 4; q++) side.normals.push(n[0]! / l * sign, n[1]! / l * sign, n[2]! / l * sign);
            } else {
              const upper = blend(slopes[k - 1]), lower = blend(slopes[k + 1]);
              side.normals.push(n0[0] * upper[0], n0[1] * upper[0], upper[1], n1[0] * upper[0], n1[1] * upper[0], upper[1], n1[0] * lower[0], n1[1] * lower[0], lower[1], n0[0] * lower[0], n0[1] * lower[0], lower[1]);
            }
            side.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
          }
        }
        caps.push({ top: grid[0]!, bottom: grid.at(-1)! });
      }
      for (const [target, key, z, normal] of [[mesh.face, 'top', top, 1], [mesh.back, 'bottom', bottom, -1]] as const) {
        const rings = caps.map(c => c[key]), flat = rings.flat(), base = target.positions.length / 3, c = Math.cos(grain), s = Math.sin(grain);
        for (const [x, y] of flat) { target.positions.push(x, y, z); target.normals.push(0, 0, normal); target.uvs.push((x * c + y * s) / 1000 + ou, (-x * s + y * c) / 1000 + ov); }
        for (const [p, q, r] of triangulate(rings[0]!, rings.slice(1)) as [number, number, number][]) {
          const [A, B, C] = [flat[p]!, flat[q]!, flat[r]!], ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
          target.indices.push(base + p, ...(ccw === (normal > 0) ? [base + q, base + r] : [base + r, base + q]));
        }
      }
    }
    return mesh;
  };
  return build(1) ?? build(.5) ?? build(.2) ?? build(0) ?? { face: emptyMesh(), side: emptyMesh(), rough: emptyMesh(), back: emptyMesh() };
}
/** Signed volume of the closed body in mm³; used to prove that profiles only remove material. */
export function solidVolumeMm3(solid: StoneSolid): number {
  let sum = 0; for (const part of [solid.face, solid.side, solid.rough, solid.back]) for (let i = 0; i < part.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => { const at = part.indices[i + k]! * 3; return part.positions.slice(at, at + 3); }) as [number[], number[], number[]];
    sum += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6;
  }
  return sum;
}
