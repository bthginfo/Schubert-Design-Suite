<script lang="ts">
  import {planningProgress,planningStepLabel,type PlanningStep,type DesignSnapshot} from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  import {studioAssistantReply} from '#lib/client/studio-assistant.ts';
  let {snapshot,step,onstep,onadd,oninspect,onai,readonly=false,presetId=null}: {
    snapshot:DesignSnapshot;step:PlanningStep;presetId?:string|null;onstep:(step:PlanningStep)=>void;
    onadd:(kind:string)=>void;oninspect:(tab:string)=>void;onai:(prompt:string)=>void;readonly?:boolean;
  }=$props();
  const steps:PlanningStep[]=['geometry','design','review','output'];
  const memorial=$derived(snapshot.kind==='memorial');
  const progress=$derived(planningProgress(snapshot,presetId));
  const hasBase=$derived(progress.hasBase),hasInscription=$derived(progress.hasInscription);
  function nextDesign(){onstep('design');if(!readonly&&memorial&&!hasInscription)onadd('inscription');else if(!readonly&&!memorial&&!progress.hasDesign)onadd('stone_piece');}
  const hints=$derived({
    geometry:progress.preset.id==='memorial_existing'?'Bekannte Bestandsmaße und Unterlagen erfassen. Neue Beschriftung getrennt vom Bestand planen.':!memorial&&progress.preset.firstElement==='stone_piece'?'Länge, Tiefe, Materialstärke und Einbaubezüge des Bauteils erfassen.':memorial?'Form, Außenmaße und Material des Steins festlegen.':'Innenmaße und Öffnungen erfassen. Die Zeichnung zeigt die lichten Innenmaße des Raums.',
    design:memorial?'Wörtlichen Text gestalten. Einfassung und Zubehör ergänzen.':'Natursteinbauteile, Oberflächen, Kanten und Ausschnitte planen.',
    review:memorial?'Maße, Inschrift und offene Nachweise am aktuellen Stand prüfen.':'Maße, Anschlüsse und offene Nachweise am aktuellen Stand prüfen.',
    output:'Planungs-PDF, Stückliste oder eine Kundenvisualisierung vorbereiten.'
  });
  function ask(){
    // Short, step-bound questions. The assistant only proposes; changes are applied in the studio.
    const prompts={geometry:progress.preset.id==='memorial_existing'?'Welche Bestandsmaße oder Unterlagen fehlen noch? Vorhandene Schrift bleibt unverändert.':!memorial&&progress.preset.firstElement==='stone_piece'?'Welche Angaben zu Länge, Tiefe, Stärke oder Einbau fehlen noch?':memorial?'Welche Angaben zu Steinform und Maßen fehlen noch?':'Welche Raummaße, Wandstärken oder Öffnungen fehlen noch?',design:memorial?'Schlage eine Gestaltung für die Inschrift vor. Namen, Daten und Zeilen bleiben exakt.':'Welche Angaben zu Material, Kanten oder Ausschnitten fehlen noch?',review:'Erkläre die offenen Punkte der Prüfliste nach Dringlichkeit. Nichts ändern.',output:'Was sollte die Kundenpräsentation enthalten? Nichts ändern.'};
    studioAssistantReply.set(null);
    onai(prompts[step]);
  }
  /** Compact step word, always a part of the full label (e.g. „Maße“ of „Stein & Maße“). */
  function shortLabel(item:PlanningStep,label:string){const parts=label.split(' & ');return parts.length<2?label:item==='geometry'?parts[1]:parts[0];}
  const reply=$derived($studioAssistantReply?.variantId===snapshot.variantId&&$studioAssistantReply.step===step?$studioAssistantReply:null);
</script>

