/**
 * Shared reading rules for the Datenübernahme (legacy import workbench).
 * Pure functions only: the browser uses them to suggest column mappings, the server to read German exports.
 * Canonical column mapping is {Zielfeld: Quellspalte}; one source column may feed several targets (KdNr -> legacy_id and number).
 */
export const importSourceSystems=['diestein','drive','csv','xlsx','xml'] as const;
export type ImportSourceSystem=typeof importSourceSystems[number];
export const importSourceOptions:{value:ImportSourceSystem;label:string}[]=[{value:'diestein',label:'DIESTEIN'},{value:'drive',label:'Ordner oder Laufwerk (ZIP)'},{value:'csv',label:'Andere Tabelle (CSV)'},{value:'xlsx',label:'Andere Tabelle (Excel)'},{value:'xml',label:'XML-Datei'}];
export const importKindOptions=[{value:'customers',label:'Kunden'},{value:'suppliers',label:'Lieferanten'},{value:'products',label:'Artikel und Leistungen'},{value:'orders',label:'Aufträge'},{value:'invoices',label:'Alte Rechnungen mit Original-PDF'},{value:'payments',label:'Zahlungen'},{value:'employees',label:'Mitarbeitende'},{value:'historical_documents',label:'Dokumente zu Kunden und Aufträgen'}] as const;

export type ImportField={key:string;label:string;required?:boolean;type?:'date'|'amount'|'unit'|'currency';aliases?:string[]};
const text=(key:string,label:string,aliases:string[]=[],required=false):ImportField=>({key,label,aliases,required});
const typed=(key:string,label:string,type:ImportField['type'],aliases:string[]=[],required=false):ImportField=>({key,label,type,aliases,required});
const customerNumber=['kdnr','kdnummer','kundennr','kundennummer','kundenr','kundeid','debitor','debitornr','debitorennr','debitorennummer','debitorenkonto'];
const supplierNumber=['liefnr','lieferantennr','lieferantennummer','lieferantid','kreditor','kreditornr','kreditorennr','kreditorennummer','kreditorenkonto'];
const addressNumber=['adressnr','adressnummer','adressid','nr','nummer','id'];
const articleNumber=['artnr','artikelnr','artikelnummer','artikelid','nr','nummer','id'];
const orderNumber=['auftragsnr','auftragsnummer','abnr','kommissionsnr','belegnr','belegnummer','nr','nummer'];
const invoiceNumber=['rechnungsnr','rechnungsnummer','renr','rgnr','belegnr','belegnummer','nr','nummer'];
const contact=(numbers:string[],numberLabel:string):ImportField[]=>[
 text('legacy_id','Nummer im bisherigen System',[...numbers,...addressNumber],true),text('number',numberLabel,[...numbers,...addressNumber]),
 text('name','Name / Firma',['name','name1','firma','firmenname','kundenname','lieferantenname','anzeigename','bezeichnung'],true),
 text('email','E-Mail',['email','mail','emailadresse','emailadr']),text('phone','Telefon',['telefon','tel','telefon1','telefonnr','telefonnummer','fon','telefongeschaeftlich','telefonprivat','mobil','handy']),
 text('street','Straße und Hausnummer',['strasse','str','strassehausnr','strassenr','strasseundhausnummer','anschrift','adresse']),text('postal_code','Postleitzahl',['plz','postleitzahl']),text('city','Ort',['ort','stadt','wohnort']),text('country','Land (Kürzel, z. B. DE)',['land','lkz','laendercode','laenderkennzeichen','landeskennzeichen'])];
