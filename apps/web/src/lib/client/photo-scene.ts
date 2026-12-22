import {detectObjectShape,objectShape,type DesignSnapshot,type PhotoRequest} from '@schubert/contracts';

const stoneWords={floor:'Bodenplatte',wall:'Wandplatte',sill:'Fensterbank',step:'Stufe',countertop:'Arbeitsplatte oder Waschtischplatte',memorial:'Grabstein',base:'Sockel',other:'Steinteil'} as const;
/**
 * Describes a plan for the photo request in trade words. Labels, inscriptions and customer data stay
 * here: a label such as "Grabstein Familie …" would otherwise leave the house with the request.
 */
export function photoScene(snapshot:DesignSnapshot,sizeM:{x:number;y:number;z:number},materials:{id?:string;name?:string}[]=[]):PhotoRequest['scene']{
 const parts=new Map<string,number>(),add=(what:string)=>parts.set(what,(parts.get(what)??0)+1);
 for(const element of snapshot.elements){if(element.phase==='demolition')continue;
  if(element.kind==='stone_piece')add(stoneWords[element.purpose]);
  else if(element.kind==='catalog_object')add((objectShape(element.displayShape)??detectObjectShape(element.label)).label);
  else if(element.kind==='inscription')add('Inschrift');else if(element.kind==='grave_border')add('Grabeinfassung');else if(element.kind==='surface')add('Belagsfläche');else if(element.kind==='opening')add('Tür oder Fenster');}
 const used=new Set(JSON.stringify(snapshot.elements).match(/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/gi)??[]);
 const cm=(value:number)=>Math.min(5000,Math.max(1,Math.round(value*100)||1));
 return{kind:snapshot.kind==='memorial'?'memorial':'room_plan',widthCm:cm(sizeM.x),depthCm:cm(sizeM.z),heightCm:cm(sizeM.y),parts:[...parts].slice(0,30).map(([what,count])=>({what:what.slice(0,60),count:Math.min(500,count)})),
  stones:[...new Set(materials.filter(item=>item.id&&used.has(item.id)&&item.name).map(item=>item.name!.slice(0,80)))].slice(0,8)};
}
