import * as THREE from 'three';
import {objectShape,type ObjectShape} from '@schubert/contracts';

/**
 * Neutral sanitary, kitchen and grave objects. Every shape fills exactly the
 * stated width, depth and height in metres (x, y, z with z upwards); the back,
 * normally the wall side, lies at y = depth. They show the kind of object and
 * its space, never the design of a particular manufacturer.
 */
export type ObjectPart={geometry:THREE.BufferGeometry;role:'body'|'chrome'|'dark'|'glass'|'mirror'|'warm'|'metal'|'light'};
type Size={w:number;d:number;h:number};
type Ring=(u:number)=>[number,number];
const TAU=Math.PI*2,SEGMENTS=72;
/** Superellipse with half axes 1; a larger exponent gives a squarer outline. */
const superellipse=(n:number):Ring=>u=>{const c=Math.cos(u*TAU),s=Math.sin(u*TAU);return[Math.sign(c)*Math.abs(c)**(2/n),Math.sign(s)*Math.abs(s)**(2/n)];};
/** Straight back, round front, as with wall-hung ceramics. */
const wallRound:Ring=u=>{const c=Math.cos(u*TAU),s=Math.sin(u*TAU);return s>0?[Math.sign(c)*Math.abs(c)**(2/9),Math.abs(s)**(2/9)]:[Math.sign(c)*Math.abs(c)**(2/2.6),-(Math.abs(s)**(2/2.2))];};
type Row={z:number;a:number;b:number;x?:number;y?:number};
/** Skin over stacked outlines. A repeated height or outline with `null` between starts a crisp edge. */
function loft(ring:Ring,rows:(Row|null)[],closeStart=false,closeEnd=false){
 const positions:number[]=[],indices:number[]=[];let previous=-1;
 const add=(row:Row)=>{const base=positions.length/3;for(let i=0;i<=SEGMENTS;i++){const[x,y]=ring(i/SEGMENTS);positions.push((row.x??0)+x*row.a,(row.y??0)+y*row.b,row.z);}return base;};
 for(const row of rows){if(!row){previous=-1;continue;}const base=add(row);if(previous>=0)for(let i=0;i<SEGMENTS;i++)indices.push(previous+i,previous+i+1,base+i+1,previous+i,base+i+1,base+i);previous=base;}
 const cap=(row:Row,up:boolean)=>{const base=add(row),center=positions.length/3;positions.push(row.x??0,row.y??0,row.z);for(let i=0;i<SEGMENTS;i++)indices.push(center,base+(up?i:i+1),base+(up?i+1:i));};
 const solid=rows.filter(Boolean) as Row[];if(closeStart)cap(solid[0]!,false);if(closeEnd)cap(solid.at(-1)!,true);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 // The seam vertex exists twice; give both the same normal.
 const normal=geometry.getAttribute('normal');for(let at=0;at+SEGMENTS<normal.count;at+=SEGMENTS+1){const n=new THREE.Vector3(normal.getX(at)+normal.getX(at+SEGMENTS),normal.getY(at)+normal.getY(at+SEGMENTS),normal.getZ(at)+normal.getZ(at+SEGMENTS)).normalize();if(positions[at*3]===positions[(at+SEGMENTS)*3]){normal.setXYZ(at,n.x,n.y,n.z);normal.setXYZ(at+SEGMENTS,n.x,n.y,n.z);}}
 return geometry;
}
const at=(geometry:THREE.BufferGeometry,x:number,y:number,z:number)=>geometry.translate(x,y,z);
/** Box with softly broken edges, positioned by its lower corner. */
function box(x:number,y:number,z:number,w:number,d:number,h:number,edge=.0015){
 const r=Math.min(edge,w/4,d/4,h/4),shape=new THREE.Shape();shape.moveTo(r,r).lineTo(w-r,r).lineTo(w-r,d-r).lineTo(r,d-r).closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:h-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:1});return at(geometry,x,y,z+r);
}
const rod=(x:number,y:number,z:number,r:number,h:number,segments=28)=>at(new THREE.CylinderGeometry(r,r,h,segments).rotateX(Math.PI/2),x,y,z+h/2);
const bar=(x:number,y:number,z:number,r:number,length:number,axis:'x'|'y')=>at(axis==='x'?new THREE.CylinderGeometry(r,r,length,20).rotateZ(Math.PI/2):new THREE.CylinderGeometry(r,r,length,20),x,y,z);
const lathe=(points:[number,number][],w:number,d:number)=>new THREE.LatheGeometry(points.map(([r,z])=>new THREE.Vector2(r,z)),56).rotateX(Math.PI/2).scale(w/2,d/2,1).translate(w/2,d/2,0);

