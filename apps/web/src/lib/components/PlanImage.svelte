<script lang="ts">
  import type {Snippet} from 'svelte';
  import type {PicturePart,PictureText,PlanCard} from '@schubert/geometry';
  import {inscriptionPreviewDefaults} from '@schubert/contracts';
  import {isGlossy,paleness,reliefTile,stoneTile} from '#lib/studio3d/stone-tiles.ts';
  import {objectColor,objectSymbol} from './studio/object-symbols.ts';

  /**
   * Picture of a plan for lists, records and choices, drawn from the small card the server adds to every row
   * (`data.pictures`). Without a card it shows a quiet outline, never an invented example.
   */
  let {card=null,size='s',kind=null,label='',fallback,morph=null,section=null}:{
    card?:PlanCard|null;
    /** `s` is 80 × 60 for rows and shrinks with a narrower holder; `m` and `l` fill their container in the format 4:3. */
    size?:'s'|'m'|'l';
    /** Which outline to show without a card. */
    kind?:'memorial'|'room_plan'|string|null;
    /** Only where no name stands beside the picture. */
    label?:string;
    fallback?:Snippet;
    /** Shared name for the change from the row to its record. */
    morph?:string|null;
    /** Own section in millimetres for a sheet with measures around the picture; then nothing but the bodies is drawn. */
    section?:{x:number;y:number;w:number;h:number}|null;
  }=$props();
  const uid=$props.id(),fine=$derived(size!=='s');
  const frame=$derived.by(()=>{
    if(!card)return null;
    if(section)return section;
    const [x,y,w,h]=card.box,front=card.view==='front',pad=Math.max(w,h)*(front?.1:.09);let bw=w+pad*2,bh=h+pad*2;
    if(bw/bh<4/3)bw=bh*4/3;else bh=bw*3/4;
    // A memorial stands near the lower edge; its shadow needs room on the right.
    return{x:Math.round(x+w/2-bw/2+(front?bw*.025:0)),y:Math.round(front?y+h+pad*1.15-bh:y+h/2-bh/2),w:Math.round(bw),h:Math.round(bh)};
  });
  const stones=$derived((card?.stones??[]).map(stone=>({...stone,tile:stoneTile(stone),relief:fine?reliefTile(stone.finish):null,pale:paleness(stone.finish),glossy:stone.known&&isGlossy(stone.finish)})));
  const flat=$derived((card?.parts??[]).filter((part):part is Extract<PicturePart,{d:string}>=>part.as==='floor'||part.as==='bed')),raised=$derived((card?.parts??[]).filter(part=>part.as!=='floor'&&part.as!=='bed'));
  /** Letters as fine strokes: at this size nobody reads them, and no font has to load. */
  function strokes(text:PictureText){
    const letter=text.heightMm*.78,advance=text.heightMm*1.38+text.gapMm,widths=text.words.map(row=>row.reduce((sum,word)=>sum+word,0)*letter+Math.max(0,row.length-1)*letter*.7),natural=Math.max(1,...widths),scale=text.maxMm>0?Math.min(1,text.maxMm/natural):1;
    return text.words.map((row,index)=>{let x=(text.align==='center'?-widths[index]!/2:text.align==='right'?-widths[index]!:0)*scale;const y=Math.round((text.words.length-1-index)*advance+text.heightMm*.42);return row.map(word=>{const w=word*letter*scale,d=`M${Math.round(x)} ${-y}h${Math.round(w)}`;x+=w+letter*.7*scale;return d;}).join('');}).join('');
  }
  const matrix=(values:number[])=>`matrix(${values.join(' ')})`;
  /** A card made with its wording (`{text:true}`) shows it in its own letters, because somebody reads and approves it there. */
  const worded=$derived(fine&&!!card?.texts.some(text=>text.rows?.length));
  let Letters=$state.raw<typeof import('./studio/PictureLetters.svelte').default|null>(null);
  $effect(()=>{if(worded&&!Letters)void import('./studio/PictureLetters.svelte').then(module=>{Letters=module.default;}).catch(()=>{});});
</script>

