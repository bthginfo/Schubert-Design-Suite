/** Stations of the guided introduction. A station belongs to the short round of the listed roles. */
export interface TourStep {id:string;title:string;body:string;hint:string;href?:string;target?:string;permission?:string;core?:boolean;}
export type TourScope='short'|'all';
const records='[data-tour="records-heading"]';
const work:TourStep[]=[
 {id:'customers',permission:'crm',href:'/customers',target:records,title:'Hier beginnt ein Kundenprojekt',body:'Zuerst suchen, ob es den Kunden schon gibt. Sonst „Kunde anlegen“. In der Kundenakte steht danach alles zu dieser Person oder Firma, oben immer der nächste Schritt.',hint:'Name und Telefonnummer genügen für den Anfang.'},
 {id:'quotes',permission:'sales',href:'/quotes',target:records,title:'Vom Vorhaben zum Angebot',body:'Leistungen als Positionen erfassen und speichern. Das Angebot öffnet sich und zeigt oben immer den nächsten Schritt: prüfen, freigeben, veröffentlichen.',hint:'Sagt der Kunde zu, dokumentieren Sie die Annahme. Der Auftrag entsteht dabei von selbst.'},
 {id:'orders',permission:'orders',href:'/orders',target:records,title:'Alles zu einem Auftrag',body:'Die Liste nennt bei jedem Auftrag den nächsten Schritt. In der Akte führen sechs Felder vom Angebot bis zur Rechnung, darunter steht der ganze Verlauf.',hint:'Zum Ausprobieren eignen sich Aufträge mit „TEST“ im Namen.'},
 {id:'studio',permission:'planning',href:'/studio',target:'[data-tour="studio-types"]',title:'Grabmal oder Raum planen',body:'Wählen Sie Grabmal oder Raum und beginnen Sie mit Maßen oder mit einem Plan. Vorhandene Planungen stehen weiter unten.',hint:'Vier Schritte führen durch jede Planung. Die Einführung legt nichts an.'},
 {id:'products',permission:'catalog',href:'/products',target:records,title:'Produkte und Leistungen',body:'Was Sie hier mit Einheit und Preis pflegen, wählen Sie in Angeboten, Bestellungen und Planungen nur noch aus.',hint:'Fehlt ein Preis, bleibt er leer. Die Suite setzt keinen geschätzten Wert ein.'},
 {id:'purchasing',permission:'purchasing',href:'/purchase-orders',target:records,title:'Material bestellen',body:'Bestellung mit Lieferant, Auftrag und Termin anlegen. Kommt die Ware an, zählen Sie und buchen den Wareneingang.',hint:'Freigeben heißt noch nicht versenden: An den Lieferanten geht nichts automatisch.'},
 {id:'stock',permission:'inventory',href:'/stock',target:records,title:'Material wiederfinden',body:'Suchen Sie Platten, Reststücke oder Zubehör und sehen Sie Lagerort, Maße und freie Menge.',hint:'Reservieren Sie Material für einen Auftrag, damit es niemand anderes verplant.'},
 {id:'team',permission:'hr',href:'/team',target:records,title:'Das Team verwalten',body:'Hier liegen Personalakten mit Arbeitsmodell und Urlaubsanspruch.',hint:'Den persönlichen Zugang zur Suite richtet die Verwaltung getrennt davon ein.'},
 {id:'dispatch',permission:'dispatch',href:'/dispatch?mode=month',target:'[data-tour="calendar-heading"]',title:'Einsätze im Monat planen',body:'Wechseln Sie zwischen Tag, Woche und Monat. Ein Klick auf einen Tag zeigt die Einsätze und legt neue an.',hint:'Überschneidungen mit Urlaub, anderen Einsätzen oder Geräten meldet die Suite beim Speichern.'},
 {id:'time',permission:'time',href:'/time',target:'[data-tour="time-heading"]',title:'Den Arbeitstag erfassen',body:'Auftrag wählen und „Arbeit starten“, danach Pause und Feierabend antippen. Vergessenes holen Sie mit „Zeit nachtragen“ nach.',hint:'Das geht auch ohne Netz. Am Ende des Tages prüfen Sie die Zeiten und geben sie ab.'},
 {id:'invoices',permission:'billing',href:'/invoices',target:records,title:'Rechnungen schreiben',body:'Eine Rechnung beginnt als Entwurf, meist direkt aus dem Auftrag. Die Akte zeigt, was vor der Ausstellung noch fehlt.',hint:'Ausgestellte Rechnungen bleiben unverändert. Fehler berichtigen Sie mit einer Korrektur.'},
 {id:'documents',permission:'documents',href:'/documents',target:records,title:'Unterlagen am richtigen Ort',body:'Legen Sie Pläne und Fotos am besten direkt beim Kunden oder Auftrag ab. Hier finden Sie alle Unterlagen über die Suche.',hint:'Neue Dateien werden zuerst auf Viren geprüft und sind bis dahin gesperrt.'},
 {id:'tasks',permission:'tasks',href:'/tasks',target:records,title:'Nichts vergessen',body:'Aufgabe mit Person und Datum festhalten und dem Auftrag zuordnen. Fällige Aufgaben erscheinen unter „Heute“.',hint:'Unter „Heute“ genügt ein Tipp auf den Kreis, wenn etwas erledigt ist. Ein paar Sekunden lang lässt er sich zurücknehmen.'},
 {id:'reports',permission:'reports',href:'/reports',target:'.page-heading',title:'Zahlen einordnen',body:'Zeitraum wählen. Jede Überschrift ist eine Antwort. Unter „Was noch fehlt“ steht, was für ein vollständiges Bild noch einzutragen ist.',hint:'Eine Lücke ist kein Nullwert.'},
 {id:'settings',permission:'admin',href:'/settings',target:'.page-heading',title:'Den Betrieb einrichten',body:'Betriebsdaten, Nummernkreise, Zugänge und fachliche Freigaben an einem Ort.',hint:'Ohne freigegebene Betriebs- und Steuerdaten bleiben Rechnungen Entwürfe.'},
 {id:'system',permission:'admin.technical',href:'/settings?tab=system',target:'.page-heading',title:'Dienste im Blick',body:'Hier sehen Sie, welche Dienste eingerichtet sind und welche fehlen. Hängende Vorgänge stehen unter „Verarbeitung“.',hint:'„Eingerichtet“ sagt nur, dass ein Dienst konfiguriert ist.'},
 {id:'usage',permission:'admin.integrations',href:'/settings?tab=usage',target:'.page-heading',title:'KI-Verbrauch im Blick behalten',body:'Kosten je Monat, Aufgabe und Modell. Zugang, Modelle und Kostengrenzen stellen Sie unter „Integrationen“ ein.',hint:'Das Öffnen dieser Übersicht löst keinen KI-Aufruf aus.'},
];
/** Short round: the areas a role works in every day. Everything else stays selectable. */
const daily:Record<string,string[]>={
 Owner:['orders','quotes','studio','invoices'],SuperAdmin:['orders','studio','settings','usage'],Office:['customers','quotes','orders','invoices'],
 Finance:['invoices','purchasing','reports'],Planner:['studio','orders','products'],Dispatcher:['dispatch','orders','time'],
 Workshop:['orders','time','stock'],Employee:['orders','time','documents'],HR:['team','time'],TaxAdvisor:['reports','documents'],TechAdmin:['system'],
};
export const TOUR_VERSION=4;
export function tourSteps(permissions:string[],role?:string):TourStep[]{
 const visible=work.filter(s=>permissions.includes(s.permission!)||permissions.includes(s.permission!+'.read'));
 const chosen=daily[role??'']??visible.slice(0,4).map(s=>s.id);
 return[
  {id:'welcome',core:true,title:'Willkommen bei Schubert',body:'Ein kurzer Rundgang durch die Bereiche, mit denen Sie arbeiten.',hint:'Sie können jederzeit unterbrechen. Unter „Hilfe & Einführung“ geht es an derselben Stelle weiter.'},
  {id:'today',core:true,href:'/',target:'[data-tour="today-heading"]',title:'Ihr Start in den Arbeitstag',body:'„Heute“ sagt in einem Satz, was auf Sie wartet. Darunter stehen Ihre Aufgaben, Termine und zuletzt bearbeitete Vorgänge.',hint:'Oben suchen Sie nach Kunden, Aufträgen oder Tätigkeiten wie „Angebot anlegen“. Am Handy stehen alle Bereiche unter „Mehr“.'},
  ...visible.map(s=>({...s,core:chosen.includes(s.id)})),
  {id:'assistant',core:true,href:'/',target:'.assistant-trigger',title:'Fragen Sie den Assistenten',body:'Er kennt die geöffnete Seite, findet Vorgänge und bereitet Entwürfe vor. Schreiben Sie einfach, was Sie brauchen.',hint:'Gespeichert wird erst, wenn Sie einen Vorschlag übernehmen. Freigeben, versenden und buchen können nur Sie.'},
  {id:'help',core:true,href:'/help',target:'[data-tour="help-search"]',title:'Hilfe, wenn Sie sie brauchen',body:'Suchen Sie nach einem Stichwort oder wählen Sie ein Thema. Das Fragezeichen oben erklärt die Seite, auf der Sie gerade sind.',hint:'Von hier aus können Sie die Einführung fortsetzen oder neu starten.'},
  {id:'appearance',core:true,href:'/account',title:'Zum Schluss: Ihre Darstellung',body:'Wählen Sie Farbe sowie Hell oder Dunkel. Die Vorschau zeigt sofort, wie es aussieht.',hint:'Die Auswahl gilt nur für Sie und lässt sich später ändern.'}
 ];}
