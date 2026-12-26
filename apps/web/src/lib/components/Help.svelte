<script lang="ts">
 import HumanUsabilityTest from './HumanUsabilityTest.svelte';
 import {refreshAll} from '$app/navigation';
 import {page} from '$app/state';
 import {everydayGuides,faqsFor,guideSearch,helpFor,helpMatches,helpSections,helpTopic,type HelpFaq,type HelpGuide,type HelpSection} from '#lib/client/help-content.ts';
 import {helpMark,helpPicture,helpPictures} from '#lib/client/help-pictures.svelte.ts';
 import {TOUR_VERSION,tourResumeIndex} from '#lib/client/onboarding-tour.ts';
 import {fieldHelp} from '#lib/client/field-help.ts';
 import {command} from '#lib/client/api.ts';
 import type {AppData} from '#lib/client/types.ts';
 import Icon from './Icon.svelte';
 import GuideSteps from './help/GuideSteps.svelte';
 let {data}:{data:AppData}=$props();let query=$state(''),busy=$state(false),error=$state(''),atFoot=$state(false),seen=$state<Record<string,boolean>>({});
 const permissions=$derived(data.context?.permissions??[]);
 const all=$derived(helpFor(permissions)),questions=$derived(faqsFor(permissions));
 const from=$derived(page.url.searchParams.get('from')),topic=$derived(helpTopic(from,page.url.searchParams.get('tab'),permissions));
 const daily=$derived(everydayGuides(data.context?.role,permissions));
 const label=(id:HelpSection)=>helpSections.find(section=>section.id===id)?.label??'';
 /** Three levels, each with an address of its own, so that „Zurück“ and a sent link work: overview, topic, guide. */
 const guide=$derived(all.find(item=>item.id===page.url.searchParams.get('guide')));
 const sections=$derived(helpSections.map(section=>({...section,guides:all.filter(item=>item.section===section.id),faqs:questions.filter(item=>item.section===section.id)})).filter(section=>section.guides.length||section.faqs.length));
 const section=$derived(guide?undefined:sections.find(item=>item.id===page.url.searchParams.get('topic')));
 const siblings=$derived(guide?all.filter(item=>item.section===guide.section&&item.id!==guide.id):[]);
 const term=$derived(query.trim());
 const matches=$derived(term?all.filter(item=>helpMatches(term,...guideSearch(item))):[]);
 const answers=$derived(term?questions.filter(item=>helpMatches(term,item.q,item.a)):[]);
 const paused=$derived(data.summary.onboarding?.status==='deferred'&&[2,3,TOUR_VERSION].includes(data.summary.onboarding?.guide_version)&&data.summary.onboarding?.step>0);
 const module=$derived(data.summary.helpModule);
 const count=(value:number,one:string,many:string)=>value?`${value} ${value===1?one:many}`:'';
 const ask=()=>window.dispatchEvent(new CustomEvent('schubert:assistant:open',{detail:{prompt:term}}));
 async function restart(resume=false){if(busy)return;busy=true;error='';atFoot=!resume;try{await command('account.onboarding.update',undefined,{status:'in_progress',step:resume?tourResumeIndex(data.context?.permissions??[],data.summary.onboarding):0,guideVersion:TOUR_VERSION},data.summary.onboarding?.version);await refreshAll();if(document.querySelector('dialog.onboarding:not([open])'))window.dispatchEvent(new Event('schubert:tour:start'));}catch(cause){error=cause instanceof Error?cause.message:'Die Einführung konnte nicht gestartet werden.';}finally{busy=false;}}
