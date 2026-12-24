<script lang="ts">
  import {edgeProfile,edgeProfiles,surfaceFinishes,surfaceFinish,assumedFinish,type DesignOperation,type StonePieceElement} from '@schubert/contracts';
  import {arcSweep,contourBounds,contourEdges,edgeSide} from '@schubert/geometry';
  import './part-forms.css';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import LengthInput from './LengthInput.svelte';
  /** Finish and edges of one stone, chosen on its outline instead of by edge numbers. */
  let {stone,material=null,disabled=false,onchange}:{stone:StonePieceElement;material?:any;disabled?:boolean;onchange:(operations:DesignOperation[])=>void}=$props();
  const units=usePlanningUnits();
  let picked=$state<number[]>([]);
  const family=$derived(String(material?.properties?.family??'').toLowerCase()),edges=$derived(contourEdges(stone.finishedContour)),box=$derived(contourBounds(stone.finishedContour)),profiles=$derived(stone.edgeProfiles??[]);
  const outer=$derived(edges.slice(0,stone.finishedContour.outer.length).map((_,index)=>index)),chosen=$derived(picked.filter(index=>index<edges.length)),uses=$derived(chosen.map(index=>profiles.find(use=>use.edgeIndex===index)??null));
  const shared=$derived(uses.length&&uses.every(use=>use?.profile===uses[0]?.profile&&use?.sizeMm===uses[0]?.sizeMm&&!!use?.bothSides===!!uses[0]?.bothSides)?uses[0]:undefined),current=$derived(edgeProfile(shared?.profile));
  const finishHint=$derived(surfaceFinish(stone.surfaceFinish)?.hint??`Noch offen. In 3D erscheint der Stein ${surfaceFinish(assumedFinish(family,stone.purpose))!.label.toLowerCase()}.`),heatRisk=$derived([stone.surfaceFinish,stone.sideFinish,stone.backFinish].includes('flamed')&&['marmor','kalkstein','travertin','onyx','sandstein'].includes(family));
  const summary=$derived([...profiles.reduce((map,use)=>{const profile=edgeProfile(use.profile);if(profile&&edges[use.edgeIndex]){const key=profile.label+(profile.sized?` ${Number(use.sizeMm).toLocaleString('de-DE')} mm`:'')+(use.bothSides?', beidseitig':'');map.set(key,[...(map.get(key)??[]),edgeSide(stone.finishedContour,use.edgeIndex)]);}return map;},new Map<string,string[]>())]);
  const n=(value:string)=>Number(value).toFixed(2);
  function path(index:number){const edge=edges[index]!;if(edge.kind==='line')return`M${n(edge.from.xMm)} ${n(String(-Number(edge.from.yMm)))}L${n(edge.to.xMm)} ${n(String(-Number(edge.to.yMm)))}`;
    const r=Math.hypot(Number(edge.from.xMm)-Number(edge.center.xMm),Number(edge.from.yMm)-Number(edge.center.yMm)),sweep=arcSweep(edge),start=Math.atan2(Number(edge.from.yMm)-Number(edge.center.yMm),Number(edge.from.xMm)-Number(edge.center.xMm)),middle=start+sweep/2,mx=Number(edge.center.xMm)+r*Math.cos(middle),my=Number(edge.center.yMm)+r*Math.sin(middle),flag=sweep>0?0:1;
    return`M${n(edge.from.xMm)} ${-Number(edge.from.yMm)}A${r} ${r} 0 0 ${flag} ${mx.toFixed(2)} ${(-my).toFixed(2)}A${r} ${r} 0 0 ${flag} ${n(edge.to.xMm)} ${-Number(edge.to.yMm)}`;}
  /** One closed outline per ring, so the face of the stone is filled; holes stay open. */
  const face=$derived(edges.map((edge,index)=>{const last=edges[index-1];return last&&last.to.xMm===edge.from.xMm&&last.to.yMm===edge.from.yMm?path(index).replace(/^M[^LA]+/,''):path(index);}).join(''));
  const pad=$derived(Math.max(Number(box.width),Number(box.height))*.1),view=$derived(`${Number(box.minX)-pad} ${-Number(box.maxY)-pad} ${Number(box.width)+pad*2} ${Number(box.height)+pad*2}`);
  const set=(fields:Record<string,unknown>)=>onchange([{type:'set_stone_spec',elementId:stone.id,...fields} as DesignOperation]);
  function toggle(index:number){if(disabled)return;picked=chosen.includes(index)?chosen.filter(item=>item!==index):[...chosen,index];}
  function apply(profile:string,sizeMm?:string,bothSides=!!shared?.bothSides){const kept=profiles.filter(use=>!chosen.includes(use.edgeIndex)),type=edgeProfile(profile);set({edgeProfiles:type?[...kept,...chosen.map(edgeIndex=>({edgeIndex,profile:type.key as any,sizeMm:sizeMm||type.defaultMm,...(bothSides?{bothSides:true}:{})}))].sort((a,b)=>a.edgeIndex-b.edgeIndex):kept});}
