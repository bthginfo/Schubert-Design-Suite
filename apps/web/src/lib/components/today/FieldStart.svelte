<script lang="ts">
  import {onMount} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import {command, display} from '#lib/client/api.ts';
  import {enqueueTime, getLocalTime, initializeTime, syncTime, type LocalTimeState, type TimeOperation} from '#lib/client/offline-time.ts';
  import {activityFor, capital, clockText, dayWord, dayOf, routeHref, type Job} from '#lib/client/today.ts';
  import {spanWord} from '#lib/client/record-view.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import RecordImage from '../ui/RecordImage.svelte';
  /** The one piece of work that comes next, with everything a person needs at the saw or in front of the grave, and three large buttons. */
  let {data, job, now, today, workshop = false}: {data: AppData; job: Job; now: number; today: string; workshop?: boolean} = $props();
  let clock = $state<LocalTimeState | null>(null), busy = $state(false), asking = $state(false), problem = $state(''), said = $state(''), agent = $state('');
  const userId = $derived(data.user?.id ?? ''), tracks = $derived(!!data.context?.employeeId && !!data.context?.permissions?.includes('time'));
  const here = $derived(!!clock && clock.order_id === job.order_id && (clock.status === 'work' || clock.status === 'break'));
  const running = $derived(clock?.status === 'work'), paused = $derived(clock?.status === 'break');
  const canFinish = $derived(!!job.work && ['open', 'in_progress'].includes(job.work.status));
  const pictureId = $derived([job.visit?.id, job.work?.id].find(id => id && data.pictures?.[id]) ?? null);
  const plan = $derived(job.piece ? `/api/v1/assignments/${job.piece.assignment_id}/plans/${job.piece.revision_id}` : null);
  /** Today goes without saying; every other day, and a visit over several days, is named. */
  const when = $derived(!job.visit ? '' : dayOf(job.visit.starts_at) === today && dayOf(job.visit.ends_at) === today ? `${clockText(job.visit.starts_at)} bis ${clockText(job.visit.ends_at)} Uhr` : capital(spanWord(job.visit.starts_at, job.visit.ends_at, today)));
  const facts = $derived([
    ['Wann', when], ['Wo', job.visit?.place ?? ''], ['Material', job.piece?.material ?? ''], ['Oberfläche', job.piece?.finishes?.join(', ') ?? ''], ['Maße', job.piece?.size ?? ''],
    ['Fertig, wenn', job.work?.completion_criteria ?? ''], ['Fertig bis', job.work?.due_date ? dayWord(job.work.due_date, today).replace(/^./, letter => letter.toUpperCase()) : '']
  ].filter(([, value]) => value) as [string, string][]);
  onMount(() => {
    agent = navigator.userAgent;
    if (!tracks) return;
    let alive = true;
    const read = async () => { try { const local = await getLocalTime(userId); if (alive) clock = local.state; } catch { /* The page works without the clock. */ } };
    void (async () => { try { const local = await initializeTime(userId, data.summary?.activeTimeSession ?? data.summary?.timeSession); if (alive) clock = local.state; } catch { await read(); } })();
    const channel = new BroadcastChannel(`schubert-time:${userId}`); channel.onmessage = () => void read();
    return () => { alive = false; channel.close(); };
  });
  /** The time counts from this tap, also without a connection; it is sent as soon as there is one. */
  async function time(operation: TimeOperation, answer: string) {
    if (busy) return; busy = true; problem = ''; said = '';
    try {
      const {state} = await enqueueTime(userId, operation, operation === 'start' || operation === 'switch' ? {order_id: job.order_id, activity: activityFor(job.work?.kind ?? job.visit?.work_kind, job.title)} : {});
      clock = state; said = answer;
      void syncTime(userId).catch(() => {});
    } catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Zeit ließ sich nicht starten.'; } finally { busy = false; }
  }
  async function begin() {
    await time(running ? 'switch' : 'start', 'Ihre Zeit läuft.');
    if (problem || job.work?.status !== 'open') return;
    try { await command('projects.package.in_progress', job.work.id, {}, Number(job.work.version)); await refreshAll(); } catch { /* The time runs either way; the state of the package can follow from its record. */ }
  }
  async function finish() {
    if (busy || !job.work) return; busy = true; problem = '';
    try { await command('projects.package.done', job.work.id, {}, Number(job.work.version)); asking = false; said = `„${job.title}“ ist fertig gemeldet.`; await refreshAll(); }
    catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Meldung ließ sich nicht speichern.'; } finally { busy = false; }
  }
