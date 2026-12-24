import type {Row} from './types.ts';

/** Fields that carry the machinery of a proposal and are shown elsewhere or not at all. */
const hidden = new Set(['initial_plan', 'operations', 'lines', 'idempotencyKey', 'expectedVersion', 'ai_proposal_id']);
const plain = (value: unknown) => value === null || value === undefined ? '' : String(value).trim();
const amount = (value: string) => /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null;

/** „4200“ and „4200.00“ are the same amount, a stamp and its day the same date. */
export function sameValue(left: unknown, right: unknown): boolean {
  const a = plain(left), b = plain(right);
  if (a === b) return true;
  // A leading zero belongs to a phone number or a postcode, not to an amount.
  if (/^-?0\d/.test(a) || /^-?0\d/.test(b)) return false;
  const x = amount(a), y = amount(b);
  if (x !== null && y !== null) return x === y;
  return /^\d{4}-\d\d-\d\d$/.test(b) && a.startsWith(b + 'T') || /^\d{4}-\d\d-\d\d$/.test(a) && b.startsWith(a + 'T');
}

export type ProposalField = {key: string; next: unknown; last: unknown; kept: boolean};
/** What a proposal would write. Today's values are known only for the record that is open; without them nothing counts as kept. */
export function proposalFields(input: Row, today: Row | null): {changes: ProposalField[]; kept: ProposalField[]} {
  const all = Object.entries(input).filter(([key]) => !hidden.has(key)).map(([key, next]) => ({key, next, last: today?.[key] ?? null, kept: !!today && sameValue(today[key], next)}));
  return {changes: all.filter(field => !field.kept), kept: all.filter(field => field.kept)};
}
