import {permitted} from './api.ts';
import type {AppData} from './types.ts';

/** Something a person wants to do, in their own words, with the page where it happens. */
export interface Task {label:string;href:string;icon:string;keywords:string;hint?:string}

const tasks:(Task&{permission:string})[]=[
 {permission:'crm',label:'Kunde anlegen',href:'/customers?create=1',icon:'plus',keywords:'neuer neue kundin kontakt adresse crm'},
 {permission:'crm',label:'Anfrage anlegen',href:'/inquiries?create=1',icon:'plus',keywords:'neue interessent anruf beratung'},
 {permission:'sales',label:'Angebot anlegen',href:'/quotes?create=1',icon:'plus',keywords:'neues schreiben erstellen preis kostenvoranschlag'},
 {permission:'billing',label:'Rechnungsentwurf anlegen',href:'/invoices?create=1',icon:'plus',keywords:'neue rechnung schreiben erstellen abrechnen'},
 {permission:'purchasing',label:'Bestellung anlegen',href:'/purchase-orders?create=1',icon:'plus',keywords:'material einkaufen lieferant'},
 {permission:'dispatch',label:'Einsatz einteilen',href:'/dispatch?create=1',icon:'calendar',keywords:'monteur termin planen dispo montage'},
 {permission:'planning',label:'Planung beginnen',href:'/studio',icon:'pen',keywords:'neue grabmal bad zeichnen entwurf'},
 {permission:'finance',label:'Zahlung erfassen',href:'/payments?create=1',icon:'plus',keywords:'überweisung eingang geld bezahlt'},
 {permission:'time',label:'Arbeitszeit erfassen',href:'/time',icon:'clock',keywords:'zeit starten stoppen pause stunden nachtragen stempeln',hint:'Arbeit starten, Pause machen oder Zeit nachtragen'},
 {permission:'time',label:'Urlaub beantragen',href:'/leave?create=1',icon:'calendar',keywords:'frei abwesend krank'},
 {permission:'documents',label:'Datei hochladen',href:'/documents',icon:'upload',keywords:'dokument foto scan plan ablegen'}
];
export const tasksFor=(data:AppData):Task[]=>tasks.filter(task=>permitted(data,task.permission)).map(({permission:_,...task})=>task);

export const plain=(value:string)=>value.toLocaleLowerCase('de').normalize('NFKD').replace(/\p{M}/gu,'').replaceAll('ß','ss');

/** What can be started for a customer straight from a sentence such as „Angebot für Familie Lenz“. */
const forCustomer=[
 {words:['angebot','angebote','kostenvoranschlag'],permission:'sales',slug:'quotes',label:(name:string)=>`Angebot für ${name} anlegen`},
 {words:['anfrage','anfragen'],permission:'crm',slug:'inquiries',label:(name:string)=>`Anfrage für ${name} anlegen`},
 {words:['rechnung','rechnungen','rechnungsentwurf'],permission:'billing',slug:'invoices',label:(name:string)=>`Rechnungsentwurf für ${name} anlegen`}
];
const filler=new Set(['fur','fuer','an','bei','mit','neu','neue','neues','neuen','anlegen','erstellen','schreiben','machen','ein','eine','einen','den','die','der','das','kunde','kunden','kundin','bitte']);
/** Splits such a sentence into the document to start and the customer to look for. */
export function customerCommand(query:string,data:AppData):{slug:string;search:string;label:(name:string)=>string}|null{
 const words=query.trim().split(/\s+/),index=words.findIndex(word=>forCustomer.some(entry=>entry.words.includes(plain(word))));
 if(index<0)return null;
 const entry=forCustomer.find(item=>item.words.includes(plain(words[index]!)))!;
 const search=words.filter((word,position)=>position!==index&&!filler.has(plain(word))).join(' ');
 return search.length>=2&&permitted(data,entry.permission)?{slug:entry.slug,search,label:entry.label}:null;
}
