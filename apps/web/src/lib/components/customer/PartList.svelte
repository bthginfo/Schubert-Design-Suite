<script lang="ts">
  import type {PlanPart} from '#lib/client/customer-view.ts';
  import type {SlabPhoto} from '#lib/studio3d/stone-library.ts';
  import StoneSwatch from '../StoneSwatch.svelte';
  /** Each stone of the plan with a piece of it, its finish and, where agreed, its size. */
  let {parts, slabPhoto = () => null}: {parts: PlanPart[]; slabPhoto?: (material: any) => SlabPhoto | null} = $props();
  const isPhoto = (part: PlanPart) => !!slabPhoto(part.material);
</script>

<ul>{#each parts as part (part.id)}<li>
  <span class="piece"><StoneSwatch material={part.material} finish={part.surface} photo={slabPhoto(part.material)?.url ?? null}/></span>
  <div><strong>{part.count > 1 ? `${part.count} × ${part.label}` : part.label}</strong><span>{[part.stone, part.finish].filter(Boolean).join(', ')}</span>{#if part.size}<span class="size">{part.size}</span>{/if}</div>
</li>{/each}</ul>
<p>{parts.some(isPhoto) ? 'Wo ein Foto der Platte hinterlegt ist, sehen Sie genau diese Platte. Alles andere zeigt die Steinsorte.' : 'Die Muster zeigen die Steinsorte. Farbe und Maserung sind bei jedem Stein anders.'}</p>

<style>
  ul { display: grid; gap: 16px; margin: 0; padding: 0; list-style: none; }
  li { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: 16px; }
  .piece { height: 68px; border-radius: 3px; box-shadow: var(--contact); }
  div { display: grid; gap: 1px; min-width: 0; overflow-wrap: anywhere; } strong { font-weight: 600; } div span { color: var(--muted); } .size { font-variant-numeric: tabular-nums; }
  p { margin-top: 14px; color: var(--muted); }
</style>
