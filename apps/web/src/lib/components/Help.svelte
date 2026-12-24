<script lang="ts">
 import HumanUsabilityTest from './HumanUsabilityTest.svelte';
 import {tick} from 'svelte';
 import {refreshAll} from '$app/navigation';
 import {page} from '$app/state';
 import {everydayGuides,faqsFor,helpFor,helpMatches,helpSections,helpTopic,type HelpGuide,type HelpSection} from '#lib/client/help-content.ts';
 import {TOUR_VERSION,tourResumeIndex} from '#lib/client/onboarding-tour.ts';
 import {fieldHelp} from '#lib/client/field-help.ts';
 import {command} from '#lib/client/api.ts';
 import type {AppData} from '#lib/client/types.ts';
 import Icon from './Icon.svelte';
 let {data}:{data:AppData}=$props();let query=$state(''),busy=$state(false),error=$state('');
 const permissions=$derived(data.context?.permissions??[]);
 const all=$derived(helpFor(permissions)),questions=$derived(faqsFor(permissions));
 const from=$derived(page.url.searchParams.get('from')),topic=$derived(helpTopic(from,page.url.searchParams.get('tab'),permissions));
 const daily=$derived(everydayGuides(data.context?.role,permissions));
 const term=$derived(query.trim());
 const sectionLabel=(id:HelpSection)=>helpSections.find(section=>section.id===id)?.label;
 const matches=$derived(term?all.filter(g=>helpMatches(term,g.title,g.intro,g.words,g.tip,...g.steps,sectionLabel(g.section))):all);
 const answers=$derived(term?questions.filter(f=>helpMatches(term,f.q,f.a)):questions);
 const sections=$derived(helpSections.map(section=>({...section,guides:matches.filter(g=>g.section===section.id),faqs:answers.filter(f=>f.section===section.id)})).filter(section=>section.guides.length||section.faqs.length));
 const paused=$derived(data.summary.onboarding?.status==='deferred'&&[2,3,TOUR_VERSION].includes(data.summary.onboarding?.guide_version)&&data.summary.onboarding?.step>0);
 const module=$derived(data.summary.helpModule);
 async function show(guide:HelpGuide){query='';await tick();const node=document.getElementById('guide-'+guide.id) as HTMLDetailsElement|null;if(!node)return;node.open=true;node.scrollIntoView({block:'start'});node.querySelector('summary')?.focus({preventScroll:true});}
 const ask=()=>window.dispatchEvent(new CustomEvent('schubert:assistant:open',{detail:{prompt:term}}));
 async function restart(resume=false){if(busy)return;busy=true;error='';try{await command('account.onboarding.update',undefined,{status:'in_progress',step:resume?tourResumeIndex(data.context?.permissions??[],data.summary.onboarding):0,guideVersion:TOUR_VERSION},data.summary.onboarding?.version);await refreshAll();if(document.querySelector('dialog.onboarding:not([open])'))window.dispatchEvent(new Event('schubert:tour:start'));}catch(cause){error=cause instanceof Error?cause.message:'Die Einführung konnte nicht gestartet werden.';}finally{busy=false;}}
