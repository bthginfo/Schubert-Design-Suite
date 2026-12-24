/** Areas of the suite as people look for them. Rights always come from the server; this only orders what is allowed. */
export interface AreaItem {slug:string;label:string;permission:string}
export interface AreaGroup {key:string;label:string;/** For the narrow header of a phone; never cut off. */short?:string;icon:string;href:string;permissions:string[];items:AreaItem[]}
export interface Destination {label:string;href:string;icon:string;keywords?:string}

export const areaGroups:AreaGroup[]=[
 {key:'today',label:'Heute',icon:'home',href:'/',permissions:['time','orders','crm','admin','system'],items:[]},
 {key:'projects',label:'Kunden & Projekte',short:'Projekte',icon:'users',href:'/customers',permissions:['crm','orders','planning'],items:[
  {slug:'customers',label:'Kunden',permission:'crm'},{slug:'inquiries',label:'Anfragen',permission:'crm'},{slug:'orders',label:'Aufträge',permission:'orders'},
  {slug:'work-packages',label:'Arbeitspakete',permission:'orders'},{slug:'sites',label:'Objekte',permission:'orders'},
  {slug:'cemeteries',label:'Friedhöfe',permission:'planning'},{slug:'graves',label:'Grabstätten',permission:'planning'}]},
 {key:'office',label:'Büro',icon:'briefcase',href:'/office',permissions:['sales','billing','finance'],items:[
  {slug:'quotes',label:'Angebote',permission:'sales'},{slug:'change-orders',label:'Nachträge',permission:'sales'},{slug:'deliveries',label:'Lieferscheine',permission:'orders'},
  {slug:'acceptances',label:'Abnahmen',permission:'orders'},{slug:'defects',label:'Mängel',permission:'orders'},{slug:'invoices',label:'Rechnungen',permission:'billing'},{slug:'payments',label:'Zahlungen',permission:'finance'}]},
 {key:'purchasing',label:'Einkauf & Lager',short:'Einkauf',icon:'box',href:'/purchasing',permissions:['purchasing','purchasing.receive','catalog','inventory','finance'],items:[
  {slug:'suppliers',label:'Lieferanten',permission:'purchasing'},{slug:'purchase-orders',label:'Bestellungen',permission:'purchasing'},{slug:'supplier-invoices',label:'Rechnungseingang',permission:'finance'},
  {slug:'products',label:'Produkte & Leistungen',permission:'catalog'},{slug:'price-imports',label:'Preislisten',permission:'catalog'},{slug:'sales-prices',label:'Verkaufspreise',permission:'catalog'},
  {slug:'stock',label:'Lager',permission:'inventory'},{slug:'inventory',label:'Inventur',permission:'inventory'}]},
 {key:'team',label:'Team & Dispo',short:'Team',icon:'calendar',href:'/dispatch',permissions:['dispatch','hr','time'],items:[
  {slug:'dispatch',label:'Einsatzplanung',permission:'dispatch'},{slug:'time',label:'Meine Zeit',permission:'time'},{slug:'leave',label:'Urlaub & Abwesenheit',permission:'time'},{slug:'team',label:'Team',permission:'hr'},
  {slug:'leave-entitlements',label:'Urlaubsansprüche',permission:'hr'},{slug:'work-schedules',label:'Arbeitsmodelle',permission:'hr'},{slug:'resources',label:'Fahrzeuge & Geräte',permission:'inventory'}]},
 {key:'studio',label:'Planungsstudio',short:'Studio',icon:'pen',href:'/studio',permissions:['planning'],items:[{slug:'studio',label:'Planungen',permission:'planning'},{slug:'fonts',label:'Schriftenbibliothek',permission:'planning'}]},
 {key:'manufacturer',label:'Herstellerbibliothek',short:'Hersteller',icon:'layers',href:'/manufacturer-assets',permissions:['manufacturer_assets'],items:[]},
 {key:'reports',label:'Auswertungen',icon:'chart',href:'/reports',permissions:['reports','finance'],items:[
  {slug:'reports',label:'Übersicht',permission:'reports'},{slug:'cost-estimates',label:'Restschätzungen',permission:'finance'},{slug:'performance-valuations',label:'Leistungsbewertungen',permission:'finance'},{slug:'liquidity-openings',label:'Liquiditätsanfangsbestände',permission:'finance'}]},
 {key:'documents',label:'Dokumente',icon:'file',href:'/documents',permissions:['documents'],items:[{slug:'documents',label:'Dokumenteneingang',permission:'documents'},{slug:'imports',label:'Datenübernahme',permission:'imports'}]},
 {key:'administration',label:'Administration',short:'Betrieb',icon:'settings',href:'/settings',permissions:['admin','audit','system'],items:[
  {slug:'settings',label:'Betrieb & Integration',permission:'admin'},{slug:'rules',label:'Regeln & Freigaben',permission:'admin'},{slug:'audit',label:'Nachweisprotokoll',permission:'audit'},{slug:'jobs',label:'Verarbeitung',permission:'system'}]}
];
/** What a role opens every day, per department. The first four that a person may open stand in the menu, the others follow under „Weitere“. */
const everyday:Record<string,Record<string,string[]>>={
 projects:{any:['customers','inquiries','orders','work-packages'],Planner:['orders','sites','graves','cemeteries'],Dispatcher:['orders','work-packages','sites'],Finance:['customers','orders']},
 office:{any:['quotes','invoices','deliveries','acceptances'],Owner:['quotes','invoices','payments','change-orders'],SuperAdmin:['quotes','invoices','payments','change-orders'],Finance:['invoices','receivables','payments','dunning']},
 purchasing:{any:['purchase-orders','stock','products','suppliers'],Finance:['supplier-invoices','payables','purchase-orders','suppliers'],Workshop:['stock','purchase-orders','products','inventory']},
 team:{any:['dispatch','leave','time','team'],HR:['team','leave','time','leave-entitlements'],Dispatcher:['dispatch','leave','resources','time']},
 administration:{any:['settings','rules','audit','jobs']},reports:{any:['reports','cost-estimates','performance-valuations','liquidity-openings']}
};
/** One leftover area is not worth a fold; from six areas on the menu shows four and keeps the rest together. */
export function splitAreas<T extends {slug:string}>(group:string,role:string|undefined,areas:T[]):{daily:T[];more:T[]}{
 if(areas.length<6)return {daily:areas,more:[]};
 const order=everyday[group]?.[role??'']??everyday[group]?.any??[],wanted=[...order.flatMap(slug=>areas.filter(area=>area.slug===slug)),...areas.filter(area=>!order.includes(area.slug))].slice(0,4);
 return {daily:areas.filter(area=>wanted.includes(area)).toSorted((a,b)=>wanted.indexOf(a)-wanted.indexOf(b)),more:areas.filter(area=>!wanted.includes(area))};
}
/** Which area a module belongs to when no menu lists it. */
export const permissionGroups:Record<string,string>={manufacturer_assets:'manufacturer',hr:'team',time:'team',dispatch:'team',catalog:'purchasing',inventory:'purchasing',purchasing:'purchasing',planning:'studio',orders:'projects',crm:'projects',sales:'office',billing:'office',finance:'office',documents:'documents',imports:'documents',admin:'administration',system:'administration',audit:'administration',reports:'reports'};

