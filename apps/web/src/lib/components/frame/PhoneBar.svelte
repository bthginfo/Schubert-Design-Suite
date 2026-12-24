<script lang="ts">
  import type {Destination} from '#lib/client/navigation.ts';
  import Icon from '../Icon.svelte';
  /** Four targets for the thumb: the working day, the role's two or three areas, and the whole slab under „Mehr“. */
  let {targets,path,home,open,onmore}:{targets:Destination[];path:string;home:boolean;open:boolean;onmore:(trigger:HTMLButtonElement)=>void}=$props();
  const here=(href:string)=>!open&&(path===href||path.startsWith(href+'/'));
</script>
<nav class="mobile-nav" aria-label="Mobile Hauptnavigation">
  <a href="/" class:active={home&&!open} aria-current={home?'page':undefined}><Icon name="home" size={22}/>Heute</a>
  {#each targets as target (target.href)}<a href={target.href} class:active={here(target.href)} aria-current={here(target.href)?'page':undefined}><Icon name={target.icon} size={22}/>{target.label}</a>{/each}
  <button type="button" class:active={open} aria-expanded={open} aria-controls="workspace-sidebar" onclick={event=>onmore(event.currentTarget)}><Icon name={open?'close':'menu'} size={22}/>Mehr</button>
</nav>
