<script lang="ts">
  import {recordName} from '#lib/client/api.ts';
  import type {AppData} from '#lib/client/types.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  import './frame.css';
  /** What stands on the page while the drawing tools arrive: the plan itself on its sheet, at the place of the drawing. */
  let {data,problem=''}:{data:AppData;problem?:string}=$props();
  const card=$derived(data.detail?data.pictures?.[data.detail.id]??null:null);
</script>

{#if data.detail}
  <div class="opening studio-frame">
    <header><a href="/studio" aria-label="Alle Planungen"><Icon name="back" size={20}/></a><div><h1>{recordName(data.detail)}</h1><p role="status">{problem||'Die Zeichnung wird geöffnet.'}</p></div></header>
    <div class="bench"><div class="sheet" data-morph={`/studio/${data.detail.id}`}>{#if card}<PlanImage {card} size="l"/>{/if}</div></div>
  </div>
{:else}<div class="opening"><header><div><h1>Planungsstudio</h1><p role="status">{problem||'Ihre Planungen werden geladen.'}</p></div></header></div>{/if}

<style>
  .opening { display: grid; grid-template-rows: auto 1fr; box-sizing: border-box; height: 100dvh; min-height: 320px; }
  /* The same line as in the open studio, so nothing jumps when the tools arrive. */
  header { display: flex; align-items: center; gap: 4px; min-height: var(--topbar, 64px); padding: 0 16px 0 12px; }
  header a { display: grid; place-items: center; flex: none; width: 44px; height: 44px; color: var(--muted); }
  h1 { overflow: hidden; font-size: 1rem; font-weight: 620; font-stretch: 104%; line-height: 1.2; letter-spacing: -.004em; text-overflow: ellipsis; white-space: nowrap; }
  header p { color: var(--muted); font-size: var(--type-note); line-height: 20px; }
  .bench { display: grid; place-items: center; min-height: 0; margin: 8px 24px 84px; container-type: size; }
  .sheet { width: min(100cqw, 100cqh * 4 / 3, 1100px); aspect-ratio: 4 / 3; overflow: hidden; border-radius: 3px; background: #fcfbf9; box-shadow: var(--bevel), var(--cast); color-scheme: light; }
  .sheet :global(.plan-image) { height: 100%; border-radius: 0; background: none; }
</style>
