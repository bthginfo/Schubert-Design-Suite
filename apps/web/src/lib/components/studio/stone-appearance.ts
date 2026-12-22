import {assumedFinish,resolveStoneLook,surfaceFinish,surfaceFinishSchema} from '@schubert/contracts';
import library from '#lib/studio3d/library.json' with {type:'json'};
/**
 * Representative appearance for plan, library and dialogs, taken from the same
 * profiles as the 3D view. A stone whose data names no colour stays neutral grey
 * and is marked „Farbe nicht hinterlegt“.
 */
export type StoneAppearance={known:boolean;color:string;path:string|null;/** Real edge length of the preview in millimetres. */tileMm:number;finish:string;hint:string|null};
export const UNKNOWN_STONE_HINT='Farbe nicht hinterlegt';
export function stoneAppearance(material:any,finish?:string|null):StoneAppearance{
 const {known,key,look,color}=resolveStoneLook(material),structure=library.structures.find(item=>item.id===look.structure),stored=surfaceFinishSchema.safeParse(finish??material?.properties?.surfaceFinish);
 const chosen=stored.success?stored.data:assumedFinish(String(material?.properties?.family??'').toLowerCase());
 return{known,color,path:key?`/planning-materials/stone/${key}.webp`:null,tileMm:(structure?.tileMm??800)*look.scale,finish:surfaceFinish(chosen)!.label,hint:known?null:UNKNOWN_STONE_HINT};
}
