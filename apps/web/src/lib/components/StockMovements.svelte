<script lang="ts">
  import type { AppData, Row } from "#lib/client/types.ts";
  import { display, valueLabels } from "#lib/client/api.ts";
  let { items, data }: { items: Row[]; data: AppData } = $props();
  const canOrders = $derived(data.navigation?.some((item: { slug: string }) => item.slug === "orders"));
  const amount = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 6 });
  // A transfer changes the place, not the stock, so it carries no sign.
  const signed = (item: Row) => `${item.kind === "transfer" ? "" : Number(item.quantity) > 0 ? "+" : Number(item.quantity) < 0 ? "−" : ""}${amount.format(Math.abs(Number(item.quantity)))} ${display(item.unit)}`;
  const place = (item: Row) => item.kind === "transfer" ? [item.source_location ?? "ohne Lagerort", item.target_location].filter(Boolean).join(" nach ") : "";
</script>
<section class="panel"><header class="panel-header"><h2>Bestandsverlauf</h2><span class="count">{items.length}</span></header>
  {#if items.length}<ol>{#each items as item (item.id)}<li>
      <div><strong>{valueLabels[item.kind] ?? "Buchung"}</strong>{#if place(item)}<p>{place(item)}</p>{/if}<p>{item.reason}{#if item.order_number}{", "}{#if canOrders}<a class="text-link" href={`/orders/${item.order_id}`}>{item.order_number}</a>{:else}{item.order_number}{/if}{/if}</p></div>
      <div class="movement-amount"><strong>{signed(item)}</strong><p>{display(item.created_at, "created_at")}{item.actor_name ? `, ${item.actor_name}` : ""}</p></div>
    </li>{/each}</ol>{:else}<div class="panel-body"><p class="small muted">Noch keine Buchung.</p></div>{/if}
</section>
<style>ol{list-style:none;margin:0;padding:0}li{display:flex;justify-content:space-between;gap:16px;padding:12px 18px;border-top:1px solid var(--line)}li:first-child{border-top:0}li>div{min-width:0}strong{font-size:15px;font-weight:600}p{font-size: var(--type-note);color:var(--muted);margin-top:3px;line-height:1.5;overflow-wrap:anywhere}.movement-amount{text-align:right;flex-shrink:0;max-width:45%}.movement-amount strong{font-variant-numeric:tabular-nums;white-space:nowrap}</style>