</script>
{#snippet rows(list:HelpGuide[])}<ul class="rows">{#each list as item (item.id)}<li><a href={'/help?guide='+item.id}><span><strong>{item.title}</strong><small>{item.intro}</small></span><Icon name="chevron" size={18}/></a></li>{/each}</ul>{/snippet}
{#snippet faqs(list:HelpFaq[],open=false)}<div class="rows">{#each list as faq (faq.q)}<details {open}><summary><strong>{faq.q}</strong><Icon name="down" size={18}/></summary><p>{faq.a}</p></details>{/each}</div>{/snippet}
{#snippet tip(text:string)}<p class="help-tip"><Icon name="spark" size={20}/><span><strong>Gut zu wissen:</strong> {text}</span></p>{/snippet}

{#if guide}
<div class="help-page" data-guide={guide.id}>
  <a class="help-back" href={'/help?topic='+guide.section}><Icon name="chevron" size={18}/>{label(guide.section)}</a>
  <header class="guide-head"><div><h1>{guide.title}</h1><p>{guide.intro}</p></div></header>
  <GuideSteps {guide}/>
  <div class="guide-end">{#if guide.tip}{@render tip(guide.tip)}{/if}<a class="btn primary" href={guide.href}>{guide.action}</a></div>
  {#if siblings.length}<section class="help-block" aria-labelledby="help-siblings"><h2 id="help-siblings">Mehr zu {label(guide.section)}</h2>{@render rows(siblings)}</section>{/if}
</div>
{:else if section}
<div class="help-page">
  <a class="help-back" href="/help"><Icon name="chevron" size={18}/>Hilfe</a>
  <header class="guide-head"><h1>{section.label}</h1></header>
  {#if section.guides.length}{@render rows(section.guides)}{/if}
  {#if section.faqs.length}<section class="help-block" aria-labelledby="help-questions"><h2 id="help-questions">Häufige Fragen</h2>{@render faqs(section.faqs)}</section>{/if}
</div>
{:else}
<div class="help-page">
  <header class="help-heading"><h1>Wie können wir Ihnen helfen?</h1></header>
  <div class="help-search" data-tour="help-search"><Icon name="search" size={22}/><label class="sr-only" for="help-search">Anleitungen und Fragen durchsuchen</label><input id="help-search" type="search" bind:value={query} placeholder="Angebot, Urlaub, Foto"/></div>
  <p class="sr-only" role="status">{term?`${matches.length} Anleitungen und ${answers.length} Fragen gefunden`:''}</p>
  {#if error&&!atFoot}<div class="notice error" role="alert">{error}</div>{/if}

  {#if term}
    {#if matches.length}<section class="help-block" aria-labelledby="help-found"><h2 id="help-found">Anleitungen</h2>{@render rows(matches)}</section>{/if}
    {#if answers.length}<section class="help-block" aria-labelledby="help-answers"><h2 id="help-answers">Fragen</h2>{@render faqs(answers,answers.length<=3)}</section>{/if}
    {#if !matches.length&&!answers.length}<div class="empty-state"><Icon name="search" size={26}/><h2>Keine passende Anleitung gefunden</h2><p>Versuchen Sie ein kürzeres Wort oder fragen Sie den Assistenten. Ihre Frage wird dort nur eingetragen, noch nicht gesendet.</p><div class="inline-actions"><button class="btn" onclick={()=>query=''}>Suche zurücksetzen</button><button class="btn primary" onclick={ask}>Assistenten fragen</button></div></div>{/if}
  {:else}
    {#if paused}<section class="panel help-resume"><div><h2>Ihre Einführung wartet</h2><p>Sie machen dort weiter, wo Sie aufgehört haben.</p></div><button class="btn primary" disabled={busy} onclick={()=>restart(true)}>Einführung fortsetzen</button></section>{/if}

    {#if module||topic}<section class="context-help" aria-labelledby="context-help-title">
      <header><div><h2 id="context-help-title">Diese Seite: {module?.label??topic?.title}</h2>{#if module}<p>{module.description}</p>{/if}</div>{#if module}<a class="btn" href={'/'+module.slug}>Zur Seite zurück</a>{/if}</header>
      {#if topic}{#if module}<h3>{topic.title}</h3>{/if}<GuideSteps guide={topic}/>{#if topic.tip}{@render tip(topic.tip)}{/if}
      {:else if module}<p>{module.readOnly?'Hier sehen Sie vorhandene Nachweise. Ein Eintrag öffnet die Einzelheiten; geändert wird im zugehörigen Vorgang.':'Mit „'+module.singular+' anlegen“ beginnen Sie einen neuen Eintrag. Ein vorhandener Eintrag öffnet seine Akte.'}</p>{/if}
      {#if module?.fields?.length}<div class="rows fields"><details><summary><strong>Was trage ich in die Felder ein?</strong><Icon name="down" size={18}/></summary><dl class="help-field-list">{#each module.fields as field}<div><dt>{field.label}{field.required?' *':''}</dt><dd>{fieldHelp(field)||'Tragen Sie die passende Angabe für diesen Vorgang ein. Unbekannte optionale Angaben können Sie später ergänzen.'}{#if field.options?.length}<span class="help-subtitle">Auswahl: {field.options.map((option:any)=>option.label).join(', ')}</span>{/if}</dd></div>{/each}</dl></details></div>{/if}
    </section>
    {:else if daily.length}<section class="help-block" aria-labelledby="help-daily-title"><h2 id="help-daily-title">Häufig gebraucht</h2>
      <ul class="cards">{#each daily as item (item.id)}{@const first=helpPictures()?.guides[item.id]?.[0]}<li><a href={'/help?guide='+item.id}><span class="glimpse" aria-hidden="true">{#if first}<span class="view" style={helpMark(first)}><img src={helpPicture(first.phone.src)} alt="" width="390" height="460" loading="lazy" decoding="async" onload={()=>seen[item.id]=true}/>{#if seen[item.id]}<span class="mark"></span>{/if}</span>{/if}</span><strong>{item.title}</strong><small>{item.intro}</small></a></li>{/each}</ul></section>{/if}

    <section class="help-block" aria-labelledby="help-topics-title"><h2 id="help-topics-title">Alle Themen</h2>
      <nav class="topics" aria-label="Hilfethemen">{#each sections as item (item.id)}<a href={'/help?topic='+item.id}><Icon name={item.icon} size={24}/><strong>{item.label}</strong><small>{count(item.guides.length,'Anleitung','Anleitungen')||count(item.faqs.length,'Frage','Fragen')}</small></a>{/each}</nav></section>

    {#if data.summary.trainingMode}<section class="help-block" aria-labelledby="help-training-title"><h2 id="help-training-title">Testbetrieb</h2><p>Beginnen Sie mit einem Eintrag mit „TEST“ im Namen. Kunden, Aufträge und Planungen gehören dort zusammen und sind zum Ausprobieren da.</p><HumanUsabilityTest userId={data.user?.id??''} feedbackEnabled={!!data.summary?.feedback?.enabled}/></section>{/if}

    <footer class="help-foot"><p>Der Rundgang zeigt in wenigen Minuten, wo was liegt.</p><button class="btn" disabled={busy} onclick={()=>restart()}><Icon name="refresh" size={18}/>{busy?'Wird vorbereitet …':'Einführung neu starten'}</button>{#if error&&atFoot}<p class="failed" role="alert">{error}</p>{/if}</footer>
  {/if}
</div>{/if}
<style>
  .help-page { max-width: 1120px; --bleed: 0px; }
  .help-heading { margin: 12px 0 26px; }
  .help-heading h1 { font-size: var(--type-stage); line-height: 1.08; }
  /* The question comes first, so its field is the largest thing on the page. */
  .help-search { display: flex; position: relative; align-items: center; max-width: 720px; }
  .help-search > :global(svg) { position: absolute; left: 20px; color: var(--muted); pointer-events: none; }
  .help-search input { width: 100%; min-height: 60px; padding: 0 22px 0 56px; border: 0; border-radius: 30px; background: var(--surface-raised); box-shadow: var(--cast); font-size: 1.125rem; }

  .help-block { margin-top: 56px; }
  .help-block h2 { margin-bottom: 18px; font-size: var(--type-section); }
  .help-block > p { max-width: 68ch; margin-bottom: 18px; color: var(--muted); line-height: 1.55; }

  /* One quiet group with a line between its entries. */
  .rows { margin: 0; padding: 0; overflow: hidden; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--cast); list-style: none; }
  .rows > * + * { box-shadow: inset 0 1px 0 var(--line-soft); }
  .rows a, .rows details:not(.form-disclosure) > summary { display: flex; align-items: center; justify-content: space-between; gap: 20px; min-height: 64px; padding: 15px 22px; border: 0; color: var(--ink); font-size: 1.0625rem; line-height: 1.4; list-style: none; cursor: pointer; }
  .rows a > span { min-width: 0; }
  .rows strong { display: block; font-size: 1.0625rem; font-weight: 600; }
  .rows small { display: block; margin-top: 2px; color: var(--muted); font-size: 1rem; }
  .rows :global(svg) { flex: none; color: var(--muted); transition: rotate var(--move-fast) var(--ease); }
  .rows details[open]:not(.form-disclosure) > summary { margin-bottom: 0; }
  .rows details[open] summary :global(svg) { rotate: 180deg; }
  .rows details p { max-width: 70ch; margin: 0; padding: 0 22px 22px; color: var(--muted); line-height: 1.6; }

  /* Each card shows the very spot its guide begins with. */
  .cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 28px 20px; margin: 0; padding: 0; list-style: none; }
  .cards a { display: block; color: var(--ink); }
  .cards strong { display: block; margin-top: 14px; font-size: 1.0625rem; font-weight: 600; line-height: 1.35; }
  .cards small { display: block; margin-top: 3px; color: var(--muted); font-size: 1rem; line-height: 1.4; }
  .glimpse { display: block; position: relative; aspect-ratio: 1.12; overflow: hidden; border-radius: var(--radius-panel); background: var(--wash); box-shadow: 0 0 0 1px var(--line-soft); }
  .view { position: absolute; inset: 0 0 auto; aspect-ratio: 390 / 460; }
  .view img { display: block; width: 100%; height: 100%; }
  .view .mark { position: absolute; top: var(--py); left: var(--px); width: var(--pw); height: var(--ph); border-radius: 10px; box-shadow: 0 0 0 2px #fff, 0 0 0 4px #2f9e6b, 0 0 0 200vmax rgb(10 10 14 / .22); }

  .topics { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; }
  .topics a { display: grid; align-content: start; gap: 2px; padding: 20px 22px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--cast); color: var(--ink); }
  .topics :global(svg) { margin-bottom: 14px; color: var(--forest); }
  .topics strong { font-size: 1.0625rem; font-weight: 600; line-height: 1.35; }
  .topics small { color: var(--muted); font-size: 1rem; }

  .help-back { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; margin: 0 0 6px -4px; color: var(--forest); font-weight: 550; }
  .help-back :global(svg) { rotate: 180deg; }
  .guide-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px 32px; margin-bottom: 32px; }
  .guide-head > div { flex: 1 1 340px; min-width: 0; }
  .guide-head h1 { text-wrap: balance; }
  .guide-head p { margin-top: 8px; color: var(--muted); font-size: 1.125rem; line-height: 1.45; }

  .guide-end { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 24px 40px; margin-top: 32px; }
  .guide-end .help-tip { flex: 1 1 340px; margin: 0; } .guide-end .btn { flex: none; margin-left: auto; }
  .help-tip { display: flex; gap: 14px; max-width: 76ch; margin: 28px 0 0; color: var(--muted); line-height: 1.55; }
  .help-tip :global(svg) { flex: none; margin-top: 2px; color: var(--forest); }
  .help-tip strong { color: var(--ink); font-weight: 600; }

  .context-help { margin-top: 52px; }
  .context-help header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px 32px; margin-bottom: 26px; }
  .context-help header > div { flex: 1 1 340px; min-width: 0; }
  .context-help h2 { font-size: var(--type-section); }
  .context-help h3 { margin-bottom: 18px; font-size: var(--type-card); }
  .context-help p { max-width: 68ch; margin-top: 6px; color: var(--muted); line-height: 1.55; }
  .fields { margin-top: 32px; }
  .help-field-list { max-width: 75ch; margin: 0; padding: 0 22px 14px; }
  .help-field-list > div { padding: 14px 0; border-top: 1px solid var(--line-soft); }
  .help-field-list dt { color: var(--ink); font-weight: 600; }
  .help-field-list dd { margin: 3px 0 0; color: var(--muted); line-height: 1.55; }
  .help-subtitle { display: block; margin-top: 4px; }

  .help-resume { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px 32px; margin-top: 32px; padding: 22px 24px; }
  .help-resume h2 { font-size: var(--type-card); } .help-resume p { margin-top: 3px; color: var(--muted); }
  .help-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 32px; margin-top: 56px; color: var(--muted); }
  .help-foot p { margin: 0; } .help-foot .failed { flex-basis: 100%; color: var(--danger); }

  @media (hover: hover) {
    .rows a:hover, .rows summary:hover { background: var(--wash); }
    .topics a:hover, .cards a:hover .glimpse { box-shadow: var(--cast), 0 0 0 1.5px var(--forest); }
  }
  @media (max-width: 1000px) { .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 760px) {
    .help-page { --bleed: var(--gutter); }
    .help-heading { margin: 4px 0 20px; } .help-heading h1 { font-size: var(--type-list); }
    .help-search input { min-height: 56px; }
    .help-block { margin-top: 44px; }
    .rows a, .rows details:not(.form-disclosure) > summary { padding-inline: 18px; } .rows details p, .help-field-list { padding-inline: 18px; }
    /* Sideways like a shelf, with the next card in sight. */
    .cards { display: flex; gap: 14px; margin-inline: calc(var(--gutter) * -1); padding: 2px var(--gutter); overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: var(--gutter); scrollbar-width: none; }
    .cards::-webkit-scrollbar { display: none; }
    .cards li { flex: 0 0 min(72%, 280px); scroll-snap-align: start; }
    .topics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; } .topics a { padding: 18px 16px; }
    .guide-head { margin-bottom: 20px; } .guide-head p { margin-top: 5px; font-size: 1.0625rem; }
    .guide-end .btn { width: 100%; }
    .context-help { margin-top: 40px; }
  }
  @media (max-width: 340px) { .topics { grid-template-columns: minmax(0, 1fr); } }
</style>
