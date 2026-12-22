<script lang="ts">
  import {untrack} from 'svelte';
  import {refreshAll} from '$app/navigation';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {command,display,RequestError} from '#lib/client/api.ts';
  import {canonicalNumber} from '#lib/client/number-input.ts';
  import type {AppData,Row} from '#lib/client/types.ts';
  import Icon from './Icon.svelte';
  let {data}:{data:AppData}=$props();
  type Key='delivery'|'assembly';
  const saved=$derived(data.summary?.quoteDefaults as Row|undefined),services=$derived((data.related?.quote_services??[]) as Row[]);
  const parts:{key:Key;label:string;example:string}[]=[{key:'delivery',label:'Lieferung',example:'Zum Beispiel „Anlieferung und Aufstellung vor Ort“'},{key:'assembly',label:'Montage',example:'Zum Beispiel „Montagestunde“ oder „Versetzen und Verfugen“'}];
  const german=(value:unknown)=>value==null?'':String(value).replace('.',',');
  const start=(row?:Row)=>({waste:german(row?.waste_percent),...Object.fromEntries(parts.map(({key})=>[key,{enabled:row?.[key]?.enabled??true,product_id:row?.[key]?.product_id??'',basis:row?.[key]?.basis??'fixed',quantity:german(row?.[key]?.quantity??'1')}]))}) as {waste:string}&Record<Key,{enabled:boolean;product_id:string;basis:string;quantity:string}>;
  let values=$state(untrack(()=>start(saved))),busy=$state(false),error=$state(''),notice=$state('');
  const chosen=(key:Key)=>services.find(item=>item.id===values[key].product_id);
  const basisUnit:Record<string,string>={piece:'piece',area:'m2'};
  /** A price list per hour cannot serve a position counted in pieces. */
  const mismatch=(key:Key)=>{const service=chosen(key),unit=basisUnit[values[key].basis];return service&&unit&&service.unit&&service.unit!==unit?`Diese Leistung wird je ${display(service.unit)} geführt. Damit der Preis übernommen wird, muss die Berechnung dazu passen.`:'';};
  async function save(event:SubmitEvent){
    event.preventDefault();if(busy)return;error='';notice='';
    const waste=values.waste.trim()?canonicalNumber(values.waste,'decimal'):null;if(waste===undefined){error='Bitte den Verschnitt als Prozentzahl eingeben, zum Beispiel 10.';return;}
    const rules:Record<string,unknown>={};
    for(const {key,label} of parts){const rule=values[key],quantity=canonicalNumber(rule.quantity||'1','decimal');if(quantity===undefined){error=`Bitte bei „${label}“ eine übliche Menge eingeben.`;return;}rules[key]={enabled:rule.enabled,product_id:rule.product_id||null,basis:rule.basis,quantity};}
    busy=true;
    try{await command('settings.planning_quote.update',undefined,{waste_percent:waste,...rules},saved?.version);await refreshAll().catch(()=>{});values=start(saved);notice='Gespeichert. Die Vorgaben gelten für neue Angebote aus einer Planung.';}
    catch(cause){error=cause instanceof RequestError||cause instanceof Error?cause.message:'Speichern fehlgeschlagen.';}finally{busy=false;}
  }
</script>
<section class="panel" aria-labelledby="quote-defaults-title"><header class="panel-header"><div><h2 id="quote-defaults-title">Angebote aus Planungen</h2><p>Was „Angebot erstellen“ im Planungsstudio zusätzlich vorschlägt. Jede Position lässt sich im Angebot ändern oder entfernen.</p></div></header>
  <form onsubmit={save}><fieldset class="panel-body" disabled={busy}>
    <div class="field waste"><label for="quote-waste">Verschnitt bei Belägen in Prozent</label><input id="quote-waste" inputmode="decimal" bind:value={values.waste} placeholder="Keiner" aria-describedby="quote-waste-help"/><span class="field-help" id="quote-waste-help">Erhöht die Fläche von Boden- und Wandbelägen und steht so auch in der Position. Leer: Fläche wie im Plan.</span></div>
    {#each parts as part (part.key)}<div class="part" role="group" aria-labelledby={`quote-${part.key}-label`}>
      <label class="check-field"><input type="checkbox" bind:checked={values[part.key].enabled}/><span id={`quote-${part.key}-label`}><strong>{part.label} vorschlagen</strong></span></label>
      {#if values[part.key].enabled}<div class="field-grid mt">
        <div class="field full"><label for={`quote-${part.key}-product`}>Ihre Leistung</label><select use:searchableSelect={values[part.key].product_id} id={`quote-${part.key}-product`} bind:value={values[part.key].product_id}><option value="">Nur „{part.label}“, Preis im Angebot eintragen</option>{#each services as service (service.id)}<option value={service.id}>{service.name}{service.unit?` · je ${display(service.unit)}`:''}{service.prices?'':' · noch kein Preis'}</option>{/each}</select>
          <span class="field-help">{#if chosen(part.key)&&!chosen(part.key)!.prices}Für diese Leistung ist noch kein Verkaufspreis bestätigt. <a class="text-link" href="/sales-prices">Verkaufspreise öffnen</a>{:else if services.length}{chosen(part.key)?'Der bestätigte Verkaufspreis wird übernommen.':part.example}{:else}Noch keine Leistung angelegt. <a class="text-link" href="/products">Produkte & Leistungen öffnen</a>{/if}</span></div>
        <div class="field"><label for={`quote-${part.key}-basis`}>Berechnung</label><select use:searchableSelect={values[part.key].basis} id={`quote-${part.key}-basis`} bind:value={values[part.key].basis}><option value="fixed">Feste Menge</option><option value="piece">Je Stein und Produkt</option><option value="area">Je m² Belag</option></select></div>
        {#if values[part.key].basis==='fixed'}<div class="field"><label for={`quote-${part.key}-quantity`}>Übliche Menge{chosen(part.key)?.unit?` (${display(chosen(part.key)!.unit)})`:''}</label><input id={`quote-${part.key}-quantity`} inputmode="decimal" bind:value={values[part.key].quantity} required/></div>{/if}
        {#if mismatch(part.key)}<p class="field-error full" role="status">{mismatch(part.key)}</p>{/if}
      </div>{/if}
    </div>{/each}
    {#if error}<p class="field-error mt" role="alert">{error}</p>{/if}{#if notice}<p class="field-help mt" role="status">{notice}</p>{/if}
  </fieldset><footer class="panel-footer"><span class="small muted">Bestehende Angebote bleiben unverändert.</span><button class="btn primary" disabled={busy}><Icon name={busy?'refresh':'check'} size={15}/>{busy?'Wird gespeichert …':'Vorgaben speichern'}</button></footer></form>
</section>
<style>fieldset{border:0;margin:0;min-width:0}.waste{max-width:560px}.waste input{max-width:140px}.part{margin-top:24px;padding-top:22px;border-top:1px solid var(--line)}.part .field-grid{max-width:680px}.field-error.full{grid-column:1/-1;margin:0}</style>
