<script lang="ts">
  import {onDestroy,onMount} from 'svelte';
  import {isMakerSource,objectShape,sourceLinkLabel,tileFormats,wallCoverings} from '@schubert/contracts';
  import {lengthInput} from '@schubert/geometry';
  import {command,request} from '#lib/client/api.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import ReferencePicker from '../ReferencePicker.svelte';
  import ManufacturerLookup from '../ManufacturerLookup.svelte';
  import Icon from '../Icon.svelte';
  import './part-forms.css';
  import LengthInput from './LengthInput.svelte';
  import OwnProductForm from './OwnProductForm.svelte';
  import ShapeIcon from './ShapeIcon.svelte';
  import {productShape} from './catalog-reference.ts';
  type Refinement={kind:'maker'|'type'|'series';label:string;count:number;add:string};
  type Choice={id:string|null;builtInKey?:string;name:string;[key:string]:any};
  let{id,value='',initial=[],allowEmpty=true,shape=null,shapeKeys=[],onshape=null,canAdd=true,engaged=$bindable(false),onchange}:{/** Without the right to plan, only stored products can be looked up. */canAdd?:boolean;/** The dialog steps back while somebody searches or enters an own product. */engaged?:boolean;id:string;value?:string;initial?:any[];allowEmpty?:boolean;/** Limits the products to one neutral form. */shape?:string|null;/** Neutral forms that may be offered beside products. */shapeKeys?:string[];onshape?:((key:string)=>void)|null;onchange:(value:string)=>void}=$props();
  const units=usePlanningUnits();
  let query=$state(''),searched=$state(''),manufacturer=$state(''),maxWidth=$state(''),maxDepth=$state(''),availability=$state('all'),found:Choice[]=$state([]),known:Choice[]=$state([]),formKeys:string[]=$state([]),corrected=$state<string|null>(null),busy=$state(false),error=$state(''),more=$state(false),own=$state(false),changing=$state(false),adopting=$state(''),resetCount=$state(0),makersOpen=$state(false),limited=$state(true),show=$state(30),total:number|null=$state(null),refine:Refinement[]=$state([]),allOf:string[]=$state([]),brands:Refinement[]=$state([]),browsing=$state(false),recent:Choice[]=$state([]);
  const refineNames={maker:'Marke',type:'Art',series:'Serie'};
  let timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
  const seeded=$derived(initial.map(p=>({...p,id:p.product_variant_version_id??p.version_id??p.id,name:p.name??p.manufacturer_sku??p.sku??'Produktstand'}) as Choice));
  const selected=$derived(value?[...found,...known,...seeded].find(p=>p.id===value)??null:null);
  const onlyShape=$derived(shape&&limited?shape:null);
  const active=$derived(!!(query.trim()||manufacturer||maxWidth||maxDepth||availability!=='all'||onlyShape));
  const availabilityNames:Record<string,string>={available:'Laut gültiger Auskunft verfügbar',limited:'Laut gültiger Auskunft begrenzt verfügbar',unavailable:'Laut gültiger Auskunft nicht verfügbar'};
  const size=(product:Choice)=>[product.width_mm,product.depth_mm,product.height_mm].map(item=>item===null||item===undefined?null:lengthInput(String(Number(item)),units.unit)).filter(Boolean).join(' × ')+' '+units.unit+(product.height_mm===null||product.height_mm===undefined?', Höhe offen':'');
  /** Stored names repeat brand, title and article number; one mention is enough. */
  function productName(product:Choice){const parts=[...new Set(String(product.name).split(' · ').map(part=>part.trim()))].filter(part=>part&&part!==product.manufacturer_sku&&!part.startsWith('Kataloggrundmodell')),name=parts.filter((part,i)=>!parts.some((other,j)=>j!==i&&(other.length>part.length||j<i)&&other.includes(part))).join(' · ');const maker=product.manufacturer_name;return maker&&name.toLowerCase().startsWith(maker.toLowerCase()+' ')?name.slice(maker.length+1):name;}
  const isOwn=(product:Choice)=>product.validation_report?.kind==='own_product_entry';
  const day=(date:unknown)=>String(date).slice(0,10).split('-').reverse().join('.');
  async function search(){
    clearTimeout(timer);controller?.abort();error='';if(!active){found=[];refine=[];formKeys=[];corrected=null;searched='';busy=false;return;}
    const run=controller=new AbortController();busy=true;
    try{
      const filters:Record<string,string|number>={q:query.trim(),show,availability,...(onlyShape?{shape:onlyShape}:{}),...(value&&!selected?{include_id:value}:{})};for(const[key,item]of Object.entries({manufacturer_id:manufacturer,max_width_mm:maxWidth,max_depth_mm:maxDepth}))if(item)filters[key]=item;
      const result=await request('/api/v1/planning/products/search',filters,'POST',run.signal);if(controller!==run)return;
      found=[...result.items.filter((item:Choice)=>item.width_mm&&item.depth_mm),...(canAdd?result.builtIn:[])];known=[...new Map([...known,...result.items].map((item:Choice)=>[item.id,item])).values()].slice(-300);corrected=result.corrected;searched=query.trim();more=result.possiblyMore;total=result.total;refine=canAdd?result.refine:[];formKeys=result.shapes.map((item:{key:string})=>item.key).filter((key:string)=>shapeKeys.includes(key));
    }catch(problem){if(controller===run&&!run.signal.aborted)error=(problem as Error).message;}finally{if(controller===run)busy=false;}
  }
  $effect(()=>{engaged=own||!!query.trim()||!!manufacturer;});
  /** Tiles are a covering, not an object: say where they are chosen instead of finding nothing. */
  const tileSearch=$derived(shapeKeys.length>0&&(/flies|kachel|mosaik|plattenformat|tapete|wandbelag/i.test(query)||[...tileFormats,...wallCoverings].some(item=>query.trim().length>2&&item.maker.toLowerCase().startsWith(query.trim().toLowerCase()))));
  /** Chips only help while the list is longer than one look. */
  const groups=$derived(more||found.length>12?(['maker','type','series'] as const).map(kind=>({kind,items:refine.filter(item=>item.kind===kind)})).filter(group=>group.items.length>1):[]);
  /** Collapsed, the most frequent come first; opened, the whole list is alphabetical. */
  const frequent=(items:Refinement[])=>items.length>5?[...items].sort((a,b)=>b.count-a.count).slice(0,5):items;
  function narrow(item:Refinement){query=((corrected??query).trim()+' '+item.add).trim();show=30;allOf=[];void search();}
  async function browse(open:boolean){browsing=open;if(!open||brands.length)return;try{brands=(await request('/api/v1/planning/products/search',{q:'',...(onlyShape?{shape:onlyShape}:{})})).refine.filter((item:Refinement)=>item.kind==='maker');}catch(problem){error=(problem as Error).message;}}
  function later(){show=30;allOf=[];clearTimeout(timer);timer=setTimeout(search,220);}
  function done(versionId:string){changing=own=false;onchange(versionId);}
  async function choose(product:Choice){
    if(adopting)return;if(product.id){done(product.id);return;}
    adopting=product.builtInKey!;error='';try{const result=await command('catalog.reference.adopt',undefined,{key:product.builtInKey});known=[...known,{...product,id:result.versionId}];found=found.map(item=>item.builtInKey===product.builtInKey?{...item,id:result.versionId}:item);done(result.versionId);}
    catch(problem){error=(problem as Error).message;}finally{adopting='';}
  }
  function reset(){resetCount++;query=manufacturer=maxWidth=maxDepth='';availability='all';limited=false;void search();}
  /** Enter searches at once and never submits the surrounding dialog. Arrow down moves into the results. */
  function keys(event:KeyboardEvent){if(event.key==='Enter'){event.preventDefault();void search();}else if(event.key==='ArrowDown'){const first=document.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}-results button`);if(first){event.preventDefault();first.focus();}}}
  function walk(event:KeyboardEvent){if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;const list=[...(event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button')],at=list.indexOf(document.activeElement as HTMLButtonElement);if(at<0)return;event.preventDefault();if(event.key==='ArrowUp'&&at===0)document.getElementById(id)?.focus();else list[Math.min(list.length-1,Math.max(0,at+(event.key==='ArrowDown'?1:-1)))]?.focus();}
  $effect(()=>{void shape;limited=true;if(shape)later();});
  onMount(()=>{void request('/api/v1/planning/products/search',{recent:true}).then(result=>{known=[...known,...result.items];recent=result.items.filter((item:Choice)=>{const form=productShape(item);return item.width_mm&&item.depth_mm&&(!shapeKeys.length||!form||shapeKeys.includes(form));}).slice(0,4);}).catch(()=>{/* A shortcut only; the search stays complete. */});if(value&&!selected)void request('/api/v1/planning/products/search',{q:'',include_id:value}).then(result=>{known=[...known,...result.items.filter((item:Choice)=>item.id===value)];}).catch(()=>{/* The stored name stays visible in the plan. */});});
  onDestroy(()=>{clearTimeout(timer);controller?.abort();});
</script>
{#snippet row(product:Choice)}<li><button type="button" aria-pressed={!!value&&product.id===value} disabled={!!adopting} onclick={()=>choose(product)}><ShapeIcon shape={productShape(product)} size={38}/><span class="copy"><strong>{productName(product)}</strong><small>{[product.manufacturer_name,product.manufacturer_sku,isOwn(product)?'eigene Angabe':''].filter(Boolean).join(', ').replace(/^e/,'E')}</small></span><span class="measure">{adopting&&adopting===product.builtInKey?'Wird übernommen …':size(product)}</span></button></li>{/snippet}
<div class="product-finder">
{#if value&&!changing}
  <div class="selected-product">
    {#if selected}<ShapeIcon shape={productShape(selected)} size={44}/><div class="copy"><strong>{productName(selected)}</strong><p>{[selected.manufacturer_name,selected.manufacturer_sku,size(selected)].filter(Boolean).join(', ')}</p>
      <p>{isOwn(selected)?'Eigene Angabe, technische Prüfung offen':selected.status==='source_reference'?`${!selected.source_url||isMakerSource(selected.source_url)?'Herstellerangabe':'Angabe aus Händlerquelle'} vom ${selected.validation_report?.checkedOn?day(selected.validation_report.checkedOn):'Quellenstand'}, technische Prüfung offen`:'Technisch freigegeben'}{#if selected.source_url}. <a href={selected.source_url} target="_blank" rel="noreferrer">{sourceLinkLabel(selected.source_url)}</a>{/if}</p>
      {#if availabilityNames[selected.availability_status]}<p>{availabilityNames[selected.availability_status]}{#if selected.availability_checked_on}, Auskunft vom {day(selected.availability_checked_on)}, gültig bis {day(selected.availability_valid_until)}{/if}</p>{/if}</div>
    {:else}<div class="copy"><strong>Gespeichertes Produkt</strong></div>{/if}
    <div class="selected-actions"><button type="button" class="btn small" onclick={()=>changing=true}>Ändern</button>{#if allowEmpty}<button type="button" class="btn small" onclick={()=>onchange('')}>Entfernen</button>{/if}</div>
  </div>
{:else if own}
  <OwnProductForm {id} startName={query.trim()} startShape={shape} onsaved={done} oncancel={()=>own=false}/>
{:else}
  <label class="search-label" for={id}>Produkt suchen</label>
  <div class="search-box"><Icon name="search" size={18}/><input {id} type="search" maxlength="150" autocomplete="off" placeholder={shapeKeys.includes('vase')?'z. B. Laterne, Vase 20 cm, Strassacker':'z. B. Waschtisch 60 cm, Kaldewei, Artikelnummer'} bind:value={query} oninput={later} onkeydown={keys} aria-describedby={id+'-status'}/></div>
  {#if onlyShape&&objectShape(onlyShape)}<p class="limit">Nur {objectShape(onlyShape)!.label}<button type="button" onclick={()=>{limited=false;void search();}}>Alle Formen</button></p>{/if}
  <p class="finder-status" id={id+'-status'} role="status" hidden={!active}>{#if busy}Wird gesucht …{:else if active&&!error}{#if corrected}Gezeigt wird „{corrected}“. {/if}{found.length?`${total&&total>found.length?`${found.length} von ${total.toLocaleString('de-DE')}`:`${found.length}${more?' oder mehr':''}`} ${total&&total>found.length?'Produkten':found.length===1?'Produkt':'Produkte'}`:searched?`Kein gespeichertes Produkt zu „${searched}“.`:'Kein gespeichertes Produkt.'}{/if}</p>
  {#if tileSearch}<p class="limit">Fliesen, Platten und Tapeten wählen Sie am Boden oder an der Wand: Bauteil antippen, dann „Belag“.</p>{/if}
  {#if error}<p class="problem" role="alert">{error}</p>{/if}
  {#if active}
    {#each groups as group (group.kind)}{@const open=allOf.includes(group.kind)}<div class="refine" class:row={!open} role="group" aria-label={refineNames[group.kind]+' eingrenzen'}><span>{refineNames[group.kind]}</span>{#each open?group.items:frequent(group.items) as item (item.label)}<button type="button" onclick={()=>narrow(item)}>{item.label} <small>{item.count}</small></button>{/each}{#if group.items.length>5&&!open}<button type="button" class="rest" onclick={()=>allOf=[...allOf,group.kind]}>{group.items.length-5} weitere</button>{/if}</div>{/each}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <ul class="results" id={id+'-results'} aria-label="Gefundene Produkte" onkeydown={walk}>
      {#each found as product (product.id??product.builtInKey)}{@render row(product)}{/each}
      {#if onshape&&query.trim()}{#each formKeys as key}<li><button type="button" onclick={()=>onshape(key)}><ShapeIcon shape={key}/><span class="copy"><strong>{objectShape(key)!.label}</strong><small>Neutrale Form, Maße frei wählbar</small></span></button></li>{/each}{/if}
      {#if more&&found.length>=30&&show<300}<li class="further"><button type="button" disabled={busy} onclick={()=>{show=Math.min(300,show+60);void search();}}><Icon name="plus" size={16}/><span class="copy"><strong>Weitere Produkte anzeigen</strong></span></button></li>{/if}
    </ul>
  {:else}{#if recent.length}<p class="recent-title" id={id+'-recent'}>Zuletzt geplant</p>
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <ul class="results" aria-labelledby={id+'-recent'} onkeydown={walk}>{#each recent as product (product.id)}{@render row(product)}{/each}</ul>{/if}
    {#if canAdd}<details class="product-search" ontoggle={event=>void browse(event.currentTarget.open)}><summary>Nach Marke stöbern</summary>{#if browsing}<div class="refine all" role="group" aria-label="Marken">{#each brands as item (item.label)}<button type="button" onclick={()=>narrow(item)}>{item.label} <small>{item.count}</small></button>{:else}<span>Wird geladen …</span>{/each}</div>{/if}</details>{/if}
  {/if}
  <div class="finder-actions">{#if canAdd}<button type="button" class="btn small" onclick={()=>own=true}><Icon name="plus" size={15}/>{query.trim()&&!busy&&!found.length?`„${query.trim().slice(0,40)}“ selbst anlegen`:'Eigenes Produkt anlegen'}</button>{/if}{#if changing}<button type="button" class="btn small" onclick={()=>changing=false}>Auswahl behalten</button>{/if}</div>
  {#if active||makersOpen}<details class="product-search"><summary>Nach Hersteller, Größe oder Verfügbarkeit eingrenzen</summary><div class="filter-content part-form">
    <div class="maker"><label for={id+'-manufacturer'}>Hersteller</label>{#key resetCount}<ReferencePicker id={id+'-manufacturer'} reference="planning-manufacturers" value={manufacturer} onchange={next=>{manufacturer=next;void search();}}/>{/key}</div>
    <div class="pair"><label>Höchstens breit ({units.unit})<LengthInput value={maxWidth} oninput={event=>{maxWidth=event.currentTarget.value;later();}}/></label><label>Höchstens tief ({units.unit})<LengthInput value={maxDepth} oninput={event=>{maxDepth=event.currentTarget.value;later();}}/></label></div>
    <label>Verfügbarkeit<select value={availability} onchange={event=>{availability=event.currentTarget.value;void search();}}><option value="all">Alle</option><option value="available">Laut Auskunft verfügbar</option><option value="unavailable">Laut Auskunft nicht verfügbar</option><option value="unknown">Noch ungeklärt</option></select></label>
    <div><button type="button" class="btn small" onclick={reset}>Filter zurücksetzen</button></div></div></details>
  <details class="product-search" bind:open={makersOpen}><summary>Im Verzeichnis und auf den Seiten der Hersteller suchen</summary>{#if makersOpen}<div class="filter-content"><ManufacturerLookup id={id+'-lookup'} initialQuery={query} showHeading={false}/></div>{/if}</details>{/if}
{/if}
</div>
<style>
  .product-finder { min-width: 0; font-size: 1rem; font-weight: 400; line-height: 1.5; }
  .search-label { display: block; margin: 0 0 8px; font-weight: 550; }
  .search-box { display: flex; align-items: center; gap: 11px; padding: 0 14px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: var(--muted); }
  .search-box:focus-within { border-color: var(--forest); outline: 2px solid var(--forest); outline-offset: 1px; }
  .search-box input { flex: 1; min-width: 0; min-height: 52px; margin: 0; padding: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font: inherit; font-size: 1.0625rem; }
  .limit { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 10px 0 0; }
  .limit button { min-height: 44px; padding: 4px 0; border: 0; background: none; color: var(--forest); font: inherit; font-weight: 550; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .recent-title { margin: 20px 0 8px; font-weight: 550; }
  .finder-status { min-height: 23px; margin: 10px 0; color: var(--muted); font-size: var(--type-note); }
  .results { display: grid; max-height: min(48dvh, 440px); margin: 0 0 14px; padding: 0; overflow: auto; overscroll-behavior: contain; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); list-style: none; }
  .results:empty { display: none; } .results li + li { border-top: 1px solid var(--line-soft); }
  .results button { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 66px; padding: 10px 14px; border: 0; background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
  .results button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 3px 0 0 var(--forest); } .results button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; } .results :global(svg) { flex: none; color: var(--forest); }
  @media (hover: hover) { .results button:hover:enabled { background: var(--wash); } }
  .copy { flex: 1; min-width: 0; } .copy strong { display: block; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; } .copy small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); line-height: 1.4; } .copy p { margin: 3px 0 0; color: var(--muted); font-size: var(--type-note); line-height: 1.45; } .copy a { color: var(--forest); }
  .measure { flex: none; max-width: 46%; font-variant-numeric: tabular-nums; text-align: right; } .further strong { color: var(--forest); }
  .refine { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 10px; } .refine > span { flex: none; min-width: 48px; color: var(--muted); font-size: var(--type-note); }
  .refine button { min-height: 40px; padding: 6px 13px; border: 0; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); color: var(--ink); font: inherit; line-height: 1.3; cursor: pointer; } .refine button:focus-visible { outline: 2px solid var(--forest); outline-offset: 1px; }
  @media (hover: hover) { .refine button:hover { background: var(--wash); } }
  .refine small { color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; } .refine .rest { background: none; box-shadow: none; color: var(--forest); font-weight: 550; text-decoration: underline; text-underline-offset: 3px; } .refine.all { margin: 6px 0 12px; }
  .selected-product { display: flex; align-items: flex-start; gap: 16px; padding: 16px; border-radius: var(--radius-control); background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); } .selected-product > :global(svg) { flex: none; color: var(--forest); } .selected-actions { display: flex; flex-direction: column; gap: 8px; }
  .finder-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 4px; } .finder-actions .btn { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; }
  .product-search { margin-top: 10px; border-top: 1px solid var(--line-soft); } .product-search > summary { min-height: 48px; padding: 10px 0; font-weight: 600; line-height: 1.45; cursor: pointer; } .filter-content { padding: 4px 0 14px; } .maker { display: grid; gap: 7px; }
  .problem { margin: 10px 0; padding: 12px 14px; border-radius: var(--radius-control); background: var(--danger-wash); color: var(--danger); }
  @media (max-width: 720px) {
    .refine button { min-height: 44px; } .refine.row { flex-wrap: nowrap; margin-inline: -16px; padding: 2px 16px; overflow-x: auto; scrollbar-width: none; } .refine.row button { flex: none; white-space: nowrap; }
    .results button { flex-wrap: wrap; gap: 4px 12px; } .results .measure { max-width: none; margin-left: 50px; color: var(--muted); font-size: var(--type-note); text-align: left; } .results .copy { flex-basis: calc(100% - 64px); }
    .selected-product { flex-wrap: wrap; } .selected-actions { flex: 1 0 100%; flex-direction: row; } .selected-actions .btn { flex: 1; min-height: 48px; }
  }
</style>
