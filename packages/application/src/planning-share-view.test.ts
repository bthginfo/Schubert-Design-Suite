import {expect,it} from 'vitest';
import {createDesign,rectangleContour} from '@schubert/geometry';
import {publicMaterials,publicSnapshot} from './planning-share-view.js';

const zero={x:'0',y:'0',z:'0'},at={position:{xMm:'0',yMm:'0',zMm:'0'},rotationDeg:zero};
const measure=(valueMm:string)=>({valueMm,semantic:'design_target' as const,reviewStatus:'confirmed' as const,isEstimated:false,origin:'manual' as const,evidenceVersionId:'SECRET-evidence',sourceMeasureIds:['SECRET-source'],derivedByKernelVersion:null,measurementMethod:'SECRET-method',measuredBy:'SECRET-person',measuredAt:'2026-01-01T00:00:00Z',tolerancePlusMm:'1',toleranceMinusMm:'1',confirmedBy:'SECRET-person',confirmedAt:'2026-01-01T00:00:00Z'});
function memorial(){
 const base=createDesign('memorial',{planningProjectId:'SECRET-project',variantId:'SECRET-variant',revisionId:'SECRET-revision'});
 const common={parentId:null,phase:'planned' as const,locked:false,sourceEvidenceVersionIds:['SECRET-evidence']};
 return{...base,measurements:{t:measure('140'),h:measure('45'),g:measure('20'),unused:measure('999')},assetManifest:[{assetVersionId:'SECRET-asset',contentHash:'SECRET-hash',purpose:'mesh' as const,rightsVerified:true,geometryVerified:true}],elements:[
  {...common,kind:'stone_piece' as const,id:'stone',label:'Stele',transform:at,purpose:'memorial' as const,finishedContour:rectangleContour('600','900'),thicknessMeasureId:'t',materialSpecVersionId:'11111111-1111-4111-8111-111111111111',stockItemId:'SECRET-stock',grainDirectionDeg:null,edgeTreatments:[],machiningFeatureIds:[],finishSpecVersionId:'SECRET-finish',surfaceFinish:'polished' as const},
  {...common,kind:'inscription' as const,id:'text',label:'SECRET-label',surfaceElementId:'stone',originUV:{uMm:'300',vMm:'500'},rotationDeg:'0',exactText:'Anna Beispiel',fontVariantVersionId:'SECRET-font',referenceAssetVersionIds:['SECRET-asset'],renderingBasis:'shop_image_reference' as const,requestedHeightMeasureId:'h',requestedLowercaseHeightMeasureId:null,requestedMaxWidthMeasureId:null,lineGapMeasureId:'g',supplyForm:'individual_letters' as const,materialSpecVersionId:null,materialArticleReference:'SECRET-article',finishSpecVersionId:'SECRET-finish',alignment:'center' as const,glyphPlacements:[]},
  {...common,kind:'technical_note' as const,id:'note',label:'Notiz',point:at.position,text:'SECRET-note',category:'information' as const,ruleVersionId:null},
  {...common,kind:'stone_piece' as const,id:'old',phase:'demolition' as const,label:'SECRET-old',transform:at,purpose:'memorial' as const,finishedContour:rectangleContour('600','900'),thicknessMeasureId:'t',materialSpecVersionId:'x',stockItemId:null,grainDirectionDeg:null,edgeTreatments:[],machiningFeatureIds:[]},
  {...common,kind:'machining' as const,id:'hole',label:'Bohrung',hostElementId:'old',machiningType:'borehole' as const,contour:rectangleContour('10','10'),depthMeasureId:null,minimumWebMeasureId:null,confirmedFasteningAssetVersionId:null},
 ]} as any;
}
it('hands visitors the visible design without evidence, people, stock or notes',()=>{
 const shared=publicSnapshot(memorial());expect(JSON.stringify(shared)).not.toContain('SECRET');
 expect(shared.elements.map(element=>element.id)).toEqual(['stone','text']);expect(shared.elements[1]).toMatchObject({exactText:'Anna Beispiel',label:'Inschrift'});
 expect(Object.keys(shared.measurements).sort()).toEqual(['g','h','t']);expect(shared.measurements.t!.valueMm).toBe('140');
});
it('keeps a room complete enough to be drawn',()=>{
 const base=createDesign('room_plan',{planningProjectId:'p',variantId:'v',revisionId:'r'}),common={label:'x',parentId:null,phase:'existing' as const,locked:false,sourceEvidenceVersionIds:[]},corners=[['0','0'],['3000','0'],['3000','2400'],['0','2400']];
 const room={...base,measurements:{h:measure('2500'),w:measure('115'),z:measure('0')},elements:[...corners.map(([xMm,yMm],i)=>({...common,kind:'node',id:'n'+i,point:{xMm,yMm,zMm:'0'}})),...corners.map((_,i)=>({...common,kind:'wall',id:'w'+i,startNodeId:'n'+i,endNodeId:'n'+(i+1)%4,heightMeasureId:'h',coreThicknessMeasureId:'w',layers:[]})),{...common,kind:'room',id:'room',roomId:'SECRET-room',floorId:'SECRET-floor',boundary:corners.map((_,i)=>({wallId:'w'+i,side:'left'})),floorLayers:[],finishedFloorLevelMeasureId:'z'}]} as any,shared=publicSnapshot(room);
 expect(shared.elements.map(element=>element.kind)).toEqual(room.elements.map((element:any)=>element.kind));expect(JSON.stringify(shared)).not.toContain('SECRET');
});
it('shows a sloped ceiling to visitors as planned',()=>{
 const base=createDesign('room_plan',{planningProjectId:'p',variantId:'v',revisionId:'r'}),common={label:'x',parentId:null,phase:'planned' as const,locked:false,sourceEvidenceVersionIds:[]},corners=[['0','0'],['3000','0'],['3000','2400'],['0','2400']],ceilingSlopes=[{wallId:'w0',kneeHeightMm:'1000',pitchDeg:'45'}];
 const room={...base,measurements:{h:measure('2500'),w:measure('115'),z:measure('0')},elements:[...corners.map(([xMm,yMm],i)=>({...common,kind:'node',id:'n'+i,point:{xMm,yMm,zMm:'0'}})),...corners.map((_,i)=>({...common,kind:'wall',id:'w'+i,startNodeId:'n'+i,endNodeId:'n'+(i+1)%4,heightMeasureId:'h',coreThicknessMeasureId:'w',layers:[],joinStyle:'miter'})),{...common,kind:'room',id:'room',roomId:'SECRET',floorId:'SECRET',boundary:corners.map((_,i)=>({wallId:'w'+i,side:'left'})),floorLayers:[],finishedFloorLevelMeasureId:'z',ceilingSlopes}]} as any;
 const shared=publicSnapshot(room);expect(shared.elements.find(element=>element.kind==='room')).toMatchObject({ceilingSlopes});expect(JSON.stringify(shared)).not.toContain('SECRET');
});
it('reduces materials to their appearance',()=>{expect(JSON.stringify(publicMaterials([{id:'1',name:'Impala · Katalogreferenz',supplier_id:'SECRET',purchase_price:'SECRET',properties:{sourceKey:'impala',family:'granit',notes:'SECRET',cost:'SECRET',appearance:{color:'#333333',source:'SECRET'}}}]))).toBe('[{"id":"1","name":"Impala","properties":{"sourceKey":"impala","family":"granit","appearance":{"color":"#333333"}}}]');});