/** Index of the next or previous station within the chosen round. */
export function tourNeighbour(steps:TourStep[],index:number,direction:1|-1,scope:TourScope){
 let next=index+direction;
 while(next>0&&next<steps.length-1&&scope==='short'&&!steps[next].core)next+=direction;
 return Math.max(0,Math.min(steps.length-1,next));
}
/** Keep a paused tour attached to its original station after stations were added. */
export function tourResumeIndex(permissions:string[],progress:{guide_version?:number;step?:number}|null|undefined){
 const steps=tourSteps(permissions),saved=Math.max(0,progress?.step??0),version=progress?.guide_version;
 if(version===TOUR_VERSION)return Math.min(saved,steps.length-1);
 if(version!==2&&version!==3)return 0;
 const can=(id:string)=>{const station=work.find(s=>s.id===id)!;return permissions.includes(station.permission!)||permissions.includes(station.permission!+'.read');};
 const visible=version===2
  ?['customers','orders','studio','time','invoices','team','stock','documents','usage'].filter(can).slice(0,3)
  :work.map(s=>s.id).filter(id=>id!=='system'&&can(id));
 const id=['welcome','today',...visible,'help','appearance'][saved];
 return Math.max(0,steps.findIndex(s=>s.id===id));
}
export interface TourRect {x:number;y:number;width:number;height:number;}
export function tourPosition(target:TourRect|null,panel:{width:number;height:number},viewport:{width:number;height:number}){
 const gap=18,pad=16,w=Math.min(panel.width,viewport.width-2*pad),h=Math.min(panel.height,viewport.height-2*pad);
 const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(v,Math.max(min,max)));
 const center={x:(viewport.width-w)/2,y:(viewport.height-h)/2};
 const candidates=target?[{x:target.x,y:target.y+target.height+gap},{x:target.x,y:target.y-h-gap},{x:target.x+target.width+gap,y:target.y},{x:target.x-w-gap,y:target.y}]:[];
 const fits=(p:{x:number;y:number})=>p.x>=pad&&p.y>=pad&&p.x+w<=viewport.width-pad&&p.y+h<=viewport.height-pad;
 const point=candidates.map(p=>({x:clamp(p.x,pad,viewport.width-w-pad),y:p.y})).find(fits)??center;
 return{left:clamp(point.x,pad,viewport.width-w-pad),top:clamp(point.y,pad,viewport.height-h-pad)};
}

