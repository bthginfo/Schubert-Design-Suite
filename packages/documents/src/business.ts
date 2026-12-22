import {PDFDocument,rgb,type PDFFont,type PDFPage} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {dec,requireRule} from '@schubert/domain';
import {planningFontBase64} from './planning-fonts.js';
import {headingFontBase64} from './heading-fonts.js';

/** `details` are label/value pairs for the block beside the address, in the order they are printed. */
export type BusinessSnapshot={invoice?:Record<string,any>;quote?:Record<string,any>&{details?:[string,string][]};issuer:Record<string,any>;customer:Record<string,any>;lines:Record<string,any>[];net_total:string;tax_total:string;gross_total:string;payable_total?:string;prepaid_total?:string;tax_summaries?:Record<string,any>[];currency?:string};
export type BusinessPdfOptions={kind?:string;draft?:boolean;revision?:string;omitTotals?:boolean;omitPrices?:boolean};

const mm=(value:number)=>value*72/25.4;
const sheet={width:mm(210),height:mm(297),left:mm(25),right:mm(190),bottom:mm(34),continued:mm(270)};
const ink=rgb(.09,.12,.11),soft=rgb(.36,.4,.38),line=rgb(.8,.83,.81),accent=rgb(.19,.36,.29);
const quantity=(value:unknown)=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:6}).format(Number(value??0));
const unitName=(unit:string)=>({piece:'Stück',m2:'m²',m3:'m³',h:'Std.',day:'Tage',package:'Pauschale'} as Record<string,string>)[unit]??unit;
const money=(value:unknown,currency:string,maximumFractionDigits=2)=>new Intl.NumberFormat('de-DE',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits}).format(Number(value??0));
export const documentDate=(value:unknown)=>{const date=new Date(String(value??''));return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeZone:'Europe/Berlin'}).format(date):String(value??'');};
const isItem=(entry:Record<string,any>)=>!entry.line_type||entry.line_type==='item';

