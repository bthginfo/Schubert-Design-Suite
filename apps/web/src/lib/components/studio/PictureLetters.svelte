<script lang="ts">
  import { inscriptionPreviewDefaults } from '@schubert/contracts';
  import type { PictureText } from '@schubert/geometry';
  import { letteringBlock, loadPlanningFont } from './lettering-layout.ts';
  import './planning-fonts.css';
  /** The wording of an inscription in a plan picture: own font, height and line spacing, set exactly as in the plan. */
  let { text }: { text: PictureText } = $props();
  let ready = $state(false);
  $effect(() => { let active = true; ready = false; void loadPlanningFont(text.font ?? undefined).then(() => { if (active) ready = true; }).catch(() => { /* A plain serif still shows every letter. */ }); return () => { active = false; }; });
  const block = $derived({ ...text, rows: text.rows ?? [] }), layout = $derived.by(() => {
    const plain = letteringBlock(block), pen = ready ? document.createElement('canvas').getContext('2d') : null;
    return pen ? letteringBlock(block, (row, size) => { pen.font = `400 ${size}px "${plain.font.family}"`; return pen.measureText(row).width; }) : plain;
  });
</script>

<g transform="scale({layout.scale} 1)" fill={text.color ?? inscriptionPreviewDefaults.color} font-family={`"${layout.font.family}",serif`} font-size={layout.fontSize} font-weight="400" text-anchor={layout.anchor}>{#each layout.rows as row}<text x="0" y={-row.baseline}>{row.text}</text>{/each}</g>
