<script lang="ts">
  import {onMount} from 'svelte';
  import {sendable, sendFromField} from '#lib/client/field-sender.ts';
  import {getLocalTime, type LocalReceipt, type LocalTimeState} from '#lib/client/offline-time.ts';
  import {photoQueue} from '#lib/client/photo-queue.ts';
  import {businessDay, clockTime} from '#lib/client/time-format.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  import {waitingTimes} from './time/receipt-state.ts';
  /** In the head of every page: since when the own time runs. What still waits on this device is named and sent from here, so nobody has to tap again. */
  let {data}: {data: AppData} = $props();
  let local = $state<LocalTimeState | null>(null), receipts = $state.raw<LocalReceipt[]>([]), online = $state(true);
  const pending = $derived(receipts.some(item => item.time_session_id === local?.session_id && !['confirmed', 'resolved'].includes(item.sync_status)));
  const waiting = $derived(waitingTimes(receipts, online)), photos = $derived($photoQueue.photos.filter(item => item.userId === data.user?.id));
  const current = $derived.by(() => {
    const server = data.summary?.activeTimeSession;
    if (local?.session_id && (pending || !server || local.session_id === server.id && Number(local.version) >= Number(server.version) || Date.parse(local.started_at ?? '') > Date.parse(server.started_at))) return ['work', 'break'].includes(local.status) ? {rest: local.status === 'break', since: (local.status === 'break' ? local.segments.at(-1)?.start_at : local.started_at) ?? local.started_at} : null;
    return server?.active ? {rest: ['paused', 'break'].includes(server.status), since: ['paused', 'break'].includes(server.status) ? '' : server.started_at} : null;
  });
  const since = $derived(current?.since ? ` seit ${clockTime(current.since, businessDay(new Date()))}` : '');
  onMount(() => {
    if (!data.user) return;
    let alive = true; const userId = data.user.id, clocked = !!data.context?.employeeId;
    async function refresh() { if (!clocked) return; try { const state = await getLocalTime(userId); if (alive) { local = state.state; receipts = state.commands; } } catch { /* Without device storage the server's state stays visible. */ } }
    const connection = () => { online = navigator.onLine; }; connection();
    const sender = sendFromField(userId, {clocked}), channel = new BroadcastChannel(`schubert-time:${userId}`); void refresh();
    channel.onmessage = async () => { await refresh(); if (sendable(receipts)) sender.later(); };
    addEventListener('focus', refresh); addEventListener('online', connection); addEventListener('offline', connection);
    return () => { alive = false; sender.stop(); channel.close(); removeEventListener('focus', refresh); removeEventListener('online', connection); removeEventListener('offline', connection); };
  });
</script>
{#if photos.length}<a class="active-time photos" href={`/orders/${photos[0]!.orderId}`} aria-label={`${photos.length} ${photos.length === 1 ? 'Foto ist' : 'Fotos sind'} noch nicht gesendet. Auftrag öffnen`}><Icon name="camera" size={18}/>{photos.length}</a>{/if}
{#if current || waiting}{@const word = waiting?.kind === 'settle' || !current ? waiting!.word : current.rest ? 'Pause' : 'Zeit läuft'}<a class="active-time" class:rest={current?.rest} class:settle={waiting?.kind === 'settle'} href="/time" aria-label={`${[current && word !== waiting?.word ? word + since : word, waiting?.text].filter(Boolean).join('. ')}. Arbeitszeit öffnen`}>{#if current}<i></i>{/if}<span class="word">{word}{#if current && word !== waiting?.word}<span class="since">{since}</span>{/if}</span>{#if waiting}<Icon name={waiting.kind === 'settle' ? 'alert' : waiting.kind === 'offline' ? 'offline' : 'refresh'} size={16}/>{/if}</a>{/if}
<style>
  .active-time { display: flex; align-items: center; gap: 9px; min-height: 44px; padding: 6px 12px; border-radius: var(--radius-control); color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* Half full while it runs, open during a pause, like every state in the suite. */
  i { flex: none; width: 12px; height: 12px; border: 2px solid var(--info); border-radius: 50%; background: linear-gradient(90deg, var(--info) 50%, transparent 50%); }
  .rest i { border-color: var(--warning); background: none; }
  .settle { color: var(--danger); }
  @media (hover: hover) { .active-time:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); } }
  @media (max-width: 1080px) { .since { display: none; } }
  @media (max-width: 760px) { .active-time { padding-inline: 8px; } }
  /* A narrow phone has room for one word beside search and bell. While photos wait, the running time keeps its sign; a time to settle keeps its word. */
  @media (max-width: 430px) { :global(.top-actions:has(.active-time) .training-chip) { display: none; } .photos + .active-time:not(.settle) { justify-content: center; min-width: 44px; } .photos + .active-time:not(.settle) .word, .photos:has(+ .settle) { display: none; } }
  /* The narrowest ones have no room for both signs: without a network „Ohne Netz“ says why the photos still wait. */
  @media (max-width: 374px) { :global(.top-actions:has(.online-indicator)) .photos { display: none; } }
</style>
