import type {MoneyEntry, MoneyGroup, MoneyStage} from '@schubert/contracts';
import {currencyAmount} from './finance.ts';
import {dayWord} from './today.ts';

export type {MoneyStage} from '@schubert/contracts';
const some = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const total = (group: MoneyGroup) => group.sums.map(sum => currencyAmount(sum.amount, sum.currency)).join(' und ');

type View = {name: string; /** One word that says how the sum is meant. */ basis: 'netto' | 'brutto'; title: string; source: string; empty: string; note: (stage: MoneyStage) => string; beside?: (group: MoneyGroup) => string};
const views: Record<MoneyStage['key'], View> = {
  offered: {
    name: 'Angeboten', basis: 'netto', title: 'Angebote beim Kunden', source: 'Freigegebene Angebote, zu denen noch keine Antwort da ist.', empty: 'Zurzeit liegt kein Angebot bei einem Kunden.',
    note: stage => stage.count ? `${some(stage.count, 'Angebot wartet', 'Angebote warten')} auf Antwort` : 'Kein Angebot beim Kunden',
    beside: group => some(group.count, 'Entwurf ansehen', 'Entwürfe ansehen') + (group.sums.length ? ` (${total(group)})` : ''),
  },
  ordered: {
    name: 'Beauftragt', basis: 'netto', title: 'Laufende Aufträge', source: 'Vereinbarter Auftragswert aller Aufträge, die noch nicht abgeschlossen sind.', empty: 'Zurzeit läuft kein Auftrag.',
    note: stage => !stage.count ? 'Kein laufender Auftrag' : some(stage.count, 'laufender Auftrag', 'laufende Aufträge') + (stage.open ? `, ${stage.open === stage.count ? 'ohne' : `${stage.open} ohne`} Betrag` : ''),
  },
  invoiced: {
    name: 'Berechnet', basis: 'netto', title: 'Rechnungen dieses Jahres', source: 'Ausgestellte Rechnungen und Korrekturen. Anzahlungen und Abschläge zählen erst mit der Schlussrechnung.', empty: 'In diesem Jahr ist noch keine Rechnung ausgestellt.',
    note: stage => stage.count ? `${some(stage.count, 'Rechnung', 'Rechnungen')} in diesem Jahr` : 'Noch keine Rechnung in diesem Jahr',
    beside: group => some(group.count, 'Rechnungsentwurf ansehen', 'Rechnungsentwürfe ansehen') + (group.sums.length ? ` (${total(group)})` : ''),
  },
  paid: {
    name: 'Bezahlt', basis: 'brutto', title: 'Zahlungseingänge dieses Jahres', source: 'Gebuchte Eingänge abzüglich Erstattungen an Kunden.', empty: 'In diesem Jahr ist noch kein Zahlungseingang erfasst.',
    note: stage => stage.count ? `${some(stage.count, 'Zahlung', 'Zahlungen')} in diesem Jahr` : 'Noch kein Eingang in diesem Jahr',
    beside: group => some(group.count, 'Zahlung einer Rechnung zuordnen', 'Zahlungen einer Rechnung zuordnen'),
  },
  overdue: {
    name: 'Überfällig', basis: 'brutto', title: 'Überfällige Rechnungen', source: 'Offene Beträge, deren Zahlungsziel vorbei ist, die ältesten zuerst.', empty: 'Keine Rechnung ist überfällig.',
    note: stage => stage.count ? some(stage.count, 'Rechnung über dem Ziel', 'Rechnungen über dem Ziel') : 'Nichts überfällig',
    beside: group => `Alle offenen Beträge ansehen (${total(group)})`,
  },
};
export const stageView = (stage: MoneyStage): View => views[stage.key];
/** „netto, 5 Angebote warten auf Antwort“ */
export const stageText = (stage: MoneyStage): string => { const view = stageView(stage), said = view.note(stage); return stage.sums.length ? `${view.basis}, ${said}` : said; };
export const entryAmount = (entry: MoneyEntry): string => entry.amount === null ? 'Betrag fehlt' : currencyAmount(entry.amount, entry.currency ?? 'EUR');
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
/** The day that matters for an entry, in words, and whether it has passed. */
export function entryDay(key: MoneyStage['key'], entry: MoneyEntry, today: string): {text: string; late: boolean} {
  const day = entry.day?.slice(0, 10); if (!day) return {text: key === 'ordered' ? 'Kein Termin' : '', late: false};
  const past = daysBetween(day, today), word = dayWord(day, today), written = /^\d/.test(word) ? `am ${word}` : word;
  if (key === 'overdue') return {text: past === 1 ? 'Seit gestern fällig' : `Seit ${past} Tagen fällig`, late: true};
  if (key === 'offered') return past > 0 ? {text: 'Frist abgelaufen', late: true} : {text: `Gültig bis ${word}`, late: false};
  if (key === 'ordered') return past > 0 ? {text: `Termin war ${written}`, late: true} : {text: `Fertig bis ${word}`, late: false};
  return {text: key === 'invoiced' ? `Gestellt ${written}` : `Eingang ${written}`, late: false};
}
