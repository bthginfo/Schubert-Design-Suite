import type {Field, Row} from './types';

/** What a form already holds, said the way the finished record will say it. */
const given = (value: unknown) => value !== undefined && value !== null && value !== false && String(value).trim() !== '';
const day = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});

/** One entry in words. Structures such as working weeks or column mappings speak for themselves in the form. */
export function enteredWord(field: Field, value: unknown, name = '', currency = 'EUR'): string {
  if (!given(value) || typeof value === 'object') return '';
  const text = String(value).trim().replace(/\s+/g, ' ');
  switch (field.type) {
    case 'checkbox': return field.label;
    case 'reference': return name;
    case 'select': return field.options?.find(option => option.value === text)?.label ?? text;
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(text) ? day.format(new Date(text + 'T12:00:00Z')) : '';
    case 'datetime-local': return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) ? `${day.format(new Date(text.slice(0, 10) + 'T12:00:00Z'))}, ${text.slice(11, 16)} Uhr` : '';
    case 'money': return `${text} ${currency === 'EUR' ? '€' : currency}`;
    default: return text.length > 60 ? text.slice(0, 58).trimEnd() + ' …' : text;
  }
}
export type SectionMark = 'empty' | 'missing' | 'filled';
export type SectionState = {mark: SectionMark; words: string; missing: number};
/** How far one part of a form is: what still has to be given, and the first few things that already stand there. */
export function sectionState(fields: Field[], values: Row, missing: ReadonlySet<string>, nameOf: (field: Field) => string, limit = 3): SectionState {
  const open = fields.filter(field => missing.has(field.key)).length;
  // Currency and country come filled in; they say nothing about the work already done.
  const words = fields.filter(field => !['currency', 'country'].includes(field.key)).map(field => enteredWord(field, values[field.key], field.type === 'reference' ? nameOf(field) : '', values.currency || 'EUR')).filter(Boolean);
  return {mark: open ? 'missing' : words.length ? 'filled' : 'empty', words: words.slice(0, limit).join(', '), missing: open};
}
const lineLabels: Record<string, string> = {description: 'Leistung', quantity: 'Menge', unit: 'Einheit', unit_price: 'Einzelpreis', tax_rate: 'Steuersatz', discount_percent: 'Rabatt', cost_unit: 'Geplante Kosten', line_type: 'Art der Position'};
/** The place of a problem as a person would point at it, e.g. „Position 2, Menge“. */
export function problemPlace(key: string, fields: Field[]): string {
  const line = key.match(/^lines\.(\d+)\.(.+)$/);
  return line ? `Position ${Number(line[1]) + 1}, ${lineLabels[line[2]!] ?? line[2]}` : fields.find(field => field.key === key)?.label ?? 'Eingabe';
}
