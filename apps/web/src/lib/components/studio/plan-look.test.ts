import { describe, expect, it } from 'vitest';
import type { InscriptionElement } from '@schubert/contracts';
import type { ViewShape } from '@schubert/geometry';
import { depthFaces, letteringWork, stoneLook } from './plan-look.ts';

const shape = (points: [number, number][]): ViewShape => ({ elementId: 's', kind: 'stone_piece', closed: true, points: points.map(([x, y]) => ({ xMm: String(x), yMm: String(y) })) }) as unknown as ViewShape;
describe('look of the plan', () => {
  it('shows the thickness only above and to the right of the exact front', () => {
    const faces = depthFaces(shape([[0, 0], [800, 0], [800, 1200], [0, 1200]]), 160);
    // The top catches the light, the right side lies in the shade; bottom and left stay as they are.
    expect(faces).toHaveLength(2); expect(Math.max(...faces.map(face => face.shade))).toBeGreaterThan(0); expect(Math.min(...faces.map(face => face.shade))).toBeLessThan(-40);
    for (const face of faces) for (const pair of face.d.match(/-?[\d.]+ -?[\d.]+/g)!) { const [x, y] = pair.split(' ').map(Number); expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(0); }
  });
  it('leaves flat things flat', () => { expect(depthFaces(shape([[0, 0], [800, 0], [800, 10], [0, 10]]), 4)).toEqual([]); });
  it('says when the stone is still open', () => { expect(stoneLook('s', undefined, null, 'memorial').known).toBe(false); });
  it('raises metal letters and cuts every other lettering in', () => {
    const text = (supplyForm: string, previewFinish?: string) => letteringWork({ supplyForm, previewFinish } as unknown as InscriptionElement);
    expect(text('individual_letters')).toEqual({ raised: true, plain: false }); expect(text('engraved')).toEqual({ raised: false, plain: false });
    expect(text('individual_letters', 'gold_leaf').raised).toBe(false); expect(text('engraved', 'natural')).toEqual({ raised: false, plain: true });
  });
});
