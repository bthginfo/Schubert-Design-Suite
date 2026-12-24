<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { lengthLabel, localPlanCard, type PlanCard } from '@schubert/geometry';
  import type { DesignSnapshot } from '@schubert/contracts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  import ViewSwitch from '../ui/ViewSwitch.svelte';
  import ComparisonDetails from './ComparisonDetails.svelte';
  import { presentedStones } from './presentation.ts';
  import { outerMeasure, sharedSections, variantDifferences, variantFigures, type OuterMeasure, type Section } from './variant-compare.ts';
  /**
   * Two variants on one bench: the same scale, the same ground, the same light. Below them stands in sentences what
   * changes with the other one. Nothing is changed here; taking a variant opens it.
   */
  let { current, currentName, currentNote = '', variants, otherId = $bindable(''), readOther, materials, products = [], fonts = [], finishes = [], approvals = [], unit, canCreate, newName = $bindable(''), busy = false, ontake, oncreate, onselect, onclose }: {
    current: DesignSnapshot; currentName: string; /** Said when an earlier state is on the bench. */ currentNote?: string; variants: { id: string; name: string }[]; otherId?: string; readOther: (id: string) => DesignSnapshot | null;
    materials: any[]; products?: any[]; fonts?: any[]; finishes?: any[]; approvals?: any[]; unit: 'mm' | 'cm' | 'm'; canCreate: boolean; newName?: string; busy?: boolean;
    ontake: (id: string) => void; oncreate: () => void; onselect: (id: string) => void; onclose: () => void;
  } = $props();
  let dialog: HTMLDialogElement, stage = $state({ width: 0, height: 0 }), mode = $state<'beside' | 'over'>('beside'), split = $state(50), limit = $state(24);
  const narrow = new MediaQuery('(max-width: 760px)');
  $effect(() => { if (variants.length && !variants.some(variant => variant.id === otherId)) otherId = variants[0]!.id; });
  const chosen = $derived(variants.find(variant => variant.id === otherId)), other = $derived(otherId ? readOther(otherId) : null);
  const picture = (snapshot: DesignSnapshot | null) => { if (!snapshot) return null; try { return localPlanCard(snapshot, materials, { joints: 60, text: true }); } catch { return null; } };
  const cards = $derived([picture(current), picture(other)] as const), small = $derived(variants.length > 1 ? new Map(variants.map(variant => [variant.id, picture(readOther(variant.id))])) : new Map());
  const paneWidth = $derived(mode === 'beside' ? stage.width / 2 : stage.width), margin = $derived(narrow.current ? { side: 32, top: 14, bottom: 40 } : { side: 76, top: 26, bottom: 58 });
  const sections = $derived(stage.width && stage.height ? cards[0] && cards[1] ? sharedSections([cards[0], cards[1]], paneWidth, stage.height, margin) : cards[0] ? sharedSections([cards[0], cards[0]], paneWidth, stage.height, margin) : null : null);
  const names = $derived.by(() => { const find = (list: any[], id: string) => list.find(item => (item.product_variant_version_id ?? item.version_id ?? item.id) === id || item.id === id), read = (list: any[]) => (id: string) => { const item = find(list, id); return item ? String(item.name ?? item.title ?? '').replace(/\s*·\s*Katalogreferenz$/, '') || null : null; }; return { stone: read(materials), product: read(products), font: read(fonts) }; });
  const differences = $derived.by(() => { if (!other) return []; try { return variantDifferences(current, other, names, unit); } catch { return []; } }), figures = $derived.by(() => { if (!other) return null; try { return variantFigures(current, other, materials); } catch { return null; } });
  const count = $derived(differences.reduce((sum, part) => sum + part.rows.length, 0));
  const stoneWords = (snapshot: DesignSnapshot | null) => { if (!snapshot) return ''; const stones = presentedStones(snapshot, materials); return stones.length ? stones.map(stone => [stone.name, stone.finishName.toLowerCase()].filter(Boolean).join(', ')).join(' und ') : 'Stein noch offen'; };
  const measures = $derived([outerMeasure(current), other ? outerMeasure(other) : null]);
  const library = $derived([...products, ...materials, ...fonts, ...finishes]);
  function show(next: 'beside' | 'over') { mode = next; if (next === 'over') split = 50; }
  onMount(() => { dialog.showModal(); void tick().then(() => (dialog.querySelector<HTMLElement>('[data-first]') ?? dialog).focus({ preventScroll: true })); });
