<script lang="ts">
  import {onMount,untrack} from 'svelte';
  import {invalidateAll} from '$app/navigation';
  import type {Contour} from '@schubert/contracts';
  import {contourParts,contourBounds,lengthInput,sampleRing,parseMillimetres} from '@schubert/geometry';
  import {command} from '#lib/client/api.ts';
  import {uploadOriginal} from '#lib/client/uploads.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import Icon from '../Icon.svelte';
  import LengthInput from './LengthInput.svelte';
  import StageDialog from './StageDialog.svelte';
  import FileDrop from './FileDrop.svelte';
  /** Takes the shape of a stone from a drawing file. The person names the unit; the shape is shown with its size before it goes into the plan. */
  let {documents=[],planningProjectId,initialSourceVersion='',initialUnit='',onapply,onclose}:{documents?:any[];planningProjectId:string;initialSourceVersion?:string;initialUnit?:string;onapply:(contour:Contour)=>void;onclose:()=>void}=$props();
  const units=usePlanningUnits();
  let sourceVersion=$state(''),unit=$state(''),unitConfirmed=$state(false),tolerance=$state(''),report:any=$state(null),selectedPart=$state('all'),busy=$state(false),error=$state('');
  let waiting=$state<{name:string;version:string}|null>(null),looks=$state(0);
  const unitNames:Record<string,[string,string]>={mm:['Millimeter','Millimetern'],cm:['Zentimeter','Zentimetern'],m:['Meter','Metern'],in:['Zoll','Zoll']};
  const sources=$derived(documents.filter(d=>['image/svg+xml','application/dxf','image/vnd.dxf','application/x-dxf'].includes(d.mime_type)||/\.(svg|dxf)$/i.test(d.name??d.original_name??''))),source=$derived(sources.find(d=>(d.version_id??d.id)===sourceVersion));
  const parts=$derived(report?.contour?contourParts(report.contour):[]),bounds=$derived(report?.contour?contourBounds(report.contour):{minX:'0',maxY:'100',width:'100',height:'100'});
  const box=$derived.by(()=>{const x=Number(bounds.minX),y=-Number(bounds.maxY),w=Number(bounds.width),h=Number(bounds.height),far=Math.max(w,h)||1;return{x,y,w,h,far,view:`${x-far*.08} ${y-far*.08} ${w+far*.34} ${h+far*.24}`};});
  const size=(value:unknown)=>`${lengthInput(String(value),units.unit)}\u00a0${units.unit}`;
  onMount(()=>{sourceVersion=initialSourceVersion;unit=initialUnit;});
  $effect(()=>{if(!waiting||looks>=5)return;const timer=setTimeout(()=>void lookAgain(),3000*1.7**looks);return()=>clearTimeout(timer);});
  $effect(()=>{const arrived=waiting?.version&&sources.some(d=>(d.version_id??d.id)===waiting!.version)?waiting.version:'';if(arrived)untrack(()=>{waiting=null;choose(arrived);});});
  function reset(){report=null;unitConfirmed=false;error='';}
  function choose(version:string){sourceVersion=version;reset();}
  async function upload(file:File){if(!/\.(svg|dxf)$/i.test(file.name)||file.size>8*1024*1024){error='Bitte eine SVG- oder DXF-Datei bis 8 MB wählen.';return;}busy=true;error='';try{const result=await uploadOriginal(file,'planning_project',planningProjectId);waiting={name:file.name,version:result.current_version_id??''};looks=0;await invalidateAll();}catch(e){error=(e as Error).message;}finally{busy=false;}}
  async function lookAgain(){looks++;try{await invalidateAll();}catch(problem){error=(problem as Error).message;}}
  async function inspect(){busy=true;error='';report=null;try{const t=parseMillimetres(tolerance);if(!t)throw Error('Wählen Sie eine Abweichung zwischen 0,02 und 5 mm.');report=await command('planning.outline.inspect',undefined,{document_version_id:sourceVersion,source_unit:unit,unit_confirmed:unitConfirmed,tolerance_mm:t});selectedPart='all';}catch(e){error=(e as Error).message;}finally{busy=false;}}
  function path(part:Pick<Contour,'outer'|'holes'>){return[part.outer,...part.holes].map(r=>sampleRing(r,.02).map((p,i)=>`${i?'L':'M'}${p.xMm} ${-Number(p.yMm)}`).join(' ')+' Z').join(' ');}
  function apply(){error='';try{if(!report?.contour)return;let contour:Contour=structuredClone($state.snapshot(report.contour));if(selectedPart!=='all'){const index=Number(selectedPart);contour={...structuredClone(parts[index]),importProvenance:{...contour.importProvenance!,selectedPartIndex:index}};}onapply(contour);onclose();}catch(problem){error=(problem as Error).message;}}
  const missing=$derived(!sourceVersion?'Wählen Sie zuerst eine Datei.':!unit?'Wählen Sie noch die Einheit der Datei.':!unitConfirmed?'Bestätigen Sie noch die Einheit.':!tolerance.trim()?'Wählen Sie noch, wie genau Rundungen folgen sollen.':'');
