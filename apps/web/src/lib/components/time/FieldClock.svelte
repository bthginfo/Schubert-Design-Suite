<script lang="ts">
  import {onMount} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import {command, permitted} from '#lib/client/api.ts';
  import {enqueueTime, getLocalTime, initializeTime, syncTime, type LocalReceipt, type LocalTimeState, type TimeOperation} from '#lib/client/offline-time.ts';
  import {activityFor, clockText} from '#lib/client/today.ts';
  import {uploadOriginal} from '#lib/client/uploads.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  /**
   * The large buttons for work on site: begin, pause, done, photo. On the phone they stay under the thumb.
   * The time counts from the tap, with or without a network; a photo needs one and stays chosen until it is sent.
   */
  let {data, orderId, title, work = null, kind = null}: {data: AppData; orderId: string; title: string; work?: Row | null; kind?: string | null} = $props();
  let clock = $state<LocalTimeState | null>(null), receipts = $state<LocalReceipt[]>([]), online = $state(true);
  let busy = $state(false), asking = $state(false), sending = $state(false), waiting = $state.raw<File[]>([]), said = $state(''), problem = $state(''), picker = $state<HTMLInputElement>();
  const userId = $derived(data.user?.id ?? ''), tracks = $derived(!!data.context?.employeeId && permitted(data, 'time'));
  const here = $derived(!!clock && clock.order_id === orderId && ['work', 'break'].includes(clock.status)), running = $derived(clock?.status === 'work'), resting = $derived(clock?.status === 'break');
  const unsent = $derived(receipts.some(item => !['confirmed', 'resolved'].includes(item.sync_status)));
  const canFinish = $derived(!!work && ['open', 'in_progress'].includes(work.status)), photographs = $derived(permitted(data, 'documents.upload'));
  const standing = $derived(here && resting ? `Pause seit ${clockText(clock!.segments.at(-1)?.start_at ?? clock!.started_at!)} Uhr` : here ? `Ihre Zeit läuft auf diesem Auftrag seit ${clockText(clock!.segments.findLast(item => item.kind === 'work')?.start_at ?? clock!.started_at!)} Uhr` : running ? 'Ihre Zeit läuft gerade auf einem anderen Auftrag' : resting ? 'Sie machen Pause' : '');
  onMount(() => {
    const connection = () => { online = navigator.onLine; if (online && waiting.length) void send(); }; online = navigator.onLine;
    addEventListener('online', connection); addEventListener('offline', connection);
    let alive = true, channel: BroadcastChannel | undefined;
    if (tracks) {
      const read = async () => { try { const local = await getLocalTime(userId); if (alive) { clock = local.state; receipts = local.commands; } } catch { /* The page works without the clock. */ } };
      void (async () => { try { await initializeTime(userId, data.summary?.activeTimeSession ?? data.summary?.timeSession); } catch { /* Read below. */ } await read(); })();
      channel = new BroadcastChannel(`schubert-time:${userId}`); channel.onmessage = () => void read();
    }
    return () => { alive = false; channel?.close(); removeEventListener('online', connection); removeEventListener('offline', connection); };
  });
  async function time(operation: TimeOperation, answer: string) {
    if (busy) return false; busy = true; problem = said = '';
    try {
      const {state: next} = await enqueueTime(userId, operation, operation === 'start' || operation === 'switch' ? {order_id: orderId, activity: activityFor(work?.kind ?? kind, title)} : {});
      clock = next; said = answer; void syncTime(userId).catch(() => {}); return true;
    } catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Zeit ließ sich nicht starten.'; return false; } finally { busy = false; }
  }
  async function begin() {
    if (!await time(running ? 'switch' : 'start', 'Ihre Zeit läuft.') || work?.status !== 'open') return;
    try { await command('projects.package.in_progress', work.id, {}, Number(work.version)); await refreshAll(); } catch { /* The time runs either way; the state of the package can follow from its record. */ }
  }
  async function finish() {
    if (busy || !work) return; busy = true; problem = said = '';
    try { await command('projects.package.done', work.id, {}, Number(work.version)); asking = false; said = `„${work.name || title}“ ist fertig gemeldet.`; await refreshAll(); }
    catch (cause) { problem = cause instanceof Error ? cause.message : 'Die Meldung ließ sich nicht speichern.'; } finally { busy = false; }
  }
  async function send() {
    if (sending || !waiting.length) return; sending = true; problem = said = ''; let count = 0;
    try {
      while (waiting.length) { await uploadOriginal(waiting[0]!, 'orders', orderId); waiting = waiting.slice(1); count++; }
      said = count === 1 ? 'Das Foto liegt beim Auftrag.' : `${count} Fotos liegen beim Auftrag.`; await refreshAll().catch(() => {});
    } catch (cause) { problem = navigator.onLine ? cause instanceof Error ? cause.message : 'Das Foto ließ sich nicht senden.' : `Kein Netz. ${waiting.length === 1 ? 'Das Foto wird' : `${waiting.length} Fotos werden`} gesendet, sobald Sie wieder Netz haben und diese Seite offen ist.`; }
    finally { sending = false; }
  }
  function picked(event: Event) { const input = event.currentTarget as HTMLInputElement; waiting = [...waiting, ...(input.files ?? [])]; input.value = ''; void send(); }
