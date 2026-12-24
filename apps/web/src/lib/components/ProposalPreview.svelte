<script lang="ts">
  import { assistantRecordModule } from "@schubert/contracts";
  import PlanningProposalPreview from "./studio/PlanningProposalPreview.svelte";
  import InitialPlanPreview from "./studio/InitialPlanPreview.svelte";
  import type { AppData, Row } from "#lib/client/types.ts";
  import { label, display } from "#lib/client/api.ts";
  import { proposalFields } from "#lib/client/proposal-changes.ts";
  /** What would change, before anybody agrees: today's value beside the new one, and what stays as it is. */
  let { proposal, data, revision }: { proposal: Row; data: AppData; revision?: Row } = $props();
  const commands = $derived(
    proposal.proposedCommands ?? proposal.commands ?? [],
  );
  function input(command: Row) {
    return command.payload ?? command.input?.payload ?? command.input ?? {};
  }
  function name(command: Row) {
    const module = assistantRecordModule(command.name);
    return module
      ? module.singular +
          (command.name.endsWith(".update")
            ? " bearbeiten"
            : " als Entwurf anlegen")
      : ((
          {
            "communication.email.create": "E-Mail als Entwurf vorbereiten",
            "planning.project.create": "Neue Planung anlegen",
            "planning.design.change": "Planung ändern",
          } as Record<string, string>
        )[command.name] ?? "Entwurf vorbereiten");
  }
  function fieldName(command: Row, key: string) {
    return (
      assistantRecordModule(command.name)?.fields.find(
        (field) => field.key === key,
      )?.label ??
      (
        {
          recipient: "Empfänger",
          subject: "Betreff",
          body: "Nachricht",
          kind: "Planungsstudio",
          order_id: "Auftrag",
          site_id: "Objekt",
          grave_plot_id: "Grabstätte",
        } as Record<string, string>
      )[key] ??
      label(key)
    );
  }
  function shown(value: unknown, key: string) {
    if (typeof value === "string" && proposal.validation?.referenceLabels?.[value])
      return proposal.validation.referenceLabels[value];
    if (typeof value === "string" && value.startsWith("$created:")) {
      const index = Number(value.slice(9).split(".")[0]),
        command = commands[index];
      return command
        ? `${input(command).name ?? input(command).title ?? "Neuer Entwurf"} aus Schritt ${index + 1}`
        : "Neuer Entwurf aus diesem Vorschlag";
    }
    return display(value, key, data);
  }
  /** Today's values are known for the record that is open. For any other one only the new values are shown. */
  const today = (command: Row): Row | null => command.name.endsWith(".update") && command.targetId && data.detail?.id === command.targetId ? data.detail ?? null : null;
  function rows(command: Row) {
    const old = today(command), { changes, kept } = proposalFields(input(command), old);
    return {
      changes: changes.map((field) => ({ key: field.key, name: fieldName(command, field.key), next: shown(field.next, field.key), last: old ? shown(field.last, field.key) : null })),
      kept: kept.map((field) => fieldName(command, field.key)),
    };
  }
  const version = (command: Row) => command.baseVersion ?? proposal.base_version;
  const long = (text: string | null) => !!text && (text.length > 48 || text.includes("\n"));
</script>

<div class="proposal-preview">
  {#each commands as item, index}{@const list = rows(item)}{@const target = item.targetId && item.name.endsWith(".update") ? proposal.validation?.actionCatalog?.find((action: Row) => action.name === item.name && action.targetId === item.targetId) : null}<section>
      <h4>{commands.length > 1 ? `${index + 1}. ` : ""}{name(item)}{target?.targetLabel ? `: ${target.targetLabel}` : ""}</h4>
      {#if version(item)}<p class="base">Geprüft gegen Version {version(item)}</p>{/if}
      {#if item.name === "planning.design.change"}<PlanningProposalPreview
          {data}
          operations={input(item).operations ?? []}
          revisionId={input(item).base_revision_id}
          {revision}
        />{:else}<dl>
          {#each list.changes as row (row.key)}<div class:stacked={long(row.next) || long(row.last)}>
              <dt>{row.name}</dt>
              <dd class="next">{row.next}</dd>
              {#if row.last !== null}<dd class="last">{row.last === "—" ? "bisher leer" : `bisher ${row.last}`}</dd>{/if}
            </div>{/each}
        </dl>
        {#if list.kept.length}<p class="kept">Bleibt wie bisher: {list.kept.join(", ")}</p>{/if}{/if}
      {#if item.name === "planning.project.create"}{@const initial =
          proposal.validation?.initialPlanPreviews?.find(
            (preview: Row) => preview.commandIndex === index,
          )}{#if initial}<InitialPlanPreview
            snapshot={initial.snapshot}
          />{/if}{/if}
      {#if input(item).lines?.length}<ul class="proposal-lines">
          {#each input(item).lines as line}<li>
              <span>{line.description}</span>
              <span class="terms">{display(line.quantity, "quantity")} {display(line.unit)} zu je {display(line.unit_price, "unit_price")} netto{line.optional ? (line.selected ? ", auf Wunsch, ausgewählt" : ", auf Wunsch, nicht ausgewählt") : ""}</span>
            </li>{/each}
        </ul>{/if}
    </section>{/each}
</div>

<style>
  .proposal-preview { white-space: normal; }
  section + section { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--line); }
  h4 { font-size: 1rem; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
  .base, .kept { margin: 2px 0 0; color: var(--muted); font-size: var(--type-note); line-height: 1.5; }
  .kept { margin-top: 10px; }
  dl { margin: 10px 0 0; }
  dl > div { display: grid; grid-template-columns: minmax(96px, .8fr) minmax(0, 1.4fr); gap: 0 14px; padding: 9px 0; border-top: 1px solid var(--line-soft); }
  dt { grid-row: 1 / span 2; color: var(--muted); font-size: var(--type-note); line-height: 1.6; }
  dd { grid-column: 2; margin: 0; font-size: 1rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
  .next { font-weight: 600; }
  .last { color: var(--muted); font-size: var(--type-note); }
  .stacked { grid-template-columns: minmax(0, 1fr); } .stacked dt { grid-row: auto; } .stacked dd { grid-column: 1; } .stacked .next { font-weight: 400; }
  .proposal-lines { margin: 12px 0 0; padding: 0; list-style: none; }
  .proposal-lines li { display: grid; padding: 9px 0; border-top: 1px solid var(--line-soft); line-height: 1.5; overflow-wrap: anywhere; }
  .terms { color: var(--muted); font-size: var(--type-note); }
</style>
