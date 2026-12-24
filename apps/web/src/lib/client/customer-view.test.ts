import {describe, expect, it} from 'vitest';
import {letteringChecks, letteringLines, longDay, openingLine, openSteps, planChoices, publicationName} from './customer-view.ts';

const money = (value: unknown) => `${Number(value).toLocaleString('de-DE', {minimumFractionDigits: 2})} €`;
const design = {id: 'd2', entity_type: 'design', variant_id: 'v1', revision: 2, allowed_actions: ['design', 'inscription', 'change_request']};
const quote = {id: 'q1', entity_type: 'quote', number: 'A-14', allowed_actions: ['quote_acceptance', 'change_request']};

describe('Kundenansicht', () => {
  it('shows an inscription line by line and keeps an empty line between two names', () => {
    expect(letteringLines('Anna Lenz  \n* 12.3.1941\n\nKarl Lenz\n')).toEqual(['Anna Lenz', '* 12.3.1941', '', 'Karl Lenz']);
    expect(letteringLines('\nFamilie\r\nLenz')).toEqual(['Familie', 'Lenz']);
  });
  it('asks for a tick per line and per text once there are many lines', () => {
    expect(letteringChecks([{id: 'a', lines: ['Anna', '', 'Karl']}]).map(item => item.lines[0])).toEqual(['Anna', 'Karl']);
    const poem = {id: 'b', lines: Array.from({length: 9}, (_, index) => `Zeile ${index}`)};
    expect(letteringChecks([{id: 'a', lines: ['Anna']}, poem])).toHaveLength(2);
  });
  it('names shared items in the words of a customer', () => {
    expect(publicationName(design)).toBe('Entwurf 2');
    expect(publicationName(quote)).toBe('Angebot A-14');
    expect(publicationName({entity_type: 'document', title: 'Grabplatzkarte'})).toBe('Grabplatzkarte');
    expect(publicationName({entity_type: 'delivery'})).toBe('Lieferung');
  });
  it('puts only the newest stand of a plan up for approval', () => {
    const steps = openSteps([{...design, id: 'd1', revision: 1, superseded: true}, quote, design]);
    expect(steps.map(step => `${step.kind} ${step.item.id}`)).toEqual(['inscription d2', 'design d2', 'quote_acceptance q1']);
  });
  it('says at the top what is waiting', () => {
    expect(openingLine([design, quote], money)).toBe('Ihr Entwurf und Ihr Angebot liegen bereit. Bitte prüfen Sie die Inschrift und geben Sie die Gestaltung frei.');
    expect(openingLine([{...design, allowed_actions: ['design']}], money)).toBe('Ihr Entwurf liegt bereit. Gefällt er Ihnen, geben Sie ihn hier frei.');
    expect(openingLine([{entity_type: 'invoice', payment_status: 'open', payable_total: '1200.00', due_date: '2027-01-12'}], money)).toBe('Eine Rechnung über 1.200,00 € ist offen, zahlbar bis zum 12. Januar 2027.');
    expect(openingLine([{entity_type: 'invoice', payment_status: 'paid', payable_total: '0'}], money)).toBe('Zurzeit müssen Sie nichts entscheiden. Hier finden Sie alles zu Ihrem Vorhaben.');
    expect(openingLine([], money)).toBe('Sobald etwas für Sie bereitliegt, steht es hier.');
  });
  it('sets proposals side by side and keeps their older stands apart', () => {
    const choices = planChoices([{...design, id: 'd1', revision: 1, superseded: true}, design, {...design, id: 'e1', variant_id: 'v2', variant_name: 'Mit Einfassung', revision: 1}]);
    expect(choices.map(choice => [choice.name, choice.item.id, choice.earlier.length])).toEqual([['Entwurf 2', 'd2', 1], ['Mit Einfassung', 'e1', 0]]);
  });
  it('writes dates in full', () => {
    expect(longDay('2026-12-24')).toBe('24. Dezember 2026');
    expect(longDay(null)).toBe('');
  });
});
