<script lang="ts">
 import{onMount}from'svelte';
 import type{DesignSnapshot,InscriptionElement}from'@schubert/contracts';
 import type{DesignView}from'@schubert/geometry';
 import{letteringLayout,letteringProjection,loadPlanningFont}from'./lettering-layout.ts';
 import'./planning-fonts.css';
 import{letteringWork}from'./plan-look.ts';
 let{snapshot,element,view,selected=false,pixelScale=1,writing=false,onselect,onpointerdown,onwrite}:{/** The text is being written on the stone right now. */writing?:boolean;/** Asks to write on the stone. */onwrite?:()=>void;snapshot:DesignSnapshot;element:InscriptionElement;view:DesignView;selected?:boolean;pixelScale?:number;onselect:(event:MouseEvent|KeyboardEvent)=>void;onpointerdown:(event:PointerEvent)=>void}=$props();
 let ready=$state(false),mounted=$state(false),failed=$state(false);onMount(()=>{mounted=true;return()=>{mounted=false;};});
 $effect(()=>{const key=element.previewFontKey;if(!mounted)return;let active=true;ready=false;failed=false;void loadPlanningFont(key).then(()=>{if(active)ready=true;}).catch(()=>{if(active)failed=true;});return()=>{active=false;};});
 const uid=$props.id(),work=$derived(letteringWork(element));
 const projection=$derived(letteringProjection(snapshot,element,view));
 const layout=$derived.by(()=>{const context=ready?document.createElement('canvas').getContext('2d'):null;return letteringLayout(snapshot,element,context?(text,size)=>{context.font=`400 ${size}px "${letteringLayout(snapshot,element).font.family}"`;return context.measureText(text).width;}:undefined);});
 /** Depth of cut or height of a letter as it shows from the front, never finer than the screen. */
 const edge=$derived(Math.min(pixelScale*2.2,Math.max(pixelScale*.7,layout.fontSize*.02)));
</script>
{#if projection}<g transform={projection} class="lettering-preview" class:selected role="button" tabindex="0" aria-label={`Inschrift verschieben: ${element.exactText}`} aria-pressed={selected} onclick={onselect} {onpointerdown} ondblclick={onwrite} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onselect(event);}}}>
 <title>{element.exactText} · Entwurfsschrift {layout.font.label}{layout.heightEstimated?' · Zeichenhöhe noch offen':''}{failed?' · Schriftdatei nicht verfügbar':''}</title>
{#if selected&&!writing}<!-- The frame has to show on dark and on light stone. --><rect x={layout.left-8*pixelScale} y={-layout.top-6*pixelScale} width={layout.width+16*pixelScale} height={layout.height+12*pixelScale} fill="none" stroke="#fff" stroke-width={pixelScale*4} rx={pixelScale*3} pointer-events="none"/>{/if}
 <rect class="lettering-hit" x={layout.left-8*pixelScale} y={-layout.top-6*pixelScale} width={layout.width+16*pixelScale} height={layout.height+12*pixelScale} fill="transparent" stroke={selected&&!writing?'#24594a':'none'} stroke-width={pixelScale*2} rx={pixelScale*3}/>
 <!-- Light falls from the upper left: cut letters are dark there and bright at the lower right, raised ones the other way round. -->
 <g transform={`scale(${layout.scale} 1)`} pointer-events="none" opacity={writing?0:1}>
  {#if work.raised}<use href="#{uid}" x={edge*2.6} y={edge*2.8} fill="#0b0c0a" opacity=".2"/><use href="#{uid}" x={edge*1.4} y={edge*1.5} fill="#0b0c0a" opacity=".38"/><use href="#{uid}" x={-edge*.7} y={-edge*.8} fill="#fff" opacity=".78"/>
  {:else}<use href="#{uid}" x={edge*.8} y={edge*.9} fill="#fff" opacity=".62"/><use href="#{uid}" x={-edge*.8} y={-edge*.9} fill="#0b0c0a" opacity=".6"/>{/if}
  <g fill={work.plain?'#14120e':layout.color} fill-opacity={work.plain?.42:1}><g id={uid}>{#each layout.rows as row}<text x="0" y={-row.baseline} text-anchor={layout.anchor} font-family={`"${layout.font.family}",serif`} font-size={layout.fontSize} font-weight="400">{row.text}</text>{/each}</g></g>
 </g>
 </g>{/if}
<style>.lettering-preview{cursor:grab;outline:none}.lettering-preview:focus-visible .lettering-hit{stroke:#24594a}.lettering-preview:active{cursor:grabbing}</style>
