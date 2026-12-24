<script lang="ts">
  import Icon from '../Icon.svelte';
  import LengthInput from './LengthInput.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  const units=usePlanningUnits();
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import{onMount}from'svelte';
  import type{DesignSnapshot,DesignOperation,InscriptionElement}from'@schubert/contracts';
  import{parseMillimetres,measureValue,D}from'@schubert/geometry';
  let{inscription,snapshot,glyphs=[],evidence=[],onsubmit,onclose}:{inscription:InscriptionElement;snapshot:DesignSnapshot;glyphs?:any[];evidence?:any[];onsubmit:(operations:DesignOperation[])=>void;onclose:()=>void}=$props();
  let dialog:HTMLDialogElement,entries:Array<{assetId:string;u:string;v:string}>=$state([]),error=$state(''),evidenceId=$state('');
  const available=$derived(glyphs.filter(g=>g.font_variant_id===inscription.fontVariantVersionId&&g.approved_at&&g.rights_verified&&g.geometry_verified&&g.contour));
  const requested=$derived(measureValue(snapshot,inscription.requestedHeightMeasureId));
  /** The wording as single letters, and how far the chosen originals already spell it. */
  const letters=$derived([...inscription.exactText.replace(/\s/g,'')]),spelled=$derived(entries.map(entry=>available.find(g=>g.id===entry.assetId)?.text??'').join('').replace(/\s/g,'')),fits=$derived(inscription.exactText.replace(/\s/g,'').startsWith(spelled));
  const done=$derived(fits?[...spelled].length:0),complete=$derived(!!letters.length&&spelled===letters.join(''));
  onMount(()=>{entries=inscription.glyphPlacements.map(p=>({assetId:p.glyphAssetVersionId,u:p.uMm,v:p.vMm}));dialog.showModal();return()=>dialog.close();});
  function commit(event:SubmitEvent){event.preventDefault();error='';try{
    const selected=entries.map(entry=>{const asset=available.find(g=>g.id===entry.assetId),u=parseMillimetres(entry.u),v=parseMillimetres(entry.v);if(!asset||u===null||v===null)throw new Error('Jeder Buchstabe braucht eine freigegebene Originalform und seinen gemessenen Platz.');if(!requested||!asset.nominal_font_height_mm||!new D(requested).eq(asset.nominal_font_height_mm))throw new Error('Die Schrifthöhe des Originals passt nicht zur Schrifthöhe dieser Inschrift. Originale werden nicht von selbst vergrößert oder verkleinert.');return{entry,asset,u,v};});
    if(!selected.length||selected.map(p=>p.asset.text).join('').replace(/\s/g,'')!==inscription.exactText.replace(/\s/g,''))throw new Error('Die Buchstaben müssen den Text vollständig und in dieser Reihenfolge ergeben. Leerzeichen brauchen keine Form.');
    const operations:DesignOperation[]=Array.from(new Map(selected.map(({asset})=>[asset.id,{type:'add_asset_reference' as const,entry:{assetVersionId:asset.id,contentHash:asset.content_hash,purpose:'outline' as const,rightsVerified:true,geometryVerified:true}}])).values());
    const glyphPlacements=selected.map(({asset,u,v})=>({glyphAssetVersionId:asset.id,codepointText:asset.text,uMm:u,vMm:v,supplierProductVariantVersionId:asset.supplier_product_variant_version_id??null}));
    if(inscription.phase==='existing'){if(!evidenceId)throw new Error('Bei einer vorhandenen Inschrift fehlt noch der Nachweis, wer die Buchstaben geprüft hat.');operations.push({type:'set_inscription_originals',elementId:inscription.id,glyphPlacements,evidenceVersionId:evidenceId});}
    else operations.push({type:'set_inscription_layout',elementId:inscription.id,glyphPlacements,renderingBasis:'verified_contours'});
    onsubmit(operations);onclose();
  }catch(problem){error=(problem as Error).message;}}
