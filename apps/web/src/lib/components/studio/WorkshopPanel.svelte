<script lang="ts">
  import type { DesignSnapshot } from '@schubert/contracts';
  import { workshopList, type BomSnapshot, type WorkshopRow } from '@schubert/geometry';
  import Icon from '../Icon.svelte';
  /** One list for the workshop: what is cut from which stone, how big, how heavy. Two tables with the same parts used to stand here. */
  let { snapshot, materials = [], bom, busy = false, onselect, onexport }: { snapshot: DesignSnapshot; materials?: any[]; bom: BomSnapshot | null; busy?: boolean; onselect: (id: string) => void; onexport: (kind: 'cutlist' | 'dxf' | 'bom') => void } = $props();
  const work = $derived(workshopList(snapshot, Object.fromEntries(materials.map(item => [item.version_id ?? item.id, item]))));
  const number = (value: string | null, digits = 1) => value === null ? 'offen' : /^-?[\d.]+$/.test(value) ? Number(value).toLocaleString('de-DE', { maximumFractionDigits: digits }) : value;
  const plain = (label: string) => label.replace(/ · [\d.,]+ × .*$/, '');
  const rooms = $derived(new Set(snapshot.elements.filter(element => element.kind === 'room').map(element => element.id)));
  /** Every line of the parts list, with what the workshop knows about the same part. */
  const rows = $derived.by(() => {
    const waiting = [...work.rows], take = (id: string): WorkshopRow | null => { const index = waiting.findIndex(row => row.elementId === id); return index < 0 ? null : waiting.splice(index, 1)[0]!; };
    const lines = (bom?.lines ?? []).map(line => ({ id: line.id, elementId: line.elementId, name: plain(line.label), line, row: take(line.elementId) }));
    return [...lines, ...waiting.map(row => ({ id: 'work:' + row.position, elementId: row.elementId, name: plain(row.label), line: null, row }))];
  });
  const stones = $derived(work.rows.length);
</script>

