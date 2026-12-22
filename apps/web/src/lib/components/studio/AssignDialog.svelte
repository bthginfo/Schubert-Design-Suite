<script lang="ts">
  import {onMount} from 'svelte';
  import {command} from '#lib/client/api.ts';
  import Icon from '../Icon.svelte';
  import ReferencePicker from '../ReferencePicker.svelte';
  let {project,orders=[],canViewCustomers,canViewOrders,onsaved,onclose}:{project:any;orders?:{id:string;name:string}[];canViewCustomers:boolean;canViewOrders:boolean;onsaved:()=>Promise<void>|void;onclose:()=>void}=$props();
  let dialog:HTMLDialogElement,name=$state(''),customerId=$state(''),orderId=$state(''),busy=$state(false),error=$state('');
  onMount(()=>{name=project.name??'';customerId=project.customer_id??'';orderId=project.order_id??'';dialog.showModal();});
  async function save(event:SubmitEvent){event.preventDefault();busy=true;error='';
    try{await command('planning.project.assign',project.id,{name:name.trim(),customer_id:customerId||null,order_id:orderId||null},project.version);await onsaved();}
    catch(cause){error=cause instanceof Error?cause.message:'Die Zuordnung konnte nicht gespeichert werden.';}finally{busy=false;}}
</script>
<dialog class="assign-dialog" bind:this={dialog!} aria-labelledby="assign-title" oncancel={event=>{event.preventDefault();onclose();}}>
  <header><div><h2 id="assign-title">Name & Zuordnung</h2><p>Zeichnung und gespeicherte Stände bleiben unverändert.</p></div><button type="button" class="icon-btn" aria-label="Zuordnung schließen" onclick={onclose}><Icon name="close" size={18}/></button></header>
  <form onsubmit={save}>
    <label><span>Projektname</span><input bind:value={name} required maxlength="200"/></label>
    {#if canViewCustomers}<label><span>Kunde</span><ReferencePicker id="assign-customer" reference="customers" bind:value={customerId} initial={project.customer_id&&project.customer_name?[{id:project.customer_id,name:project.customer_name}]:[]} placeholder="Noch kein Kunde" onchange={()=>orderId=''}/></label>{/if}
    {#if canViewOrders}<label><span>Auftrag</span><ReferencePicker id="assign-order" reference="orders" bind:value={orderId} initial={orders} parentId={customerId||undefined} placeholder="Noch kein Auftrag" emptyText="Für diesen Kunden gibt es noch keinen Auftrag."/></label><p>Nimmt der Kunde ein Angebot aus dieser Planung an, wird der neue Auftrag hier selbst eingetragen.</p>{/if}
    {#if error}<p class="assign-error" role="alert">{error}</p>{/if}
    <div class="assign-actions"><button type="button" class="btn" onclick={onclose}>Abbrechen</button><button class="btn primary" disabled={busy||!name.trim()}>{busy?'Wird gespeichert …':'Speichern'}</button></div>
  </form>
</dialog>
<style>
  .assign-dialog { width: min(540px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); padding: 0; overflow: auto; border: 1px solid var(--line); border-radius: 14px; background: var(--paper); color: var(--ink); }
  .assign-dialog::backdrop { background: rgb(16 24 20 / .55); }
  header { display: flex; justify-content: space-between; gap: 16px; padding: 20px 22px 14px; } h2 { margin: 0; font: 650 21px/1.3 var(--font-display); }
  p { margin: 0; color: var(--muted); font-size: 14px; } form { display: grid; gap: 16px; padding: 4px 22px 22px; }
  label { display: grid; gap: 6px; font-weight: 600; } input { width: 100%; box-sizing: border-box; min-height: 44px; padding: 9px 12px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--input-surface); color: var(--ink); font: inherit; font-weight: 400; } label :global(.field-help) { font-weight: 400; }
  .assign-error { color: var(--danger); } .assign-actions { display: flex; justify-content: flex-end; gap: 8px; }
  @media (max-width: 760px) { .assign-dialog { width: 100vw; max-width: 100vw; height: 100dvh; max-height: 100dvh; margin: 0; border: 0; border-radius: 0; } .assign-actions .btn { flex: 1; } }
</style>
