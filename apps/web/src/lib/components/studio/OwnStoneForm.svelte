<script lang="ts">
  import {onMount} from 'svelte';
  import {ownStoneTypes,stoneTones} from '@schubert/contracts';
  import {command} from '#lib/client/api.ts';
  import './part-forms.css';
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
<div class="own-stone part-form" role="group" aria-labelledby={id+'-own-title'} onkeydown={enter}>
  <h3 id={id+'-own-title'}>Eigenen Stein anlegen</h3>
  <span class="sample" style={`background-color:${look.color};${look.path?`background-image:url('${look.path}')`:''}`} aria-hidden="true"></span>
  <label>Name des Steins<input bind:this={first!} bind:value={name} maxlength="120" placeholder="z. B. Nordisch Dunkel" autocomplete="off"/></label>
  <label>Gesteinsart<select bind:value={family}>{#each ownStoneTypes as item}<option value={item.key}>{item.label}</option>{/each}</select></label>
  <div class="colour"><span id={id+'-colour'}>Farbe</span><div class="tones" role="group" aria-labelledby={id+'-colour'}>{#each stoneTones as tone}<button type="button" aria-label={tone.label} title={tone.label} aria-pressed={color===tone.color} onclick={()=>color=color===tone.color?null:tone.color}><span style={`background:${tone.color}`}></span></button>{/each}</div>
    <label class="exact"><input type="color" value={color??look.color} oninput={event=>color=event.currentTarget.value}/>Farbe genau wählen</label>
    <p class="quiet" role="status">{color?`${picked?.label??'Eigene Farbe'} gewählt.`:look.path?'Der Name ist bekannt, das passende Steinbild wird verwendet.':look.known?'Farbe nach dem Namen vorgeschlagen.':'So sieht der Stein in Plan und 3D aus.'} Ein Foto Ihrer Platte ergänzen Sie später unter „Echte Platte“.</p></div>
  <details class="more"><summary>Herkunft, Lieferant und Notiz</summary><div><label>Herkunft<input bind:value={origin} maxlength="120" autocomplete="off"/></label><label>Lieferant<input bind:value={supplier} maxlength="120" autocomplete="off"/></label><label>Notiz<textarea bind:value={notes} rows="2" maxlength="600"></textarea></label></div></details>
  {#if error}<p class="message stop" role="alert">{error}</p>{/if}
  <div class="actions"><button type="button" class="btn" onclick={oncancel}>Zurück zur Suche</button><button type="button" class="btn primary" disabled={busy} onclick={save}>{busy?'Wird gespeichert …':'Speichern und verwenden'}</button></div>
</div>
<style>
  .own-stone { gap: 16px; margin: 6px 0 14px; }
  /* The slab itself, as it will lie in the plan. */
  .sample { display: block; height: 112px; border-radius: var(--radius-control); background-size: 300px; box-shadow: inset 1.5px 1.5px 0 rgb(255 255 255 / .5), inset -1.5px -1.5px 0 rgb(0 0 0 / .24), 0 1px 3px rgb(20 18 14 / .28); transition: background-color var(--move) var(--ease); }
  .colour { display: grid; gap: 6px; } .colour > span { font-weight: 550; }
  .tones { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); margin-inline: -6px; } .tones button { display: grid; place-items: center; height: 44px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; } .tones span { width: 30px; height: 30px; border: 1px solid var(--muted); border-radius: 50%; box-sizing: border-box; }
  .tones button[aria-pressed=true] span { outline: 3px solid var(--forest); outline-offset: 2px; } .tones button:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
  .exact { display: flex !important; align-items: center; gap: 12px !important; font-weight: 500; cursor: pointer; } .exact input { width: 56px; height: 44px; }
  .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; }
  .actions .btn { flex: 1 1 auto; min-height: 44px; }
  @media (max-width: 760px) { .actions .btn { min-height: 48px; } }
</style>
