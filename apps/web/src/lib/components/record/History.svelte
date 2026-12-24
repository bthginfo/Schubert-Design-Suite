<script lang="ts">
  import type {HistoryEntry} from '@schubert/contracts';
  import {historyDays,spanWord} from '#lib/client/record-view.ts';
  import {capital,clockText,dayOf,dayWord,daysUntil} from '#lib/client/today.ts';
  import {keepDots} from '#lib/client/text.ts';
  import Icon from '../Icon.svelte';
  /** The site diary of a record: what comes next, then every day on which something happened. */
  let {entries,now,onopen,first=12}:{entries:HistoryEntry[];now:number;/** Opens a page of this file without leaving it. */onopen?:(tab:string)=>void;/** Entries before „Ältere“. */first?:number}=$props();
  const icons:Record<HistoryEntry['kind'],string>={order:'briefcase',offer:'list',plan:'pen',material:'box',work:'layers',acceptance:'check',invoice:'money',message:'chat',document:'file',task:'check',contact:'users'};
  const today=$derived(dayOf(now)),sorted=$derived(historyDays(entries,now)),total=$derived(sorted.days.reduce((sum,day)=>sum+day.entries.length,0));
  let all=$state(false),far=$state(false);
  /** The next few steps are enough to begin with; a long plan opens on request. */
  const ahead=$derived(far||sorted.coming.length<=5?sorted.coming:sorted.coming.slice(0,4));
  const days=$derived.by(()=>{if(all||total<=first+3)return sorted.days;let left=first;const shown:typeof sorted.days=[];for(const day of sorted.days){if(left<=0)break;shown.push({...day,entries:day.entries.slice(0,left)});left-=day.entries.length;}return shown;});
  const when=(entry:HistoryEntry)=>{const day=dayOf(entry.at);return entry.due?daysUntil(day,today)<0?`überfällig seit ${dayWord(day,today)}`:`bis ${dayWord(day,today)}`:spanWord(entry.at,entry.ends,today);};
  const late=(entry:HistoryEntry)=>!!entry.due&&daysUntil(dayOf(entry.at),today)<0;
  /** What was done stands first, the thing it was done to is the way there. A message is its own text, so its heading leads on. */
  const named=(entry:HistoryEntry)=>!!entry.detail&&!!entry.href&&entry.kind!=='message'&&!entry.ends;
  function follow(event:MouseEvent,href:string){if(!onopen||!href.startsWith('?tab=')||event.metaKey||event.ctrlKey||event.shiftKey)return;event.preventDefault();onopen(href.slice(5));}
