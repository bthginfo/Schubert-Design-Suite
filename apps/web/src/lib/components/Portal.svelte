<script lang="ts">
  import {onMount, tick} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import {display, recordName, request} from '#lib/client/api.ts';
  import {declarationOf, thanks, type DeclarationKind} from '#lib/client/customer-declarations.ts';
  import {letteringLines, longDay, openingLine, openSteps, planChoices, planObjects, planParts, publicationName, type StepKind} from '#lib/client/customer-view.ts';
  import {titleParts} from '#lib/client/report-view.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Conversation from './customer/Conversation.svelte';
  import Declaration from './customer/Declaration.svelte';
  import Gate from './customer/Gate.svelte';
  import Lettering from './customer/Lettering.svelte';
  import PartList from './customer/PartList.svelte';
  import PlanStage from './customer/PlanStage.svelte';
  import QuoteSheet from './customer/QuoteSheet.svelte';
  import Shelf from './customer/Shelf.svelte';
  import Icon from './Icon.svelte';
  import PortalDeclarations from './PortalDeclarations.svelte';
  import PortalUpload from './PortalUpload.svelte';
  /** What a customer sees of the own project: the plan large, the next decision beside it, everything else below. */
  let {data}: {data: AppData} = $props();
  let password = $state(''), busy = $state(false), ready = $state(false), error = $state(''), notice = $state(''), said = $state<HTMLElement>();
  let body = $state(''), sender = $state(''), known = $state(false), messageKey = $state(''), writing = $state(''), sent = $state('');
  let open = $state<{item: Row; kind: DeclarationKind} | null>(null), project = $state(''), proposal = $state('');
  const token = $derived(data.path.split('/').filter(Boolean)[1] || '');
  const inside = $derived(!!data.summary?.portalAuthenticated), shared = $derived(data.summary?.identityAssurance === 'shared_access');
  const publications = $derived<Row[]>(data.related?.publications || []), projects = $derived<Row[]>(data.related?.projects || []), materials = $derived<Row[]>(data.related?.materials || []);
  const messages = $derived<Row[]>([...data.related?.messages || []].reverse());
  const visible = $derived(project ? publications.filter(item => item.order_id === project) : publications);
  const steps = $derived(openSteps(visible)), next = $derived(steps[0]);
  const choices = $derived(planChoices(visible).filter(choice => choice.item.snapshot || choice.item.inscriptions?.length)), choice = $derived(choices.find(item => item.id === proposal) ?? choices[0]), plan = $derived(choice?.item);
  const texts = $derived((plan?.inscriptions ?? []).map((text: Row) => ({id: String(text.id), lines: letteringLines(String(text.text ?? ''))})).filter((text: {lines: string[]}) => text.lines.length));
  const parts = $derived(plan?.snapshot ? planParts(plan.snapshot, materials) : []), objects = $derived(planObjects(plan?.snapshot));
  /** A published design never changes. The view keeps the same objects after every message, otherwise it would build the whole stone again. */
  let held: {id: string; snapshot: any; materials: Row[]} | null = null;
  const scene = $derived.by(() => !plan?.snapshot ? null : held?.id === plan.id ? held : (held = {id: String(plan.id), snapshot: plan.snapshot, materials}));
  const heading = $derived(plan?.order_title ? titleParts(String(plan.order_title)) : {lead: 'Ihr Entwurf', rest: ''});
  const offers = $derived(visible.filter(item => item.entity_type === 'quote' && !['replaced', 'closed'].includes(item.state)));
  const rest = $derived(visible.filter(item => !offers.includes(item) && !choices.some(entry => entry.item.id === item.id)));
  onMount(() => { messageKey = crypto.randomUUID(); ready = true; });
  $effect(() => { if (inside && !known && !shared && data.summary?.contactName) { sender = data.summary.contactName; known = true; } });
  const failure = (cause: unknown, fallback: string) => cause instanceof Error ? cause.message : fallback;
  async function login(event: SubmitEvent) {
    event.preventDefault(); busy = true; error = '';
    try { await request('/api/v1/portal/login', {token, password}); password = ''; await refreshAll().catch(() => {}); }
    catch (cause) { error = failure(cause, 'Der Zugang konnte nicht geöffnet werden.'); } finally { busy = false; }
  }
  async function logout() {
    if (busy) return; busy = true; error = '';
    try { await request('/api/v1/portal/logout', {}); password = ''; sender = ''; known = false; open = null; notice = ''; await refreshAll(); }
    catch (cause) { error = failure(cause, 'Der Zugang konnte nicht geschlossen werden.'); } finally { busy = false; }
  }
  async function send(event: SubmitEvent) {
    event.preventDefault(); if (busy) return; busy = true; writing = ''; sent = '';
    try { await request('/api/v1/portal/messages', {body, sender_name: sender, idempotencyKey: messageKey}); body = ''; messageKey = crypto.randomUUID(); sent = 'Ihre Nachricht ist angekommen.'; await refreshAll().catch(() => {}); }
    catch (cause) { writing = failure(cause, 'Die Nachricht konnte nicht gesendet werden.'); } finally { busy = false; }
  }
  const begin = (item: Row, kind: DeclarationKind) => { error = notice = ''; open = {item, kind}; };
  /** What a customer has written stays when the sheet is closed, until it has been sent. */
  const drafts = new Map<string, string>(), draftOf = (step: {item: Row; kind: DeclarationKind}) => `${step.item.id}:${step.kind}`;
  async function declared(person: string) { const kind = open!.kind; drafts.delete(draftOf(open!)); sender = person || sender; open = null; notice = thanks(kind); await tick(); said?.scrollIntoView({block: 'center', behavior: 'instant'}); said?.focus({preventScroll: true}); await refreshAll().catch(() => {}); }
  const doneAt = (item: Row, kind: StepKind) => item.declared?.find((row: Row) => row.kind === kind)?.received_at;
