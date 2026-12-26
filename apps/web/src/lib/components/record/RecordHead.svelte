<script lang="ts">
  import type {Snippet} from 'svelte';
  import type {AppData} from '#lib/client/types.ts';
  import RecordImage from '../ui/RecordImage.svelte';
  /** Head of a record: its picture where a plan exists, its name, whose it is, what can be done, and the one next step. */
  let {data,id,slug,title,person='',kind,picture=false,about,actions,next}:{data:AppData;id:string;slug:string;title:string;/** Whose initials stand in while there is no plan. */person?:string;kind?:'memorial'|'room_plan';picture?:boolean;about?:Snippet;actions?:Snippet;next?:Snippet}=$props();
  const long=$derived(title.length>46);
</script>
<header class="page-heading record-head" class:pictured={picture} class:planned={picture&&!!data.pictures?.[id]}>
  {#if picture}<div class="picture"><RecordImage {data} {id} {slug} name={title} {person} {kind} size="l" morph/></div>{/if}
  <h1 class:long>{title}</h1>
  {#if about}<div class="about">{@render about()}</div>{/if}
  {#if actions}<div class="page-heading-actions">{@render actions()}</div>{/if}
  {#if next}<div class="next">{@render next()}</div>{/if}
</header>
<style>
  /* The name always keeps room for a few words: actions wrap before they push it aside. */
  .record-head { display: grid; grid-template: "title actions" auto "about about" auto / minmax(min(100%, 22rem), 1fr) fit-content(56%); align-items: start; gap: 0 28px; margin-bottom: 24px; }
  .record-head:has(> .next) { grid-template: "title actions" auto "about about" auto "next next" auto / minmax(min(100%, 22rem), 1fr) fit-content(56%); }
  .record-head.pictured { grid-template: "picture title title" auto "picture about actions" 1fr "picture next next" auto / 304px minmax(16rem, 1fr) auto; }
  .picture { grid-area: picture; border-radius: var(--radius-panel); overflow: hidden; }
  .planned > .picture { background: var(--surface-raised); box-shadow: var(--contact); }
  h1 { grid-area: title; min-width: 0; padding-top: 2px; font-size: var(--type-list); line-height: 1.12; text-wrap: balance; hyphens: auto; }
  h1.long { font-size: var(--type-record); }
  .about { grid-area: about; display: grid; gap: 4px; min-width: 0; padding-top: 12px; color: var(--muted); line-height: 1.5; }
  .record-head > .page-heading-actions { grid-area: actions; }
  .pictured > .page-heading-actions { padding-top: 14px; }
  .next { grid-area: next; min-width: 0; padding-top: 20px; }
  @media (max-width: 1180px) {
    .record-head.pictured { grid-template: "picture title" auto "picture about" auto "picture actions" auto "picture next" 1fr / 248px minmax(0, 1fr); column-gap: 24px; }
    .record-head.pictured > .page-heading-actions { justify-content: flex-start; }
  }
  @media (max-width: 1000px) {
    .record-head.pictured { grid-template: "picture title" auto "picture about" 1fr "actions actions" auto "next next" auto / 216px minmax(0, 1fr); }
    .record-head:not(.pictured), .record-head:not(.pictured):has(> .next) { grid-template: "title" auto "about" auto "actions" auto "next" auto / minmax(0, 1fr); }
    .record-head > .page-heading-actions { justify-content: flex-start; padding-top: 16px; }
    /* Without a drawing the initials would only push the name aside. */
    .record-head.pictured:not(.planned) { grid-template: "title" auto "about" auto "actions" auto "next" auto / minmax(0, 1fr); }
    .pictured:not(.planned) > .picture { display: none; }
  }
  @media (max-width: 760px) {
    .record-head:not(.pictured), .record-head:not(.pictured):has(> .next), .record-head.pictured, .record-head.pictured:not(.planned) { grid-template: "picture" auto "title" auto "about" auto "next" auto "actions" auto / minmax(0, 1fr); gap: 0; margin-bottom: 20px; }
    /* The whole picture in a low strip: its field simply goes on to both sides. */
    .picture { display: grid; justify-items: center; margin-bottom: 20px; }
    .planned > .picture { background: light-dark(#ececf0, #2e2e33); box-shadow: var(--contact); }
    .picture :global(.record-image.l) { width: auto; height: 192px; }
    .about { padding-top: 8px; }
    .next { padding-top: 20px; }
    .record-head > .page-heading-actions { width: 100%; padding-top: 16px; }
    /* Two side by side; whatever has no room in this row stands in the menu. */
    .record-head > .page-heading-actions > :global(*) { flex: 1 1 0; min-width: max-content; }
    /* With two others beside it the main action takes the first row alone. */
    .record-head > .page-heading-actions > :global(.primary) { order: -1; }
    .record-head > .page-heading-actions:has(> :global(:not(.beside, .primary) ~ :not(.beside, .primary))) > :global(.primary) { flex-basis: 100%; }
    .record-head > .page-heading-actions :global(.btn) { padding-inline: 11px; white-space: nowrap; }
  }
</style>
