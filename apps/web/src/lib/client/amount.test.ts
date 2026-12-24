import {describe, expect, it} from 'vitest';
import {amountText} from './amount.ts';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');
describe('amounts', () => {
  it('shows areas with two decimals', () => {
    expect(plain(amountText('0.460800', 'm2'))).toBe('0,46 m²');
    expect(plain(amountText('32.2809', 'm2'))).toBe('32,28 m²');
    expect(plain(amountText('24.000000', 'm2'))).toBe('24 m²');
  });
  it('keeps a small rest and exact quantities', () => {
    expect(plain(amountText('0.002', 'm2'))).toBe('0,002 m²');
    expect(plain(amountText('0', 'm2'))).toBe('0 m²');
    expect(plain(amountText('1.2345', 'm'))).toBe('1,2345 m');
    expect(amountText(null, 'm2')).toBe('—');
    expect(amountText('3')).toBe('3');
  });
});
