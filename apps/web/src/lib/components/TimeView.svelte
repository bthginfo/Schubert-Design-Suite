<script lang="ts">
  import {onMount, tick, untrack} from 'svelte';
  import {page} from '$app/state';
  import {goto, refreshAll} from '$app/navigation';
  import type {AppData, Row} from '#lib/client/types.ts';
  import {command, display} from '#lib/client/api.ts';
  import {enqueueTime, getLocalTime, initializeTime, reconcileTimeCorrections, saveOfflineAssignments, syncTime, type LocalReceipt, type LocalTimeState, type TimeOperation} from '#lib/client/offline-time.ts';
  import {activities, choicesOf, draftOf, edgesOf, lastDays, moveEdge, pauseHint, piecesOf, totalsOf, type Piece, type correctionPayload} from '#lib/client/time-day.ts';
  import {businessDay, clockTime, dateTimeText, dayText, durationText, hoursText, orderParts, shiftDay} from '#lib/client/time-format.ts';
  import {sendable, sendFromField} from '#lib/client/field-sender.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import Icon from './Icon.svelte';
  import RecordImage from './ui/RecordImage.svelte';
  import TimeReview from './TimeReview.svelte';
  import TimeSessionHistory from './TimeSessionHistory.svelte';
  import WorkReport from './WorkReport.svelte';
  import DayBand from './time/DayBand.svelte';
  import LastDays from './time/LastDays.svelte';
  import ManualEntry from './time/ManualEntry.svelte';
  import MiniBand from './time/MiniBand.svelte';
  import OrderChoice from './time/OrderChoice.svelte';
  import PieceList from './time/PieceList.svelte';
  import TimeCorrection from './time/TimeCorrection.svelte';
  import Transfer from './time/Transfer.svelte';
  import {receiptState} from './time/receipt-state.ts';

  let {data}: {data: AppData} = $props();
  const approves = $derived(!!data.context?.permissions.includes('time.approve')), reviewing = $derived(page.url.searchParams.get('tab') === 'review' && approves);
  const waitingReviews = $derived((data.related?.review_submissions?.length ?? 0) + (data.related?.review_corrections?.length ?? 0));
  let timer = $state<LocalTimeState | null>(null), receipts = $state<LocalReceipt[]>([]), now = $state(Date.now()), ready = $state(false), online = $state(true), storagePersistent = $state(false);
  let busy = $state(false), syncing = $state(false), error = $state(''), problem = $state(''), notice = $state(''), syncIssue = $state('');
  let orderId = $state(''), activity = $state('Allgemeines'), switching = $state(false), submitting = $state(false), submittedAt = $state<Record<string, string>>({});
  let day = $state(wantedDay()), stage = $state<HTMLElement>(), badge = $state<HTMLElement>();
  let reload: () => Promise<void>;

  /* ------------------------------------------------------------------ The day */
  function wantedDay() {
    const wanted = data.summary?.manualAssignment?.day ?? page.url.searchParams.get('date');
    return wanted && /^\d{4}-\d{2}-\d{2}$/.test(wanted) && Number.isFinite(Date.parse(wanted)) && new Date(wanted).toISOString().slice(0, 10) === wanted ? wanted : businessDay(new Date());
  }
  $effect(() => { day = wantedDay(); });
  const today = $derived(businessDay(new Date(now)));
  const fullDay = new Intl.DateTimeFormat('de-DE', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'}), monthDay = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'short', timeZone: 'UTC'});
  const dayName = $derived.by(() => { const noon = new Date(day + 'T12:00:00Z'), distance = (Date.parse(day) - Date.parse(today)) / 86_400_000; return distance === 0 ? `Heute, ${monthDay.format(noon)}` : distance === -1 ? `Gestern, ${monthDay.format(noon)}` : fullDay.format(noon); });
  async function show(next: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return;
    day = next;
    if (!online) { notice = 'Ohne Netz sehen Sie die Tage, die schon auf diesem Gerät liegen.'; return; }
    await goto('/time?date=' + encodeURIComponent(next), {reset: false});
  }

  /* An approved correction replaces the raw recording of its session, and this device knows its own session best. */
  type Recording = {id: string; row: Row | null; day: string; pieces: Piece[]; open: boolean};
  const several = 'Mehrere Arbeitszuordnungen';
  const corrections = $derived(new Map((data.related?.time_corrections || []).filter(item => item.status === 'approved' && item.session_id && item.new_snapshot?.segments).toReversed().map(item => [item.session_id as string, item])));
  const recordings = $derived.by((): Recording[] => {
    const rows = data.related?.time_sessions || [], segments = data.related?.time_segments || [], allocations = data.related?.time_allocations || [];
    const ids = new Set([...rows.map(item => item.id), ...segments.map(item => item.time_session_id), ...corrections.keys(), timer?.session_id].filter(Boolean) as string[]);
    return [...ids].map(id => {
      const row = rows.find(item => item.id === id) ?? null, correction = corrections.get(id), own = allocations.filter(item => item.time_session_id === id), local = timer?.session_id === id ? timer : null;
      const pieces = (correction ? piecesOf(correction.new_snapshot.segments, correction.new_snapshot.allocations ?? [])
        : local ? local.segments.flatMap(segment => piecesOf([segment], segment.activity === several ? own : []))
        : piecesOf(segments.filter(item => item.time_session_id === id), own)).map(piece => ({...piece, id: `${id}:${piece.id}`}));
      return {id, row, pieces, day: pieces.length ? businessDay(pieces[0]!.from) : '', open: !!row?.ended_at && row.status !== 'submitted' && pieces.every(piece => piece.to !== null)};
    }).filter(item => item.pieces.length).toSorted((a, b) => a.pieces[0]!.from - b.pieces[0]!.from);
  });
  const ofDay = $derived(recordings.filter(item => item.day === day));
  const pending = $derived(receipts.filter(item => !['confirmed', 'resolved'].includes(item.sync_status))), conflicts = $derived(pending.filter(item => ['conflict', 'unauthorized'].includes(item.sync_status)));
  const unsent = $derived(new Map(pending.map(item => [Date.parse(item.occurred_at), item])));
  const lines = $derived(ofDay.flatMap(item => item.pieces.map((piece, index) => ({...piece, recording: item.id, index, open: item.open, state: item.id === timer?.session_id && unsent.has(piece.from) ? receiptState(unsent.get(piece.from)!, {syncing, online}).text : ''}))));
  const totals = $derived(totalsOf(lines, now));

  /* ---------------------------------------------------------------- The clock */
  const running = $derived(['work', 'break'].includes(timer?.status ?? '')), resting = $derived(timer?.status === 'break');
  const clockDay = $derived(running ? businessDay(timer!.started_at) : today), clocked = $derived(recordings.filter(item => item.day === clockDay).flatMap(item => item.pieces));
  const worked = $derived(totalsOf(clocked, now)), last = $derived(clocked.at(-1) ?? null);
  const finished = $derived(timer?.status === 'finished' && businessDay(timer.started_at) === today);
  const choosing = $derived(ready && (!running || switching));
  const phase = $derived(last && running ? last.from : 0);
  const orders = $derived(data.lookups?.orders || []);
  const orderName = (id: string | null | undefined) => id ? orders.find(order => order.id === id)?.name ?? display(id, 'order_id', data) : 'Ohne Auftrag';
  const choices = $derived(choicesOf((data.related?.dispatch_assignments || []).filter(item => item.mine) as never, data.related?.time_allocations || [], {today, name: orderName}).map(item => ({...item, activity: item.activity ? display(item.activity, 'activity') : ''})));
  // One word on where the recordings are: settled, on their way, waiting for a network, or in need of a person.
  const saved = $derived.by(() => {
    if (conflicts.length) return {tone: 'danger', icon: 'alert', text: conflicts.length === 1 ? 'Ein Eintrag muss geklärt werden' : `${conflicts.length} Einträge müssen geklärt werden`};
    if (syncing && pending.length) return {tone: '', icon: 'refresh', text: 'Wird gesendet'};
    if (pending.length) return online ? {tone: 'warning', icon: 'clock', text: 'Auf dem Gerät gespeichert'} : {tone: 'warning', icon: 'offline', text: 'Wartet auf Netz'};
    return {tone: '', icon: 'check', text: 'Gespeichert'};
  });
  const syncDetail = $derived(pending.length && online && syncIssue && !syncIssue.startsWith('Noch keine Verbindung') ? syncIssue : '');

  /* -------------------------------------------------------------- Handing in */
  const submissionIds = $derived.by(() => {
    const rows = data.related?.time_sessions || [], sessions = rows.filter(item => businessDay(item.started_at) === day && item.status === 'finished').map(item => item.id), current = rows.find(item => item.id === timer?.session_id);
    if (timer?.status === 'finished' && businessDay(timer.started_at) === day && !['submitted', 'approved'].includes(current?.status)) sessions.push(timer.session_id!);
    return [...new Set(sessions.filter(Boolean))];
  });
  const dayRuns = $derived(running && businessDay(timer!.started_at) === day);
  /** The latest own submission covering the shown day; the server lists the newest first. */
  const submission = $derived((data.related?.time_submissions || []).find(item => String(item.starts_on).slice(0, 10) <= day && day <= String(item.ends_on || item.starts_on).slice(0, 10)) ?? null);
  const submittedOn = $derived.by(() => {
    const stamps = (data.related?.time_sessions || []).filter(item => businessDay(item.started_at) === day && ['submitted', 'approved'].includes(item.status)).map(item => Date.parse(item.updated_at)).filter(Number.isFinite);
    return submittedAt[day] && submission?.status === 'submitted' ? submittedAt[day] : stamps.length ? new Date(Math.max(...stamps)).toISOString() : '';
  });
  const stand = $derived.by(() => {
    const status = submission?.status;
    if (status === 'submitted') return {tone: 'warning', text: submittedOn ? `Abgegeben am ${dateTimeText(submittedOn)}. Wird geprüft.` : 'Abgegeben. Wird geprüft.', detail: ''};
    if (status === 'approved') return {tone: 'success', text: submittedOn ? `Genehmigt am ${dateTimeText(submittedOn)}` : 'Genehmigt', detail: ''};
    if (status && ['needs_clarification', 'returned', 'rejected'].includes(status)) return {tone: 'danger', text: 'Zurückgegeben, bitte korrigieren', detail: submission!.reason ? `Rückfrage: ${submission!.reason}` : ''};
    return null;
  });
  /** A day with a correction still being checked waits, otherwise the reviewer would have to send it back first. */
  const deciding = $derived((data.related?.time_corrections || []).some(item => item.status === 'requested' && ofDay.some(recording => recording.id === item.session_id)));
  const days = $derived(lastDays(recordings, (data.related?.time_submissions || []) as never, now));

  /* ----------------------------------------------------------- What a tap does */
  onMount(() => {
    if (!data.user) return;
    let stopped = false; const userId = data.user.id;
    reload = async () => { const local = await getLocalTime(userId); if (stopped) return; timer = local.state; receipts = local.commands; if (!orderId) orderId = local.state.order_id || data.summary?.todayOrder?.id || ''; };
    let sender: ReturnType<typeof sendFromField> | undefined;
    const init = async () => {
      try {
        await reconcileTimeCorrections(userId, data.related?.time_corrections || []);
        const local = await initializeTime(userId, data.summary?.timeSession, data.related?.time_segments || [], data.related?.time_allocations || []);
        if (stopped) return;
        timer = local.state; receipts = local.commands; orderId = local.state.order_id || data.summary?.todayOrder?.id || '';
        const lastActivity = display(local.state.activity || 'general', 'activity'); activity = activities.includes(lastActivity) ? lastActivity : 'Allgemeines'; ready = true;
        if (data.summary?.offlineOrders) await saveOfflineAssignments(userId, data.summary.offlineOrders);
        if (navigator.storage?.persisted) storagePersistent = await navigator.storage.persisted();
        if (stopped) return;
        // Recordings that do not get through stay on the device and are tried again: with the network, on return, and now and then in between.
        sender = sendFromField(userId, {clocked: true, sync: synchronize});
      } catch (cause) { error = cause instanceof Error ? cause.message : 'Der Speicher dieses Geräts ist nicht verfügbar.'; }
    };
    void init();
    const second = setInterval(() => now = Date.now(), 1000), focus = () => { void reload(); }, connection = () => { online = navigator.onLine; };
    addEventListener('focus', focus); addEventListener('online', connection); addEventListener('offline', connection); online = navigator.onLine;
    let channel: BroadcastChannel | undefined; try { channel = new BroadcastChannel(`schubert-time:${userId}`); channel.onmessage = async () => { await reload(); if (sendable(receipts)) sender?.later(); }; } catch { /* Other tabs catch up on focus. */ }
    return () => { stopped = true; sender?.stop(); clearInterval(second); removeEventListener('focus', focus); removeEventListener('online', connection); removeEventListener('offline', connection); channel?.close(); };
  });
  async function synchronize() { if (!data.user || syncing) return; syncing = true; try { const local = await syncTime(data.user.id); timer = local.state; receipts = local.commands; online = true; syncIssue = ''; } catch (cause) { syncIssue = cause instanceof Error ? cause.message : 'Übertragung ausstehend.'; throw cause; } finally { syncing = false; } }
  async function manualSync() { error = ''; try { await synchronize(); await refreshAll(); await tick(); if (data.user) { await reconcileTimeCorrections(data.user.id, data.related?.time_corrections || []); await reload(); } notice = pending.length ? '' : 'Alles ist übertragen.'; } catch (cause) { error = cause instanceof Error ? cause.message : 'Der Stand konnte nicht aktualisiert werden.'; } }
  async function operate(operation: TimeOperation) {
    if (!data.user || busy || !ready) return; busy = true; error = ''; notice = '';
    try {
      const result = await enqueueTime(data.user.id, operation, ['start', 'switch'].includes(operation) ? {order_id: orderId || null, activity} : {order_id: timer?.order_id || null, activity: timer?.activity || activity});
      timer = result.state; now = Date.now(); await reload(); switching = false;
      if (operation === 'start' || operation === 'finish') { if (day !== today) day = today; void tick().then(() => stage?.scrollIntoView({block: 'nearest'})); }
      await synchronize().then(() => refreshAll()).catch(() => {});
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Die Zeit wurde nicht gespeichert. Bitte versuchen Sie es noch einmal oder tragen Sie sie nach.'; } finally { busy = false; }
  }
  /** After an accidental „Feierabend“ the finished recording stays closed, so this starts a new one on the same work. */
  function continueWork() { if (timer?.status !== 'finished') return; orderId = timer.order_id || ''; const before = display(timer.activity || 'general', 'activity'); activity = before; void operate('start'); }
  // „Zeit für diesen Auftrag starten“ (?order=) only preselects a server-checked order; starting stays an explicit tap.
  let preselected = '';
  $effect(() => { const wanted = data.summary?.preselectedOrder; if (!ready || !wanted || wanted === preselected) return; preselected = wanted; untrack(() => {
    if (!orders.some((order: Row) => order.id === wanted)) return; orderId = wanted; const name = orderParts(orderName(wanted)).title || orderName(wanted);
    notice = running ? timer?.order_id === wanted ? 'Für diesen Auftrag läuft Ihre Zeit bereits.' : `„${name}“ ist vorgemerkt. Mit „Wechseln“ läuft Ihre Zeit auf diesem Auftrag weiter.` : `„${name}“ ist ausgewählt. Die Zeit beginnt erst mit „Arbeit starten“.`;
  }); });
  async function persist() { try { storagePersistent = await navigator.storage.persist(); notice = storagePersistent ? 'Der Browser hebt Ihre Zeiten dauerhaft auf.' : 'Der Browser hat das nicht erlaubt. Übertragen Sie Ihre Zeiten möglichst am selben Tag.'; } catch { notice = 'Dieser Browser unterstützt die Einstellung nicht.'; } }
  async function submitDay() {
    if (!data.user || busy) return; busy = true; problem = '';
    try {
      if (pending.length) { await synchronize(); if ((await getLocalTime(data.user.id)).commands.some(item => !['confirmed', 'resolved'].includes(item.sync_status))) throw new Error('Einige Zeiten sind noch nicht übertragen. Bitte zuerst synchronisieren oder klären.'); }
      await command('workforce.time.submit', undefined, {date: day, session_ids: submissionIds});
      submitting = false; submittedAt = {...submittedAt, [day]: new Date().toISOString()};
      await refreshAll().catch(() => {}); await tick(); notice = 'Der Tag ist abgegeben. Eine andere Person prüft ihn.'; badge?.focus({preventScroll: true});
    } catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Abgabe ist fehlgeschlagen.'; } finally { busy = false; }
  }

  /* ------------------------------------------------ Adding and correcting time */
  type ManualAssignment = {id: string; order_id: string; order_name: string; day: string};
  let manual = $state.raw<{order_id?: string; order_name?: string; day?: string; from?: string; to?: string} | null>(null), seenAssignment = '';
  let correcting = $state.raw<{session: Row; original: Piece[]; start: Piece[]; pick: number; settling: boolean; notes: string} | null>(null);
  $effect(() => { const prefill = data.summary?.manualAssignment as ManualAssignment | null; if (!prefill) { seenAssignment = ''; return; } if (reviewing || prefill.id === seenAssignment) return; seenAssignment = prefill.id; untrack(() => openManual(prefill)); });
  function openManual(prefill: typeof manual = null) { error = problem = notice = ''; manual = prefill ?? {day}; }
  const wall = new Intl.DateTimeFormat('de-DE', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Berlin'});
  function correct(id: string, {edge, instant, piece = 0}: {edge?: number; instant?: number; piece?: number} = {}) {
    const recording = recordings.find(item => item.id === id); if (!recording?.open || !recording.row) return;
    const session = recording.row, actual = corrections.get(id)?.new_snapshot?.session ?? session, original = draftOf(recording.pieces, Date.parse(actual.started_at), Date.parse(actual.ended_at));
    const moved = edge === undefined || instant === undefined ? -1 : edgesOf(original).indexOf(edgesOf(recording.pieces)[edge]!);
    error = problem = notice = ''; correcting = {session, original, start: moved < 0 ? original : moveEdge(original, moved, instant!), pick: moved < 0 ? Math.max(0, original.findIndex(item => item.from === recording.pieces[piece]?.from)) : Math.min(moved, original.length - 1), settling: false, notes: actual.notes || session.notes || ''};
  }
  /** Rebuilds what this device recorded for a session the server could not accept. */
  function settle(id: string) {
    const raw = receipts.filter(item => item.time_session_id === id).sort((a, b) => a.client_sequence - b.client_sequence), segments: Row[] = [];
    let active: Row | null = null, started = '', ended = '', order: string | null = null, doing = '';
    for (const receipt of raw) {
      const operation = receipt.command_name.replace('workforce.time.', '');
      if (operation === 'start') { started = receipt.occurred_at; order = receipt.payload.order_id || null; doing = receipt.payload.activity || ''; }
      if (active) { active.ended_at = receipt.occurred_at; segments.push(active); active = null; }
      if (operation === 'finish') { ended = receipt.occurred_at; continue; }
      if (receipt.payload.order_id !== undefined) order = receipt.payload.order_id || null;
      if (receipt.payload.activity !== undefined) doing = receipt.payload.activity;
      active = {id: receipt.command_id, kind: operation === 'pause' ? 'break' : 'work', started_at: receipt.occurred_at, ended_at: null, order_id: order, activity: doing};
    }
    if (active) segments.push(active);
    if (!segments.length) return;
    const pieces = piecesOf(segments), from = Date.parse(started || segments[0]!.started_at), to = ended ? Date.parse(ended) : Math.max(pieces.at(-1)!.from + 60_000, Math.min(Date.now(), pieces.at(-1)!.from + 8 * 3_600_000)), original = draftOf(pieces, from, to);
    error = problem = notice = ''; correcting = {session: {id}, original, start: original, pick: 0, settling: true, notes: ''};
  }
  const toSettle = $derived([...new Set(conflicts.map(item => item.time_session_id))].map(id => ({id, started: receipts.find(item => item.time_session_id === id)?.occurred_at ?? null})));
  async function shown(target: string, text: string) { notice = text; day = target; await goto('/time?date=' + encodeURIComponent(target), {reset: false}); await refreshAll().catch(() => {}); }
  async function saveManual(snapshot: Record<string, unknown>, target: string) {
    busy = true; problem = '';
    try { await command('workforce.time.manual', undefined, {...snapshot, timezone: 'Europe/Berlin'}); manual = null; await shown(target, 'Die nacherfasste Zeit wurde gespeichert.'); }
    catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Zeit konnte nicht gespeichert werden.'; } finally { busy = false; }
  }
  async function saveCorrection(snapshot: ReturnType<typeof correctionPayload>, reason: string) {
    if (!correcting) return; busy = true; problem = '';
    const {session, notes} = correcting, originals = receipts.filter(item => item.time_session_id === session.id && !['confirmed', 'resolved'].includes(item.sync_status));
    try {
      await command('workforce.time.propose_correction', session.id, {...snapshot, reason, new_snapshot: {...snapshot, reason: notes.trim().length >= 3 ? notes : reason}, original_command_ids: originals.map(item => item.command_id), original_commands: originals.map(({sync_status, error, result, received_at, attempts, resolution, ...raw}) => raw), timezone: 'Europe/Berlin'}, session.version);
      correcting = null; await shown(businessDay(snapshot.started_at), 'Die Korrektur ist beantragt. Bis zur Entscheidung gilt die bisherige Zeit.');
    } catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Korrektur konnte nicht gesendet werden.'; } finally { busy = false; }
  }
</script>

<div class="time-view">
  <div class="page-heading" data-tour="time-heading"><h1>{reviewing ? 'Teamzeiten prüfen' : 'Meine Arbeitszeit'}</h1>{#if !reviewing}<div class="page-heading-actions"><button class="btn" type="button" aria-label="Zeit nachtragen" onclick={() => openManual(data.summary?.manualAssignment ?? null)}><Icon name="plus" size={16}/><span class="tail"><span class="wide">Zeit&nbsp;</span>nachtragen</span></button></div>{/if}</div>
  {#if approves}<nav class="tabs" aria-label="Arbeitszeitbereiche"><a class="tab" class:active={!reviewing} aria-current={reviewing ? undefined : 'page'} href="/time">Meine Arbeitszeit</a><a class="tab" class:active={reviewing} aria-current={reviewing ? 'page' : undefined} href="/time?tab=review">Teamzeiten prüfen{#if waitingReviews} <span class="count">{waitingReviews}</span>{/if}</a></nav>{/if}
  {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
  {#if notice}<div class="notice info" role="status"><Icon name={pending.length ? 'clock' : 'check'}/><div>{notice}</div></div>{/if}
  {#if reviewing}<TimeReview {data}/>
  {:else}
    {#if data.connected && data.context?.employeeId === null}<div class="notice warning"><Icon name="users"/><div>Ihr Zugang gehört noch zu keiner Person im Team. Bitten Sie die Verwaltung um die Zuordnung. Was Sie hier erfassen, bleibt bis dahin auf diesem Gerät.</div></div>{/if}
    <section class="panel timer-hero" class:quiet={!running} aria-labelledby="timer-title" bind:this={stage}>
      <div class="watch">
        <h2 id="timer-title"><span class="status {resting ? 'warning' : running ? 'info' : finished ? 'success' : ''}"><span class="status-dot"></span></span>{!ready ? 'Ihre Zeit wird geladen' : running ? resting ? `Pause seit ${clockTime(phase, clockDay)}` : `Arbeit läuft seit ${clockTime(timer!.started_at, today)}` : finished ? `Feierabend um ${clockTime(timer!.finished_at, today)}` : 'Noch nicht gestartet'}</h2>
        <p class="readout" role="timer" aria-live="off" aria-label={`${Math.floor(worked.work / 3600)} Stunden ${Math.floor(worked.work % 3600 / 60)} Minuten Arbeitszeit ${clockDay === today ? 'heute' : 'seit gestern'}`}>{Math.floor(worked.work / 3600)}:{String(Math.floor(worked.work % 3600 / 60)).padStart(2, '0')}{#if running && !resting}<span>{String(worked.work % 60).padStart(2, '0')}</span>{/if}</p>
        <p class="facts">{#if resting}<strong>{durationText(Math.floor((now - phase) / 1000))} Pause</strong>{:else if worked.rest}{durationText(worked.rest)} Pause{:else if worked.work}Noch keine Pause{/if}<span class="saved {saved.tone}" role="status"><Icon name={saved.icon} size={16} class={saved.icon === 'refresh' ? 'spin' : ''}/>{saved.text}</span></p>
        {#if !online}<p class="offline">Kein Netz. {running ? 'Ihre Zeit läuft weiter und wird' : 'Ihre Einträge werden'} später gesendet.</p>{:else if syncDetail}<p class="offline">{syncDetail}</p>{/if}
      </div>
      <div class="beside">
        {#if choosing}<OrderChoice {data} title={switching ? 'Woran arbeiten Sie weiter?' : finished ? 'Noch etwas anderes angefangen?' : 'Woran arbeiten Sie?'} {choices} bind:orderId bind:activity/>
        {:else if running}
          <svelte:element this={timer?.order_id ? 'a' : 'div'} class="job" href={timer?.order_id ? `/orders/${timer.order_id}` : undefined}>
            {#if timer?.order_id && data.pictures?.[timer.order_id]}<span class="plan"><RecordImage {data} id={timer.order_id} slug="orders" size="l"/></span>{/if}
            <span class="about"><strong>{timer?.order_id ? orderParts(orderName(timer.order_id)).title || orderName(timer.order_id) : 'Noch kein Auftrag zugeordnet'}</strong><span>{[display(timer?.activity || 'general', 'activity'), timer?.order_id && orderParts(orderName(timer.order_id)).title ? orderParts(orderName(timer.order_id)).number : ''].filter(Boolean).join(', ')}</span>{#if !timer?.order_id && !resting}<button type="button" class="text-link" onclick={() => switching = true}>Auftrag wählen</button>{/if}</span>
          </svelte:element>{/if}
      </div>
      <div class="timer-actions">
        {#if !ready}<button class="btn primary big" type="button" disabled>Einen Moment</button>
        {:else if switching}<button class="btn primary big" type="button" disabled={busy} onclick={() => operate('switch')}><Icon name="briefcase" size={24}/>Auftrag wechseln</button><button class="btn big" type="button" onclick={() => switching = false}>Abbrechen</button>
        {:else if resting}<button class="btn primary big" type="button" disabled={busy} onclick={() => operate('resume')}><Icon name="play" size={24}/>Weiterarbeiten</button><button class="btn big" type="button" disabled={busy} onclick={() => operate('finish')}><Icon name="stop" size={24}/>Feierabend</button>
        {:else if running}<button class="btn primary big" type="button" disabled={busy} onclick={() => operate('pause')}><Icon name="pause" size={24}/>Pause</button><button class="btn big" type="button" disabled={busy} onclick={() => switching = true}><Icon name="briefcase" size={24}/>Wechseln</button><button class="btn big" type="button" disabled={busy} onclick={() => operate('finish')}><Icon name="stop" size={24}/>Feierabend</button>
        {:else}<button class="btn big" class:primary={!finished} type="button" disabled={busy} onclick={() => operate('start')}><Icon name="play" size={24}/>Arbeit starten</button>{#if finished}<button class="btn big" type="button" disabled={busy} title="Beginnt eine neue Aufzeichnung mit demselben Auftrag. Die beendete bleibt, wie sie ist." onclick={continueWork}><Icon name="undo" size={24}/>Doch weiterarbeiten</button>{/if}{/if}
      </div>
    </section>

    <section class="panel day" aria-labelledby="day-title">
      <header>
        <div class="stepper"><button class="icon-button" type="button" aria-label="Einen Tag zurück" onclick={() => show(shiftDay(day, -1))}><Icon name="chevron" size={20} style="rotate:180deg"/></button><button class="icon-button" type="button" aria-label="Einen Tag vor" disabled={day >= today} onclick={() => show(shiftDay(day, 1))}><Icon name="chevron" size={20}/></button></div>
        <h2 id="day-title">{dayName}</h2>
        {#if lines.length}<p class="totals"><strong>{hoursText(totals.work)}</strong> Arbeit, {durationText(totals.rest)} Pause</p>{/if}
        <span class="date"><Icon name="calendar" size={20}/><input id="time-day" type="date" aria-label="Tag auswählen" max={today} bind:value={day} onchange={() => show(day)}/></span>
      </header>
      <DayBand {data} {day} recordings={ofDay} {now} {today} name={piece => orderName(piece.orderId)} onpick={(id, piece) => correct(id, {piece})} onedge={(id, edge, instant) => correct(id, {edge, instant})} ongap={(from, to) => openManual({day, from: wall.format(from), to: wall.format(to)})}/>
      {#if lines.length}<PieceList {data} pieces={lines} {day} {now} pictures={false} onpick={(id, piece) => correct(id, {piece})} ongap={(from, to) => openManual({day, from: wall.format(from), to: wall.format(to)})}/>
      {:else}<p class="nothing">{day === today ? 'Heute ist noch nichts erfasst.' : 'An diesem Tag ist nichts erfasst.'} {day === today ? 'Der Tag füllt sich, sobald Sie starten.' : 'Fehlt etwas, tragen Sie es nach.'}</p>{/if}
      {#if ofDay.some(item => corrections.has(item.id))}<p class="field-help">Hier steht der freigegebene Stand nach der Korrektur. Die ursprüngliche Aufzeichnung finden Sie weiter unten.</p>{/if}
      {#if lines.length}<footer>
        {#if stand}<div class="stand" tabindex="-1" bind:this={badge}><span class="status {stand.tone}"><span class="status-dot"></span>{stand.text}</span>{#if stand.detail}<p>{stand.detail}</p>{/if}</div>{/if}
        {#if submissionIds.length || !stand}{#if dayRuns}<p>Abgeben können Sie den Tag nach dem Feierabend.</p>{:else if deciding}<p>Abgeben können Sie den Tag, sobald über Ihre Korrektur entschieden ist.</p>{:else if pauseHint(totals)}<p>{pauseHint(totals)}</p>{/if}<button class="btn" class:primary={(finished || day !== today) && !deciding} type="button" disabled={busy || dayRuns || deciding || !submissionIds.length} onclick={() => { problem = ''; submitting = true; }}>Tag prüfen & abgeben</button>{/if}
      </footer>{/if}
      <TimeSessionHistory {data} {day} oncorrect={session => correct(session.id)}/>
    </section>

    <div class="further">
      <WorkReport {data} initialOrderId={orderId} {activity}/>
      <div class="stack">
        {#if days.length}<section class="panel" aria-labelledby="days-title"><header class="panel-header"><h2 id="days-title">Letzte Tage</h2></header><LastDays {days} selected={day} {now}/></section>{/if}
        <Transfer {receipts} {syncing} {online} {storagePersistent} conflicts={toSettle} {today} onsync={manualSync} onpersist={persist} onsettle={settle}/>
        <section class="panel" aria-labelledby="account-title"><header class="panel-header"><h2 id="account-title">Zeitkonto</h2></header>
          <dl>
            <div><dt>Saldo{data.summary?.timeBalanceAsOf ? ` bis ${display(data.summary.timeBalanceAsOf, 'date')}` : ''}</dt><dd class:missing={!data.summary?.timeBalance}>{data.summary?.timeBalance ?? 'Noch nicht hinterlegt'}</dd></div>
            <div><dt>Genehmigte Stunden</dt><dd>{data.summary?.approvedHours ?? '—'}</dd></div>
            <div><dt>Urlaub verfügbar</dt><dd class:missing={data.summary?.leaveBalance == null}>{data.summary?.leaveBalance != null ? `${data.summary.leaveBalance} Tage` : 'Noch nicht hinterlegt'}</dd></div>
          </dl>
          {#if data.summary?.timeBalanceMessage}<p class="field-help">{data.summary.timeBalanceMessage}</p>{/if}
          <a class="text-link" href="/leave">Urlaub und Anträge</a>
        </section>
      </div>
    </div>
  {/if}
</div>

{#if manual}<ManualEntry {data} prefill={manual} {choices} {today} {busy} {problem} onsave={saveManual} onclose={() => manual = null}/>{/if}
{#if correcting}<TimeCorrection {data} original={correcting.original} start={correcting.start} pick={correcting.pick} settling={correcting.settling} {today} {busy} {problem} onsave={saveCorrection} onclose={() => correcting = null}/>{/if}
{#if submitting}<div class="modal-backdrop" role="presentation"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="submit-time-title" use:focusTrap tabindex="-1" onkeydown={event => { if (event.key === 'Escape' && !busy) submitting = false; }}>
  <header class="modal-header"><div><h2 id="submit-time-title">Stimmt der Tag so?</h2><p>{fullDay.format(new Date(day + 'T12:00:00Z'))}</p></div><button class="icon-button" type="button" aria-label="Schließen" disabled={busy} onclick={() => submitting = false}><Icon name="close"/></button></header>
  <div class="modal-body submit">
    {#if problem}<div class="notice error" role="alert"><Icon name="alert"/><div>{problem}</div></div>{/if}
    <p class="sum"><strong>{hoursText(totals.work)}</strong> Arbeit, {durationText(totals.rest)} Pause</p>
    <MiniBand {day} pieces={lines} {now} height={28} label="Lage am Tag"/>
    <PieceList {data} pieces={lines} {day} {now}/>
    {#if pauseHint(totals)}<div class="notice warning"><Icon name="alert"/><div>{pauseHint(totals)}</div></div>{/if}
    <p class="field-help">Eine andere Person prüft den Tag. Ändern können Sie ihn dann erst wieder, wenn sie ihn zurückgibt.</p>
  </div>
  <footer class="modal-footer"><button class="btn" type="button" disabled={busy} onclick={() => submitting = false}>Noch etwas ändern</button><button class="btn primary" type="button" disabled={busy || dayRuns || !submissionIds.length} onclick={submitDay}>{busy ? 'Wird abgegeben …' : 'Tag abgeben'}</button></footer>
</div></div>{/if}

<style>
  .timer-hero { display: grid; grid-template: 'watch beside' auto 'actions beside' 1fr / minmax(0, 1fr) minmax(0, 1.05fr); gap: 26px clamp(28px, 5vw, 72px); margin-bottom: 24px; padding: 32px; }
  .watch { grid-area: watch; min-width: 0; }
  .beside { grid-area: beside; min-width: 0; }
  .watch h2 { display: flex; align-items: center; gap: 9px; font-size: var(--type-section); font-weight: 600; }
  .watch h2 .status { padding: 0; }
  /* The one large number of the page. It grows while work runs and rests with the person. */
  .readout { display: flex; align-items: baseline; margin: 6px 0 2px -.04em; color: var(--ink); font-size: clamp(5.5rem, 3.2rem + 5.4vw, 8.5rem); font-variant-numeric: tabular-nums; font-weight: 600; letter-spacing: -.045em; line-height: 1; }
  .readout span { margin-left: .32em; color: var(--muted); font-size: .26em; font-weight: 500; letter-spacing: 0; }
  .quiet .readout { color: color-mix(in srgb, var(--ink) 62%, var(--surface-raised)); }
  .facts { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 20px; font-size: var(--type-card); font-variant-numeric: tabular-nums; }
  .facts strong { color: var(--ink); font-size: var(--type-section); font-weight: 600; }
  .saved { display: inline-flex; align-items: center; gap: 6px; font-size: var(--type-note); }
  .saved.warning { color: var(--warning); } .saved.danger { color: var(--danger); }
  .offline { margin-top: 8px; color: var(--warning); font-weight: 500; }
  .timer-actions { grid-area: actions; display: flex; flex-wrap: wrap; align-content: flex-start; gap: 12px; margin: 0; }
  .big { min-height: 72px; padding-inline: 20px; font-size: 1.125rem; }
  .big.primary { flex: 1 1 140px; }
  .job { display: grid; gap: 14px; color: var(--ink); }
  .plan { display: block; overflow: hidden; border-radius: 16px; background: var(--surface-raised); box-shadow: var(--contact); }
  .about strong { display: block; font-size: var(--type-record); font-weight: 600; line-height: 1.2; overflow-wrap: anywhere; }
  .about span { color: var(--muted); font-size: var(--type-card); }
  .about .text-link { display: flex; min-height: 44px; }
  .job:not(:has(.plan)) { align-content: center; height: 100%; padding-left: clamp(0px, 3vw, 40px); border-left: 1px solid var(--line); }
  .day { margin-bottom: 24px; }
  .day header { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; }
  .day h2 { font-size: var(--type-record); letter-spacing: -.024em; }
  .stepper { display: flex; margin-left: -12px; }
  .totals { font-size: var(--type-card); font-variant-numeric: tabular-nums; }
  .totals strong { color: var(--ink); }
  .day header input { width: 168px; min-height: 44px; margin-left: auto; padding: 8px 12px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); color: inherit; font: inherit; }
  .date { display: contents; } .date > :global(svg) { display: none; }
  .nothing { padding: 18px 0 4px; }
  .day footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 12px 20px; padding: 18px 0 6px; }
  .day footer > p, .stand { flex: 1 1 300px; }
  .stand p { margin-top: 4px; }
  .stand .status { white-space: normal; }
  .further { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: start; gap: 24px; }
  dl { margin: 0; }
  dl div { display: flex; justify-content: space-between; gap: 16px; padding: 12px 0; }
  dl div + div { border-top: 1px solid var(--line-soft); }
  dt { color: var(--muted); }
  dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
  dd.missing { color: var(--muted); font-weight: 400; }
  .panel .field-help, .panel > .text-link { margin-top: 12px; }
  .submit { display: grid; gap: 14px; }
  .submit .notice { margin: 0; }
  .sum { font-size: var(--type-card); font-variant-numeric: tabular-nums; } .sum strong { color: var(--ink); font-size: var(--type-list); }
  @media (max-width: 1080px) { .further { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 900px) { .timer-hero { grid-template: 'watch' 'beside' 'actions' / minmax(0, 1fr); gap: 20px; padding: 24px; } .plan { max-width: 520px; } .job:not(:has(.plan)) { height: auto; padding: 0; border: 0; } }
  @media (max-width: 760px) {
    .timer-hero { margin-bottom: 20px; padding: 20px; } .day { margin-bottom: 20px; }
    .page-heading { align-items: center; gap: 10px; margin-bottom: 18px; }
    .page-heading h1 { flex: 1 1 auto; font-size: 1.5rem; overflow-wrap: break-word; }
    .page-heading-actions { width: auto; }
    .page-heading-actions .btn { gap: 6px; min-height: 44px; padding-inline: 13px 16px; border-radius: 22px; }
    .page-heading-actions .wide { display: none; }
    .page-heading-actions .tail::first-letter { text-transform: uppercase; }
    .page-heading-actions .tail { display: inline-block; }
    .readout { font-size: clamp(5.5rem, 27vw, 7.5rem); }
    .job { grid-template-columns: 112px minmax(0, 1fr); align-items: center; }
    .job:not(:has(.plan)) { grid-template-columns: minmax(0, 1fr); }
    .about strong { font-size: var(--type-section); }
    /* The buttons stay under the thumb as long as the clock is in view. */
    .timer-actions { position: sticky; bottom: var(--bar-room); z-index: 25; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 7px; margin: 0 -10px -10px; padding: 7px; border-radius: 36px; background: var(--glass); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--glass-rim); }
    .big { flex-direction: column; gap: 6px; min-height: 96px; padding: 10px 6px; font-size: 1.0625rem; line-height: 1.25; overflow-wrap: break-word; hyphens: manual; white-space: normal; }
    /* One line for the day with its steps; the calendar opens behind the symbol. */
    .day header { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 2px 0; margin-bottom: 14px; }
    .day h2 { order: -1; font-size: var(--type-section); } .stepper { margin: 0; } .totals { grid-column: 1 / -1; }
    .date { position: relative; display: grid; place-items: center; order: -1; width: 44px; height: 44px; border-radius: 50%; color: var(--muted); } .date > :global(svg) { display: block; }
    .date:focus-within { outline: 3px solid var(--forest); outline-offset: -3px; }
    .day .date input { position: absolute; inset: 0; width: 44px; min-height: 44px; margin: 0; padding: 0; opacity: 0; cursor: pointer; } .day .date input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: auto; height: auto; }
    .day footer .btn { width: 100%; }
    .further { gap: 20px; }
  }
</style>