</script>
<div class="field-clock">
  {#if problem}<p class="problem" role="alert">{problem}{#if waiting.length && !sending && online}<button type="button" class="text-link" onclick={send}>Noch einmal senden</button>{/if}</p>{/if}
  <p class="said" role="status">{#if sending}{waiting.length > 1 ? `${waiting.length} Fotos werden gesendet` : 'Foto wird gesendet'}{:else if said}{said}{:else}{standing}{/if}{#if unsent}<span>{online ? 'Wird gesendet' : 'Kein Netz. Ihre Zeit läuft weiter und wird später gesendet.'}</span>{/if}</p>
  {#if asking}
    <div role="group" aria-label="Fertig melden"><p class="ask"><strong>Ist „{work?.name || title}“ fertig?</strong> Das Büro sieht die Meldung sofort. Ihre Zeit läuft weiter, bis Sie sie wechseln oder beenden.</p>
      <div class="buttons"><button class="btn primary big" type="button" disabled={busy} onclick={finish}><Icon name="check" size={24}/>Ja, fertig melden</button><button class="btn big" type="button" disabled={busy} onclick={() => asking = false}>Noch nicht</button></div></div>
  {:else}<div class="buttons">
    {#if tracks}
      {#if here && running}<button class="btn primary big" type="button" disabled={busy} onclick={() => time('pause', 'Pause hat begonnen.')}><Icon name="pause" size={24}/>Pause</button>
      {:else if resting}<button class="btn primary big" type="button" disabled={busy} onclick={() => time('resume', 'Ihre Zeit läuft wieder.')}><Icon name="play" size={24}/>Weiterarbeiten</button>
      {:else}<button class="btn primary big" type="button" disabled={busy || !clock} onclick={begin}><Icon name="play" size={24}/>{running ? 'Hierher wechseln' : 'Beginnen'}</button>{/if}
    {/if}
    {#if canFinish}<button class="btn big" type="button" disabled={busy} onclick={() => asking = true}><Icon name="check" size={24}/>Fertig</button>{/if}
    {#if photographs}<button class="btn big" type="button" disabled={sending} onclick={() => picker?.click()}><Icon name="camera" size={24}/>Foto</button><input bind:this={picker} type="file" accept="image/*" capture="environment" multiple hidden onchange={picked}/>{/if}
  </div>{/if}
</div>
<style>
  .said { min-height: 1.5em; margin-bottom: 10px; color: var(--forest); font-weight: 600; }
  .said span { display: block; color: var(--warning); font-weight: 500; }
  .problem { margin-bottom: 10px; color: var(--danger); font-weight: 600; }
  .problem button { min-height: 44px; margin-left: 10px; }
  .ask { margin-bottom: 14px; }
  .ask strong { color: var(--ink); }
  .buttons { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; }
  .big { min-height: 72px; padding-inline: 14px; font-size: 1.125rem; }
  @media (max-width: 760px) {
    .field-clock { position: sticky; bottom: calc(65px + env(safe-area-inset-bottom)); z-index: 5; margin-inline: -16px; padding: 10px 12px 12px; border-top: 1px solid var(--line); background: var(--canvas); }
    .said { min-height: 0; margin: 0 4px 8px; }
    .said:empty { display: none; }
    .buttons { gap: 8px; }
    .big { flex-direction: column; gap: 6px; min-height: 96px; padding: 10px 6px; line-height: 1.25; }
  }
</style>
