<script lang="ts">
  import {onMount} from 'svelte';
  import {getLocalTime, type LocalTimeState} from '#lib/client/offline-time.ts';
  import {businessDay, clockTime} from '#lib/client/time-format.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  /** In the head of every page: since when the own time runs. It says more only when something still waits on this device. */
  let {data}: {data: AppData} = $props();
  let local = $state<LocalTimeState | null>(null), pending = $state(false), offline = $state(false);
  const current = $derived.by(() => {
    const server = data.summary?.activeTimeSession;
    if (local?.session_id && (pending || !server || local.session_id === server.id && Number(local.version) >= Number(server.version) || Date.parse(local.started_at ?? '') > Date.parse(server.started_at))) return ['work', 'break'].includes(local.status) ? {rest: local.status === 'break', since: (local.status === 'break' ? local.segments.at(-1)?.start_at : local.started_at) ?? local.started_at} : null;
    return server?.active ? {rest: ['paused', 'break'].includes(server.status), since: ['paused', 'break'].includes(server.status) ? '' : server.started_at} : null;
  });
  const since = $derived(current?.since ? ` seit ${clockTime(current.since, businessDay(new Date()))}` : '');
  onMount(() => {
    if (!data.user || !data.context?.employeeId) return;
    let alive = true; const userId = data.user.id;
    async function refresh() { try { const state = await getLocalTime(userId); if (alive) { local = state.state; pending = state.commands.some(item => item.time_session_id === state.state.session_id && !['confirmed', 'resolved'].includes(item.sync_status)); } } catch { /* Without device storage the server's state stays visible. */ } }
    const connection = () => { offline = !navigator.onLine; }; connection();
    void refresh(); const channel = new BroadcastChannel(`schubert-time:${userId}`); channel.onmessage = refresh; addEventListener('focus', refresh); addEventListener('online', connection); addEventListener('offline', connection);
    return () => { alive = false; channel.close(); removeEventListener('focus', refresh); removeEventListener('online', connection); removeEventListener('offline', connection); };
  });
</script>
{#if current}<a class="active-time" class:rest={current.rest} href="/time" aria-label={`${current.rest ? 'Pause' : 'Zeit läuft'}${since}${pending ? offline ? ', wartet auf Netz' : ', wird übertragen' : ''}. Arbeitszeit öffnen`}><i></i><span>{current.rest ? 'Pause' : 'Zeit läuft'}<span class="since">{since}</span></span>{#if pending}<Icon name={offline ? 'offline' : 'refresh'} size={16}/>{/if}</a>{/if}
<style>
  .active-time { display: flex; align-items: center; gap: 9px; min-height: 44px; padding: 6px 12px; border-radius: var(--radius-control); color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* Half full while it runs, open during a pause, like every state in the suite. */
  i { flex: none; width: 12px; height: 12px; border: 2px solid var(--info); border-radius: 50%; background: linear-gradient(90deg, var(--info) 50%, transparent 50%); }
  .rest i { border-color: var(--warning); background: none; }
  @media (hover: hover) { .active-time:hover { background: color-mix(in srgb, var(--ink) 7%, transparent); } }
  @media (max-width: 1080px) { .since { display: none; } }
  @media (max-width: 760px) { .active-time { padding-inline: 8px; } }
  @media (max-width: 430px) { :global(.top-actions:has(.active-time) .training-chip) { display: none; } }
</style>
