<script lang="ts">
  import { searchableSelect } from '#lib/client/searchable-select.ts';
  import Icon from '../Icon.svelte';
  import ReleasePackages from './ReleasePackages.svelte';
  import { spokenIssue, withoutPart, type StudioIssueGate, type StudioIssueGroup, type StudioIssueItem } from './issues.ts';
  /** What still has to be settled, in the order in which it matters: before the customer sees it, before the saw runs. The release follows at the end. */
  let { groups, confirmCount, canConfirm, canRelease, blocking, readonly, busy, packages, revisionId, kindOf, kind = $bindable('design'), statement = $bindable(''), reason = $bindable(''), approvalOpen = $bindable(false), releaseOpen = $bindable(false), confirmOpen = $bindable(false), onconfirm, onrepair, onapprove, onrelease, onimages }: {
    groups: StudioIssueGroup[]; confirmCount: number; canConfirm: boolean; canRelease: boolean; /** Points that the server refuses a release for. */ blocking: number; readonly: boolean; busy: boolean; packages: any[]; revisionId: string; /** What sort of part an open point belongs to. */ kindOf: (elementId: string | null) => string | undefined;
    kind?: string; statement?: string; reason?: string; approvalOpen?: boolean; releaseOpen?: boolean; confirmOpen?: boolean;
    onconfirm: () => void; onrepair: (item: StudioIssueItem) => void; onapprove: (event: SubmitEvent) => void; onrelease: (event: SubmitEvent) => void; onimages: () => void;
  } = $props();
  type Row = StudioIssueItem & { part: string; words: string };
  const plain = (label: string) => label.replace(/ · [\d.,]+ × .*$/, '');
  const items = $derived(groups.flatMap(group => group.items.map((item): Row => ({ ...item, part: plain(group.label), words: spokenIssue(withoutPart(item.text, group.label), kindOf(item.elementId ?? group.elementId)).replace(/\d{4,}(?=(?:[.,]\d+)? mm)/g, digits => Number(digits).toLocaleString('de-DE')) }))));
  const of = (gate: StudioIssueGate) => items.filter(item => item.gate === gate), show = $derived(of('presentation')), build = $derived(of('production')), notes = $derived(of('note')), open = $derived(show.length + build.length);
  /** Measures that only need a yes stand together with their button; everything else is listed below its part. */
  const asked = $derived(canConfirm && confirmCount ? build.filter(item => item.confirmable) : []), rest = $derived(build.filter(item => !asked.includes(item)));
  const byPart = (rows: Row[]) => { const parts: { name: string; rows: Row[] }[] = []; for (const row of rows) { const known = parts.find(part => part.name === row.part); if (known) known.rows.push(row); else parts.push({ name: row.part, rows: [row] }); } return parts; };
  const points = (count: number) => `${count} ${count === 1 ? 'Punkt' : 'Punkte'}`;
  let all = $state(false);
  const why = $derived(readonly ? 'Ein früherer Stand ist geöffnet. Freigeben lässt sich nur der aktuelle.' : !canRelease ? 'Freigeben darf, wer in Ihrem Betrieb die Fertigung verantwortet.' : blocking ? `Erst ${blocking === 1 ? 'den offenen Punkt' : `die ${blocking} offenen Punkte`} klären, dann lässt sich freigeben.` : '');
</script>

