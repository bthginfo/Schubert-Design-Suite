import type {AppData,Row} from './types.ts';
/** A bounded transcript keeps each answer's original record distinct from the live screen. */
export function assistantHistory(messages:Row[]){
 return messages.filter(row=>['user','assistant'].includes(row.role)&&typeof row.text==='string'&&!['pending','failed','cancelled'].includes(row.status)).slice(-6).map(row=>{
  const origin=typeof row.origin?.label==='string'?`[Bezug ${JSON.stringify(row.origin.label.slice(0,120))}${typeof row.origin.href==='string'&&/^\/(?!\/)/.test(row.origin.href)?' '+row.origin.href.slice(0,400):''}]\n`:'';
  const applied=row.applied&&!row.undone&&row.records?.length?'\nÜbernommen: '+row.records.map((item:Row)=>item.record.number??item.record.title??item.record.name??item.module).join(', '):'';
  return{role:row.role as 'user'|'assistant',text:(origin+row.text+applied).slice(0,1800)};
 });
}
/** Page data has already been resolved by the server; never infer upload targets from URL text. */
export function assistantUploadTarget(data:AppData){
 const has=(permission:string)=>data.context?.permissions.some(value=>value==='*'||value===permission||value===permission.split('.')[0]+'.*');
 const slug=data.module?.slug,record=data.detail;
 if(record?.id&&['customers','orders'].includes(slug??'')&&has(data.module?.permission??(slug==='customers'?'crm':'sales')))
  return{entityType:slug!,entityId:record.id as string,entityName:String(record.name??record.title??record.number??'Geöffneter Vorgang')};
 if(data.view==='studio'&&record?.id&&has('planning'))return{entityType:'studio',entityId:record.id as string,entityName:String(record.name??'Geöffnete Planung')};
 const customer=data.summary?.customerContext;
 if(customer?.id&&has('crm'))return{entityType:'customers',entityId:customer.id as string,entityName:String(customer.name)};
 return undefined;
}
export function selectedPlanningElements(value:unknown):string[]{return Array.isArray(value)?[...new Set(value.filter((id):id is string=>typeof id==='string'&&id.length>0&&id.length<=200))].slice(0,20):[];}
export type AssistantSource={key:string;documentId:string;name:string;pageNumber:number|undefined;includeImage:boolean;preview?:Row;working?:boolean;error?:string;stage?:'uploading'|'checking'|'preparing'|'ready'|'paused'|'blocked';uploaded?:boolean};
export function sourceReady(row:AssistantSource,maxDimension=1440){return !!row.documentId&&Number.isInteger(row.pageNumber)&&Number(row.pageNumber)>=1&&Number(row.pageNumber)<=1000&&!row.working&&row.stage!=='blocked'&&(!row.uploaded||row.stage==='ready')&&(!row.includeImage||row.preview?.status==='completed'&&Number(row.preview.width)>0&&Number(row.preview.width)<=maxDimension&&Number(row.preview.height)>0&&Number(row.preview.height)<=maxDimension);}
export function sourceReferences(rows:AssistantSource[]){if(rows.length>2||rows.some(row=>!sourceReady(row)))throw new Error('Wählen Sie höchstens zwei konkrete Quellen. Für Bilder und PDF-Seiten zuerst die kleine Bildreferenz vorbereiten und ihren Abschluss bestätigen.');return rows.map(row=>({document_id:row.documentId,page_index:Number(row.pageNumber)-1,include_image:row.includeImage}));}

export type AssistantSuggestion={label:string;prompt:string;icon:string;page?:boolean};
type StudioHint={kind:'memorial'|'room_plan';step:string;empty?:boolean}|null|undefined;
/**
 * Example requests for the empty chat. With the page included, the first ones fit what is open:
 * a customer, an order, a plan step. Every prompt is only placed in the composer; the person
 * edits and sends it. A prompt that ends with ": " waits for the missing detail.
 */
