<script lang="ts" module>
  export type MenuItem={label:string;icon?:string;href?:string;onpick?:()=>void;/** Why it is not possible right now, or what it means. */note?:string;disabled?:boolean;danger?:boolean;/** Starts a new group. */apart?:boolean;/** Stands as its own button beside the menu wherever there is room. */narrow?:boolean};
</script>
<script lang="ts">
  import Icon from '../Icon.svelte';
  /** Everything that can also be done with a record. One button keeps it away from the one next step. */
  let {items,label='Weitere Schritte'}:{items:MenuItem[];label?:string}=$props();
  let open=$state(false),root=$state<HTMLElement>(),trigger=$state<HTMLButtonElement>();
  const uid=$props.id();
  function close(back=false){open=false;if(back)trigger?.focus();}
  function keys(event:KeyboardEvent){
    if(!open)return;
    if(event.key==='Escape'){event.stopPropagation();close(true);return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    const entries=[...root!.querySelectorAll<HTMLElement>('.entry:not(:disabled)')].filter(entry=>entry.getClientRects().length),at=entries.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();entries.at(event.key==='Home'?0:event.key==='End'?-1:(Math.max(at,event.key==='ArrowDown'?-1:0)+(event.key==='ArrowDown'?1:-1)+entries.length)%entries.length)?.focus();
  }
  function leave(event:FocusEvent){if(open&&event.relatedTarget&&!root?.contains(event.relatedTarget as Node))close();}
  function pick(item:MenuItem){close(true);item.onpick?.();}
</script>
<svelte:window onpointerdown={event=>{if(open&&!root?.contains(event.target as Node))close();}}/>
<!-- svelte-ignore a11y_no_static_element_interactions -- keys only steer the buttons inside -->
{#if items.length}<div class="more" class:open bind:this={root} onkeydown={keys} onfocusout={leave}>
  <button type="button" class="btn" bind:this={trigger} aria-expanded={open} aria-controls={uid} onclick={()=>open=!open}>{label}<Icon name="down" size={17}/></button>
  {#if open}<ul id={uid}>
    {#each items as item (item.label)}<li class:apart={item.apart} class:narrow={item.narrow}>
      {#if item.href}<a class="entry" href={item.href} onclick={()=>close()}>{item.label}</a>
      {:else}<button type="button" class="entry" class:danger={item.danger} disabled={item.disabled} onclick={()=>pick(item)}>{item.label}</button>{/if}
      {#if item.note}<p>{item.note}</p>{/if}
    </li>{/each}
  </ul>{/if}
</div>{/if}
<style>
  .more { position: relative; }
  .more > .btn :global(svg) { transition: transform var(--move-fast) var(--ease); }
  .open > .btn { background: color-mix(in srgb, var(--wash) 88%, var(--ink)); }
  .open > .btn :global(svg) { transform: rotate(180deg); }
  ul { position: absolute; z-index: 30; top: calc(100% + 6px); right: 0; width: max-content; min-width: 100%; max-width: min(340px, 86vw); margin: 0; padding: 7px; border-radius: var(--radius-panel); background: color-mix(in srgb, var(--surface-raised) 90%, transparent); -webkit-backdrop-filter: var(--glass-blur); backdrop-filter: var(--glass-blur); box-shadow: var(--overlay-shadow); list-style: none; }
  .apart { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
  .entry { display: block; width: 100%; min-height: 44px; padding: 10px 14px; border-radius: 15px; color: var(--ink); font-size: 1rem; font-weight: 500; line-height: 1.5; text-align: left; }
  .entry:disabled { color: var(--muted); cursor: default; }
  .entry.danger:not(:disabled) { color: var(--danger); }
  li p { padding: 0 14px 10px; color: var(--muted); font-size: var(--type-note); line-height: 1.45; }
  @media (min-width: 761px) { .narrow { display: none; } .narrow + .apart { margin-top: 0; padding-top: 0; border-top: 0; } }
  @media (hover: hover) { .entry:not(:disabled):hover { background: var(--accent-wash); } }
  @media (max-width: 760px) { .more > .btn { width: 100%; } ul { min-width: min(300px, 86vw); } }
</style>
