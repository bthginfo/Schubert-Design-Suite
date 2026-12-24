<script lang="ts">
  import type { DesignElement, DesignSnapshot } from '@schubert/contracts';
  import { objectFrame, projectPoint, type DesignView, type ViewShape } from '@schubert/geometry';
  import { objectColor, objectSymbol } from './object-symbols.ts';
  import type { StoneLook } from './plan-look.ts';
  /**
   * One outline of the plan as it lies on the bench. `d` is the exact path of the plan; everything added to it is
   * surface and light. Colours of the sheet are fixed on purpose: the plan looks the same in light and dark mode.
   */
  let { snapshot, element, shape, view, d, look = null, selected = false, pixelScale, joints = null }: {
    snapshot: DesignSnapshot; element?: DesignElement; shape: ViewShape; view: DesignView; d: string; look?: StoneLook | null; selected?: boolean; pixelScale: number; joints?: string | null;
  } = $props();
  const px = $derived(pixelScale), stone = $derived(!!look && shape.closed && !shape.secondary && !shape.erase && shape.kind !== 'wall');
  const symbols = $derived.by(() => {
    if (element?.kind !== 'catalog_object' || shape.secondary || !shape.closed || !(view === 'top' || view === 'front' && snapshot.kind === 'memorial')) return null;
    try {
      const frame = objectFrame(snapshot, element, view, p => { const q = projectPoint({ xMm: String(p[0]), yMm: String(p[1]), zMm: String(p[2]) }, view); return [Number(q.xMm), -Number(q.yMm)]; });
      return frame ? { frame, parts: objectSymbol(frame.shape, frame.w, frame.h, view) } : null;
    } catch { return null; }
  });
  const tones: Record<string, string> = { inner: 'rgb(20 24 22 / .12)', dark: '#26282a', metal: '#b9bdbd', light: '#fff4d6', glass: '#a9c6cd', line: 'none' };
  const line = $derived(selected ? '#24594a' : shape.demolition ? '#a4472f' : shape.kind === 'opening' ? '#55524b' : '#6d6b63');
  const dash = $derived(!shape.erase && (shape.secondary || shape.estimated || shape.demolition || shape.kind === 'clearance') ? `${px * 5} ${px * 4}` : undefined);
  const fill = $derived(shape.erase ? '#f3f0ea' : !shape.closed || shape.secondary || shape.kind === 'clearance' || shape.kind === 'machining' ? 'none' : shape.demolition ? 'rgb(164 71 47 / .07)' : shape.kind === 'wall' ? (view === 'top' ? '#514e47' : '#dedad2') : shape.kind === 'room' ? '#f3f0ea' : shape.kind === 'catalog_object' ? '#dcdad3' : '#dedbd2');
</script>

{#if stone && look}
  <path {d} fill="url(#look-{shape.elementId})" fill-rule="evenodd" stroke="#3b3a34" stroke-opacity={shape.kind === 'room' ? 0 : .62} stroke-width={px * 1.1} stroke-linejoin="round"/>
  {#if look.pale}<path {d} fill="#e8e8e6" fill-opacity={look.pale} fill-rule="evenodd" stroke="none" stroke-width={px * 1.1} pointer-events="none"/>{/if}
  {#if look.relief}<path class="relief" {d} fill="url(#relief-{shape.elementId})" fill-rule="evenodd" stroke="none" stroke-width={px * 1.1} opacity={.8 * look.relief.strength} pointer-events="none"/>{/if}
  {#if shape.kind !== 'room' && shape.kind !== 'surface'}<path {d} fill="url(#{look.glossy ? 'plan-gloss' : 'plan-matt'})" fill-rule="evenodd" stroke="url(#plan-edge)" stroke-width={px * 1.4} pointer-events="none"/>{/if}
{:else if symbols}
  <path {d} fill="transparent" stroke="none" stroke-width={px * 1.1}/>
  <g transform="matrix({symbols.frame.at.join(' ')})" pointer-events="none">{#each symbols.parts as part}<path d={part.d} fill={part.tone === 'body' ? objectColor(symbols.frame.shape, symbols.frame.color) : tones[part.tone]} stroke="#3b3a34" stroke-opacity=".6" stroke-width={px * 1.05}/>{/each}</g>
{:else}
  <path {d} fill={fill} fill-rule="evenodd" stroke={shape.erase ? '#f3f0ea' : shape.kind === 'wall' && view === 'top' && !shape.secondary && !shape.demolition ? '#514e47' : shape.kind === 'room' ? 'none' : line} stroke-width={px * (shape.erase ? 2 : selected || shape.kind === 'opening' ? 1.8 : 1.15)} stroke-dasharray={dash} stroke-linejoin="round"/>
{/if}
{#if joints}<path class="tile-joints" d={joints} fill="none" stroke="#4a4a44" stroke-opacity=".55" stroke-width={px * 1.05} pointer-events="none"/>{/if}
{#if selected && !shape.secondary && !shape.erase}
  <path class="halo" {d} fill="none" stroke="#fff" stroke-width={px * 5} stroke-opacity=".85" stroke-linejoin="round" pointer-events="none"/>
  <path class="chosen" {d} fill="none" stroke="#24594a" stroke-width={px * 2.2} stroke-linejoin="round" stroke-dasharray={dash} pointer-events="none"/>
{/if}

<style>
  .relief { mix-blend-mode: hard-light; }
</style>
