<script lang="ts">
  import type {AppData} from '#lib/client/types.ts';
  import {guides} from '#lib/client/help-content.ts';
  import {fieldHelp} from '#lib/client/field-help.ts';
  import {permitted} from '#lib/client/api.ts';
  import Icon from './Icon.svelte';
  import {studioAssistantContext} from '#lib/client/studio-assistant.ts';
  import type {PlanningStep} from '@schubert/contracts';
  let {data,available,onchat,onaction,compact=false}:{data:AppData;available:boolean;compact?:boolean;onchat:(prompt:string)=>void;onaction:(action:string)=>void}=$props();
  const slug=$derived(data.path?.split('/')[0]??'');
  const studio=$derived(data.view==='studio');
  const kind=$derived(data.detail?.kind==='room_plan'?'room':'memorial');
  const mapping:Record<string,string>={office:'sales',purchasing:'purchasing',customers:'customer',inquiries:'customer',orders:'orders',quotes:'sales','change-orders':'sales',invoices:'finance',payments:'finance',suppliers:'purchasing','purchase-orders':'purchasing',stock:'inventory',inventory:'inventory',team:'team',time:'time',documents:'documents',reports:'reports',settings:'ai',account:'orientation',dispatch:'dispatch',assignments:'assignment',deliveries:'handover',acceptances:'handover',defects:'handover'};
  const guide=$derived(guides.find(g=>g.id===(studio?kind:mapping[slug]??'orientation')&&(!g.permission||permitted(data,g.permission)))??guides.find(g=>g.id==='orientation')!);
  const title=$derived(data.module?.label??(studio?'Planungsstudio':slug==='dispatch'?'Einsatzplanung':slug==='settings'?'Einstellungen':slug==='account'?'Meine Einstellungen':'Heute'));
  const fields=$derived((data.module?.fields??[]).filter(field=>field.required&&fieldHelp(field)).slice(0,5));
  const genericSuggestions=$derived(studio?(kind==='room'?[
    {label:'Aus Skizze oder Maßen starten',prompt:'Ich möchte aus einer Skizze oder meinen Maßen einen bearbeitbaren Grundriss erstellen. Frage mich nach den lichten Innenmaßen, Raumhöhe, Wandstärke und den vorhandenen Unterlagen. Bereite erst nach Klärung einen Entwurf zur Vorschau vor.'},
    {label:'Raumaufteilung besprechen',prompt:'Hilf mir, diesen Raum weiterzuplanen. Prüfe die vorhandenen Maße, Öffnungen und Bewegungsflächen und frage gezielt nach fehlenden Angaben.'},
    {label:'Ausgewähltes Objekt ändern',prompt:'Ich möchte die ausgewählte Komponente ändern. Frage mich nach der gewünschten Position oder Größe und bereite anschließend einen prüfbaren Änderungsvorschlag vor.'},
    {label:'Materialkonzept entwickeln',prompt:'Entwickle mit mir ein stimmiges Naturstein- und Materialkonzept für diesen Raum. Berücksichtige vorhandene Produkte und frage nach meinen Gestaltungswünschen.'}
  ]:[
    {label:'Mit einem Grabmalentwurf beginnen',prompt:'Ich möchte einen bearbeitbaren Grabmalentwurf aus meinen Maßen oder einer Skizze beginnen. Frage gezielt nach Breite, Höhe, Stärke und meinen Gestaltungswünschen. Bereite danach eine Vorschau vor.'},
    {label:'Inschrift gestalten',prompt:'Hilf mir, die vorhandenen Inschriftgruppen ruhig und stimmig anzuordnen. Bewahre Namen, Daten und Wortlaut exakt. Frage mich nach der gewünschten Größe und Ausrichtung.'},
    {label:'Grabmal weiterentwickeln',prompt:'Besprich mit mir die Gestaltung dieses Grabmals. Berücksichtige Stein, Einfassung, Material und Bestand. Frage zuerst nach den konkreten Änderungswünschen.'},
    {label:'Planstand prüfen',prompt:'Prüfe den gespeicherten Grabmalentwurf und nenne die drei wichtigsten noch offenen Angaben für die nächste Planung.'}
  ]):[{label:'Nächsten Schritt besprechen',prompt:'Was ist auf dieser Seite der sinnvolle nächste Schritt? Beziehe dich auf den aktuellen Vorgang und frage nach fehlenden Angaben.'},{label:'Vorgang zusammenfassen',prompt:'Fasse den aktuellen Vorgang kurz zusammen. Unterscheide bestätigte Angaben und offene Punkte.'}]);
  const stageSuggestions:Record<PlanningStep,{label:string;prompt:string}[]>={
    geometry:[{label:'Maße und Grundlagen klären',prompt:'Welche Angaben fehlen im aktuellen Planungsschritt? Frage gezielt nach dem Maßbezug und den benötigten Maßen.'},{label:'Aus Skizze oder Maßen starten',prompt:'Ich möchte einen ersten Entwurf aus meinen Maßen oder einer Skizze erstellen. Frage zuerst nach den fehlenden Angaben und erfinde keine Maße.'}],
    design:[{label:'Auswahl gezielt weitergestalten',prompt:'Hilf mir, die ausgewählte Komponente weiterzugestalten. Frage zuerst nach der konkreten Änderung. Vorhandene Namen, Daten und Maße genau erhalten.'},{label:'Material und Ausführung besprechen',prompt:'Besprich Material und Ausführung der ausgewählten Bauteile. Trenne vorhandene belegte Angaben von offenen Gestaltungswünschen.'}],
    review:[{label:'Offene Prüfpunkte erklären',prompt:'Erkläre die offenen Punkte der übergebenen Prüfliste mit Bauteilbezug. Nenne die nächsten drei Schritte. Verändere den Plan nicht.'},{label:'Kundenfragen vorbereiten',prompt:'Welche offenen Angaben muss ich mit dem Kunden klären? Formuliere kurze konkrete Rückfragen. Keine Planänderung oder Freigabe.'}],
    output:[{label:'Kundengespräch vorbereiten',prompt:'Bereite eine kurze Erläuterung dieses Planstands für das Kundengespräch vor. Benenne offene Angaben ausdrücklich.'},{label:'Passende Ausgabe wählen',prompt:'Hilf mir, zwischen Planungs-PDF, Stückliste und Kundenvisualisierung zu wählen. Verändere den Plan nicht und starte keinen Bildauftrag.'}]
  };
  const step=$derived($studioAssistantContext?.projectId===data.detail?.id?$studioAssistantContext?.step:undefined);
  const suggestions=$derived(step?stageSuggestions[step]:genericSuggestions);
