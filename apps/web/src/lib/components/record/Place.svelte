<script lang="ts">
  import type {RecordPlace} from '@schubert/contracts';
  import {display} from '#lib/client/api.ts';
  import {dayWord,daysUntil} from '#lib/client/today.ts';
  import Icon from '../Icon.svelte';
  /** Where the work is and whom to call. At a cemetery it also says what its rules ask for and how old they are. */
  let {place,today,onfill}:{place:RecordPlace;today:string;/** Opens the form at the place, while the order can still be changed. */onfill?:(key:'site_id'|'grave_plot_id')=>void}=$props();
  const grave=$derived(place.grave),cemetery=$derived(place.cemetery),person=$derived(place.person),uid=$props.id();
  const checkDay=$derived(cemetery?.checkBy?String(cemetery.checkBy).slice(0,10):''),stale=$derived(!!checkDay&&daysUntil(checkDay,today)<0);
  const web=$derived(cemetery?.source&&/^https?:\/\//i.test(cemetery.source)?cemetery.source:null),call=$derived(String(person?.phone??'').replace(/[^+\d]/g,''));
</script>
<section class="panel place" aria-labelledby={uid}>
  <header class="panel-header"><h2 id={uid}>Ort und Kontakt</h2></header>
  {#if cemetery||grave||place.site}<div class="spot">
    {#if cemetery}<p class="lead">{#if place.readable.cemeteries}<a href={'/cemeteries/'+cemetery.id}>{cemetery.name}</a>{:else}{cemetery.name}{/if}</p>{#if cemetery.city}<p>{cemetery.city}</p>{/if}{/if}
    {#if grave}<p class="lead">{#if place.readable.graves}<a href={'/graves/'+grave.id}>{grave.name}</a>{:else}{grave.name}{/if}</p>{#if grave.number||grave.kind}<p>{[grave.number?`Grab ${grave.number}`:'',grave.kind?String(display(grave.kind,'grave_type')):''].filter(Boolean).join(', ')}</p>{/if}{#if grave.until}<p>Nutzung bis {display(grave.until,'date')}</p>{/if}{/if}
    {#if place.site}<p class="lead">{#if place.readable.sites}<a href={'/sites/'+place.site.id}>{place.site.name}</a>{:else}{place.site.name}{/if}</p>{#if place.site.address}<p>{place.site.address}</p>{/if}{/if}
    {#if grave?.permit||cemetery}<ul class="rules">
      {#if grave?.permit}<li class="status warning"><span class="status-dot"></span>Genehmigung der Friedhofsverwaltung erforderlich</li>{/if}
      {#if cemetery}<li class="status {stale?'danger':checkDay?'success':'neutral'}"><span class="status-dot"></span><span>{checkDay?stale?`Satzung bitte neu prüfen, die Angaben galten bis ${dayWord(checkDay,today)}`:`Satzung geprüft bis ${dayWord(checkDay,today)}`:'Satzung noch nicht geprüft'}{#if web}{' '}<a class="text-link" href={web} target="_blank" rel="noreferrer">Satzung ansehen</a>{:else if cemetery.source}{' '}({cemetery.source}){/if}</span></li>{/if}
    </ul>{/if}
    {#if cemetery?.administration}<p>Verwaltung: {cemetery.administration}</p>{/if}
  </div>{:else}<div class="nothing"><p>Noch kein Einsatzort hinterlegt.</p>{#if onfill}<p class="fill"><button type="button" class="text-link" onclick={()=>onfill('site_id')}><Icon name="plus" size={16}/>Objekt</button><button type="button" class="text-link" onclick={()=>onfill('grave_plot_id')}><Icon name="plus" size={16}/>Grabstätte</button></p>{/if}</div>{/if}
  {#if person}<div class="person"><p class="lead"><a href={'/customers/'+person.id}>{person.name}</a></p>{#if person.address}<p>{person.address}</p>{/if}</div>{/if}
  <div class="reach">
    {#if person?.phone&&call}<a href={'tel:'+call}><Icon name="phone" size={19}/>{person.phone}</a>{/if}
    {#if person?.email}<a href={'mailto:'+person.email}><Icon name="mail" size={19}/>{person.email}</a>{/if}
    {#if place.map}<a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.map)}`} target="_blank" rel="noreferrer"><Icon name="map" size={19}/>Karte öffnen</a>{/if}
  </div>
</section>
<style>
  p { color: var(--muted); line-height: 1.5; overflow-wrap: anywhere; }
  .lead { color: var(--ink); font-weight: 600; } .lead a { color: inherit; } .lead ~ .lead { margin-top: 8px; }
  .spot, .person { padding: 6px 0 14px; }
  .person { border-top: 1px solid var(--line-soft); padding-top: 14px; }
  .rules { display: grid; gap: 6px; margin: 10px 0 0; padding: 0; list-style: none; }
  .rules li { display: flex; align-items: baseline; gap: 9px; white-space: normal; line-height: 1.5; } .rules .status-dot { position: relative; top: .5px; }
  .nothing { padding: 0 0 12px; }
  .fill { display: flex; flex-wrap: wrap; gap: 0 20px; } .fill button { min-height: 44px; }
  .reach a { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 0; border-top: 1px solid var(--line-soft); color: var(--ink); overflow-wrap: anywhere; }
  .reach a:last-child { margin-bottom: -10px; }
  .reach a :global(svg) { flex: none; color: var(--forest); }
  @media (hover: hover) { .lead a:hover, .reach a:hover { color: var(--forest); text-decoration: underline; } }
</style>
