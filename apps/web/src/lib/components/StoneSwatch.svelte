<script lang="ts">
  import {surfaceFinishLabel} from '@schubert/contracts';
  import {flatStone,isGlossy,paleness,reliefTile,stoneTile} from '#lib/studio3d/stone-tiles.ts';

  /**
   * A piece of stone in the light of the window: colour, grain and tool marks of the material record. With
   * `widthMm` × `heightMm` it is a slab in its true proportions, with `pxPerMm` all slabs share one scale. The
   * picture stands for the kind of stone; only `photo` shows a slab that is really there.
   */
  let {material=null,finish=null,widthMm=null,heightMm=null,thicknessMm=null,pxPerMm=null,photo=null,label='',purpose=null,grainPx=null}:{
    material?:any;finish?:string|null;widthMm?:number|string|null;heightMm?:number|string|null;thicknessMm?:number|string|null;
    pxPerMm?:number|null;/** Address of an own picture of this slab. */photo?:string|null;/** Spoken name where none stands beside it. */label?:string;purpose?:string|null;
    /** Size of the pattern in px per mm where no real scale is given. */grainPx?:number|null;
  }=$props();
  const stone=$derived(flatStone(material,finish,purpose)),tile=$derived(stoneTile(stone)),relief=$derived(reliefTile(stone.finish)),pale=$derived(paleness(stone.finish)),glossy=$derived(stone.known&&isGlossy(stone.finish));
  const w=$derived(Number(widthMm)),h=$derived(Number(heightMm)),slab=$derived(w>0&&h>0),scale=$derived(grainPx??(pxPerMm?Math.max(pxPerMm,.09):.34));
  // A repeated tile must not show as a grid: a second, larger layer of the same stone breaks the rhythm.
  const style=$derived([`--stone:${tile.color}`,tile.path?`--tile:url("${tile.path}")`:'',`--tile-size:${Math.max(24,tile.tileMm*scale).toFixed(1)}px`,relief?`--relief:url("${relief.path}")`:'',relief?`--relief-size:${Math.max(70,relief.tileMm*scale*1.5).toFixed(1)}px`:'',`--relief-strength:${relief?.strength??0}`,`--pale:${pale}`,
    slab&&pxPerMm?`width:${Math.max(4,w*pxPerMm).toFixed(1)}px;height:${Math.max(4,h*pxPerMm).toFixed(1)}px`:slab?`aspect-ratio:${w}/${h};width:100%`:'',thicknessMm&&pxPerMm?`--thick:${Math.max(1.5,Math.min(9,Number(thicknessMm)*pxPerMm)).toFixed(1)}px`:''].filter(Boolean).join(';'));
  const spoken=$derived(label?[label,surfaceFinishLabel(stone.finish),stone.known?'':'Farbe nicht hinterlegt'].filter(Boolean).join(', '):undefined);
</script>

<span class={['stone-swatch',{slab,photo:!!photo,relief:!!relief&&!photo,glossy:glossy&&!photo,thick:!!thicknessMm&&!!pxPerMm}]} {style} role={spoken?'img':undefined} aria-label={spoken} aria-hidden={spoken?undefined:'true'}>
  {#if photo}<img src={photo} alt="" loading="lazy" decoding="async"/>{:else}<span class="grain"></span><span class="marks"></span>{/if}<span class="light"></span>
</span>

<style>
  .stone-swatch { position: relative; display: block; flex: none; min-width: 0; width: 100%; height: 100%; overflow: hidden; border-radius: 2px; background-color: var(--stone); background-image: var(--tile, none); background-size: var(--tile-size) var(--tile-size); isolation: isolate; }
  /* A slab in the rack: its thickness recedes to the upper right, bright on top and dark at the side. */
  .thick { overflow: visible; margin: var(--thick) var(--thick) 0 0; box-shadow: 1px 2px 2px rgb(18 21 19 / .34), 6px 6px 14px rgb(18 21 19 / .2); }
  .thick::before, .thick::after { content: ''; position: absolute; background-color: var(--stone); background-image: linear-gradient(var(--side), var(--side)), var(--tile, none); background-size: auto, var(--tile-size) var(--tile-size); }
  .thick::before { --side: rgb(255 255 255 / .3); inset: auto 0 100%; height: var(--thick); transform: skewX(-45deg); transform-origin: 0 100%; }
  .thick::after { --side: rgb(0 0 0 / .46); inset: 0 auto 0 100%; width: var(--thick); transform: skewY(-45deg); transform-origin: 0 0; }
  span span, img { position: absolute; inset: 0; border-radius: inherit; }
  img { width: 100%; height: 100%; object-fit: cover; }
  .grain { background-image: var(--tile, none); background-size: calc(var(--tile-size) * 2.37) calc(var(--tile-size) * 2.37); background-position: 37% 61%; opacity: .42; }
  .grain::after { content: ''; position: absolute; inset: 0; background: #e8e8e6; opacity: var(--pale); }
  .marks { background-image: var(--relief, none); background-size: var(--relief-size) var(--relief-size); mix-blend-mode: hard-light; opacity: var(--relief-strength); }
  /* Light from the upper left: a bright and a dark edge, on polished stone the reflection of the window. */
  .light { box-shadow: inset 1px 1px 0 rgb(255 255 255 / .5), inset -1px -1px 0 rgb(0 0 0 / .3); background: linear-gradient(128deg, rgb(255 255 255 / .1), transparent 45%, rgb(0 0 0 / .1)); }
  .glossy .light { background: linear-gradient(118deg, rgb(255 255 255 / .24) 0, rgb(255 255 255 / .06) 20%, rgb(255 255 255 / .06) 27%, rgb(255 255 255 / .18) 32%, rgb(255 255 255 / .1) 42%, transparent 48%, rgb(0 0 0 / .12) 100%); }
  .photo .light { background: none; }
</style>
