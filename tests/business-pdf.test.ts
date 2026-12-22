import {inflateSync} from 'node:zlib';
import {describe,expect,it} from 'vitest';
import {PDFDocument,PDFName,PDFRawStream} from 'pdf-lib';
import {createBusinessPdf,documentDate} from '../packages/documents/src/business.js';

const party={name:'Synthetischer Betrieb',street:'Musterweg 1',postal_code:'00000',city:'Musterstadt'};
const line=(position:number,data:Record<string,unknown>={})=>({position,description:'Synthetische Leistung '+position,quantity:'1',unit:'piece',unit_price:'100',tax_rate:'19',net_amount:'100',line_type:'item',...data});
const snapshot=(lines:Record<string,any>[],quote:Record<string,any>={})=>({issuer:{...party,iban:'DE02120300000000202051'},customer:party,lines,net_total:'100',tax_total:'19',gross_total:'119',currency:'EUR',quote:{number:'TEST-1',title:'Synthetischer Vorgang',published_at:'2026-12-22T09:00:00.000Z',...quote}});

/** Glyphs are stored as numbers per embedded subset, so each font's ToUnicode map turns them back into text. */
async function pageTexts(bytes:Uint8Array){
 const pdf=await PDFDocument.load(bytes),plain=(stream:PDFRawStream)=>{const raw=Buffer.from(stream.contents);return(stream.dict.get(PDFName.of('Filter'))?inflateSync(raw):raw).toString('latin1');};
 return pdf.getPages().map(page=>{
  const fonts=new Map<string,Map<string,string>>(),resources=page.node.Resources()!.lookup(PDFName.of('Font')) as any;
  for(const [name,ref] of resources.entries()){const map=new Map<string,string>(),font=pdf.context.lookup(ref) as any,cmap=plain(font.lookup(PDFName.of('ToUnicode')));
   for(const match of cmap.matchAll(/<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]+)>/g))map.set(match[1].toUpperCase(),Buffer.from(match[2],'hex').swap16().toString('utf16le'));fonts.set(String(name),map);}
  const contents=(page.node.Contents() as any),streams=contents.asArray?contents.asArray().map((ref:any)=>pdf.context.lookup(ref)):[contents];let font='',text='';
  for(const token of streams.map(plain).join('\n').matchAll(/(\/\S+) [\d.]+ Tf|<([0-9A-Fa-f]+)> Tj/g)){if(token[1]){font=token[1];continue;}for(const code of token[2].match(/.{4}/g)??[])text+=fonts.get(font)?.get(code.toUpperCase())??'';text+='|';}
  return text;
 });
}

describe('business letters',()=>{
 it('repeats the table header and numbers every page',async()=>{
  const texts=await pageTexts(await createBusinessPdf(snapshot(Array.from({length:40},(_,index)=>line(index+1)))));
  expect(texts.length).toBeGreaterThan(1);
  texts.forEach((text,index)=>{expect(text).toContain(`Seite ${index+1} von ${texts.length}`);expect(text).toContain('Betrag netto');});
  const all=texts.join('');for(let position=1;position<=40;position++)expect(all).toContain(`Synthetische Leistung ${position}|`);
 });
 it('states an option that is not part of the total and its price',async()=>{
  const [text]=await pageTexts(await createBusinessPdf(snapshot([line(1),line(2,{optional:true,selected:false,quantity:'2',unit_price:'50',discount_percent:'10',net_amount:'0'})])));
  expect(text).toContain('Option, nicht in der Summe enthalten');expect(text.replace(/\s/g,' ')).toContain('(90,00 €)');expect(text).toContain('abzüglich 10 % Rabatt');
 });
 it('shows no price on a delivery note',async()=>{
  const [text]=await pageTexts(await createBusinessPdf(snapshot([line(1),line(2,{line_type:'subtotal',description:'Zwischensumme'})]),{kind:'Lieferschein',omitPrices:true,omitTotals:true}));
  expect(text).toContain('Lieferschein TEST-1');expect(text).not.toContain('€');expect(text).not.toContain('Zwischensumme');
 });
 it('is reproducible for the same snapshot and refuses characters it cannot print',async()=>{
  const value=snapshot([line(1)]);expect(Buffer.from(await createBusinessPdf(value)).equals(Buffer.from(await createBusinessPdf(value)))).toBe(true);
  await expect(createBusinessPdf(snapshot([line(1,{description:'漢'})]))).rejects.toMatchObject({code:'PDF_FONT_CHARACTER'});
 });
 it('keeps a measure together with its unit',async()=>{
  const [text]=await pageTexts(await createBusinessPdf(snapshot([line(1,{description:'Grabstein, Star Galaxy, 600 × 950 × 140 mm\nKanten rechts, Bogen, links: Bossiert 14 mm'}),line(2,{description:'Lieferung am 3. März, 12-teilig, 20 Meter Weg'})])));
  expect(text).toMatch(/600 × 950 × 140 mm\|/);expect(text).toMatch(/14 mm\|/);expect(text.replace(/\|/g,' ')).toContain('Lieferung am 3. März, 12-teilig, 20 Meter Weg');
 });
 it('writes calendar days in German order',()=>expect(documentDate('2026-02-03')).toBe('03.02.2026'));
});
