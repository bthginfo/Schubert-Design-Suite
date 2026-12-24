import {recordName} from './api.ts';
import type {Row} from './types.ts';

export type DeclarationKind = 'quote_acceptance' | 'design' | 'inscription' | 'delivery' | 'acceptance' | 'change_request' | 'withdrawal';
export type Declaration = {kind: DeclarationKind; /** On the page. */ label: string; /** The binding button at the end. */ button: string; done?: string; text: (item: Row) => string; note?: string};
export const savedNote = 'Wir speichern Ihre Erklärung zusammen mit dem hier angezeigten Stand. Einen Nachweis als PDF finden Sie danach in diesem Bereich.';
export const namedItem = (item: Row) => (item.number ? item.number + ' · ' : '') + recordName(item);
/** Every binding text is shown in full and can be extended; only a change request starts empty. */
export const declarations: Declaration[] = [
  {kind: 'quote_acceptance', label: 'Angebot verbindlich annehmen', button: 'Zahlungspflichtig beauftragen', done: 'Angenommen', text: item => `Ich nehme das Angebot ${namedItem(item)} in der angezeigten Fassung verbindlich an.`},
  {kind: 'design', label: 'Gestaltung freigeben', button: 'Diese Gestaltung freigeben', done: 'Gestaltung freigegeben', text: () => 'Ich gebe die angezeigte Gestaltung frei.', note: 'Die Freigabe gilt für die Gestaltung. Die technische Prüfung für die Fertigung übernimmt Schubert.'},
  {kind: 'inscription', label: 'Inschrift prüfen', button: 'Wortlaut und Schreibweise bestätigen', done: 'Inschrift bestätigt', text: () => 'Wortlaut und Schreibweise der angezeigten Inschrift sind richtig.', note: 'So, wie sie hier steht, wird die Inschrift ausgeführt. Fehlt etwas, brechen Sie ab und wählen „Änderung wünschen“.'},
  {kind: 'delivery', label: 'Lieferung bestätigen', button: 'Diesen Lieferumfang bestätigen', done: 'Lieferung bestätigt', text: () => 'Ich habe die angezeigte Lieferung erhalten.'},
  {kind: 'acceptance', label: 'Werkleistung abnehmen', button: 'Werkleistung abnehmen', done: 'Abgenommen', text: () => 'Ich nehme die angezeigte Leistung ab.'},
  {kind: 'change_request', label: 'Änderung wünschen', button: 'Änderungswunsch senden', text: () => '', note: 'Ihr Wunsch ändert noch nichts am Angebot oder Entwurf. Schubert meldet sich mit einem neuen Stand.'},
  {kind: 'withdrawal', label: 'Vertrag widerrufen', button: 'Widerruf bestätigen', done: 'Widerruf eingegangen', text: item => `Hiermit widerrufe ich den Vertrag zu ${namedItem(item)}.`, note: 'Ihr Widerruf geht sofort bei Schubert ein. Den Eingangsnachweis finden Sie danach in diesem Bereich.'},
];
export const declarationOf = (kind: string): Declaration => declarations.find(entry => entry.kind === kind)!;
/** The page thanks in one sentence and says where the proof will be. */
export const thanks = (kind: DeclarationKind): string => kind === 'withdrawal' ? 'Ihr Widerruf ist eingegangen. Der Eingangsnachweis wird unten bereitgestellt.' : kind === 'change_request' ? 'Ihr Änderungswunsch ist bei Schubert eingegangen.' : 'Vielen Dank. Ihre Erklärung ist gespeichert, der Nachweis wird unten bereitgestellt.';
