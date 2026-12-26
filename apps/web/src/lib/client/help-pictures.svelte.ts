/** Where a picture shows what to press: x, y, width and height in percent of the picture. */
export type HelpBox=[number,number,number,number];
export interface HelpPicture {src:string;box:HelpBox}
export interface HelpStepPictures {of:string;phone:HelpPicture;desktop:HelpPicture}
export interface HelpPictures {sizes:{phone:[number,number];desktop:[number,number]};guides:Record<string,HelpStepPictures[]>}
let known=$state.raw<HelpPictures|null>(null),asked=false;
/** The list of all pictures is only fetched when a guide is on screen; every other page stays free of it. */
export function helpPictures():HelpPictures|null{
 if(!asked&&typeof window!=='undefined'){asked=true;void import('./help-pictures.json').then(file=>{known=file.default as unknown as HelpPictures;},()=>{asked=false;});}
 return known;
}
export const helpPicture=(file:string)=>'/help/'+file;
/** The place of the highlight as custom properties, for the phone (p) and the desktop picture (d). */
export const helpMark=(step:HelpStepPictures)=>(['phone','desktop'] as const).flatMap(kind=>(['x','y','w','h'] as const).map((side,index)=>`--${kind[0]}${side}:${step[kind].box[index]}%`)).join(';');
