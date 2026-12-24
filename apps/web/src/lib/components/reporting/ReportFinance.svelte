<script lang="ts">
  import {ageNames, dayText, isLate, openGroups, openStatement, outlooks, outlookStatement, type Outlook} from '#lib/client/report-view.ts';
  import {reportMoney, reportNumber} from '#lib/client/reports.ts';
  import {sourceHref} from '#lib/client/source-links.ts';
  import type {AppData, Row} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  /** Who owes what since when, and what that means for the account. Open amounts are always today's, sorted by the report day. */
  let {data, aging, liquidity, currency = 'EUR', canWrite = false, unallocated = []}: {data: AppData; aging: Row[]; liquidity: Row[]; currency?: string; canWrite?: boolean; unallocated?: Row[]} = $props();
  const groups = $derived(openGroups(aging, currency));
  const views = $derived(outlooks(liquidity, currency)), known = $derived(views.filter(view => reportNumber(view.opening) !== null)), units = $derived([...new Set(known.map(view => view.currency))]);
</script>

{#if unallocated.length}<div class="notice info loose"><Icon name="money"/><div>{#each unallocated as row}<p>{reportMoney(row.amount, row.currency)} {row.direction === 'outgoing' ? 'sind bezahlt' : 'sind eingegangen'}, aber noch keiner Rechnung zugeordnet. <a class="text-link" href={sourceHref(data, `/payments?${new URLSearchParams({unallocated: 'true', currency: row.currency, ...(row.direction ? {direction: row.direction} : {})})}`)}>Zahlungen zuordnen</a></p>{/each}</div></div>{/if}

{#each groups as group (group.key)}<section aria-label={group.payable ? 'Offen an Lieferanten' : 'Offen bei Kunden'}>
  <h2>{openStatement(group)}</h2>
  <ul class="ages">{#each group.rows as row}{@const late = isLate(String(row.bucket))}<li>
    <span class="age">{#if row.href}<a href={sourceHref(data, row.href)}>{ageNames[row.bucket] ?? row.label ?? 'Weitere'}{row.disputed ? ', strittig' : ''}</a>{:else}{ageNames[row.bucket] ?? row.label}{row.disputed ? ', strittig' : ''}{/if}<span>{reportNumber(row.count) === null ? '' : `${row.count} ${Number(row.count) === 1 ? 'Rechnung' : 'Rechnungen'}`}</span></span>
    <span class="track" aria-hidden="true"><i class:late={late && !row.disputed} class:disputed={row.disputed} style:width={`${Math.abs(reportNumber(row.amount) ?? 0) / group.high * 100}%`}></i></span>
    <strong class:late={late && !row.disputed}>{reportMoney(row.amount, group.currency)}</strong>
  </li>{/each}</ul>
</section>{:else}<section aria-label="Offene Beträge"><h2>Zurzeit ist keine Rechnung offen.</h2><p class="basis">Sobald eine Rechnung ausgestellt ist, steht hier, wie viel offen ist und wie lange schon.</p><a class="text-link" href={sourceHref(data, '/invoices')}>Rechnungen ansehen<Icon name="arrow" size={16}/></a></section>{/each}

{#each units as unit (unit)}{@const own = known.filter(view => view.currency === unit)}<section aria-label="Konto">
  <h2>{outlookStatement(own)}</h2>
  <p class="basis">{own[0]!.past ? 'Das ist der belegte Stand aus der eingetragenen Eröffnung und allen Kontobewegungen bis dahin.' : 'Gerechnet wird mit dem belegten Kontostand und allen Rechnungen, die bis dahin fällig sind. Ob und wann jemand zahlt, steht damit nicht fest.'}</p>
  <ul class="outlook">{#each own as view (view.key)}<li>
    {#if !view.past}<h3>{view.name}</h3>{/if}
    <dl><div><dt>Kontostand{view.from ? ` am ${dayText(view.from)}` : ''}</dt><dd>{reportMoney(view.opening, unit)}</dd></div>
      {#if !view.past}<div><dt>Eingänge</dt><dd>+ {reportMoney(view.inflows, unit)}</dd></div><div><dt>Ausgänge</dt><dd>− {reportMoney(view.outflows, unit)}</dd></div><div class="sum"><dt>Voraussichtlich am {dayText(view.to)}</dt><dd class:late={Number(view.balance) < 0}>{reportMoney(view.balance, unit)}</dd></div>{/if}</dl>
    {#if view.days.length > 2}<details class="all"><summary>Tag für Tag</summary><table class="data-table"><caption class="sr-only">{view.name}, Kontostand je Fälligkeitstag</caption><thead><tr><th scope="col">Tag</th><th scope="col" class="number">Ein</th><th scope="col" class="number">Aus</th><th scope="col" class="number">Danach</th></tr></thead><tbody>{#each view.days as day}<tr><td class="date">{dayText(String(day.date))}</td><td class="number">{Number(day.expected_inflows) ? reportMoney(day.expected_inflows, unit) : ''}</td><td class="number">{Number(day.expected_outflows) ? reportMoney(day.expected_outflows, unit) : ''}</td><td class="number" class:late={Number(day.expected_balance) < 0}>{reportMoney(day.expected_balance, unit)}</td></tr>{/each}</tbody></table></details>{/if}
  </li>{/each}</ul>
  {@render basis(own[0]!)}
</section>{:else}<section aria-label="Konto"><h2>{outlookStatement([])}</h2>
  <p class="basis">Dafür fehlt ein Kontostand mit Nachweis. Sie tragen ihn einmal ein und bestätigen ihn, danach rechnen ihn Ein- und Ausgänge weiter.</p>
  {#if canWrite}<a class="btn" href={sourceHref(data, '/liquidity-openings')}>Kontostand eintragen<Icon name="arrow" size={16}/></a>{/if}
  {#if views.length}{@render basis(views[0]!)}{/if}
</section>{/each}

{#snippet basis(view: Outlook)}{#if view.accounts.length || view.excluded.length}<details class="all"><summary>Konten und offene Annahmen</summary><ul class="accounts">
  {#each view.accounts as account}<li><a class="text-link" href={sourceHref(data, `/bank-accounts/${account.bank_account_id}`)}>{account.holder || 'Eigenes Konto'}</a><span>{reportNumber(account.current_balance) === null ? 'Kontostand noch nicht belegt' : reportMoney(account.current_balance, account.currency || view.currency)}{account.opening_date ? `, eingetragen zum ${dayText(String(account.opening_date))}` : ''}</span></li>{/each}
  {#each view.excluded as item}<li><a class="text-link" href={sourceHref(data, item.href)}>{item.kind === 'payable' ? 'Lieferantenrechnung' : 'Kundenrechnung'} nicht eingerechnet</a><span>{reportMoney(item.amount, view.currency)}, {item.due_date ? `fällig am ${dayText(String(item.due_date).slice(0, 10))}` : 'ohne Fälligkeitstag'}{item.disputed ? ', strittig' : ''}</span></li>{/each}
</ul></details>{/if}{/snippet}

<style>
  .loose { margin-bottom: 30px; } .loose p + p { margin-top: 6px; }
  section + section { margin-top: 52px; }
  h2 { max-width: 32em; font-size: clamp(1.375rem, 1.1rem + 1.1vw, 1.875rem); line-height: 1.22; text-wrap: balance; }
  .basis { max-width: 66ch; margin: 10px 0 16px; color: var(--muted); }
  ul { margin: 0; padding: 0; list-style: none; }
  .ages { margin-top: 20px; } .ages li { position: relative; display: grid; grid-template-columns: minmax(190px, 260px) minmax(40px, 1fr) minmax(120px, auto); align-items: center; gap: 4px 28px; min-height: 60px; padding: 8px 0; border-bottom: 1px solid var(--line-soft); }
  .age { display: grid; } .age > a, .age { color: var(--ink); } .age > a { font-weight: 550; } .age > a::after { content: ''; position: absolute; inset: 0; } .age > span { color: var(--muted); font-size: var(--type-note); }
  .track { height: 18px; } .track i { display: block; height: 100%; min-width: 3px; border-radius: 0 var(--radius-mark) var(--radius-mark) 0; background: color-mix(in srgb, var(--muted) 82%, var(--canvas)); box-shadow: inset 1px 1px 0 rgb(255 255 255 / .22); }
  .track i.late { background: var(--danger); } .track i.disputed { background: color-mix(in srgb, var(--warning) 20%, var(--canvas)); box-shadow: inset 0 0 0 1.5px var(--warning); }
  .ages strong { text-align: right; font-variant-numeric: tabular-nums; } .late { color: var(--danger); }
  .outlook { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 28px 56px; margin-top: 22px; } .outlook h3 { font-size: 1rem; font-family: inherit; font-stretch: normal; font-weight: 600; }
  dl { margin: 8px 0 0; } dl div { display: flex; justify-content: space-between; gap: 20px; padding: 7px 0; } dt { color: var(--muted); } dd { margin: 0; font-variant-numeric: tabular-nums; } .sum { margin-top: 4px; border-top: 2px solid color-mix(in srgb, var(--ink) 46%, var(--canvas)); font-weight: 600; } .sum dt { color: var(--ink); }
  details { margin-top: 14px; } details.all.all.all > summary { padding-inline: 0; } .accounts li { display: flex; flex-wrap: wrap; gap: 2px 16px; padding: 8px 0; } .accounts span { color: var(--muted); }
  @media (hover: hover) { .ages li:has(a):hover { background: color-mix(in srgb, var(--ink) 4%, transparent); } }
  @media (max-width: 760px) { .ages li { grid-template-columns: minmax(0, 1fr) auto; padding: 12px 0; } .track { grid-column: 1 / -1; grid-row: 2; height: 12px; } }
</style>
