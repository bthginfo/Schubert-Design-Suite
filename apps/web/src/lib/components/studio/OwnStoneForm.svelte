<script lang="ts">
  import {onMount} from 'svelte';
  import {ownStoneTypes,stoneTones} from '@schubert/contracts';
  import {command} from '#lib/client/api.ts';
  import {stoneAppearance} from './stone-appearance.ts';
  /** Lives inside the surrounding dialog form, therefore a group with its own button instead of a nested form. */
  let {id,startName='',onsaved,oncancel}:{id:string;startName?:string;onsaved:(material:any)=>void;oncancel:()=>void}=$props();
  // svelte-ignore state_referenced_locally
  let name=$state(startName),family=$state('granit'),color=$state<string|null>(null),origin=$state(''),supplier=$state(''),notes=$state(''),busy=$state(false),error=$state('');
  let first:HTMLInputElement;
  const look=$derived(stoneAppearance({name,properties:{family,...(color?{color}:{})}})),picked=$derived(stoneTones.find(tone=>tone.color===color));
  async function save(){
    if(busy)return;error='';if(name.trim().length<2){error='Bitte einen Namen eingeben.';first?.focus();return;}
    if(!look.known){error='Bitte eine Farbe wählen.';return;}
    busy=true;try{const result=await command('catalog.own_stone.create',undefined,{name,family,color,origin,supplier,notes});onsaved(result.material);}
    catch(cause){error=cause instanceof Error?cause.message:'Der Stein konnte nicht gespeichert werden. Ihre Eingaben bleiben erhalten.';}finally{busy=false;}
  }
  function enter(event:KeyboardEvent){if(event.key==='Enter'&&event.target instanceof HTMLInputElement){event.preventDefault();void save();}}
  onMount(()=>first?.focus());
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="own-stone" role="group" aria-labelledby={id+'-own-title'} onkeydown={enter}>
  <h3 id={id+'-own-title'}>Eigenen Stein anlegen</h3>
  <label>Name des Steins<input bind:this={first!} bind:value={name} maxlength="120" placeholder="z. B. Nordisch Dunkel" autocomplete="off"/></label>
  <label>Gesteinsart<select bind:value={family}>{#each ownStoneTypes as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
  <div class="colour"><span class="sample" style={`background-color:${look.color};${look.path?`background-image:url('${look.path}')`:''}`} aria-hidden="true"></span>
    <div><span id={id+'-colour'}>Farbe</span><div class="tones" role="group" aria-labelledby={id+'-colour'}>{#each stoneTones as tone}<button type="button" aria-label={tone.label} title={tone.label} aria-pressed={color===tone.color} style={`background:${tone.color}`} onclick={()=>color=color===tone.color?null:tone.color}></button>{/each}<label class="exact">Genau<input type="color" value={color??look.color} oninput={event=>color=event.currentTarget.value}/></label></div></div></div>
  <p class="hint" role="status">{color?`${picked?.label??'Eigene Farbe'} gewählt.`:look.path?'Der Name ist bekannt, das passende Steinbild wird verwendet.':look.known?'Farbe nach dem Namen vorgeschlagen.':'Die Farbe bestimmt, wie der Stein in Plan und 3D aussieht.'} Ein Foto Ihrer Platte ergänzen Sie später unter „Echte Platte“.</p>
  <details><summary>Herkunft, Lieferant und Notiz ergänzen</summary><label>Herkunft<input bind:value={origin} maxlength="120" autocomplete="off"/></label><label>Lieferant<input bind:value={supplier} maxlength="120" autocomplete="off"/></label><label>Notiz<textarea bind:value={notes} rows="2" maxlength="600"></textarea></label></details>
  {#if error}<p class="problem" role="alert">{error}</p>{/if}
  <div class="actions"><button type="button" class="btn" onclick={oncancel}>Zurück zur Suche</button><button type="button" class="btn primary" disabled={busy} onclick={save}>{busy?'Wird gespeichert …':'Speichern und verwenden'}</button></div>
</div>
<style>
  .own-stone{display:grid;gap:12px;margin:6px 0 14px;padding:16px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--wash)}h3{margin:0;font-size:16px;font-weight:600}
  label{display:grid;gap:6px;margin:0;font-size:14px;font-weight:500;line-height:1.4}input:not([type=color]),select,textarea{box-sizing:border-box;width:100%;min-height:44px;padding:9px 11px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper);color:var(--ink);font:inherit;font-size:14px}
  .colour{display:flex;gap:14px;font-size:14px;font-weight:500}.colour>div{flex:1;min-width:0}.sample{flex:none;width:76px;min-height:92px;border:1px solid var(--line);border-radius:var(--radius-control);background-size:cover}
  .tones{display:flex;flex-wrap:wrap;gap:8px;margin-top:7px}.tones button{width:36px;height:36px;padding:0;border:1px solid var(--muted);border-radius:var(--radius-control);cursor:pointer}.tones button[aria-pressed=true]{outline:3px solid var(--forest);outline-offset:2px}.tones button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
  .exact{display:flex;align-items:center;gap:8px;min-height:36px}.exact input{width:44px;height:36px;padding:2px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper)}
  .hint{margin:0;color:var(--muted);font-size:14px;line-height:1.5}details{margin:0;font-size:14px}details label{margin-top:10px}.problem{margin:0;padding:10px 12px;border-radius:var(--radius-control);background:var(--danger-wash);color:var(--danger);font-size:14px}.actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
  @media(max-width:760px){input:not([type=color]),select,textarea{min-height:48px;font-size:16px}.tones button,.exact input{width:46px;height:46px}.actions .btn{flex:1;min-height:48px}}
</style>