/** Business letter with the address field and reference block of DIN 5008, so it fits a window envelope. */
/** A measure such as „600 × 950 × 140 mm“ stays on one line; all other text breaks at its spaces. */
const unbroken=/\d[\d.,]*(?:\s×\s\d[\d.,]*)*(?:\s(?:mm|cm|m²|m³|m|kg|%|€)(?![\p{L}\d]))?\S*|\S+/gu;
export async function createBusinessPdf(s:BusinessSnapshot,options:BusinessPdfOptions={}){
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const embed=(source:readonly string[])=>Promise.all(source.map(value=>pdf.embedFont(Buffer.from(value,'base64'),{subset:true})));
 const regular=await embed(planningFontBase64),heavy=await embed(headingFontBase64);
 const characters=new Map([...regular,...heavy].map(font=>[font,new Set(font.getCharacterSet())]));
 const fontFor=(character:string,bold:boolean)=>{
  const found=(bold?[...heavy,...regular]:regular).find(font=>characters.get(font)!.has(character.codePointAt(0)!));
  requireRule(found,'PDF_FONT_CHARACTER','Ein Zeichen benötigt eine zusätzliche freigegebene Dokumentenschrift. Der Originaltext wird nicht ersetzt.');return found!;
 };
 const runs=(text:string,bold:boolean)=>{const result:{font:PDFFont;text:string}[]=[];for(const character of text){const font=fontFor(character,bold),last=result.at(-1);if(last?.font===font)last.text+=character;else result.push({font,text:character});}return result;};
 const measure=(text:string,size:number,bold=false)=>runs(text,bold).reduce((sum,run)=>sum+run.font.widthOfTextAtSize(run.text,size),0);
 const wrap=(text:string,size:number,width:number,bold=false)=>text.split('\n').flatMap(paragraph=>{
  const rows:string[]=[];let row='';
  for(const word of paragraph.match(unbroken)??['']){
   if(row&&measure(row+' '+word,size,bold)>width){rows.push(row);row='';}
   if(measure(word,size,bold)<=width){row+=(row?' ':'')+word;continue;}
   if(row){rows.push(row);row='';}
   for(const character of word){if(row&&measure(row+character,size,bold)>width){rows.push(row);row='';}row+=character;}
  }
  return [...rows,row];
 });
 const pages:PDFPage[]=[];let page!:PDFPage,y=0;
 const addPage=(top:number)=>{page=pdf.addPage([sheet.width,sheet.height]);pages.push(page);y=top;};
 const print=(target:PDFPage,text:string,x:number,at:number,size:number,style:{bold?:boolean;color?:ReturnType<typeof rgb>;right?:boolean}={})=>{
  let from=style.right?x-measure(text,size,style.bold):x;
  for(const run of runs(text,!!style.bold)){target.drawText(run.text,{x:from,y:at,size,font:run.font,color:style.color??ink});from+=run.font.widthOfTextAtSize(run.text,size);}
 };
 const rule=(at:number,from=sheet.left,color=line,thickness=.6)=>page.drawLine({start:{x:from,y:at},end:{x:sheet.right,y:at},thickness,color});
 const room=(height:number,after?:()=>void)=>{if(y-height>=sheet.bottom)return;addPage(sheet.continued);after?.();};
 const paragraph=(text:string,size=10,style:{bold?:boolean}={},width=sheet.right-sheet.left)=>{for(const row of wrap(text,size,width,style.bold)){room(size*1.45);print(page,row,sheet.left,y,size,style);y-=size*1.45;}};

 const meta=s.invoice??s.quote??{},currency=s.invoice?.currency??s.currency??'EUR',eur=(value:unknown)=>money(value,currency);
 const place=(party:Record<string,any>)=>[party.postal_code,party.city].filter(Boolean).join(' ');
 const issuer=s.issuer.name??'Betriebsdaten offen',kind=options.kind??'Angebot',title=[kind,meta.number].filter(Boolean).join(' ');

 // Letterhead, address field for window envelopes and reference block.
 addPage(sheet.height-mm(22));
 print(page,'SCHUBERT',sheet.left,y,19,{bold:true,color:accent});
 const sender=[issuer,s.issuer.street,place(s.issuer)].filter(Boolean).join(', ');
 const addressTop=sheet.height-mm(50);
 print(page,wrap(sender,7,mm(85))[0],sheet.left,addressTop,7,{color:soft});
 let addressAt=addressTop-mm(7);
 for(const entry of [s.customer.name,s.customer.contact_name,s.customer.street,place(s.customer),s.customer.country&&s.customer.country!=='DE'?s.customer.country:''].filter(Boolean))for(const row of wrap(String(entry),10.5,mm(80))){print(page,row,sheet.left,addressAt,10.5);addressAt-=14;}
 const details:[string,string][]=[[kind==='Angebot'?'Angebot':'Nummer',String(meta.number??'Entwurf')],['Datum',meta.issued_at||meta.published_at?documentDate(meta.issued_at??meta.published_at):'']];
 if(meta.valid_until)details.push(['Gültig bis',documentDate(meta.valid_until)]);
 details.push(...((meta.details??[]) as [string,string][]));
 const infoLabel=mm(125),infoValue=mm(150);let infoAt=addressTop-mm(7);
 for(const [label,value] of details){if(!value)continue;print(page,label,infoLabel,infoAt,9,{color:soft});for(const row of wrap(value,9,sheet.right-infoValue)){print(page,row,infoValue,infoAt,9);infoAt-=13;}infoAt-=1;}

 y=Math.min(sheet.height-mm(103),addressAt-20,infoAt-20);
 if(options.draft){paragraph('ENTWURF, noch nicht verbindlich',10,{bold:true});y-=4;}
 paragraph(title,16,{bold:true});
 if(meta.title)paragraph(String(meta.title),11);
 y-=12;

 // Positions as a table whose header returns on every page.
 const prices=!options.omitPrices,column={text:sheet.left+mm(10),quantity:prices?mm(131):sheet.right,price:mm(160),total:sheet.right};
 const textWidth=(prices?mm(107):mm(158))-column.text;
 const printed=s.lines.filter(entry=>prices||entry.line_type!=='subtotal');
 const rates=[...new Set(s.lines.filter(isItem).map(entry=>Number(entry.tax_rate??0)))];
 const tableHead=()=>{print(page,'Pos.',sheet.left,y,8.5,{bold:true,color:soft});print(page,'Leistung',column.text,y,8.5,{bold:true,color:soft});print(page,'Menge',column.quantity,y,8.5,{bold:true,color:soft,right:true});if(prices){print(page,'Einzelpreis',column.price,y,8.5,{bold:true,color:soft,right:true});print(page,'Betrag netto',column.total,y,8.5,{bold:true,color:soft,right:true});}y-=7;rule(y,sheet.left,soft,.8);y-=15;};
 if(printed.length){room(70);tableHead();}
 printed.forEach((entry,index)=>{
  const heading=!isItem(entry),rows=wrap(String(entry.description??''),10,heading?mm(130):textWidth,heading);
  const notes:string[]=[];
  if(!heading){
   if(entry.optional)notes.push(entry.selected?'Option, in der Summe enthalten':'Option, nicht in der Summe enthalten');
   if(prices&&Number(entry.discount_percent??0))notes.push(`abzüglich ${quantity(entry.discount_percent)} % Rabatt`);
   if(prices&&rates.length>1)notes.push(`${quantity(entry.tax_rate)} % USt.`);
  }
  // A position stays together; only one that is longer than a page may be divided.
  room(Math.min(rows.length*14+notes.length*12+12,sheet.continued-sheet.bottom-40),tableHead);
  if(!heading){
   print(page,String(entry.position??index+1),sheet.left,y,10,{color:soft});
   print(page,`${quantity(entry.quantity)} ${unitName(entry.unit)}`,column.quantity,y,10,{right:true});
   if(prices){print(page,money(entry.unit_price,currency,6),column.price,y,10,{right:true});
    const open=entry.optional&&!entry.selected,net=open?money(dec(entry.quantity??0).mul(entry.unit_price??0).mul(dec(100).minus(entry.discount_percent??0)).div(100).toFixed(2),currency):eur(entry.net_amount);
    print(page,open?`(${net})`:net,column.total,y,10,{right:true,...(open?{color:soft}:{})});}
  }else if(entry.line_type==='subtotal'&&prices)print(page,eur(entry.net_amount),column.total,y,10,{bold:true,right:true});
  for(const row of rows){room(14,tableHead);print(page,row,column.text,y,10,{bold:heading});y-=14;}
  for(const note of notes){room(12,tableHead);print(page,note,column.text,y,8.5,{color:soft});y-=12;}
  y-=1;rule(y+4);y-=12;
 });

 if(!options.omitTotals){
  const groups=(s.tax_summaries??[]) as Record<string,any>[];
  const rows:[string,string,boolean?][]=[['Summe netto',eur(s.net_total)],...(groups.length?groups.map(group=>[`${quantity(group.tax_rate)} % Umsatzsteuer`,eur(group.tax_amount)] as [string,string]):[[rates.length===1?`${quantity(rates[0])} % Umsatzsteuer`:'Umsatzsteuer',eur(s.tax_total)] as [string,string]]),['Gesamtbetrag',eur(s.gross_total),true]];
  if(Number(s.prepaid_total??0))rows.push(['Bereits gezahlt',eur(s.prepaid_total)],['Noch zu zahlen',eur(s.payable_total),true]);
  room(rows.length*18+20);y-=4;const from=mm(115);
  for(const [label,value,strong] of rows){if(strong){y-=5;rule(y+15,from,soft,.8);}const size=strong?12:10;print(page,label,from,y,size,{bold:strong});print(page,value,sheet.right,y,size,{bold:strong,right:true});y-=strong?20:16;}
  y-=8;
 }
 if(meta.terms){y-=4;paragraph(String(meta.terms),10);}

 // The same footer on every page, written last because only now the number of pages is known.
 const bank=[s.issuer.bank_holder&&s.issuer.bank_holder!==issuer?s.issuer.bank_holder:'',s.issuer.iban?'IBAN '+String(s.issuer.iban).replace(/\s/g,'').replace(/(.{4})(?=.)/g,'$1 '):'',s.issuer.bic?'BIC '+s.issuer.bic:''];
 const tax=[s.issuer.vat_id?'USt-ID '+s.issuer.vat_id:'',s.issuer.tax_number?'Steuernummer '+s.issuer.tax_number:''];
 pages.forEach((target,index)=>{
  const top=mm(26);target.drawLine({start:{x:sheet.left,y:top},end:{x:sheet.right,y:top},thickness:.6,color:line});
  [[issuer,s.issuer.street,place(s.issuer)],tax,bank].forEach((block,position)=>{let at=top-12;for(const row of block.filter(Boolean)){print(target,wrap(String(row),7.5,position===2?mm(62):mm(48))[0],sheet.left+[0,mm(52),mm(103)][position],at,7.5,{color:soft});at-=10;}});
  print(target,[title,options.revision].filter(Boolean).join(', '),sheet.left,mm(9),7.5,{color:soft});
  print(target,`Seite ${index+1} von ${pages.length}`,sheet.right,mm(9),7.5,{color:soft,right:true});
 });
 pdf.setTitle(title);pdf.setLanguage('de-DE');pdf.setProducer('Schubert Documents 2');
 const generatedAt=new Date(meta.issued_at??meta.published_at??'2000-01-01T00:00:00.000Z');pdf.setCreationDate(generatedAt);pdf.setModificationDate(generatedAt);
 return pdf.save();
}
