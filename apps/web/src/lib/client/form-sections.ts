import type {Field} from './types.ts';

type Section = {title:string;description?:string;keys:string[];optional?:boolean};
const contact:Section[]=[
  {title:'Kontakt',description:'So finden und erreichen Sie den Geschäftspartner.',keys:['name','party_type','email','phone']},
  {title:'Anschrift',keys:['street','postal_code','city','country']},
  {title:'Abrechnung',description:'Bei Bedarf ergänzen. Die Angaben werden vor der Rechnungsausstellung geprüft.',keys:['vat_id','payment_days'],optional:true},
  {title:'Notizen',keys:['notes'],optional:true}
];
const sales:Section[]=[
  {title:'Grundlage',keys:['title','customer_id','order_id','kind','corrects_invoice_id']},
  {title:'Termine',keys:['valid_until','invoice_date','service_date','due_date','planned_transmission_date']},
  {title:'Rechnungsgrundlagen',description:'Die bestätigten Regeln und Empfängerangaben bestimmen die Prüfung vor der Ausstellung.',keys:['settlement_rule_version_id','rule_version_id','recipient_profile_version_id','recipient_regime','tax_category','tax_exemption_reason']},
  {title:'Bedingungen & Notizen',keys:['terms','notes'],optional:true}
];
const quote:Section[]=[
  {title:'Angebot',description:'Kunde und Vorhaben festlegen. Die Leistungen und Preise ergänzen Sie unter Positionen.',keys:['title','customer_id']},
  {title:'Angebotsgültigkeit',keys:['valid_until']},
  {title:'Bedingungen & Notizen',description:'Übernommene Kundenwünsche können Sie hier prüfen und bearbeiten.',keys:['terms','notes'],optional:true},
  {title:'Weitere Angaben',description:'Nur bei Bedarf: Währung, ein bestehender Auftrag oder bereits vereinbarte Leistungs- und Zahlungstermine. Für einen ersten Angebotsentwurf können Auftrag und Termine leer bleiben.',keys:['currency','order_id','service_date','due_date'],optional:true}
];
const definitions:Record<string,Section[]>={customers:contact,suppliers:contact,quotes:quote,invoices:sales,
  inquiries:[{title:'Vorhaben',keys:['title','customer_id','business_unit','description']},{title:'Nächste Schritte',keys:['channel','requested_date','next_contact','assigned_to']}],
  dispatch:[{title:'',keys:['title','order_id','work_package_id','employee_id','starts_at','ends_at']},{title:'Mehr angeben',keys:['equipment_id','location','required_skill','notes'],optional:true}],
  orders:[{title:'Auftrag',keys:['title','customer_id','currency','business_unit']},{title:'Ort & Organisation',keys:['site_id','grave_plot_id','due_date','assigned_to']},{title:'Notizen',keys:['notes'],optional:true}]
};
export function formSections(slug:string,fields:Field[]){
  const definitionsForModule=definitions[slug]||[{title:'',keys:fields.filter(field=>field.key!=='notes').map(field=>field.key)},{title:'Notizen',keys:['notes'],optional:fields.length>6}];
  const used=new Set<string>();
  const result=definitionsForModule.map(section=>{
    const selected=section.keys.flatMap(key=>{const field=fields.find(field=>field.key===key);if(!field)return [];used.add(key);return [field];});
    return {...section,fields:selected,optional:!!section.optional&&!selected.some(field=>field.required)};
  }).filter(section=>section.fields.length);
  const remainder=fields.filter(field=>!used.has(field.key));
  if(remainder.length)result.push({title:'Weitere Angaben',keys:remainder.map(field=>field.key),fields:remainder,optional:false});
  return result;
}