</script>
<dialog bind:this={dialog} oncancel={onclose} aria-labelledby="glyph-layout-title">
  <form onsubmit={commit}>
    <header><div><h2 id="glyph-layout-title">Originalbuchstaben setzen</h2><p>Jeder Buchstabe bekommt die geprüfte Form des Herstellers und seinen Platz auf dem Stein.</p></div><button class="icon-button" type="button" onclick={onclose} aria-label="Schließen"><Icon name="close" size={20}/></button></header>
    <div class="body">
      <div class="wording"><p class="sr-only">Wortlaut: {inscription.exactText}</p><div class="letters" aria-hidden="true">{#each letters as letter,index}<i class:set={index<done}>{letter}</i>{/each}</div><p>{complete?'Alle Buchstaben haben ihre Form.':`${done} von ${letters.length} Buchstaben haben ihre Form.`} Schrifthöhe {requested?`${requested} mm`:'noch offen'}.</p></div>
      {#if !available.length}<div class="empty"><h3>Für diese Schrift fehlen noch Originalformen</h3><p>In der Zeichenbibliothek prüfen Sie Form, Größe und Nutzungsrecht der Buchstaben. Danach stehen sie hier zur Auswahl.</p><a class="btn primary" href="/glyph-library">Zeichenbibliothek öffnen</a></div>{/if}
      {#each entries as entry,index}<div class="glyph-row"><label>{index+1}. Buchstabe<select use:searchableSelect={entry.assetId} bind:value={entry.assetId} required><option value="">Form auswählen</option>{#each available as asset}<option value={asset.id}>{asset.text}, Schrifthöhe {asset.nominal_font_height_mm??'?'} mm, Form {asset.width_mm} × {asset.height_mm} mm</option>{/each}</select></label><label>Waagerecht (u)<span class="unit"><LengthInput bind:value={entry.u} inputmode="decimal" required placeholder="Gemessen"/><small>{units.unit}</small></span></label><label>Senkrecht (v)<span class="unit"><LengthInput bind:value={entry.v} inputmode="decimal" required placeholder="Gemessen"/><small>{units.unit}</small></span></label><button class="icon-button" type="button" onclick={()=>entries=entries.filter((_,i)=>i!==index)} aria-label={`${index+1}. Buchstaben entfernen`}><Icon name="trash" size={19}/></button></div>{/each}
      {#if available.length}<button class="btn" type="button" onclick={()=>entries=[...entries,{assetId:'',u:'',v:''}]}><Icon name="plus" size={17}/>{entries.length?'Nächster Buchstabe':'Ersten Buchstaben setzen'}</button>{/if}
      {#if inscription.phase==='existing'}<label class="evidence">Wer hat die Buchstaben am vorhandenen Stein geprüft?<select use:searchableSelect={evidenceId} bind:value={evidenceId} required><option value="">Nachweis auswählen</option>{#each evidence as item}<option value={item.version_id??item.document_version_id??item.id}>{item.name??item.title??item.id}</option>{/each}</select><small>Text und Lage der vorhandenen Inschrift bleiben unverändert.</small></label>{/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
    </div><footer>{#if available.length&&!complete}<p>{spelled&&!fits?'Die Reihenfolge weicht vom Text ab.':`Noch ${letters.length-done} ${letters.length-done===1?'Buchstabe':'Buchstaben'}.`}</p>{/if}<button class="btn" type="button" onclick={onclose}>Abbrechen</button><button class="btn primary" type="submit" disabled={!available.length||!entries.length}>Buchstaben übernehmen</button></footer>
  </form>
</dialog>
<style>
  dialog{box-sizing:border-box;width:min(860px,calc(100vw - 48px));max-width:none;max-height:calc(100dvh - 48px);padding:0;border:0;border-radius:var(--radius-sheet);background:var(--paper);color:var(--ink);box-shadow:var(--bevel),var(--overlay-shadow);overflow:hidden}form{display:flex;flex-direction:column;max-height:inherit}
  header{display:flex;flex:none;align-items:flex-start;justify-content:space-between;gap:20px;padding:24px 20px 12px 28px}h2{margin:0;font:620 var(--type-list)/1.2 var(--font-display)}h3{margin:0;font:620 var(--type-card)/1.35 var(--font-display)}p{margin:0;font-size:1rem;line-height:1.5}header p{margin-top:6px;color:var(--muted)}.icon-button{flex:none;width:44px;height:44px}
  .body{display:grid;gap:18px;padding:8px 28px 24px;overflow:auto}.wording{display:grid;gap:12px;padding:18px;border-radius:var(--radius-panel);background:var(--well);box-shadow:var(--pressed)}.wording p{color:var(--muted)}.letters{display:flex;flex-wrap:wrap;gap:4px}i{display:grid;place-items:center;min-width:30px;height:42px;padding:0 4px;border-radius:4px;color:var(--muted);font:1.375rem/1 Georgia,'Noto Serif',serif;box-shadow:inset 0 -2px 0 var(--line)}i.set{background:var(--surface-raised);color:var(--ink);box-shadow:var(--bevel),var(--contact)}
  .empty{display:grid;justify-items:start;gap:10px}.empty p{max-width:56ch;color:var(--muted)}.glyph-row{display:grid;grid-template-columns:minmax(220px,1fr) 150px 150px 44px;align-items:end;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--line-soft)}label{display:grid;gap:7px;min-width:0;font-size:1rem;font-weight:600}.body>.btn{justify-self:start;min-height:48px}
  .glyph-row :global(input),select{box-sizing:border-box;width:100%;min-width:0;min-height:48px;padding:10px 12px;border:1px solid var(--field-edge);border-radius:var(--radius-control);background:var(--input-surface);box-shadow:var(--pressed);color:var(--ink);font-family:inherit;font-size:1rem;font-weight:400}.unit{display:flex;align-items:center;gap:8px}.evidence small,.unit small{color:var(--muted);font-size:var(--type-note);font-weight:400}
  .error{padding:12px 14px;border-radius:var(--radius-control);background:var(--danger-wash);color:var(--danger)}footer{display:flex;flex:none;align-items:center;justify-content:flex-end;gap:10px;padding:16px 28px;border-top:1px solid var(--line)}footer p{flex:1;color:var(--muted)}footer .btn{min-height:48px}
  :is(button,a,select):focus-visible,.glyph-row :global(input:focus-visible){outline:2px solid var(--forest);outline-offset:2px}
  @media(max-width:760px){dialog{width:100vw;height:100dvh;max-height:none;margin:0;border-radius:0}form{height:100%}header{padding:18px 12px 10px 18px}.body{flex:1;align-content:start;padding:8px 18px 20px}.glyph-row{grid-template-columns:1fr 1fr 44px}.glyph-row label:first-child{grid-column:1/-1}footer{flex-wrap:wrap;padding:12px 18px max(12px,env(safe-area-inset-bottom))}footer p{flex-basis:100%}footer .btn{flex:1}}
</style>
