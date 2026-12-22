import {z} from 'zod';

/**
 * Settings for a studio photo. They change light, viewpoint and lens only; the planned stones,
 * sizes and lettering always come from the saved design. The same values are used by the buttons
 * in the photo dialog and by the assistant, so its proposal can be adjusted by hand afterwards.
 */
export const photoLights=[
 {key:'day',label:'Tageslicht',hint:'Klar und neutral'},
 {key:'morning',label:'Morgen',hint:'Weiches, helles Licht mit längeren Schatten'},
 {key:'golden',label:'Abendsonne',hint:'Tiefe, warme Sonne'},
 {key:'overcast',label:'Bedeckt',hint:'Gleichmäßig, Farben gut vergleichbar'},
 {key:'evening',label:'Dämmerung',hint:'Kühl und ruhig, Lampen und Laternen leuchten'},
] as const;
export const photoSides=[{key:'left',label:'Von links'},{key:'right',label:'Von rechts'},{key:'back',label:'Gegenlicht'}] as const;
export const photoViews=[
 {key:'as_set',label:'Wie eingestellt',kinds:['memorial','room_plan']},
 {key:'front',label:'Frontal',kinds:['memorial']},
 {key:'three_quarter',label:'Schräg',kinds:['memorial']},
 {key:'inside',label:'Im Raum',kinds:['room_plan']},
 {key:'detail',label:'Nah dran',kinds:['memorial','room_plan']},
] as const;
export const photoFocuses=[{key:'none',label:'Alles scharf'},{key:'soft',label:'Leicht unscharf'},{key:'strong',label:'Stark unscharf'}] as const;
export const photoShapes=['landscape','wide','square','portrait'] as const;
const keys=<T extends readonly{key:string}[]>(list:T)=>list.map(item=>item.key) as [T[number]['key'],...T[number]['key'][]];
const within=(low:number,high:number)=>z.number().transform(value=>Math.min(high,Math.max(low,Number.isFinite(value)?value:0)));
export const photoDirectionSchema=z.strictObject({
 light:z.enum(keys(photoLights)),side:z.enum(keys(photoSides)),view:z.enum(keys(photoViews)),focus:z.enum(keys(photoFocuses)),format:z.enum(photoShapes),
 /** Degrees around the subject or, inside a room, around the own axis; positive turns to the right. */
 turnDeg:within(-75,75),raiseDeg:within(-10,45),
 /** 1 shows the whole subject, 2 is twice as close. */
 closeness:within(.6,2.5),brightness:within(-1,1),decoration:z.boolean(),
});
export type PhotoDirection=z.infer<typeof photoDirectionSchema>;
export const plainPhoto=(format:PhotoDirection['format']='landscape'):PhotoDirection=>({light:'day',side:'left',view:'as_set',focus:'soft',format,turnDeg:0,raiseDeg:0,closeness:1,brightness:0,decoration:true});
/** What the browser may tell about the scene: trade words, sizes and stone names, never names or inscriptions. */
export const photoRequestSchema=z.strictObject({
 wish:z.string().trim().min(3,'Bitte kurz beschreiben, wie das Foto wirken soll.').max(600),
 scene:z.strictObject({kind:z.enum(['memorial','room_plan']),widthCm:z.number().int().min(1).max(5000),depthCm:z.number().int().min(1).max(5000),heightCm:z.number().int().min(1).max(5000),parts:z.array(z.strictObject({what:z.string().max(60),count:z.number().int().min(1).max(500)})).max(30),stones:z.array(z.string().max(80)).max(8)}),
 current:photoDirectionSchema,
 /** The picture on screen; only sent when the person ticked it. */
 image:z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(900000).nullable(),
 requestId:z.uuid(),
});
export type PhotoRequest=z.infer<typeof photoRequestSchema>;
