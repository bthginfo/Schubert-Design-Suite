import {describe, expect, it} from 'vitest';
import {invoiceNote, invoiceStand, letteringChecks, letteringLines, longDay, longMoment, openingLine, openSteps, planChoices, publicationName} from './customer-view.ts';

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
    expect(openingLine([{...design, allowed_actions: ['design']}, quote], money)).toBe('Ihr Entwurf und Ihr Angebot liegen bereit. Gefällt Ihnen der Entwurf, geben Sie ihn hier frei.');
    expect(openingLine([{...design, allowed_actions: ['design'], declared: [{kind: 'inscription', received_at: '2026-12-24T13:05:26Z'}]}], money)).toBe('Ihr Entwurf liegt bereit. Die Inschrift ist bestätigt, jetzt fehlt nur noch Ihre Freigabe der Gestaltung.');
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
    expect(longMoment('2026-12-24T13:05:40.000Z')).toBe('24. Dezember 2026, 14:05 Uhr');
    expect(longMoment(undefined)).toBe('');
  });
});

describe('what an invoice still asks for', () => {
  const invoice = {entity_type: 'invoice', payment_status: 'open', gross_total: '1428.00', payable_total: '1200.00', open_amount: '1200.00', due_date: '2027-01-12'}, calm = 'Zurzeit müssen Sie nichts entscheiden. Hier finden Sie alles zu Ihrem Vorhaben.';
  it('an advance carried over into the final invoice is never asked for a second time', () => {
    for (const carried of [{...invoice, payment_status: 'transferred', open_amount: '0.00'}, {...invoice, payment_status: 'transferred', open_amount: undefined}]) {
      expect(invoiceStand(carried)).toEqual({state: 'carried', rest: null}); expect(openingLine([carried], money)).toBe(calm);
      expect(invoiceNote(carried, money)).toBe('In der Schlussrechnung berücksichtigt, hier ist nichts mehr zu zahlen.');
    }
    expect(openingLine([{...invoice, payment_status: 'transferred', open_amount: '0.00'}, {...invoice, payable_total: '952.00', open_amount: '952.00'}], money)).toBe('Eine Rechnung über 952,00 € ist offen, zahlbar bis zum 12. Januar 2027.');
  });
  it('after a part payment only the rest is named, and without a known rest no amount at all', () => {
    const part = {...invoice, payment_status: 'partially_paid', open_amount: '400.00'};
    expect(invoiceStand(part)).toEqual({state: 'part', rest: '400.00'}); expect(openingLine([part], money)).toBe('Von einer Rechnung sind noch 400,00 € offen, zahlbar bis zum 12. Januar 2027.');
    expect(invoiceNote(part, money)).toBe('Rest von 1.200,00 €, zahlbar bis zum 12. Januar 2027');
    const unknown = {...part, open_amount: undefined};
    expect(invoiceStand(unknown)).toEqual({state: 'part', rest: null}); expect(openingLine([unknown], money)).toBe('Eine Rechnung ist erst teilweise bezahlt, der Rest ist zahlbar bis zum 12. Januar 2027.');
    expect(invoiceNote(unknown, money)).toBe('Teilweise bezahlt, der Rest ist zahlbar bis zum 12. Januar 2027');
  });
  it('a cancelled invoice and a credit note ask for nothing', () => {
    const cancelled = {...invoice, open_amount: '0'}, credit = {...invoice, gross_total: '-1428.00', payable_total: '-1200.00', open_amount: '-1200.00'};
    expect(invoiceStand(cancelled)).toEqual({state: 'corrected', rest: null}); expect(invoiceNote(cancelled, money)).toBe('Berichtigt, hier ist nichts mehr zu zahlen.');
    expect(invoiceStand(credit)).toEqual({state: 'credit', rest: null}); expect(invoiceNote(credit, money)).toBe('Dieser Betrag ist zu Ihren Gunsten.');
    expect(openingLine([cancelled, credit], money)).toBe(calm);
  });
  it('an open and a paid invoice read as before', () => {
    expect(invoiceStand(invoice)).toEqual({state: 'open', rest: '1200.00'}); expect(invoiceNote(invoice, money)).toBe('Zahlbar bis zum 12. Januar 2027'); expect(invoiceNote({...invoice, due_date: null}, money)).toBe('');
    expect(invoiceStand({...invoice, open_amount: undefined})).toEqual({state: 'open', rest: '1200.00'}); expect(invoiceNote({...invoice, payment_status: 'paid', open_amount: '0.00'}, money)).toBe('Bezahlt');
    expect(openingLine([invoice, {...invoice, payment_status: 'partially_paid', open_amount: '1.00'}], money)).toBe('2 Rechnungen sind offen.');
  });
});
