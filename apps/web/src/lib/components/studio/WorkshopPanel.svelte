<script lang="ts">
  import type {DesignSnapshot} from '@schubert/contracts';
  import {workshopList} from '@schubert/geometry';
  import Icon from '../Icon.svelte';
  /** What the workshop needs per stone: finished size, faces, edges, cutouts and the weight to lift. */
  let {snapshot,materials=[],busy=false,onselect,onexport}:{snapshot:DesignSnapshot;materials?:any[];busy?:boolean;onselect:(id:string)=>void;onexport:(kind:'cutlist'|'dxf')=>void}=$props();
  const list=$derived(workshopList(snapshot,Object.fromEntries(materials.map(item=>[item.version_id??item.id,item])))),number=(value:string|null,digits=1)=>value===null?'offen':/^[\d.]+$/.test(value)?Number(value).toLocaleString('de-DE',{maximumFractionDigits:digits}):value;
</script>
<section class="workshop" aria-labelledby="workshop-title"><header><h2 id="workshop-title">Werkliste</h2>{#if list.rows.length}<p><strong>{number(list.weightKg,0)} kg</strong> Richtgewicht gesamt{#if list.heaviestKg}, schwerstes Teil {number(list.heaviestKg,0)} kg{/if}</p>{/if}</header>
  {#if list.rows.length}<ol>{#each list.rows as row (row.position)}<li><button type="button" onclick={()=>onselect(row.elementId)}><span class="workshop-head"><strong>{row.position}. {row.label}</strong><span>{row.weightKg===null?'Gewicht offen':number(row.weightKg)+' kg'}</span></span><span class="workshop-size">{number(row.lengthMm)} × {number(row.widthMm)} × {number(row.thicknessMm)} mm{row.pieces>1?`, ${row.pieces} Platten`:''}</span><span>{[row.material??'Material offen',...row.finishes].join(', ')}</span>{#each row.edges as edge}<span>Kante {edge.text}</span>{/each}{#each row.machining as item}<span>{item}</span>{/each}{#each row.notes as note}<small>{note}</small>{/each}</button></li>{/each}</ol>
    <div class="workshop-actions"><button type="button" class="btn small primary" disabled={busy} onclick={()=>onexport('cutlist')}><Icon name="download" size={15}/>Für Excel (CSV)</button><button type="button" class="btn small" disabled={busy} onclick={()=>onexport('dxf')}><Icon name="download" size={15}/>Bauteile 1:1 (DXF)</button></div>
    <p class="workshop-note">{list.estimatedDensity?'Ohne Datenblatt rechnet die Liste mit der üblichen Rohdichte der Gesteinsart. ':''}{list.withoutWeight?`${list.withoutWeight} ${list.withoutWeight===1?'Position hat':'Positionen haben'} noch kein Gewicht, weil Stärke oder Material fehlt. `:''}Vor Transport und Montage das Gewicht prüfen.</p>
  {:else}<p class="workshop-note">Sobald ein Stein oder ein Belag angelegt ist, stehen hier Maße, Kanten und Gewicht.</p>{/if}
</section>
<style>
  .workshop { margin-bottom: 26px; font-size: 14px; line-height: 1.5; } h2 { margin: 0; } header p { margin: 4px 0 14px; color: var(--muted); } header strong { color: var(--ink); font-size: 18px; }
  ol { display: grid; margin: 0; padding: 0; border-top: 1px solid var(--line); list-style: none; } li { border-bottom: 1px solid var(--line); } li button { display: grid; gap: 2px; width: 100%; padding: 12px 6px; border: 0; background: none; color: var(--ink); font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; } li button:hover { background: var(--wash); } li button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .workshop-head { display: flex; justify-content: space-between; gap: 12px; } .workshop-head span { flex: none; font-variant-numeric: tabular-nums; } .workshop-size { font-variant-numeric: tabular-nums; } small { color: var(--muted); font-size: 14px; }
  .workshop-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; } .workshop-note { margin: 12px 0 0; color: var(--muted); }
</style>
