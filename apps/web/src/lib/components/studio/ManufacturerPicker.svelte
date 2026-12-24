<script lang="ts">
  import {onMount} from 'svelte';
  import {manufacturerAssetKinds} from '@schubert/contracts';
  import {request} from '#lib/client/api.ts';
  import type {Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import ManufacturerLookup from '../ManufacturerLookup.svelte';
  import StageDialog from './StageDialog.svelte';
  /** Files of manufacturers for this plan. Choosing is the action: each file has one clear next step. */
  let {studio='both',purpose='planning',canImportContour=false,canManageAssets=false,canSaveCatalog=false,onchoose,onclose}:{studio?:string;purpose?:'planning'|'ai';canImportContour?:boolean;canManageAssets?:boolean;canSaveCatalog?:boolean;onchoose:(asset:Row,action:'plan'|'outline'|'ai')=>void;onclose:()=>void}=$props();
  let items:Row[]=$state([]),query=$state(''),asked=$state(''),busy=$state(true),error=$state(''),cursor=$state<string|null>(null),more=$state(false);
  let productSearch=$state(false);
  let requestNumber=0;
  async function search(append=false){
    const current=++requestNumber;busy=true;error='';
    try{const params=new URLSearchParams({studio,q:query.trim(),...(append&&cursor?{cursor}:{})});const result=await request('/api/v1/planning/manufacturer-assets?'+params,undefined,'GET');if(current!==requestNumber)return;items=append?[...items,...result.items]:result.items;cursor=result.nextCursor;more=result.hasMore;asked=query.trim();}
    catch(problem){if(current===requestNumber)error=(problem as Error).message;}
    finally{if(current===requestNumber)busy=false;}
  }
  const visible=$derived(items.filter(item=>purpose==='ai'?item.use_ai:item.use_planning||item.use_ai));
  const isOutline=(row:Row)=>['image/svg+xml','application/dxf','image/vnd.dxf','application/x-dxf'].includes(row.mime_type);
  const isPlan=(row:Row)=>['application/pdf','image/png','image/jpeg','image/webp','image/tiff'].includes(row.mime_type);
  const isPicture=(row:Row)=>['image/png','image/jpeg','image/webp'].includes(row.mime_type);
  const format=(row:Row)=>row.mime_type==='application/pdf'?'PDF':isOutline(row)?'Umriss':isPlan(row)?'Bild':row.kind==='model'?'3D-Modell':'Datei';
  const asPlan=(row:Row)=>purpose==='planning'&&row.use_planning&&isPlan(row),asOutline=(row:Row)=>purpose==='planning'&&row.use_planning&&isOutline(row);
  function choose(row:Row,action:'plan'|'outline'|'ai'){onchoose(row,action);onclose();}
  onMount(()=>{void search();return()=>{requestNumber++;};});
</script>

<StageDialog id="manufacturer-picker-title" title="Herstellerdaten auswählen" closeLabel="Herstellerbibliothek schließen" size="narrow" steady {onclose}>
  <div class="finder">
    {#if purpose==='planning'}
      <div class="tray" role="group" aria-label="Wo suchen?">
        <button type="button" aria-pressed={!productSearch} onclick={()=>productSearch=false}><Icon name="file" size={18}/>Unsere Dateien</button>
        <button type="button" aria-pressed={productSearch} onclick={()=>productSearch=true}><Icon name="box" size={18}/>Produktkatalog</button>
      </div>
    {/if}
    {#if !productSearch}<form onsubmit={event=>{event.preventDefault();void search();}}><label class="find"><Icon name="search" size={19}/><input id="manufacturer-picker-search" type="search" bind:value={query} maxlength="150" placeholder="Hersteller, Modell oder Artikel" aria-label="Hersteller oder Modell suchen"/></label><button class="btn" disabled={busy} type="submit">Suchen</button></form>{/if}
  </div>
  {#if productSearch}
    <ManufacturerLookup id="studio-manufacturer" initialQuery={query} showHeading={false} {canManageAssets} {canSaveCatalog}/>
  {:else}
    <div class="found" aria-busy={busy}>
      {#if error}<p class="message stop" role="alert"><Icon name="alert" size={18}/>{error}</p>{/if}
      {#each visible as row (row.id)}
        <article>
          <span class="thumb"><Icon name={isPicture(row)||row.kind==='reference'?'image':row.kind==='model'?'box':'file'} size={24}/>{#if isPicture(row)}<img src={`/api/v1/document-versions/${row.document_version_id}/image`} alt="" loading="lazy" onerror={event=>(event.currentTarget as HTMLImageElement).remove()}/>{/if}</span>
          <div class="about"><h3>{row.name}</h3><p>{row.manufacturer_name}{row.article_reference?', '+row.article_reference:''}</p><p class="quiet">{manufacturerAssetKinds[row.kind as keyof typeof manufacturerAssetKinds]}, {format(row)}{row.source_unit?', gezeichnet in '+row.source_unit:''}</p>{#if row.notes}<p class="remark">{row.notes}</p>{/if}
            {#if asOutline(row)&&!canImportContour}<p class="quiet">Wählen Sie zuerst einen Stein oder eine Fläche im Plan aus. Dann passt sich dessen Form an.</p>{/if}
            {#if row.kind==='model'}<p class="quiet">3D-Modelle fügen Sie über die Produktbibliothek ein.</p>{/if}
          </div>
          <div class="acts">
            {#if asPlan(row)}<button type="button" class="btn" onclick={()=>choose(row,'plan')}>Unter den Plan legen</button>{/if}
            {#if asOutline(row)}<button type="button" class="btn" disabled={!canImportContour} onclick={()=>choose(row,'outline')}>Form übernehmen</button>{/if}
            {#if row.use_ai}<button type="button" class="btn" class:ghost={asPlan(row)||asOutline(row)} onclick={()=>choose(row,'ai')}><Icon name="spark" size={17}/>Für die KI auswählen</button>{/if}
            <a class="text-link" data-sveltekit-reload href={`/api/v1/documents/${row.document_id}/download?version=${row.document_version_id}`} target="_blank" rel="noreferrer">Original öffnen</a>
          </div>
        </article>
      {:else}{#if !busy&&!error}<div class="none"><span class="thumb big"><Icon name={asked?'search':'file'} size={30}/></span><h3>{asked?`Keine Datei zu „${asked}“`:'Noch keine Dateien von Herstellern'}</h3>
        <p>{purpose==='ai'?'Eine Datei erscheint hier, sobald sie in der Herstellerbibliothek für die KI freigegeben ist.':'Im Produktkatalog finden Sie Maße und Zeichnungen direkt beim Hersteller.'}</p>
        <div class="acts">{#if purpose==='planning'}<button type="button" class="btn primary" onclick={()=>productSearch=true}>Im Produktkatalog suchen</button>{/if}{#if canManageAssets}<a class="btn" href="/manufacturer-assets" target="_blank" rel="noopener">Eigene Datei hinzufügen</a>{/if}{#if asked}<button type="button" class="btn ghost" onclick={()=>{query='';void search();}}>Alle zeigen</button>{/if}</div></div>{/if}{/each}
      {#if busy}{#if items.length}<p class="quiet" role="status">Wird gesucht …</p>{:else}<div class="loading" role="status"><span class="sr-only">Dateien werden geladen …</span><i></i><i></i><i></i></div>{/if}{/if}
      {#if more}<button type="button" class="btn full" disabled={busy} onclick={()=>search(true)}>Weitere zeigen</button>{/if}
    </div>
  {/if}
{#snippet foot()}<p>{purpose==='ai'?'Hier stehen Dateien, die für die KI freigegeben sind. Die Auswahl allein sendet noch nichts.':'Maßeinheit und Maßstab prüfen Sie im nächsten Schritt.'}</p>{/snippet}
</StageDialog>

<style>
  .finder { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 12px; margin: -8px -24px -8px; padding: 8px 24px 14px; background: var(--paper); border-bottom: 1px solid var(--line-soft); }
  .tray { display: inline-flex; gap: 2px; padding: 3px; border-radius: calc(var(--radius-control) + 2px); background: var(--well); box-shadow: var(--pressed); }
  .tray button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 6px 16px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; font-weight: 500; }
  .tray button[aria-pressed=true] { background: var(--surface-raised); color: var(--ink); font-weight: 600; box-shadow: var(--bevel), var(--contact); }
  @media (hover: hover) { .tray button[aria-pressed=false]:hover { color: var(--ink); } }
  form { display: flex; flex: 1 1 320px; gap: 8px; min-width: 0; }
  .find { display: flex; flex: 1; align-items: center; gap: 10px; min-width: 0; min-height: 48px; padding: 0 14px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: var(--muted); }
  .find > :global(svg) { flex: none; }
  .find input { flex: 1; min-width: 0; min-height: 44px; padding: 0; border: 0; outline: 0; background: none; color: var(--ink); font: inherit; font-size: 1rem; text-overflow: ellipsis; } .find:focus-within { border-color: var(--forest); outline: 2px solid var(--forest); outline-offset: 1px; }
  form .btn { min-height: 48px; }
  /* Not possible yet: the words stay readable, the sentence above says what is missing. */
  article .btn:disabled { background: transparent; box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); opacity: 1; }
  .found { display: grid; }
  article { display: grid; grid-template-columns: 84px minmax(0, 1fr) auto; gap: 6px 18px; align-items: start; padding: 18px 0; } article + article { border-top: 1px solid var(--line-soft); } article:first-child { padding-top: 4px; }
  .thumb { position: relative; display: grid; place-items: center; width: 84px; height: 72px; overflow: hidden; border-radius: 6px; background: var(--well); color: var(--muted); box-shadow: inset 1px 1px 3px #1d1f1e14; } .thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .about { display: grid; gap: 3px; min-width: 0; overflow-wrap: anywhere; } .remark { font-size: 1rem; white-space: pre-wrap; }
  .acts { display: flex; flex-direction: column; align-items: stretch; gap: 6px; } article .text-link { justify-content: center; min-height: 44px; }
  .none { display: grid; justify-items: center; gap: 10px; padding: 36px 16px 44px; text-align: center; } .none h3 { font-size: var(--type-section); } .none p { max-width: 46ch; color: var(--muted); } .none .acts { flex-flow: row wrap; justify-content: center; margin-top: 10px; } .thumb.big { width: 76px; height: 76px; border-radius: 50%; }
  .loading { display: grid; gap: 14px; padding: 8px 0; } .loading i { height: 84px; border-radius: var(--radius-control); background: var(--wash); }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (max-width: 860px) {
    .finder { margin: -18px -16px -4px; padding: 10px 16px 12px; } .tray { flex: 1 0 100%; } .tray button { flex: 1; padding-inline: 8px; }
    article { grid-template-columns: 64px minmax(0, 1fr); gap: 10px 14px; } .thumb { width: 64px; height: 60px; } article .acts { grid-column: 1 / -1; } article .btn { min-height: 48px; }
  }
</style>