</script>

{#snippet file(item:any)}<button type="button" class="file" onclick={()=>choose(item.version_id??item.id)} disabled={busy}><Icon name="file" size={22}/><span>{item.name??item.original_name}{#if item.status&&item.status!=='available'}<small>Wird noch geprüft</small>{/if}</span></button>{/snippet}

<StageDialog id="outline-import-title" title="Form aus Datei übernehmen" note={sourceVersion?'':'Für Zeichnungen als SVG oder DXF, zum Beispiel vom Hersteller oder aus der CNC.'} locked={busy} {onclose}>
  {#snippet stage()}
    {#if report}
      <svg class="shape" viewBox={box.view} role="img" aria-label={`Form in echter Größe, ${size(report.boundsMm.width)} breit und ${size(report.boundsMm.height)} hoch`}>
        {#each parts as part,index}<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions --><path d={path(part)} class:taken={selectedPart==='all'||selectedPart===String(index)} stroke-width={box.far/320} fill-rule="evenodd" onclick={()=>{if(parts.length>1)selectedPart=selectedPart===String(index)?'all':String(index);}}/>{/each}
        <g class="size" stroke-width={box.far/520} font-size={box.far/22}><path d={`M${box.x} ${box.y+box.h+box.far*.055}h${box.w}m0 ${-box.far*.015}v${box.far*.03}M${box.x} ${box.y+box.h+box.far*.04}v${box.far*.03}M${box.x+box.w+box.far*.055} ${box.y}v${box.h}m${-box.far*.015} 0h${box.far*.03}M${box.x+box.w+box.far*.04} ${box.y}h${box.far*.03}`}/><text x={box.x+box.w/2} y={box.y+box.h+box.far*.12} text-anchor="middle">{size(report.boundsMm.width)}</text><text x={box.x+box.w+box.far*.08} y={box.y+box.h/2+box.far*.015}>{size(report.boundsMm.height)}</text></g>
      </svg>
    {:else if waiting}<div class="wait" role="status"><div class="blank"></div><p><strong>{waiting.name}</strong> ist gespeichert und wird geprüft. Danach geht es hier weiter.</p>{#if looks>=5}<button type="button" class="btn" onclick={()=>{looks=0;void lookAgain();}}>Jetzt nachsehen</button>{/if}</div>
    {:else if sourceVersion}<div class="wait"><svg class="hint" viewBox="0 0 160 120" aria-hidden="true"><path d="M30 104V46C30 18 52 10 80 10s50 8 50 36v58Z"/><path class="thin" d="M30 113h100M30 109v8M130 109v8M141 10v94M137 10h8M137 104h8"/></svg><p>{busy?'Die Form wird gelesen …':'Hier sehen Sie gleich die Form mit ihrer Größe. '+(missing||'Weiter mit „Form ansehen“.')}</p></div>
    {:else}<div class="start"><FileDrop big label="Zeichnung als SVG oder DXF auswählen" title="Zeichnung hier ablegen" hint="Oder antippen und auswählen. SVG oder DXF bis 8 MB." accept=".svg,.dxf,image/svg+xml,application/dxf" {busy} onfile={item=>void upload(item)}/></div>{/if}
  {/snippet}

  {#if error}<p class="message stop" role="alert"><Icon name="alert" size={18}/>{error}</p>{/if}
  {#if !sourceVersion}
    <h3>{sources.length?'Oder eine vorhandene Datei':'Noch keine Datei da'}</h3>
    {#if sources.length}<div class="files" role="group" aria-label="Vorhandene Dateien">{#each sources as item (item.version_id??item.id)}{@render file(item)}{/each}</div>{:else}<p class="quiet">Legen Sie zuerst eine Zeichnung ab. Sie bleibt bei dieser Planung gespeichert.</p>{/if}
  {:else}
    <div id="outline-source" class="chosen" data-source-version={sourceVersion}><Icon name="file" size={22}/><span><small>Datei</small><strong>{source?.name??source?.original_name??'Gespeicherte Datei'}</strong></span><button type="button" class="text-link" disabled={busy} onclick={()=>choose('')}>Andere Datei</button></div>
    <fieldset class="picks" disabled={busy}><legend>In welcher Einheit ist die Datei gezeichnet?</legend><div>{#each Object.entries(unitNames) as [key,[name]]}<label><input type="radio" name="outline-unit" value={key} bind:group={unit} onchange={reset}/><span>{name}</span></label>{/each}</div></fieldset>
    {#if unit}<label class="tick confirm"><input type="checkbox" bind:checked={unitConfirmed} disabled={busy} onchange={()=>report=null}/><span>Ja, ich habe nachgesehen: Die Datei ist in {unitNames[unit]?.[1]??unit} gezeichnet</span></label>{/if}
    <div class="allow"><span id="outline-allow">Wie genau sollen Rundungen folgen?</span><div role="group" aria-labelledby="outline-allow">{#each ['0.05','0.1','0.5'] as value}<button type="button" aria-pressed={!!tolerance&&Number(tolerance)===Number(value)} disabled={busy} onclick={()=>{tolerance=value;report=null;}}>{lengthInput(value,'mm')} mm</button>{/each}<LengthInput bind:value={tolerance} placeholder={units.unit} aria-label={`Erlaubte Abweichung (${units.unit})`} oninput={()=>report=null} disabled={busy}/></div><p class="quiet">Je kleiner, desto genauer. 0,1 mm sieht man am Stein nicht.</p></div>
    {#if report}
      {#if parts.length>1}<fieldset class="picks"><legend>Was soll übernommen werden?</legend><div><label><input type="radio" name="outline-part" value="all" bind:group={selectedPart}/><span>Alle {parts.length} Teile</span></label>{#each parts as part,index}<label><input type="radio" name="outline-part" value={String(index)} bind:group={selectedPart}/><span>Teil {index+1}{part.holes.length?` mit ${part.holes.length} ${part.holes.length===1?'Loch':'Löchern'}`:''}</span></label>{/each}</div></fieldset>{/if}
      <p class="message"><Icon name="check" size={18}/>{report.componentCount===1?'Eine Form':report.componentCount+' Formen'}{report.holeCount?` mit ${report.holeCount} ${report.holeCount===1?'Loch':'Löchern'}`:''} gefunden.{report.approximated?` Geschwungene Linien sind auf ${lengthInput(String(report.curveErrorBoundMm),'mm')} mm genau.`:' Alle Linien sind genau übernommen.'}</p>
      <details class="more"><summary>Genaueres zur Datei</summary><div><p class="quiet">{report.edgeCount} Linien, umgerechnet von {report.sourceUnit} in mm. Gelesen mit {report.parserVersion}.</p>{#each report.warnings as warning}<p class="quiet">{warning}</p>{/each}<p class="quiet hash">Prüfsumme der Datei: {report.sourceContentHash}</p></div></details>
    {/if}
  {/if}

  {#snippet foot()}
    <p>{report?'Vergleichen Sie die Größe mit der Zeichnung. Ein Aufmaß ersetzt sie nicht.':missing||'Danach sehen Sie die Form mit ihrer Größe.'}</p>
    {#if report}<button type="button" class="btn primary" onclick={apply} disabled={busy}>Form übernehmen</button>{:else}<button type="button" class="btn primary" onclick={inspect} disabled={busy||!!missing}>{busy?'Einen Moment …':'Form ansehen'}</button>{/if}
  {/snippet}
</StageDialog>

<style>
  .shape { flex: 1; width: calc(100% - 48px); min-height: 0; margin: 24px; box-sizing: border-box; border-radius: 3px; background: #fff; color-scheme: light; box-shadow: 0 1px 2px #1d1f1e2e, 3px 10px 26px #1d1f1e26; }
  .shape > path { fill: #eceae5; stroke: #8d8a83; transition: fill var(--move-fast) var(--ease); } .shape > path.taken { fill: #c6c6cc; stroke: #24594a; }
  .size path { fill: none; stroke: #1c1d1c; } .size text { fill: #1c1d1c; font-family: var(--font-display); font-weight: 620; }
  .start { flex: 1; min-height: 0; padding: 28px; }
  .wait { display: grid; flex: 1; place-content: center; justify-items: center; gap: 20px; padding: 28px; text-align: center; } .wait p { max-width: 44ch; margin: 0; font-size: 1.0625rem; line-height: 1.5; overflow-wrap: anywhere; }
  .hint { width: 170px; fill: var(--surface-raised); stroke: var(--muted); stroke-width: 1.6; stroke-dasharray: 4 4; } .hint .thin { fill: none; stroke-width: 1; stroke-dasharray: none; }
  .blank { width: 120px; aspect-ratio: 1 / 1.2; border-radius: 3px; background: linear-gradient(100deg, transparent 38%, rgb(255 255 255 / .75) 50%, transparent 62%) 0 0 / 260% 100% no-repeat, #d9d9de; box-shadow: var(--contact); animation: read-page 1.6s linear infinite; } @keyframes read-page { from { background-position: 130% 0, 0 0; } to { background-position: -60% 0, 0 0; } }
  .files { display: grid; gap: 2px; margin: 0 -10px; } .file { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 10px; border-radius: var(--radius-control); text-align: left; font-size: 1rem; line-height: 1.35; overflow-wrap: anywhere; } .file > :global(svg), .chosen > :global(svg) { flex: none; color: var(--muted); } .file small { display: block; color: var(--muted); font-size: var(--type-note); }
  @media (hover: hover) { .file:hover:not(:disabled) { background: var(--wash); } }
  .chosen { display: flex; align-items: center; gap: 12px; } .chosen span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .chosen small { display: block; color: var(--muted); font-size: var(--type-note); } .chosen strong { font-weight: 600; } .text-link { flex: none; min-height: 44px; }
  .confirm { margin-top: -12px; }
  .allow { display: grid; gap: 8px; } .allow > span { font-weight: 550; } .allow > div { display: grid; grid-template-columns: repeat(3, auto) minmax(80px, 1fr); gap: 8px; } .allow button { min-height: 48px; padding: 6px 10px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); font-size: 1rem; white-space: nowrap; } .allow button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); color: var(--forest); font-weight: 600; }
  .hash { overflow-wrap: anywhere; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (max-width: 860px) { .shape { width: calc(100% - 24px); margin: 12px; } .start { padding: 16px; } .hint { width: 120px; } .allow > div { grid-template-columns: repeat(3, 1fr); } .allow > div > :global(input) { grid-column: 1 / -1; } }
  @media (prefers-reduced-motion: reduce) { .blank { animation: none; } }
</style>
