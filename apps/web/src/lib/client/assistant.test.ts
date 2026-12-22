import {describe,expect,it} from 'vitest';
import {assistantPrivateScreen} from '@schubert/contracts';
import {assistantHistory,assistantSuggestions,plainReply,sourceReferences,selectedPlanningElements,type AssistantSource} from './assistant';
const source:AssistantSource={key:'local-only',documentId:'selected-document',name:'Konkrete Testquelle',pageNumber:3,includeImage:false};
describe('explicit assistant document references',()=>{
 it('keeps conversation origins across navigation without including cancelled or unfinished work',()=>{
  const rows=[{role:'user',text:'Alte Frage',status:'completed',origin:{label:'Kunde Weber',href:'/customers/record'}},
   {role:'user',text:'Nicht zugestellt',status:'failed'},{role:'user',text:'Noch offen',status:'pending'},
   {role:'assistant',text:'Antwort zum Kunden',origin:{label:'Kunde Weber',href:'/customers/record'}},
   {role:'user',text:'Abgebrochen',status:'cancelled'}];
  const history=assistantHistory(rows);
  expect(history).toHaveLength(2);expect(history[0].text).toContain('/customers/record');expect(history[1].text).toContain('Kunde Weber');
  expect(JSON.stringify(history)).not.toMatch(/Nicht zugestellt|Noch offen|Abgebrochen/);
 });
 it('bounds transcript size, preserves applied-state notes and excludes external origin URLs',()=>{
  const history=assistantHistory(Array.from({length:9},(_,i)=>({role:'assistant',text:'Antwort '+i,origin:{label:'Vorgang',href:'https://untrusted.invalid'}})));
  expect(history).toHaveLength(6);expect(history[0].text).toContain('Antwort 3');expect(JSON.stringify(history)).not.toContain('untrusted.invalid');
  const applied={role:'assistant',text:'Entwurf',applied:true,records:[{record:{number:'ANG-2026-42'}}]};
  expect(assistantHistory([applied])[0].text).toContain('Übernommen: ANG-2026-42');
  expect(assistantHistory([{...applied,undone:true}])[0].text).not.toContain('Übernommen');
  expect(assistantHistory([{role:'user',text:'ü'.repeat(2000)}])[0].text).toHaveLength(1800);
 });
 it('retains template component IDs while bounding untrusted browser selection events',()=>{
  const wall='9b9d590b-6393-44d9-bc91-2329e34413af:wall:0';
  expect(selectedPlanningElements([wall,wall,'',null,42,'x'.repeat(201)])).toEqual([wall]);
  expect(selectedPlanningElements({id:wall})).toEqual([]);
  expect(selectedPlanningElements(Array.from({length:30},(_,i)=>'component:'+i))).toHaveLength(20);
 });
 it('sends only the selected document, zero-based page and explicit image choice',()=>{
  expect(sourceReferences([source])).toEqual([{document_id:'selected-document',page_index:2,include_image:false}]);
  expect(JSON.stringify(sourceReferences([source]))).not.toMatch(/local-only|Konkrete|history|password|bytes/);
 });
 it('blocks image use until a bounded preview has actually completed',()=>{
  expect(()=>sourceReferences([{...source,includeImage:true,preview:{status:'pending'}}])).toThrow(/vorbereiten/);
  expect(sourceReferences([{...source,includeImage:true,preview:{status:'completed',width:1440,height:900}}])[0].include_image).toBe(true);
  expect(()=>sourceReferences([{...source,includeImage:true,preview:{status:'completed',width:2880,height:1800}}])).toThrow(/vorbereiten/);
  expect(sourceReferences([{...source,includeImage:true,preview:{status:'completed',width:512,height:318}}])[0].include_image).toBe(true);
 });
 it('does not invent a page or silently submit more than two sources',()=>{
  expect(()=>sourceReferences([{...source,pageNumber:undefined}])).toThrow();
  expect(()=>sourceReferences([{...source,pageNumber:0}])).toThrow();
  expect(()=>sourceReferences([source,source,source])).toThrow();
  expect(sourceReferences([])).toEqual([]);
 });
 it('excludes private screens from the ambient context',()=>{
  for(const path of ['team','time','leave','work-calendars','account','settings','audit','bank-imports'])expect(assistantPrivateScreen(path)).toBe(true);
  expect(assistantPrivateScreen('reports')).toBe(false);
 });
});
describe('example requests that fit the open page',()=>{
 const data=(module:string|undefined,detail:any,permissions:string[],view='record')=>({view,module:module?{slug:module}:undefined,detail,context:{permissions}}) as any;
 it('offers a quote and an order on an open customer, and only what the role may do',()=>{
  const office=assistantSuggestions(data('customers',{id:'c'},['crm','sales','orders','billing']),{pageIncluded:true});
  expect(office.slice(0,3).map(item=>item.label)).toEqual(['Angebot für diesen Kunden','Auftrag für diesen Kunden','Was ist hier offen?']);
  expect(office[0].prompt).toBe('Bereite ein Angebot für diesen Kunden vor. Leistung: ');
  expect(office.every(item=>item.label!=='Angebot vorbereiten'),'no second quote example').toBe(true);
  expect(office.length).toBeLessThanOrEqual(5);
  const reader=assistantSuggestions(data('customers',{id:'c'},['crm']),{pageIncluded:true});
  expect(reader.map(item=>item.label)).toEqual(['Was ist hier offen?','Kunden finden']);
 });
 it('offers a concrete first stone in the memorial studio and a room in the room studio',()=>{
  const memorial=assistantSuggestions(data(undefined,{id:'p'},['planning'],'studio'),{pageIncluded:true,studio:{kind:'memorial',step:'geometry',empty:true}});
  // A plan that already has a stone gets an example that changes it instead of a second first draft.
  expect(assistantSuggestions(data(undefined,{id:'p'},['planning'],'studio'),{pageIncluded:true,studio:{kind:'memorial',step:'geometry'}})[0].label).toBe('Maße des Steins ändern');
  expect(memorial[0]).toMatchObject({label:'Stele mit Sockel anlegen',prompt:'Stele 60 × 90 × 16 cm mit Sockel 70 × 15 × 25 cm anlegen',page:true});
  const room=assistantSuggestions(data(undefined,{id:'p'},['planning'],'studio'),{pageIncluded:true,studio:{kind:'room_plan',step:'geometry',empty:true}});
  expect(room[0].prompt).toContain('3,20 m breit');
  for(const step of ['geometry','design','review','output'])for(const kind of ['memorial','room_plan'] as const)
   expect(assistantSuggestions(data(undefined,{id:'p'},['planning'],'studio'),{pageIncluded:true,studio:{kind,step}}).filter(item=>item.page),kind+step).toHaveLength(2);
 });
 it('never refers to "this" record when the page is not part of the request',()=>{
  const suite=assistantSuggestions(data('customers',{id:'c'},['crm','sales','orders','billing','dispatch','planning']),{pageIncluded:false});
  expect(suite.some(item=>item.page)).toBe(false);
  expect(suite.map(item=>item.label)).toEqual(['Kunden finden','Rechnung vorbereiten','Angebot vorbereiten','Einsatz planen','Plan bearbeiten']);
  expect(assistantSuggestions(data('time',null,[]),{pageIncluded:true})).toEqual([]);
 });
 it('gives people on site and in purchasing examples for their own work',()=>{
  const site=assistantSuggestions(data(undefined,null,['orders','time','tasks','documents'],'dashboard'),{pageIncluded:true}).map(item=>item.label);
  expect(site).toEqual(['Was steht heute an?','Auftrag finden','Arbeitszeit erklären']);
  expect(assistantSuggestions(data('supplier-invoices',{id:'s'},['purchasing']),{pageIncluded:true})[0].label).toBe('Rechnung mit Bestellung vergleichen');
  expect(assistantSuggestions(data('defects',{id:'d'},['orders']),{pageIncluded:true}).some(item=>item.label==='Antwort an den Kunden')).toBe(false);
 });
 it('gives every example a unit when it names a measurement',()=>{
  for(const kind of ['memorial','room_plan'] as const)for(const step of ['geometry','design'])
   for(const empty of [true,false])for(const item of assistantSuggestions(data(undefined,{id:'p'},['planning'],'studio'),{pageIncluded:true,studio:{kind,step,empty}}))
    if(/\d/.test(item.prompt))expect(item.prompt,item.prompt).toMatch(/\d\s?(cm|m)\b/);
 });
});
describe('plain reply text',()=>{
 it('removes Markdown marks a model may still send',()=>{
  expect(plainReply('## Ergebnis\n\n**Der Stein** ist 90 cm hoch.\n\n- Sockel fehlt\n* Inschrift offen\n\n\n\nNächster Schritt: `Prüfen` öffnen.'))
   .toBe('Ergebnis\n\nDer Stein ist 90 cm hoch.\n\n– Sockel fehlt\n– Inschrift offen\n\nNächster Schritt: Prüfen öffnen.');
 });
 it('keeps measurements, the birth sign and inscription wording untouched',()=>{
  for(const text of ['Stele 60 * 90 * 16 cm','Anna Müller\n* 12.03.1947 † 01.01.2025','Maß a*b und a_b bleiben','– schon richtig','Müller-Lüdenscheidt','3 - 2 = 1'])expect(plainReply(text)).toBe(text);
 });
});