/** Vessel with real wall thickness: outer skin, rounded rim, basin and drain. */
function vessel(ring:Ring,{w,d,h}:Size,o:{foot:number;wall:number;depth:number;floor:number;rim?:number;drain?:number;shiftY?:number}):ObjectPart[]{
 const a=w/2,b=d/2,wall=Math.min(o.wall,a*.4,b*.4),rim=Math.min(o.rim??wall*.45,wall*.49,h*.2),bottom=Math.max(h-o.depth,h*.06),rows:(Row|null)[]=[];
 for(let i=0;i<=10;i++){const t=i/10,k=o.foot+(1-o.foot)*Math.sin(t*Math.PI/2)**.85;rows.push({z:t*(h-rim),a:a*k,b:b*k});}
 for(let i=1;i<=5;i++){const t=i/5*Math.PI/2;rows.push({z:h-rim+rim*Math.sin(t),a:a-rim*(1-Math.cos(t)),b:b-rim*(1-Math.cos(t))});}
 for(let i=0;i<=5;i++){const t=i/5*Math.PI/2;rows.push({z:h-rim+rim*Math.cos(t),a:a-wall+rim*(1-Math.sin(t)),b:b-wall+rim*(1-Math.sin(t))});}
 for(let i=1;i<=12;i++){const t=i/12,k=o.floor+(1-o.floor)*Math.cos(t*Math.PI/2)**.55;rows.push({z:h-rim-(h-rim-bottom)*Math.sin(t*Math.PI/2)**1.1,a:(a-wall)*k,b:(b-wall)*k});}
 const drain=o.drain??.022;rows.push({z:bottom-.002,a:drain*1.1,b:drain*1.1});
 const body=at(loft(ring,rows,true,true),a,b,0);return[{geometry:body,role:'body'},{geometry:rod(a,b,bottom-.002,Math.min(drain,a/3,b/3),.005),role:'chrome'}];
}
const builders:Record<string,(s:Size)=>ObjectPart[]>={
 bathtub:s=>vessel(superellipse(s.w/s.d>2.1?3.4:2.7),s,{foot:.84,wall:.045,depth:s.h-.11,floor:.74,drain:.028}),
 bathtub_oval:s=>vessel(superellipse(2.15),s,{foot:.76,wall:.034,depth:s.h-.09,floor:.72,drain:.028}),
 bathtub_rect:s=>vessel(superellipse(12),s,{foot:.985,wall:.055,depth:s.h-.12,floor:.8,rim:.012,drain:.028}),
 /** Cast tub with a rolled rim on four turned feet. */
 bathtub_classic:s=>{
  const legs=Math.min(.13,s.h*.22),roll=Math.min(.022,s.h*.05),ring=superellipse(2.35),parts=vessel(ring,{w:s.w-roll*2,d:s.d-roll*2,h:s.h-legs-roll},{foot:.7,wall:.03,depth:s.h-legs-roll-.06,floor:.68,drain:.026}).map(part=>({...part,geometry:at(part.geometry,roll,roll,legs)})),rows:Row[]=[];
  for(let i=0;i<=16;i++){const t=i/16*TAU;rows.push({z:s.h-roll+roll*Math.sin(t),a:s.w/2-roll+roll*Math.cos(t),b:s.d/2-roll+roll*Math.cos(t)});}
  parts.push({geometry:at(loft(ring,rows.reverse()),s.w/2,s.d/2,0),role:'body'});
  for(const x of[.24,.76])for(const y of[.26,.74])parts.push({geometry:at(lathe([[0,0],[.75,0],[1,.012],[.8,.03],[.42,.045],[.5,legs*.6],[.95,legs*.95],[1,legs*1.5],[0,legs*1.5]],.07,.07),s.w*x-.035,s.d*y-.035,0),role:'metal'});return parts;
 },
 washbasin_round:s=>vessel(superellipse(2),s,{foot:.46,wall:.011,depth:s.h*.86,floor:.4}),
 washbasin_box:s=>vessel(superellipse(16),s,{foot:.99,wall:.014,depth:Math.min(s.h*.8,.12),floor:.9,rim:.004}),
 washbasin:s=>vessel(superellipse(5),s,{foot:.8,wall:.016,depth:Math.min(s.h*.8,.13),floor:.7}),
 sink:s=>vessel(superellipse(11),s,{foot:.99,wall:.008,depth:s.h-.006,floor:.95,rim:.002,drain:.045}).map(part=>part.role==='body'?{...part,role:'metal' as const}:part),
 bowl:s=>vessel(superellipse(2),s,{foot:.45,wall:Math.min(s.w,s.d)*.07,depth:s.h*.72,floor:.6,drain:.004}).slice(0,1),
 shower_tray:s=>{const drain=Math.min(.045,s.d*.08);return[{geometry:at(loft(superellipse(26),[{z:0,a:s.w/2,b:s.d/2},{z:s.h-.003,a:s.w/2,b:s.d/2},{z:s.h,a:s.w/2-.003,b:s.d/2-.003},{z:s.h,a:s.w/2-.02,b:s.d/2-.02},{z:s.h*.72,a:s.w/2-.05,b:s.d/2-.05},{z:s.h*.55,a:drain,b:drain}],true,true),s.w/2,s.d/2,0),role:'body'},{geometry:rod(s.w/2,s.d/2,s.h*.55,drain*.92,.004),role:'chrome'}];},
 wc:s=>ceramic(s,true),bidet:s=>ceramic(s,false),wc_floor:s=>ceramic(s,true,true),bidet_floor:s=>ceramic(s,false,true),
 washbasin_slab:s=>basinSlab(s,1),washbasin_double:s=>basinSlab(s,2),
 /** Shield against the wall above a projecting bowl. */
 urinal:({w,d,h})=>{
  const a=w/2,b=d/2,lip=h*.46,back=(k:number)=>({b:b*k,y:b*(1-k)}),bowl:Row[]=[];for(let i=0;i<=12;i++){const t=i/12,k=.34+.66*Math.sin(t*Math.PI/2)**.9;bowl.push({z:lip*t*.97,a:a*(.42+.58*Math.sin(t*Math.PI/2)**.8),...back(k)});}
  const wall=Math.min(.028,a*.2);bowl.push({z:lip,a:a-.006,b:b-.006},{z:lip,a:a-wall,b:b-wall},{z:lip-.012,a:a-wall-.006,b:b-wall-.006});for(let i=1;i<=8;i++){const t=i/8;bowl.push({z:lip-.012-lip*.6*Math.sin(t*Math.PI/2),a:(a-wall-.006)*(1-.65*t*t),...back((1-wall*1.6/b)*(1-.65*t*t))});}
  const shield:Row[]=[{z:lip*.96,a:a-.002,...back(.3)},{z:h*.62,a:a*.95,...back(.26)},{z:h*.86,a:a*.86,...back(.3)},{z:h*.965,a:a*.8,...back(.33)},{z:h*.99,a:a*.77,...back(.31)},{z:h,a:a*.72,...back(.27)}];
  return[{geometry:at(loft(wallRound,bowl,true,true),a,b,0),role:'body'},{geometry:at(loft(wallRound,shield,true,true),a,b,0),role:'body'},{geometry:rod(a,d-b*.45,h*.985,.012,h*.015),role:'chrome'}];
 },
 faucet:({w,d,h})=>{if(w>Math.min(w/2,d*.16)*2+.03||h>.6)return wideFaucet({w,d,h});const r=Math.min(w/2,d*.16),y=d-r,spout=r*.52,parts:ObjectPart[]=[{geometry:rod(w/2,y,0,r,h*.86),role:'chrome'},{geometry:rod(w/2,y,0,Math.min(w/2,r*1.0),.004),role:'chrome'}];
  parts.push({geometry:bar(w/2,(d-r)/2,h*.62,spout,d-r,'y'),role:'chrome'},{geometry:rod(w/2,spout*1.15,h*.62-spout*1.5,spout*.72,spout),role:'chrome'},{geometry:rod(w/2,y,h*.875,r*.96,h*.075),role:'chrome'},{geometry:box(w/2-r*.22,y-d*.42,h*.95,r*.44,d*.42,h*.05,.0008),role:'chrome'});return parts;},
 /** Two roses on the wall, the longer one carries the spout. */
 faucet_wall:({w,d,h})=>{const rose=Math.min(h/2,w*.19),r=Math.min(rose*.42,d*.1),z=h-rose,x=rose,y=w-rose,plate=.008;
  const parts:ObjectPart[]=[x,y].map(at=>({geometry:bar(at,d-plate/2,z,rose,plate,'y'),role:'chrome' as const}));parts.push({geometry:bar(x,(d+r)/2,z,r,d-r,'y'),role:'chrome'},{geometry:rod(x,r,0,r,z),role:'chrome'},{geometry:bar(y,d-Math.min(.045,d*.3)/2,z,r*1.5,Math.min(.045,d*.3),'y'),role:'chrome'},{geometry:box(y-r*.3,d-Math.min(.045,d*.3)-.004,z,r*.6,.008,Math.max(.004,rose),.0008),role:'chrome'});return parts;},
 rain_shower:({w,d,h})=>{const r=Math.min(.011,w*.05),head=Math.min(w/2,d*.45),wall=d-Math.min(.045,d*.12),top=h-r,parts:ObjectPart[]=[{geometry:rod(w/2,wall,h*.04,r,h*.96-r),role:'chrome'},{geometry:bar(w/2,(head+wall)/2,top,r,wall-head,'y'),role:'chrome'},{geometry:rod(w/2,head,top-.055,r*.9,.055),role:'chrome'},{geometry:rod(w/2,head,top-.065,head,.01,64),role:'chrome'},{geometry:box(0,wall-r*1.9,0,w,r*3.8,r*3.8,.004),role:'chrome'},{geometry:rod(w/2+r*2.6,wall-.035,h*.42,r*1.3,Math.min(.2,h*.2)),role:'chrome'}];
  for(const z of[h*.5,h*.92])parts.push({geometry:bar(w/2,(wall+d)/2,z,r*1.4,d-wall,'y'),role:'chrome'});if(w/2>head+.0005)parts.push({geometry:box(0,wall-r*1.9,0,w,.002,.002,.0002),role:'chrome'});return parts;},
 /** Head below the ceiling; with much more depth than width it hangs on an arm from the wall. */
 shower_head:({w,d,h})=>{const arm=d>w*1.35,head=arm?w:d,r=Math.min(.013,h*.2),plate=Math.min(.014,h*.45),round=Math.abs(w-head)<.002&&w<.36,parts:ObjectPart[]=[round?{geometry:rod(w/2,head/2,0,w/2,plate,64),role:'chrome'}:{geometry:box(0,0,0,w,head,plate,.002),role:'chrome'},{geometry:box(w*.04,head*.04,-.0006,w*.92,head*.92,.0008,.0002),role:round?'chrome':'metal'}];
  if(arm){parts.push({geometry:rod(w/2,head/2,plate,r,h-plate-r),role:'chrome'},{geometry:bar(w/2,(head/2+d)/2,h-r,r,d-head/2,'y'),role:'chrome'},{geometry:bar(w/2,d-.004,h-r*1.9,r*1.9,.008,'y'),role:'chrome'});}else parts.push({geometry:rod(w/2,d/2,plate,Math.min(r*1.3,w*.2),h-plate),role:'chrome'});return parts;},
 /** Flat housing at the ceiling; the light leaves it downwards. */
 ceiling_light:({w,d,h})=>{const edge=Math.min(.006,w*.04),glass=Math.min(.002,h*.2);return[{geometry:box(0,0,glass,w,d,h-glass,.0015),role:'metal'},{geometry:box(edge,edge,0,w-2*edge,d-2*edge,glass,.0005),role:'light'}];},
 /** Backplate, short arm and an opal shade; wide ones become a light bar. */
 wall_light:({w,d,h})=>{
  const plate=Math.min(.018,d*.2);if(w>h*1.5){const body=Math.min(h*.5,.05);return[{geometry:box(w*.35,d-plate,0,w*.3,plate,h,.002),role:'metal'},{geometry:box(w*.46,Math.min(d*.4,.05),h/2-body/4,w*.08,d-plate-Math.min(d*.4,.05),body/2),role:'metal'},{geometry:bar(w/2,Math.min(h/2,d*.3),h/2,Math.min(h/2,d*.3),w,'x'),role:'light'}];}
  const shade=Math.min(w/2,(d-plate)*.46),foot=Math.min(.05,w*.3,h*.2),z=h*.2;
  return[{geometry:bar(w/2,d-plate/2,z+foot*.2,foot,plate,'y'),role:'metal'},{geometry:bar(w/2,(shade+d-plate)/2,z,Math.min(.009,foot*.3),d-plate-shade,'y'),role:'metal'},{geometry:rod(w/2,shade,0,shade*.42,h*.26),role:'metal'},{geometry:rod(w/2,shade,h*.24,shade*.6,h*.03),role:'metal'},{geometry:at(lathe([[0,0],[.72,0],[1,h*.73],[.97,h*.73],[0,h*.7]],shade*2,shade*2),w/2-shade,0,h*.27),role:'light'}];
 },
 towel_rail:({w,d,h})=>{const r=Math.min(.012,h/2,d/3),z=h/2,rose=Math.min(h/2,.028),parts:ObjectPart[]=[{geometry:bar(w/2,r,z,r,w,'x'),role:'chrome'}];for(const x of[Math.max(rose,w*.05),w-Math.max(rose,w*.05)])parts.push({geometry:bar(x,(r+d)/2,z,r*.8,d-r,'y'),role:'chrome'},{geometry:bar(x,d-.004,z,rose,.008,'y'),role:'chrome'});return parts;},
 washbasin_column:s=>{const top=Math.min(.18,s.h*.3),round=Math.abs(s.w-s.d)<.02,ring=superellipse(round?2:7),basin=vessel(ring,{w:s.w,d:s.d,h:top},{foot:.86,wall:.02,depth:top*.72,floor:.6,rim:.006}).map(part=>({...part,geometry:at(part.geometry,0,0,s.h-top)})),a=s.w/2*.86,b=s.d/2*.86;return[...basin,{geometry:at(loft(ring,[{z:0,a:a*.8,b:b*.8},{z:s.h*.35,a:a*.78,b:b*.78},{z:(s.h-top)*.85,a:a*.9,b:b*.9},{z:s.h-top+.002,a,b}],true,true),s.w/2,s.d/2,0),role:'body'}];},
 radiator_panel:({w,d,h})=>{if(Math.abs(w-d)<.03)return[{geometry:rod(w/2,d/2,0,w/2,h*.012,64),role:'dark'},{geometry:rod(w/2,d/2,h*.012,w*.36,h*.988,64),role:'body'}];const plate=Math.min(.03,d*.45),parts:ObjectPart[]=[{geometry:box(0,0,0,w,plate,h,.004),role:'body'}];for(const z of[h*.12,h*.86])for(const x of[w*.2,w*.8])parts.push({geometry:bar(x,(plate+d)/2,z,.012,d-plate,'y'),role:'metal'});return parts;},
 /** Timber cabin with a glazed front and two benches. */
 sauna:({w,d,h})=>{const t=.05,parts:ObjectPart[]=[{geometry:box(0,0,0,w,d,t),role:'body'},{geometry:box(0,0,h-.08,w,d,.08),role:'body'},{geometry:box(0,d-t,t,w,t,h-t-.08),role:'body'},{geometry:box(0,.012,t,t,d-t-.012,h-t-.08),role:'body'},{geometry:box(w-t,.012,t,t,d-t-.012,h-t-.08),role:'body'},{geometry:box(t,.02,t,w-2*t,.01,h-t-.08,.0008),role:'glass'}];
  for(const[y,z]of[[d-t-.55,.85],[d-t-1.05,.42]] as const)if(y>.1)parts.push({geometry:box(t,y,z,w-2*t,.5,.05,.003),role:'body'});for(let i=1;i<Math.floor((h-.2)/.1);i++)parts.push({geometry:box(t,d-t-.002,t+i*.1,w-2*t,.003,.004,.0004),role:'dark'});parts.push({geometry:bar(w*.62,.012,h*.5,.012,.024,'y'),role:'metal'});return parts;},
 mirror_round:({w,d,h})=>{const disc=(r:number,from:number,to:number)=>at(new THREE.CylinderGeometry(1,1,to-from,96).scale(w/2-r,1,h/2-r),w/2,(from+to)/2,h/2);return[{geometry:disc(0,.004,d),role:'metal'},{geometry:disc(.002,0,.004),role:'mirror'}];},
 mirror:({w,d,h})=>[{geometry:box(0,.004,0,w,d-.004,h),role:'metal'},{geometry:box(.002,0,.002,w-.004,.004,h-.004,.001),role:'mirror'}],
 radiator:({w,d,h})=>{const r=Math.min(.016,d/4),post=Math.min(.02,w/8,d/2.2),parts:ObjectPart[]=[post,w-post].map(x=>({geometry:rod(x,d-post-.02>post?d-post-.02:d/2,0,post,h),role:'body' as const})),y=Math.max(r,d-post-.02-post-r*.4),count=Math.max(3,Math.floor(h/.052));
  for(let i=0,index=0;i<count;i++){if(count>12&&i%8===7)continue;index++;parts.push({geometry:bar(w/2,y,r+(h-2*r)*(i+.5)/count,r,w,'x'),role:'body'});}for(const z of[h*.12,h*.88])for(const x of[post,w-post])parts.push({geometry:bar(x,d-.012,z,.007,.024,'y'),role:'body'});parts.push({geometry:bar(w/2,r,h*.5,Math.min(.0001,r),.001,'y'),role:'body'});return parts;},
 cabinet:({w,d,h})=>{const plinth=Math.min(.1,h*.14),gap=.003,front=.019,count=h>.95?1:w>1.4?4:2,columns=count===4?2:1,rows=count===1?1:2,parts:ObjectPart[]=[{geometry:box(0,front+gap,plinth,w,d-front-gap,h-plinth),role:'body'},{geometry:box(.02,Math.min(.06,d/4),0,w-.04,d-Math.min(.06,d/4)-.01,plinth),role:'dark'}];
  for(let c=0;c<columns;c++)for(let r=0;r<rows;r++){const cw=(w-gap*(columns-1))/columns,ch=(h-plinth-gap*(rows-1))/rows;parts.push({geometry:box(c*(cw+gap),0,plinth+r*(ch+gap),cw,front,ch,.0012),role:'body'});}return parts;},
 cooktop:({w,d,h})=>{const glass=Math.min(.006,h),parts:ObjectPart[]=[{geometry:box(0,0,h-glass,w,d,glass,.002),role:'dark'}];if(h>glass*1.5)parts.push({geometry:box(w*.03,d*.03,0,w*.94,d*.94,h-glass),role:'metal'});
  for(const[x,y,r]of[[.27,.28,.15],[.27,.72,.18],[.73,.28,.18],[.73,.72,.15]] as const){const radius=Math.min(w,d)*r;parts.push({geometry:at(new THREE.RingGeometry(radius-.0012,radius,64),w*x,d*y,h-.00005).translate(0,0,0),role:'chrome'});}return parts;},
 shower_screen:({w,d,h})=>[{geometry:box(0,d*.1,0,w,d*.8,h,.0008),role:'glass'},{geometry:box(0,0,0,Math.min(.02,w*.05),d,h,.0008),role:'chrome'}],
 lantern:({w,d,h})=>{const base=h*.08,roof=h*.26,post=Math.min(w,d)*.075,body=h-base-roof,parts:ObjectPart[]=[{geometry:box(0,0,0,w,d,base),role:'warm'},{geometry:box(w*.04,d*.04,h-roof,w*.92,d*.92,h*.035),role:'warm'}];
  for(const x of[w*.08,w*.92-post])for(const y of[d*.08,d*.92-post])parts.push({geometry:box(x,y,base,post,post,body),role:'warm'});
  const pyramid=loft(superellipse(24),[{z:h-roof+h*.035,a:w*.46,b:d*.46},{z:h-h*.075,a:w*.1,b:d*.1},{z:h-h*.06,a:w*.07,b:d*.07}],true,true);parts.push({geometry:at(pyramid,w/2,d/2,0),role:'warm'},{geometry:at(new THREE.SphereGeometry(1,24,16).scale(w*.07,d*.07,h*.035),w/2,d/2,h*.965),role:'warm'});
  parts.push({geometry:box(w*.1,d*.1,base,w*.8,d*.8,body,.0005),role:'glass'},{geometry:rod(w/2,d/2,base,Math.min(w,d)*.17,body*.5),role:'body'});return parts;},
 vase:({w,d,h})=>[{geometry:lathe([[0,0],[.62,0],[.66,.012*h/.2],[.5,h*.07],[.42,h*.14],[.6,h*.32],[.8,h*.56],[.82,h*.7],[.7,h*.85],[.74,h*.93],[1,h],[.92,h],[.66,h*.93],[.62,h*.84],[.7,h*.66],[0,h*.4]],w,d),role:'warm'}],
 cross:({w,d,h})=>{const arm=Math.min(w*.17,h*.1);return[{geometry:box((w-arm)/2,0,0,arm,d,h),role:'warm'},{geometry:box(0,d*.04,h*.66,w,d*.92,arm),role:'warm'}];},
 portrait:({w,d,h})=>{const oval=(a:number,b:number,z0:number,z1:number)=>at(loft(superellipse(2),[{z:z0,a,b},{z:z1-.0006,a,b},{z:z1,a:a-.0008,b:b-.0008}],true,true).rotateX(Math.PI/2),w/2,0,h/2);return[{geometry:oval(w/2,h/2,-d,-d*.35),role:'warm'},{geometry:oval(w/2*.93,h/2*.94,-d*.6,0),role:'body'}].map(p=>({...p,geometry:p.geometry})) as ObjectPart[];},
 bench:({w,d,h})=>{const seat=Math.min(.08,h*.2),leg=Math.min(.08,w*.1);return[{geometry:box(0,0,h-seat,w,d,seat,.003),role:'body'},{geometry:box(w*.1,d*.06,0,leg,d*.88,h-seat),role:'body'},{geometry:box(w*.9-leg,d*.06,0,leg,d*.88,h-seat),role:'body'}];},
};
/** One flat body with one or two basins let into it. */
function basinSlab({w,d,h}:Size,count:number):ObjectPart[]{
 const share=w/count,bw=Math.min(.56,share*.74),bd=Math.min(.36,d*.68),deep=Math.min(h*.82,.11),front=Math.min(.05,(d-bd)*.35),r=Math.min(.03,bd*.2);
 const slab=new THREE.Shape([[0,0],[w,0],[w,d],[0,d]].map(([x,y])=>new THREE.Vector2(x,y))),centers=Array.from({length:count},(_,i)=>share*(i+.5));
 for(const x of centers){const x0=x-bw/2,x1=x+bw/2,y0=front,y1=front+bd,hole=new THREE.Path();hole.moveTo(x0+r,y0);hole.lineTo(x1-r,y0);hole.absarc(x1-r,y0+r,r,-Math.PI/2,0,false);hole.lineTo(x1,y1-r);hole.absarc(x1-r,y1-r,r,0,Math.PI/2,false);hole.lineTo(x0+r,y1);hole.absarc(x0+r,y1-r,r,Math.PI/2,Math.PI,false);hole.lineTo(x0,y0+r);hole.absarc(x0+r,y0+r,r,Math.PI,Math.PI*1.5,false);slab.holes.push(hole);}
 const parts:ObjectPart[]=[{geometry:at(new THREE.ExtrudeGeometry(slab,{depth:deep,bevelEnabled:false,curveSegments:8}),0,0,h-deep),role:'body'},{geometry:at(new THREE.BoxGeometry(w,d,h-deep),w/2,d/2,(h-deep)/2),role:'body'}];
 for(const x of centers)parts.push({geometry:rod(x,front+bd/2,h-deep,.022,Math.min(.004,deep/3)),role:'chrome'});return parts;
}
/** Separate handles beside the spout, two handles on the body, or a tall column beside a bath. */
function wideFaucet({w,d,h}:Size):ObjectPart[]{
 const r=Math.min(.022,d*.13,w/2),y=d-r,tall=h>.6,three=w>=.24,spout=r*.62,z=h-spout,tip=Math.min(h*.22,.06),parts:ObjectPart[]=[{geometry:rod(w/2,y,0,r*.8,h-spout*.4),role:'chrome'},{geometry:rod(w/2,y,0,r,Math.min(.012,h*.1)),role:'chrome'},{geometry:bar(w/2,(d-r)/2,z,spout,d-r,'y'),role:'chrome'},{geometry:rod(w/2,spout,z-tip,spout*.9,tip),role:'chrome'}];
 if(w<=r*2+.004)return parts;
 if(three)for(const x of[r,w-r]){const grip=Math.min(h*.6,.075);parts.push({geometry:rod(x,y,0,r,.008),role:'chrome'},{geometry:rod(x,y,0,r*.55,grip),role:'chrome'},{geometry:rod(x,y,grip*.6,r*.95,grip*.4),role:'chrome'});}
 else{const level=tall?h*.8:h*.34;parts.push({geometry:bar(w/2,y,level,r*.42,w,'x'),role:'chrome'});for(const x of[.013,w-.013])parts.push({geometry:bar(x,y,level,r*.85,.026,'x'),role:'chrome'});}
 return parts;
}
function ceramic({w,d,h}:Size,lid:boolean,floor=false):ObjectPart[]{
 const seat=lid?Math.min(.035,h*.12):0,top=h-seat,a=w/2,b=d/2,rows:(Row|null)[]=[];
 // Wall-hung body: narrow and set back at the bottom, full size at the rim.
 for(let i=0;i<=12;i++){const t=i/12,rise=floor?t**2.4:Math.sin(t*Math.PI/2)**.7,k=floor?.74+.26*rise:.5+.5*rise,back=b*(1-k)*(floor?1:.92);rows.push({z:t*top*.985,a:a*(floor?.7+.3*rise:.66+.34*Math.sin(t*Math.PI/2)**.8),b:b*k,y:back});}
 if(lid){rows.push({z:top,a:a-.004,b:b-.004});
  return[{geometry:at(loft(wallRound,rows,true,true),a,b,0),role:'body'},{geometry:at(loft(wallRound,[{z:top+.002,a:a-.006,b:b-.004,y:-.001},{z:top+seat*.45,a:a-.001,b:b-.001},{z:top+seat*.5,a:a-.004,b:b-.003},{z:top+seat*.54,a:a,b:b},{z:h-.005,a:a,b:b},{z:h-.0015,a:a-.002,b:b-.002},{z:h,a:a-.007,b:b-.007}],true,true),a,b,0),role:'body'}];}
 const wall=.03;rows.push({z:top,a:a-.006,b:b-.006},{z:top,a:a-wall,b:b-wall},{z:top-.012,a:a-wall-.008,b:b-wall-.008});for(let i=1;i<=8;i++){const t=i/8;rows.push({z:top-.012-top*.45*Math.sin(t*Math.PI/2),a:(a-wall-.008)*(1-.6*t*t),b:(b-wall-.008)*(1-.6*t*t)});}rows.push({z:top*.53,a:.02,b:.02});
 return[{geometry:at(loft(wallRound,rows,true,true),a,b,0),role:'body'},{geometry:rod(a,b,top*.53,.019,.005),role:'chrome'}];
}
export function objectParts(shape:ObjectShape['key'],size:Size):ObjectPart[]|null{
 const build=builders[shape];if(!build||!(size.w>0&&size.d>0&&size.h>0))return null;const parts=build(size);
 // Rounded profiles may stay a hair inside the envelope; stretch to the documented outer dimensions.
 const all=new THREE.Box3();for(const part of parts){part.geometry.computeBoundingBox();all.union(part.geometry.boundingBox!);}
 const span=all.getSize(new THREE.Vector3()),fit=new THREE.Matrix4().makeScale(size.w/span.x,size.d/span.y,size.h/span.z).multiply(new THREE.Matrix4().makeTranslation(-all.min.x,-all.min.y,-all.min.z));
 for(const part of parts)part.geometry.applyMatrix4(fit);return parts;
}
export const objectColor=(shape:string,color?:string|null)=>color??objectShape(shape)?.color??'#e8e8e4';
export function objectMaterial(role:ObjectPart['role'],shape:string,color?:string|null):THREE.MeshPhysicalMaterialParameters{
 const own=objectColor(shape,color),furniture=['cabinet','bench','sauna'].includes(shape),powder=['radiator','radiator_panel'].includes(shape);
 switch(role){
  case'body':return shape==='lantern'?{color:'#f3e6cf',roughness:.5}:shape==='bowl'?{color:own,roughness:.7}:furniture?{color:own,roughness:.55}:powder?{color:own,roughness:.45}:{color:own,roughness:.12,clearcoat:.6,clearcoatRoughness:.05};
  case'chrome':return{color:['faucet','faucet_wall','rain_shower','shower_head','towel_rail'].includes(shape)?own:'#cfd2d3',roughness:.09,metalness:1};
  case'metal':return{color:['sink','ceiling_light','wall_light'].includes(shape)?own:'#b9bdbe',roughness:.3,metalness:1};
  case'warm':return{color:'#'+new THREE.Color(own).offsetHSL(0,-.12,-.03).getHexString(),roughness:.46,metalness:.82};
  case'dark':return shape==='cooktop'?{color:own,roughness:.06}:{color:'#3a3b3a',roughness:.7};
  case'light':return{color:'#fff6e6',roughness:.5,emissive:'#ffe9c8',emissiveIntensity:2.2};
  case'mirror':return{color:'#eef1f1',roughness:.015,metalness:1};
  case'glass':return{color:'#eaf3f1',roughness:.03,transparent:true,opacity:.22,ior:1.5};
 }
}