</script>
{#snippet link(entry:HistoryEntry,text:string)}{#if entry.href}<a href={entry.href} onclick={event=>follow(event,entry.href!)}>{keepDots(text)}</a>{:else}{keepDots(text)}{/if}{/snippet}
{#if sorted.coming.length}<section class="coming" aria-labelledby="history-coming"><h3 id="history-coming">Demnächst</h3>
  <ul>{#each ahead as entry (entry.id)}<li class:late={late(entry)}><span class="when">{capital(when(entry))}</span><span class="what"><strong>{@render link(entry,entry.title)}</strong>{#if entry.detail||entry.actor}<span class="who">{[entry.detail,entry.actor].filter(Boolean).join(', ')}</span>{/if}</span></li>{/each}</ul>
  {#if ahead.length<sorted.coming.length}<button type="button" class="text-link farther" onclick={()=>far=true}>{sorted.coming.length-ahead.length} weitere zeigen</button>{/if}
</section>{/if}
{#each days as day (day.key)}<section class="day" aria-label={day.label}><h3>{day.label}</h3>
  <ol>{#each day.entries as entry (entry.id)}<li class="{entry.kind}" class:customer={entry.customer} class:stopped={entry.stopped}>
    <time datetime={entry.at}>{clockText(entry.at)}</time><span class="mark" aria-hidden="true"><Icon name={entry.ends?'truck':icons[entry.kind]} size={18}/></span>
    <div class="body"><p class="title">{#if named(entry)}{entry.title}{:else}{@render link(entry,entry.title)}{/if}{#if entry.times}<span class="times">, {entry.times}-mal</span>{/if}{#if entry.actor}<span class="actor">{entry.actor}</span>{/if}</p>{#if entry.detail}<p class="detail" class:name={named(entry)}>{#if named(entry)}{@render link(entry,entry.detail)}{:else}{keepDots(entry.detail)}{/if}</p>{/if}
      {#if entry.items}<ul class="items">{#each entry.items.slice(0,6) as item, index (index)}<li>{#if item.href}<a href={item.href}>{keepDots(item.name)}</a>{:else}{keepDots(item.name)}{/if}</li>{/each}{#if entry.items.length>6}<li>und {entry.items.length-6} weitere</li>{/if}</ul>{/if}</div>
  </li>{/each}</ol>
</section>{/each}
{#if !all&&total>first+3}<button type="button" class="btn older" onclick={()=>all=true}>{total-first} ältere Einträge zeigen</button>{/if}
{#if !total&&!sorted.coming.length}<p class="nothing">Noch ist nichts geschehen. Jede Änderung, Nachricht und Datei erscheint hier von selbst.</p>{/if}
<style>
  h3 { font-size: 1rem; font-weight: 600; line-height: 1.5; }
  ul, ol { margin: 0; padding: 0; list-style: none; }
  .coming, .day { display: grid; grid-template-columns: 128px minmax(0, 1fr); gap: 0 20px; padding: 18px 0 14px; }
  .coming + .day, .day + .day { border-top: 1px solid var(--line-soft); }
  .coming { margin: 16px 0 14px; padding: 16px 20px; border-radius: var(--radius-panel); background: var(--well); box-shadow: var(--pressed); }
  .coming + .day { border-top: 0; }
  .coming { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .coming li { display: grid; grid-template-columns: 236px minmax(0, 1fr); gap: 2px 20px; padding: 9px 0; }
  .coming li + li { border-top: 1px solid var(--line-soft); }
  .when { color: var(--ink); font-variant-numeric: tabular-nums; line-height: 1.5; }
  .late .when { color: var(--danger); font-weight: 600; }
  .what { min-width: 0; line-height: 1.5; overflow-wrap: anywhere; } .what strong { font-weight: 600; } .who { display: block; color: var(--muted); font-size: var(--type-note); }
  .day > h3 { position: sticky; top: calc(var(--topbar) + 14px); align-self: start; }
  .farther { min-height: 44px; }
  .day ol > li { display: grid; grid-template-columns: 46px 20px minmax(0, 1fr); gap: 0 12px; padding: 6px 0 9px; }
  time { color: var(--muted); font-size: var(--type-note); font-variant-numeric: tabular-nums; line-height: 1.6; text-align: right; }
  .mark { display: grid; place-items: center; height: 24px; color: var(--muted); }
  .body { min-width: 0; }
  .title { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 16px; color: var(--ink); font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
  .times { margin-left: -16px; margin-right: auto; font-weight: 400; } .actor { color: var(--muted); font-size: var(--type-note); font-weight: 400; line-height: 1.6; }
  .detail, .items { margin-top: 1px; color: var(--muted); line-height: 1.5; overflow-wrap: anywhere; }
  /* A long name in full stands where the link leads. */
  .detail.name { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 1; line-clamp: 1; padding-bottom: 2px; }
  .message .detail { color: var(--ink); max-width: 68ch; }
  .customer .mark { color: var(--forest); } .stopped .title { font-weight: 500; }
  a { color: inherit; text-decoration: underline; text-decoration-color: var(--line); text-decoration-thickness: 1px; text-underline-offset: 3px; }
  .older { margin-top: 14px; }
  .nothing { padding: 18px 0; color: var(--muted); }
  @media (hover: hover) { a:hover { color: var(--forest); text-decoration-color: currentColor; } }
  @media (max-width: 900px) { .day { grid-template-columns: minmax(0, 1fr); } .day > h3 { position: static; } .coming li { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 760px) { .detail.name { -webkit-line-clamp: 2; line-clamp: 2; } .coming { margin-inline: -4px; padding: 14px 16px; } .day ol > li { grid-template-columns: 42px 20px minmax(0, 1fr); gap: 0 9px; } .older { width: 100%; } a { padding-block: 3px; } }
</style>