/** Target fields per import kind, in the order they are offered to the user. */
export const importFields:Record<string,ImportField[]>={
 customers:contact(customerNumber,'Kundennummer'),
 suppliers:contact(supplierNumber,'Lieferantennummer'),
 products:[text('legacy_id','Nummer im bisherigen System',articleNumber,true),text('sku','Artikelnummer',articleNumber),text('name','Bezeichnung',['bezeichnung','artikelbezeichnung','name','kurztext','bezeichnung1','text'],true),typed('unit','Einheit','unit',['einheit','me','mengeneinheit','eh'],true),text('kind','Produktart',['produktart','artikelart','art','typ']),text('description','Beschreibung',['beschreibung','langtext','bezeichnung2','zusatztext'])],
 orders:[text('legacy_id','Nummer im bisherigen System',orderNumber,true),text('number','Auftragsnummer',orderNumber),text('title','Vorhaben / Bezeichnung',['bezeichnung','betreff','titel','vorhaben','bauvorhaben','objekt','projekt','auftragsbezeichnung','text'],true),text('customer_legacy_id','Kundennummer im bisherigen System',customerNumber,true),typed('due_date','Zieltermin','date',['termin','liefertermin','zieltermin','lieferdatum','fertigstellung']),typed('budget_net','Vereinbarter Nettowert','amount',['netto','nettobetrag','auftragswert','auftragssumme','summenetto','nettosumme']),text('status','Stand im bisherigen System',['status','stand','auftragsstatus'])],
 invoices:[text('legacy_id','Nummer im bisherigen System',invoiceNumber,true),text('number','Rechnungsnummer',invoiceNumber,true),text('title','Bezeichnung',['bezeichnung','betreff','titel','text']),text('customer_legacy_id','Kundennummer im bisherigen System',customerNumber,true),text('order_legacy_id','Auftragsnummer im bisherigen System',['auftragsnr','auftragsnummer','abnr','kommissionsnr']),text('document_id','Original-PDF der Rechnung',['dokument','datei','pdf','dateiname'],true),typed('issued_at','Rechnungsdatum','date',['rechnungsdatum','belegdatum','datum','redatum'],true),typed('service_date','Leistungsdatum','date',['leistungsdatum','lieferdatum']),typed('due_date','Fällig am','date',['faellig','faelligkeit','faelligam','faelligkeitsdatum','zahlbarbis']),typed('net_total','Nettobetrag','amount',['netto','nettobetrag','summenetto','nettosumme'],true),typed('tax_total','Umsatzsteuer','amount',['mwst','ust','steuer','mwstbetrag','ustbetrag','umsatzsteuer','mehrwertsteuer','steuerbetrag'],true),typed('gross_total','Bruttobetrag','amount',['brutto','bruttobetrag','gesamtbetrag','endbetrag','rechnungsbetrag','summebrutto','bruttosumme'],true),typed('open_amount','Noch offener Betrag','amount',['offen','offenerbetrag','op','opbetrag','restbetrag','saldo','offenerposten']),typed('currency','Währung','currency',['waehrung','whg','wkz'],true)],
 payments:[text('legacy_id','Nummer im bisherigen System',['zahlungsnr','zahlungsnummer','belegnr','belegnummer','buchungsnr','nr','nummer','id'],true),text('number','Belegnummer der Zahlung',['zahlungsnr','zahlungsnummer','belegnr','belegnummer','buchungsnr']),text('customer_legacy_id','Kundennummer im bisherigen System',customerNumber,true),text('direction','Richtung (incoming / outgoing)',['richtung','art'],true),typed('amount','Betrag','amount',['betrag','zahlbetrag','zahlungsbetrag','summe'],true),typed('currency','Währung','currency',['waehrung','whg','wkz'],true),typed('booking_date','Buchungstag','date',['buchungsdatum','buchungstag','zahldatum','zahlungsdatum','datum','valuta'],true),text('reference','Verwendungszweck',['verwendungszweck','zweck','buchungstext','text']),text('bank_reference','Banktransaktions-ID',['bankreferenz','transaktionsid','endtoendid'])],
 employees:[text('legacy_id','Nummer im bisherigen System',['personalnr','personalnummer','mitarbeiternr','mitarbeiternummer','nr','nummer','id'],true),text('name','Name',['name','mitarbeiter','mitarbeitername'],true),text('email','E-Mail',['email','mail','emailadresse']),text('team_name','Team / Abteilung',['team','abteilung','bereich'])],
 historical_documents:[text('legacy_id','Nummer im bisherigen System',['belegnr','belegnummer','dokumentnr','dokumentnummer','dateiname','datei','nr','nummer','id'],true),text('document_id','Hochgeladene Originaldatei',['dokument','datei','pdf'],true),text('customer_legacy_id','Kundennummer im bisherigen System',customerNumber),text('order_legacy_id','Auftragsnummer im bisherigen System',['auftragsnr','auftragsnummer','abnr','kommissionsnr'])],
 prices:[text('sku','Artikelnummer des Lieferanten',['artnr','artikelnr','artikelnummer','lieferantenartikelnr','bestellnr','bestellnummer','nr'],true),text('product_id','Geprüftes Produkt in Schubert'),text('name','Bezeichnung',['bezeichnung','artikelbezeichnung','name','text']),typed('amount','Preis','amount',['preis','ekpreis','ek','einkaufspreis','nettopreis','listenpreis','betrag'],true),typed('basis_quantity','Preis gilt für Menge','amount',['preiseinheit','pe','preisbasis','je','basismenge'],true),typed('unit','Einheit','unit',['einheit','me','mengeneinheit','eh'],true),typed('currency','Währung','currency',['waehrung','whg','wkz'],true)],
 bank:[typed('booking_date','Buchungstag','date',['buchungstag','buchungsdatum','buchung'],true),typed('value_date','Wertstellung','date',['wertstellung','valuta','valutadatum']),text('amount','Betrag mit Vorzeichen',['betrag','umsatz'],true),typed('currency','Währung','currency',['waehrung','whg']),text('reference','Verwendungszweck',['verwendungszweck','buchungstext','zweck','text']),text('counterparty','Auftraggeber / Empfänger',['auftraggeber','empfaenger','beguenstigter','name','auftraggeberempfaenger','beguenstigterzahlungspflichtiger']),text('counterparty_iban','IBAN der Gegenseite',['iban','kontonummer','ibanauftraggeber']),text('external_id','Eindeutige Bankreferenz',['referenz','transaktionsid','endtoendid','kundenreferenz'])],
};
const aliasKinds:Record<string,string>={documents:'historical_documents',historical_invoices:'invoices'};
export function importFieldsFor(kind:string):ImportField[]{return importFields[aliasKinds[kind]??kind]??importFields.customers!;}
const extraLabels:Record<string,string>={customer_id:'Kunde in Schubert',order_id:'Auftrag in Schubert',party_id:'Geschäftspartner in Schubert',invoice_date:'Rechnungsdatum',entity_type:'Datensatzart',id:'Nummer im bisherigen System'};
/** German label for a staged field key; unknown keys stay readable instead of showing a technical name. */
export function importFieldLabel(key:string,kind='customers'):string{return importFieldsFor(kind).find(field=>field.key===key)?.label??Object.values(importFields).flat().find(field=>field.key===key)?.label??extraLabels[key]??key.replace(/_/g,' ');}

