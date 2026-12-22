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
<div class="page-heading"><div><h1>Wie können wir Ihnen helfen?</h1><p>Kurze Anleitungen für Ihre Arbeit, sortiert nach Themen.</p></div><div class="inline-actions">{#if paused}<button class="btn primary" disabled={busy} onclick={()=>restart(true)}>Einführung fortsetzen</button>{/if}<button class="btn" disabled={busy} onclick={()=>restart()}><Icon name="refresh" size={16}/>{busy?'Wird vorbereitet …':'Einführung neu starten'}</button></div></div>
{#if error}<div class="notice error" role="alert">{error}</div>{/if}
<div class="help-search field" data-tour="help-search"><label for="help-search">Anleitungen und Fragen durchsuchen</label><div><Icon name="search" size={18}/><input id="help-search" type="search" bind:value={query} placeholder="Stichwort eingeben"/></div></div>
<p class="sr-only" role="status">{term?`${matches.length} Anleitungen und ${answers.length} Fragen gefunden`:''}</p>

{#snippet steps(guide:HelpGuide)}<p class="help-intro">{guide.intro}</p><ol>{#each guide.steps as step}<li>{step}</li>{/each}</ol>{#if guide.tip}<p class="help-tip"><strong>Gut zu wissen:</strong> {guide.tip}</p>{/if}<a class="btn small" href={guide.href}>{guide.action}</a>{/snippet}

{#if !term&&(module||topic)}<section class="panel context-help" aria-labelledby="context-help-title"><header class="panel-header"><h2 id="context-help-title">Diese Seite: {module?.label??topic?.title}</h2>{#if module}<a class="btn small" href={'/'+module.slug}>Zur Seite zurück</a>{/if}</header><div class="panel-body">
 {#if module}<p>{module.description}</p>{/if}
 {#if topic}{#if module}<h3>{topic.title}</h3>{/if}<ol>{#each topic.steps as step}<li>{step}</li>{/each}</ol>{#if topic.tip}<p class="help-tip"><strong>Gut zu wissen:</strong> {topic.tip}</p>{/if}
 {:else if module}<p>{module.readOnly?'Hier sehen Sie vorhandene Nachweise. Ein Eintrag öffnet die Einzelheiten; geändert wird im zugehörigen Vorgang.':'Mit „'+module.singular+' anlegen“ beginnen Sie einen neuen Eintrag. Ein vorhandener Eintrag öffnet seine Akte.'}</p>{/if}
 {#if module?.fields?.length}<details class="mt"><summary>Was trage ich in die Felder ein?</summary><dl class="help-field-list">{#each module.fields as field}<div><dt>{field.label}{field.required?' *':''}</dt><dd>{fieldHelp(field)||'Tragen Sie die passende Angabe für diesen Vorgang ein. Unbekannte optionale Angaben können Sie später ergänzen.'}{#if field.options?.length}<span class="help-subtitle">Auswahl: {field.options.map((option:any)=>option.label).join(' · ')}</span>{/if}</dd></div>{/each}</dl></details>{/if}</div></section>{/if}

{#if !term&&!topic&&daily.length}<section class="help-daily" aria-labelledby="help-daily-title"><h2 id="help-daily-title">Häufig gebraucht</h2><ul>{#each daily as guide}<li><button onclick={()=>show(guide)}><strong>{guide.title}</strong><span>{guide.intro}</span></button></li>{/each}</ul></section>{/if}

{#if sections.length}<div class="help-layout"><nav class="help-topics" aria-label="Hilfethemen">{#each sections as section}<a href={'#hilfe-'+section.id}><Icon name={section.icon} size={17}/>{section.label}</a>{/each}</nav>
<div class="help-sections">{#each sections as section (section.id)}<section class="panel" id={'hilfe-'+section.id} aria-labelledby={'hilfe-'+section.id+'-title'}><header class="panel-header"><h2 id={'hilfe-'+section.id+'-title'}>{section.label}</h2></header>
 {#each section.guides as guide (guide.id)}<details class="help-item" id={'guide-'+guide.id} open={!!term&&matches.length<=3}><summary><strong>{guide.title}</strong><Icon name="chevron" size={16}/></summary><div class="help-answer">{@render steps(guide)}</div></details>{/each}
 {#each section.faqs as faq (faq.q)}<details class="help-item" open={!!term&&answers.length<=3}><summary><span>{faq.q}</span><Icon name="chevron" size={16}/></summary><div class="help-answer"><p>{faq.a}</p></div></details>{/each}
</section>{/each}</div></div>
{:else}<div class="empty-state"><Icon name="search" size={26}/><h2>Keine passende Anleitung gefunden</h2><p>Versuchen Sie ein kürzeres Wort oder fragen Sie den Assistenten. Ihre Frage wird dort nur eingetragen, noch nicht gesendet.</p><div class="inline-actions"><button class="btn" onclick={()=>query=''}>Suche zurücksetzen</button><button class="btn primary" onclick={ask}>Assistenten fragen</button></div></div>{/if}

{#if data.summary.trainingMode}<section class="help-training" aria-labelledby="help-training-title"><h2 id="help-training-title">Testbetrieb</h2><p>Beginnen Sie mit einem Eintrag mit „TEST“ im Namen. Kunden, Aufträge und Planungen gehören dort zusammen und sind zum Ausprobieren da.</p><HumanUsabilityTest userId={data.user?.id??''} feedbackEnabled={!!data.summary?.feedback?.enabled}/></section>{/if}
<p class="field-help mt">Etwas fehlt oder stimmt nicht? Notieren Sie Seite, Schritt und Meldung und geben Sie das an Ihre Verwaltung weiter.</p>
<style>
 .help-search{max-width:680px;margin-bottom:28px}.help-search>div{display:flex;align-items:center;position:relative}.help-search :global(svg){position:absolute;left:14px;color:var(--muted)}.help-search input{width:100%;padding-left:44px;min-height:48px}
 .context-help{margin-bottom:28px}.context-help .panel-header{flex-wrap:wrap;gap:12px}.context-help h3{font-size:16px;margin-top:16px}.context-help summary{min-height:44px;align-content:center;cursor:pointer;font-size:15px;font-weight:550}
 .help-field-list{margin:8px 0 0;max-width:75ch}.help-field-list>div+div{border-top:1px solid var(--line)}.help-field-list>div{padding:14px 0}.help-field-list dt{font-size:15px;font-weight:550}.help-field-list dd{font-size:14px;line-height:1.65;margin:5px 0 0;color:var(--muted)}.help-subtitle{display:block;margin-top:5px}
 .help-daily{margin-bottom:28px}.help-daily h2{font-size:18px;margin-bottom:12px}.help-daily ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}.help-daily li{display:flex}.help-daily button{flex:1;display:flex;flex-direction:column;justify-content:flex-start;text-align:left;padding:16px 18px;border:1px solid var(--line);border-radius:var(--radius-panel);background:var(--paper);color:var(--ink);cursor:pointer}.help-daily button:hover{border-color:var(--forest)}.help-daily strong{display:block;font-size:15px;font-weight:600}.help-daily span{display:block;margin-top:4px;font-size:14px;line-height:1.55;color:var(--muted)}
 .help-layout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:28px;align-items:start}.help-topics{position:sticky;top:calc(var(--topbar) + 20px);display:grid;gap:2px}.help-topics a{display:flex;align-items:center;gap:10px;min-height:40px;padding:6px 10px;border-radius:var(--radius-control);font-size:14px;color:var(--ink)}.help-topics a:hover{background:var(--wash)}.help-topics :global(svg){color:var(--muted);flex:none}
 .help-sections{display:grid;gap:20px;min-width:0}.help-sections>section,.help-item{scroll-margin-top:calc(var(--topbar) + 20px)}
 .help-item{border-top:1px solid var(--line)}.panel-header+.help-item{border-top:0}.help-item summary{list-style:none;display:flex;gap:20px;align-items:center;justify-content:space-between;min-height:52px;padding:12px 24px;cursor:pointer;font-size:15px;line-height:1.5}.help-item summary:hover{background:var(--wash)}.help-item summary::-webkit-details-marker{display:none}.help-item summary strong{font-weight:600}.help-item summary :global(svg){flex:none;color:var(--muted);transition:transform .16s ease-out}.help-item[open] summary :global(svg){transform:rotate(90deg)}
 .help-answer{padding:0 24px 22px;max-width:72ch;font-size:15px;line-height:1.65}.help-intro{color:var(--muted)}.help-answer ol,.context-help ol{margin:12px 0;padding-left:22px;display:grid;gap:8px;max-width:72ch;font-size:15px;line-height:1.65}.help-tip{margin:12px 0;font-size:14px;line-height:1.6;color:var(--muted)}.help-tip strong{color:var(--ink);font-weight:600}
 .help-training{margin-top:32px;max-width:72ch}.help-training h2{font-size:18px}.help-training p{font-size:14px;line-height:1.65;color:var(--muted);margin:6px 0 14px}
 @media(max-width:1000px){.help-layout{grid-template-columns:1fr;gap:20px}.help-topics{position:static;grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}}
 @media(max-width:760px){.help-topics{grid-template-columns:1fr 1fr}.help-topics a{min-height:44px;padding:6px 4px}.help-item summary{padding:12px 16px}.help-answer{padding:0 16px 20px}}
 @media(prefers-reduced-motion:reduce){.help-item summary :global(svg){transition:none}}
</style>
