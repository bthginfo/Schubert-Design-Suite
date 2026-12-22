import {randomUUID} from 'node:crypto';
import {edgeProfile,edgeProfiles,layingPatterns,objectShape,objectShapes,surfaceFinishes,type DesignOperation,type DesignSnapshot} from '@schubert/contracts';
import {assemblies,assemblyPlace,buildAssembly,contourEdges,edgeSide,measureValue,mm,rectangleContour,targetMeasure,type AssemblyKind} from '@schubert/geometry';
import {requireRule} from '@schubert/domain';

/**
 * Short forms for proposals: a whole assembly, edge profiles by side, a covering or a neutral object.
 * They only expand into ordinary draft operations; every measure stays an unchecked design target.
 */
export const shorthandTypes=['add_assembly','set_edges','set_covering','add_object'] as const;
export type ShorthandResult={operations:DesignOperation[];id?:string};
const sides:Record<string,string>={bottom:'unten',front:'unten',top:'oben',back:'oben',left:'links',right:'rechts',arc:'Bogen'};
const length=(value:unknown,label:string,fallback?:number)=>{const number=value===undefined||value===null?fallback:Number(value);requireRule(number!==undefined&&Number.isFinite(number)&&number>0,'AI_EDIT_FIELDS',`${label}: Es fehlt ein Maß größer als 0.`);return mm(number!);};
const draft=(value:string|null)=>({...targetMeasure(value),origin:'ai' as const});
const chosenFinish=(value:unknown)=>{if(value===undefined||value===null)return null;requireRule(surfaceFinishes.some(item=>item.key===value),'AI_EDIT_FIELDS','Diese Oberfläche ist nicht bekannt.');return value as string;};

