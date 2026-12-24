<script lang="ts">
  import type { AppData, Row } from "#lib/client/types.ts";
  import { planningProposalReview } from "#lib/client/proposal-review.ts";
  import Icon from "../Icon.svelte";
  let {
    data,
    operations,
    revisionId,
    revision,
  }: { data: AppData; operations: unknown[]; revisionId: string; revision?: Row } = $props();
  const preview = $derived(
    planningProposalReview(data, {
      commands: [
        {
          name: "planning.design.change",
          input: { operations, base_revision_id: revisionId },
        },
      ],
    }, revision),
  );
  const changes = $derived(
    preview && !preview.error ? (preview.changes ?? []) : [],
  );
  const visible = $derived(
    changes.filter(
      (c) =>
        !preview?.before?.elements.some(
          (e) => e.id === c.id && ["node", "dimension"].includes(e.kind),
        ) &&
        !preview?.after?.elements.some(
          (e) => e.id === c.id && ["node", "dimension"].includes(e.kind),
        ),
    ),
  );
  const extra = $derived(changes.length - visible.length);
  function path(shape: any) {
    return (
      shape.points
        .map(
          (p: any, i: number) => `${i ? "L" : "M"}${p.xMm} ${-Number(p.yMm)}`,
        )
        .join(" ") +
      (shape.closed ? " Z" : "") +
      " " +
      (shape.holes ?? [])
        .map(
          (ring: any[]) =>
            ring
              .map(
                (p: any, i: number) =>
                  `${i ? "L" : "M"}${p.xMm} ${-Number(p.yMm)}`,
              )
              .join(" ") + " Z",
        )
        .join(" ")
    );
  }
</script>

<section class="planning-proposal" aria-label="Auswirkungen des KI-Vorschlags">
  <h4>Das ändert sich am Plan</h4>
  {#if !preview || preview.error}<p class="field-help" role="status">
      {preview?.error ?? "Dazu gibt es noch keine Vorschau."}
    </p>
  {:else}
    <div class="preview-pair">
      {#each [{ label: "Vorher", projection: preview.oldProjection }, { label: "Vorschlag", projection: preview.newProjection }] as item}<figure
        >
          <figcaption>{item.label}</figcaption>
          <svg
            viewBox={preview.box}
            role="img"
            aria-label={item.label +
              (preview.view === "top" ? " · Grundriss" : " · Vorderansicht")}
            >{#each item.projection?.shapes ?? [] as shape}<path
                d={path(shape)}
                fill-rule="evenodd"
                fill={shape.erase
                  ? "#f6f7f2"
                  : shape.closed
                    ? "#e1e7e1"
                    : "none"}
                stroke={shape.erase
                  ? "#f6f7f2"
                  : changes.some((c) => c.id === shape.elementId)
                    ? "#245aa0"
                    : "#607268"}
                stroke-width={preview.stroke}
                stroke-dasharray={shape.estimated
                  ? `${(preview.stroke ?? 1) * 4} ${(preview.stroke ?? 1) * 3}`
                  : undefined}
              />{/each}</svg
          >
        </figure>{/each}
    </div>
    <p class="preview-legend">Blau gezeichnet ist, was sich ändert.</p>
    <ul class="preview-invariants">
      <li class:attention={!preview.wordingUnchanged}><Icon name={preview.wordingUnchanged ? "check" : "alert"} size={18}/><span>{preview.wordingUnchanged ? "Vorhandene Inschriften bleiben Zeichen für Zeichen gleich." : "Eine Inschrift ändert sich. Bitte Zeichen für Zeichen lesen."}</span></li>
      <li class:attention={!preview.measurementsUnchanged}><Icon name={preview.measurementsUnchanged ? "check" : "alert"} size={18}/><span>{preview.measurementsUnchanged ? "Vorhandene Maße bleiben gleich." : "Vorhandene Maße ändern sich."}</span></li>
    </ul>
    <div class="change-list">
      {#each visible as change}<article>
          <h5>
            {change.label}<span
              >{change.kind === "added"
                ? "Neu"
                : change.kind === "removed"
                  ? "Entfernt"
                  : "Geändert"}</span
            >
          </h5>
          {#each change.fields as field}<div class="change-field">
              <strong>{field.label}</strong>
              <dl>
                <div>
                  <dt>Vorher</dt>
                  <dd>{field.before}</dd>
                </div>
                <div>
                  <dt>Vorschlag</dt>
                  <dd>{field.after}</dd>
                </div>
              </dl>
            </div>{/each}
        </article>{/each}
    </div>
    {#if extra}<details class="dependent-changes">
        <summary>{extra === 1 ? "Eine Kleinigkeit ändert" : `${extra} Kleinigkeiten ändern`} sich mit</summary>
        <ul>{#each changes.filter((c) => !visible.includes(c)) as c}<li>{c.label}: {c.kind === "added" ? "neu" : c.kind === "removed" ? "entfernt" : "angepasst"}</li>{/each}</ul>
      </details>{/if}
    <p class="preview-legend">Neue Maße gelten erst, wenn Sie sie geprüft haben. Freigegeben wird hier nichts.</p>
  {/if}
</section>

<style>
  .planning-proposal { display: grid; gap: 14px; margin: 16px 0; font-size: 1rem; line-height: 1.5; white-space: normal; }
  h4 { margin: 0; font: 620 var(--type-card)/1.35 var(--font-display); } p { margin: 0; }
  .preview-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } figure { display: grid; gap: 6px; min-width: 0; margin: 0; } figcaption { font-weight: 600; }
  /* The sheet stays light in the dark as well, like every drawing. */
  .preview-pair svg { display: block; width: 100%; height: 180px; border-radius: var(--radius-control); background: #f6f7f2; box-shadow: var(--bevel), var(--contact); }
  .preview-legend { color: var(--muted); font-size: var(--type-note); }
  ul { margin: 0; padding: 0; list-style: none; } .preview-invariants { display: grid; gap: 8px; } .preview-invariants li { display: flex; gap: 10px; } .preview-invariants :global(svg) { flex: none; margin-top: 3px; color: var(--success); } .preview-invariants .attention { font-weight: 600; } .preview-invariants .attention :global(svg) { color: var(--warning); }
  .change-list article { display: grid; gap: 10px; padding: 14px 0; border-top: 1px solid var(--line-soft); } h5 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; margin: 0; font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; } h5 span { color: var(--muted); font-weight: 400; }
  .change-field > strong { font-weight: 500; } dl { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 2px 0 0; } dl > div { min-width: 0; } dt { color: var(--muted); font-size: var(--type-note); } dd { margin: 2px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .dependent-changes summary { min-height: 44px; cursor: pointer; } .dependent-changes li { padding: 5px 0; overflow-wrap: anywhere; } summary:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (max-width: 420px) { .preview-pair svg { height: 140px; } dl { grid-template-columns: 1fr; gap: 8px; } }
</style>
