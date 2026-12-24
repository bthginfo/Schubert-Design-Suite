import {describe, expect, it} from 'vitest';
import {enteredWord, problemPlace, sectionState} from './form-summary';
import type {Field} from './types';

const field = (key: string, type = 'text', more: Partial<Field> = {}) => ({key, label: key, type, ...more}) as Field;
describe('summary of a form', () => {
  it('says entries the way the finished record will', () => {
    expect(enteredWord(field('due', 'date'), '2026-12-24')).toBe('24. Dezember 2026');
    expect(enteredWord(field('from', 'datetime-local'), '2026-12-24T07:30')).toBe('24. Dezember 2026, 07:30 Uhr');
    expect(enteredWord(field('kind', 'select', {options: [{value: 'final', label: 'Schlussrechnung'}]}), 'final')).toBe('Schlussrechnung');
    expect(enteredWord(field('price', 'money'), '2.400,00')).toBe('2.400,00 €');
    expect(enteredWord(field('blind', 'checkbox', {label: 'Ohne Sollbestand zählen'}), true)).toBe('Ohne Sollbestand zählen');
    expect(enteredWord(field('notes', 'textarea'), 'x'.repeat(80))).toHaveLength(60);
  });
  it('stays silent about empty entries and structures', () => {
    for (const value of ['', '  ', null, undefined, false, {monday: 8}]) expect(enteredWord(field('a'), value)).toBe('');
    expect(enteredWord(field('due', 'date'), '24.12.')).toBe('');
  });
  it('knows how far a section is', () => {
    const fields = [field('title'), field('customer_id', 'reference'), field('currency', 'select')], name = () => 'Familie Lenz';
    expect(sectionState(fields, {currency: 'EUR'}, new Set(['title', 'customer_id']), name)).toEqual({mark: 'missing', words: '', missing: 2});
    expect(sectionState(fields, {title: 'Grabmal', customer_id: '1', currency: 'EUR'}, new Set(), name)).toEqual({mark: 'filled', words: 'Grabmal, Familie Lenz', missing: 0});
    expect(sectionState(fields, {currency: 'EUR'}, new Set(), name).mark).toBe('empty');
  });
  it('names the place of a problem', () => {
    expect(problemPlace('lines.1.quantity', [])).toBe('Position 2, Menge');
    expect(problemPlace('title', [field('title', 'text', {label: 'Titel'})])).toBe('Titel');
  });
});
