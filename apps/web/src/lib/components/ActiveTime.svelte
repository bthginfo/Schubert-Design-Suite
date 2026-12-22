<script lang="ts">
 import {onMount} from 'svelte';
 import {getLocalTime,type LocalTimeState} from '#lib/client/offline-time.ts';
 import type {AppData} from '#lib/client/types.ts';
 import Icon from './Icon.svelte';
 let {data}:{data:AppData}=$props();
 let local:LocalTimeState|null=$state(null),pending=$state(false),offline=$state(false);
 const pendingLabel=$derived(offline?'Offline gespeichert':'Wird übertragen');
 const current=$derived.by(()=>{
  const server=data.summary?.activeTimeSession;
  if(local?.session_id&&(pending||!server||local.session_id===server.id&&Number(local.version)>=Number(server.version)||Date.parse(local.started_at??'')>Date.parse(server.started_at)))return ['work','break'].includes(local.status)?{status:local.status,started_at:local.started_at}:null;
  return server?.active?server:null;
 });
 onMount(()=>{
  if(!data.user||!data.context?.employeeId)return;
  let alive=true;const userId=data.user.id;
  async function refresh(){try{const state=await getLocalTime(userId);if(alive){local=state.state;pending=state.commands.some(c=>c.time_session_id===state.state.session_id&&!['confirmed','resolved'].includes(c.sync_status));}}catch{/* Server state remains visible if device storage is unavailable. */}}
  const connection=()=>{offline=!navigator.onLine;};connection();
  void refresh();const channel=new BroadcastChannel(`schubert-time:${userId}`);channel.onmessage=refresh;window.addEventListener('focus',refresh);window.addEventListener('online',connection);window.addEventListener('offline',connection);
  return()=>{alive=false;channel.close();window.removeEventListener('focus',refresh);window.removeEventListener('online',connection);window.removeEventListener('offline',connection);};
 });
</script>
{#if current}<a class="active-time" href="/time" aria-label={`${current.status==='paused'||current.status==='break'?'Pause läuft':'Arbeitszeit läuft'} · ${pending?pendingLabel:'gespeichert'} · Zeiterfassung öffnen`}><Icon name="clock" size={16}/><span>{current.status==='paused'||current.status==='break'?'Pause läuft':'Zeit läuft'}<small class:settled={!pending}>{pending?pendingLabel:'Gespeichert'}</small></span></a>{/if}
<style>.active-time{display:flex;align-items:center;gap:8px;padding:6px 11px;border:1px solid var(--line);border-radius:var(--radius-control);font-size:14px;color:var(--forest);white-space:nowrap;min-height:44px;background:var(--wash)}.active-time small{display:block;color:var(--muted);font-size:14px;margin-top:2px}@media(max-width:760px){.active-time{padding:5px 8px;font-size:14px}.active-time small.settled{display:none}.active-time{min-height:36px}}
@media(max-width:430px){:global(.top-actions:has(.active-time) .training-chip){display:none}}</style>
