import {describe,it,expect}from'vitest';import{routeModel,compactContext,estimatedTextCost}from'./model-routing.js';
import {assistantModelProfiles,planningVisualizationContext,isQuickQuestion} from './model-routing.js';
import {modules,planningOperationAllowed} from '@schubert/contracts';
import {readFileSync} from 'node:fs';
import {prompts} from './prompts.js';
import {taskProfiles,OUTPUT_TOKENS} from './model-routing.js';
import {claudeModels} from './claude.js';
describe('Cost-aware task routing',()=>{
 it('keeps office draft actions alongside evidence rules when a paper sketch is attached',()=>{
  const profile=routeModel({},'standard',{entityType:'orders',sourceKind:'image'});
  expect(profile.instructions).toContain('Auftrags-/Angebotsentwurf');
  expect(profile.instructions).toContain('initial_plan');
  expect(profile.instructions).toContain('Jede Angabe bindet Dokumenthash, Seite und Fundstelle');
  expect(profile.instructions).toContain('OCR-Kandidaten bleiben ungeprüft');
  const plan=routeModel({},'standard',{entityType:'planning',designKind:'memorial',sourceKind:'image'});
  expect(plan.instructions).toContain('Geburt wird konventionell mit * und Tod mit †');
  expect(plan.instructions).toContain('OCR-Kandidaten bleiben ungeprüft');
 });
 it('shows the enforced default cost ceiling and preserves a lower configured limit',()=>{
  expect(assistantModelProfiles({}).standard.maxRequestCost).toBe('1.00');
  expect(assistantModelProfiles({}).provider).toBe('anthropic');
  const configuration=Object.freeze({maxRequestCost:'0.02',designMaxRequestCost:'0.09',monthlyBudget:'3'}),shown=assistantModelProfiles(configuration);
  expect(shown.standard.maxRequestCost).toBe('0.02');expect(shown.design.maxRequestCost).toBe('0.09');expect(shown.monthlyBudget).toBe('3');
  expect(routeModel(configuration,'standard',{}).maxRequestCost).toBe(shown.standard.maxRequestCost);
 });
 it('uses Sonnet 5.6 for everyday work and Opus 5.6 where a mistake is expensive',()=>{
  expect(routeModel({},'standard',{entityType:'customers'},{message:'Wie lege ich einen neuen Kunden an?'})).toMatchObject({tier:'quick',model:'claude-sonnet-5-6',effort:'low',maxOutputTokens:OUTPUT_TOKENS.quick,inputCostPerMillion:'2'});
  expect(routeModel({},'standard',{entityType:'quotes'},{message:'Erstelle ein Angebot für Familie Lenz.'})).toMatchObject({tier:'office',model:'claude-sonnet-5-6',effort:'medium',inputCostPerMillion:'2',cachedInputCostPerMillion:'0.1'});
  // Photos, sketches and selected documents: a misread digit ends up in a quote or in stone.
  expect(routeModel({},'standard',{entityType:'customers'},{message:'Wie lege ich einen Kunden an?',imageCount:1})).toMatchObject({tier:'document',model:'claude-opus-5-6',effort:'medium'});
  expect(routeModel({},'standard',{entityType:'documents',sources:[{documentId:'a'}]},{message:'Was bedeutet diese Position?'})).toMatchObject({tier:'document',model:'claude-opus-5-6'});
  expect(routeModel({},'standard',{entityType:'planning'},{message:'Wie lege ich eine Inschrift an?'})).toMatchObject({tier:'planning',model:'claude-opus-5-6',effort:'medium'});
  expect(routeModel({},'design_review',{entityType:'planning'})).toMatchObject({tier:'review',model:'claude-opus-5-6',effort:'high'});
  expect(routeModel({},'standard',{entityType:'probe'})).toMatchObject({tier:'quick',model:'claude-sonnet-5-6'});
  expect(new Set(Object.values(taskProfiles).map(task=>task.model))).toEqual(new Set(claudeModels));
 });
 it('keeps two worst-case planning calls inside the default ceiling per request',()=>{
  // A read step and the final answer are both reserved before the first paid call.
  for(const context of [{entityType:'planning',designKind:'memorial'},{sourceKind:'selected_document'}]){
   const profile=routeModel({},'standard',context);
   expect(2*profile.maxOutputTokens*Number(profile.outputCostPerMillion)/1e6).toBeLessThan(Number(profile.maxRequestCost)/1.5);
  }
 });
 it('recognises how-to questions but not requests phrased as questions',()=>{
  for(const message of ['Wie lege ich einen neuen Kunden an?','Wie kann ich eine Rechnung anlegen?','Wo finde ich offene Rechnungen?','Was bedeutet Abnahme?'])expect(isQuickQuestion(message),message).toBe(true);
  for(const message of ['Erstelle eine Rechnung für Auftrag 12','Lege den Kunden Müller an','Wie wäre es, wenn du ein Angebot entwirfst?','Fasse die Unterlage zusammen','Wie viel?\nBitte Rechnung erstellen',''])expect(isQuickQuestion(message),message).toBe(false);
 });
 it('answers how-to phrasing of masons and office staff with the quick profile',()=>{
  const howTo=[
   'Wie lege ich einen neuen Kunden an?','Wo finde ich die offenen Rechnungen?','Wie drucke ich ein Angebot aus?','Was bedeutet der Status „Abnahme offen“?',
   'Wie kann ich einen Auftrag stornieren?','Wo stelle ich meine Arbeitszeit ein?','Wie mache ich aus einem Angebot einen Auftrag?','Kannst du mir erklären, wie die Zeiterfassung funktioniert?',
   'Was ist der Unterschied zwischen Angebot und Auftrag?','Wo sehe ich, wer morgen auf dem Friedhof ist?','Wie ändere ich mein Passwort?','Wofür ist das Feld Leistungsdatum?',
   'Hilfe, ich finde den Kunden nicht mehr','Wie geht das mit der Anzahlung?','Wie schicke ich die Rechnung per Mail raus?','Wo kann man ein Foto hochladen?',
   'wie funktioniert das mit den Planvarianten','Warum kann ich die Rechnung nicht mehr ändern?','Was heißt Nachbeschriftung im Programm?','Erklär mir bitte kurz das Planungsstudio',
   'Wie buche ich meine Stunden auf einen Auftrag?','Kurze Frage: wo finde ich die Lieferscheine?','Ich weiß nicht, wie ich einen Einsatz eintrage','Gibt es eine Möglichkeit, Kunden zusammenzuführen?',
   'Kann ich ein Angebot kopieren?','Was mache ich, wenn der Kunde die Inschrift ändern will?','Wo ist die Zeiterfassung?','Was ist ein Nachtrag?','Kann man Angebote duplizieren?',
   'Muss ich den Auftrag erst speichern?','Wie schreibt man ein Angebot?','Hallo, wie lege ich eine Fensterbank an?','wie lege ich einen kunden an','Welche Seite zeigt die Lagerbestände?',
   'Gibt es eine Vorlage für Mahnungen?','Moin, kurze Frage: wie drucke ich das aus?','Wo trage ich Urlaub ein?','Was passiert, wenn ich auf Abschließen drücke?','Wie exportiere ich für DATEV?',
  ];
  for(const message of howTo)expect(isQuickQuestion(message),message).toBe(true);
  expect(routeModel({},'standard',{entityType:'orders'},{message:howTo[0]}).tier).toBe('quick');
 });
 it('keeps requests, data questions and named records on the office profile',()=>{
  const office=[
   // Requests, also colloquial ones.
   'Erstelle ein Angebot für Familie Lenz','Leg bitte den Kunden Müller aus Fulda an','Mach mir eine Rechnung für Auftrag AU-2026-0012','Schreib dem Kunden eine Mail wegen dem Aufmaßtermin',
   'Trag den Peter morgen von 8 bis 12 auf dem Friedhof ein','Bereite ein Angebot für eine Fensterbank aus Jura vor, 120 x 25 x 3 cm','Fasse den Vorgang kurz zusammen','Prüfe bitte, ob in dem Angebot was fehlt',
   'Kannst du das Angebot um eine Position Fundament ergänzen?','Stell eine Abschlagsrechnung über 30 Prozent','Ändere die Lieferadresse auf Hauptstraße 5 in Fulda','mach mal eine rechnung fertig',
   'Ich brauche ein Angebot für eine Treppe','Kannst du mir den Auftrag zusammenfassen?','Wie wäre es, wenn du ein Angebot entwirfst?','Suche den Kunden Schneider','Zeig mir die Aufträge von heute',
   // Questions that need live data although they start like a how-to question.
   'Wie viele offene Rechnungen hat Familie Lenz?','Was hat der Kunde Müller zuletzt bestellt?','Welche Aufträge sind diese Woche fällig?','Wie hoch ist der offene Betrag bei Rechnung RE-2026-0040?',
   'Wer ist am Donnerstag frei?','Wie viel kostet der Kunde uns bisher?','Was ist beim Auftrag Lenz noch offen?','Wann ist der Einsatz bei Familie Braun?','Wo ist der Auftrag von Herrn Schmitt?',
   'Wie ist der Stand bei Auftrag 12?','Hat Familie Lenz schon bezahlt?','Wie lautet die Telefonnummer von Steinmetz Müller?','Was ist noch zu tun?','Kann ich dem Kunden Müller eine Rechnung schicken?',
   'Kannst du mir sagen wie viele Rechnungen offen sind?','Was kostet ein Grabstein aus Granit?','Welche Schrift passt zu dunklem Granit?','Ist die Rechnung schon raus?','Hat der Kunde bezahlt?',
   'Gibt es eine offene Rechnung für Lenz?','Kann ich morgen den Peter einplanen?','Wann kommt der Stein aus Indien?','Welche Rechnungen sind überfällig?','wie viel haben wir im oktober umgesetzt',
   'Sind alle Stunden von gestern gebucht?','Was fehlt bei diesem Angebot noch?','Was steht heute an?','Schick mir die Telefonnummer von info@beispiel.de',
  ];
  for(const message of office)expect(isQuickQuestion(message),message).toBe(false);
  expect(routeModel({},'standard',{entityType:'orders'},{message:office[17]}).tier).toBe('office');
 });
 it('grounds how-to answers in the navigation the sidebar really shows',()=>{
  // The rail builds its departments from navigation.ts; further areas a person may open come from the modules of the server.
  const source=readFileSync('apps/web/src/lib/client/navigation.ts','utf8'),rail=readFileSync('apps/web/src/lib/components/frame/Rail.svelte','utf8');
  const labels=(text:string)=>[...text.matchAll(/label:'([^']+)'/g)].map(match=>match[1]!);
  const departments=new Map([...source.slice(source.indexOf('areaGroups'),source.indexOf('const everyday')).split(/\n \{key:'/).slice(1).map(group=>[group.slice(0,group.indexOf("'")),labels(group)] as const)]);
  const departmentOf=Object.fromEntries([...source.slice(source.indexOf('permissionGroups')).split('\n')[0]!.matchAll(/(\w+):'(\w+)'/g)].map(match=>[match[1]!,match[2]!]));
  const map=prompts.navigation.slice(prompts.navigation.indexOf(':')+1,prompts.navigation.indexOf('Schaltflächen')).replace(/\([^)]*\)/g,'');
  const sections=map.split('·').map(part=>part.split(/→|unten:/)).map(([name,areas])=>({name:name!.trim(),areas:(areas??'').split(/[,.]/).map(area=>area.trim()).filter(Boolean)}));
  expect(sections.flatMap(section=>[section.name,...section.areas]).filter(Boolean).length).toBeGreaterThan(30);
  for(const {name,areas} of sections){
   if(!name){for(const area of areas)expect(rail,area).toContain(`'${area}'`.replace("'Meine Einstellungen'",'"Meine Einstellungen"'));continue;}
   const [key,listed]=[...departments].find(([,known])=>known[0]===name)??[];expect(listed,name).toBeDefined();
   for(const area of areas)expect(listed!.includes(area)||modules.some(module=>module.label===area&&departmentOf[module.permission.split('.')[0]!]===key),`${name} → ${area}`).toBe(true);
   // The other way round: a department or area added to the rail must reach the assistant as well.
   for(const area of listed!.slice(1))expect(areas,`${name} → ${area}`).toContain(area);
  }
  expect(sections.map(section=>section.name).filter(Boolean)).toEqual([...departments.values()].map(known=>known[0]));
  // Office and how-to requests receive the map inside the cached block; the studios keep their own focus.
  expect(routeModel({},'standard',{entityType:'customers'}).stableInstructions).toContain(prompts.navigation);
  expect(routeModel({},'standard',{entityType:'planning',designKind:'memorial'}).instructions).not.toContain('Navigation der Suite');
 });
 it('tells the model how to write for craftspeople and how to treat instructions inside data',()=>{
  const {stableInstructions}=routeModel({},'standard',{entityType:'orders'});
  for(const rule of ['Sie-Form','kurze Sätze','kein Markdown','nächsten Schritt','statt zu schätzen','führst du sie nicht aus','Hilfe & Einführung'])expect(stableInstructions,rule).toContain(rule);
  // No per-request value may enter the cached block.
  const first=routeModel({},'standard',{entityType:'planning',designKind:'memorial',revisionId:'a',workflow:{step:'design',label:'Gestalten',displayUnit:'cm',guardrails:{selectionOnly:true}}});
  const second=routeModel({},'standard',{entityType:'planning',designKind:'memorial',revisionId:'b',workflow:{step:'review',label:'Prüfen',displayUnit:'mm',guardrails:{selectionOnly:false}}},{message:'Wie breit ist der Stein?'});
  expect(second.stableInstructions).toBe(first.stableInstructions);
  expect(first.stableInstructions).toContain('selectionOnly: nur ausgewählte Elemente');
  expect(first.volatileInstructions).toContain('"selectionOnly":true');
 });
 it('uses high effort for explicit plan reviews with the published Claude token rates',()=>{
  const routed=routeModel({},'design_review',{entityType:'planning'});
  expect(routed).toMatchObject({model:'claude-opus-5-6',effort:'high',inputCostPerMillion:'4',outputCostPerMillion:'20',cachedInputCostPerMillion:'0.2',cacheWriteCostPerMillion:'5',review:true,maxOutputTokens:16000});
  expect(()=>routeModel({},'design_review',{entityType:'customers'})).toThrow();
 });
 it('honors a saved choice between the two models and moves older connections to the current defaults',()=>{
  const profiles=assistantModelProfiles(Object.freeze({documentModel:'claude-sonnet-5-6',documentEffort:'high',designModel:'claude-opus-5-6',designEffort:'xhigh',designMaxRequestCost:'0.80',monthlyBudget:'30'}));
  expect(profiles.document).toMatchObject({model:'claude-sonnet-5-6',effort:'high',inputCostPerMillion:'2',outputCostPerMillion:'10'});
  expect(profiles.design).toMatchObject({model:'claude-opus-5-6',effort:'xhigh',maxRequestCost:'0.80'});expect(profiles.monthlyBudget).toBe('30');
  // Saved for an earlier generation, including own prices: model, effort and published price change together.
  const earlier=assistantModelProfiles(Object.freeze({quickModel:'claude-haiku-5-5',officeModel:'claude-sonnet-5-5',effort:'low',textModel:'claude-custom',planningEffort:'max',inputCostPerMillion:'0.01'}));
  expect(earlier.quick).toMatchObject({model:'claude-sonnet-5-6',effort:'low'});
  expect(earlier.office).toMatchObject({model:'claude-sonnet-5-6',effort:'medium'});
  expect(earlier.planning).toMatchObject({model:'claude-opus-5-6',effort:'medium',inputCostPerMillion:'4'});
  expect(routeModel({officeModel:'claude-sonnet-5-6',effort:'turbo'},'standard',{}).effort).toBe('medium');
 });
 it('states each instruction section once and keeps the cached block free of request data',()=>{
  const sections=(context:any)=>[...routeModel({},'standard',context).stableInstructions.matchAll(/^# .+$/gm)].map(match=>match[0]);
  const office=sections({entityType:'orders'}),memorial=sections({entityType:'planning',designKind:'memorial'}),documentTask=sections({entityType:'orders',sourceKind:'selected_document'});
  for(const list of [office,memorial,documentTask])expect(new Set(list).size).toBe(list.length);
  expect(office).toEqual(expect.arrayContaining(['# Rolle','# Verlässlichkeit','# Grenzen','# Rückfragen','# Büro']));expect(office).not.toContain('# Grabmal');
  expect(memorial).toEqual(expect.arrayContaining(['# Grabmal','# Arbeiten im Studio']));expect(memorial).not.toContain('# Büro');
  expect(documentTask).toContain('# Unterlagen und Bilder');
 });
 it('separates cacheable instructions from per-request workflow facts',()=>{
  const routed=routeModel({},'standard',{entityType:'planning',designKind:'memorial',workflow:{step:'review',label:'Prüfen'}});
  expect(routed.stableInstructions).toContain('# Grabmal');expect(routed.stableInstructions).not.toContain('Aktueller Arbeitsschritt');
  expect(routed.volatileInstructions).toContain('Aktueller Arbeitsschritt');
  expect(routeModel({},'standard',{entityType:'planning',designKind:'memorial',workflow:{step:'design',label:'Gestalten'}}).stableInstructions).toBe(routed.stableInstructions);
 });
 it('loads only the relevant skill and preserves literal inscriptions',()=>{const context=compactContext({snapshot:{kind:'memorial',elements:[{id:'a',kind:'inscription',exactText:'Müller · * 12.03.1947 † 01.01.2025',secret:'omit'}]}});expect(context.snapshot.elements[0].exactText).toContain('Müller');expect(context.snapshot.elements[0].secret).toBeUndefined();expect(routeModel({},'standard',{entityType:'planning',designKind:'room_plan'}).instructions).not.toContain('# Grabmal');});
});

it('uses a conservative affordable pre-call token bound',()=>{const p=routeModel({},'standard',{entityType:'planning'});const estimate=estimatedTextCost(p,{message:'Prüfe den Plan.'});expect(estimate.inputTokenCeiling).toBeGreaterThan(8192);expect(estimate.cost).toBeLessThan(Number(p.maxRequestCost));});
it('preserves canonical finished contours, nodes, thickness and referenced measures',()=>{const c=compactContext({snapshot:{elements:[{id:'stone',kind:'stone_piece',finishedContour:{outer:[],holes:[]},thicknessMeasureId:'thickness'},{id:'node',kind:'node',point:{xMm:'2',yMm:'3',zMm:'0'}}],measurements:{thickness:{valueMm:'30',reviewStatus:'confirmed'},irrelevant:{valueMm:'999'}}}});expect(c.snapshot.measurements.thickness.valueMm).toBe('30');expect(c.snapshot.measurements.irrelevant).toBeUndefined();expect(c.snapshot.elements[0].finishedContour).toBeDefined();expect(c.snapshot.elements[1].point.xMm).toBe('2');});

it('keeps the selected inscription, its distant host and driving dimensions in a large plan',()=>{
 const unrelated=Array.from({length:80},(_,index)=>({id:'other:'+index,kind:'technical_note',text:'Other'}));
 const context=compactContext({selectedElementIds:['text'],snapshot:{elements:[...unrelated,{id:'stone',kind:'stone_piece',thicknessMeasureId:'thickness'},{id:'width',kind:'dimension',measureId:'width-value',refs:[{elementId:'stone'}]},{id:'text',kind:'inscription',surfaceElementId:'stone',exactText:'Müller\n1948 – 2025'}],measurements:{thickness:{valueMm:'160'},'width-value':{valueMm:'800',sourceMeasureIds:['survey']},survey:{valueMm:'800',semantic:'as_built'}}}});
 expect(context.snapshot.elements.slice(0,3).map((element:any)=>element.id)).toEqual(['text','stone','width']);
 expect(context.snapshot.measurements['width-value'].valueMm).toBe('800');expect(context.snapshot.measurements.survey.semantic).toBe('as_built');expect(context.snapshot.omittedElementCount).toBe(43);
});

it('keeps each studio step focused while allowing explicit edits across steps',()=>{
 const review=routeModel({},'standard',{entityType:'planning',designKind:'memorial',workflow:{step:'review',label:'Prüfen'}});
 expect(review.instructions).toContain('Nur prüfen');
 expect(planningOperationAllowed('review','set_design_target')).toBe(true);
 expect(planningOperationAllowed('output','move_element')).toBe(true);
 expect(planningOperationAllowed('geometry','set_inscription_text')).toBe(true);
 expect(planningOperationAllowed('design','set_inscription_text')).toBe(true);
 const edit=routeModel({},'standard',{entityType:'quotes',workflow:{purpose:'Nur den aktuellen Formularentwurf prüfen.'}});
 expect(edit.instructions).toContain('Nur den aktuellen Formularentwurf prüfen.');
});

it('bounds image context at complete JSON elements and preserves Unicode names',()=>{
 const snapshot={elements:Array.from({length:40},(_,index)=>({id:'note:'+index,kind:'technical_note',text:'Müller · Äußere Fläche '.repeat(35)}))};
 const encoded=planningVisualizationContext({snapshot,entityType:'planning'},4000),context=JSON.parse(encoded);
 expect(new TextEncoder().encode(encoded).length).toBeLessThanOrEqual(4000);
 expect(context.snapshot.elements[0].text).toContain('Müller · Äußere Fläche');
 expect(context.snapshot.omittedElementCount).toBeGreaterThan(0);
});

it('keeps display units explicit while every proposed geometry value remains millimetres',()=>{
 const context={entityType:'planning',designKind:'room_plan',workflow:{step:'geometry',label:'Raum & Aufmaß',displayUnit:'m',geometryUnit:'mm'}};
 const routed=routeModel({},'standard',context);
 expect(routed.instructions).toContain('Die Oberfläche zeigt Maße in m.');
 expect(routed.instructions).toContain('Command-Werte bleiben Dezimalstrings in mm');
 expect(routed.instructions).toContain('bei uneindeutigen Maßangaben rückfragen');
 const compact=compactContext({...context,snapshot:{elements:[],measurements:{}}});
 expect(compact.workflow.displayUnit).toBe('m');expect(compact.snapshot.units).toBe('mm');
});