export function assistantSuggestions(data:AppData,options:{pageIncluded:boolean;studio?:StudioHint}):AssistantSuggestion[]{
 const has=(permission:string)=>!!data.context?.permissions?.some(value=>value==='*'||value===permission||value===permission.split('.')[0]+'.*');
 const slug=data.module?.slug??'',open=!!data.detail?.id,page:AssistantSuggestion[]=[];
 const add=(label:string,prompt:string,icon='spark',allowed=true)=>{if(allowed)page.push({label,prompt,icon,page:true});};
 if(options.pageIncluded){
  const studio=options.studio;
  if(studio&&has('planning')){
   const memorial=studio.kind==='memorial';
   if(studio.step==='geometry'){
    // A first draft is only possible in an empty plan; afterwards the example changes what exists.
    if(studio.empty)add(memorial?'Stele mit Sockel anlegen':'Raum anlegen',memorial?'Stele 60 × 90 × 16 cm mit Sockel 70 × 15 × 25 cm anlegen':'Rechteckigen Raum anlegen: innen 3,20 m breit, 2,40 m tief, 2,50 m hoch, Wände 20 cm','edit');
    else add(memorial?'Maße des Steins ändern':'Tür oder Fenster ergänzen',memorial?'Ändere den Stein auf diese Maße (Breite × Höhe × Stärke in cm): ':'Ergänze eine Tür oder ein Fenster. Wand, Breite und Höhe mit Einheit: ','edit');
    add('Welche Maße fehlen noch?',memorial?'Welche Angaben zu Steinform und Maßen fehlen noch?':'Welche Raummaße, Wandstärken oder Öffnungen fehlen noch?','help');
   }else if(studio.step==='design'){
    add(memorial?'Inschrift ergänzen':'Fensterbank ergänzen',memorial?'Ergänze diese Inschrift mittig auf dem Stein:\n':'Fensterbank 120 × 25 × 3 cm ergänzen, Material: ','edit');
    add(memorial?'Schrift ruhiger anordnen':'Material vorschlagen',memorial?'Ordne die Inschrift ruhiger an. Namen, Daten und Zeilen bleiben exakt.':'Suche ein passendes Material in der Bibliothek für: ','spark');
   }else if(studio.step==='review'){
    add('Was fehlt noch?','Erkläre die offenen Punkte der Prüfliste nach Dringlichkeit. Nichts ändern.','check');
    add('Mengen und Maße nennen','Prüfe den aktuellen Plan und nenne die berechneten Mengen und Maße.','grid');
   }else{
    add('Kundenbild vorbereiten','Bereite ein Kundenbild dieses Entwurfs vor. Gewünschte Umgebung: ','image');
    add('Was gehört in die Präsentation?','Was sollte die Kundenpräsentation enthalten? Nichts ändern.','help');
   }
  }else if(slug==='customers'&&open){
   add('Angebot für diesen Kunden','Bereite ein Angebot für diesen Kunden vor. Leistung: ','file',has('sales'));
   add('Auftrag für diesen Kunden','Lege einen Auftrag für diesen Kunden an. Titel und Leistung: ','briefcase',has('orders'));
   add('Was ist hier offen?','Was ist bei diesem Kunden noch offen?','help');
  }else if(slug==='orders'&&open){
   add('Rechnung für diesen Auftrag','Bereite einen Rechnungsentwurf für diesen Auftrag vor.','file',has('billing'));
   add('Einsatz für diesen Auftrag','Plane einen Einsatz für diesen Auftrag. Person und Zeitraum: ','calendar',has('dispatch'));
   add('Was ist hier offen?','Was ist bei diesem Auftrag noch offen?','help');
  }else if(slug==='inquiries'&&open){
   add('Angebot aus dieser Anfrage','Bereite aus dieser Anfrage ein Angebot vor.','file',has('sales'));
   add('Was fehlt für ein Angebot?','Welche Angaben fehlen noch, um aus dieser Anfrage ein Angebot zu machen?','help');
  }else if(slug==='quotes'&&open){
   add('Angebot auf Lücken prüfen','Prüfe dieses Angebot auf fehlende Angaben und Widersprüche. Nichts ändern.','check');
   add('Position ergänzen','Ergänze in diesem Angebot diese Position: ','edit',has('sales'));
  }else if(slug==='invoices'&&open){
   add('Rechnung erklären','Erkläre mir diese Rechnung kurz: Was ist berechnet und was ist noch offen?','help');
  }else if(slug==='documents'&&open){
   add('Was steht in dieser Unterlage?','Was steht in dieser Unterlage? Nenne die wichtigsten Angaben mit Fundstelle.','file');
  }else if(slug==='customers'){
   add('Kunden anlegen','Lege einen neuen Kunden an. Name, Ort und Telefon: ','edit',has('crm'));
  }else if(slug==='dispatch'){
   add('Einsatz planen','Plane einen Einsatz. Person, Auftrag und Zeitraum: ','calendar',has('dispatch'));
   add('Wer ist frei?','Wer ist morgen frei?','users',has('dispatch'));
  }else if(slug==='invoices'){
   add('Offene Rechnungen','Welche Rechnungen sind noch offen?','search',has('billing'));
  }else if(slug==='change-orders'&&open){
   add('Nachtrag verständlich begründen','Formuliere für diesen Nachtrag eine kurze, sachliche Begründung für den Kunden. Nichts ändern.','edit');
  }else if(slug==='defects'&&open){
   add('Antwort an den Kunden','Entwirf eine freundliche Antwort an den Kunden zu diesem Mangel. Keine Schuld und keine Kosten zusagen.','edit',has('sales')||has('crm'));
  }else if(slug==='supplier-invoices'&&open){
   add('Rechnung mit Bestellung vergleichen','Vergleiche diese Eingangsrechnung mit der Bestellung und nenne Abweichungen bei Menge, Preis und Artikel.','check',has('purchasing'));
  }else if(slug==='purchase-orders'&&open){
   add('Bestellung auf Lücken prüfen','Prüfe diese Bestellung auf fehlende Maße, Mengen, Liefertermin und Widersprüche. Nichts ändern.','check');
  }else if(slug==='purchase-orders'){
   add('Bestellung vorbereiten','Bereite eine Bestellung vor. Lieferant, Artikel, Menge und Auftrag: ','file',has('purchasing'));
  }else if(slug==='supplier-invoices'){
   add('Was ist zu bezahlen?','Welche Lieferantenrechnungen sind noch offen und wann fällig?','search',has('purchasing')||has('finance'));
  }else if(slug==='orders'){
   add('Fällige Aufträge','Welche Aufträge sind diese Woche fällig?','calendar');
  }else if(slug==='quotes'){
   add('Offene Angebote nachfassen','Welche Angebote sind versendet und noch nicht beantwortet?','search',has('sales'));
  }else if(slug==='inquiries'){
   add('Anfrage erfassen','Lege eine Anfrage an. Name, Wunsch und Telefon: ','edit',has('crm'));
  }else if(slug==='tasks'){
   add('Meine offenen Aufgaben','Welche Aufgaben sind für mich offen? Nach Dringlichkeit.','check');
  }else if(['dashboard','workspace'].includes(data.view)){
   add('Was steht heute an?','Was steht heute an? Nenne Einsätze und fällige Aufgaben nach Dringlichkeit.','calendar');
  }else if(data.view==='reports'){
   add('Zahlen erklären','Erkläre mir die wichtigsten Zahlen dieser Auswertung in einfachen Worten.','chart');
  }else if(data.view==='studio'&&!open){
   add('Neues Grabmal planen','Lege eine neue Grabmalplanung an. Name und Maße (Breite × Höhe × Stärke in cm): ','edit',has('planning'));
  }
 }
 const general:AssistantSuggestion[]=[
  ...(has('crm')?[{label:'Kunden finden',icon:'search',prompt:'Suche in der Suite nach diesem Kunden: '}]:[]),
  ...(has('billing')?[{label:'Rechnung vorbereiten',icon:'file',prompt:'Bereite einen Rechnungsentwurf für diesen Auftrag vor: '}]:[]),
  ...(has('sales')?[{label:'Angebot vorbereiten',icon:'file',prompt:'Bereite einen Angebotsentwurf vor für: '}]:[]),
  ...(has('dispatch')?[{label:'Einsatz planen',icon:'calendar',prompt:'Plane einen Einsatz. Person, Auftrag und Zeitraum: '}]:[]),
  ...(has('planning')?[{label:'Plan bearbeiten',icon:'edit',prompt:'Bereite diese Änderung für einen Plan vor: '}]:[]),
  // People on site have few office tasks; these two fit workshop and assembly.
  ...(!has('sales')&&!has('billing')&&has('orders')?[{label:'Auftrag finden',icon:'search',prompt:'Suche diesen Auftrag und nenne Ort, Termin und Hinweise: '}]:[]),
  ...(!has('sales')&&!has('billing')&&has('time')?[{label:'Arbeitszeit erklären',icon:'help',prompt:'Wie trage ich meine Arbeitszeit ein?'}]:[]),
 ];
 // Page examples first; general ones fill up without repeating the same kind of task. Five fit on a phone without scrolling.
 const labels=new Set(page.map(item=>item.label)),kinds=page.map(item=>item.label.split(' ')[0]);
 return [...page,...general.filter(item=>!labels.has(item.label)&&!kinds.includes(item.label.split(' ')[0]))].slice(0,page.length?5:6);
}

/**
 * The reply is shown as plain text. Should a model still answer with Markdown, its marks are removed
 * instead of confronting people with asterisks and hash signs. Measurements such as „60 * 90“,
 * the birth sign „* 1950“ and literal inscription text keep their characters.
 */
export function plainReply(text:string){
 return text
  .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm,'')
  .replace(/(\*\*|__)(?=\S)([^\n]*?\S)\1/g,'$2')
  .replace(/(^|[\s(„"])`([^`\n]+)`(?=[\s).,;:!?“"]|$)/g,'$1$2')
  // A line such as „* 12.03.1947“ is a birth date of an inscription, never a list item.
  .replace(/^([ \t]*)(?:[+-]|\*(?![ \t]+\d))[ \t]+(?=\S)/gm,'$1– ')
  .replace(/\n{3,}/g,'\n\n');
}
