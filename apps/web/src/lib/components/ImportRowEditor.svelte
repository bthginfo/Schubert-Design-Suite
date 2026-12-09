<script lang="ts">
  import type {AppData,Row,Field} from '#lib/client/types.ts';import {importFieldsFor,type ImportField} from '@schubert/contracts';import FieldInput from './FieldInput.svelte';
  let {kind,value=$bindable(),data}:{kind:string;value?:Row;data:AppData}=$props();
  const choice=(options:[string,string][])=>options.map(([value,label])=>({value,label}));
  const unitOptions=choice([['piece','Stück'],['m','m'],['m2','m²'],['m3','m³'],['mm','mm'],['kg','kg'],['h','Stunde'],['day','Tag'],['package','Pauschale']]);
  const special:Record<string,Partial<Field>>={email:{type:'email'},phone:{type:'tel'},description:{type:'textarea'},document_id:{type:'reference',reference:'documents'},direction:{type:'select',options:choice([['incoming','Eingang'],['outgoing','Ausgang']])},kind:{type:'select',options:choice([['merchandise','Handelsware'],['raw_material','Rohmaterial'],['stone_piece','Individuelles Werkstück'],['service','Dienstleistung'],['subcontract','Fremdleistung'],['machine','Maschinenzeit'],['transport','Transport'],['flat_rate','Pauschale']])}};
  /** The same German fields the column mapping offers, so a row can be completed with what the original states. */
  const toField=(field:ImportField):Field=>({key:field.key,label:field.label,required:!!field.required,type:field.type==='date'?'date':'text',...(field.type==='unit'?{type:'select',options:unitOptions}:{}),...(special[field.key]??{})} as Field);
  const fields=$derived((data.summary?.importRowFields?.[kind] as Field[]|undefined)??importFieldsFor(kind).map(toField));
</script>
{#if value}<div class="field-grid full" style="grid-column:1/-1">{#each fields as field (kind+field.key)}<FieldInput {field} bind:value={value[field.key]} lookups={data.lookups} prefix="import-row"/>{/each}<div class="field full"><span class="field-help">Tragen Sie nur ein, was im Original steht. Beträge und Datumsangaben dürfen Sie wie gewohnt schreiben (1.234,56 und 31.12.2025). Die Originaldatei bleibt unverändert erhalten.</span></div></div>{/if}