export function expandShorthand(snapshot:DesignSnapshot,raw:any,selected:string[]=[]):ShorthandResult{
 if(raw.type==='add_assembly'){
  const definition=assemblies.find(item=>item.key===raw.assembly);requireRule(definition&&(definition.context==='both'||definition.context===snapshot.kind),'AI_EDIT_FIELDS','Diese Baugruppe gibt es für diese Planung nicht.');
  const values=Object.fromEntries(Object.entries(raw.values??{}).map(([key,value])=>[key,String(value)]));
  for(const [key,value]of Object.entries(values)){const field=definition!.fields.find(item=>item.key===key);requireRule(field&&(!field.options||field.options.some(option=>option[0]===value)),'AI_EDIT_FIELDS',`Die Baugruppe „${definition!.label}“ kennt eine der Angaben nicht.`);}
  requireRule(!raw.edge||edgeProfile(raw.edge),'AI_EDIT_FIELDS','Dieses Kantenprofil ist nicht bekannt.');
  const host=raw.hostId??selected.find(id=>snapshot.elements.some(item=>item.id===id&&(definition!.key==='window_sill'?item.kind==='opening':definition!.key==='skirting'&&item.kind==='room')))??null;
  const opening=snapshot.elements.find(item=>item.id===host);if(definition!.key==='window_sill'&&opening?.kind==='opening'&&!values.width){const width=measureValue(snapshot,opening.widthMeasureId);if(width)values.width=width;}
  const field=(key:string)=>Number(values[key]??definition!.fields.find(item=>item.key===key)?.value??0),place=raw.position?{position:raw.position,rotationDeg:String(raw.rotationDeg??'0')}:assemblyPlace(snapshot,{width:field('width'),depth:field('depth')},definition!.key==='worktop'),id=randomUUID();
  let built;try{built=buildAssembly(snapshot,{kind:definition!.key as AssemblyKind,id,label:raw.label,values,materialId:raw.materialSpecVersionId??null,surfaceFinish:chosenFinish(raw.surfaceFinish),edge:raw.edge??null,edgeMm:raw.edgeMm===undefined?definition!.edgeMm:String(raw.edgeMm),position:place.position,rotationDeg:place.rotationDeg,hostId:host});}
  catch(cause){requireRule(false,'AI_EDIT_FIELDS',cause instanceof Error?cause.message:'Die Maße der Baugruppe prüfen.');throw cause;}
  return{id,operations:built.operations.map(operation=>'measurements' in operation&&operation.measurements?{...operation,measurements:Object.fromEntries(Object.entries(operation.measurements).map(([key,measure])=>[key,{...measure,origin:'ai' as const}]))}:operation)};
 }
 if(raw.type==='set_edges'){
  const stone=snapshot.elements.find(item=>item.id===raw.elementId),profile=edgeProfile(raw.profile);requireRule(stone?.kind==='stone_piece','AI_EDIT_ELEMENT','Kanten gehören zu einem Natursteinbauteil.');requireRule(profile,'AI_EDIT_FIELDS','Dieses Kantenprofil ist nicht bekannt.');if(stone?.kind!=='stone_piece')throw Error('unreachable');
  const wanted=raw.sides===undefined||raw.sides==='all'?null:([] as string[]).concat(raw.sides).map(side=>sides[side]??side),indexes=contourEdges(stone.finishedContour).map((_,index)=>index).filter(index=>index<stone.finishedContour.outer.length&&(!wanted||wanted.includes(edgeSide(stone.finishedContour,index))||wanted.includes('oben')&&edgeSide(stone.finishedContour,index)==='Bogen'));
  requireRule(indexes.length,'AI_EDIT_FIELDS','An dieser Seite hat der Stein keine passende Kante.');const sizeMm=profile!.sized?length(raw.sizeMm,'Kantenprofil',Number(profile!.defaultMm)):'0';
  return{operations:[{type:'set_stone_spec',elementId:stone.id,edgeProfiles:[...(stone.edgeProfiles??[]).filter(use=>!indexes.includes(use.edgeIndex)),...indexes.map(edgeIndex=>({edgeIndex,profile:profile!.key as any,sizeMm,...(raw.bothSides?{bothSides:true}:{})}))].sort((a,b)=>a.edgeIndex-b.edgeIndex)}]};
 }
 if(raw.type==='set_covering'){
  const host=snapshot.elements.find(item=>item.id===raw.elementId);requireRule(host?.kind==='room'||host?.kind==='surface','AI_EDIT_ELEMENT','Ein Verlegemuster gehört zu einem Raum oder einer Belagsfläche.');if(host?.kind!=='room'&&host?.kind!=='surface')throw Error('unreachable');
  const known=host.tileLayout,pattern=raw.pattern??known?.pattern??'half_bond';requireRule(layingPatterns.some(item=>item.key===pattern),'AI_EDIT_FIELDS','Dieses Verlegemuster ist nicht bekannt.');
  const layers=structuredClone(host.kind==='room'?host.floorLayers:host.layers),before:DesignOperation[]=[],finish=chosenFinish(raw.surfaceFinish);let top=host.kind==='room'?layers[0]:layers.filter(layer=>layer.side==='top').at(-1);
  if(!top&&(raw.materialSpecVersionId||raw.thicknessMm||finish)){const id=randomUUID();top={id,materialSpecVersionId:'unassigned:material',productVariantVersionId:null,thicknessMeasureId:id+':thickness',side:host.kind==='room'?'bottom':'top'};if(host.kind==='room')layers.unshift(top);else layers.push(top);before.push({type:'set_design_target',measureId:top.thicknessMeasureId,valueMm:raw.thicknessMm?length(raw.thicknessMm,'Stärke'):null,confirm:false,origin:'ai'});}
  else if(top&&raw.thicknessMm)before.push({type:'set_design_target',measureId:top.thicknessMeasureId,valueMm:length(raw.thicknessMm,'Stärke'),confirm:false,origin:'ai'});
  if(top&&raw.materialSpecVersionId)top.materialSpecVersionId=raw.materialSpecVersionId;if(top&&finish)top.surfaceFinish=finish as any;
  const tileLayout={...known,pattern,lengthMm:length(raw.lengthMm,'Plattenlänge',Number(known?.lengthMm??600)),widthMm:length(raw.widthMm,'Plattenbreite',Number(known?.widthMm??300)),jointMm:mm(Number(raw.jointMm??known?.jointMm??3)),rotationDeg:String(raw.rotationDeg??known?.rotationDeg??'0')};
  return{operations:[...before,host.kind==='room'?{type:'set_room_spec',elementId:host.id,tileLayout,floorLayers:layers}:{type:'set_surface_spec',elementId:host.id,tileLayout,layers}]};
 }
 const shape=objectShape(raw.shape);requireRule(shape,'AI_EDIT_FIELDS','Diese Ausstattung ist nicht bekannt.');
 const [w,d,h]=shape!.sizeMm,width=length(raw.widthMm,'Breite',w),depth=length(raw.depthMm,'Tiefe',d),height=length(raw.heightMm,'Höhe',h),id=randomUUID(),place=raw.position?{position:raw.position,rotationDeg:String(raw.rotationDeg??'0')}:assemblyPlace(snapshot,{width:Number(width),depth:Number(depth)},['cabinet','radiator','wc','bidet'].includes(shape!.key));
 return{id,operations:[{type:'add_element',measurements:{[id+':height']:draft(height)},element:{id,label:String(raw.label??shape!.label).slice(0,200),parentId:snapshot.frames[0]!.id,phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'catalog_object',transform:{position:place.position,rotationDeg:{x:'0',y:'0',z:place.rotationDeg}},productVariantVersionId:'unassigned:'+id,assetVersionId:null,accuracy:'approximate',footprint:rectangleContour(width,depth),heightMeasureId:id+':height',connectionElementIds:[],clearanceElementIds:[],displayShape:shape!.key as any}}]};
}