/** Reads UTF-8 (with or without BOM); a file that is not valid UTF-8 is a Windows export and read as Windows-1252. */
export function decodeText(bytes:Uint8Array):{text:string;encoding:'utf-8'|'windows-1252'}{
 const body=bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf?bytes.subarray(3):bytes;
 try{return{text:new TextDecoder('utf-8',{fatal:true}).decode(body),encoding:'utf-8'};}catch{return{text:new TextDecoder('windows-1252').decode(body),encoding:'windows-1252'};}
}
function splitUnquoted(line:string,delimiter:string):string[]{const cells:string[]=[];let cell='',quoted=false;for(let i=0;i<line.length;i++){const char=line[i]!;if(char==='"'){if(quoted&&line[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(char===delimiter&&!quoted){cells.push(cell);cell='';}else cell+=char;}cells.push(cell);return cells;}
/** Semicolon (German Excel), comma or tab: whichever separates the header line into the most columns. */
export function detectDelimiter(source:string):';'|','|'\t'{
 const line=source.replace(/^\uFEFF/,'').split(/\r?\n/).find(row=>row.trim().length>0)??'';
 let best:';'|','|'\t'=';',count=0;for(const delimiter of [';','\t',','] as const){const columns=splitUnquoted(line,delimiter).length;if(columns>count){best=delimiter;count=columns;}}
 return best;
}
/** Column headers of a CSV/text export, for suggesting the mapping before the file is analysed. */
export function csvHeaders(bytes:Uint8Array):string[]{const{text}=decodeText(bytes.subarray(0,65536)),line=text.split(/\r?\n/).find(row=>row.trim().length>0)??'';return splitUnquoted(line,detectDelimiter(text)).map(cell=>cell.trim()).filter(Boolean);}

const realDate=(year:number,month:number,day:number)=>{const date=new Date(Date.UTC(year,month-1,day));return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day?`${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:null;};
/** 31.12.2025, 31.12.25, 1.2.2025 and ISO dates (optionally followed by a time) become 2025-12-31; anything else is null. */
export function normalizeGermanDate(value:unknown):string|null{
 if(value instanceof Date)return Number.isNaN(value.getTime())?null:value.toISOString().slice(0,10);
 const source=String(value??'').trim(),iso=source.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);if(iso)return realDate(Number(iso[1]),Number(iso[2]),Number(iso[3]));
 const german=source.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);if(!german)return null;
 const short=Number(german[3]),year=german[3]!.length===4?short:short<70?2000+short:1900+short;return realDate(year,Number(german[2]),Number(german[1]));
}
export type AmountResult={ok:true;value:string;currency?:string}|{ok:false;reason:'empty'|'invalid'|'ambiguous'};
/**
 * 1.234,56 / 1234,56 € / 1234.56 / 123,45- become canonical decimal strings.
 * "1.234" alone could be one thousand or one point two: it is reported as ambiguous instead of guessed.
 * A value that is already a plain decimal is returned unchanged, so earlier imports keep their source hash.
 */
export function normalizeAmount(value:unknown):AmountResult{
 if(typeof value==='number')return Number.isFinite(value)?{ok:true,value:String(value)}:{ok:false,reason:'invalid'};
 const raw=String(value??'');if(/^-?\d+(\.\d+)?$/.test(raw)&&!/^-?[1-9]\d{0,2}\.\d{3}$/.test(raw))return{ok:true,value:raw};
 let source=raw.replace(/[\s\u00a0\u202f']/g,'');if(!source)return{ok:false,reason:'empty'};
 let currency:string|undefined;const symbol=source.match(/€|EUR|Euro/i);if(symbol){currency='EUR';source=source.replace(/€|EUR|Euro/gi,'');}
 let negative=false;if(/^-|-$/.test(source)){negative=true;source=source.replace(/^-|-$/g,'');}else source=source.replace(/^\+/,'');
 let digits:string;
 if(/^\d{1,3}(\.\d{3})*,\d+$/.test(source)||/^\d+,\d+$/.test(source))digits=source.replace(/\./g,'').replace(',','.');
 else if(/^\d{1,3}(,\d{3})+\.\d+$/.test(source))digits=source.replace(/,/g,'');
 else if(/^[1-9]\d{0,2}(\.\d{3}){2,}$/.test(source))digits=source.replace(/\./g,'');
 else if(/^[1-9]\d{0,2}\.\d{3}$/.test(source))return{ok:false,reason:'ambiguous'};
 else if(/^\d+(\.\d+)?$/.test(source))digits=source;
 else return{ok:false,reason:'invalid'};
 const canonical=digits.includes('.')?digits.replace(/0+$/,'').replace(/\.$/,''):digits,trimmed=canonical.replace(/^0+(?=\d)/,'');
 return{ok:true,value:(negative&&!/^0(\.0+)?$/.test(trimmed)?'-':'')+trimmed,...(currency?{currency}:{})};
}
const unitAliases:Record<string,string>={stk:'piece',stck:'piece',st:'piece',stueck:'piece',piece:'piece',mm:'mm',m:'m',lfm:'m',lfdm:'m',meter:'m',m2:'m2',qm:'m2',quadratmeter:'m2',m3:'m3',cbm:'m3',kubikmeter:'m3',kg:'kg',kilogramm:'kg',h:'h',std:'h',stunde:'h',stunden:'h',tag:'day',tage:'day',day:'day',psch:'package',pausch:'package',pauschal:'package',pauschale:'package',package:'package'};
const plain=(value:unknown)=>String(value??'').trim().toLocaleLowerCase('de').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/²/g,'2').replace(/³/g,'3').replace(/[^a-z0-9]/g,'');
/** Stk, m², qm, lfm … become the unit keys the Suite stores; unknown units are returned unchanged for review. */
export function normalizeUnit(value:unknown):string{return unitAliases[plain(value)]??String(value??'').trim();}
/** € and Euro become EUR; every other value is left exactly as the source states it. */
export function normalizeCurrency(value:unknown):string{const source=String(value??'');return /^\s*(€|euro)\s*$/i.test(source)?'EUR':source;}

/**
 * Returns the mapping as {Zielfeld: Quellspalte}. Mappings saved by the earlier editor were {Quellspalte: Zielfeld};
 * they are recognised by the file's real column headers (or, without a file, by the known target fields) and turned around.
 */
export function canonicalMapping(mapping:unknown,options:{headers?:string[];kind?:string}={}):Record<string,string>{
 if(!mapping||typeof mapping!=='object'||Array.isArray(mapping))return{};
 const headers=new Set(options.headers??[]),targets=new Set((options.kind?importFieldsFor(options.kind):Object.values(importFields).flat()).map(field=>field.key)),result:Record<string,string>={};
 for(const [key,value] of Object.entries(mapping as Record<string,unknown>)){
  if(typeof value!=='string'||!value||!key)continue;if(['record_path','entity_type'].includes(key)){result[key]=value;continue;}
  const canonical=headers.size?headers.has(value)||!headers.has(key):targets.has(key)||!targets.has(value);
  if(canonical)result[key]=value;else if(!(value in result))result[value]=key;
 }
 return result;
}
/** Proposes {Zielfeld: Quellspalte} for common German export headers. Only a proposal: the user confirms or changes it. */
export function suggestMapping(headers:string[],kind:string):Record<string,string>{
 const result:Record<string,string>={},normalized=headers.map(header=>({header,key:plain(header)}));
 for(const field of importFieldsFor(kind)){const exact=normalized.find(entry=>entry.key===plain(field.key))??(field.aliases??[]).map(alias=>normalized.find(entry=>entry.key===alias)).find(Boolean);if(exact)result[field.key]=exact.header;}
 return result;
}
/** One plain sentence for a staged row that cannot be recognised again later. */
export function missingLegacyIdMessage(rowNumber:number|string,sourceSystem?:string):string{return `Zeile ${rowNumber}: Die ${sourceSystem==='diestein'?'DIESTEIN-Nummer':'Nummer aus dem bisherigen System'} fehlt. Ohne sie kann der Eintrag später nicht wiedererkannt werden.`;}
