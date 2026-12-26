<script lang="ts">
 import {accentNames,accentPalette,appearanceModes,appearanceStyle,railPalette,surfacePalette,type Appearance} from '@schubert/contracts';
 import Icon from './Icon.svelte';
 import AccentName from './AccentName.svelte';
 let {accent=$bindable<Appearance['accent']>('forest'),mode=$bindable<Appearance['mode']>('light'),disabled=false}:{accent?:Appearance['accent'];mode?:Appearance['mode'];disabled?:boolean}=$props();
 const uid=$props.id();
 /** The thumbnails use the real surfaces, so they never drift from the theme they announce. */
 const thumbnail=(surface:'light'|'dark')=>{const p=surfacePalette[surface];return `--t-rail:${railPalette[surface].surface};--t-canvas:${p.canvas};--t-paper:${p.paper};--t-line:${p.line};--t-ink:${p.muted}`;};
</script>
<div class="appearance-picker">
 <fieldset {disabled}><legend>Akzentfarbe</legend><p>Für Knöpfe, Links und das, was gerade ausgewählt ist.</p><div class="accent-choices">
  {#each Object.keys(accentNames) as value}<label class:chosen={accent===value}><input type="radio" name={uid+'-accent'} {value} bind:group={accent}/><span class="accent-swatch" style={'color-scheme:'+(mode==='system'?'light dark':mode)+';background:light-dark('+accentPalette[value as Appearance['accent']].light+','+accentPalette[value as Appearance['accent']].dark+');color:light-dark(#fff,#15201c)'} aria-hidden="true">{#if accent===value}<Icon name="check" size={18}/>{/if}</span><AccentName accent={value as Appearance['accent']} {mode}/></label>{/each}
 </div></fieldset>
 <fieldset {disabled}><legend>Erscheinungsbild</legend><div class="mode-choices">
  {#each Object.entries(appearanceModes) as [value,label]}<label class:chosen={mode===value}><span class="mode-preview" aria-hidden="true">{#each value==='system'?['light','dark']:[value] as surface}<span class="mini" style={thumbnail(surface as 'light'|'dark')}><i></i><b></b><b></b></span>{/each}</span><span class="mode-copy"><input type="radio" name={uid+'-mode'} {value} bind:group={mode}/><span><strong>{label}</strong><small>{value==='light'?'Helle Arbeitsfläche':value==='dark'?'Gedämpfte Arbeitsfläche':'Folgt der Geräteeinstellung'}</small></span></span></label>{/each}
 </div></fieldset>
 <div class="appearance-preview" style={appearanceStyle({accent,mode})} aria-label="Vorschau Ihrer Darstellung"><div><strong>So sieht Ihre Auswahl aus</strong><p><AccentName {accent} {mode}/>, {appearanceModes[mode]}</p></div><span class="preview-button"><Icon name="check" size={16}/>Ausgewählt</span></div>
</div>
<style>
  .appearance-picker { display: grid; gap: 30px; margin-top: 22px; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; } fieldset:disabled { opacity: .6; }
  legend { padding: 0; color: var(--ink); font-size: var(--type-card); font-weight: 600; }
  fieldset > p { margin: 3px 0 14px; color: var(--muted); line-height: 1.5; }
  .accent-choices { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
  .accent-choices label { position: relative; display: flex; flex-direction: column; align-items: center; gap: 10px; min-height: 100px; padding: 14px 6px 12px; border-radius: var(--radius-control); color: var(--muted); line-height: 1.3; text-align: center; cursor: pointer; }
  .accent-choices label.chosen { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); color: var(--ink); font-weight: 600; }
  .accent-swatch { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; color: #fff; box-shadow: inset 0 1px 0 #ffffff2e, var(--contact); }
  .accent-choices input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .accent-choices label:has(:focus-visible), .mode-choices label:has(:focus-visible) { outline: 2px solid var(--forest); outline-offset: 3px; }
  .mode-choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
  .mode-choices label { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 12px; border-radius: var(--radius-panel); box-shadow: inset 0 0 0 1px var(--field-edge); cursor: pointer; }
  .mode-choices label.chosen { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); }
  .mode-copy { display: flex; align-items: flex-start; gap: 11px; padding: 2px 2px 4px; line-height: 1.4; }
  .mode-choices input { flex: none; width: 20px; height: 20px; margin: 1px 0 0; accent-color: var(--forest); }
  .mode-choices strong { font-weight: 600; } .mode-choices small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); }
  .mode-preview { display: flex; height: 104px; border-radius: var(--radius-control); box-shadow: 0 0 0 1px var(--line); overflow: hidden; }
  .mini { position: relative; display: grid; flex: 1; grid-template-rows: auto 1fr; gap: 9px; min-width: 0; padding: 15px 12px 0 calc(22% + 12px); background: var(--t-canvas); }
  .mini i { position: absolute; inset: 0 auto 0 0; width: 22%; background: var(--t-rail); }
  .mini b { display: block; } .mini b:nth-of-type(1) { width: 52%; height: 8px; border-radius: 2px; background: var(--t-ink); } .mini b:nth-of-type(2) { border: 1px solid var(--t-line); border-bottom: 0; border-radius: 4px 4px 0 0; background: var(--t-paper); }
  .appearance-preview { display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 20px 22px; border-radius: var(--radius-panel); background: var(--workspace-surface, var(--canvas)); box-shadow: inset 0 0 0 1px var(--line); color: var(--ink); }
  .appearance-preview strong { font-size: var(--type-card); font-weight: 600; } .appearance-preview p { margin-top: 2px; color: var(--muted); }
  .preview-button { display: inline-flex; align-items: center; gap: 8px; padding: 11px 16px; border-radius: var(--radius-control); background: var(--forest); color: var(--on-accent); font-weight: 600; white-space: nowrap; }
  @media (max-width: 650px) {
    .accent-choices { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .mode-choices { grid-template-columns: 1fr; gap: 10px; }
    .mode-choices label { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: 14px; }
    .mode-preview { height: 64px; } .mode-copy { align-items: center; } .mode-choices input { margin: 0; }
    .appearance-preview { flex-wrap: wrap; }
  }
</style>
