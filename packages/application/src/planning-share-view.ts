import {designSnapshotSchema,type DesignSnapshot} from '@schubert/contracts';

/**
 * What a visitor of a read-only link receives. Every field is named here, so anything added to the
 * plan later stays internal until someone decides otherwise. Exact manufacturer files, evidence,
 * people, stock and notes never leave; products appear as neutral shapes with their real size.
 */
const kindNames:Record<string,string>={node:'Punkt',wall:'Wand',opening:'Öffnung',room:'Raum',inscription:'Inschrift',group:'Gruppe',surface:'Fläche',machining:'Bearbeitung',slope:'Gefälle',dimension:'Maß'};
const visibleKinds=new Set(['node','wall','opening','room','stone_piece','catalog_object','inscription','group','surface','machining','slope','grave_border']);
const pick=<T extends object>(value:T,...keys:string[])=>Object.fromEntries(keys.filter(key=>(value as any)[key]!==undefined).map(key=>[key,(value as any)[key]]));
const contour=(value:any)=>({outer:value.outer,holes:value.holes,...(value.islands?{islands:value.islands}:{})});
const layers=(list:any[])=>list.map(layer=>({...pick(layer,'id','materialSpecVersionId','thicknessMeasureId','side','surfaceFinish'),productVariantVersionId:null}));
function publicElement(element:any,kept:Set<string>){
 const known=(id:string|null|undefined)=>id&&kept.has(id)?id:null;
 const base={kind:element.kind,id:element.id,label:['stone_piece','catalog_object','grave_border'].includes(element.kind)?element.label:kindNames[element.kind]!,parentId:known(element.parentId),phase:element.phase,locked:true,sourceEvidenceVersionIds:[]};
 switch(element.kind){
  case'node':return{...base,...pick(element,'point')};
  case'wall':return{...base,...pick(element,'startNodeId','endNodeId','heightMeasureId','coreThicknessMeasureId','joinStyle'),layers:layers(element.layers)};
  case'opening':return{...base,...pick(element,'wallId','openingType','offsetAlongWallMeasureId','widthMeasureId','heightMeasureId','sillHeightMeasureId','hingeSide','openingDirection','recessDepthMeasureId','recessSide')};
  case'room':return{...base,...pick(element,'boundary','finishedFloorLevelMeasureId','tileLayout','ceilingSlopes'),roomId:'shared',floorId:'shared',floorLayers:layers(element.floorLayers)};
  case'stone_piece':return{...base,...pick(element,'transform','purpose','thicknessMeasureId','materialSpecVersionId','grainDirectionDeg','surfaceFinish','sideFinish','backFinish','edgeProfiles','slabPlacement'),finishedContour:contour(element.finishedContour),stockItemId:null,edgeTreatments:[],machiningFeatureIds:element.machiningFeatureIds.filter((id:string)=>kept.has(id))};
  case'catalog_object':return{...base,...pick(element,'transform','heightMeasureId','displayShape','displayColor'),footprint:contour(element.footprint),productVariantVersionId:'shared',assetVersionId:null,accuracy:'approximate',connectionElementIds:[],clearanceElementIds:[]};
  case'inscription':return{...base,...pick(element,'surfaceElementId','previewFontKey','previewColor','previewFinish','originUV','rotationDeg','exactText','requestedHeightMeasureId','requestedLowercaseHeightMeasureId','requestedMaxWidthMeasureId','lineGapMeasureId','supplyForm','materialSpecVersionId','alignment'),fontVariantVersionId:'shared',referenceAssetVersionIds:[],renderingBasis:'shop_image_reference',materialArticleReference:null,finishSpecVersionId:null,glyphPlacements:[]};
  case'group':return{...base,...pick(element,'transform')};
  case'surface':return{...base,...pick(element,'transform','surfaceType','layingDirectionDeg','jointWidthMeasureId','tileLayout'),contour:contour(element.contour),layers:layers(element.layers),substrateVersionId:null,movementJointElementIds:[]};
  case'machining':return{...base,...pick(element,'hostElementId','machiningType','depthMeasureId','face','miter'),contour:contour(element.contour),minimumWebMeasureId:null,confirmedFasteningAssetVersionId:null};
  case'slope':return{...base,...pick(element,'hostElementId','start','end','riseMeasureId','runMeasureId'),ruleVersionId:null};
  case'grave_border':return{...base,...pick(element,'transform','widthMeasureId','heightMeasureId','materialSpecVersionId'),contour:contour(element.contour)};
  case'dimension':return{...base,...pick(element,'refs','measureId','mode','offsetMm')};
 }
 return null;
}
export function publicSnapshot(source:DesignSnapshot,dimensions=false):DesignSnapshot{
 const chosen=source.elements.filter(element=>(visibleKinds.has(element.kind)||dimensions&&element.kind==='dimension')&&element.phase!=='demolition');let kept=new Set(chosen.map(element=>element.id)),size=-1;
 // A part whose host is not shown is not shown either.
 while(size!==kept.size){size=kept.size;kept=new Set(chosen.filter((element:any)=>kept.has(element.id)&&[element.hostElementId,element.surfaceElementId,element.wallId,element.startNodeId,element.endNodeId,...(element.refs??[]).map((ref:any)=>ref.elementId)].every(id=>!id||kept.has(id))).map(element=>element.id));}
 const elements=chosen.filter(element=>kept.has(element.id)).map(element=>publicElement(element,kept)).filter(Boolean),needed=new Set([...JSON.stringify(elements).matchAll(/"\w*MeasureId":"([^"]+)"/g)].map(match=>match[1]!));
 const measurements=Object.fromEntries(Object.entries(source.measurements).filter(([id])=>needed.has(id)).map(([id,measure])=>[id,{valueMm:measure.valueMm,semantic:'design_target',reviewStatus:'unreviewed',isEstimated:false,origin:'manual',evidenceVersionId:null,sourceMeasureIds:[],derivedByKernelVersion:null,measurementMethod:null,measuredBy:null,measuredAt:null,tolerancePlusMm:null,toleranceMinusMm:null,confirmedBy:null,confirmedAt:null}]));
 const frames=source.frames.map((frame,index)=>({id:frame.id,parentFrameId:frame.parentFrameId,sourceObjectId:null,transform:frame.transform,datumLabel:'Bezug '+(index+1)}));
 // The picture is fetched through the link itself, by its place in the fixed plan.
 const shown=JSON.stringify(elements),slabs=(source.slabPhotos??[]).map((photo,index)=>({...photo,sourceDocumentVersionId:'slab-'+index})).filter(photo=>shown.includes('"'+photo.materialSpecVersionId+'"'));
 return designSnapshotSchema.parse({schemaVersion:source.schemaVersion,geometryEngineVersion:source.geometryEngineVersion,planningProjectId:'shared',variantId:'shared',revisionId:'shared',parentRevisionId:null,kind:source.kind,unit:source.unit,precisionMm:source.precisionMm,coordinateSystem:source.coordinateSystem,frames,elements,measurements,constraints:[],assetManifest:[],...(slabs.length?{slabPhotos:slabs}:{})});
}
/** Only what is needed to show the stone: name, family and colour. */
export function publicMaterials(records:any[]){
 return records.map(record=>({id:record.id,name:String(record.name??'Naturstein').replace(/\s*·\s*Katalogreferenz$/,''),properties:pick(record.properties??{},'sourceKey','family','color','colour','color_name','surfaceFinish','aliases')as Record<string,unknown>,...(record.properties?.appearance?.color?{appearance:{color:record.properties.appearance.color}}:{})})).map(({appearance,...record}:any)=>appearance?{...record,properties:{...record.properties,appearance}}:record);
}

/** Material versions named anywhere in a plan. */
export const materialIds=(snapshot:unknown):string[]=>[...new Set([...JSON.stringify(snapshot).matchAll(/"materialSpecVersionId":"([0-9a-f-]{36})"/g)].map(match=>match[1]!))];
