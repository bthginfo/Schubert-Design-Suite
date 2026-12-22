import type { Row } from './types.ts';
import { formatNumberInput } from './number-input.ts';

export type PlanChange =
  | { kind: 'quantity'; lineId: string; label: string; unit: string; from: string; to: string; quantity: string; description: string }
  | { kind: 'design'; lineId: string; label: string; from: string; to: string; description: string }
  | { kind: 'removed'; lineId: string; label: string }
  | { kind: 'added'; label: string; line: Row };
export type PlanChanges = { name: string; href: string; quoted: number; current: number; changes: PlanChange[] };

/** Applies the current plan to the positions of an open quote form. Prices a person entered stay as they are. */
export function takePlanChanges(lines: Row[], plan: PlanChanges, taxRate: string) {
  const removed = new Set(plan.changes.flatMap(change => change.kind === 'removed' ? [change.lineId] : []));
  const next = lines.filter(line => !removed.has(line.id)).map(line => plan.changes.reduce((row, change) => {
    if (change.kind === 'quantity' && change.lineId === row.id) return { ...row, quantity: formatNumberInput(change.quantity), description: change.description };
    if (change.kind === 'design' && change.lineId === row.id) return { ...row, description: change.description };
    return row;
  }, line));
  // New parts follow the planned ones, before delivery and installation when these close the quote.
  const added = plan.changes.flatMap(change => change.kind === 'added' ? [{
    client_key: crypto.randomUUID(), description: change.line.description, quantity: formatNumberInput(change.line.quantity), unit: change.line.unit,
    unit_price: change.line.unit_price ? formatNumberInput(change.line.unit_price) : '', tax_rate: change.line.tax_rate ? formatNumberInput(change.line.tax_rate) : taxRate,
    discount_percent: '0', line_type: 'item', optional: false, selected: true,
    ...(change.line.product_id ? { product_id: change.line.product_id } : {}), ...(change.line.price_version_id ? { price_version_id: change.line.price_version_id } : {}),
  }] : []);
  let at = next.length; while (at > 0 && /^(Lieferung|Montage)/.test(String(next[at - 1].description))) at--;
  return {
    lines: [...next.slice(0, at), ...added, ...next.slice(at)],
    notes: (notes: string) => notes.replace(/^(Quelle: Planung .*, Revision )\d+/m, (_, text: string) => text + plan.current),
  };
}
