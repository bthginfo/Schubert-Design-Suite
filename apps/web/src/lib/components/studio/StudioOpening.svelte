<script lang="ts">
  import {recordName} from '#lib/client/api.ts';
  import type {AppData} from '#lib/client/types.ts';
  import PlanImage from '../PlanImage.svelte';
  /** What stands on the page while the drawing tools arrive: the plan itself on its sheet, at the place of the drawing. */
  let {data,problem=''}:{data:AppData;problem?:string}=$props();
  const card=$derived(data.detail?data.pictures?.[data.detail.id]??null:null);
</script>

{#if data.detail}
  <div class="opening">
    <header><h1>{recordName(data.detail)}</h1><p role="status">{problem||'Die Zeichnung wird geöffnet.'}</p></header>
    <div class="bench"><div class="sheet" data-morph={`/studio/${data.detail.id}`}>{#if card}<PlanImage {card} size="l"/>{/if}</div></div>
  </div>
{:else}<div class="opening"><header><h1>Planungsstudio</h1><p role="status">{problem||'Ihre Planungen werden geladen.'}</p></header></div>{/if}

<style>
  .opening { display: grid; grid-template-rows: auto 1fr; gap: 14px; height: calc(100dvh - var(--topbar, 64px) - 40px); min-height: 320px; }
  header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 18px; }
  h1 { font-size: var(--type-card); overflow-wrap: anywhere; }
  .bench { display: grid; place-items: center; min-height: 0; container-type: size; }
  .sheet { width: min(100cqw, 100cqh * 4 / 3, 1100px); aspect-ratio: 4 / 3; overflow: hidden; border-radius: 3px; background: #fcfbf9; box-shadow: var(--bevel), var(--cast); color-scheme: light; }
  .sheet :global(.plan-image) { height: 100%; border-radius: 0; background: none; }
</style>