</script>
<div class="stone-work part-form sheet">
  <section><h3>Oberfläche</h3>
    <label class="line-field"><span>Sichtfläche</span><select value={stone.surfaceFinish??''} {disabled} onchange={event=>set({surfaceFinish:event.currentTarget.value||null})}><option value="">Noch offen</option>{#each surfaceFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
    <p class="quiet">{finishHint}</p>
    {#if heatRisk}<p class="message warn" role="status">Flammen eignet sich nicht für {material?.properties?.stoneType??'dieses Gestein'}: Die Oberfläche kann ausbrechen oder verfärben. Üblich sind hier geschliffen, geledert oder gestockt.</p>{/if}
    <details class="more"><summary>Seiten und Rückseite{stone.sideFinish||stone.backFinish?`: ${[surfaceFinish(stone.sideFinish)?.label,surfaceFinish(stone.backFinish)?.label].filter(Boolean).join(', ')}`:''}</summary><div>
      <label class="line-field"><span>Seiten</span><select value={stone.sideFinish??''} {disabled} onchange={event=>set({sideFinish:event.currentTarget.value||null})}><option value="">Wie Sichtfläche</option>{#each surfaceFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
      <label class="line-field"><span>Rückseite</span><select value={stone.backFinish??''} {disabled} onchange={event=>set({backFinish:event.currentTarget.value||null})}><option value="">Gesägt</option>{#each surfaceFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label></div></details></section>
  <section><h3>Kanten</h3>
    <svg class="work-outline" viewBox={view} role="group" aria-label="Kanten auswählen">
      <path d={face} class="work-shape" fill-rule="evenodd"/>
      {#each edges as _,index}{@const use=profiles.find(item=>item.edgeIndex===index)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g role="button" tabindex={disabled?-1:0} aria-pressed={chosen.includes(index)} aria-label={`Kante ${index+1}, ${edgeSide(stone.finishedContour,index)}${use?', '+edgeProfile(use.profile)?.label:''}`} class:worked={!!use} class:picked={chosen.includes(index)} onclick={()=>toggle(index)} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();toggle(index);}}}><path class="work-hit" d={path(index)}/><path class="work-edge" d={path(index)}/></g>{/each}
    </svg>
    <div class="row between"><span class="quiet" role="status">{chosen.length?`${chosen.length} ${chosen.length===1?'Kante':'Kanten'} gewählt`:'Kante im Bild antippen'}</span><button type="button" class="btn small" {disabled} onclick={()=>picked=chosen.length===outer.length?[]:[...outer]}>{chosen.length===outer.length?'Auswahl aufheben':'Alle Außenkanten'}</button></div>
    {#if chosen.length}<label class="line-field"><span>Kantenprofil</span><select value={shared===undefined?'mixed':shared?.profile??''} {disabled} onchange={event=>apply(event.currentTarget.value)}>{#if shared===undefined}<option value="mixed" disabled>Verschiedene Profile</option>{/if}<option value="">Kein Profil</option>{#each edgeProfiles as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
      {#if current}<p class="quiet">{current.hint}</p>{#if current.sized}<label class="line-field"><span>Größe ({units.unit})</span><LengthInput value={shared!.sizeMm} {disabled} onchange={event=>{if(Number(event.currentTarget.value)>0)apply(current.key,event.currentTarget.value);}}/></label>{/if}{#if !['half_round','rock_face','sharp'].includes(current.key)}<label class="tick"><input type="checkbox" checked={!!shared!.bothSides} {disabled} onchange={event=>apply(current.key,shared!.sizeMm,event.currentTarget.checked)}/><span>Auch an der Unterkante</span></label>{/if}{/if}{/if}
    {#if summary.length}<ul>{#each summary as [text,sides]}<li><strong>{text}</strong><span>{sides.length===outer.length?'alle Außenkanten':sides.join(', ')}</span></li>{/each}</ul>{/if}</section>
</div>
<style>
  section { display: grid; gap: 12px; min-width: 0; } .between { justify-content: space-between; }
  /* The stone lies on the bench; a worked edge is bronze, the chosen one green. */
  .work-outline { display: block; width: 100%; max-height: 260px; border-radius: var(--radius-control); background: var(--canvas); touch-action: manipulation; } .work-shape { fill: var(--surface-raised); stroke: none; filter: drop-shadow(0 6px 8px rgb(29 31 30 / .16)); }
  .work-outline g { cursor: pointer; outline: none; } .work-outline path { vector-effect: non-scaling-stroke; } .work-hit { fill: none; stroke: transparent; stroke-width: 44; stroke-linecap: butt; pointer-events: stroke; } .work-edge { fill: none; stroke: color-mix(in srgb, var(--ink) 55%, transparent); stroke-width: 2; stroke-linecap: round; pointer-events: none; }
  .worked .work-edge { stroke: var(--bronze); stroke-width: 5; } .work-outline g:hover .work-edge { stroke: var(--forest); stroke-width: 4; } .picked .work-edge { stroke: var(--forest) !important; stroke-width: 7 !important; } .work-outline g:focus-visible .work-edge { stroke: var(--forest); stroke-width: 9; stroke-dasharray: 8 6; }
  ul { display: grid; margin: 0; padding: 0; list-style: none; } li { display: flex; justify-content: space-between; gap: 14px; padding: 9px 0; border-top: 1px solid var(--line-soft); } li strong { font-weight: 550; } li span { color: var(--muted); text-align: right; }
</style>
