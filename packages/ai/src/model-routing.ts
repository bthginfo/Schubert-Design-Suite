import {prompts} from './prompts.js';
import {dec,DomainError} from '@schubert/domain';
import {clarificationInstructions,planningStepSchema,planningStepInstructions} from '@schubert/contracts';
import {availableSkills,skillDiscoveryInstructions} from './skills.js';
import {planningWorkflowFacts} from './planning-facts.js';
export type AIMode='standard'|'design_review';
import {CLAUDE_OPUS,CLAUDE_SONNET,claudeModelPrices,claudeEfforts,isClaudeModel,type ClaudeEffort,type ClaudeModel} from './claude.js';
/** Default reservation ceilings. They bound conservative estimates; actual usage is settled per call. */
export const DEFAULT_MAX_REQUEST_COST='1.00';
export const DEFAULT_DESIGN_MAX_REQUEST_COST='2.00';
export const DEFAULT_MONTHLY_BUDGET='50';
/** Output ceilings include adaptive thinking. They stay below the SDK's non-streaming timeout bound. */
export const OUTPUT_TOKENS={quick:6000,office:10000,document:12000,planning:12000,review:16000} as const;
export type ModelTier=keyof typeof OUTPUT_TOKENS;
/**
 * Which of the two models a task gets, and how thoroughly it works.
 * Sonnet: how-to questions, search, office drafts and texts. Opus: reading sketches, photos and documents,
 * everything in the studios and the explicit deep review, because a misread measure or name is expensive.
 */
export const taskProfiles:Readonly<Record<ModelTier,{model:ClaudeModel;effort:ClaudeEffort;modelKey:string;effortKey:string;env:string}>>={
 quick:{model:CLAUDE_SONNET,effort:'low',modelKey:'quickModel',effortKey:'quickEffort',env:'ANTHROPIC_QUICK_MODEL'},
 office:{model:CLAUDE_SONNET,effort:'medium',modelKey:'officeModel',effortKey:'effort',env:'ANTHROPIC_OFFICE_MODEL'},
 document:{model:CLAUDE_OPUS,effort:'medium',modelKey:'documentModel',effortKey:'documentEffort',env:'ANTHROPIC_DOCUMENT_MODEL'},
 planning:{model:CLAUDE_OPUS,effort:'medium',modelKey:'textModel',effortKey:'planningEffort',env:'ANTHROPIC_TEXT_MODEL'},
 review:{model:CLAUDE_OPUS,effort:'high',modelKey:'designModel',effortKey:'designEffort',env:'ANTHROPIC_DESIGN_MODEL'},
};
/**
 * A saved profile applies as a pair. A connection saved for an earlier model generation moves to the current
 * default for that task, including its effort: a level does not mean the same amount of work on another model.
 */