</script>

{#snippet lines(measure: OuterMeasure | null, section: Section, pane: number, reach: PlanCard['box'])}{#if measure && pane}{@const px = section.w / pane}{@const below = Math.max(measure.y1, reach[1] + reach[3]) + (narrow.current ? 13 : 20) * px}{@const rise = measure.rise}{@const beside = (rise.x > measure.x0 + 1 ? rise.x : Math.min(measure.x0, reach[0])) - (narrow.current ? 11 : 20) * px}
  <svg class="lines" viewBox="{section.x} {section.y} {section.w} {section.h}" aria-hidden="true">
    <path d="M{measure.x0} {below}H{measure.x1}M{measure.x0} {below - 5 * px}v{10 * px}M{measure.x1} {below - 5 * px}v{10 * px}M{beside} {rise.y0}V{rise.y1}M{beside - 5 * px} {rise.y0}h{10 * px}M{beside - 5 * px} {rise.y1}h{10 * px}" stroke-width={1.25 * px}/>
    <text x={(measure.x0 + measure.x1) / 2} y={below + (narrow.current ? 18 : 23) * px} font-size={(narrow.current ? 15 : 17) * px} text-anchor="middle">{lengthLabel(String(Math.round(measure.width * 10) / 10), unit)}{narrow.current ? '' : ' ' + unit}</text>
    <text transform="translate({beside - (narrow.current ? 7 : 10) * px} {(rise.y0 + rise.y1) / 2}) rotate(-90)" font-size={(narrow.current ? 15 : 17) * px} text-anchor="middle">{lengthLabel(String(Math.round(measure.height * 10) / 10), unit)}{narrow.current ? '' : ' ' + unit}</text>
  </svg>{/if}{/snippet}

<dialog class="variant-compare" tabindex="-1" bind:this={dialog!} aria-labelledby="variant-compare-title" onclose={onclose}>
  <header>
    <h2 id="variant-compare-title">Varianten vergleichen</h2>
    {#if other}<ViewSwitch label="Darstellung" value={mode} options={[{ value: 'beside', name: 'Nebeneinander', icon: 'beside' }, { value: 'over', name: 'Übereinander', icon: 'over' }]} onchange={show}/>{/if}
    <button type="button" class="leave" onclick={() => dialog.close()}><span>Schließen</span><Icon name="close" size={22}/></button>
  </header>
  <div class="scroll">
    {#if variants.length > 1}<div class="choices" role="group" aria-label="Womit vergleichen?">{#each variants as variant (variant.id)}<button type="button" aria-pressed={variant.id === otherId} onclick={() => otherId = variant.id}><PlanImage card={small.get(variant.id) ?? null} kind={current.kind}/><span>{variant.name}</span></button>{/each}</div>{/if}
    <div class="bench" class:single={!variants.length} class:over={mode === 'over' && !!other} bind:clientWidth={stage.width} bind:clientHeight={stage.height}>
      {#if sections && cards[0]}
        <div class="pane" role="img" aria-label={`${currentName}: ${stoneWords(current)}`}><PlanImage card={cards[0]} size="l" section={sections[0]}/>{#if mode === 'beside'}{@render lines(measures[0] ?? null, sections[0], paneWidth, cards[0].box)}{/if}</div>
        {#if cards[1]}<div class="pane next" role="img" aria-label={`${chosen?.name}: ${stoneWords(other)}`} style:clip-path={mode === 'over' ? `inset(0 0 0 ${split}%)` : undefined}><PlanImage card={cards[1]} size="l" section={sections[1]}/>{#if mode === 'beside'}{@render lines(measures[1] ?? null, sections[1], paneWidth, cards[1].box)}{/if}</div>
        {:else}<div class="pane empty-place">{#if !variants.length}<h3>Noch keine zweite Variante</h3><p>Eine Variante ist eine Kopie dieser Planung. Ändern Sie dort Maß oder Stein, das Original bleibt, wie es ist.</p>{#if canCreate}<form onsubmit={event => { event.preventDefault(); oncreate(); }}><label class="field">Name<input class="field-control" data-first bind:value={newName} maxlength="150" autocomplete="off"/></label><button type="submit" class="btn primary" disabled={busy}>Zweite Variante anlegen</button></form>{:else}<p>Zum Anlegen fehlt Ihnen die Berechtigung zum Planen.</p>{/if}{:else}<h3>Bild noch nicht geladen</h3><p>Öffnen Sie die Variante, um sie anzusehen.</p>{/if}</div>{/if}
        {#if mode === 'over' && cards[1]}<span class="corner left">{currentName}</span><span class="corner right">{chosen?.name}</span><div class="wipe" style:left="{split}%" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 7-5 5 5 5M15 7l5 5-5 5"/></svg></div><input class="wiper" type="range" min="0" max="100" step="1" bind:value={split} aria-label="Zwischen den Varianten schieben" aria-valuetext={`${split} Prozent ${currentName}`}/>{/if}
      {/if}
    </div>
    <div class="captions">
      <div class="caption"><div><h3>{currentName}</h3><p>{stoneWords(current)}</p></div><span class="opened">{currentNote || 'Gerade geöffnet'}</span></div>
      {#if chosen}<div class="caption"><div><h3>{chosen.name}</h3><p>{other ? stoneWords(other) : 'Stand noch nicht geladen'}</p></div><button type="button" class="btn primary" data-first disabled={busy} onclick={() => ontake(chosen.id)}>Diese Variante nehmen</button></div>{/if}
    </div>
    {#if other && chosen}
      <div class="findings">
        <section aria-labelledby="variant-differences"><h3 id="variant-differences">{count ? `Das ist bei „${chosen.name}“ anders` : 'Beide Varianten sind gleich'}</h3>
          {#if count}<ul>{#each differences.slice(0, limit) as part (part.id)}<li><div class="part">{#if part.here}<button type="button" title="Im Plan zeigen" onclick={() => { dialog.close(); onselect(part.id); }}>{part.part}</button>{:else}<strong>{part.part}</strong>{/if}</div><div class="rows">{#each part.rows as row}<p><span>{row.text}</span>{#if row.values}<small>{row.values}</small>{/if}</p>{/each}</div></li>{/each}</ul>{#if differences.length > limit}<button type="button" class="btn small" onclick={() => limit += 50}>Weitere {differences.length - limit} Bauteile zeigen</button>{/if}
          {:else}<p class="quiet-note">Maße, Stein, Produkte und Wortlaut stimmen überein. Öffnen Sie eine der beiden und ändern Sie etwas, dann steht der Unterschied hier.</p>{/if}
        </section>
        <section aria-labelledby="variant-figures"><h3 id="variant-figures">In Zahlen</h3>
          {#if figures?.changed.length}<ul>{#each figures.changed as figure (figure.name)}<li><div class="part"><strong>{figure.name}</strong></div><div class="rows"><p><span>{figure.text}</span><small>{figure.values}</small></p></div></li>{/each}</ul>{/if}
          {#if figures?.same.length}<p class="quiet-note">Gleich geblieben: {figures.same.join(', ')}.</p>{/if}
          <p class="quiet-note">Preise vergleichen Sie im Angebot. Fehlt dort ein Preis, wird keiner geschätzt.</p>
        </section>
      </div>
      <details class="deeper"><summary>Genauer ansehen<small>Maßstäbliche Zeichnungen, Zustimmungen, Material</small></summary><ComparisonDetails {current} {other} {currentName} otherName={chosen.name} {approvals} {library} changed={differences.map(part => part.id)}/></details>
    {/if}
  </div>
</dialog>

<style>
  .variant-compare { position: fixed; inset: 0; display: none; flex-direction: column; box-sizing: border-box; width: 100vw; max-width: none; height: 100dvh; max-height: none; margin: 0; padding: 0; border: 0; background: var(--paper); color: var(--ink); overflow: hidden; }
  .variant-compare[open] { display: flex; animation: compare-in var(--move) var(--ease); } .variant-compare:focus { outline: none; }
  @keyframes compare-in { from { opacity: 0; } }
  header { display: flex; flex: none; align-items: center; gap: 12px 24px; min-height: 64px; padding: max(8px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) 8px max(28px, env(safe-area-inset-left)); }
  header h2 { flex: 1; min-width: 0; margin: 0; font: 620 var(--type-section)/1.25 var(--font-display); font-stretch: 108%; }
  .leave { min-height: 44px; padding: 8px 16px; border-radius: var(--radius-control); font-size: 1rem; font-weight: 600; } .leave :global(svg) { display: none; } @media (hover: hover) { .leave:hover { background: var(--wash); } }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: max(40px, env(safe-area-inset-bottom)); }
  .choices { display: flex; flex-wrap: wrap; gap: 8px; padding: 2px 28px 14px; } .choices button { display: flex; align-items: center; gap: 12px; max-width: 280px; min-height: 60px; padding: 6px 16px 6px 6px; border-radius: var(--radius-control); font-size: 1rem; font-weight: 500; line-height: 1.3; text-align: left; } .choices :global(.plan-image) { width: 64px; }
  .choices span { overflow-wrap: anywhere; } .choices button[aria-pressed=true] { background: var(--well); box-shadow: var(--pressed); font-weight: 600; } @media (hover: hover) { .choices button:hover:not([aria-pressed=true]) { background: var(--wash); } }
  /* One bench for both: only the plan keeps the light of the drawing table, whatever the rest of the suite wears. */
  .bench { position: relative; display: grid; grid-template-columns: 1fr 1fr; height: clamp(250px, calc(100dvh - 390px), 620px); overflow: hidden; background: radial-gradient(120% 90% at 22% 0%, #f1efeb, #eceae6 45%, #e6e3dd); color: #1d1f1e; color-scheme: light; --ink: #1d1f1e; --muted: #575b58; --surface-raised: #fff; --paper: #fbfaf8; --input-surface: #fff; --field-edge: #8c908c; --forest: #24594a; --forest-dark: #1b463a; --on-accent: #fff; }
  .bench.single { height: clamp(300px, calc(100dvh - 160px), 720px); } .bench.over { grid-template-columns: 1fr; } .bench.over .pane { grid-area: 1 / 1; }
  .pane { position: relative; min-width: 0; min-height: 0; } .bench.over .next { background: radial-gradient(120% 90% at 22% 0%, #f1efeb, #eceae6 45%, #e6e3dd); }
  .lines { position: absolute; inset: 0; width: 100%; height: 100%; } .lines path { fill: none; stroke: #575b58; } .lines text { fill: #1d1f1e; font-family: var(--font-body, inherit); font-weight: 600; font-variant-numeric: tabular-nums; }
  .corner { position: absolute; top: 14px; max-width: 42%; padding: 6px 12px; border-radius: 4px; background: #fbfaf8; box-shadow: var(--bevel), var(--contact); font-size: 1rem; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; pointer-events: none; } .corner.left { left: 24px; } .corner.right { right: 24px; }
  .wipe { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: #24594a; pointer-events: none; } .wipe svg { position: absolute; top: 50%; left: 50%; box-sizing: border-box; width: 48px; height: 48px; padding: 12px; border-radius: 50%; translate: -50% -50%; fill: none; stroke: #24594a; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; background: #fff; box-shadow: var(--bevel), var(--cast); }
  .wiper { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y; } .bench:has(.wiper:focus-visible) .wipe svg { outline: 3px solid #24594a; outline-offset: 3px; }
  .empty-place { display: grid; align-content: center; justify-items: start; gap: 10px; padding: 20px clamp(20px, 5vw, 80px); } .empty-place h3 { margin: 0; font: 620 var(--type-list)/1.2 var(--font-display); } .empty-place p { max-width: 42ch; margin: 0; color: #3f4340; font-size: 1rem; line-height: 1.5; } .empty-place form { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-top: 8px; } .empty-place label { display: grid; gap: 6px; font-weight: 600; } .empty-place .btn { min-height: 48px; }
  .captions { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 1px solid var(--line); } .caption { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; min-width: 0; padding: 16px 28px 18px; } .caption > div { flex: 1 1 200px; min-width: 0; }
  .caption h3 { margin: 0; font: 600 var(--type-section)/1.25 var(--font-display); overflow-wrap: anywhere; } .caption p { margin: 2px 0 0; color: var(--muted); font-size: 1rem; line-height: 1.4; } .opened { color: var(--muted); font-size: 1rem; }
  .findings { display: grid; grid-template-columns: 1fr 1fr; padding: 24px 0 12px; } .findings section { min-width: 0; padding: 0 28px; } .findings h3 { margin: 0 0 8px; font: 620 var(--type-section)/1.3 var(--font-display); overflow-wrap: anywhere; }
  ul { margin: 0; padding: 0; list-style: none; } li { display: grid; grid-template-columns: minmax(110px, 26%) minmax(0, 1fr); gap: 4px 20px; padding: 13px 0; border-top: 1px solid var(--line-soft); } li:first-child { border-top: 0; }
  .part button, .part strong { font-size: 1rem; font-weight: 600; line-height: 1.5; text-align: left; overflow-wrap: anywhere; } .part button { min-height: 32px; margin: -4px -6px; padding: 4px 6px; border-radius: 4px; color: var(--forest); } @media (hover: hover) { .part button:hover { background: var(--wash); } }
  .rows { display: grid; gap: 6px; } .rows p { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 20px; margin: 0; font-size: 1.0625rem; line-height: 1.45; } .rows span { min-width: 0; overflow-wrap: anywhere; } .rows small { flex: none; margin-left: auto; color: var(--muted); font-size: 1rem; font-variant-numeric: tabular-nums; text-align: right; }
  .quiet-note { margin: 12px 0 0; color: var(--muted); font-size: 1rem; line-height: 1.5; }
  .deeper { margin: 16px 28px 0; } .deeper > summary { min-height: 56px; border-top: 1px solid var(--line); font-size: 1.0625rem; font-weight: 600; cursor: pointer; } .deeper summary small { margin-left: 14px; color: var(--muted); font-size: 1rem; font-weight: 400; }
  .variant-compare :is(button, summary):focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (max-width: 900px) { .findings { grid-template-columns: minmax(0, 1fr); gap: 28px; } }
  @media (max-width: 760px) {
    header { gap: 6px; min-height: 60px; padding-inline: 16px 6px; } header h2 { font-size: 1.1875rem; white-space: nowrap; } .leave { display: grid; place-items: center; width: 48px; min-height: 48px; padding: 0; } .leave span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .leave :global(svg) { display: block; } .choices { padding-inline: 16px; }
    .bench { height: 240px; } .bench.over { height: clamp(260px, 44dvh, 460px); } .corner { top: 10px; padding: 4px 9px; } .corner.left { left: 12px; } .corner.right { right: 12px; }
    .caption { flex-direction: column; align-items: stretch; justify-content: space-between; padding: 12px 12px 14px 16px; } .caption > div { flex: 0 1 auto; } .caption + .caption { padding: 12px 16px 14px 12px; } .caption h3 { font-size: 1.0625rem; } .caption .btn { width: 100%; padding-inline: 8px; line-height: 1.25; } .opened { display: grid; align-items: center; min-height: 48px; }
    .findings { padding: 20px 0 8px; } .findings section { padding: 0 16px; } li { grid-template-columns: minmax(0, 1fr); gap: 2px; } .deeper { margin-inline: 16px; } .deeper summary small { display: none; }
    .bench.single { grid-template-columns: 1fr; height: auto; } .bench.single .pane:first-child { height: 0; min-height: 240px; } .empty-place { padding: 4px 20px 24px; } .empty-place form, .empty-place form :is(label, .btn) { width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) { .variant-compare[open] { animation: none; } }
</style>
