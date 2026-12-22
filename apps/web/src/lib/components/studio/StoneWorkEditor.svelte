<script lang="ts">
  import {edgeProfile,edgeProfiles,surfaceFinishes,surfaceFinish,assumedFinish,type DesignOperation,type StonePieceElement} from '@schubert/contracts';
  import {arcSweep,contourBounds,contourEdges,edgeSide} from '@schubert/geometry';
  import LengthInput from './LengthInput.svelte';
  /** Finish and edges of one stone, chosen on its outline instead of by edge numbers. */
  let {stone,material=null,disabled=false,onchange}:{stone:StonePieceElement;material?:any;disabled?:boolean;onchange:(operations:DesignOperation[])=>void}=$props();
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
  const pad=$derived(Math.max(Number(box.width),Number(box.height))*.1),view=$derived(`${Number(box.minX)-pad} ${-Number(box.maxY)-pad} ${Number(box.width)+pad*2} ${Number(box.height)+pad*2}`);
  const set=(fields:Record<string,unknown>)=>onchange([{type:'set_stone_spec',elementId:stone.id,...fields} as DesignOperation]);
  function toggle(index:number){if(disabled)return;picked=chosen.includes(index)?chosen.filter(item=>item!==index):[...chosen,index];}
  function apply(profile:string,sizeMm?:string,bothSides=!!shared?.bothSides){const kept=profiles.filter(use=>!chosen.includes(use.edgeIndex)),type=edgeProfile(profile);set({edgeProfiles:type?[...kept,...chosen.map(edgeIndex=>({edgeIndex,profile:type.key as any,sizeMm:sizeMm||type.defaultMm,...(bothSides?{bothSides:true}:{})}))].sort((a,b)=>a.edgeIndex-b.edgeIndex):kept});}