<section class="bom-panel">
  {#if rows.length}
    {#if stones}<p class="sum">{#if work.withoutWeight < stones}<strong>{number(work.weightKg, 0)} kg</strong><span>{stones === 1 ? 'Gewicht des Steins' : `Gewicht zusammen${work.heaviestKg ? `, schwerstes Teil ${number(work.heaviestKg, 0)} kg` : ''}`}{work.withoutWeight ? `. ${work.withoutWeight === 1 ? 'Ein Teil zählt' : `${work.withoutWeight} Teile zählen`} noch nicht mit, weil Stein oder Stärke fehlt.` : ''}</span>{:else}<strong>Gewicht noch offen</strong><span>Es steht hier, sobald Stein und Stärke feststehen.</span>{/if}</p>{/if}
    <table><thead class="sr-only"><tr><th>Bauteil</th><th>Menge, Fläche, Kante und Gewicht</th></tr></thead><tbody>{#each rows as { id, elementId, name, line, row } (id)}<tr>
      <td><button type="button" onclick={() => onselect(elementId)}>{name}</button>
        {#if row}<span>{number(row.lengthMm)} × {number(row.widthMm)} × {number(row.thicknessMm)} mm</span><span>{[row.material ?? 'Stein noch offen', ...row.finishes].join(', ')}</span>{#if row.roughMm}<span>Rohmaß {row.roughMm} mm</span>{/if}{#each row.edges as edge}<span>Kante {edge.text}</span>{/each}{#each row.machining as item}<span>{item}</span>{/each}{#each row.notes as note}<small>{note}</small>{/each}
        {:else if line}{#if line.inscription?.exactText}<span>„{line.inscription.exactText.replace(/\s*\n\s*/g, ' / ')}“</span>{:else if line.category !== name || rooms.has(line.elementId)}<span>{line.category}{rooms.has(line.elementId) ? ', nach Wandachsen' : ''}</span>{/if}{#if line.thicknessMm !== null}<span>{number(line.thicknessMm)} mm stark</span>{/if}{/if}</td>
      <td>{#if line}<span>{number(line.quantity, 2)} {line.inscription && Number(line.quantity) > 1 ? 'Zeichen' : line.unit}</span>{:else if row}<span>{row.pieces} Stk</span>{/if}{#if row && row.pieces > 1 && line}<span>{row.pieces} Platten</span>{/if}{#if line?.netAreaM2 && line.unit !== 'm²'}<span>{number(line.netAreaM2, 2)} m²</span>{:else if row && !line}<span>{number(row.areaM2, 2)} m²</span>{/if}{#if line?.edgeLengthM && Number(line.edgeLengthM) > 0}<span>{number(line.edgeLengthM, 2)} m Kante</span>{/if}{#if row}<span>{row.weightKg === null ? 'Gewicht offen' : `${number(row.weightKg)} kg`}</span>{/if}</td>
    </tr>{/each}</tbody></table>
    <div class="files"><h3>Für die Werkstatt herunterladen</h3>{#each [['cutlist', 'Für Excel (CSV)', 'Maße, Kanten und Gewichte'], ['dxf', 'Bauteile 1:1 (DXF)', 'Umrisse und Ausschnitte für Säge und CAD'], ['bom', 'Alle Daten (JSON)', 'Für andere Programme']] as const as [kind, name, hint] (kind)}<button type="button" disabled={busy} onclick={() => onexport(kind)}><Icon name="download" size={19}/><span>{name}<small>{hint}</small></span></button>{/each}</div>
    <p class="note">{snapshot.kind === 'room_plan' ? 'Raumflächen zählen bis zur Wandmitte. Für die Belagsmenge eine eigene Belagsfläche anlegen. ' : ''}Verschnitt ist nicht eingerechnet. {work.estimatedDensity ? 'Ohne Datenblatt gilt die übliche Rohdichte der Gesteinsart. ' : ''}{bom?.totals.unresolvedVolumeCount ? `Bei ${bom.totals.unresolvedVolumeCount === 1 ? 'einem Bauteil' : `${bom.totals.unresolvedVolumeCount} Bauteilen`} ist das Volumen noch offen. ` : ''}Gewicht vor Transport und Montage prüfen.</p>
  {:else}<div class="none"><h3>Noch nichts zu fertigen</h3><p>Sobald ein Stein oder ein Belag im Plan liegt, stehen hier Maße, Kanten und Gewicht.</p></div>{/if}
</section>

<style>
  .bom-panel { display: grid; gap: 18px; min-width: 0; font-size: 1rem; line-height: 1.45; } p { margin: 0; }
  .sum { display: grid; gap: 2px; color: var(--muted); } .sum strong { color: var(--ink); font: 620 var(--type-section)/1.25 var(--font-display); font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; } td { padding: 13px 0; border-top: 1px solid var(--line-soft); vertical-align: top; } td:first-child { padding-right: 14px; overflow-wrap: anywhere; } td:last-child { width: 1%; color: var(--ink); text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; } td span, td small { display: block; } td:first-child :is(span, small) { color: var(--muted); } td small { margin-top: 2px; font-size: var(--type-note); } td span { font-variant-numeric: tabular-nums; }
  td button { min-height: 32px; margin: -4px -6px 0; padding: 4px 6px; border-radius: 4px; color: var(--ink); font-size: 1.0625rem; font-weight: 600; line-height: 1.35; text-align: left; } @media (hover: hover) { td button:hover { background: var(--wash); } }
  h3 { margin: 0 0 6px; font: 620 var(--type-card)/1.35 var(--font-display); } .files { display: grid; padding-top: 18px; border-top: 1px solid var(--line); } .files button { display: flex; align-items: center; gap: 13px; min-height: 52px; padding: 7px 10px; border-radius: var(--radius-control); color: var(--ink); font-size: 1rem; font-weight: 600; line-height: 1.35; text-align: left; } .files button :global(svg) { flex: none; color: var(--forest); } .files small { display: block; color: var(--muted); font-size: var(--type-note); font-weight: 400; } .files button:disabled { opacity: .5; } @media (hover: hover) { .files button:hover:not(:disabled) { background: var(--wash); } }
  .note, .none p { color: var(--muted); font-size: var(--type-note); line-height: 1.5; } .none { padding-top: 8px; } .none p { font-size: 1rem; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: 1px; }
  @media (pointer: coarse) { td button { min-height: 44px; } }
</style>