/** Phones, upright or lying: the card docks to an edge there instead of standing beside its target. */
export const tourDocks=(viewport:{width:number;height:number})=>viewport.width<=760||viewport.height<=520;
/** Lying on its side a phone has width to spare and no height: the card stands beside what it explains there. */
export const tourBeside=(viewport:{width:number;height:number})=>viewport.height<=520&&viewport.width>=600;
export type TourSide='top'|'bottom'|'left'|'right';
/**
 * Place a docked card where it leaves more of the target in view, by default at the bottom or right, near the thumb.
 * `keep` holds the side while the card grows under the finger. The highlight ends where the card begins.
 */
export function tourDock(target:TourRect|null,panel:{width:number;height:number},viewport:{width:number;height:number},keep?:TourSide){
 const edge=8,gap=12,beside=tourBeside(viewport),whole={left:0,top:0,right:viewport.width,bottom:viewport.height};
 const free:Record<TourSide,typeof whole>={bottom:{...whole,bottom:viewport.height-panel.height-edge-gap},top:{...whole,top:panel.height+edge+gap},right:{...whole,right:viewport.width-panel.width-edge-gap},left:{...whole,left:panel.width+edge+gap}};
 const seen=(side:TourSide):TourRect|null=>{if(!target)return null;const room=free[side],x=Math.max(target.x,room.left),y=Math.max(target.y,room.top),width=Math.min(target.x+target.width,room.right)-x,height=Math.min(target.y+target.height,room.bottom)-y;return width>0&&height>0?{x,y,width,height}:null;};
 const area=(box:TourRect|null)=>box?box.width*box.height:0,[first,second]:TourSide[]=beside?['right','left']:['bottom','top'];
 const side=keep&&(keep===first||keep===second)?keep:area(seen(second))>area(seen(first))?second:first;
 const left=side==='left'?edge:side==='right'?viewport.width-panel.width-edge:(viewport.width-panel.width)/2,top=beside?(viewport.height-panel.height)/2:side==='top'?edge:viewport.height-panel.height-edge;
 return{side,left:Math.max(edge,left),top:Math.max(edge,top),rect:seen(side)};
}
