<script lang="ts">
 import {invalidateAll} from '$app/navigation';
 import {canSearchPlanningProducts,objectShapes} from '@schubert/contracts';
 import {command,permitted,request} from '#lib/client/api.ts';
 import type {AppData} from '#lib/client/types.ts';
 import Icon from './Icon.svelte';
 import ManufacturerLookup from './ManufacturerLookup.svelte';
 import ProductPicker from './studio/ProductPicker.svelte';
 let {data}:{data:AppData}=$props();
 let busy=$state(false),message=$state(''),error=$state(''),showCatalog=$state(false),chosen=$state(''),brand=$state(''),brands:{label:string;count:number}[]=$state([]);
 const mayFind=$derived(canSearchPlanningProducts(data.context?.permissions??[])),mayAdd=$derived(permitted(data,'planning'));
 const all=$derived(brands.reduce((sum,item)=>sum+item.count,0));
 async function open(){if(brands.length||!mayFind)return;try{brands=(await request('/api/v1/planning/products/search',{q:''})).refine.filter((item:{kind:string})=>item.kind==='maker');}catch(problem){error=(problem as Error).message;}}
 async function add(){if(busy)return;busy=true;error=message='';try{const result=await command('catalog.reference.import',undefined,brand&&brand!=='all'?{manufacturer:brand}:{});message=result.added?`${result.added.toLocaleString('de-DE')} Produkte in Ihr Verzeichnis übernommen.`:'Diese Produkte stehen bereits in Ihrem Verzeichnis.';await invalidateAll();}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
 async function take(versionId:string){chosen=versionId;if(versionId)await invalidateAll();}
</script>
{#if mayFind}<section class="catalog-reference-banner"><div class="intro"><h2>{mayAdd?'Produkt finden oder anlegen':'Produkt finden'}</h2><p>Maße von Badmöbeln, Wannen, Armaturen und Grabschmuck sind mit Quelle hinterlegt. {mayAdd?'Fehlt etwas, legen Sie es mit Name und Maßen selbst an.':''}</p></div>
 <div class="finder"><ProductPicker id="catalog-product-search" value={chosen} onchange={take} canAdd={mayAdd} shapeKeys={objectShapes.map(item=>item.key)}/>
 {#if chosen}<a href={'/product-versions/'+chosen}>Gespeicherten Produktstand öffnen<Icon name="arrow" size={14}/></a>{/if}</div></section>{/if}
<details class="catalog-panel" ontoggle={(event) => { showCatalog = event.currentTarget.open; if (showCatalog) void open(); }}>
  <summary><Icon name="box" size={19}/>Herstellerkatalog durchsuchen</summary>
  {#if showCatalog}
    <div class="catalog-search"><ManufacturerLookup id="business-manufacturer" showHeading={false} canSaveCatalog={permitted(data,'catalog')}/>
    {#if permitted(data,'catalog')}<p>Produkte mit hinterlegten Maßen lassen sich markenweise ins eigene Verzeichnis übernehmen, zum Beispiel für Angebotspositionen. Einzelne Produkte kommen beim Einplanen von selbst dazu.</p><div class="take-over"><label for="take-over-brand">Marke</label><select id="take-over-brand" bind:value={brand}><option value="">Marke wählen</option>{#each brands as item}<option value={item.label}>{item.label}, {item.count} Produkte</option>{/each}{#if brands.length}<option value="all">Alle Marken, {all.toLocaleString('de-DE')} Produkte</option>{/if}</select><button class="btn" disabled={busy||!brand} onclick={add}><Icon name="plus" size={16}/>{busy?'Wird übernommen …':'Übernehmen'}</button></div>{/if}</div>
  {/if}
  {#if message}<p class="notice success" role="status">{message}</p>{/if}{#if error}<p class="notice error" role="alert">{error}</p>{/if}
</details>
<style>.catalog-reference-banner{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,8fr);gap:32px;align-items:start;background:var(--wash);padding:24px 28px;border:1px solid var(--line);border-radius:var(--radius-control);margin:0 0 16px}.intro,.finder{min-width:0}h2{font-size:22px;font-weight:600;margin:0 0 10px}p{font-size: var(--type-note);line-height:1.65;color:var(--muted);margin:0}.finder a{display:inline-flex;align-items:center;gap:8px;min-height:40px;margin-top:8px;font-size: var(--type-note);color:var(--forest)}@media(max-width:860px){.catalog-reference-banner{grid-template-columns:minmax(0,1fr);gap:16px;padding:20px 16px}}
.catalog-panel{background:var(--paper);border:1px solid var(--line);border-radius:var(--radius-control);margin:0 0 26px}
.catalog-panel summary{display:flex;align-items:center;gap:10px;min-height:54px;padding:10px 18px;color:var(--ink);font-weight:600;cursor:pointer;list-style:none;border:0}
.catalog-panel summary::-webkit-details-marker{display:none}
.catalog-panel summary::after{content:'';width:7px;height:7px;margin-inline-start:auto;border:solid var(--muted);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.catalog-panel[open] summary::after{transform:rotate(225deg)}
.catalog-search{padding:16px 18px;border-top:1px solid var(--line)}.catalog-search>p{margin:18px 0 10px}.notice{margin:0 18px 16px}
.take-over{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.take-over label{font-size: var(--type-note);font-weight:550}.take-over select{flex:0 1 320px;min-width:0;min-height:44px;padding:9px 11px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper);color:var(--ink);font:inherit;font-size: var(--type-note)}@media(max-width:720px){.take-over select{flex-basis:100%;font-size:16px}}
</style>
