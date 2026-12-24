import {rampAverage,resolveStoneLook,surfaceFinish,surfaceFinishSchema,assumedFinish,type SurfaceFinishKey} from '@schubert/contracts';
import library from './library.json' with {type:'json'};

/**
 * Prepared pictures of the stone library for everything that is drawn flat: plans, lists, slabs and swatches.
 * Colour, grain size and tool marks come from the same profiles as the 3D view.
 */
export type FlatStone={key:string|null;color:string;structure:string;scale:number;finish:SurfaceFinishKey;known:boolean};
export type StoneTile={path:string|null;/** Real edge length of one repeat in millimetres. */tileMm:number;color:string};
export type ReliefTile={path:string;tileMm:number;/** How strongly the marks show in a flat picture. */strength:number};

export function stoneTile(stone:Pick<FlatStone,'key'|'color'|'structure'|'scale'|'known'>):StoneTile{
 // Without a chosen stone the piece shows the same neutral grey stone as in the 3D view, never a trade stone.
 const key=stone.key??(stone.known?null:'open'),structure=library.structures.find(item=>item.id===(key==='open'?'stone-pore':stone.structure));
 return{path:key?`/planning-materials/stone/${key}.webp`:null,tileMm:(structure?.tileMm??800)*(key==='open'?1:stone.scale),color:stone.color};
}
/** Tool marks in raking light, to be laid over the stone with the blend mode "hard-light". Polished and honed faces have none. */
export function reliefTile(finish:SurfaceFinishKey|null|undefined):ReliefTile|null{
 const surface=surfaceFinish(finish);if(!surface?.relief||surface.relief==='honed')return null;
 const relief=library.reliefs.find(item=>item.id===surface.relief);
 return relief?{path:relief.light.path,tileMm:relief.tileMm,strength:finish==='sawn'?.7:1}:null;
}
/** Rough faces scatter light and look paler, polished ones deep and glossy. */
export const paleness=(finish:SurfaceFinishKey|null|undefined)=>surfaceFinish(finish)?.lighten??0;
export const isGlossy=(finish:SurfaceFinishKey|null|undefined)=>(surfaceFinish(finish)?.roughness??1)<.4;

/** Stone of a material record, or of `{name}` alone. An unknown colour stays neutral grey and says so. */
export function flatStone(material:any,finish?:string|null,purpose?:string|null):FlatStone{
 const{known,key,look,color}=resolveStoneLook(material),chosen=surfaceFinishSchema.safeParse(finish??material?.properties?.surfaceFinish);
 return{key,color:key?rampAverage(look.ramp):color,structure:look.structure,scale:look.scale,finish:chosen.success?chosen.data:assumedFinish(String(material?.properties?.family??'').toLowerCase(),purpose),known};
}
