import type{DesignSnapshot,InscriptionElement}from'@schubert/contracts';
import {inscriptionPreviewDefaults} from '@schubert/contracts';
import{measureValue,applyMatrix,surfaceMatrix,projectPoint,sampleRing,type DesignView}from'@schubert/geometry';
import{planningFont}from'./planning-fonts.ts';

const loaded=new Map<string,Promise<void>>();
// A CSS FontFace keeps its failed state. An explicit retry creates a fresh face.
export function loadPlanningFont(key?:string,retry=false):Promise<void>{
 const font=planningFont(key);let ready=loaded.get(font.key);
 if(!ready){ready=retry?new FontFace(font.family,`url("${font.path}")`,{style:"normal",weight:"400"}).load().then(face=>{document.fonts.add(face);}):document.fonts.load(`400 100px "${font.family}"`,'Erinnerung Äöß 0123456789').then(()=>{if(!document.fonts.check(`400 100px "${font.family}"`))throw Error('Entwurfsschrift konnte nicht geladen werden.');});loaded.set(font.key,ready);ready.catch(()=>loaded.delete(font.key));}
 return ready;
}
type LetteringBlock={font?:string|null;heightMm:number;gapMm:number;maxMm:number;align:'left'|'center'|'right';rows:string[]};
/** Where the rows of an inscription stand, from its own measures alone. The plan pictures set their letters with it too. */
export function letteringBlock({font:key,heightMm:height,gapMm:gap,maxMm:maxWidth,align,rows:lines}:LetteringBlock,widthAtFontSize?:(text:string,size:number)=>number){
 const font=planningFont(key??undefined),fontSize=Math.max(.01,height)/font.capRatio,advance=Math.max(height,fontSize*(font.capRatio+font.descender))+Math.max(0,gap);
 const widths=lines.map(line=>widthAtFontSize?.(line,fontSize)??Array.from(line).length*fontSize*.56),naturalWidth=Math.max(1,...widths),scale=maxWidth>0?Math.min(1,maxWidth/naturalWidth):1,width=naturalWidth*scale;
 const left=align==='center'?-width/2:align==='right'?-width:0,top=(lines.length-1)*advance+fontSize*font.ascender,bottom=fontSize*font.descender;
 return{font,fontSize,scale,width,left,top,bottom,height:top+bottom,rows:lines.map((text,index)=>({text,baseline:(lines.length-1-index)*advance})),anchor:align==='center'?'middle' as const:align==='right'?'end' as const:'start' as const};
}
/** Visual layout only. Supplier glyph geometry and production dimensions stay separate. */
export function letteringLayout(snapshot:DesignSnapshot,element:InscriptionElement,widthAtFontSize?:(text:string,size:number)=>number){
 const heightMm=Number(measureValue(snapshot,element.requestedHeightMeasureId)??40),gapMm=Number(measureValue(snapshot,element.lineGapMeasureId)??heightMm*.35),maxMm=Number(measureValue(snapshot,element.requestedMaxWidthMeasureId)??0);
 return{...letteringBlock({font:element.previewFontKey,heightMm,gapMm,maxMm,align:element.alignment,rows:element.exactText.split(/\r?\n/)},widthAtFontSize),heightEstimated:measureValue(snapshot,element.requestedHeightMeasureId)===null,color:element.previewColor??inscriptionPreviewDefaults.color};
}
export function letteringProjection(snapshot:DesignSnapshot,element:InscriptionElement,view:DesignView){
 const m=surfaceMatrix(snapshot,element.surfaceElementId),angle=Number(element.rotationDeg)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const p=(x:number,y:number)=>projectPoint(applyMatrix({xMm:String(Number(element.originUV.uMm)+x*c-y*s),yMm:String(Number(element.originUV.vMm)+x*s+y*c),zMm:'0'},m),view);
 // Points are rounded to 0.01 mm, so a long basis keeps small angles and true scale.
 const basis=1000,o=p(0,0),x=p(basis,0),y=p(0,basis),a=(Number(x.xMm)-Number(o.xMm))/basis,b=-(Number(x.yMm)-Number(o.yMm))/basis,c2=-(Number(y.xMm)-Number(o.xMm))/basis,d=(Number(y.yMm)-Number(o.yMm))/basis;
 return Math.abs(a*d-b*c2)<.001?null:`matrix(${a} ${b} ${c2} ${d} ${o.xMm} ${-Number(o.yMm)})`;
}
export function inscriptionCenter(snapshot:DesignSnapshot,element:InscriptionElement){
 const host=snapshot.elements.find(e=>e.id===element.surfaceElementId),contour=host?.kind==='stone_piece'?host.finishedContour:host?.kind==='surface'?host.contour:null;if(!contour)throw Error('Eine Stein- oder Beschriftungsfläche auswählen.');
 const points=sampleRing(contour.outer),xs=points.map(p=>Number(p.xMm)),ys=points.map(p=>Number(p.yMm));
 const layout=letteringLayout(snapshot,element),centerX=(Math.min(...xs)+Math.max(...xs))/2,centerY=(Math.min(...ys)+Math.max(...ys))/2;
 return{uMm:String(Math.round(centerX*100)/100),vMm:String(Math.round((centerY-(layout.top-layout.bottom)/2)*100)/100)};
}
export type InscriptionPreset='top'|'upper_third'|'center';
export const inscriptionPresets:Array<[InscriptionPreset,string]>=[['top','Oben'],['upper_third','Oberes Drittel'],['center','Mitte']];
/**
 * Origin for a named placement. u is the horizontal text centre measured from the
 * left edge of the stone, v the baseline of the last line measured from its bottom.
 * „Oben“ keeps a margin of 8 % of the height (at least 40 mm) above the first line,
 * „Oberes Drittel“ centres the text block on two thirds of the height.
 */
export function inscriptionPlacement(snapshot:DesignSnapshot,element:InscriptionElement,preset:InscriptionPreset){
 if(preset==='center')return inscriptionCenter(snapshot,element);
 const host=snapshot.elements.find(e=>e.id===element.surfaceElementId),contour=host?.kind==='stone_piece'?host.finishedContour:host?.kind==='surface'?host.contour:null;if(!contour)throw Error('Eine Stein- oder Beschriftungsfläche auswählen.');
 const points=sampleRing(contour.outer),xs=points.map(p=>Number(p.xMm)),ys=points.map(p=>Number(p.yMm)),minY=Math.min(...ys),maxY=Math.max(...ys),height=maxY-minY;
 const layout=letteringLayout(snapshot,element),centerX=(Math.min(...xs)+Math.max(...xs))/2;
 const v=preset==='top'?maxY-Math.max(40,height*.08)-layout.top:minY+height*2/3-(layout.top-layout.bottom)/2;
 return{uMm:String(Math.round(centerX*100)/100),vMm:String(Math.round(v*100)/100)};
}