</script>

{#snippet way(item: Row, kind: StepKind)}
  {#if doneAt(item, kind)}<p class="settled"><Icon name="check" size={18}/>{declarationOf(kind).done} am {longDay(doneAt(item, kind))}</p>
  {:else if item.allowed_actions?.includes(kind)}<button type="button" class="btn full" class:large={next?.kind === kind && next.item.id === item.id} class:primary={next?.kind === kind && next.item.id === item.id} disabled={busy || !ready} onclick={() => begin(item, kind)}>{declarationOf(kind).label}</button>{/if}
{/snippet}
{#snippet leave()}<a class="text-link" href="/withdrawal">Vertrag ohne Anmeldung widerrufen</a>{/snippet}

{#if !inside}
  <Gate title="Ihr Projektbereich" foot={leave}>
    <p class="intro">Hier finden Sie Angebote, Entwürfe und Unterlagen zu Ihrem Vorhaben. Das Passwort haben Sie von Schubert erhalten.</p>
    {#if token}<!-- `post` keeps the password out of the address if a browser ever sends this form by itself. -->
      <form method="post" class="portal-login-form" onsubmit={login}>
        {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
        <div class="field"><label for="portal-password">Portalpasswort</label><input id="portal-password" type="password" bind:value={password} autocomplete="current-password" required/></div>
        <button class="btn primary large full" disabled={busy || !ready}>{busy ? 'Wird geprüft …' : 'Projektbereich öffnen'}</button>
      </form>
    {:else}<div class="notice warning"><Icon name="alert"/><div>Der Link ist unvollständig. Öffnen Sie bitte genau den Link, den Sie von Schubert erhalten haben.</div></div>{/if}
  </Gate>
{:else}
<div class="portal">
  <header class="bar"><div><span class="brand-name">SCHUBERT</span><span class="brand-sub">Ihr Projektbereich</span></div><button class="btn ghost small" disabled={busy || !ready} onclick={logout}><Icon name="logout" size={17}/>Abmelden</button></header>
  <main>
    <div class="hello"><h1>{shared || !data.summary?.contactName ? 'Ihr Vorhaben' : `Guten Tag, ${data.summary.contactName}`}</h1><p>{openingLine(visible, value => display(value, 'gross_total'))}</p></div>
    <div class="said" bind:this={said} role="status" tabindex="-1">{#if notice}<div class="notice info"><Icon name="check"/><div>{notice}</div></div>{/if}</div>
    {#if error && !open}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
    {#if projects.length > 1}<div class="projects" role="group" aria-label="Vorhaben">{#each [{id: '', name: 'Alle Vorhaben'}, ...projects] as entry (entry.id)}<button type="button" class:active={project === entry.id} aria-pressed={project === entry.id} onclick={() => { project = entry.id; proposal = ''; }}>{entry.id ? titleParts(String(recordName(entry)).replace(/^\S*\d\S* · /, '')).lead : entry.name}</button>{/each}</div>{/if}

    {#if plan && choice}<section class="plan" aria-labelledby="plan-title">
      <div class="view">{#if scene}{#key scene.id}<PlanStage snapshot={scene.snapshot} materials={scene.materials} name={publicationName(plan)}/>{/key}{/if}</div>
      <div class="about">
        <header><h2 id="plan-title">{heading.lead}</h2>{#if heading.rest}<p>{heading.rest}</p>{/if}<p>{`${publicationName(plan)} vom ${longDay(plan.planned_at ?? plan.published_at)}`}</p></header>
        {#if choices.length > 1}<div class="projects" role="group" aria-label="Vorschläge">{#each choices as entry (entry.id)}<button type="button" class:active={entry.id === choice.id} aria-pressed={entry.id === choice.id} onclick={() => proposal = entry.id}>{entry.name}</button>{/each}</div>{/if}
        {#if texts.length}<section aria-label="Inschrift"><h3>Inschrift</h3><Lettering {texts}/>{@render way(plan, 'inscription')}</section>{/if}
        <section aria-label="Gestaltung"><h3>Gestaltung</h3><p>{texts.length ? 'Form, Stein und die Anordnung der Schrift, so wie im Bild.' : 'Form, Material und Anordnung, so wie im Bild.'}{' '}{plan.accuracy_label ? 'Die technische Prüfung für die Fertigung folgt danach.' : ''}</p>{@render way(plan, 'design')}
          {#if plan.allowed_actions?.includes('change_request')}<button type="button" class="btn full" disabled={busy || !ready} onclick={() => begin(plan, 'change_request')}>Änderung wünschen</button>{/if}
          {#if plan.download_url}<a class="btn full" data-sveltekit-reload download href={plan.download_url}><Icon name="download" size={17}/>PDF herunterladen</a>{/if}</section>
        {#if parts.length}<section aria-label="Stein"><h3>{plan.snapshot?.kind === 'room_plan' ? 'Material' : 'Stein'}</h3><PartList {parts}/></section>{/if}
        {#if objects.length}<section aria-label="Ausstattung"><h3>Ausstattung</h3><p>{objects.join(', ')}. Vereinfacht dargestellt.</p></section>{/if}
      </div>
    </section>{/if}

    {#each offers as item (item.id)}<QuoteSheet {item} {next} disabled={busy || !ready} onopen={begin}/>{/each}
    {#if rest.length}<section class="more" aria-labelledby="more-title"><h2 id="more-title">{plan || offers.length ? 'Weitere Unterlagen' : 'Ihre Unterlagen'}</h2><Shelf items={rest} {next} disabled={busy || !ready} onopen={begin}/></section>{/if}

    {#if shared}<div class="notice"><Icon name="users"/><div>Diesen Zugang nutzen mehrere Personen. Nennen Sie bei Nachrichten bitte Ihren Namen. Zum verbindlichen Beauftragen brauchen Sie einen persönlichen Zugang.</div></div>{/if}
    <div class="exchange">
      <Conversation {messages} {shared} {busy} {ready} error={writing} {sent} bind:body bind:sender onsend={send}/>
      <PortalUpload publications={visible}/>
    </div>
    <PortalDeclarations declarations={data.related?.declarations || []}/>
  </main>
  <footer>{@render leave()}</footer>
</div>
{/if}

{#if open}{#key open}<Declaration item={open.item} kind={open.kind} name={sender} draft={drafts.get(draftOf(open))} {materials} onwrite={text => drafts.set(draftOf(open!), text)} onclose={() => open = null} ondone={declared}/>{/key}{/if}

<style>
  .intro { margin: 10px 0 26px; font-size: 1.0625rem; line-height: 1.55; } .portal-login-form { display: grid; gap: 18px; } .portal-login-form .field { margin: 0; }
  .portal { --edge: max(32px, calc((100vw - 1360px) / 2)); min-height: 100dvh; background: var(--canvas); }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px var(--edge); }
  main { padding: 36px var(--edge) 72px; } footer { margin-inline: var(--edge); padding: 22px 0 36px; border-top: 1px solid var(--line); }
  .hello { margin-bottom: 32px; } .hello h1 { font-size: var(--type-stage); line-height: 1.08; text-wrap: balance; overflow-wrap: anywhere; } .hello p { max-width: 62ch; margin-top: 10px; font-size: 1.1875rem; line-height: 1.5; text-wrap: pretty; }
  .notice { margin-bottom: 24px; }
  .projects { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 24px; } .projects button { min-height: 40px; padding: 5px 14px; border: 0; border-radius: var(--radius-control); background: none; box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); font: inherit; font-weight: 500; text-align: left; cursor: pointer; } .projects button.active { background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px var(--field-edge); color: var(--ink); font-weight: 600; } .projects button:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  .plan { display: grid; grid-template-columns: minmax(0, 1fr) 380px; align-items: start; gap: 48px; margin-bottom: 72px; } .view { position: sticky; top: 24px; min-width: 0; --stage-height: clamp(420px, calc(100dvh - 300px), 820px); }
  .about { display: grid; grid-template-columns: minmax(0, 1fr); gap: 36px; } .about .projects { margin: -14px 0 0; }
  .about h2 { font-size: var(--type-list, 1.75rem); line-height: 1.15; text-wrap: balance; overflow-wrap: anywhere; } .about header p { margin-top: 5px; color: var(--muted); }
  .about section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; } .about h3 { font-size: var(--type-section, 1.25rem); } .about section > p { color: var(--muted); }
  .settled { display: flex; align-items: center; gap: 8px; color: var(--success, var(--forest)) !important; font-weight: 600; }
  .more { margin: 64px 0; } .more h2 { margin-bottom: 14px; font-size: var(--type-section, 1.25rem); }
  main > :global(.sheet) { margin-bottom: 40px; }
  .exchange { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); align-items: start; gap: 40px 64px; margin-top: 64px; padding-top: 32px; border-top: 1px solid var(--line); }
  @media (hover: hover) { .projects button:not(.active):hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 5%, transparent); } }
  @media (max-width: 1180px) { .plan { grid-template-columns: minmax(0, 1fr) 330px; gap: 32px; } }
  @media (max-width: 940px) { .plan { grid-template-columns: minmax(0, 1fr); gap: 28px; } .view { position: static; --stage-height: min(74vw, 66svh); } .about { max-width: 560px; } .exchange { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) {
    .portal { --edge: 20px; } .bar { padding-block: 12px; } main { padding-top: 18px; padding-bottom: 48px; } .hello { margin-bottom: 20px; } .hello p { margin-top: 6px; font-size: 1.0625rem; }
    .view { margin-inline: -20px; --stage-height: min(112vw, 62svh); --stage-radius: 0; --stage-shadow: none; --stage-inset: 20px; } .plan { margin-bottom: 48px; } .about { gap: 32px; }
    .more, .exchange { margin-top: 48px; } .projects button { min-height: 44px; }
  }
</style>