<span class={['plan-image',size,card?.view,{section:!!section}]} data-morph={morph} role={label?'img':undefined} aria-label={label||undefined} aria-hidden={label?undefined:'true'}>
  {#if card&&frame}
    <svg viewBox="{frame.x} {frame.y} {frame.w} {frame.h}" preserveAspectRatio="xMidYMid slice" style="--u:{frame.w/320}px">
      <defs>
        {#each stones as stone,i}
          <pattern id="{uid}-s{i}" patternUnits="userSpaceOnUse" x={i*173} y={i*97} width={stone.tile.tileMm} height={stone.tile.tileMm}><rect width={stone.tile.tileMm+1} height={stone.tile.tileMm+1} fill={stone.tile.color}/>{#if stone.tile.path}<image href={stone.tile.path} width={stone.tile.tileMm} height={stone.tile.tileMm} preserveAspectRatio="none"/>{/if}</pattern>
          {#if stone.relief}<pattern id="{uid}-r{i}" patternUnits="userSpaceOnUse" width={stone.relief.tileMm} height={stone.relief.tileMm}><image href={stone.relief.path} width={stone.relief.tileMm} height={stone.relief.tileMm} preserveAspectRatio="none"/></pattern>{/if}
        {/each}
        <linearGradient id="{uid}-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".42" stop-color="#fff" stop-opacity=".16"/><stop offset=".62" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
        <linearGradient id="{uid}-gloss" x1="0" y1=".04" x2="1" y2=".7"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".2" stop-color="#fff" stop-opacity=".08"/><stop offset=".29" stop-color="#fff" stop-opacity=".07"/><stop offset=".34" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity=".12"/><stop offset=".52" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
        <linearGradient id="{uid}-matt" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
      </defs>
      {#each flat as part}
        {#if part.as==='floor'}
          <path class="floor" d={part.d}/>{#if part.stone!==null&&stones[part.stone]?.known}<path d={part.d} fill="url(#{uid}-s{part.stone})"/>{#if stones[part.stone]!.pale}<path class="pale" d={part.d} fill-opacity={stones[part.stone]!.pale}/>{/if}{#if stones[part.stone]!.relief}<path class="relief" d={part.d} fill="url(#{uid}-r{part.stone})"/>{/if}{/if}
          {#if part.joints}<path class="joints" d={part.joints}/>{/if}
        {:else}<path class="bed" d={part.d}/>{/if}
      {/each}
      <path class="shadow" d={card.shadow}/><path class="contact" d={card.contact}/>
      {#each raised as part}
        {#if part.as==='stone'}
          {@const stone=stones[part.stone]}{@const front=part.faces.at(-1)?.[1]??''}
          {#if part.shadow}<path class="shadow" d={part.shadow}/>{/if}
          <path d={part.faces.map(face=>face[1]).join('')} fill="url(#{uid}-s{part.stone})"/>
          {#if stone?.pale}<path class="pale" d={part.faces.map(face=>face[1]).join('')} fill-opacity={stone.pale}/>{/if}
          {#if stone?.relief}<path class="relief" d={part.faces.map(face=>face[1]).join('')} fill="url(#{uid}-r{part.stone})"/>{/if}
          {#each part.faces as [shade,d]}{#if shade}<path {d} fill={shade<0?'#0b0d0c':'#fff'} fill-opacity={Math.abs(shade)/(shade<0?100:150)}/>{/if}{/each}
          <path d={front} fill="url(#{uid}-{stone?.glossy?'gloss':'matt'})"/><path class="edge" d={front} stroke="url(#{uid}-edge)"/>
        {:else if part.as==='object'}
          {#if part.shadow}<path class="shadow" d={part.shadow}/>{/if}
          <g transform={matrix(part.at)}>{#each objectSymbol(part.shape,part.w,part.h,card.view) as piece}<path class="object {piece.tone}" d={piece.d} fill={piece.tone==='body'?objectColor(part.shape,part.color):undefined}/>{/each}</g>
        {:else}<path class={part.as} d={part.d}/>{/if}
      {/each}
      {#each card.texts as text}<g transform={matrix(text.at)}>{#if worded&&Letters&&text.rows}<Letters {text}/>{:else}<path class="letters" d={strokes(text)} stroke={text.color??inscriptionPreviewDefaults.color} stroke-width={text.heightMm*.42}/>{/if}</g>{/each}
    </svg>
  {:else if fallback}{@render fallback()}
  {:else}
    <svg class="empty" viewBox="0 0 80 60">{#if kind==='room_plan'}<path d="M19 13h42v34H42M31 47H19V13M31 47a11 11 0 0 1 11-11v11"/>{:else}<path d="M28 45V25a12 12 0 0 1 24 0v20M22 45h36v6H22z"/>{/if}</svg>
  {/if}
</span>

<style>
  .plan-image { --plan-shadow: light-dark(rgb(18 21 19 / .2), rgb(0 0 0 / .34)); --plan-contact: light-dark(rgb(12 14 13 / .42), rgb(0 0 0 / .55)); --plan-wall: light-dark(#4b4b50, #dadade); --plan-leaf: light-dark(#f8f8fa, #c9c9ce); --plan-edge: light-dark(#4b4b50, #dadade); --plan-floor: light-dark(#fafafc, #69696e);
    position: relative; display: block; flex: none; overflow: hidden; border-radius: var(--radius-mark, 4px); background: light-dark(#ececf0, #2e2e33); contain: strict; }
  .s { width: 80px; max-width: 100%; aspect-ratio: 4 / 3; }
  /* A room at the size of a row: filled floor, strong walls and light furniture, otherwise only a dark frame remains. */
  .s.top { --plan-floor: light-dark(#c9c9d0, #88888e); --plan-wall: light-dark(#3d3d42, #e8e8ec); }
  .s.top .wall { stroke: var(--plan-wall); stroke-width: 1.2px; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .s.top .object { stroke: none; }
  .s.top .object.body { fill: #fcfcfd; }
  .s.top .object:is(.line, .inner) { display: none; }
  .s.top .swing { display: none; }
  .m, .l { width: 100%; aspect-ratio: 4 / 3; border-radius: var(--radius-control, 8px); contain: paint; }
  .section { position: absolute; inset: 0; width: auto; aspect-ratio: auto; border-radius: inherit; background: none; }
  svg { display: block; width: 100%; height: 100%; isolation: isolate; }
  path { fill-rule: nonzero; }
  .shadow { fill: var(--plan-shadow); }
  .contact { fill: var(--plan-contact); stroke: var(--plan-contact); stroke-width: 1.4px; vector-effect: non-scaling-stroke; }
  /* Lengths of a filter count in the drawing's millimetres, so they follow its section. */
  .m .shadow, .l .shadow { filter: blur(calc(var(--u) * 4)); }
  .m .contact, .l .contact { filter: blur(calc(var(--u) * 1.4)); stroke-width: 3px; }
  .pale { fill: #e8e8e6; }
  .relief { mix-blend-mode: hard-light; opacity: .8; }
  .edge, .joints, .swing, .line { fill: none; vector-effect: non-scaling-stroke; }
  .edge { stroke-width: 1.2px; }
  .m .edge, .l .edge { stroke-width: 1.6px; }
  .floor, .gap { fill: var(--plan-floor); }
  .bed { fill: #6c6a55; }
  .joints { stroke: rgb(20 22 21 / .3); stroke-width: .6px; }
  .wall { fill: var(--plan-wall); }
  .glass { fill: #a9c6cd; stroke: #6f8a91; stroke-width: .5px; vector-effect: non-scaling-stroke; }
  .leaf { fill: var(--plan-leaf); stroke: var(--plan-edge); stroke-width: .6px; vector-effect: non-scaling-stroke; }
  .swing { stroke: var(--plan-edge); stroke-width: .7px; opacity: .6; }
  .object { stroke: rgb(20 22 21 / .42); stroke-width: .7px; vector-effect: non-scaling-stroke; }
  .inner { fill: rgb(20 24 22 / .13); }
  .dark { fill: #1d2021; }
  .metal { fill: #b9bdbd; }
  .light { fill: #fff4d6; }
  .line { stroke: rgb(20 22 21 / .4); stroke-width: .8px; }
  .letters { fill: none; opacity: .86; }
  .empty { padding: 0; }
  .empty path { fill: none; stroke: var(--muted); stroke-width: 1.5px; opacity: .55; vector-effect: non-scaling-stroke; }
</style>
