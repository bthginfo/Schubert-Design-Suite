import type {Contour,DesignElement,DesignSnapshot,PlanningPreset} from '@schubert/contracts';
import {contourBounds,createDesign,lShapedRoomAxisPoints,localPlanCard,memorialContour,memorialShapes,rectangleContour,rectangularRoomAxisPoints,roomContour,targetMeasure,type MemorialShape,type PlanCard} from '@schubert/geometry';
import {usualCornerRooms,usualMemorials,usualPieces,usualRooms,type UsualSize} from './usual-sizes.ts';

/**
 * What a new plan can start with. The choice only decides which part is created and how it is drawn on the start
 * sheet; its measures always come from the person. As long as one is missing the sheet shows usual proportions.
 */
export type StartKind='stone'|'room'|'corner_room'|'piece';
export type StartChoice={key:string;label:string;note?:string;picture:string;kind:StartKind;preset?:PlanningPreset;shape?:MemorialShape;/** Name of the new part, where it differs from the usual one. */part?:string;usual:[number,number];sizes:UsualSize[]};
export type StartMeasures={width:string;height:string;depth:string;thickness:string;sill:string;notchWidth:string;notchDepth:string};
/** Handed to the first dialog of the new plan. `complete` places the part without a further question. */
export type StartValues=Partial<StartMeasures>&{shape?:MemorialShape;roomShape?:'rectangle'|'l';label?:string;complete:boolean};

const picture=(key:string)=>`/planning-materials/start/${key.replaceAll('_','-')}.webp`;
const proportions:Partial<Record<MemorialShape,[number,number]>>={oval:[600,900],circle:[700,700],heart:[760,700],book:[800,600]};
export const memorialChoices:StartChoice[]=memorialShapes.map(({id,label})=>({key:id,label,picture:picture(id),kind:'stone',shape:id,usual:proportions[id]??[600,900],
 sizes:id==='circle'?[600,700,800].map(size=>({name:`Ø ${size/10} × 14 cm`,width:String(size),height:String(size),thickness:'140'})):id==='heart'?[[600,550,120],[760,700,140]].map(([w,h,t])=>({name:`${w!/10} × ${h!/10} × ${t!/10} cm`,width:String(w),height:String(h),thickness:String(t)})):id==='book'?[[600,450,120],[800,600,140]].map(([w,h,t])=>({name:`${w!/10} × ${h!/10} × ${t!/10} cm`,width:String(w),height:String(h),thickness:String(t)})):usualMemorials}));
export const roomChoices:StartChoice[]=[
 {key:'bath',label:'Bad oder Raum',note:'Vier Wände, eigene Maße',picture:picture('bath'),kind:'room',preset:'room_bath',usual:[3000,2400],sizes:usualRooms},
 {key:'room',label:'Raum mit Ecke',picture:picture('room'),kind:'corner_room',preset:'room_bath',usual:[4000,3000],sizes:usualCornerRooms},
 {key:'worktop',label:'Arbeitsplatte',picture:picture('worktop'),kind:'piece',preset:'stone_countertop',usual:[2400,600],sizes:usualPieces.countertop!.slice(0,1)},
 {key:'washstand',label:'Waschtisch',picture:picture('washstand'),kind:'piece',preset:'stone_countertop',part:'Waschtisch',usual:[1200,500],sizes:usualPieces.countertop!.slice(1)},
 {key:'sill',label:'Fensterbank',picture:picture('sill'),kind:'piece',preset:'stone_sill',usual:[1010,200],sizes:usualPieces.sill!},
];
export const emptyMeasures=():StartMeasures=>({width:'',height:'',depth:'',thickness:'',sill:'',notchWidth:'',notchDepth:''});

const number=(value:string)=>{const v=Number(value);return value.trim()&&Number.isFinite(v)&&v>0?v:null;};
/** Two measures decide: width and height of a stone, width and depth of a room, length and depth of a plate. */
export const secondMeasure=(choice:StartChoice)=>choice.kind==='room'||choice.kind==='corner_room'?'depth' as const:'height' as const;
const tens=(value:number)=>String(Math.max(10,Math.round(value/10)*10));
/**
 * What the grey figures in empty fields suggest: a usual size, and beside a typed measure the one that keeps its
 * proportions. The sheet draws exactly these. They only count once the person takes them over.
 */