</script>
<div class="companion-home">
  <section class="companion-intro"><h3>Wie kann ich helfen?</h3><p>Sie sind gerade in <strong>{title}</strong>. Hier finden Sie passende Hilfen und können Ihr Vorhaben im Chat besprechen.</p></section>
  <details open={!compact} class="companion-guide"><summary><Icon name="help" size={18}/>Diese Seite verstehen</summary><p>{guide.intro}</p><ol>{#each guide.steps as step}<li>{step}</li>{/each}</ol><span class="local-help"><Icon name="check" size={13}/>Sofort verfügbar, ohne KI-Verbrauch</span></details>
  {#if studio&&data.detail?.id}<section class="companion-tools"><h4>Mit der Planung weiterarbeiten</h4><button onclick={()=>onaction('image')}><Icon name="image" size={19}/><span>Realistisches Bild erstellen<small>Material, Licht und Perspektive gestalten</small></span><Icon name="chevron" size={16}/></button><button onclick={()=>onaction('photo')}><Icon name="camera" size={19}/><span>{kind==='memorial'?'Bestehendes Grabfoto bearbeiten':'Raumfoto als Grundlage verwenden'}<small>Foto auswählen und Änderungen beschreiben</small></span><Icon name="chevron" size={16}/></button><button onclick={()=>onaction('exports')}><Icon name="download" size={19}/><span>Pläne und Unterlagen ausgeben<small>Gespeicherten Stand prüfen und exportieren</small></span><Icon name="chevron" size={16}/></button></section>{/if}
  {#if fields.length}<details class="companion-guide"><summary><Icon name="file" size={18}/>Was trage ich hier ein?</summary><dl>{#each fields as field}<div><dt>{field.label}</dt><dd>{fieldHelp(field)}</dd></div>{/each}</dl></details>{/if}
  {#if available}<section class="companion-suggestions"><h4>Gemeinsam besprechen</h4>{#each suggestions as suggestion}<button onclick={()=>onchat(suggestion.prompt)}>{suggestion.label}<Icon name="chevron" size={16}/></button>{/each}<p>Der Vorschlag erscheint zuerst im Eingabefeld. Erst „Senden“ startet eine KI-Anfrage.</p></section>{/if}
  <a class="companion-help-link" href={'/help?from='+encodeURIComponent(slug)} onclick={()=>onaction('close')}>Hilfebereich und Einführung</a>
</div>
<style>
  .companion-home { flex: 1; min-height: 0; padding: 24px; overflow-y: auto; }
  h3 { font-size: var(--type-section); font-weight: 600; line-height: 1.3; }
  .companion-intro p { margin-top: 8px; color: var(--muted); line-height: 1.55; } .companion-intro strong { color: var(--ink); font-weight: 600; }
  .companion-guide { margin-top: 18px; } .companion-guide p { margin: 6px 0 0; color: var(--muted); line-height: 1.55; }
  .companion-guide ol { display: grid; gap: 10px; margin: 14px 0 16px; padding-left: 1.4em; line-height: 1.55; } .companion-guide li { padding-left: 4px; }
  .local-help { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: var(--type-note); }
  dl { display: grid; gap: 14px; margin: 0; padding: 10px 0 4px; } dt { font-weight: 600; } dd { margin: 3px 0 0; color: var(--muted); line-height: 1.55; }
  h4 { margin-bottom: 6px; font-size: 1rem; font-weight: 600; }
  .companion-tools, .companion-suggestions { margin-top: 28px; }
  .companion-tools button, .companion-suggestions button { display: flex; align-items: center; gap: 13px; width: 100%; min-height: 52px; padding: 10px 0; border: 0; border-bottom: 1px solid var(--line-soft); background: transparent; color: var(--ink); font-size: 1rem; line-height: 1.4; text-align: left; }
  .companion-suggestions button { justify-content: space-between; }
  .companion-tools button > span { flex: 1; min-width: 0; } .companion-tools small { display: block; margin-top: 2px; color: var(--muted); font-size: var(--type-note); font-weight: 400; }
  .companion-home button :global(svg) { flex: none; color: var(--muted); }
  .companion-suggestions p { margin-top: 12px; color: var(--muted); font-size: var(--type-note); line-height: 1.5; }
  .companion-help-link { display: flex; align-items: center; justify-content: space-between; min-height: 52px; margin-top: 24px; color: var(--forest); font-weight: 600; }
  @media (hover: hover) { .companion-home button:hover { color: var(--forest); } }
</style>
