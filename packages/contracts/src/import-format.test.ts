import {describe,it,expect} from 'vitest';
import {canonicalMapping,csvHeaders,decodeText,detectDelimiter,importFieldLabel,missingLegacyIdMessage,normalizeAmount,normalizeGermanDate,normalizeUnit,suggestMapping} from './import-format.js';
const latin1=(text:string)=>Uint8Array.from(Buffer.from(text,'latin1'));
describe('Reading German exports',()=>{
 it('reads UTF-8 with and without BOM and falls back to Windows-1252 for a Windows export',()=>{
  expect(decodeText(new TextEncoder().encode('Müller'))).toEqual({text:'Müller',encoding:'utf-8'});
  expect(decodeText(Uint8Array.from([0xef,0xbb,0xbf,...new TextEncoder().encode('Jörg')]))).toEqual({text:'Jörg',encoding:'utf-8'});
  expect(decodeText(latin1('Müller;Straße'))).toEqual({text:'Müller;Straße',encoding:'windows-1252'});
  expect(decodeText(Uint8Array.from([0x31,0x30,0x20,0x80])).text).toBe('10 €');
 });
 it('detects semicolon, comma and tab from the header line and ignores separators inside quotes',()=>{
  expect(detectDelimiter('KdNr;Name;Ort\n1;"Meier, Anna";Ulm')).toBe(';');
  expect(detectDelimiter('KdNr,Name,Ort\n1,Meier,Ulm')).toBe(',');
  expect(detectDelimiter('KdNr\tName\tOrt\n1\tMeier\tUlm')).toBe('\t');
  expect(detectDelimiter('"Name, Vorname";Ort')).toBe(';');
  expect(detectDelimiter('\n\nKdNr,"Name;Zusatz"\n')).toBe(',');
 });
 it('lists the column titles of a Windows-1252 semicolon export',()=>{expect(csvHeaders(latin1('KdNr; Name1 ;Straße;PLZ\r\n1;Meier;Weg 1;85049\r\n'))).toEqual(['KdNr','Name1','Straße','PLZ']);});
 it('normalises German dates and rejects impossible ones',()=>{
  expect(normalizeGermanDate('31.12.2025')).toBe('2025-12-31');expect(normalizeGermanDate('31.12.25')).toBe('2025-12-31');expect(normalizeGermanDate('1.2.2025')).toBe('2025-02-01');
  expect(normalizeGermanDate('05.07.98')).toBe('1998-07-05');expect(normalizeGermanDate('31.12.2025 14:30')).toBe('2025-12-31');expect(normalizeGermanDate('2025-12-31')).toBe('2025-12-31');expect(normalizeGermanDate('2025-12-31T00:00:00.000Z')).toBe('2025-12-31');
  for(const wrong of ['31.02.2025','32.01.2025','12/31/2025','2025-13-01','',null,'morgen'])expect(normalizeGermanDate(wrong)).toBeNull();
 });
 it('normalises German amounts, keeps plain decimals unchanged and never guesses an ambiguous value',()=>{
  expect(normalizeAmount('1.234,56')).toEqual({ok:true,value:'1234.56'});expect(normalizeAmount('1234,56 €')).toEqual({ok:true,value:'1234.56',currency:'EUR'});
  expect(normalizeAmount('1.234.567,8')).toEqual({ok:true,value:'1234567.8'});expect(normalizeAmount('1.234.567')).toEqual({ok:true,value:'1234567'});expect(normalizeAmount('EUR 12,00')).toEqual({ok:true,value:'12',currency:'EUR'});
  expect(normalizeAmount('123,45-')).toEqual({ok:true,value:'-123.45'});expect(normalizeAmount('-0,50')).toEqual({ok:true,value:'-0.5'});expect(normalizeAmount('1,234.56')).toEqual({ok:true,value:'1234.56'});
  expect(normalizeAmount('297.50')).toEqual({ok:true,value:'297.50'});expect(normalizeAmount('250')).toEqual({ok:true,value:'250'});expect(normalizeAmount(1234.5)).toEqual({ok:true,value:'1234.5'});
  expect(normalizeAmount('1.234')).toEqual({ok:false,reason:'ambiguous'});expect(normalizeAmount('')).toEqual({ok:false,reason:'empty'});expect(normalizeAmount('zwölf')).toEqual({ok:false,reason:'invalid'});expect(normalizeAmount('1,2,3')).toEqual({ok:false,reason:'invalid'});
 });
 it('maps common German units and leaves unknown ones for review',()=>{expect(['Stk','Stück','m²','qm','lfm','Std.','psch','m3'].map(normalizeUnit)).toEqual(['piece','piece','m2','m2','m','h','package','m3']);expect(normalizeUnit('Palette')).toBe('Palette');});
});
describe('Column mapping',()=>{
 const headers=['KdNr','Name1','Straße','PLZ','Ort','Telefon','E-Mail'];
 it('keeps the canonical shape {Zielfeld: Quellspalte}, also when one column feeds two fields',()=>{expect(canonicalMapping({legacy_id:'KdNr',number:'KdNr',name:'Name1'},{headers,kind:'customers'})).toEqual({legacy_id:'KdNr',number:'KdNr',name:'Name1'});});
 it('turns a mapping saved by the earlier editor around, with and without the file headers',()=>{
  const legacy={KdNr:'legacy_id',Name1:'name',PLZ:'postal_code'},expected={legacy_id:'KdNr',name:'Name1',postal_code:'PLZ'};
  expect(canonicalMapping(legacy,{headers,kind:'customers'})).toEqual(expected);expect(canonicalMapping(legacy,{kind:'customers'})).toEqual(expected);expect(canonicalMapping(legacy)).toEqual(expected);
 });
 it('keeps identity mappings, the XML record path and ignores empty entries',()=>{expect(canonicalMapping({name:'name',legacy_id:'legacy_id',record_path:'Export.Kunde',email:'',city:null},{headers:['name','legacy_id']})).toEqual({name:'name',legacy_id:'legacy_id',record_path:'Export.Kunde'});expect(canonicalMapping('kein Objekt')).toEqual({});});
 it('suggests customer columns from common German headers and uses the customer number twice',()=>{
  expect(suggestMapping(headers,'customers')).toEqual({legacy_id:'KdNr',number:'KdNr',name:'Name1',email:'E-Mail',phone:'Telefon',street:'Straße',postal_code:'PLZ',city:'Ort'});
  expect(suggestMapping(['Kundennummer','Firma','Strasse','Postleitzahl','Stadt','Tel.','Land'],'customers')).toEqual({legacy_id:'Kundennummer',number:'Kundennummer',name:'Firma',phone:'Tel.',street:'Strasse',postal_code:'Postleitzahl',city:'Stadt',country:'Land'});
 });
 it('suggests invoice and order columns and proposes nothing for unknown headers',()=>{
  expect(suggestMapping(['Rechnungsnr','KdNr','Rechnungsdatum','Netto','MwSt','Brutto','Offen','Fällig am'],'invoices')).toEqual({legacy_id:'Rechnungsnr',number:'Rechnungsnr',customer_legacy_id:'KdNr',issued_at:'Rechnungsdatum',due_date:'Fällig am',net_total:'Netto',tax_total:'MwSt',gross_total:'Brutto',open_amount:'Offen'});
  expect(suggestMapping(['Auftragsnr','Kundennr','Bauvorhaben','Liefertermin'],'orders')).toEqual({legacy_id:'Auftragsnr',number:'Auftragsnr',title:'Bauvorhaben',customer_legacy_id:'Kundennr',due_date:'Liefertermin'});
  expect(suggestMapping(['Spalte A','Spalte B'],'customers')).toEqual({});
 });
 it('names fields and the missing number in plain German',()=>{
  expect(importFieldLabel('legacy_id','customers')).toBe('Nummer im bisherigen System');expect(importFieldLabel('gross_total','invoices')).toBe('Bruttobetrag');expect(importFieldLabel('some_other_key')).toBe('some other key');
  expect(missingLegacyIdMessage(12,'diestein')).toBe('Zeile 12: Die DIESTEIN-Nummer fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.');
  expect(missingLegacyIdMessage(3,'csv')).toBe('Zeile 3: Die Nummer aus dem bisherigen System fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.');
 });
});
