import {describe,it,expect} from 'vitest';
import {mapImportRows,readDelimitedTable,reviewImportRow} from './import-staging.js';
/** Bytes as a German Windows program writes them (Windows-1252: € is 0x80). */
const windows=(text:string)=>Uint8Array.from([...text].map(char=>char==='€'?0x80:char.charCodeAt(0)));
/** What the mapping editor stores today, and what it stored before the direction was fixed. */
const editorMapping={legacy_id:'KdNr',number:'KdNr',name:'Name1',street:'Straße',postal_code:'PLZ',city:'Ort',email:'E-Mail'},earlierEditorMapping={KdNr:'legacy_id',Name1:'name','Straße':'street',PLZ:'postal_code',Ort:'city','E-Mail':'email'};
const customers=windows('KdNr;Name1;Straße;PLZ;Ort;E-Mail\r\n10001;Synthetik Müller, Jörg;Hauptstraße 12a;85057;Ingolstadt;joerg@example.invalid\r\n;Synthetik Ohne Nummer;Weg 3;85049;Ingolstadt;\r\n10003;;Weg 4;85049;Ingolstadt;\r\n');
describe('Staging a column-mapped German export',()=>{
 it('reads a Windows-1252 semicolon export with umlauts and trimmed column titles',()=>{const rows=readDelimitedTable(customers);expect(rows).toHaveLength(3);expect(rows[0]).toEqual({KdNr:'10001',Name1:'Synthetik Müller, Jörg','Straße':'Hauptstraße 12a',PLZ:'85057',Ort:'Ingolstadt','E-Mail':'joerg@example.invalid'});expect(readDelimitedTable(new TextEncoder().encode('﻿KdNr\t Name1 \n7\tMeier\n'))).toEqual([{KdNr:'7',Name1:'Meier'}]);});
 it('stages a row with its values for the mapping the editor produces',()=>{
  const {fields,rows}=mapImportRows(readDelimitedTable(customers),editorMapping,'customers');expect(fields).toEqual(editorMapping);
  expect(rows[0]!.data).toEqual({legacy_id:'10001',number:'10001',name:'Synthetik Müller, Jörg',street:'Hauptstraße 12a',postal_code:'85057',city:'Ingolstadt',email:'joerg@example.invalid'});
  const review=reviewImportRow('customers',rows[0]!.data,2,'diestein');expect(review.errors).toEqual([]);expect(review.legacyId).toBe('10001');
 });
 it('keeps batches working whose mapping was saved in the earlier direction',()=>{
  const {fields,rows}=mapImportRows(readDelimitedTable(customers),JSON.stringify(earlierEditorMapping),'customers');expect(fields).toEqual({legacy_id:'KdNr',name:'Name1',street:'Straße',postal_code:'PLZ',city:'Ort',email:'E-Mail'});
  expect(rows[0]!.data.name).toBe('Synthetik Müller, Jörg');expect(rows[0]!.data.legacy_id).toBe('10001');expect(reviewImportRow('customers',rows[0]!.data,2,'diestein').errors).toEqual([]);
 });
 it('keeps the source columns when nothing is mapped and still accepts identity mappings',()=>{
  const raw=[{legacy_id:'A1',name:'Synthetik'}];expect(mapImportRows(raw,{},'customers').rows[0]!.data).toEqual(raw[0]);expect(mapImportRows(raw,{legacy_id:'legacy_id',name:'name'},'customers').rows[0]!.data).toEqual(raw[0]);
  expect(mapImportRows([{Kunde:{Nr:'9',Name:'Synthetik'}}],{legacy_id:'Kunde.Nr',name:'Kunde.Name',record_path:'Export.Zeile'},'customers').rows[0]!.data).toEqual({legacy_id:'9',name:'Synthetik'});
 });
 it('rejects a row without the number of the previous system in one plain sentence that names the row',()=>{
  const {rows}=mapImportRows(readDelimitedTable(customers),editorMapping,'customers');
  expect(reviewImportRow('customers',rows[1]!.data,3,'diestein').errors).toEqual(['Zeile 3: Die DIESTEIN-Nummer fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.']);
  expect(reviewImportRow('customers',rows[1]!.data,3,'csv').errors).toEqual(['Zeile 3: Die Nummer aus dem bisherigen System fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.']);
  expect(reviewImportRow('customers',{...rows[1]!.data,legacy_id:'   '},12,'diestein').errors[0]).toBe('Zeile 12: Die DIESTEIN-Nummer fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.');
  expect(reviewImportRow('customers',rows[1]!.data,3,'diestein','10002')).toMatchObject({errors:[],legacyId:'10002'});
  expect(reviewImportRow('customers',rows[2]!.data,4,'diestein').errors).toEqual(['Zeile 4: „Name / Firma“ fehlt.']);
 });
 it('brings German dates, amounts and the euro sign of an invoice list into the stored form',()=>{
  const raw=readDelimitedTable(windows('Rechnungsnr;KdNr;Rechnungsdatum;Fällig;Netto;MwSt;Brutto;Offen;Dokument\n2024-0815;10001;31.12.2024;14.01.25;1.000,00 €;190,00 €;1.190,00 €;190,00-;4b0f2a50-0000-4000-8000-000000000001\n'));
  const {rows}=mapImportRows(raw,{legacy_id:'Rechnungsnr',number:'Rechnungsnr',customer_legacy_id:'KdNr',issued_at:'Rechnungsdatum',due_date:'Fällig',net_total:'Netto',tax_total:'MwSt',gross_total:'Brutto',open_amount:'Offen',document_id:'Dokument'},'invoices'),review=reviewImportRow('invoices',rows[0]!.data,2,'diestein');
  expect(review.errors).toEqual([]);expect(review.data).toMatchObject({number:'2024-0815',issued_at:'2024-12-31',due_date:'2025-01-14',net_total:'1000',tax_total:'190',gross_total:'1190',open_amount:'-190',currency:'EUR'});
 });
 it('leaves values of earlier imports unchanged so their source hash still matches',()=>{
  const data={legacy_id:'historic-1',number:'TEST-2026-001',customer_id:'4b0f2a50-0000-4000-8000-000000000002',document_id:'4b0f2a50-0000-4000-8000-000000000001',net_total:'250',tax_total:'47.5',gross_total:'297.50',open_amount:'127.5',currency:'EUR',issued_at:'2026-10-17',service_date:'2026-10-17T00:00:00.000Z',due_date:'2026-10-31'};
  expect(reviewImportRow('invoices',data,2,'diestein')).toEqual({data,errors:[],legacyId:'historic-1'});
 });
 it('explains unreadable dates, ambiguous amounts, missing fields and unknown units in plain German',()=>{
  expect(reviewImportRow('orders',{legacy_id:'A-1',title:'Synthetisches Grabmal',customer_legacy_id:'10001',due_date:'31.02.2025',budget_net:'1.234'},5,'diestein').errors).toEqual(['Zeile 5: Das Datum „31.02.2025“ bei „Zieltermin“ ist nicht lesbar. Bitte als 31.12.2025 angeben.','Zeile 5: Der Betrag „1.234“ bei „Vereinbarter Nettowert“ ist nicht eindeutig. Bitte mit Komma angeben, zum Beispiel 1.234,00.']);
  expect(reviewImportRow('orders',{legacy_id:'A-2'},6,'diestein').errors).toEqual(['Zeile 6: „Vorhaben / Bezeichnung“ fehlt.','Zeile 6: „Kundennummer im bisherigen System“ fehlt.']);
  expect(reviewImportRow('payments',{legacy_id:'Z-1',customer_legacy_id:'10001',direction:'incoming',amount:'zwölf',currency:'EUR',booking_date:'2.1.2025'},7,'diestein').errors).toEqual(['Zeile 7: Der Betrag „zwölf“ bei „Betrag“ ist keine lesbare Zahl.']);
  expect(reviewImportRow('products',{legacy_id:'P-1',name:'Synthetische Platte',unit:'qm'},8,'diestein')).toMatchObject({errors:[],data:{unit:'m2'}});
  expect(reviewImportRow('products',{legacy_id:'P-2',name:'Synthetische Palette',unit:'Palette'},9,'diestein').errors).toEqual(['Zeile 9: Die Einheit „Palette“ ist unbekannt. Möglich sind Stück, mm, m, m², m³, kg, Stunde, Tag und Pauschale.']);
  expect(reviewImportRow('customers',{legacy_id:'K-1',name:'Synthetik',email:'info(at)example.invalid'},11,'diestein').errors).toEqual(['Zeile 11: Die E-Mail-Adresse „info(at)example.invalid“ ist nicht gültig. Bitte berichtigen oder leer lassen.']);
  expect(reviewImportRow('graves',{legacy_id:'G-1'},10,'diestein').errors).toEqual(['Zeile 10: Diese Art von Daten kann hier nicht übernommen werden.']);
 });
});