{#snippet list(entries: Row[])}<ul class="parts">{#each byPart(all ? entries : entries.slice(0, 10)) as part (part.name)}<li><strong>{part.name}</strong>{#each part.rows as row, index (index)}{#if row.elementId}<button type="button" onclick={() => onrepair(row)}><span>{row.words}</span><em>Ansehen</em></button>{:else}<p>{row.words}</p>{/if}{/each}</li>{/each}</ul>{#if entries.length > 10 && !all}<button type="button" class="btn small" onclick={() => all = true}>Alle {entries.length} zeigen</button>{/if}{/snippet}
<div class="plan-checks">
  <ul class="gates" aria-label="Wie weit ist der Plan?">
    <li class:ready={!show.length}><Icon name={show.length ? 'alert' : 'check'} size={20}/><span><strong>Dem Kunden zeigen</strong>{show.length ? `Vorher ${points(show.length)} klären` : 'Geht jetzt'}</span></li>
    <li class:ready={!open}><Icon name={open ? 'alert' : 'check'} size={20}/><span><strong>Fertigen</strong>{open ? `Vorher ${points(open)} klären` : 'Nichts mehr offen'}</span></li>
  </ul>
  {#if show.length}<section class="group" aria-labelledby="gate-show"><h3 id="gate-show">Vor dem Zeigen klären</h3>{@render list(show)}</section>{/if}
  {#if build.length}<section class="group" aria-labelledby="gate-build"><h3 id="gate-build">Vor der Fertigung klären</h3>
    {#if asked.length}<div class="asked"><p><strong>{asked.length === 1 ? 'Ein Maß ist' : `${asked.length} Maße sind`} eingetragen, aber noch nicht bestätigt</strong></p>
      {#each byPart(asked) as part (part.name)}<p class="values"><span>{part.name}</span>{#each part.rows as row (row.raw)}<button type="button" onclick={() => onrepair(row)}>{row.words.split(' – ')[0]}</button>{/each}</p>{/each}
      {#if confirmOpen}<p>{confirmCount === 1 ? 'Stimmt dieses Maß?' : 'Stimmen diese Maße?'} Ihr Name wird dazu vermerkt.</p><div class="pair"><button type="button" class="btn primary" onclick={onconfirm} disabled={busy}>{confirmCount === 1 ? 'Ja, bestätigen' : 'Ja, alle bestätigen'}</button><button type="button" class="btn" onclick={() => confirmOpen = false}>Noch nicht</button></div>{:else}<button type="button" class="btn wide" onclick={() => confirmOpen = true} disabled={busy}><Icon name="check" size={17}/>{confirmCount === 1 ? 'Maß bestätigen' : 'Maße bestätigen'}</button>{/if}
    </div>{/if}
    {#if rest.length}{@render list(rest)}{/if}</section>{/if}
  {#if !open}<p class="calm">Alles geklärt. Sie können den Plan zeigen und freigeben.</p>{/if}
  {#if notes.length}<details><summary>{notes.length === 1 ? 'Ein Hinweis' : `${notes.length} Hinweise`} zum Nachlesen</summary>{@render list(notes)}</details>{/if}

  <section class="step"><h3>Der Kunde hat zugestimmt</h3><p>Halten Sie fest, wozu. Es gilt für genau diesen Stand und ersetzt keine technische Prüfung.</p>
    {#if approvalOpen}<form onsubmit={onapprove}><label>Wozu<select use:searchableSelect={kind} bind:value={kind}><option value="design">Gestaltung</option><option value="inscription">Wortlaut der Inschrift</option><option value="technical">Technische Prüfung</option></select></label><label>Was wurde gesagt und von wem?<textarea bind:value={statement} required rows="3" placeholder="Am Telefon bestätigt: Form und Stein so gewünscht"></textarea></label><div class="pair"><button class="btn primary" type="submit" disabled={busy || !statement.trim()}>Zustimmung speichern</button><button class="btn" type="button" onclick={() => approvalOpen = false}>Abbrechen</button></div></form>
    {:else}<button type="button" class="btn wide" onclick={() => approvalOpen = true} disabled={readonly}>Zustimmung festhalten</button>{/if}
  </section>
  <section class="step"><h3>In die Fertigung geben</h3>
    {#if releaseOpen && !why}<form onsubmit={onrelease}><p>Verbindlich: Nach genau diesem Stand wird gearbeitet. Spätere Änderungen brauchen eine neue Freigabe.</p><label>Was wurde geprüft?<textarea bind:value={reason} required rows="3" placeholder="Maße am Grab nachgemessen, Wortlaut vom Kunden bestätigt"></textarea></label><div class="pair"><button class="btn primary" type="submit" disabled={busy || !reason.trim()}>Verbindlich freigeben</button><button class="btn" type="button" onclick={() => releaseOpen = false}>Abbrechen</button></div></form>
    {:else}<p id="release-why">{why || 'Alle Punkte sind geklärt. Im nächsten Schritt nennen Sie den Grund und geben frei.'}</p><button type="button" class="btn primary wide" onclick={() => releaseOpen = true} disabled={!!why} aria-describedby="release-why">Fertigungsfreigabe vorbereiten</button>{/if}
    <ReleasePackages {packages} {revisionId}/>
  </section>
  <button type="button" class="aside" onclick={onimages}><Icon name="image" size={18}/>Bilder & Exporte öffnen</button>
</div>

<style>
  .plan-checks { display: grid; gap: 22px; font-size: 1rem; line-height: 1.45; } ul { margin: 0; padding: 0; list-style: none; } p { margin: 0; } h3 { margin: 0; font: 620 var(--type-card)/1.35 var(--font-display); }
  .gates { border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); overflow: hidden; } .gates li { display: flex; gap: 12px; padding: 12px 14px; color: var(--warning); } .gates li + li { border-top: 1px solid var(--line-soft); } .gates .ready { color: var(--success); } .gates span { min-width: 0; } .gates strong { display: block; color: var(--ink); font-weight: 600; } .gates :global(svg) { flex: none; margin-top: 2px; }
  .wide { width: 100%; } .pair { display: flex; flex-wrap: wrap; gap: 8px; } .pair .primary { flex: 1 1 auto; }
  .group { display: grid; gap: 12px; } .asked { display: grid; gap: 10px; padding: 14px; border-radius: var(--radius-panel); background: var(--wash); } .asked p { color: var(--ink); } .asked strong, .parts strong { font-weight: 600; }
  .values { display: flex; flex-wrap: wrap; align-items: center; gap: 0 14px; } .asked .values span { flex-basis: 100%; color: var(--muted); } .values button { min-height: 32px; color: var(--ink); font-size: 1rem; font-variant-numeric: tabular-nums; text-decoration: underline; text-decoration-color: var(--line); text-underline-offset: 4px; }
  .parts li { padding: 12px 0 4px; border-top: 1px solid var(--line-soft); } .parts li:first-child { padding-top: 0; border-top: 0; } .parts li > :is(button, p) { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; box-sizing: border-box; width: calc(100% + 20px); min-height: 44px; margin-inline: -10px; padding: 9px 10px; border-radius: var(--radius-control); color: var(--ink); font-size: 1rem; line-height: 1.45; text-align: left; overflow-wrap: anywhere; } .parts span { min-width: 0; } .parts em { flex: none; max-width: 45%; color: var(--forest); font-style: normal; font-weight: 600; }
  @media (hover: hover) { .parts button:hover, .aside:hover { background: var(--wash); } .values button:hover { text-decoration-color: currentColor; } } @media (pointer: coarse) { .values button { min-height: 44px; } }
  .calm { padding: 14px; border-radius: var(--radius-panel); background: var(--success-wash); color: var(--success); } summary { min-height: 48px; font-size: 1rem; font-weight: 500; cursor: pointer; }
  .step { display: grid; gap: 10px; padding-top: 20px; border-top: 1px solid var(--line); } .step p { color: var(--muted); } form { display: grid; gap: 14px; } label { display: grid; gap: 7px; font-weight: 600; } textarea, select { box-sizing: border-box; width: 100%; min-height: 48px; padding: 11px 13px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: var(--ink); font-family: inherit; font-size: 1rem; font-weight: 400; line-height: 1.45; resize: vertical; }
  .aside { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 10px; border-radius: var(--radius-control); color: var(--forest); font-size: 1rem; font-weight: 600; text-align: left; }
  :is(button, summary, textarea):focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; } .parts button:focus-visible { outline-offset: -2px; }
</style>
