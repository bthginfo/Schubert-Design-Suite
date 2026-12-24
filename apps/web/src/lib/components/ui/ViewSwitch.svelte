<script lang="ts" generics="T extends string">
  import Icon from '../Icon.svelte';
  /** Different looks of the same content. The chosen one lies raised in its tray. */
  let {label,value,options,onchange}:{label:string;value:T;options:{value:T;name:string;icon:string}[];onchange:(value:T)=>void}=$props();
</script>
<div class="view-switch" role="group" aria-label={label}>
  {#each options as option (option.value)}<button type="button" aria-pressed={value===option.value} title={option.name} onclick={()=>{if(value!==option.value)onchange(option.value);}}><Icon name={option.icon} size={18}/><span class="name">{option.name}</span></button>{/each}
</div>
<style>
  .view-switch { display: inline-flex; flex: none; gap: 2px; padding: 3px; border-radius: calc(var(--radius-control) + 2px); background: var(--well); box-shadow: var(--pressed); }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 42px; min-height: 38px; padding: 0 11px; border-radius: var(--radius-control); color: var(--muted); font-weight: 500; transition: background var(--move-fast) var(--ease), color var(--move-fast) var(--ease); }
  button[aria-pressed=true] { background: var(--surface-raised); color: var(--ink); font-weight: 600; box-shadow: var(--bevel), var(--contact); }
  @media (hover: hover) { button[aria-pressed=false]:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 6%, transparent); } }
  @media (max-width: 1240px) { .name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }
  @media (max-width: 760px), (pointer: coarse) { button { min-width: 46px; min-height: 44px; } }
</style>