</script>
<div class="stone-work">
  <h3>Oberfläche</h3>
  <label class="work-field"><span>Sichtfläche</span><select value={stone.surfaceFinish??''} {disabled} onchange={event=>set({surfaceFinish:event.currentTarget.value||null})}><option value="">Noch offen</option>{#each surfaceFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
  <p>{finishHint}</p>
  {#if heatRisk}<p class="work-warning" role="status">Flammen eignet sich nicht für {material?.properties?.stoneType??'dieses Gestein'}: Die Oberfläche kann ausbrechen oder verfärben. Üblich sind hier geschliffen, geledert oder gestockt.</p>{/if}
  <details><summary>Seiten und Rückseite{stone.sideFinish||stone.backFinish?`: ${[surfaceFinish(stone.sideFinish)?.label,surfaceFinish(stone.backFinish)?.label].filter(Boolean).join(', ')}`:''}</summary>
    <label class="work-field"><span>Seiten</span><select value={stone.sideFinish??''} {disabled} onchange={event=>set({sideFinish:event.currentTarget.value||null})}><option value="">Wie Sichtfläche</option>{#each surfaceFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
    <label class="work-field"><span>Rückseite</span><select value={stone.backFinish??''} {disabled} onchange={event=>set({backFinish:event.currentTarget.value||null})}><option value="">Gesägt, wenn nichts gewählt ist</option>{#each surfaceFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label></details>
  <h3>Kanten</h3>
  <p>Kanten im Umriss antippen und Profil wählen.</p>
  <svg class="work-outline" viewBox={view} role="group" aria-label="Kanten auswählen">
    <path d={edges.map((_,index)=>path(index)).join('')} class="work-shape"/>
    {#each edges as _,index}{@const use=profiles.find(item=>item.edgeIndex===index)}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g role="button" tabindex={disabled?-1:0} aria-pressed={chosen.includes(index)} aria-label={`Kante ${index+1}, ${edgeSide(stone.finishedContour,index)}${use?', '+edgeProfile(use.profile)?.label:''}`} class:worked={!!use} class:picked={chosen.includes(index)} onclick={()=>toggle(index)} onkeydown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();toggle(index);}}}><path class="work-hit" d={path(index)}/><path class="work-edge" d={path(index)}/></g>{/each}
  </svg>
  <div class="work-actions"><button type="button" class="btn small" {disabled} onclick={()=>picked=chosen.length===outer.length?[]:[...outer]}>{chosen.length===outer.length?'Auswahl aufheben':'Alle Außenkanten'}</button><span>{chosen.length?`${chosen.length} ${chosen.length===1?'Kante':'Kanten'} gewählt`:'Keine Kante gewählt'}</span></div>
  {#if chosen.length}<label class="work-field"><span>Kantenprofil</span><select value={shared===undefined?'mixed':shared?.profile??''} {disabled} onchange={event=>apply(event.currentTarget.value)}>{#if shared===undefined}<option value="mixed" disabled>Verschiedene Profile</option>{/if}<option value="">Kein Profil</option>{#each edgeProfiles as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
    {#if current}<p>{current.hint}</p>{#if current.sized}<label class="work-field"><span>Größe</span><LengthInput value={shared!.sizeMm} {disabled} onchange={event=>{if(Number(event.currentTarget.value)>0)apply(current.key,event.currentTarget.value);}}/></label>{/if}{#if !['half_round','rock_face','sharp'].includes(current.key)}<label class="work-check"><input type="checkbox" checked={!!shared!.bothSides} {disabled} onchange={event=>apply(current.key,shared!.sizeMm,event.currentTarget.checked)}/>Auch an der Unterkante</label>{/if}{/if}{/if}
  {#if summary.length}<ul>{#each summary as [text,sides]}<li><strong>{text}</strong><span>{sides.length===outer.length?'alle Außenkanten':sides.join(', ')}</span></li>{/each}</ul>{/if}
</div>
<style>
  .stone-work { font-size: 14px; line-height: 1.55; } h3 { margin: 0 0 10px; font-size: 14px; font-weight: 600; } h3:not(:first-child) { margin-top: 22px; }
  p { margin: 6px 0 12px; color: var(--muted); } .work-warning { padding: 10px 12px; border-radius: var(--radius-control); background: var(--warning-wash); color: var(--warning); }
  .work-field { display: grid; grid-template-columns: minmax(0, 104px) minmax(0, 1fr); align-items: center; gap: 10px; margin: 0 0 8px; font-weight: 500; } .work-field select { width: 100%; min-width: 0; min-height: 42px; padding: 7px 10px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper); color: var(--ink); font: inherit; font-weight: 400; }
  details { margin: 4px 0; } summary { min-height: 34px; color: var(--forest); font-weight: 500; cursor: pointer; }
  .work-outline { display: block; width: 100%; max-height: 210px; border-radius: var(--radius-control); background: var(--wash); touch-action: manipulation; } .work-shape { fill: var(--paper); stroke: none; }
  .work-outline g { cursor: pointer; outline: none; } .work-outline path { vector-effect: non-scaling-stroke; } .work-hit { fill: none; stroke: transparent; stroke-width: 26; } .work-edge { fill: none; stroke: var(--muted); stroke-width: 2; pointer-events: none; }
  .worked .work-edge { stroke: var(--bronze); stroke-width: 5; } .work-outline g:hover .work-edge { stroke: var(--forest); stroke-width: 4; } .picked .work-edge { stroke: var(--forest) !important; stroke-width: 8 !important; } .work-outline g:focus-visible .work-edge { stroke: var(--forest); stroke-width: 9; stroke-dasharray: 8 4; }
  .work-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin: 10px 0 14px; color: var(--muted); }
  .work-check { display: flex; align-items: center; gap: 9px; min-height: 40px; } .work-check input { width: 18px; height: 18px; accent-color: var(--forest); }
  ul { display: grid; gap: 6px; margin: 12px 0 0; padding: 12px 0 0; border-top: 1px solid var(--line-soft, var(--line)); list-style: none; } li { display: flex; justify-content: space-between; gap: 12px; } li span { color: var(--muted); text-align: right; }
  @media (max-width: 760px) { .work-field select { min-height: 48px; font-size: 16px; } .work-outline { max-height: 260px; } }
</style>