function taskProfile(config:Record<string,any>,tier:ModelTier):{model:ClaudeModel;effort:ClaudeEffort}{
 const task=taskProfiles[tier],saved=config[task.modelKey],environment=process.env[task.env];
 if(isClaudeModel(saved))return{model:saved,effort:effort(config[task.effortKey],task.effort)};
 return{model:isClaudeModel(environment)?environment:task.model,effort:task.effort};
}
export type AIRequest={message?:string;imageCount?:number};
const effort=(value:unknown,fallback:ClaudeEffort):ClaudeEffort=>claudeEfforts.includes(value as ClaudeEffort)?value as ClaudeEffort:fallback;
const designContext=(context:Record<string,any>)=>['planning','studio','memorial','room_plan'].includes(String(context.entityType));
// How-to and explanation questions about using the suite are answered quickly at low effort. A question
// about a concrete record or a live figure ("Wie viele offene Rechnungen hat Familie Lenz?") needs data
// and tools and gets the office profile. When in doubt the request is NOT quick: a misroute upwards only
// costs a little, a misroute downwards costs answer quality.
const greeting=/^(?:(?:hallo|hi|hey|moin|servus|guten (?:morgen|tag|abend)|kurze frage|eine frage|frage|bitte|sag mal|mal eine frage)\b[\s,.:!–-]*)+/i;
const actionVerb=/\b(?:erstell\w*|entwirf\w*|entwerf\w*|bereite\w* .*vor|vorbereite\w*|änder\w*|ersetz\w*|schreib\w*|buch\w*|eintrag\w*|trag\w* .*ein|anlegen|leg\w* .*an\b(?!\?)|übernimm\w*|zuordn\w*|verschieb\w*|lösch\w*|berechne\w*|prüfe\w*|vergleich\w*|zusammenfass\w*|fasse\w*|analysier\w*|ausles\w*|ergänz\w*|such\w*|plane\w*)\b/i;
// The person asks about their own next step in the program: "Wie kann ich …", "Wo finde ich …", "Was bedeutet …".
const howTo=/^(?:wie (?:kann|muss|soll|darf|könnte) (?:ich|man|wir)\b|wie [a-zäöüß]+ (?:ich|man|wir)\b|wie (?:funktioniert|funktionieren|geht|läuft)\b|wo [a-zäöüß]+ (?:ich|man|wir)\b|wo (?:finde|sehe|kann)\b|ich (?:weiß|weiss) nicht,? (?:wie|wo)\b|ich finde .* nicht|was (?:bedeutet|bedeuten|heißt|heisst)\b|was ist der unterschied|wofür\b|wozu\b|erklär\w*|kannst du (?:mir )?(?:bitte )?(?:kurz )?erklären|hilfe\b)/i;
// Weaker forms are how-to questions only without a live-data signal: "Kann ich ein Angebot kopieren?" but not "Kann ich morgen Peter einplanen?".
const capability=/^(?:(?:kann|darf|muss|soll) (?:ich|man)\b|(?:wann|warum|wieso|weshalb) (?:kann|muss|soll|darf) (?:ich|man|wir)\b|gibt es (?:eine |einen |ein )?(?:möglichkeit|funktion|weg|vorlage|anleitung|hilfe|übersicht|liste)|geht (?:das|es) (?:auch|irgendwie|überhaupt)\b|was (?:mache|tue|muss) ich\b|was (?:passiert|geschieht),? wenn\b)/i;
// Other question openers count only without a data signal or a requested action.
const explanation=/^(?:wie|wo|warum|wieso|weshalb|was (?:ist|sind|kann|muss)|welche[rsnm]? (?:bereich|seite|funktion|taste|ansicht|schritt)|kannst du (?:mir )?(?:erklären|zeigen|sagen))\b/i;
// A concrete record, person or number: document numbers, "Auftrag 12", "Familie Lenz", "Kunde Müller", e-mail addresses.
const recordReference=/\b[A-ZÄÖÜ]{2,4}-\d|\b\d{3,}\b|\b(?:auftrag|auftrags|rechnung|angebot|kunde|kundin|kunden|vorgang|beleg|lieferschein|einsatz|plan|projekt|bestellung|nr\.?|nummer)\s+(?:nr\.?\s*)?\d|\b(?:familie|herr|herrn|frau|firma|fa\.|eheleute)\s+\S|@/i;
const namedRecord=/\b(?:Auftrag|Rechnung|Angebot|Kunde|Kundin|Kunden|Lieferant|Lieferanten|Projekt|Einsatz|Steinmetz|Friedhof)\s+[A-ZÄÖÜ][a-zäöüß]+/;
// Questions for a live figure, state or date rather than for an explanation.
const dataQuestion=/^(?:wie (?:viel|viele|hoch|teuer|lang|lange|groß|schwer|breit|dick|tief|alt|oft|weit|lautet|lauten|heißt|heissen|heißen|ist|sind|war|waren|steht|stehen|sieht)\b|wann\b|wer\b|wem\b|wen\b|wessen\b|welche[rsnm]?\b(?! (?:bereich|seite|funktion|taste|ansicht|schritt))|was (?:hat|haben|hatte|steht|fehlt|kostet|kosten)\b|wo (?:war|liegt|liegen|bleibt)\b|hat\b|haben\b|ist\b|sind\b)/i;
const liveData=/\b(?:wie (?:viel|viele|hoch|teuer)|offen\w*|fällig\w*|überfällig\w*|unbezahlt\w*|bezahlt|gezahlt|bestellt|geliefert|erledigt|zu tun|heute|morgen|gestern|übermorgen|(?:diese|nächste|letzte)[rnms]? (?:woche|monat|jahr)|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/i;
export function isQuickQuestion(message?:string){
 if(!message)return false;
 const text=message.trim().replace(/^test:\s*/i,'').replace(greeting,'').trim();
 if(!text||text.length>300||text.includes('\n'))return false;
 if(recordReference.test(text)||namedRecord.test(text))return false;
 if(howTo.test(text))return true;
 if(dataQuestion.test(text)||liveData.test(text))return false;
 if(capability.test(text))return true;
 return explanation.test(text)&&!actionVerb.test(text);
}
const hasDocuments=(context:Record<string,any>,request:AIRequest)=>!!context.sourceKind||(Array.isArray(context.sources)&&context.sources.length>0)||(request.imageCount??0)>0;
/** Which task profile a request needs. */
export function routeTier(mode:AIMode,context:Record<string,any>,request:AIRequest={}):ModelTier{
 if(mode==='design_review')return 'review';
 if(designContext(context))return 'planning';
 if(context.entityType==='probe')return 'quick';
 if(hasDocuments(context,request))return 'document';
 return isQuickQuestion(request.message)?'quick':'office';
}
/** Display the same models, prices and limits that reserve() actually enforces. */
export function assistantModelProfiles(config:Record<string,any>){
 const display=(profile:ReturnType<typeof routeModel>)=>({model:profile.model,effort:profile.effort,inputCostPerMillion:profile.inputCostPerMillion,outputCostPerMillion:profile.outputCostPerMillion,maxRequestCost:profile.maxRequestCost});
 const quick=display(routeModel(config,'standard',{entityType:'probe'})),office=display(routeModel(config,'standard',{})),document=display(routeModel(config,'standard',{sourceKind:'selected_document'}));
 const planning=display(routeModel(config,'standard',{entityType:'planning'})),design=display(routeModel(config,'design_review',{entityType:'planning'}));
 return{provider:'anthropic',quick,office,document,planning,design,standard:office,currency:'USD',monthlyBudget:routeModel(config,'standard',{}).monthlyBudget};
}
function prices(model:ClaudeModel){
 const published=claudeModelPrices[model];
 return{inputCostPerMillion:published.input,outputCostPerMillion:published.output,cachedInputCostPerMillion:published.cachedInput,cacheWriteCostPerMillion:published.cacheWrite};
}
export function routeModel(config:Record<string,any>,mode:AIMode,context:Record<string,any>,request:AIRequest={}){
 const design=designContext(context);
 const review=mode==='design_review';
 if(review&&!design)throw new Error('Vertiefte Designprüfung ist nur für einen konkreten Planungsstand möglich.');
 const tier=routeTier(mode,context,request);
 const profile=taskProfile(config,tier);
 const domainPrompt=!design?prompts.office:context.designKind==='room_plan'?prompts.room:context.designKind==='memorial'?prompts.memorial:prompts.office;
 // Stable instructions form a cacheable prefix shared by every request of the same kind.
 // The navigation map grounds how-to answers outside the studios; it is static and part of the cached prefix.
 const stableInstructions=[prompts.base,clarificationInstructions,domainPrompt,...(design?[]:[prompts.navigation]),...(context.entityType==='planning'?[planningWorkRules]:[]),...(hasDocuments(context,request)?[prompts.document]:[])].join('\n\n');
 const volatileInstructions=workflowInstructions(context)+skillDiscoveryInstructions(availableSkills(context));
 const instructions=stableInstructions+'\n'+volatileInstructions;
 return {
  ...prices(profile.model),...profile,tier,instructions,stableInstructions,volatileInstructions,review,
  maxRequestCost:review?(config.designMaxRequestCost??DEFAULT_DESIGN_MAX_REQUEST_COST):(config.maxRequestCost??DEFAULT_MAX_REQUEST_COST),
  monthlyBudget:config.monthlyBudget??process.env.AI_MONTHLY_BUDGET_USD??DEFAULT_MONTHLY_BUDGET,
  maxOutputTokens:OUTPUT_TOKENS[tier],
  promptVersion:prompts.version
 };
}
/** Fixed studio rules for units and the optional user limits. They never change per request and belong to the cached prefix. */
export const planningWorkRules=`# Arbeiten im Studio
- Antwortmaße in der Anzeigeeinheit der Oberfläche nennen. Explizite Einheiten in Nachricht oder Quelle gehen vor; bei uneindeutigen Maßangaben rückfragen. Alle Geometrie- und Command-Werte bleiben Dezimalstrings in mm.
- Eine Auswahl ist der Arbeitskontext („dieser Stein“, „die Zeile“), keine Sperre für andere nötige Bauteile.
- Der Studioschritt gibt den Schwerpunkt vor und sperrt keine ausdrücklich gewünschte Änderung.
- Einschränkungen der Person gelten nur bei Wert true. preserveMeasurements: vorhandene Maßwerte und Maßbezüge unverändert lassen; keine Raum-/Wandknoten verschieben. preserveWording: vorhandene Inschriftzeichen exakt beibehalten. selectionOnly: nur ausgewählte Elemente und deren eigene Maßwerte direkt bearbeiten. Widerspricht der Wunsch einer aktiven Einschränkung, sag das und frage, was gelten soll.`;
export const allowedCommandInstructions=(commands:readonly string[])=>'\n# Erlaubte Commands\n'+(commands.length?commands.join(', ')+'\ninputJson muss zum ausgewählten Fachdialog passen.':'Keine. Hier nur erklären und prüfen, commands bleibt leer.');
function workflowInstructions(context:Record<string,any>){
 const step=planningStepSchema.safeParse(context.workflow?.step),facts=context.planningStage??planningWorkflowFacts(context),stage=facts?'\n# Aktueller Planungsstand\n'+JSON.stringify(facts):'';
 if(context.entityType==='planning'&&step.success)return '# Aktueller Arbeitsschritt: '+(context.workflow.label??step.data)+'\n'+planningStepInstructions(context.designKind,step.data,context.project?.workflow_preset)+'\nDie Oberfläche zeigt Maße in '+(['mm','cm','m'].includes(context.workflow.displayUnit)?context.workflow.displayUnit:'mm')+'.\nEinschränkungen der Person: '+JSON.stringify(context.workflow.guardrails??{})+stage;
 return (context.workflow?.purpose?'# Aktuelle Seite\n'+context.workflow.purpose:'')+stage;
}
const elementKeys=['surfaceFinish','sideFinish','backFinish','edgeProfiles','tileLayout','ceilingSlopes','displayShape','displayColor','previewFinish','glyphPlacements','referenceAssetVersionIds','connectionType','specificationVersionId','ruleVersionId','joinStyle','hingeSide','surfaceType','movementJointElementIds','jointWidthMeasureId','layingDirectionDeg','substrateVersionId','revealDepthMeasureId','miter','face','sourceDocumentId','sourceDocumentVersionId','sourceHash','previewDocumentId','previewDocumentVersionId','previewHash','pageIndex','widthPx','heightPx','sourceKind','calibration','opacity','previewFontKey','previewColor','finishSpecVersionId','roughWidthMeasureId','roughHeightMeasureId','roughThicknessMeasureId','edgeTreatments','machiningFeatureIds','sourceEvidenceVersionIds','recessDepthMeasureId','recessSide','id','kind','label','parentId','phase','locked','transform','point','startNodeId','endNodeId','heightMeasureId','coreThicknessMeasureId','layers','wallId','openingType','offsetAlongWallMeasureId','widthMeasureId','sillHeightMeasureId','openingDirection','boundary','floorId','floorLayers','finishedFloorLevelMeasureId','purpose','thicknessMeasureId','materialSpecVersionId','stockItemId','grainDirectionDeg','productVariantVersionId','assetVersionId','accuracy','surfaceElementId','originUV','rotationDeg','exactText','fontVariantVersionId','fontVariantId','materialArticleReference','renderingBasis','requestedHeightMeasureId','requestedLowercaseHeightMeasureId','requestedMaxWidthMeasureId','lineGapMeasureId','supplyForm','alignment','hostElementId','machiningType','depthMeasureId','minimumWebMeasureId','connectionType','diameterMeasureId','ruleVersionId','start','end','riseMeasureId','runMeasureId','text','category','measureId','mode','refs'];
function compactContour(c:any){if(!c)return undefined;const count=(c.outer?.length??0)+(c.holes??[]).reduce((n:number,h:any[])=>n+h.length,0)+(c.islands??[]).reduce((n:number,p:any)=>n+(p.outer?.length??0)+(p.holes??[]).reduce((s:number,h:any[])=>s+h.length,0),0);return count<=64?c:{edgeCount:count,complexContourOmitted:true,sourceContentHash:c.importProvenance?.sourceContentHash,curveErrorBoundMm:c.importProvenance?.curveErrorBoundMm};}
export function compactContext(input:Record<string,any>,maximumElements=40){
 const limit=Math.max(1,Math.min(40,maximumElements));
 const context=structuredClone(input);
 if(!context.snapshot)return context;
 if(context.entityType==='planning')context.planningStage=planningWorkflowFacts(context);
 const s=context.snapshot,all:any[]=s.elements??[],byId=new Map<string,any>(all.map(e=>[e.id,e]));
 const ordered:any[]=[],seen=new Set<string>();
 const add=(id:string)=>{const element=byId.get(id);if(element&&!seen.has(id)&&ordered.length<limit){seen.add(id);ordered.push(element);}};
 for(const id of context.selectedElementIds??[])add(id);
 // Preserve the selection's host, wall nodes, group and driving dimensions before
 // filling the remaining budget. An inscription alone is not usable context.
 for(let index=0;index<ordered.length;index++){
  const element=ordered[index];
  for(const key of ['parentId','surfaceElementId','hostElementId','wallId','startNodeId','endNodeId'])if(element[key])add(element[key]);
  for(const ref of [...(element.boundary??[]),...(element.refs??[])])add(ref.wallId??ref.elementId);
  for(const dimension of all)if(dimension.kind==='dimension'&&dimension.refs?.some((ref:any)=>ref.elementId===element.id))add(dimension.id);
 }
 for(const element of all)add(element.id);
 const elements=ordered.map(e=>{const fields=Object.fromEntries(elementKeys.filter(key=>e[key]!==undefined).map(key=>[key,e[key]]));for(const key of ['finishedContour','footprint','contour'])if(e[key])fields[key]=compactContour(e[key]);return fields;});
 const constraints=(s.constraints??[]).filter((constraint:any)=>constraint.refs?.every((ref:any)=>seen.has(ref.elementId))).slice(0,100);
 const referenced=new Set<string>();
 function visit(value:any){if(!value||typeof value!=='object')return;for(const[key,item]of Object.entries(value)){if((key==='measureId'||key.endsWith('MeasureId'))&&typeof item==='string')referenced.add(item);else if(item&&typeof item==='object')visit(item);}}
 visit(elements);visit(constraints);
 for(const id of referenced)for(const sourceId of s.measurements?.[id]?.sourceMeasureIds??[])referenced.add(sourceId);
 context.snapshot={revisionId:s.revisionId,kernelVersion:s.kernelVersion,schemaVersion:s.schemaVersion,geometryEngineVersion:s.geometryEngineVersion,kind:s.kind,units:'mm',frames:s.frames,measurements:Object.fromEntries(Object.entries(s.measurements??{}).filter(([id])=>referenced.has(id))),elements,constraints,omittedElementCount:Math.max(0,all.length-elements.length),omittedConstraintCount:Math.max(0,(s.constraints?.length??0)-constraints.length)};
 return context;
}

/** Cost ceiling for a known input size: every input token at the higher of the input and cache-write rates. */
export function tokenCost(profile:{inputCostPerMillion:string;cacheWriteCostPerMillion?:string;outputCostPerMillion:string;maxOutputTokens:number},inputTokenCeiling:number){
 const cost=(inputTokenCeiling*Math.max(Number(profile.inputCostPerMillion),Number(profile.cacheWriteCostPerMillion??profile.inputCostPerMillion))+profile.maxOutputTokens*Number(profile.outputCostPerMillion))/1000000;
 if(!Number.isFinite(cost)||cost<=0)throw new DomainError('AI_PRICE_PROFILE','Für das eingestellte Claude-Modell sind noch keine Preise hinterlegt. Der Superadmin kann sie unter Administration → Integrationen ergänzen. Es wurde kein KI-Aufruf gestartet.',503);
 return{inputTokenCeiling,cost:Math.ceil(cost*1000000)/1000000};
}
export function estimatedTextCost(profile:{inputCostPerMillion:string;cacheWriteCostPerMillion?:string;outputCostPerMillion:string;maxOutputTokens:number;instructions:string},input:unknown,imageCount=0){
 // One token never covers less than one UTF-8 byte; images are bounded by the largest accepted page size.
 const inputTokenCeiling=new TextEncoder().encode(JSON.stringify(input)+profile.instructions).length+8192+imageCount*8000;
 const cost=(inputTokenCeiling*Math.max(Number(profile.inputCostPerMillion),Number(profile.cacheWriteCostPerMillion??profile.inputCostPerMillion))+profile.maxOutputTokens*Number(profile.outputCostPerMillion))/1000000;
 if(!Number.isFinite(cost)||cost<=0)throw new DomainError('AI_PRICE_PROFILE','Für das eingestellte Claude-Modell sind noch keine Preise hinterlegt. Der Superadmin kann sie unter Administration → Integrationen ergänzen. Es wurde kein KI-Aufruf gestartet.',503);return{inputTokenCeiling,cost:Math.ceil(cost*1000000)/1000000};
}

/** Never split JSON, Unicode names, or a contour mid-value for an image prompt. */
export function planningVisualizationContext(input:Record<string,any>,byteLimit=14000){
 for(const count of [40,20,10,5,1]){
  const json=JSON.stringify(compactContext(input,count));
  if(new TextEncoder().encode(json).length<=byteLimit)return json;
 }
 throw new Error('Der Planungskontext ist für dieses Bildprofil zu umfangreich. Bitte eine kleinere Variante für die Visualisierung vorbereiten.');
}