export function proposedMeasures(choice:StartChoice,m:StartMeasures):StartMeasures{
 const second=secondMeasure(choice),[usualW,usualH]=choice.usual,w=number(m.width),h=choice.key==='circle'?w:number(m[second]);
 const width=w??(h?Number(tens(h*usualW/usualH)):usualW),other=h??(w?Number(tens(w*usualH/usualW)):usualH);
 const size=choice.sizes.find(item=>Number(item.width)===usualW&&Number(second==='depth'?item.depth:item.height)===usualH)??choice.sizes[0];
 return{...emptyMeasures(),width:String(width),...(second==='depth'?{depth:String(other),height:size?.height??'2500'}:{height:String(other)}),thickness:size?.thickness??'',sill:size?.sill??'',...(choice.kind==='corner_room'?{notchWidth:tens(width*.375),notchDepth:tens(other*.4)}:{})};
}
/** Fills only what is still empty. */
export const withProposal=(choice:StartChoice,m:StartMeasures):StartMeasures=>{const proposal=proposedMeasures(choice,m);return Object.fromEntries(Object.entries(m).map(([key,value])=>[key,value.trim()?value:proposal[key as keyof StartMeasures]])) as StartMeasures;};
export function startValues(choice:StartChoice,m:StartMeasures):StartValues{
 const second=choice.key==='circle'?m.width:m[secondMeasure(choice)],room=choice.kind==='room'||choice.kind==='corner_room';
 const complete=!!number(m.width)&&!!number(second)&&(!room||!!number(m.height)&&!!number(m.thickness))&&(choice.kind!=='corner_room'||!!number(m.notchWidth)&&!!number(m.notchDepth));
 return{...m,...(choice.key==='circle'?{height:m.width}:{}),...(choice.shape?{shape:choice.shape}:{}),...(room?{roomShape:choice.kind==='corner_room'?'l' as const:'rectangle' as const}:{}),...(choice.part?{label:choice.part}:{}),complete};
}

/** Room for the picture, its measures and their labels, in millimetres with y pointing down. */
export type StartPicture={card:PlanCard;frame:{x:number;y:number;w:number;h:number};/** Measured body. */x0:number;x1:number;y0:number;y1:number;/** Outer edge towards the measures: walls stand outside the clear size. */outside:number;/** Folding rule beside a memorial: position and height. */rule:{x:number;height:number}|null};
export const SHEET_RATIO=8/7;
const ids={planningProjectId:'start',variantId:'start',revisionId:'start'};

