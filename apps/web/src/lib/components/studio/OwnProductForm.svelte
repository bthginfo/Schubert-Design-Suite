<script lang="ts">
  import {onMount} from 'svelte';
  import {detectObjectShape,objectShapes,parseProductSize} from '@schubert/contracts';
  import {lengthInput} from '@schubert/geometry';
  import {command} from '#lib/client/api.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import LengthInput from './LengthInput.svelte';
  import ShapeIcon from './ShapeIcon.svelte';
  /** Lives inside the surrounding dialog form, therefore a group with its own button instead of a nested form. */
  let {id,startName='',startShape=null,onsaved,oncancel}:{id:string;startName?:string;startShape?:string|null;onsaved:(versionId:string)=>void;oncancel:()=>void}=$props();
  const units=usePlanningUnits();
  // svelte-ignore state_referenced_locally
  let name=$state(startName),manufacturer=$state(''),article=$state(''),width=$state(''),depth=$state(''),height=$state(''),link=$state(''),basis=$state('datasheet'),notes=$state('');
  // svelte-ignore state_referenced_locally
  let chosenShape=$state<string|null>(startShape),busy=$state(false),error=$state(''),read=$state('');
  let first:HTMLInputElement;
  const detected=$derived(detectObjectShape(name).key),shape=$derived(chosenShape??detected);
  const key=crypto.randomUUID();
  /** A size copied from a data sheet fills all fields at once. */
  function paste(event:ClipboardEvent){const text=event.clipboardData?.getData('text')??'',found=parseProductSize(text);if(!found)return;event.preventDefault();width=found.width;depth=found.depth;if(found.height)height=found.height;read=`Übernommen: ${[found.width,found.depth,found.height].filter(Boolean).map(value=>lengthInput(value!,units.unit)).join(' × ')} ${units.unit}. Bitte kurz prüfen.`;error='';}
  async function save(){
    if(busy)return;error='';
    if(name.trim().length<2){error='Bitte einen Namen eingeben.';first?.focus();return;}
    if(!width||!depth){error='Bitte Breite und Tiefe eingeben. Die Höhe können Sie offen lassen.';return;}
    busy=true;try{const result=await command('catalog.own_product.create',undefined,{name,manufacturer,article,width_mm:width,depth_mm:depth,height_mm:height||null,shape,source_url:link.trim(),basis,notes},undefined,key);onsaved(result.versionId);}
    catch(cause){error=cause instanceof Error?cause.message:'Das Produkt konnte nicht gespeichert werden. Ihre Eingaben bleiben erhalten.';}finally{busy=false;}
  }
  function enter(event:KeyboardEvent){if(event.key==='Enter'&&event.target instanceof HTMLInputElement){event.preventDefault();void save();}}
  onMount(()=>first?.focus());
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="own-product" role="group" aria-labelledby={id+'-own-title'} onkeydown={enter} onpaste={paste}>
  <h3 id={id+'-own-title'}>Eigenes Produkt anlegen</h3>
  <label>Name<input bind:this={first!} bind:value={name} maxlength="150" placeholder="z. B. Waschtisch Modell Nora" autocomplete="off"/></label>
  <div class="sizes"><label>Breite ({units.unit})<LengthInput bind:value={width}/></label><label>Tiefe ({units.unit})<LengthInput bind:value={depth}/></label><label>Höhe ({units.unit})<LengthInput bind:value={height} placeholder="offen"/></label></div>
  <p class="hint" role="status">{read||'Tipp: Maße wie „60 × 46 × 15 cm“ aus dem Datenblatt kopieren und hier einfügen. Alle Felder füllen sich.'}</p>
  <label>Form im Plan<span class="shape-row"><ShapeIcon {shape}/><select value={shape} onchange={event=>chosenShape=event.currentTarget.value}>{#each objectShapes as item}<option value={item.key}>{item.label}</option>{/each}</select></span></label>
  <details><summary>Hersteller, Artikelnummer und Link ergänzen</summary>
    <label>Hersteller<input bind:value={manufacturer} maxlength="120" autocomplete="off"/></label><label>Artikelnummer<input bind:value={article} maxlength="80" autocomplete="off"/></label>
    <label>Link zum Produkt<input bind:value={link} type="url" maxlength="500" placeholder="https://"/></label>
    <label>Woher stammen die Maße?<select bind:value={basis}><option value="datasheet">Datenblatt oder Herstellerseite</option><option value="measured">Selbst gemessen</option><option value="estimate">Geschätzt, noch zu prüfen</option></select></label>
    <label>Notiz<textarea bind:value={notes} rows="2" maxlength="600"></textarea></label>
  </details>
  {#if error}<p class="problem" role="alert">{error}</p>{/if}
  <div class="actions"><button type="button" class="btn" onclick={oncancel}>Zurück zur Suche</button><button type="button" class="btn primary" disabled={busy} onclick={save}>{busy?'Wird gespeichert …':'Speichern und auswählen'}</button></div>
</div>
<style>
  .own-product{display:grid;gap:12px;padding:16px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--wash)}h3{margin:0;font-size:16px}
  label{display:grid;gap:6px;margin:0;font-size:14px;line-height:1.4}.sizes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  input,select,textarea{box-sizing:border-box;width:100%;min-height:44px;padding:9px 11px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper);color:var(--ink);font:inherit;font-size:14px}
  .shape-row{display:flex;align-items:center;gap:10px;color:var(--forest)}.hint{margin:0;color:var(--muted);font-size:14px;line-height:1.5}details{font-size:14px}summary{min-height:36px;padding:6px 0;color:var(--forest);cursor:pointer}details label{margin-top:10px}
  .problem{margin:0;padding:10px 12px;border-radius:var(--radius-control);background:var(--danger-wash);color:var(--danger);font-size:14px}.actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
  @media(max-width:760px){input,select,textarea{min-height:48px;font-size:16px}summary{min-height:48px;padding:12px 0}.actions .btn{flex:1;min-height:48px}}
</style>
