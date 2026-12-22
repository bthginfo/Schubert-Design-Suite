<script lang="ts">
  import {onMount,tick} from 'svelte';import {request,displayTimestamp} from '#lib/client/api.ts';import Icon from './Icon.svelte';
  let {available=true}:{available?:boolean}=$props();
  let reference=$state('');let personName=$state('');let email=$state('');let statement=$state('Hiermit widerrufe ich den oben genannten Vertrag.');let review=$state(false);let busy=$state(false);let downloading=$state(false);let receiptNotice=$state('');let error=$state('');let receipt:any=$state(null);let key=$state('');let heading:HTMLElement|undefined=$state();
  onMount(()=>key=crypto.randomUUID());
  async function send(event:SubmitEvent){event.preventDefault();if(busy||!key)return;if(!review){review=true;error='';await tick();heading?.focus();return;}busy=true;error='';try{receipt=await request('/api/v1/withdrawal',{reference,person_name:personName,email,statement,idempotencyKey:key});}catch(e){error=e instanceof Error?e.message:'Die Erklärung konnte nicht übermittelt werden. Ihre Eingaben bleiben für einen erneuten Versuch erhalten.';}finally{busy=false;}}
  async function downloadReceipt(){if(!receipt?.id||!receipt?.receiptToken||downloading)return;downloading=true;receiptNotice='';error='';try{const response=await fetch(`/api/v1/withdrawal/receipts/${encodeURIComponent(receipt.id)}?token=${encodeURIComponent(receipt.receiptToken)}`,{credentials:'same-origin',cache:'no-store'});if(!response.ok){const body=await response.json().catch(()=>null);if(response.status===409&&body?.error?.code==='RECEIPT_PENDING'){receiptNotice='Das PDF wird noch erstellt. Ihr Widerruf ist bereits eingegangen. Versuchen Sie es in einer Minute noch einmal oder drucken Sie diese Seite.';return;}throw new Error(body?.error?.message||'Der Eingangsnachweis konnte nicht geladen werden. Bitte versuchen Sie es erneut.');}const url=URL.createObjectURL(await response.blob());const link=document.createElement('a');link.href=url;link.download='Schubert-Eingangsnachweis.pdf';link.dataset.sveltekitReload='true';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){error=e instanceof Error?e.message:'Der Eingangsnachweis konnte nicht geladen werden. Ihre Erklärung bleibt gespeichert.';}finally{downloading=false;}}
</script>
<div class="portal-shell"><header class="portal-topbar"><div class="brand"><div class="brand-name">SCHUBERT</div><div class="brand-sub">Vertrag widerrufen</div></div></header>
<main class="withdrawal-content">
{#if receipt}
  <div class="page-heading"><div><h1>Ihr Widerruf ist eingegangen</h1><p>Wir melden uns bei Ihnen. Bewahren Sie diese Bestätigung auf.</p></div></div>
  <section class="panel" role="status"><div class="panel-body">
    <dl class="definition-list"><div><dt>Eingegangen</dt><dd>{displayTimestamp(receipt.received_at)}</dd></div>{#if receipt.id}<div><dt>Eingangsnummer</dt><dd>{String(receipt.id).slice(0,8).toUpperCase()}</dd></div>{/if}<div><dt>Vertrag</dt><dd>{reference}</dd></div><div><dt>Name</dt><dd>{personName}</dd></div></dl>
    <p class="statement mt">{statement}</p>
    {#if error}<div class="notice error mt" role="alert">{error}</div>{/if}{#if receiptNotice}<div class="notice info mt" role="status">{receiptNotice}</div>{/if}
    <div class="inline-actions mt">{#if receipt.receiptToken}<button class="btn primary" disabled={downloading} onclick={downloadReceipt}><Icon name={downloading?'refresh':'download'} size={16} class={downloading?'spin':''}/>{downloading?'Wird geladen …':'Bestätigung als PDF'}</button>{/if}<button class="btn" onclick={()=>window.print()}>Seite drucken</button></div>
  </div></section>
{:else if !available}
  <div class="page-heading"><div><h1>Vertrag widerrufen</h1></div></div>
  <section class="panel"><div class="panel-body"><div class="notice warning"><Icon name="alert"/><div><strong>Das Formular ist gerade nicht erreichbar</strong><p>Senden Sie Ihren Widerruf bitte per E-Mail oder Post. Die Anschrift steht auf Ihrem Angebot und Ihrer Auftragsbestätigung.</p></div></div></div></section>
{:else}
  <div class="page-heading"><div><h1 tabindex="-1" bind:this={heading}>{review?'Widerruf bestätigen':'Vertrag widerrufen'}</h1><p>{review?'Stimmen Ihre Angaben? Mit dem nächsten Klick ist Ihr Widerruf erklärt.':'Drei Angaben genügen. Danach prüfen Sie alles noch einmal.'}</p></div></div>
  <form class="panel" onsubmit={send}>
    <div class="panel-body">{#if error}<div class="notice error mb" role="alert">{error}</div>{/if}
    {#if review}<dl class="definition-list"><div><dt>Vertrag</dt><dd>{reference}</dd></div><div><dt>Name</dt><dd>{personName}</dd></div><div><dt>E-Mail</dt><dd>{email}</dd></div></dl><p class="statement mt">{statement}</p>
    {:else}<div class="field-grid">
      <div class="field full"><label for="withdrawal-reference">Welcher Vertrag? *</label><input id="withdrawal-reference" bind:value={reference} required minlength="2" aria-describedby="withdrawal-reference-help"/><span class="field-help" id="withdrawal-reference-help">Auftrags- oder Angebotsnummer. Nicht zur Hand? Dann zum Beispiel „Küchenplatte, bestellt am 3. Dezember“.</span></div>
      <div class="field"><label for="withdrawal-name">Ihr Name *</label><input id="withdrawal-name" bind:value={personName} autocomplete="name" required minlength="2"/></div>
      <div class="field"><label for="withdrawal-email">Ihre E-Mail-Adresse *</label><input id="withdrawal-email" type="email" bind:value={email} autocomplete="email" required/></div>
      <div class="field full"><label for="withdrawal-statement">Ihre Erklärung *</label><textarea id="withdrawal-statement" bind:value={statement} required minlength="5" rows="3" aria-describedby="withdrawal-statement-help"></textarea><span class="field-help" id="withdrawal-statement-help">Sie können den Text so lassen. Einen Grund müssen Sie nicht nennen.</span></div>
    </div>{/if}</div>
    <footer class="panel-footer">{#if review}<button type="button" class="btn" disabled={busy} onclick={()=>{review=false;error='';key=crypto.randomUUID();}}>Angaben ändern</button><button class="btn primary" disabled={busy||!key}>{busy?'Wird übermittelt …':'Widerruf bestätigen'}</button>{:else}<span></span><button class="btn primary" disabled={!key}>Weiter</button>{/if}</footer>
  </form>
{/if}
</main></div>
<style>.withdrawal-content{max-width:720px;margin:0 auto;padding:40px 24px 80px}.withdrawal-content h1:focus{outline:none}.statement{white-space:pre-wrap;padding:14px 16px;background:var(--wash);border-radius:var(--radius-control)}.panel-footer{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}@media(max-width:760px){.panel-footer{flex-direction:column-reverse}.panel-footer>span:empty{display:none}.panel-footer .btn{width:100%}.withdrawal-content{padding:24px 16px 60px}.withdrawal-content input,.withdrawal-content textarea{font-size:16px}}@media print{.withdrawal-content .btn{display:none}.withdrawal-content{padding:20px}}</style>