export function startPicture(choice:StartChoice,measures:StartMeasures):StartPicture|null{
 // One measure alone keeps the usual proportions, so the picture never jumps to a distorted shape.
 const m=withProposal(choice,measures),width=number(m.width),height=number(choice.key==='circle'?m.width:m[secondMeasure(choice)]);
 if(!width||!height)return null;
 const snapshot=createDesign(choice.kind==='stone'?'memorial':'room_plan',ids),base={parentId:snapshot.frames[0]!.id,phase:'planned' as const,locked:false,sourceEvidenceVersionIds:[]},s=(value:number)=>String(Math.round(value*100)/100);
 const elements:DesignElement[]=[],measurements:DesignSnapshot['measurements']={};
 const measure=(id:string,value:number)=>{measurements[id]=targetMeasure(s(value));return id;};
 try{
  if(choice.kind==='stone'||choice.kind==='piece'){
   const thickness=number(m.thickness)??(choice.kind==='stone'?160:30),stone=choice.kind==='stone';
   const contour:Contour=stone?memorialContour(choice.shape!,s(width),s(height)):rectangleContour(s(width),s(height));
   elements.push({...base,id:'part',label:'Bauteil',kind:'stone_piece',transform:{position:{xMm:stone?s(-width/2):'0',yMm:'0',zMm:stone?'0':'900'},rotationDeg:{x:stone?'90':'0',y:'0',z:'0'}},purpose:stone?'memorial':choice.preset==='stone_sill'?'sill':'countertop',finishedContour:contour,thicknessMeasureId:measure('t',thickness),materialSpecVersionId:'unassigned:material',stockItemId:null,grainDirectionDeg:null,edgeTreatments:[],machiningFeatureIds:[]});
   const card=localPlanCard({...snapshot,elements,measurements},[]);if(!card)return null;
   if(!stone){
    // A free plate lies on the sheet: it throws only a short shadow.
    for(const part of card.parts)if(part.as==='stone')delete part.shadow;
    const W=Math.max(1500,width/.56,height*SHEET_RATIO/.5),H=W/SHEET_RATIO;return{card:{...card,shadow:'',contact:''},frame:{x:width/2-W*.55,y:-height/2-H*.44,w:W,h:H},x0:0,x1:width,y0:-height,y1:0,outside:0,rule:null};
   }
   const depth=thickness*.3,rule=Math.ceil((height+20)/200)*200,H=Math.max(1250,(Math.max(rule,height+thickness*.17)+75)/.8,width/.44/SHEET_RATIO),W=H*SHEET_RATIO;
   return{card,frame:{x:-W*.5,y:-H*.8,w:W,h:H},x0:-width/2,x1:width/2,y0:-height,y1:0,outside:0,rule:{x:width/2+depth+W*.055,height:rule}};
  }
  const core=number(m.thickness)??115,l=choice.kind==='corner_room',nw=number(m.notchWidth)??width*.375,nd=number(m.notchDepth)??height*.4,zero={xMm:'0',yMm:'0',zMm:'0'};
  const points=l?lShapedRoomAxisPoints(s(width),s(height),{widthMm:s(Math.min(nw,width*.85)),depthMm:s(Math.min(nd,height*.85)),corner:'top_right'},s(core),zero,'clear'):rectangularRoomAxisPoints(s(width),s(height),s(core),zero,'clear');
  points.forEach((point,i)=>elements.push({...base,id:`n${i}`,label:'Ecke',kind:'node',point}));
  measure('h',2500);measure('c',core);
  points.forEach((_,i)=>elements.push({...base,id:`w${i}`,label:'Wand',kind:'wall',startNodeId:`n${i}`,endNodeId:`n${(i+1)%points.length}`,heightMeasureId:'h',coreThicknessMeasureId:'c',layers:[],joinStyle:'miter'}));
  elements.push({...base,id:'room',label:'Raum',kind:'room',roomId:'start',floorId:'start',boundary:points.map((_,i)=>({wallId:`w${i}`,side:'left' as const})),floorLayers:[],finishedFloorLevelMeasureId:measure('f',0)});
  const whole={...snapshot,elements,measurements},card=localPlanCard(whole,[]),clear=roomContour(whole,'room');if(!card||!clear)return null;
  const b=contourBounds(clear),x0=Number(b.minX),x1=Number(b.maxX),y0=-Number(b.maxY),y1=-Number(b.minY),W=Math.max(2400,(x1-x0+core*2)/.55,(y1-y0+core*2)*SHEET_RATIO/.66),H=W/SHEET_RATIO;
  return{card,frame:{x:(x0+x1)/2-W*.6,y:(y0+y1)/2-H*.43,w:W,h:H},x0,x1,y0,y1,outside:core,rule:null};
 }catch{return null;}
}
/** Measures that look like centimetres in a millimetre field. */
export function looksLikeCentimetres(choice:StartChoice,m:StartMeasures):boolean{
 const values=[m.width,m[secondMeasure(choice)]].map(number).filter((v):v is number=>v!==null);if(!values.length)return false;
 return choice.kind==='room'||choice.kind==='corner_room'?values.every(v=>v<700):choice.kind==='stone'?values.every(v=>v<200):Math.max(...values)<400;
}
