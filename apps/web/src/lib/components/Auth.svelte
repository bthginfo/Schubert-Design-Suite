<script lang="ts">
  import {onMount} from 'svelte';
  import {page} from '$app/state';
  import {goto} from '$app/navigation';
  import {request} from '#lib/client/api.ts';
  import type {AppData} from '#lib/client/types.ts';
  import slab from '#lib/styles/slab.webp';
  import slabSmall from '#lib/styles/slab-small.webp';
  import Icon from './Icon.svelte';
  let {data}:{data:AppData}=$props();
  let email=$state(''),password=$state(''),repeatedPassword=$state(''),name=$state(''),companyName=$state(''),token=$state('');
  let ready=$state(false),busy=$state(false),visible=$state(false),error=$state(''),notice=$state('');
  let mode=$state<'login'|'recover'|'reset'>('login');
  const setup=$derived(data.view==='setup');
  const setupState=$derived(setup?String(data.summary?.setupState||'offline'):'open');
  const setupBlocked=$derived(({done:'Der Betrieb ist bereits eingerichtet. Melden Sie sich mit Ihrem Zugang an.',unprepared:'Der Server ist noch nicht vorbereitet. Die Person, die ihn betreut, muss die Grunddaten anlegen (pnpm db:seed) und einen Einrichtungsschlüssel hinterlegen (SETUP_TOKEN).',offline:'Die Datenbank antwortet gerade nicht. Versuchen Sie es in einigen Minuten erneut.'} as Record<string,string>)[setupState]||'');
  const fresh=$derived(setup||mode==='reset');
  const title=$derived(setup?'Betrieb einrichten':mode==='recover'?'Passwort vergessen':mode==='reset'?'Neues Passwort festlegen':'Anmelden');
  const intro=$derived(setupBlocked||(setup?'Legen Sie Ihr Verwaltungskonto an. Weitere Personen laden Sie danach unter „Zugänge & Rollen“ ein.':mode==='recover'?'Wir senden Ihnen einen Link, mit dem Sie ein neues Passwort festlegen. Er gilt einmalig und nur für kurze Zeit.':mode==='reset'?'Danach melden Sie sich mit dem neuen Passwort an.':'Mit Ihrer geschäftlichen E-Mail und Ihrem Passwort.'));
  /**
   * Typing a long passphrase blind causes most failed sign-ins; the field type changes without losing the input.
   * This is an attachment on purpose: a `use:` directive would connect the value only after the page has loaded
   * and throw away what was typed before.
   */
  function reveal(node:HTMLInputElement){node.type=visible?'text':'password';}
  /** What stands in the field counts, also when a password manager filled it in without telling the page. */
  const typed=(form:HTMLFormElement,id:string,known:string)=>(form.elements.namedItem(id) as HTMLInputElement|null)?.value??known;
  $effect(()=>{
    const query=page.url.searchParams;
    if(query.get('profile')==='updated')notice='Ihr Profil wurde geändert. Melden Sie sich mit Ihrer neuen E-Mail-Adresse und Ihrem bestehenden Passwort an.';
    if(query.get('token'))token=query.get('token')||'';
    if(!setup&&query.get('recover')==='reset'&&query.get('token'))mode='reset';
    if(!setup&&query.get('error')==='INVALID_TOKEN'){mode='recover';error='Der einmalige Link ist ungültig oder abgelaufen. Fordern Sie einen neuen Link an.';}
  });
  onMount(()=>{ready=true;if(setup){const params=new URLSearchParams(window.location.hash.replace(/^#/,''));if(params.has('token'))token=params.get('token')||'';}});
  async function submit(event:SubmitEvent){
    event.preventDefault();if(busy)return;
    const form=event.currentTarget as HTMLFormElement;email=typed(form,'login-email',email);password=typed(form,'login-password',password);repeatedPassword=typed(form,'repeat-password',repeatedPassword);
    busy=true;error='';notice='';
    try{
      if(mode==='recover'&&!setup){await request('/api/auth/request-password-reset',{email,redirectTo:window.location.origin+'/login?recover=reset'});notice='Wenn ein passender persönlicher Zugang besteht und der Mailversand verfügbar ist, erhalten Sie einen einmaligen Link.';return;}
      if(mode==='reset'&&!setup){
        if(password!==repeatedPassword)throw new Error('Die beiden Passwörter stimmen noch nicht überein.');
        await request('/api/auth/reset-password',{newPassword:password,token});
        password='';repeatedPassword='';mode='login';notice='Ihr Passwort wurde geändert. Melden Sie sich mit Ihrem persönlichen Zugang an.';void goto('/login',{shallow:true,replace:true});return;
      }
      if(setup)await request('/api/v1/setup',{token,name,email,password,companyName});
      await request('/api/auth/sign-in/email',{email,password});
      window.location.assign('/');
    }catch(cause){error=cause instanceof Error?cause.message:'Die Anfrage ist fehlgeschlagen.';}finally{busy=false;}
  }
  function change(){mode=mode==='login'?'recover':'login';visible=false;error='';notice='';}
</script>
<div class="auth-page">
  <picture class="slab"><source media="(max-width: 860px)" srcset={slabSmall} width="1080" height="600"/><img src={slab} width="1280" height="1580" alt="Der Name SCHUBERT, vertieft in eine Granitplatte gehauen" fetchpriority="high"/></picture>
  <main>
    <!-- `post` keeps a password out of the address and the logs if a browser ever sends this form by itself. -->
    <form method="post" onsubmit={submit}>
      <h1>{title}</h1>
      <p class="intro">{intro}</p>
      {#if error}<div class="notice error" role="alert"><Icon name="alert"/><div>{error}</div></div>{/if}
      {#if notice}<div class="notice" role="status"><Icon name="check"/><div>{notice}</div></div>{/if}
      {#if !data.connected&&!setup}<div class="notice warning"><Icon name="alert"/><div>Die Datenbankverbindung ist noch nicht bereit. Die Serverkonfiguration muss zuerst vervollständigt werden.</div></div>{/if}
      {#if setupBlocked}
        {#if setupState==='done'}<a class="btn primary large full" href="/login">Zur Anmeldung</a>{:else}<a class="btn large full" href="/setup" data-sveltekit-reload><Icon name="refresh" size={18}/>Erneut prüfen</a>{/if}
      {:else}
        {#if setup}
          <div class="field"><label for="setup-token">Einrichtungsschlüssel *</label><input id="setup-token" type="password" bind:value={token} autocomplete="off" required/><span class="field-help">Einmaliger Schlüssel von der Person, die den Server bereitgestellt hat (SETUP_TOKEN).</span></div>
          <div class="field"><label for="setup-company">Betriebsname *</label><input id="setup-company" bind:value={companyName} autocomplete="organization" required/></div>
          <div class="field"><label for="setup-name">Ihr vollständiger Name *</label><input id="setup-name" bind:value={name} autocomplete="name" required/></div>
        {/if}
        {#if mode!=='reset'||setup}<div class="field"><label for="login-email">Geschäftliche E-Mail{setup?' *':''}</label><input id="login-email" type="email" inputmode="email" autocapitalize="off" spellcheck="false" bind:value={email} autocomplete="username" required/></div>{/if}
        {#if mode!=='recover'||setup}<div class="field"><label for="login-password">{fresh?'Persönliches Passwort':'Passwort'}{setup?' *':''}</label><input id="login-password" type="password" bind:value={password} autocomplete={fresh?'new-password':'current-password'} minlength={fresh?15:undefined} maxlength="128" required {@attach reveal}/>{#if fresh}<span class="field-help">Mindestens 15 Zeichen. Ein kurzer Satz lässt sich leicht merken.</span>{/if}</div>{/if}
        {#if mode==='reset'&&!setup}<div class="field"><label for="repeat-password">Passwort wiederholen</label><input id="repeat-password" type="password" bind:value={repeatedPassword} autocomplete="new-password" minlength="15" maxlength="128" required {@attach reveal}/></div>{/if}
        {#if mode!=='recover'||setup}<label class="show"><input type="checkbox" bind:checked={visible}/>Passwort anzeigen</label>{/if}
        <button class="btn primary large full" type="submit" disabled={!ready||busy||!data.connected}>{#if busy}<Icon name="refresh" size={18} class="spin"/>{/if}{!ready?'Anmeldung wird vorbereitet …':busy?'Wird geprüft …':setup?'Betrieb einrichten':mode==='recover'?'Link anfordern':mode==='reset'?'Neues Passwort speichern':'Sicher anmelden'}</button>
        {#if !setup}<button class="text-link other" type="button" onclick={change}>{mode==='login'?'Passwort vergessen?':'Zurück zur Anmeldung'}</button>{/if}
        <p class="hint">{setup?'Anschrift, Steuerdaten und Freigaben ergänzen Sie danach in der Administration.':'Noch kein Zugang? Ihre Verwaltung im Betrieb richtet ihn ein.'}</p>
      {/if}
    </form>
  </main>
</div>
<style>
  .auth-page { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(400px, 1fr); min-height: 100dvh; }
  /* One slab in the light of one window. It lies on the bench beside the form. */
  .slab { position: sticky; top: 0; display: block; height: 100dvh; padding: 24px 0 24px 24px; }
  .slab img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 66%; border-radius: var(--radius-panel); box-shadow: 1px 2px 3px light-dark(#1d1f1e40, #0009), 6px 14px 28px light-dark(#1d1f1e2b, #0007), 18px 40px 70px light-dark(#1d1f1e1f, #0006); }
  main { display: grid; align-items: center; padding: 48px clamp(32px, 7vw, 120px); }
  form { width: 100%; max-width: 430px; }
  h1 { font-size: var(--type-stage); line-height: 1.08; }
  .intro { margin: 10px 0 32px; font-size: 1.0625rem; line-height: 1.55; }
  .field { margin-bottom: 20px; }
  .field input { min-height: 54px; font-size: 1.0625rem; }
  .show { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: -6px 0 18px; }
  .show input { width: 20px; height: 20px; margin: 0; accent-color: var(--forest); }
  .other { min-height: 44px; margin-top: 14px; }
  .hint { margin-top: 22px; padding-top: 20px; border-top: 1px solid var(--line); }
  @media (prefers-color-scheme: dark) { .slab img { filter: brightness(.74) contrast(1.04); } }
  @media (max-width: 860px) {
    .auth-page { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
    .slab { position: static; height: auto; padding: 12px 12px 0; }
    .slab img { aspect-ratio: 16 / 8; object-position: 48% 48%; }
    main { align-items: start; padding: 28px 24px 48px; }
    form { max-width: 520px; margin: 0 auto; }
    .intro { margin: 8px 0 24px; }
  }
  @media (max-width: 860px) and (max-height: 700px) { .slab img { aspect-ratio: 16 / 5.4; } }
  @media (max-height: 520px) and (min-width: 861px) { main { align-items: start; padding-block: 24px; } }
</style>
