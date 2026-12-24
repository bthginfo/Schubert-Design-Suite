<script lang="ts">
  import {lengthLabel,memorialContour,memorialShapes,parseMillimetres,sampleRing,type MemorialShape,type RoomNotchCorner} from '@schubert/geometry';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {stoneAppearance} from './stone-appearance.ts';
  /**
   * The part while it is being described. An open measure is a dashed line with its name, a known one a solid line with its number;
   * tapping a line leads to its field. Proportions of open measures are only a picture: nothing is entered here.
   */
  type Line={key:string;name:string;value:string};
  let {mode,across,up,thick,tall=null,typical,shape='rectangle',radius='',archRise='',upright=false,material=null,axis=false,notch=null,joint='',shapes=false,onpick,onshape}: {
    /** `slab`: one stone with its edge; `room`: plan of the walls beside a wall in section; `frame`: border of four stones beside its section. */ mode:'slab'|'room'|'frame';
    across:Line;up:Line;thick:Line;tall?:Line|null;/** Usual measures in the same order, only for the proportions of what is still open. */ typical:number[];
    shape?:MemorialShape;radius?:string;archRise?:string;upright?:boolean;material?:any;/** Measured between wall centres. */ axis?:boolean;
    notch?:{width:string;depth:string;corner:RoomNotchCorner}|null;joint?:string;/** Offers the basic forms below the drawing. */ shapes?:boolean;
    onpick:(key:string)=>void;onshape?:(shape:MemorialShape)=>void;
  } = $props();
  const units=usePlanningUnits(),uid=$props.id();
  let cw=$state(0),ch=$state(0);
  const num=(raw:string)=>{const value=Number(parseMillimetres(raw)??'');return value>0?value:null;};
  const w=$derived(num(across.value)),h=$derived(num(up.value)),t=$derived(num(thick.value)),high=$derived(tall?num(tall.value):null);
  /** Open measures follow the known ones in the usual proportion. */
  const grow=$derived(w&&h?Math.sqrt(w/typical[0]!*(h/typical[1]!)):w?w/typical[0]!:h?h/typical[1]!:1);
  const size=$derived({w:w??typical[0]!*grow,h:h??typical[1]!*grow,t:t??typical[2]!*(mode==='slab'?grow:1),tall:high??(typical[3]??0)*(mode==='frame'?1:Math.min(1.4,Math.max(.6,grow)))});
  const look=$derived(stoneAppearance(material)),narrow=$derived(cw<560);
  const label=(line:Line,value:number|null,short=false)=>value===null?line.name:lengthLabel(String(value),units.unit)+(short?'':` ${units.unit}`);
  type P=[number,number];
  const path=(points:P[],closed=true)=>points.map(([x,y],index)=>`${index?'L':'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')+(closed?'Z':'');
  /** Line with the slanted ticks of a workshop drawing. */
  const ruler=(a:P,b:P)=>{const tick=([x,y]:P)=>`M${x-4.500} ${y+4.500}L${x+4.500} ${y-4.500}`;return `M${a[0]} ${a[1]}L${b[0]} ${b[1]}${tick(a)}${tick(b)}`;};
  const slab=$derived.by(()=>{
    if(mode!=='slab'||cw<80||ch<80)return null;
    const left=narrow?84:116,right=narrow?92:136,top=narrow?12:34,bottom=narrow?42:68,slant=upright?-1:1;
    const wide=cw-left-right,room=ch-top-bottom,along=.62*size.t,lift=.42*size.t;
    const s=Math.min(wide/(size.w+along),room/(size.h+lift)),ex=Math.max(along*s,7),ey=Math.max(lift*s,5)*slant,fw=size.w*s,fh=size.h*s;
    const x0=left+(wide-fw-ex)/2,y1=top+(room-fh-Math.abs(ey))/2+(upright?Math.abs(ey):0)+fh;
    let ring:P[];
    try{const options={...(num(radius)?{radiusMm:String(num(radius))}:{}),...(num(archRise)?{archRiseMm:String(num(archRise))}:{})},points=sampleRing(memorialContour(shape,String(size.w),String(size.h),options).outer),mx=Math.min(...points.map(p=>Number(p.xMm))),my=Math.min(...points.map(p=>Number(p.yMm)));ring=points.map(p=>[x0+(Number(p.xMm)-mx)*s,y1-(Number(p.yMm)-my)*s]);}
    catch{ring=[[x0,y1],[x0+fw,y1],[x0+fw,y1-fh],[x0,y1-fh]];}
    const area=ring.reduce((sum,[x,y],i)=>{const [nx,ny]=ring[(i+1)%ring.length]!;return sum+x*ny-nx*y;},0)<0?-1:1;
    // Only the edges that turn towards the eye are drawn; light comes from the upper left.
    const sides=ring.flatMap((a,i)=>{const b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(length<.05)return[];const nx=dy/length*area,ny=-dx/length*area;if(nx*ex+ny*ey<=1e-6)return[];return[{d:path([a,b,[b[0]+ex,b[1]+ey],[a[0]+ex,a[1]+ey]]),keep:Math.round(62-nx*16-ny*22)}];});
    const back=ring.map(([x,y]):P=>[x+ex,y+ey]),corner:P=[x0+fw,y1],line=y1+(narrow?20:30)+(upright?0:Math.abs(ey)),post=x0-(narrow?16:26);
    const edge:[P,P]=upright?[[corner[0]+12,corner[1]+4],[corner[0]+ex+12,corner[1]+ey+4]]:[[corner[0]+ex+12,corner[1]-2],[corner[0]+ex+12,corner[1]+Math.max(ey,5)]];
    return{face:path(ring),back:path(back),sides,rulers:[{line:across,value:w,d:ruler([x0,line],[x0+fw,line]),x:x0+fw/2,y:line,side:'middle'},{line:up,value:h,d:ruler([post,y1],[post,y1-fh]),x:narrow?post-6:post,y:y1-fh/2,side:narrow?'start':'middle'},{line:thick,value:t,d:ruler(...edge),x:edge[1][0]+10,y:(edge[0][1]+edge[1][1])/2,side:'end'}],tile:Math.max(40,look.tileMm*s),shadow:{x:x0+(fw+ex)/2,y:y1+3,rx:(fw+ex)*.5}};
  });
  /** Walls or border seen from above; the third and fourth measure stand beside it in section, all to one scale. */
  const plan=$derived.by(()=>{
    if(mode==='slab'||cw<80||ch<80)return null;
    const left=narrow?80:108,right=narrow?88:128,top=narrow?12:34,bottom=narrow?58:84,gap=narrow?34:84,grown=mode==='room'?(axis?size.t/2:size.t):0,inset=mode==='room'?(axis?size.t/2:0):size.t;
    const outerW=size.w+2*grown,outerH=size.h+2*grown,wide=cw-left-right-gap,room=ch-top-bottom,s=Math.min(wide/(outerW+size.t),room/Math.max(outerH,size.tall));
    const total=(outerW+size.t)*s+gap,x0=left+(cw-left-right-total)/2+grown*s,y1=top+room-(room-Math.max(outerH,size.tall)*s)/2-grown*s;
    const nw=notch?Math.min(size.w*.8,num(notch.width)??size.w*.4):0,nd=notch?Math.min(size.h*.8,num(notch.depth)??size.h*.4):0,c=notch?.corner;
    const base:P[]=!notch?[[0,0],[size.w,0],[size.w,size.h],[0,size.h]]:c==='bottom_left'?[[nw,0],[size.w,0],[size.w,size.h],[0,size.h],[0,nd],[nw,nd]]:c==='bottom_right'?[[0,0],[size.w-nw,0],[size.w-nw,nd],[size.w,nd],[size.w,size.h],[0,size.h]]:c==='top_left'?[[0,0],[size.w,0],[size.w,size.h],[nw,size.h],[nw,size.h-nd],[0,size.h-nd]]:[[0,0],[size.w,0],[size.w,size.h-nd],[size.w-nw,size.h-nd],[size.w-nw,size.h],[0,size.h]];
    const shifted=(by:number):P[]=>base.map((p,i)=>{const a=base[(i+base.length-1)%base.length]!,b=base[(i+1)%base.length]!,n=(from:P,to:P):P=>{const l=Math.hypot(to[0]-from[0],to[1]-from[1])||1;return[(to[1]-from[1])/l,-(to[0]-from[0])/l];},one=n(a,p),two=n(p,b);return[p[0]+(one[0]+two[0])*by,p[1]+(one[1]+two[1])*by];});
    const px=(points:P[]):P[]=>points.map(([x,y])=>[x0+x*s,y1-y*s]),outer=px(shifted(grown)),inner=px(shifted(-inset)),low=y1+grown*s,line=low+(narrow?18:28),post=x0-grown*s-(narrow?14:24);
    const wallX=x0+(size.w+grown)*s+gap,wallW=Math.max(size.t*s,5),wallH=size.tall*s,joints=mode==='frame'?[size.t,size.h-size.t].flatMap(y=>[`M${x0} ${y1-y*s}h${size.t*s}`,`M${x0+(size.w-size.t)*s} ${y1-y*s}h${size.t*s}`]).join(''):'';
    const cut=notch&&c?{x:x0+(c.endsWith('left')?nw/2:size.w-nw/2)*s,y:y1-(c.startsWith('bottom')?nd/2:size.h-nd/2)*s,open:!num(notch.width)||!num(notch.depth),key:num(notch.width)?'notchDepth':'notchWidth',d:path(px(c==='bottom_left'?[[0,0],[nw,0],[nw,nd],[0,nd]]:c==='bottom_right'?[[size.w-nw,0],[size.w,0],[size.w,nd],[size.w-nw,nd]]:c==='top_left'?[[0,size.h-nd],[nw,size.h-nd],[nw,size.h],[0,size.h]]:[[size.w-nw,size.h-nd],[size.w,size.h-nd],[size.w,size.h],[size.w-nw,size.h]]))}:null;
    return{outer:path(outer),inner:path(inner),joints,cut,wall:{x:wallX,y:low-wallH,w:wallW,h:wallH,low},tile:Math.max(40,look.tileMm*s),rulers:[{line:across,value:w,d:ruler([x0,line],[x0+size.w*s,line]),x:x0+size.w*s/2,y:line,side:'middle'},{line:up,value:h,d:ruler([post,y1],[post,y1-size.h*s]),x:narrow?post-4:post,y:y1-size.h*s/2,side:narrow?'start':'middle'},{line:tall!,value:high,d:ruler([wallX+wallW+(narrow?12:20),low],[wallX+wallW+(narrow?12:20),low-wallH]),x:wallX+wallW+(narrow?18:28),y:low-wallH/2,side:'end'},{line:thick,value:t,d:ruler([wallX,line],[wallX+wallW,line]),x:wallX+wallW/2,y:line+(narrow?14:20),side:'middle'}]};
  });
  const drawing=$derived(slab??plan),ready=$derived(!!w&&!!h);
  const words=$derived([[across,w],[up,h],...(tall?[[tall,high]]:[]),[thick,t]] as [Line,number|null][]);
  const outline=(form:MemorialShape)=>{const points=sampleRing(memorialContour(form,'100',form==='circle'?'100':'140').outer);return points.map((p,i)=>`${i?'L':'M'}${p.xMm} ${140-Number(p.yMm)}`).join('')+'Z';};
</script>
<div class="draft-preview part-stage" role="group" aria-label="Vorschau Ihrer Eingaben">
  <div class="drawing" bind:clientWidth={cw} bind:clientHeight={ch}>
    {#if drawing}<svg width={cw} height={ch} role="img" aria-label={mode==='room'?'Raumform aus den eingegebenen Maßen':mode==='frame'?'Einfassung aus den eingegebenen Maßen':'Bauteilform aus den eingegebenen Maßen'}>
      <defs><pattern id={uid+'-stone'} patternUnits="userSpaceOnUse" width={drawing.tile} height={drawing.tile}><rect width={drawing.tile} height={drawing.tile} fill={look.color}/>{#if look.path}<image href={look.path} width={drawing.tile} height={drawing.tile} preserveAspectRatio="none"/>{/if}</pattern></defs>
      {#if slab}{#if ready&&upright}<ellipse cx={slab.shadow.x} cy={slab.shadow.y} rx={slab.shadow.rx} ry="7" class="ground"/>{/if}
        {#if t}{#each slab.sides as side}<path d={side.d} style={`fill:color-mix(in srgb,${look.color} ${side.keep}%,#1b1c1b);stroke:color-mix(in srgb,${look.color} ${side.keep}%,#1b1c1b)`} class:pale={!ready}/>{/each}{:else}<path d={slab.back} class="open-form"/>{/if}
        <path d={slab.face} class="under"/><path d={slab.face} class={ready?'stone':'open-form'} style={ready?`fill:url(#${uid}-stone)`:''}/>
      {:else if plan}{#if mode==='room'}<path d={plan.outer} class={ready&&t?'wall':'open-form'}/><path d={plan.inner} class={ready?'floor':'open-form'} style={ready&&material?`fill:url(#${uid}-stone)`:''}/>{#if plan.cut}<path d={plan.cut.d} class="ghost"/>{/if}
          <path d={`M${plan.wall.x-26} ${plan.wall.low}h${plan.wall.w+40}`} class="ground-line"/><rect x={plan.wall.x} y={plan.wall.y} width={plan.wall.w} height={plan.wall.h} class={t&&high?'wall':'open-form'}/>
        {:else}<path d={plan.outer+plan.inner} fill-rule="evenodd" class={ready&&t?'stone':'open-form'} style={ready&&t?`fill:url(#${uid}-stone)`:''}/><path d={plan.joints} class="joint"/><path d={`M${plan.wall.x-26} ${plan.wall.low}h${plan.wall.w+40}`} class="ground-line"/><rect x={plan.wall.x} y={plan.wall.y} width={plan.wall.w} height={plan.wall.h} class={t&&high?'stone':'open-form'} style={t&&high?`fill:url(#${uid}-stone)`:''}/>{/if}{/if}
      {#each drawing.rulers as item}<path d={item.d} class="ruler" class:open={item.value===null}/>{/each}
    </svg>
    {#each drawing.rulers as item}<button type="button" tabindex="-1" class={['plate',item.side,{open:item.value===null}]} style={`left:${item.x}px;top:${item.y}px`} aria-label={item.value===null?`${item.line.name} eingeben`:`${item.line.name} ${label(item.line,item.value)}, ändern`} onclick={()=>onpick(item.line.key)}>{label(item.line,item.value,narrow)}</button>{/each}
    {#if plan?.cut}<button type="button" tabindex="-1" class={['plate','middle',{open:plan.cut.open}]} style={`left:${plan.cut.x}px;top:${plan.cut.y}px`} aria-label="Maße der fehlenden Ecke eingeben" onclick={()=>onpick(plan!.cut!.key)}>Ecke</button>{/if}{/if}
  </div>
  <dl class="sr-only">{#each words as [line,value]}<div><dt>{line.name}</dt><dd>{value===null?'noch offen':label(line,value)}</dd></div>{/each}</dl>
  {#if shapes}<div class="strip" role="group" aria-label="Grundform auswählen">{#each memorialShapes as entry}<button type="button" aria-pressed={shape===entry.id} aria-label={entry.label} title={entry.label} onclick={()=>onshape?.(entry.id)}><svg viewBox="-6 -6 112 152" aria-hidden="true"><path d={outline(entry.id)}/></svg></button>{/each}</div>{/if}
</div>
<style>
  .part-stage { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
  .drawing { position: relative; flex: 1; min-height: 0; overflow: hidden; } .drawing > svg { position: absolute; inset: 0; display: block; }
  .open-form { fill: color-mix(in srgb, var(--surface-raised) 45%, transparent); stroke: color-mix(in srgb, var(--ink) 42%, transparent); stroke-width: 1.5; stroke-dasharray: 7 6; stroke-linejoin: round; }
  .under { fill: var(--canvas); } .stone { stroke: color-mix(in srgb, #1b1c1b 55%, transparent); stroke-width: 1; stroke-linejoin: round; } .pale { opacity: .35; }
  .wall { fill: color-mix(in srgb, var(--ink) 78%, var(--paper)); } .floor { fill: var(--paper); } .ghost { fill: none; stroke: color-mix(in srgb, var(--ink) 34%, transparent); stroke-width: 1.3; stroke-dasharray: 5 5; }
  .joint { fill: none; stroke: var(--canvas); stroke-width: 2; } .ground { fill: rgb(20 18 14 / .22); filter: blur(5px); } .ground-line { fill: none; stroke: color-mix(in srgb, var(--ink) 55%, transparent); stroke-width: 1.5; }
  .ruler { fill: none; stroke: var(--ink); stroke-width: 1.3; } .ruler.open { stroke: var(--forest); stroke-dasharray: 5 4; }
  /* The plate on the line is the way to its field; an open one says which measure belongs there. */
  .plate { position: absolute; min-width: 44px; min-height: 34px; padding: 4px 11px; border: 0; border-radius: 6px; background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); color: var(--ink); font: 600 1rem/1.3 var(--font-display); font-variant-numeric: tabular-nums; white-space: nowrap; cursor: pointer; translate: -50% -50%; transition: box-shadow var(--move-fast) var(--ease); }
  .plate::after { content: ''; position: absolute; inset: -7px; } .plate.end { translate: 0 -50%; } .plate.start { translate: -100% -50%; } .plate.open { background: var(--accent-wash); box-shadow: inset 0 0 0 1.5px var(--forest); color: var(--forest); }
  .plate:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; } @media (hover: hover) { .plate:hover { box-shadow: inset 0 0 0 2px var(--forest); } }
  .strip { display: flex; flex: none; gap: 4px; padding: 8px 14px 14px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; border-top: 1px solid var(--line); }
  .strip button { display: grid; flex: 1 0 50px; place-items: center; height: 64px; padding: 6px 4px; border: 0; border-radius: var(--radius-control); background: none; cursor: pointer; } .strip svg { width: 100%; height: 100%; } .strip path { fill: var(--surface-raised); stroke: color-mix(in srgb, var(--ink) 60%, transparent); stroke-width: 3.5; stroke-linejoin: round; }
  .strip button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); } .strip button[aria-pressed=true] path { stroke: var(--forest); } .strip button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; } @media (hover: hover) { .strip button:hover path { stroke: var(--ink); } }
  @media (max-width: 860px) { .strip { padding: 3px 10px 5px; } .strip button { height: 46px; } .plate { padding-inline: 9px; font-size: .9375rem; } }
</style>
