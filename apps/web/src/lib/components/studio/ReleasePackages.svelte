<script lang="ts">
  import Icon from '../Icon.svelte';
  /** Everything the workshop gets for a released state, in one file. Nothing is offered before every part of it exists. */
  let { packages = [], revisionId }: { packages?: any[]; revisionId: string } = $props();
  const version = (report: any, id: string) => report.artifacts?.find((a: any) => a.documentId === id)?.documentVersionId;
  const file = (report: any, id: string) => `/api/v1/documents/${id}/download?version=${version(report, id)}`;
  const isReady = (packet: any, report: any) => packet.package_ready && report.zipDocumentId && report.manifestDocumentId && report.renderWidth >= 3840 && report.renderHeight >= 2160 && ['pdfDocumentId', 'bomDocumentId', 'renderDocumentId'].every(key => version(report, report[key]));
</script>

{#if packages.length}<div class="packages"><h4>Fertigungspakete</h4>{#each packages as packet}{@const report = packet.validation_report ?? {}}{@const ready = isReady(packet, report)}
  <article class:ready><p class="status"><Icon name={ready ? 'check' : packet.status === 'blocked' ? 'alert' : 'clock'} size={19}/><span><strong>{ready ? 'Paket ist fertig' : packet.status === 'blocked' ? 'Paket ist noch gesperrt' : 'Paket wird zusammengestellt'}</strong>{packet.revision_id === revisionId ? 'Für den aktuellen Stand' : 'Für einen früheren Stand'}</span></p>
    {#if report.message}<p>{report.message}</p>{/if}{#if packet.last_error}<p>{packet.last_error}</p>{/if}
    {#if ready}<a data-sveltekit-reload download class="btn primary" href={`/api/v1/documents/${report.zipDocumentId}/download?version=${report.zipDocumentVersionId}`}>Fertigungspaket herunterladen</a>
      <details><summary>Einzelne Dateien</summary><ul>{#each [['Zeichnung', file(report, report.pdfDocumentId)], ['Stückliste', file(report, report.bomDocumentId)], [`Ansicht, ${report.renderWidth} × ${report.renderHeight} Pixel`, file(report, report.renderDocumentId)], ['Inhaltsnachweis', `/api/v1/documents/${report.manifestDocumentId}/download?version=${report.manifestDocumentVersionId}`]] as [name, href]}<li><a data-sveltekit-reload download {href}><Icon name="download" size={17}/>{name}</a></li>{/each}</ul></details>{/if}
  </article>{/each}</div>{/if}

<style>
  .packages { display: grid; gap: 4px; margin-top: 8px; } h4 { margin: 0; font-size: 1rem; font-weight: 600; } article { display: grid; gap: 10px; padding: 14px 0; border-top: 1px solid var(--line-soft); font-size: 1rem; line-height: 1.45; } h4 + article { border-top: 0; } p { margin: 0; color: var(--muted); overflow-wrap: anywhere; }
  .status { display: flex; gap: 12px; } .status :global(svg) { flex: none; margin-top: 2px; color: var(--warning); } .ready .status :global(svg) { color: var(--success); } strong { display: block; color: var(--ink); font-weight: 600; }
  summary { min-height: 44px; font-size: 1rem; font-weight: 500; cursor: pointer; } ul { margin: 0; padding: 0; list-style: none; } li a { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 4px 10px; border-radius: var(--radius-control); color: var(--forest); font-weight: 500; } @media (hover: hover) { li a:hover { background: var(--wash); } }
  :is(a, summary):focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
</style>
