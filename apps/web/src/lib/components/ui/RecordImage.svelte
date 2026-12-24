<script lang="ts" module>
  import type {PlanCard} from '@schubert/geometry';
  const people=new Set(['customers','suppliers','team','manufacturers','leave','leave-entitlements','work-schedules']);
  const icons:Record<string,string>={orders:'layers',studio:'pen',quotes:'file',inquiries:'chat',dispatch:'calendar',invoices:'file','purchase-orders':'box',documents:'file',stock:'layers',products:'box',tasks:'check',sites:'map',cemeteries:'map',graves:'map',payments:'money'};
  /** Words that nobody would take for the name itself. */
  const titles=/^(familie|firma|herr|frau|dr|prof|gemeinde|stadt|freiherr|freifrau|graf|gräfin|von|vom|van|zu|zum|zur|der|den|de|di|la|le|gmbh|kg|ag|ohg|gbr|co|und|e\.?v)$/i;
  export const initialsOf=(name:string)=>name.replace(/^TEST\s*[·–-]\s*/,'').split(/[\s,.&–-]+/).filter(part=>/^\p{L}/u.test(part)&&!titles.test(part)).slice(0,2).map(part=>part[0]!.toLocaleUpperCase('de')).join('');
</script>
<script lang="ts">
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  /** What a record looks like: its plan where there is one, a person's initials, otherwise a plain symbol. Never an example picture. */
  let {data,id,slug,name='',person='',size='s',morph=false,kind}:{data:AppData;id?:string;slug:string;name?:string;/** Whose initials stand in where there is no plan. */person?:string;size?:'s'|'m'|'l';morph?:boolean;kind?:'memorial'|'room_plan'}=$props();
  const card=$derived<PlanCard|undefined>(id?data.pictures?.[id]:undefined);
  const initials=$derived(card?'':people.has(slug)?initialsOf(name):person?initialsOf(person):'');
</script>
<span class="record-image {size}" class:person={!!initials} class:plan={!!card} data-morph={morph&&card&&id?`/${slug}/${id}`:undefined}>
  {#if card}<PlanImage {card} {size} {kind} label=""/>
  {:else if initials}<span class="initials" aria-hidden="true">{initials}</span>
  {:else}<Icon name={icons[slug]??'file'} size={size==='s'?20:30}/>{/if}
</span>
<style>
  .record-image { display: grid; grid-template-columns: 100%; place-items: center; flex: none; color: var(--muted); }
  .s { width: 64px; height: 48px; }
  .s :global(.plan-image) { width: 100%; }
  .m, .l { width: 100%; aspect-ratio: 4 / 3; }
  .record-image:not(.plan):not(.person):is(.m, .l) { border-radius: var(--radius-panel); background: var(--well); box-shadow: var(--pressed); }
  .plan { border-radius: var(--radius-mark); }
  .person.s { width: 40px; height: 40px; margin-inline: 12px; }
  .initials { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--wash); color: var(--ink); font-size: .9375rem; font-weight: 600; letter-spacing: 0; }
  .person:is(.m, .l) .initials { width: 96px; height: 96px; font-size: 2rem; }
</style>
