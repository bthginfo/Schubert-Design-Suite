<script lang="ts">
  import {tick} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import {command, display} from '#lib/client/api.ts';
  import {axisFor} from '#lib/client/dispatch-board.ts';
  import {focusTrap} from '#lib/client/focus-trap.ts';
  import {lateCommands} from '#lib/client/late-command.svelte.ts';
  import {changeText, minuteOn, piecesOf, reviewHints, totalsOf, type Piece} from '#lib/client/time-day.ts';
  import {businessDay, durationText, hoursText} from '#lib/client/time-format.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  import TimeSnapshot from './TimeSnapshot.svelte';
  import MiniBand from './time/MiniBand.svelte';
  import RecordImage from './ui/RecordImage.svelte';
  /**
   * The team's days, one line each, on one common scale. A day without questions can be approved right here and taken back for six seconds.
   * Everything else opens and needs a sentence that stays with the decision.
   */
  let {data}: {data: AppData} = $props();
  type Entry = {key: string; kind: 'day' | 'correction'; row: Row; name: string; day: string; pieces: Piece[]; old: Piece[]; work: number; rest: number; hints: string[]; own: boolean; tied: boolean};
  let openKey = $state(''), reason = $state(''), asking = $state(false), tried = $state(false), busy = $state(false), error = $state(''), notice = $state(''), list = $state<HTMLElement>();
  const now = Date.now(), uid = $props.id();
  const all = (snapshots: (Row | null | undefined)[] | null | undefined) => (snapshots ?? []).flatMap((session, position) => piecesOf(session?.segments ?? [], session?.allocations ?? []).map((piece, index) => ({...piece, id: `${position}:${index}`})));
  const person = (row: Row) => row.employee_name || display(row.employee_id, 'employee_id', data);
  /** A correction can only be released while its day is not handed in; the server insists on that order. */
  const handedIn = $derived(new Set((data.related?.review_submissions || []).filter(row => row.status === 'submitted').flatMap(row => row.session_ids ?? []))), corrected = $derived(new Set((data.related?.review_corrections || []).filter(row => row.status === 'requested').map(row => row.session_id)));
  const entries = $derived.by((): Entry[] => [
    ...(data.related?.review_submissions || []).filter(row => row.status === 'submitted').map((row): Entry => {
      const pieces = row.revision_snapshot?.length ? all(row.revision_snapshot) : piecesOf(row.segments ?? []), totals = totalsOf(pieces, now);
      return {key: row.id, kind: 'day', row, name: person(row), day: String(row.starts_on).slice(0, 10), pieces, old: [], ...totals, hints: row.warnings?.length ? reviewHints(totals, row.warnings) : [], own: row.employee_id === data.context?.employeeId, tied: (row.session_ids ?? []).some((id: string) => corrected.has(id))};
    }),
    ...(data.related?.review_corrections || []).filter(row => row.status === 'requested').map((row): Entry => {
      const pieces = all([row.new_snapshot]), old = all([row.old_snapshot]);
      return {key: row.id, kind: 'correction', row, name: person(row), day: pieces.length ? businessDay(pieces[0]!.from) : '', pieces, old, ...totalsOf(pieces, now), hints: [], own: row.employee_id === data.context?.employeeId, tied: handedIn.has(row.session_id)};
    })
  ].filter(item => !lateCommands.settled.has(item.key)).toSorted((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name, 'de')));
  const axis = $derived(axisFor(entries.flatMap(item => [...item.pieces, ...item.old].map(piece => ({from: minuteOn(item.day, piece.from), to: minuteOn(item.day, piece.to ?? now)})))));
  /** Always the current state of the entry, also when the page is refreshed behind the dialog. */
  const open = $derived(entries.find(item => item.key === openKey) ?? null);
  const long = new Intl.DateTimeFormat('de-DE', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'}), dayName = (day: string) => day ? long.format(new Date(day + 'T12:00:00Z')) : '';
  const smooth = $derived(entries.filter(item => item.kind === 'day' && !item.hints.length && !item.own && !item.tied));

  function look(entry: Entry) { openKey = entry.key; reason = error = notice = ''; asking = tried = false; }
  function approve(entry: Entry) {
    notice = '';
    lateCommands.offer({key: entry.key, label: `Zeit von ${entry.name} am ${dayName(entry.day).replace(/^\S+ /, '')} genehmigt.`, name: 'workforce.time.approve', id: entry.row.id, version: entry.row.version, payload: {reason: ''}, done: () => refreshAll()});
    void tick().then(() => (list?.querySelector<HTMLElement>('.entry button') ?? list)?.focus({preventScroll: true}));
  }
  const needed = $derived(!!open && (asking || open.kind === 'correction' || open.hints.length > 0)), short = $derived(reason.trim().length < 5);
  async function decide(back: boolean) {
    if (!open || busy) return;
    if (back && !asking) { asking = true; tried = false; await tick(); document.getElementById(`${uid}-reason`)?.focus(); return; }
    tried = true; if (needed && short) { document.getElementById(`${uid}-reason`)?.focus(); return; }
    busy = true; error = '';
    try {
      await command(open.kind === 'correction' ? back ? 'workforce.time.correction.reject' : 'workforce.time.correction.approve' : back ? 'workforce.time.return' : 'workforce.time.approve', open.row.id, {reason: reason.trim()}, open.row.version);
      notice = open.kind === 'correction' ? back ? `Die Korrektur von ${open.name} ist abgelehnt. Die bisherige Zeit bleibt.` : `Die Korrektur von ${open.name} gilt ab jetzt.` : back ? `Der Tag geht mit Ihrer Frage an ${open.name} zurück.` : `Zeit von ${open.name} genehmigt.`;
      openKey = ''; await refreshAll().catch(() => {});
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Die Entscheidung konnte nicht gespeichert werden.'; } finally { busy = false; }
  }
</script>
<section aria-label="Zeiten zur Prüfung" tabindex="-1" bind:this={list}>
  {#if notice}<div class="notice info" role="status"><Icon name="check"/><div>{notice}</div></div>{/if}
  {#if entries.length}<p class="lead">{entries.length === 1 ? 'Ein Eintrag wartet' : `${entries.length} Einträge warten`} auf Ihre Prüfung{smooth.length ? smooth.length === entries.length ? ', keiner davon ist auffällig' : `, ${smooth.length === 1 ? 'einer' : smooth.length} davon ohne Auffälligkeit` : ''}.</p>
    <ul>{#each entries as item (item.key)}
      <li class="entry">
        <RecordImage {data} slug="team" name={item.name}/>
        <div class="who"><strong>{item.name}</strong><span>{dayName(item.day)}</span></div>
        <div class="bands">
          {#if item.kind === 'correction'}<MiniBand day={item.day} pieces={item.old} {now} {axis} height={16} label={`Bisher ${hoursText(totalsOf(item.old, now).work)} Arbeit`}/>{/if}
          <MiniBand day={item.day} pieces={item.pieces} {now} {axis} height={item.kind === 'correction' ? 16 : 28} label={`${item.kind === 'correction' ? 'Beantragt' : 'Erfasst'} ${hoursText(item.work)} Arbeit, ${durationText(item.rest)} Pause`}/>
        </div>
        <div class="sum"><strong>{hoursText(item.work)}</strong><span>{durationText(item.rest)} Pause</span></div>
        <div class="hint">{#if item.kind === 'correction'}<span class="status warning"><span class="status-dot"></span>Korrektur: {changeText(totalsOf(item.old, now), item)}</span><span>„{item.row.reason}“</span>{:else}{#if item.tied}<span class="status warning"><span class="status-dot"></span>Dazu ist eine Korrektur beantragt</span>{/if}{#each item.hints as text}<span class="status warning"><span class="status-dot"></span>{text}</span>{:else}{#if !item.tied}<span class="quiet">Keine Auffälligkeit</span>{/if}{/each}{/if}</div>
        <div class="ways">{#if item.own}<span class="quiet">Ihre Zeit prüft eine andere Person</span>{:else}<button class="btn small" type="button" onclick={() => look(item)} aria-label={`${item.kind === 'correction' || item.hints.length || item.tied ? 'Prüfen' : 'Ansehen'}, ${item.name}, ${dayName(item.day)}`}>{item.kind === 'correction' || item.hints.length || item.tied ? 'Prüfen' : 'Ansehen'}</button>{#if smooth.includes(item)}<button class="btn small primary" type="button" onclick={() => approve(item)} aria-label={`Genehmigen, ${item.name}, ${dayName(item.day)}`}><Icon name="check" size={16}/>Genehmigen</button>{/if}{/if}</div>
      </li>
    {/each}</ul>
  {:else}<div class="empty-state"><h2>Alles geprüft</h2><p>Sobald jemand aus dem Team einen Tag abgibt oder eine Korrektur beantragt, steht der Eintrag hier.</p></div>{/if}
</section>
{#if open}{@const entry = open}<div class="modal-backdrop" role="presentation"><div class="modal {entry.kind === 'correction' ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} tabindex="-1" use:focusTrap onkeydown={event => { if (event.key === 'Escape' && !busy) openKey = ''; }}>
  <header class="modal-header"><div><h2 id={`${uid}-title`}>{entry.kind === 'correction' ? `Korrektur von ${entry.name}` : entry.name}</h2><p>{dayName(entry.day)}</p></div><button class="icon-button" type="button" disabled={busy} aria-label="Schließen" onclick={() => openKey = ''}><Icon name="close"/></button></header>
  <form novalidate onsubmit={event => { event.preventDefault(); void decide(asking); }}><div class="modal-body">
    {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
    {#each entry.hints as text}<div class="notice warning"><Icon name="alert"/><div>{text}</div></div>{/each}
    {#if entry.tied}<div class="notice warning"><Icon name="alert"/><div>{entry.kind === 'correction' ? 'Der Tag ist schon abgegeben. Geben Sie ihn zuerst mit einer Rückfrage zurück, danach können Sie die Korrektur freigeben.' : `${entry.name} hat für diesen Tag eine Korrektur beantragt. Geben Sie ihn zurück, damit die Korrektur zuerst gelten kann.`}</div></div>{/if}
    {#if entry.kind === 'correction'}{@const shared = axisFor([...entry.old, ...entry.pieces].map(piece => ({from: minuteOn(entry.day, piece.from), to: minuteOn(entry.day, piece.to ?? now)})))}
      <p class="quote">„{entry.row.reason}“</p>
      <div class="compare"><section><h3>Bisher</h3><TimeSnapshot snapshot={{...entry.row.old_snapshot, reason: ''}} {data} axis={shared}/></section><section><h3>Beantragt</h3><TimeSnapshot snapshot={{...entry.row.new_snapshot, reason: ''}} {data} axis={shared}/></section></div>
    {:else}{#each entry.row.revision_snapshot?.length ? entry.row.revision_snapshot : [{segments: entry.row.segments ?? []}] as snapshot}<TimeSnapshot {snapshot} {data}/>{/each}{/if}
    {#if needed}<div class="field"><label for={`${uid}-reason`}>{asking ? entry.kind === 'correction' ? 'Warum nicht? *' : 'Was ist noch zu klären? *' : entry.kind === 'correction' ? 'Woran haben Sie die Änderung geprüft? *' : 'Wie gehen Sie damit um? *'}</label><textarea id={`${uid}-reason`} bind:value={reason} minlength="5" required aria-invalid={tried && short ? 'true' : undefined} aria-describedby={`${uid}-help`}></textarea><span class={tried && short ? 'field-error' : 'field-help'} id={`${uid}-help`}>{tried && short ? 'Bitte ein paar Worte dazu schreiben.' : asking ? `${entry.name} liest diesen Text.` : 'Der Text bleibt bei der Entscheidung gespeichert.'}</span></div>{/if}
  </div><footer class="modal-footer">
    {#if asking}<button class="btn" type="button" disabled={busy} onclick={() => { asking = false; tried = false; }}>Zurück</button><button class="btn primary" type="submit" disabled={busy}>{busy ? 'Wird gesendet …' : entry.kind === 'correction' ? 'Korrektur ablehnen' : 'Frage senden und zurückgeben'}</button>
    {:else}<button class="btn" type="button" disabled={busy} onclick={() => decide(true)}>{entry.kind === 'correction' ? 'Ablehnen' : 'Zurückfragen'}</button><button class="btn primary" type="submit" disabled={busy || entry.kind === 'correction' && entry.tied}><Icon name="check" size={16}/>{busy ? 'Wird gespeichert …' : entry.kind === 'correction' ? 'Korrektur freigeben' : 'Zeit genehmigen'}</button>{/if}
  </footer></form>
</div></div>{/if}
<style>
  section:focus { outline: none; }
  .lead { margin-bottom: 18px; font-size: var(--type-card); }
  ul { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--line); }
  .entry { display: grid; grid-template: 'face who bands sum ways' auto 'face hint bands sum ways' auto / auto minmax(220px, 330px) minmax(120px, 1fr) 108px auto; align-items: center; gap: 2px 20px; padding: 14px 0; border-bottom: 1px solid var(--line-soft); }
  .entry > :global(.record-image) { grid-area: face; margin: 0; }
  .who { grid-area: who; } .hint { grid-area: hint; } .bands { grid-area: bands; display: grid; gap: 4px; } .sum { grid-area: sum; text-align: right; } .ways { grid-area: ways; }
  .who strong, .who span, .sum strong, .sum span, .hint > span { display: block; }
  .hint > .status { display: flex; align-items: flex-start; white-space: normal; } .hint :global(.status-dot) { margin-top: .4em; }
  .who strong { font-size: var(--type-card); }
  .who span, .sum span, .quiet { color: var(--muted); }
  .sum { font-variant-numeric: tabular-nums; } .sum strong { font-size: var(--type-card); }
  .hint { color: var(--ink); line-height: 1.4; overflow-wrap: anywhere; }
  .ways { display: flex; justify-content: flex-end; gap: 8px; min-width: 232px; text-align: right; }
  form { display: contents; }
  .modal-body { display: grid; grid-auto-rows: max-content; align-content: start; gap: 18px; }
  .modal-body .notice { margin: 0; }
  .quote { color: var(--ink); font-size: var(--type-card); overflow-wrap: anywhere; }
  .compare { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px 36px; }
  .compare h3 { margin-bottom: 6px; }
  .empty-state h2 { font-size: var(--type-section); }
  @media (max-width: 1240px) { .entry { grid-template: 'face who sum' auto 'face hint hint' auto 'bands bands bands' auto 'ways ways ways' auto / auto minmax(0, 1fr) auto; row-gap: 6px; } .ways { min-width: 0; margin-top: 6px; } }
  @media (max-width: 760px) { .compare { grid-template-columns: minmax(0, 1fr); } .ways .btn { flex: 1; min-height: 48px; } }
</style>
