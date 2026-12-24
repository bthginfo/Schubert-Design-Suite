import {objectShape} from '@schubert/contracts';

/**
 * Drawing symbols for the neutral objects of a plan, exactly inside their outer dimensions. Seen from above for
 * rooms, from the front for memorials. x runs to the right, y away from the front edge (above) or upwards (front),
 * so the wall side of a room object lies at y = depth, as in the 3D shapes.
 */
export type SymbolTone='body'|'inner'|'dark'|'glass'|'metal'|'light'|'line';
export type SymbolPart={tone:SymbolTone;d:string};
const n=(value:number)=>Math.round(value*10)/10;
const box=(x:number,y:number,w:number,h:number,r=0)=>{const q=Math.max(0,Math.min(r,w/2,h/2));return q<.5?`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`:`M${n(x+q)} ${n(y)}h${n(w-2*q)}a${n(q)} ${n(q)} 0 0 1 ${n(q)} ${n(q)}v${n(h-2*q)}a${n(q)} ${n(q)} 0 0 1 ${n(-q)} ${n(q)}h${n(2*q-w)}a${n(q)} ${n(q)} 0 0 1 ${n(-q)} ${n(-q)}v${n(2*q-h)}a${n(q)} ${n(q)} 0 0 1 ${n(q)} ${n(-q)}z`;};
const oval=(cx:number,cy:number,rx:number,ry:number)=>`M${n(cx-rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2*rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2*rx)} 0z`;
const line=(x1:number,y1:number,x2:number,y2:number)=>`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;
/** Straight at the wall, round towards the room. */
const bowl=(x:number,y:number,w:number,h:number)=>{const r=Math.min(w/2,h*.62);return `M${n(x)} ${n(y+h)}h${n(w)}v${n(-(h-r))}c0 ${n(-r*.95)} ${n(-w*.22)} ${n(-r)} ${n(-w/2)} ${n(-r)}s${n(-w/2)} ${n(r*.05)} ${n(-w/2)} ${n(r)}z`;};

const fromAbove:Record<string,(w:number,d:number)=>SymbolPart[]>={
 bathtub:(w,d)=>tub(w,d,Math.min(w,d)*.2,Math.min(w,d)*.36),
 bathtub_rect:(w,d)=>tub(w,d,d*.03,d*.2),
 bathtub_oval:(w,d)=>[{tone:'body',d:oval(w/2,d/2,w/2,d/2)},{tone:'inner',d:oval(w/2,d/2,w/2-34,d/2-34)},{tone:'metal',d:oval(w/2,d/2,26,26)}],
 bathtub_classic:(w,d)=>[{tone:'body',d:oval(w/2,d/2,w/2,d/2)},{tone:'inner',d:oval(w/2,d/2,w/2-48,d/2-48)},{tone:'metal',d:oval(w*.2,d/2,26,26)}],
 shower_tray:(w,d)=>[{tone:'body',d:box(0,0,w,d,12)},{tone:'line',d:line(20,20,w/2,d/2)+line(w-20,20,w/2,d/2)+line(20,d-20,w/2,d/2)+line(w-20,d-20,w/2,d/2)},{tone:'metal',d:oval(w/2,d/2,45,45)}],
 shower_screen:(w,d)=>[{tone:'glass',d:box(0,0,w,d)}],
 rain_shower:(w,d)=>{const r=Math.min(w/2,d*.45);return[{tone:'metal',d:oval(w/2,r,r,r)},{tone:'line',d:line(w/2,r,w/2,d)}];},
 shower_head:(w,d)=>[{tone:'metal',d:box(0,0,w,Math.min(d,w),6)}],
 wc:(w,d)=>seat(w,d,true),wc_floor:(w,d)=>seat(w,d,true),bidet:(w,d)=>seat(w,d,false),bidet_floor:(w,d)=>seat(w,d,false),
 urinal:(w,d)=>[{tone:'body',d:bowl(0,0,w,d)},{tone:'inner',d:oval(w/2,d*.42,w*.32,d*.26)}],
 washbasin:(w,d)=>basin(w,d,w*.08),washbasin_box:(w,d)=>basin(w,d,8),washbasin_column:(w,d)=>basin(w,d,w*.3),
 washbasin_round:(w,d)=>[{tone:'body',d:oval(w/2,d/2,w/2,d/2)},{tone:'inner',d:oval(w/2,d/2,w/2-16,d/2-16)},{tone:'metal',d:oval(w/2,d/2,22,22)}],
 washbasin_slab:(w,d)=>[{tone:'body',d:box(0,0,w,d,10)},{tone:'inner',d:box(w/2-Math.min(260,w*.32),d*.14,Math.min(520,w*.64),d*.58,60)},{tone:'metal',d:oval(w/2,d*.43,20,20)+oval(w/2,d*.86,22,22)}],
 washbasin_double:(w,d)=>[{tone:'body',d:box(0,0,w,d,10)},{tone:'inner',d:box(w*.07,d*.14,w*.36,d*.58,50)+box(w*.57,d*.14,w*.36,d*.58,50)},{tone:'metal',d:oval(w*.25,d*.86,20,20)+oval(w*.75,d*.86,20,20)}],
 sink:(w,d)=>[{tone:'metal',d:box(0,0,w,d,16)},{tone:'inner',d:box(16,16,w-32,d-32,34)},{tone:'metal',d:oval(w/2,d/2,42,42)}],
 cooktop:(w,d)=>[{tone:'dark',d:box(0,0,w,d,10)},{tone:'line',d:oval(w*.27,d*.3,w*.15,w*.15)+oval(w*.73,d*.3,w*.12,w*.12)+oval(w*.27,d*.72,w*.12,w*.12)+oval(w*.73,d*.72,w*.15,w*.15)}],
 faucet:(w,d)=>[{tone:'metal',d:oval(w/2,d-Math.min(w,60)/2,Math.min(w,60)/2,Math.min(w,60)/2)+box(w/2-9,0,18,d-20,9)}],
 faucet_wall:(w,d)=>[{tone:'metal',d:box(w/2-10,0,20,d,8)+box(0,d-14,w,14,4)}],
 mirror:(w,d)=>[{tone:'glass',d:box(0,0,w,d)}],mirror_round:(w,d)=>[{tone:'glass',d:box(0,0,w,d)}],
 radiator:(w,d)=>[{tone:'body',d:box(0,0,w,d,8)},{tone:'line',d:line(w*.08,d/2,w*.92,d/2)}],radiator_panel:(w,d)=>[{tone:'body',d:box(0,0,w,d,4)}],
 towel_rail:(w,d)=>[{tone:'metal',d:box(0,0,w,18,9)+box(30,0,16,d,2)+box(w-46,0,16,d,2)}],
 wall_light:(w,d)=>[{tone:'light',d:box(0,0,w,d,w*.2)}],
 cabinet:(w,d)=>[{tone:'body',d:box(0,0,w,d,3)},{tone:'line',d:line(0,24,w,24)}],
 sauna:(w,d)=>[{tone:'body',d:box(0,0,w,d,10)},{tone:'inner',d:box(60,60,w-120,d-120,4)},{tone:'line',d:line(60,d-600,w-60,d-600)}],
 lantern:(w,d)=>[{tone:'metal',d:box(0,0,w,d,w*.12)},{tone:'light',d:box(w*.24,d*.24,w*.52,d*.52,w*.06)}],
 vase:(w,d)=>[{tone:'metal',d:oval(w/2,d/2,w/2,d/2)},{tone:'dark',d:oval(w/2,d/2,w*.32,d*.32)}],
 bowl:(w,d)=>[{tone:'body',d:oval(w/2,d/2,w/2,d/2)},{tone:'inner',d:oval(w/2,d/2,w*.4,d*.4)}],
};
const fromFront:Record<string,(w:number,h:number)=>SymbolPart[]>={
 lantern:(w,h)=>[{tone:'metal',d:box(0,0,w,h*.08)+box(w*.06,h*.08,w*.88,h*.68)+`M0 ${n(h*.76)}h${n(w)}l${n(-w*.3)} ${n(h*.17)}h${n(-w*.4)}z`+box(w*.42,h*.92,w*.16,h*.08,4)},{tone:'light',d:box(w*.18,h*.14,w*.64,h*.56,6)}],
 vase:(w,h)=>[{tone:'metal',d:`M${n(w*.24)} 0h${n(w*.52)}l${n(w*.24)} ${n(h)}h${n(-w)}z`}],
 bowl:(w,h)=>[{tone:'body',d:`M0 ${n(h)}h${n(w)}c0 ${n(-h*.7)} ${n(-w*.18)} ${n(-h)} ${n(-w*.3)} ${n(-h)}h${n(-w*.4)}c${n(-w*.12)} 0 ${n(-w*.3)} ${n(h*.3)} ${n(-w*.3)} ${n(h)}z`}],
 cross:(w,h)=>{const t=w*.16;return[{tone:'metal',d:`M${n(w/2-t/2)} 0h${n(t)}v${n(h*.62)}h${n(w/2-t/2)}v${n(t)}h${n(t/2-w/2)}v${n(h*.38-t)}h${n(-t)}v${n(t-h*.38)}h${n(t/2-w/2)}v${n(-t)}h${n(w/2-t/2)}z`}];},
 portrait:(w,h)=>[{tone:'metal',d:oval(w/2,h/2,w/2,h/2)},{tone:'body',d:oval(w/2,h/2,w/2-6,h/2-6)}],
 bench:(w,h)=>[{tone:'body',d:box(0,h*.82,w,h*.18,6)+box(w*.1,0,w*.06,h*.82)+box(w*.84,0,w*.06,h*.82)}],
};
function tub(w:number,d:number,outer:number,inner:number):SymbolPart[]{return[{tone:'body',d:box(0,0,w,d,outer)},{tone:'inner',d:box(48,48,w-96,d-96,inner)},{tone:'metal',d:oval(w>d?w*.18:w/2,w>d?d/2:d*.18,24,24)}];}
function seat(w:number,d:number,lid:boolean):SymbolPart[]{return[{tone:'body',d:bowl(0,0,w,d)},{tone:'inner',d:oval(w/2,d*.42,w*.3,d*.3)},...(lid?[{tone:'line' as const,d:line(w*.08,d*.84,w*.92,d*.84)}]:[{tone:'metal' as const,d:oval(w/2,d*.84,16,16)}])];}
function basin(w:number,d:number,r:number):SymbolPart[]{return[{tone:'body',d:box(0,0,w,d,r)},{tone:'inner',d:box(w*.08,d*.1,w*.84,d*.64,Math.max(24,d*.22))},{tone:'metal',d:oval(w/2,d*.42,18,18)+oval(w/2,d*.87,20,20)}];}

export function objectSymbol(shape:string,w:number,h:number,view:'top'|'front'):SymbolPart[]{
 return(view==='top'?fromAbove:fromFront)[shape]?.(w,h)??[{tone:'body',d:box(0,0,w,h,Math.min(w,h)*.02)}];
}
export const objectColor=(shape:string,own?:string|null)=>own??objectShape(shape)?.color??'#b9c4be';
