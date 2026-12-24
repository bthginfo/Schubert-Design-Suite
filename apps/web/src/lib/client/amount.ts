import {display} from './api.ts';

const areas = new Set(['m2', 'm3']);
/** „32,28 m²“: areas read with two decimals, everything else as recorded. A small rest never turns into zero. */
export function amountText(value: unknown, unit?: string | null): string {
  const amount = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(amount)) return '—';
  const short = areas.has(unit ?? '') && (amount === 0 || Math.abs(amount) >= .005);
  return [new Intl.NumberFormat('de-DE', {maximumFractionDigits: short ? 2 : 6}).format(amount), unit ? display(unit) : ''].filter(Boolean).join('\u00a0');
}