const choices=(items:readonly{key:string;label:string}[])=>items.map(item=>`${item.key} (${item.label})`).join(', ');
export const shorthandInstructions=`## Kurzformen (der Server ergänzt Geometrie, Maße und Lage)
- Ganze Baugruppe: {type:"add_assembly",id?:"new:treppe",assembly,values?,label?,materialSpecVersionId?,surfaceFinish?,edge?,edgeMm?,hostId?,position?,rotationDeg?}. Nur gewünschte Werte angeben, der Rest sind übliche Vorgaben; nenne in der Antwort die Vorgaben, die die Person prüfen sollte. Ohne position sucht der Server einen freien Platz. hostId ist das Fenster der Fensterbank oder der Raum der Sockelleisten. Baugruppen und values:
${assemblies.map(item=>`  ${item.key} (${item.label}, ${item.context==='both'?'Raum und Grab':item.context==='memorial'?'nur Grab':'nur Raum'}): ${item.fields.map(field=>`${field.key} = ${field.label}${field.options?' ['+field.options.map(option=>option[0]).join('|')+']':''}, Vorgabe ${field.value}`).join('; ')}`).join('\n')}
- Kantenprofil: {type:"set_edges",elementId,profile,sizeMm?,sides?:"all" oder ["bottom","top","left","right"],bothSides?}. Lage wie in der Ansicht des Steins; bei liegenden Platten ist bottom die Vorderkante. Profile: ${choices(edgeProfiles)}.
- Oberfläche: set_stone_spec mit surfaceFinish (Ansicht), sideFinish (Seiten), backFinish (Rückseite): ${choices(surfaceFinishes)}. Passt eine Bearbeitung üblicherweise nicht zum Gestein, zum Beispiel geflammter Marmor, sag das kurz.
- Belag mit Muster: {type:"set_covering",elementId (Raum oder Belagsfläche),pattern?,lengthMm?,widthMm?,jointMm?,rotationDeg?,materialSpecVersionId?,thicknessMm?,surfaceFinish?}. Muster: ${choices(layingPatterns)}.
- Ausstattung als neutrale Form: {type:"add_object",shape,label?,widthMm?,depthMm?,heightMm?,position?,rotationDeg?}. Formen: ${choices(objectShapes.filter(item=>item.key!=='envelope'))}. Sie zeigt nie ein bestimmtes Herstellermodell; Aussehen ändern mit set_object_display.
- Schriftausführung: set_inscription_layout mit previewFinish metal, paint, gold_leaf oder natural.
- Plattenfotos (slabPhotos, slabPlacement) legt nur die Person im Dialog „Echte Platte“ fest; nicht selbst setzen.`;
