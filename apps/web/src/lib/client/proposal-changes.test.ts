import {describe, expect, it} from 'vitest';
import {proposalFields, sameValue} from './proposal-changes.ts';

describe('What a proposal changes', () => {
  it('treats the same amount and the same day as unchanged', () => {
    expect(sameValue('4200.00', '4200')).toBe(true);
    expect(sameValue('2026-12-24T00:00:00.000Z', '2026-12-24')).toBe(true);
    expect(sameValue(null, '')).toBe(true);
    expect(sameValue('4200.00', '4200.10')).toBe(false);
    expect(sameValue('Familie Lenz', 'Familie Lenz ')).toBe(true);
  });
  it('keeps a leading zero apart, because it is a phone number or a postcode', () => {
    expect(sameValue('0151', '151')).toBe(false);
    expect(sameValue('01067', '1067')).toBe(false);
  });
  it('separates changes from what stays, for the open record', () => {
    const {changes, kept} = proposalFields({name: 'Lenz', phone: '0151 1', lines: [], expectedVersion: 3}, {name: 'Lenz', phone: null});
    expect(changes).toEqual([{key: 'phone', next: '0151 1', last: null, kept: false}]);
    expect(kept.map(field => field.key)).toEqual(['name']);
  });
  it('claims nothing about a record that is not open', () => {
    const {changes, kept} = proposalFields({name: 'Lenz'}, null);
    expect(changes).toHaveLength(1);
    expect(kept).toEqual([]);
  });
});