const phone:Record<string,Destination&{permission:string;own?:boolean}>={
 orders:{label:'Aufträge',href:'/orders',icon:'briefcase',permission:'orders'},studio:{label:'Planung',href:'/studio',icon:'pen',permission:'planning'},
 time:{label:'Zeit',href:'/time',icon:'clock',permission:'time',own:true},customers:{label:'Kunden',href:'/customers',icon:'users',permission:'crm'},
 dispatch:{label:'Einsätze',href:'/dispatch',icon:'calendar',permission:'dispatch'},stock:{label:'Lager',href:'/stock',icon:'box',permission:'inventory'},
 invoices:{label:'Rechnungen',href:'/invoices',icon:'file',permission:'billing'},payments:{label:'Zahlungen',href:'/payments',icon:'refresh',permission:'finance'},
 team:{label:'Team',href:'/team',icon:'users',permission:'hr'},leave:{label:'Urlaub',href:'/leave',icon:'calendar',permission:'time.approve'},
 reports:{label:'Auswerten',href:'/reports',icon:'chart',permission:'reports'},tasks:{label:'Aufgaben',href:'/tasks',icon:'check',permission:'tasks'},
 documents:{label:'Dokumente',href:'/documents',icon:'file',permission:'documents'},jobs:{label:'Verarbeitung',href:'/jobs',icon:'refresh',permission:'system'},settings:{label:'Betrieb',href:'/settings',icon:'settings',permission:'admin'},
 account:{label:'Mein Zugang',href:'/account',icon:'user',permission:'account.self',own:true}
};
/** What each role reaches for with one hand. Three targets beside „Heute“; the first ones a person may open win. */
const phoneOrder:Record<string,string[]>={
 Owner:['orders','studio','time'],SuperAdmin:['orders','studio','settings'],Office:['orders','customers','time'],Finance:['invoices','payments','time'],
 Planner:['studio','orders','time'],Dispatcher:['dispatch','orders','time'],Workshop:['orders','stock','time'],Employee:['orders','documents','time'],
 HR:['team','leave','time'],TaxAdvisor:['reports','documents','account'],TechAdmin:['jobs','settings','account']
};
const fallbackOrder=['orders','studio','dispatch','team','reports','tasks','documents','time','account'];
/** `may(permission,exact)`: `exact` asks for the right to act, not only to read. */
export function phoneTargets(role:string|undefined,may:(permission:string,exact?:boolean)=>boolean):Destination[]{
 const order=[...new Set([...(phoneOrder[role??'']??[]),...fallbackOrder])];
 const allowed=order.map(key=>phone[key]!).filter(target=>target.href==='/account'||may(target.permission,target.own)).slice(0,3);
 return allowed.map(({label,href,icon})=>({label,href,icon}));
}
