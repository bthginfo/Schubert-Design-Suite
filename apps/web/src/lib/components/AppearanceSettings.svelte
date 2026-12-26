<script lang="ts">
 import {untrack,tick} from 'svelte';
 import {refreshAll,beforeNavigate} from '$app/navigation';
 import {defaultAppearance,type Appearance} from '@schubert/contracts';
 import {command} from '#lib/client/api.ts';
 import type {AppData} from '#lib/client/types.ts';
 import AppearancePicker from './AppearancePicker.svelte';
 let {data}:{data:AppData}=$props();
 let accent=$state<Appearance['accent']>(untrack(()=>data.summary.appearance?.accent??defaultAppearance.accent)),mode=$state<Appearance['mode']>(untrack(()=>data.summary.appearance?.mode??defaultAppearance.mode));
 let version=$state(untrack(()=>data.summary.appearance?.version??0)),busy=$state(false),error=$state(''),notice=$state('');
 const dirty=$derived(accent!==(data.summary.appearance?.accent??defaultAppearance.accent)||mode!==(data.summary.appearance?.mode??defaultAppearance.mode));
 $effect(()=>{version=data.summary.appearance?.version??0;accent=data.summary.appearance?.accent??defaultAppearance.accent;mode=data.summary.appearance?.mode??defaultAppearance.mode;});
 beforeNavigate(event=>{if(dirty&&!busy&&!window.confirm('Ihre Darstellung wurde noch nicht gespeichert. Möchten Sie die Auswahl verwerfen?'))event.cancel();});
 async function save(event:SubmitEvent){event.preventDefault();if(busy)return;busy=true;error='';notice='';try{await command('account.appearance.update',undefined,{accent,mode},version);await refreshAll();notice='Ihre Darstellung wurde gespeichert. Sie gilt nur für Ihren Zugang.';}catch(cause){error=cause instanceof Error?cause.message:'Darstellung konnte nicht gespeichert werden. Bitte erneut versuchen.';}finally{busy=false;await tick();document.getElementById('appearance-notice')?.focus();}}
 function reset(){accent=defaultAppearance.accent;mode=defaultAppearance.mode;notice='';}
</script>
<section class="panel appearance-settings" id="appearance" aria-labelledby="appearance-heading" data-feedback-private>
 <header class="panel-header"><div><h2 id="appearance-heading">Ihre Darstellung</h2><p>Gilt für Ihren Zugang, auf allen Geräten.</p></div></header>
 <form onsubmit={save}><div class="panel-body"><p class="appearance-description">Wählen Sie eine Farbe für Knöpfe und Links und ob es hell oder dunkel sein soll. Pläne, Steine und PDFs behalten ihre eigenen Farben.</p><AppearancePicker bind:accent bind:mode disabled={busy}/></div>
 <footer class="panel-footer" class:pending={dirty}><button class="text-link" type="button" disabled={busy||(accent==='forest'&&mode==='light')} onclick={reset}>Schubert-Standard auswählen</button><button class="btn primary" disabled={busy||!dirty}>{busy?'Wird gespeichert …':'Darstellung speichern'}</button></footer>
 {#if error||notice}<div class="appearance-notice"><p id="appearance-notice" class:field-error={!!error} role={error?'alert':'status'} tabindex="-1">{error||notice}</p>{#if error}<button class="text-link mt" type="button" disabled={busy} onclick={()=>refreshAll()}>Gespeicherte Auswahl neu laden</button>{/if}</div>{/if}</form>
</section>
<style>
  .appearance-settings { margin-bottom: 44px; scroll-margin-top: 24px; }
  .appearance-settings .panel-body { max-width: 860px; }
  .appearance-description { max-width: 68ch; line-height: 1.55; }
  .appearance-settings .panel-footer { flex-wrap: wrap; gap: 12px 16px; max-width: 860px; }
  .appearance-notice { padding: 14px 0 0; } .appearance-notice p:not(.field-error) { color: var(--success); font-weight: 550; }
  @media (max-width: 760px) {
    .appearance-settings .panel-footer .btn { width: 100%; }
    /* An unsaved choice keeps its button within reach, right above the navigation. */
    .appearance-settings .panel-footer.pending { position: sticky; bottom: var(--bar-room); z-index: 25; margin-inline: -10px; padding: 10px 12px; border: 0; border-radius: 30px; background: var(--glass); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--glass-rim); }
  }
</style>
