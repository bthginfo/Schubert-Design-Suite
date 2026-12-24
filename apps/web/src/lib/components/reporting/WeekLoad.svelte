<script lang="ts">
  import {hoursText, type TeamWeeks, type WeekCell} from '#lib/client/report-view.ts';
  /** The weeks of one team: the slot is the time there is, the filling the time already planned. */
  let {team, high, href}: {team: TeamWeeks; /** One measure for all teams, so their columns can be compared. */ high: number; href?: (week: string) => string} = $props();
  const height = (hours: number) => `${Math.max(0, hours) / high * 100}%`;
  const date = new Intl.DateTimeFormat('de-DE', {day: 'numeric', month: 'numeric', timeZone: 'UTC'}), at = (week: string) => new Date(week.slice(0, 10) + 'T12:00:00Z');
  const spoken = (cell: WeekCell) => `Woche ab ${date.format(at(cell.week))}: ${hoursText(cell.planned)} geplant, ${cell.available === null ? 'freie Zeit noch offen' : `${hoursText(cell.available)} vorhanden`}`;
  const over = (cell: WeekCell) => cell.available !== null && cell.planned > cell.available + .01;
  let active = $state(-1);
  // Without a pointer the fullest week carries its value, an overbooked one first.
  const telling = $derived(team.cells.reduce((top, cell, index) => { const best = team.cells[top]!; return over(cell) !== over(best) ? over(cell) ? index : top : cell.planned > best.planned ? index : top; }, 0));
  const named = $derived(active >= 0 ? active : telling), shown = $derived(team.cells[named]);
</script>

<figure>
  <figcaption><strong>{team.name === 'Nicht zugeordnet' ? 'Ohne Team' : team.name}</strong><span aria-hidden="true">{shown ? spoken(shown) : ''}</span></figcaption>
  <div class="weeks" onpointerleave={() => active = -1} role="group" aria-label={`${team.name}, Wochen`}>
    {#each team.cells as cell, index (cell.week)}
      <svelte:element this={href ? 'a' : 'span'} class="week" class:active={index === active} href={href?.(cell.week)} role={href ? undefined : 'img'} aria-label={href ? `${spoken(cell)}. Einsatzplan öffnen.` : spoken(cell)} onpointerenter={() => active = index} onfocus={() => active = index} onblur={() => active = -1}>
        <span class="stand">{#if cell.available !== null}<i class="slot" style:height={height(cell.available)}></i>{/if}<i class="fill" class:unclear={cell.available === null} style:height={height(over(cell) ? cell.available! : cell.planned)}></i>{#if over(cell)}<i class="over" style:bottom={height(cell.available!)} style:height={height(cell.planned - cell.available!)}></i>{/if}{#if index === named && cell.planned}<b class:late={over(cell)} class:first={!index} class:last={index > 0 && index === team.cells.length - 1}>{hoursText(cell.planned)}</b>{/if}</span>
        <span class="date">{date.format(at(cell.week))}</span>
      </svelte:element>
    {/each}
  </div>
</figure>

<style>
  figure { margin: 0; padding: 18px 0 14px; border-bottom: 1px solid var(--line-soft); }
  figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 24px; margin-bottom: 14px; } figcaption span { min-height: 1.5em; color: var(--muted); font-variant-numeric: tabular-nums; }
  .weeks { position: relative; display: flex; padding-top: 26px; } .weeks::before { content: ''; position: absolute; top: 134px; inset-inline: 0; height: 2px; background: color-mix(in srgb, var(--ink) 46%, var(--canvas)); }
  .week { flex: 1 1 0; min-width: 0; color: var(--muted); text-align: center; }
  /* Above the highest column of the team, so no neighbour runs through it. */
  b { position: absolute; bottom: 100%; left: 50%; padding-bottom: 5px; color: var(--ink); font-weight: 600; line-height: 1.2; white-space: nowrap; translate: -50% 0; } b.late { color: var(--danger); }
  .stand { position: relative; display: block; height: 108px; }
  i { position: absolute; bottom: 0; left: 50%; display: block; width: min(34px, 62%); translate: -50% 0; }
  .slot { border-radius: var(--radius-mark) var(--radius-mark) 0 0; background: var(--well); box-shadow: var(--pressed), inset 0 0 0 1px var(--line); }
  .fill { width: min(22px, 40%); border-radius: 3px 3px 0 0; background: var(--forest); } .fill.unclear { background: color-mix(in srgb, var(--muted) 70%, var(--canvas)); }
  .over { width: min(22px, 40%); border-radius: 3px 3px 0 0; background: var(--danger); box-shadow: 0 2px 0 var(--canvas); }
  .date { display: block; padding-top: 9px; font-size: var(--type-note); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .week.active .date { color: var(--ink); font-weight: 600; }
  @container (max-width: 700px) { .weeks { padding-inline: 12px; } .week:nth-child(even) .date { visibility: hidden; } .date { margin-inline: -12px; } b.first { left: -12px; translate: none; } b.last { right: -12px; left: auto; translate: none; } }
</style>