<div class="planning-flow">
  <nav class="planning-steps" aria-label={memorial?'Arbeitsschritte im Grabmalstudio':'Arbeitsschritte im Raumstudio'}>
    {#each steps as item, index}
      {@const label=planningStepLabel(snapshot.kind,item,presetId)}
      <!-- The accessible name is the full label; the compact word is part of it and stays visible. -->
      <button type="button" class:current={step===item} aria-current={step===item?'step':undefined} title={`${label} · ${hints[item]}`} onclick={()=>onstep(item)}>
        <span class="step-number" aria-hidden="true">{index+1}</span><span class="sr-only">Schritt {index+1}: </span><span class="step-long">{label}</span><span class="step-short" aria-hidden="true">{shortLabel(item,label)}</span>
      </button>
    {/each}
  </nav>
  <div class="step-task">
    <div class="step-actions">
      {#if step==='geometry'}
        {#if hasBase}<button type="button" class="flow-action" onclick={nextDesign}><Icon name="arrow" size={15}/>{memorial?'Inschrift gestalten':'Bauteile gestalten'}</button>{:else}<button type="button" class="flow-action quiet" disabled={readonly} onclick={()=>onadd(progress.preset.firstElement)}><Icon name="plus" size={15}/>Grundmaße erfassen</button>{/if}
      {:else if step==='design'}
        {#if progress.hasDesign}<button type="button" class="flow-action" onclick={()=>onstep('review')}><Icon name="check" size={15}/>Entwurf prüfen</button>{:else}<button type="button" class="flow-action" disabled={readonly} onclick={()=>onadd(hasBase?(memorial?'inscription':'stone_piece'):progress.preset.firstElement)}><Icon name="plus" size={15}/>{!hasBase?'Zuerst Grundmaße erfassen':memorial?'Beschriftung anlegen':'Steinbauteil ergänzen'}</button>{/if}
      {:else if step==='review'}
        <button type="button" class="flow-action" onclick={()=>oninspect('checks')}><Icon name="check" size={15}/>Prüfliste öffnen</button>
      {:else}
        <button type="button" class="flow-action" onclick={()=>oninspect('images')}><Icon name="image" size={15}/>Ausgaben öffnen</button>
      {/if}
      <button type="button" class="flow-ai" aria-label="KI für diesen Schritt" title="KI für diesen Schritt · schlägt nur vor, Sie entscheiden" onclick={ask}><Icon name="spark" size={15}/><span>KI für diesen Schritt</span></button>
    </div>
  </div>
  <div class="ai-reply-row" role="status">{#if reply}<p class="ai-reply" class:proposal={reply.kind==='proposal'}><Icon name={reply.kind==='proposal'?'spark':'help'} size={14}/><span><strong>{reply.kind==='proposal'?'Änderungsvorschlag liegt vor':'Kein Änderungsvorschlag – nur Hinweise'}</strong> {reply.kind==='proposal'?'Im Assistenten ansehen und dann übernehmen oder verwerfen. Bis dahin bleibt der Plan unverändert.':'Die Antwort ändert nichts am Plan.'}</span><button type="button" aria-label="Hinweis zur KI-Antwort ausblenden" onclick={()=>studioAssistantReply.set(null)}><Icon name="close" size={12}/></button></p>{/if}</div>
</div>

<style>
  /* Queries refer to the studio's own width (e.g. with the assistant open), not the window. */
  .planning-flow { position: relative; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 8px; min-width: 0; }
  .planning-steps { display: flex; align-items: stretch; min-width: 0; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; }
  .planning-steps::-webkit-scrollbar { display: none; }
  .planning-steps button { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 7px; flex: 0 0 auto; min-height: 42px; padding: 4px 8px; border-radius: var(--radius-control); color: color-mix(in srgb, var(--ink) 78%, var(--muted)); font-size: 14px; font-weight: 500; line-height: 1.35; white-space: nowrap; }
  .step-number { display: inline-grid; place-items: center; flex: none; width: 21px; height: 21px; border: 1px solid color-mix(in srgb, var(--muted) 45%, var(--line)); border-radius: 50%; color: var(--muted); font-size: 12.5px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .planning-steps button:hover { background: var(--wash); color: var(--ink); }
  .planning-steps button.current { color: var(--forest); font-weight: 650; }
  .planning-steps button.current::after { content: ''; position: absolute; right: 8px; bottom: 1px; left: 8px; height: 2px; background: var(--forest); }
  .planning-steps button.current .step-number { border-color: var(--forest); background: var(--forest); color: var(--on-accent); }
  .planning-steps button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  .step-short { display: none; }
  .step-actions { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .step-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 6px 12px; border-radius: var(--radius-control); color: var(--forest); font-size: 14px; font-weight: 600; white-space: nowrap; }
  /* The next step stays secondary to saving and adding: outlined, always in the same place. */
  .step-actions .flow-action { border: 1px solid color-mix(in srgb, var(--forest) 45%, var(--line)); background: var(--paper); }
  .step-actions .flow-action:hover:not(:disabled), .step-actions .flow-ai:hover { background: var(--accent-wash); }
  .step-actions .flow-action:disabled { opacity: .55; cursor: not-allowed; }
  .step-actions .flow-ai { min-width: 40px; padding-inline: 10px; font-weight: 500; }
  .ai-reply-row { flex: 1 0 100%; min-width: 0; }
  .ai-reply-row:empty { display: none; }
  .ai-reply { display: flex; align-items: center; gap: 8px; margin: 4px 0; padding: 5px 5px 5px 12px; border-radius: var(--radius-control); background: var(--wash); color: var(--ink); font-size: 14px; line-height: 1.45; }
  .ai-reply.proposal { background: var(--accent-wash); }
  .ai-reply > span { flex: 1; min-width: 0; }
  .ai-reply strong { font-weight: 650; }
  .ai-reply.proposal strong { color: var(--forest); }
  .ai-reply button { display: grid; place-items: center; flex: none; min-height: 34px; min-width: 34px; padding: 0; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--muted); cursor: pointer; }
  .ai-reply button:hover { background: var(--paper); }
  /* Header shared with the title: the reply opens below it instead of widening the row. */
  @container (min-width: 1090px) {
    .planning-flow { flex-wrap: nowrap; }
    .flow-ai span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .ai-reply-row { position: absolute; top: calc(100% + 60px); right: 0; z-index: 6; width: min(460px, 100%); }
    .ai-reply { margin: 0; border: 1px solid var(--line); background: var(--paper); box-shadow: var(--overlay-shadow); }
    .ai-reply.proposal { background: var(--paper); }
  }
  @container (min-width: 1090px) and (max-width: 1330px) {
    .step-long { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .step-short { display: inline; }
    .step-actions .flow-action > :global(svg) { display: none; }
  }
  @container (max-width: 880px) {
    .flow-ai span, .step-long { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .step-short { display: inline; }
    .planning-steps button { padding-inline: 8px; }
  }
  @container (max-width: 620px) {
    .planning-flow { gap: 2px 0; }
    .planning-steps { flex: 1 0 100%; }
    .planning-steps button { flex: 1 0 auto; min-height: 44px; padding-inline: 4px; gap: 5px; }
    .planning-steps button.current::after { right: 4px; left: 4px; }
    .step-task { flex: 1 0 100%; }
    .step-actions .flow-action { flex: 1; min-height: 44px; }
    .step-actions .flow-ai { min-width: 44px; min-height: 44px; }
    .ai-reply button { min-height: 44px; min-width: 44px; }
  }
</style>