</script>
<section class="field" class:pictured={!!pictureId} id="tagesplanung" aria-labelledby="field-title">
  {#if pictureId}
    {#if plan}<a class="picture" href={plan} data-sveltekit-reload aria-label={`Freigegebenen Plan öffnen: ${job.title}`}><RecordImage {data} id={pictureId} slug="dispatch" size="l"/></a>
    {:else}<div class="picture"><RecordImage {data} id={pictureId} slug="dispatch" size="l"/></div>{/if}
  {/if}
  <div class="body">
    <h2 id="field-title">{job.title}</h2>
    {#if job.customer || job.order}<p class="for">{[job.customer, job.order.includes(job.customer) || !job.customer ? job.order : ''].filter(Boolean)[0] ?? job.order}</p>{/if}
    <dl>{#each facts as [name, value]}<div><dt>{name}</dt><dd>{value}</dd></div>{/each}</dl>
    {#if job.visit?.route || job.visit?.contact_phone || plan || job.order_id}
      <p class="ways">
        {#if job.visit?.route && !workshop}<a class="btn" href={routeHref(job.visit.route, agent)} target="_blank" rel="noreferrer"><Icon name="map" size={18}/>Route öffnen</a>{/if}
        {#if job.visit?.contact_phone && !workshop}<a class="btn" href={'tel:' + job.visit.contact_phone.replace(/[^\d+]/g, '')}><Icon name="phone" size={18}/>Anrufen</a>{/if}
        {#if plan}<a class="btn" href={plan} data-sveltekit-reload><Icon name="file" size={18}/>Plan ansehen</a>{/if}
        {#if job.visit}<a class="btn" href={`/assignments/${job.visit.id}`}>Einsatz ansehen</a>{:else if job.order_id}<a class="btn" href={`/orders/${job.order_id}`}>Auftrag ansehen</a>{/if}
      </p>
    {/if}
    {#if job.piece === null && workshop && !pictureId}<p class="missing">Für dieses Stück gibt es noch keinen freigegebenen Plan.</p>{/if}
  </div>
  <div class="actions">
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    <p class="said" role="status">{said || (here && running ? 'Ihre Zeit läuft auf diesem Auftrag.' : here && paused ? 'Sie machen Pause.' : running ? 'Ihre Zeit läuft gerade auf einem anderen Auftrag.' : '')}</p>
    {#if asking}
      <div class="ask" role="group" aria-label="Fertig melden"><p><strong>Ist „{job.title}“ fertig?</strong> Das Büro sieht die Meldung sofort. Ihre Zeit läuft weiter, bis Sie sie wechseln oder beenden.</p>
        <div class="buttons"><button class="btn primary big" type="button" disabled={busy} onclick={finish}><Icon name="check" size={24}/>Ja, fertig melden</button><button class="btn big" type="button" disabled={busy} onclick={() => asking = false}>Noch nicht</button></div></div>
    {:else}
      <div class="buttons">
        {#if tracks}
          {#if here && running}<button class="btn primary big" type="button" disabled={busy} onclick={() => time('pause', 'Pause hat begonnen.')}><Icon name="pause" size={24}/>Pause</button>
          {:else if paused}<button class="btn primary big" type="button" disabled={busy} onclick={() => time('resume', 'Ihre Zeit läuft wieder.')}><Icon name="play" size={24}/>Weiterarbeiten</button>
          {:else}<button class="btn primary big" type="button" disabled={busy || !clock} onclick={begin}><Icon name="play" size={24}/>{running ? 'Hierher wechseln' : workshop ? 'Beginnen' : 'Arbeit beginnen'}</button>{/if}
        {/if}
        {#if canFinish}<button class="btn big" type="button" disabled={busy} onclick={() => asking = true}><Icon name="check" size={24}/>Fertig</button>{/if}
      </div>
    {/if}
  </div>
</section>
<style>
  .field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px 40px; padding: 28px 30px 30px; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--cast); }
  .field.pictured { grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); grid-template-rows: 1fr auto; padding: 20px 30px 26px 20px; }
  /* The backdrop of the picture runs on, so the sheet has no empty corner beside a long description. */
  .picture { grid-row: 1 / 3; display: grid; align-content: center; overflow: hidden; border-radius: var(--radius-control); background: light-dark(#e2dfda, #3d413e); }
  h2 { font-size: var(--type-record); line-height: 1.15; overflow-wrap: anywhere; }
  .for { margin-top: 6px; font-size: var(--type-card); }
  dl { display: grid; gap: 0; margin: 22px 0 0; }
  dl div { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 14px; padding: 10px 0; border-top: 1px solid var(--line-soft); }
  dl div:last-child { border-bottom: 1px solid var(--line-soft); }
  dt { color: var(--muted); }
  dd { margin: 0; font-size: var(--type-card); font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.4; overflow-wrap: anywhere; }
  .ways { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  .missing { margin-top: 16px; }
  .actions { align-self: end; }
  .said { min-height: 1.5em; margin-bottom: 10px; color: var(--forest); font-weight: 600; }
  .problem { margin-bottom: 10px; color: var(--danger); font-weight: 600; }
  .ask p { margin-bottom: 14px; }
  .ask strong { color: var(--ink); }
  .buttons { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; }
  .big { min-height: 72px; font-size: 1.1875rem; }
  @media (max-width: 1000px) { .field.pictured { grid-template-columns: minmax(0, 1fr); padding: 16px 20px 22px; } .picture { grid-row: auto; margin-inline: -4px; } }
  /* On the phone the buttons stay under the thumb while the rest moves. */
  @media (max-width: 760px) {
    .field, .field.pictured { gap: 16px; margin-inline: -8px; padding: 14px 16px 0; }
    .picture { margin: 0 -4px; }
    dl { margin-top: 14px; } dl div { grid-template-columns: 96px minmax(0, 1fr); gap: 10px; }
    .actions { position: sticky; bottom: calc(65px + env(safe-area-inset-bottom)); z-index: 5; margin-inline: -16px; padding: 10px 12px 12px; border-top: 1px solid var(--line); border-radius: 0 0 var(--radius-panel) var(--radius-panel); background: var(--surface-raised); }
    .said:empty { display: none; }
    /* A long word such as „Weiterarbeiten“ takes the room it needs instead of breaking inside the word. */
    .buttons { grid-auto-columns: minmax(min-content, 1fr); }
    .big { flex-direction: column; gap: 6px; min-height: 96px; overflow-wrap: normal; }
  }
  @media (max-width: 345px) { .big { font-size: 1rem; } }
</style>
