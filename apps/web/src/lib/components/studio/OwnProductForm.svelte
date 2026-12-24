<script lang="ts">
  import {onMount} from 'svelte';
  import {detectObjectShape,objectShapes,parseProductSize} from '@schubert/contracts';
  import {lengthInput} from '@schubert/geometry';
  import {command} from '#lib/client/api.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import './part-forms.css';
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
<div class="own-product part-form" role="group" aria-labelledby={id+'-own-title'} onkeydown={enter} onpaste={paste}>
  <h3 id={id+'-own-title'}>Eigenes Produkt anlegen</h3>
  <label>Name<input bind:this={first!} bind:value={name} maxlength="150" placeholder="z. B. Waschtisch Modell Nora" autocomplete="off"/></label>
  <div class="sizes"><div class="trio"><label>Breite ({units.unit})<LengthInput bind:value={width}/></label><label>Tiefe ({units.unit})<LengthInput bind:value={depth}/></label><label>Höhe ({units.unit})<LengthInput bind:value={height} placeholder="offen"/></label></div>
    <p class="quiet" class:read={!!read} role="status">{read||'Tipp: „60 × 46 × 15 cm“ aus dem Datenblatt kopieren und hier einfügen, dann füllen sich alle drei.'}</p></div>
  <label>Form im Plan<span class="shape-row"><ShapeIcon {shape} size={40}/><select value={shape} onchange={event=>chosenShape=event.currentTarget.value}>{#each objectShapes as item}<option value={item.key}>{item.label}</option>{/each}</select></span></label>
  <details class="more"><summary>Hersteller, Artikelnummer und Link ergänzen</summary><div>
    <div class="pair"><label>Hersteller<input bind:value={manufacturer} maxlength="120" autocomplete="off"/></label><label>Artikelnummer<input bind:value={article} maxlength="80" autocomplete="off"/></label></div>
    <label>Link zum Produkt<input bind:value={link} type="url" maxlength="500" placeholder="https://"/></label>
    <label>Woher stammen die Maße?<select bind:value={basis}><option value="datasheet">Datenblatt oder Herstellerseite</option><option value="measured">Selbst gemessen</option><option value="estimate">Geschätzt, noch zu prüfen</option></select></label>
    <label>Notiz<textarea bind:value={notes} rows="2" maxlength="600"></textarea></label>
  </div></details>
  {#if error}<p class="message stop" role="alert">{error}</p>{/if}
  <div class="actions"><button type="button" class="btn" onclick={oncancel}>Zurück zur Suche</button><button type="button" class="btn primary" disabled={busy} onclick={save}>{busy?'Wird gespeichert …':'Speichern und auswählen'}</button></div>
</div>
<style>
  .sizes { display: grid; gap: 10px; } .read { color: var(--success); }
  .shape-row { display: flex; align-items: center; gap: 14px; color: var(--forest); } .shape-row :global(svg) { flex: none; }
  .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; }
  @media (max-width: 760px) { .actions .btn { flex: 1; min-height: 48px; } }
</style>