</script>
<div class="page-heading help-heading"><div><h1>Wie können wir Ihnen helfen?</h1><p>Kurze Anleitungen für Ihre Arbeit, Schritt für Schritt.</p></div><div class="inline-actions">{#if paused}<button class="btn primary" disabled={busy} onclick={()=>restart(true)}>Einführung fortsetzen</button>{/if}<button class="btn" disabled={busy} onclick={()=>restart()}><Icon name="refresh" size={18}/>{busy?'Wird vorbereitet …':'Einführung neu starten'}</button></div></div>
{#if error}<div class="notice error" role="alert">{error}</div>{/if}
<div class="help-search field" data-tour="help-search"><label for="help-search">Anleitungen und Fragen durchsuchen</label><div><Icon name="search" size={22}/><input id="help-search" type="search" bind:value={query} placeholder="Zum Beispiel Angebot, Urlaub oder Lieferschein"/></div></div>
<p class="sr-only" role="status">{term?`${matches.length} Anleitungen und ${answers.length} Fragen gefunden`:''}</p>

{#snippet steps(guide:HelpGuide)}<p class="help-intro">{guide.intro}</p><ol>{#each guide.steps as step}<li>{step}</li>{/each}</ol>{#if guide.tip}<p class="help-tip"><strong>Gut zu wissen:</strong> {guide.tip}</p>{/if}<a class="btn" href={guide.href}>{guide.action}</a>{/snippet}

{#if !term&&(module||topic)}<section class="panel context-help" aria-labelledby="context-help-title"><header class="panel-header"><h2 id="context-help-title">Diese Seite: {module?.label??topic?.title}</h2>{#if module}<a class="btn small" href={'/'+module.slug}>Zur Seite zurück</a>{/if}</header><div class="panel-body">
 {#if module}<p>{module.description}</p>{/if}
 {#if topic}{#if module}<h3>{topic.title}</h3>{/if}<ol>{#each topic.steps as step}<li>{step}</li>{/each}</ol>{#if topic.tip}<p class="help-tip"><strong>Gut zu wissen:</strong> {topic.tip}</p>{/if}
 {:else if module}<p>{module.readOnly?'Hier sehen Sie vorhandene Nachweise. Ein Eintrag öffnet die Einzelheiten; geändert wird im zugehörigen Vorgang.':'Mit „'+module.singular+' anlegen“ beginnen Sie einen neuen Eintrag. Ein vorhandener Eintrag öffnet seine Akte.'}</p>{/if}
 {#if module?.fields?.length}<details class="mt"><summary>Was trage ich in die Felder ein?</summary><dl class="help-field-list">{#each module.fields as field}<div><dt>{field.label}{field.required?' *':''}</dt><dd>{fieldHelp(field)||'Tragen Sie die passende Angabe für diesen Vorgang ein. Unbekannte optionale Angaben können Sie später ergänzen.'}{#if field.options?.length}<span class="help-subtitle">Auswahl: {field.options.map((option:any)=>option.label).join(', ')}</span>{/if}</dd></div>{/each}</dl></details>{/if}</div></section>{/if}

{#if !term&&!topic&&daily.length}<section class="help-daily" aria-labelledby="help-daily-title"><h2 id="help-daily-title">Häufig gebraucht</h2><ul>{#each daily as guide}<li><button onclick={()=>show(guide)}><span class="copy"><strong>{guide.title}</strong><span>{guide.intro}</span></span><Icon name="chevron" size={18}/></button></li>{/each}</ul></section>{/if}

{#if sections.length}<div class="help-layout"><nav class="help-topics" aria-label="Hilfethemen">{#each sections as section}<a href={'#hilfe-'+section.id}><Icon name={section.icon} size={20}/>{section.label}</a>{/each}</nav>
<div class="help-sections">{#each sections as section (section.id)}<section class="panel" id={'hilfe-'+section.id} aria-labelledby={'hilfe-'+section.id+'-title'}><header class="panel-header"><h2 id={'hilfe-'+section.id+'-title'}>{section.label}</h2></header>
 {#each section.guides as guide (guide.id)}<details class="help-item" id={'guide-'+guide.id} open={!!term&&matches.length<=3}><summary><strong>{guide.title}</strong><Icon name="chevron" size={18}/></summary><div class="help-answer">{@render steps(guide)}</div></details>{/each}
 {#each section.faqs as faq (faq.q)}<details class="help-item" open={!!term&&answers.length<=3}><summary><span>{faq.q}</span><Icon name="chevron" size={18}/></summary><div class="help-answer"><p>{faq.a}</p></div></details>{/each}
</section>{/each}</div></div>
{:else}<div class="empty-state"><Icon name="search" size={26}/><h2>Keine passende Anleitung gefunden</h2><p>Versuchen Sie ein kürzeres Wort oder fragen Sie den Assistenten. Ihre Frage wird dort nur eingetragen, noch nicht gesendet.</p><div class="inline-actions"><button class="btn" onclick={()=>query=''}>Suche zurücksetzen</button><button class="btn primary" onclick={ask}>Assistenten fragen</button></div></div>{/if}

{#if data.summary.trainingMode}<section class="help-training" aria-labelledby="help-training-title"><h2 id="help-training-title">Testbetrieb</h2><p>Beginnen Sie mit einem Eintrag mit „TEST“ im Namen. Kunden, Aufträge und Planungen gehören dort zusammen und sind zum Ausprobieren da.</p><HumanUsabilityTest userId={data.user?.id??''} feedbackEnabled={!!data.summary?.feedback?.enabled}/></section>{/if}
<p class="field-help mt">Etwas fehlt oder stimmt nicht? Notieren Sie Seite, Schritt und Meldung und geben Sie das an Ihre Verwaltung weiter.</p>
<style>
  .help-heading { margin-bottom: 22px; }
  .help-heading h1 { font-size: var(--type-stage); line-height: 1.08; }
  .help-heading p { font-size: 1.125rem; }
  /* The question comes first, so its field is the largest thing on the page. */
  .help-search { max-width: 780px; margin-bottom: 40px; }
  .help-search > div { display: flex; align-items: center; position: relative; }
  .help-search :global(svg) { position: absolute; left: 18px; color: var(--muted); pointer-events: none; }
  .help-search input { width: 100%; min-height: 60px; padding-left: 54px; font-size: 1.125rem; }

  .context-help { margin-bottom: 44px; padding: 22px 26px 24px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); }
  .context-help .panel-header { flex-wrap: wrap; gap: 12px; padding: 0 0 10px; border: 0; }
  .context-help .panel-body { padding: 0; }
  .context-help h3 { margin-top: 16px; font-size: var(--type-card); }
  .help-field-list { max-width: 75ch; margin: 0; }
  .help-field-list > div { padding: 13px 0; }
  .help-field-list > div + div { border-top: 1px solid var(--line-soft); }
  .help-field-list dt { color: var(--ink); font-weight: 600; }
  .help-field-list dd { margin: 3px 0 0; color: var(--muted); line-height: 1.55; }
  .help-subtitle { display: block; margin-top: 4px; }

  .help-daily { margin-bottom: 48px; }
  .help-daily h2, .help-training h2 { font-size: var(--type-section); }
  .help-daily h2 { padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  .help-daily ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 44px; margin: 0; padding: 0; list-style: none; }
  .help-daily li { display: grid; border-bottom: 1px solid var(--line-soft); }
  .help-daily button { display: flex; align-items: center; gap: 16px; min-height: 76px; margin-inline: -12px; padding: 13px 12px; border-radius: var(--radius-control); color: var(--ink); text-align: left; }
  .help-daily .copy { flex: 1; min-width: 0; }
  .help-daily strong { display: block; font-size: var(--type-card); font-weight: 600; line-height: 1.35; }
  .help-daily .copy > span { display: block; margin-top: 2px; color: var(--muted); line-height: 1.45; }
  .help-daily :global(svg) { flex: none; color: var(--muted); }

  .help-layout { display: grid; grid-template-columns: 236px minmax(0, 1fr); align-items: start; gap: 52px; }
  .help-topics { position: sticky; top: calc(var(--topbar) + 20px); display: grid; gap: 1px; margin-left: -10px; }
  .help-topics a { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 7px 10px; border-radius: var(--radius-control); color: var(--ink); line-height: 1.35; }
  .help-topics :global(svg) { flex: none; color: var(--muted); }
  .help-sections { display: grid; gap: 44px; min-width: 0; }
  .help-sections > section, .help-item { scroll-margin-top: calc(var(--topbar) + 20px); }
  .help-sections .panel-header { padding: 0 0 10px; }
  .help-item { border-bottom: 1px solid var(--line-soft); }
  .help-item > summary { display: flex; align-items: center; justify-content: space-between; gap: 20px; min-height: 60px; padding: 14px 4px; border: 0 !important; list-style: none; font-size: var(--type-card); font-weight: 400; line-height: 1.4; cursor: pointer; }
  .help-item > summary::-webkit-details-marker { display: none; }
  .help-item > summary strong { font-weight: 600; }
  .help-item > summary :global(svg) { flex: none; color: var(--muted); transition: transform var(--move-fast) var(--ease); }
  .help-item[open] > summary :global(svg) { transform: rotate(90deg); }
  .help-answer { max-width: 70ch; padding: 0 4px 28px; line-height: 1.6; }
  .help-intro { color: var(--muted); }

  /* Steps in their order: a numbered line to follow with the finger. */
  ol { display: grid; max-width: 70ch; margin: 16px 0 20px; padding: 0; list-style: none; counter-reset: step; line-height: 1.55; }
  ol > li { position: relative; min-height: 34px; padding: 3px 0 16px 48px; counter-increment: step; }
  ol > li::before { content: counter(step); position: absolute; top: 0; left: 0; display: grid; place-items: center; width: 30px; height: 30px; border: 1.75px solid var(--forest); border-radius: 50%; background: var(--canvas); color: var(--forest); font-weight: 650; font-variant-numeric: tabular-nums; }
  .context-help ol > li::before { background: var(--surface-raised); }
  ol > li:not(:last-child)::after { content: ''; position: absolute; top: 34px; bottom: 4px; left: 14px; width: 1.75px; background: var(--line); }
  ol > li:last-child { padding-bottom: 0; }
  .help-tip { margin: 0 0 20px; color: var(--muted); line-height: 1.55; } .help-tip strong { color: var(--ink); font-weight: 600; }

  .help-training { max-width: 72ch; margin-top: 48px; }
  .help-training p { margin: 6px 0 14px; color: var(--muted); line-height: 1.55; }
  @media (hover: hover) {
    .help-daily button:hover { background: var(--accent-wash); } .help-daily button:hover strong, .help-item > summary:hover { color: var(--forest); }
    .help-topics a:hover { background: color-mix(in srgb, var(--ink) 5%, transparent); }
  }
  @media (max-width: 1000px) {
    .help-layout { grid-template-columns: minmax(0, 1fr); gap: 30px; }
    .help-topics { position: static; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
  }
  @media (max-width: 760px) {
    .help-heading h1 { font-size: var(--type-list); }
    .help-search { margin-bottom: 30px; } .help-search input { min-height: 56px; font-size: 1rem; }
    .help-daily { margin-bottom: 36px; } .help-daily ul { grid-template-columns: minmax(0, 1fr); }
    .help-topics { grid-template-columns: minmax(0, 1fr); }
    .context-help { margin-bottom: 34px; padding: 18px 16px 20px; }
    .help-sections { gap: 36px; }
  }
</style>
