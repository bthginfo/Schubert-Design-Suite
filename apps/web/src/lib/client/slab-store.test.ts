import {describe, expect, it} from 'vitest';
import {arranged, finishOf, fits, heldFor, leftOver, matches, noWish, rackLayout, racks, sharedScale, sizeLine, sizeOf, sizeText, spokenSlab, stoneName, storeSentence, typedLength, type StoreItem} from './slab-store.ts';

const item = (id: string, width: number | null, height: number | null, more: Partial<StoreItem> = {}): StoreItem => ({
  id, version: 1, number: id, name: 'Nero Assoluto', kind: 'slab', status: 'available', quantity: width && height ? String(width * height / 1e6) : '1', reserved_quantity: '0', unit: 'm2', currency: 'EUR',
  width_mm: width === null ? null : String(width), height_mm: height === null ? null : String(height), thickness_mm: '30.000000', grain_direction: null, lot_number: null, defects: null, product_name: null, surface: null, location_id: null, location_name: null,
  photo_version_id: null, reservations: null, ...more
});

describe('slab store', () => {
  it('stands every slab on its long side and leaves out slabs without a size', () => {
    expect(sizeOf(item('a', 1200, 2400))).toEqual({long: 2400, short: 1200});
    expect(sizeOf(item('a', 1200, null))).toBeNull();
    expect(sizeText(item('a', 1200, 2400))).toBe('2400 × 1200 mm');
  });
  it('reads lengths the way people type them', () => {
    expect([typedLength('1200'), typedLength('1.200'), typedLength(' 1 200 '), typedLength('120,5'), typedLength(''), typedLength('ca. 3 m')]).toEqual([1200, 1200, 1200, 120.5, 0, 0]);
  });
  it('knows whether a piece comes out of a slab, whichever side was typed first', () => {
    const slab = sizeOf(item('a', 2400, 1200));
    expect(fits(slab, {long: 2400, short: 1200})).toBe(true);
    expect(fits(slab, {long: 600, short: 2300})).toBe(true);
    expect(fits(slab, {long: 1300, short: 1300})).toBe(false);
    expect(fits(slab, {long: 0, short: 0})).toBe(true);
    expect(fits(null, {long: 10, short: 10})).toBe(false);
    expect(fits(slab, {long: 1500, short: 0})).toBe(true);
  });
  it('offers the smallest free piece that is large enough first', () => {
    const items = [item('large', 2900, 1750), item('held', 1000, 700, {reserved_quantity: '0.7'}), item('rest', 1240, 820, {kind: 'remnant'}), item('small', 700, 400, {kind: 'remnant'})];
    expect(arranged(items, {...noWish, long: 900, short: 600}).map(entry => entry.id)).toEqual(['rest', 'large', 'held']);
    expect(arranged(items, {...noWish, long: 900, short: 600, free: true}).map(entry => entry.id)).toEqual(['rest', 'large']);
  });
  it('filters by thickness and place', () => {
    const slab = item('a', 2400, 1200, {thickness_mm: '20.000000', location_id: 'yard'});
    expect(matches(slab, {...noWish, thick: '20'})).toBe(true);
    expect(matches(slab, {...noWish, thick: '30'})).toBe(false);
    expect(matches(slab, {...noWish, place: 'hall'})).toBe(false);
  });
  it('draws all slabs in one scale and fills a rack with whole slabs', () => {
    const large = item('a', 3200, 1800), small = item('b', 900, 600);
    for (const [width, side] of [[1500, 4], [1136, 3], [720, 2], [358, 2], [288, 2]] as const) {
      expect(sharedScale([large, small], width)).toBe(sharedScale([large], width));
      expect(racks([large, large, large, large], width, sharedScale([large], width)).filter(cell => !cell.row)).toHaveLength(side);
    }
    expect(sharedScale([small], 1136)).toBe(.16);
  });
  it('does not let one overlong strip shrink the whole store', () => {
    const usual = [2900, 2800, 2700, 2600, 2400, 2400, 2400].map((long, index) => item(String(index), long, 1500)), strip = item('strip', 4600, 300);
    for (const width of [1136, 720, 358]) {
      const scale = sharedScale([...usual, strip], width);
      expect(scale).toBeCloseTo(Math.min(sharedScale(usual, width), (width - rackLayout(width).ruler - rackLayout(width).gap) / 4600), 9);
      expect(racks([strip], width, scale)[0]!.width).toBeLessThanOrEqual(width);
    }
    // A slightly longer slab still belongs to the usual ones.
    expect(sharedScale([...usual, item('b', 3200, 300)], 1136)).toBeCloseTo((1136 - 38 - 102) / (3 * 3200), 9);
  });
  it('says name, size, place and state of a slab in one go', () => {
    expect(spokenSlab(item('a', 2400, 1200, {location_name: 'Hof', defects: 'Ecke bestoßen'}))).toBe('Nero Assoluto, 2400 × 1200 mm, 30 mm stark, Hof, frei, Ecke bestoßen');
    expect(spokenSlab(item('a', 2400, 1200, {reserved_quantity: '2.88', reservations: [{order_id: '1', order_number: 'A', order_title: 'Grabmal Lenz', quantity: '2.88'}]}))).toBe('Nero Assoluto, 2400 × 1200 mm, 30 mm stark, reserviert für Grabmal Lenz');
  });
  it('fills racks from left to right on a common beam', () => {
    const cells = racks([item('a', 2900, 1750), item('b', 2900, 1600), item('c', 2400, 1200), item('d', 900, 600)], 1136, .11);
    expect(cells.map(cell => [cell.item.id, cell.row, cell.first])).toEqual([['a', 0, true], ['b', 0, false], ['c', 0, false], ['d', 1, true]]);
    expect(cells[1]!.bay).toBe(1750 * .11);
    expect(cells[2]!.width / cells[0]!.width).toBeCloseTo(2400 / 2900, 6);
    for (const row of [0, 1]) expect(38 + cells.filter(cell => cell.row === row).reduce((sum, cell) => sum + cell.cell, 0)).toBeCloseTo(1136, 6);
  });
  it('does not repeat the size inside the name', () => {
    expect(stoneName({name: 'Kalksteinplatte 2400 × 1200 × 30'})).toBe('Kalksteinplatte');
    expect(stoneName({name: 'Padang TG33 Hellgrau, geflammt'})).toBe('Padang TG33 Hellgrau, geflammt');
    expect(stoneName({name: '2400 x 1200'})).toBe('2400 x 1200');
  });
  it('keeps the space after the comma between size and thickness', () => {
    expect(sizeLine(item('a', 1240, 820, {thickness_mm: '20.000000'}))).toBe('1240\u00a0×\u00a0820\u00a0mm, 20\u00a0mm\u00a0stark');
    expect(sizeLine(item('a', 1240, 820, {thickness_mm: null}))).toBe('1240\u00a0×\u00a0820\u00a0mm');
    expect(sizeLine(item('a', null, null))).toBe('30\u00a0mm\u00a0stark');
  });
  it('takes the finish from the words that are really there', () => {
    expect(finishOf(item('a', 1, 1, {name: 'Padang, geflammt'}))).toBe('flamed');
    expect(finishOf(item('a', 1, 1, {surface: 'gestockt'}))).toBe('bush_hammered');
    expect(finishOf(item('a', 1, 1))).toBeNull();
  });
  it('says when part of a slab was taken and for whom it waits', () => {
    expect(leftOver(item('a', 2400, 1200, {quantity: '1.8'}))).toBe('noch 1,8 von 2,88 m²');
    expect(leftOver(item('a', 2400, 1200))).toBe('');
    const entry = {order_id: '1', order_number: 'AUF-1', quantity: '1'};
    expect(heldFor(item('a', 1, 1, {reservations: [{...entry, order_title: 'Grabmal Lenz'}]}))).toBe('Grabmal Lenz');
    expect(heldFor(item('a', 1, 1, {reservations: [{...entry, order_title: null}, {...entry, order_title: 'Bad'}, {...entry, order_title: 'Küche'}]}))).toBe('AUF-1 und 2 weitere');
  });
  it('sums up in one sentence', () => {
    const all = [item('a', 2000, 1000), item('b', 2000, 1000, {reserved_quantity: '2'}), item('c', 1000, 500, {kind: 'remnant'})];
    expect(storeSentence(all, all, noWish)).toBe('2 Platten und ein Reststück, 2,5 m² frei.');
    const wish = {...noWish, long: 1500, short: 800};
    expect(storeSentence(all, arranged(all, wish), wish)).toBe('2 Platten sind groß genug, 1 davon frei. Die kleinste steht vorn.');
    expect(storeSentence(all, [], wish)).toBe('Keine Platte ist groß genug.');
    expect(storeSentence([], [], noWish)).toBe('Noch keine Platte im Lager.');
    expect(storeSentence([all[2]!], [all[2]!], noWish)).toBe('Ein Reststück, 0,5 m² frei.');
  });
});
