// What happens before each help picture. The keys are the guide ids of apps/web/src/lib/client/help-content.ts,
// one function per step. A function prepares the page and returns what to highlight: a selector, a locator or a list of
// them (their union), or {show, pad, still}. `still` keeps the scroll position.
//
// Steps of one guide share the page, so a form opened in step 1 is still open in step 2. Nothing binding is confirmed:
// the recipes stop before the last click, so the same demo data serves the next run too.
const heading='.page-heading',primary='.page-heading-actions .btn.primary',next='.record-head .next, .quote-progress, .next-step';
const menu=async t=>{if(t.phone)await t.tap('.mobile-nav button:last-child');};
/** „Weitere Schritte“ holds what has no room in the head of a record. */
const more=t=>t.button(/^Weitere Schritte/);
const dialog='dialog[open], .modal, [role=dialog]';
const field=(t,label)=>t.seen(t.page.locator('.field, label, fieldset').filter({has:t.page.getByLabel(label)}));
const chooseCustomer=async(t,label,word)=>{await t.page.getByLabel(label).first().click();await t.page.keyboard.type(word);await t.settle(500);await t.page.keyboard.press('Enter');await t.settle();};


/** The studio opens with the plan in the middle; its four steps stand in the head. */
const studio=async(t,plan,step)=>{await t.open('studio?q='+plan,plan,1200);if(step)await t.tap(`.planning-steps button:nth-of-type(${step}), .planning-steps li:nth-child(${step}) button`,900);};
const projectMenu=async(t,entry)=>{await t.tap('#studio-project-actions',400);return t.word(entry);};
const add=async(t,entry)=>{await t.tap('#studio-add-element',400);return t.word(entry);};
/** The switch from the drawing to the room. */
const view=t=>t.word(/^\s*3D\s*$/);
/** Without a graphics card the room takes a few seconds to appear. */
const view3d=async t=>{t.page.setDefaultTimeout(20000);await t.tap(view(t),3500);};
/** The panel stands beside the plan; on the phone it is a sheet from below. */
const panel=(t,inside)=>t.seen(t.page.locator('.workbench-panel, dialog[open]').locator(inside));
/** The heading of a part in the studio panel together with what belongs to it. */
const part=(t,title)=>t.seen(t.page.locator('.workbench-panel, dialog[open]').locator('section, .group, .inspector-section').filter({has:t.page.getByRole('heading',{name:title})}));
const editor=(t,title)=>t.seen(t.page.locator(dialog).locator('section, fieldset').filter({has:t.page.getByRole('heading',{name:title})}));
/** A photo of a slab, drawn from the stone of the catalog: standing in the yard, or already straightened. */
const slabPicture=async(t,standing)=>Buffer.from(await t.page.evaluate(async standing=>{
 const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=standing?1000:800;const paint=canvas.getContext('2d');
 paint.fillStyle='#b9b6ae';paint.fillRect(0,0,1400,1000);paint.fillStyle='#8f8b82';paint.fillRect(0,820,1400,180);
 const stone=document.createElement('canvas');stone.width=1400;stone.height=800;const grain=stone.getContext('2d');grain.fillStyle='#2f3236';grain.fillRect(0,0,1400,800);let seed=7;const chance=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let n=0;n<52000;n++){const light=30+chance()*70;grain.fillStyle=`rgb(${light} ${light+3} ${light+8} / ${.25+chance()*.5})`;grain.fillRect(chance()*1400,chance()*800,1+chance()*4,1+chance()*3);}
 grain.filter='blur(5px)';for(let n=0;n<9;n++){grain.strokeStyle=`rgb(205 212 220 / ${.08+chance()*.16})`;grain.lineWidth=3+chance()*13;grain.beginPath();let y=chance()*800;grain.moveTo(-20,y);for(let x=0;x<=1420;x+=140){y+=-60+chance()*90;grain.lineTo(x,y);}grain.stroke();}
 if(standing){for(let x=0;x<1176;x++)paint.drawImage(stone,x/1176*1400,0,1400/1176,800,112+x,80,1.6,840);}else paint.drawImage(stone,0,0);
 return canvas.toDataURL('image/jpeg',.86).split(',')[1];
},standing),'base64');
/** The answer of the assistant without a paid call: the pictures show an example conversation. */
const replies=async(t,...answers)=>{t.pretend('*',{ai:{available:true,message:'Assistent und Planungshilfen sind bereit.'}});await t.page.route('**/api/v1/ai/chat',route=>route.fulfill({json:{ok:true,result:answers.length>1?answers.shift():answers[0]}}));};
const openAssistant=async t=>{await t.tap(t.button('Assistent'),700);const chat=t.page.locator('#assistant-drawer').getByRole('button',{name:/^Chat(?: · \d+)?$/});if(await chat.count())await t.tap(chat);};
const say=async(t,text)=>{await t.page.locator('#assistant-message').fill(text);};
const send=async t=>{await t.tap(t.button(/^Senden$/,t.page.locator('#assistant-drawer')),900);};
const reply=t=>t.seen(t.page.locator('.chat-message.assistant').last());

/** An approved order of slabs that are kept in stock, so that a delivery can be booked. */
const delivery=async t=>{
 await t.go('/purchase-orders');if(await t.page.getByText('Granitplatten für').count())return;
 const supplier_id=await t.idOf('suppliers',''),order_id=await t.idOf('orders','Hartmann'),product_id=await t.idOf('products','Hartmann');
 const order=await t.command('purchasing.order.create',{title:'Granitplatten für Familie Hartmann',supplier_id,order_id,currency:'EUR',delivery_date:new Date(Date.now()+2*86400000).toISOString().slice(0,10),lines:[{description:'Granitplatte dunkel, 30 mm, poliert',quantity:'9',unit:'m2',unit_price:'148',tax_rate:'19',product_id}]});
 await t.command('purchasing.order.approve',{},order.id,order.version);
};

/** A job that got stuck, the way it looks when a service was away. */
const jobs=async(t,list='jobs')=>{const id=await t.idOf(list,'').catch(cause=>{if(list!=='jobs')throw cause;});if(!id)return jobs(t,'jobs?status=completed');t.pretend(id,{status:'failed',attempts:3,job_type:'business.pdf',name:'Bestellung als PDF',last_error:'Der Dienst für PDF-Dateien war nicht erreichbar.'});t.jobList=list;return id;};

export const recipes={
 orientation:{steps:[
  async t=>{await t.go('/');if(t.phone)await menu(t);return t.phone?'.side-nav':'.side-nav';},
  async t=>{await t.go('/');await t.tap('.workspace-search-trigger');await t.page.keyboard.type('Hartmann');await t.settle(700);return{show:'.workspace-search-dialog',still:true,pad:2};},
  async t=>{await t.go('/orders');return t.phone?t.seen('main .mobile-record'):t.seen('main tbody tr');},
  async t=>{await t.go('/orders');if(t.phone){await menu(t);return t.link(/Hilfe/);}return t.link('Hilfe zu dieser Seite');},
 ]},
 lists:{steps:[
  async t=>{await t.go('/orders');return'.marks';},
  async t=>{if(t.phone)await t.tap('.record-filter-toggle');return t.phone?'.looks.narrow':'.looks.wide';},
  async t=>{await t.go('/orders');if(t.phone)return t.seen('main .mobile-record');await t.tap(t.seen('main tbody tr button.icon-button'));return'aside.preview';},
  async t=>{await t.go('/orders?assigned_to=');await t.tap('.record-filter-toggle');const save=t.page.locator('summary').filter({hasText:'als Ansicht speichern'});await t.tap(save);return t.page.locator('details').filter({has:save});},
 ]},
 states:{role:'OFFICE',steps:[
  async t=>{await t.open('quotes','Hartmann');await t.tap(t.button(/^Bearbeiten|^Angebot bearbeiten/));return t.button('Speichern');},
  async t=>{const id=await t.idOf('quotes','Hartmann');t.pretend(id,{status:'approved'});await t.walk('/quotes/'+id);return t.button('Version veröffentlichen');},
  async t=>{await t.go('/quotes');return t.phone?t.seen('main .mobile-record'):t.seen('main tbody tr');},
 ]},
 feedback:{role:'SUPERADMIN',prepare:async t=>{await t.go('/settings?tab=feedback');const box=t.page.getByLabel('Feedback-Button für das Team anzeigen');if(!await box.isChecked()){await box.check();await t.tap(t.button('Einstellung speichern'),1200);}},steps:[
  async t=>{await t.go('/');if(t.phone)await menu(t);return t.button(/Feedback/);},
  async t=>{await t.tap(t.button(/Feedback/),600);const text=t.seen(t.page.locator('dialog.feedback-dialog textarea'));await text.fill('Beim Anlegen einer Anfrage finde ich das Feld für den Wunschtermin nicht. Erwartet hätte ich es gleich oben.');return text;},
  async t=>{const more=t.seen(t.page.locator('dialog.feedback-dialog summary').filter({hasText:'Kontext'}));await t.tap(more);return t.page.locator('dialog.feedback-dialog details').filter({hasText:'Kontext ansehen'});},
 ]},

 customer:{role:'OFFICE',steps:[
  async t=>{await t.go('/customers');return'.search-field';},
  async t=>primary,
  async t=>{await t.open('customers','Hartmann');return t.phone?t.seen(t.page.locator('.record-head,.page-heading').getByRole('link',{name:/Anfrage anlegen/}).or(t.page.getByRole('button',{name:/Anfrage anlegen/}))):t.seen(t.page.getByRole('link',{name:/Anfrage anlegen/}).or(t.page.getByRole('button',{name:/Anfrage anlegen/})));},
  async t=>{await t.open('inquiries','Hartmann');return t.word(/Angebot aus Anfrage anlegen/);},
  async t=>{await t.open('customers','Hartmann');return t.panel('Aktuelle Vorgänge');},
 ]},
 sales:{role:'OFFICE',steps:[
  async t=>{await t.go('/quotes');return primary;},
  async t=>{await t.open('quotes','Hartmann');await t.tap(t.button(/^Bearbeiten|^Angebot bearbeiten/));return t.seen(t.page.getByText(/^Optional/).first());},
  async t=>{await t.open('quotes','Hartmann');return'.quote-progress';},
  async t=>{const id=await t.idOf('quotes','Lenz');t.pretend(id,{status:'published'});await t.walk('/quotes/'+id);return t.button('Annahme dokumentieren');},
 ]},
 'plan-quote':{steps:[
  async t=>{await studio(t,'Seidel');return projectMenu(t,/Angebot erstellen/);},
  async t=>{await t.tap(t.word(/Angebot erstellen/),2500);return{show:t.seen('#line-description-0'),pad:10};},
  async t=>{const lines=t.page.locator('textarea[id^=line-description-]');return{show:lines.nth(await lines.count()-2),pad:10};},
 ]},
 portal:{role:'OWNER',prepare:async t=>{
  // One customer with an access and a plan of their own.
  await t.open('customers','Sommer');if(await t.page.getByRole('button',{name:/^Sperren/}).count())return;const customer=new URL(t.page.url()).pathname.split('/')[2];
  await t.command('portal.access.create',{customer_id:customer,contact_name:'Maria Sommer',password:`Beispiel-${Date.now()}-Portal`,identity_assurance:'individual_session'});
  const plan=await t.idOf('studio?q=Sommer','Sommer');await t.command('planning.project.assign',{name:'Herzform · Familie Sommer',customer_id:customer,order_id:null},plan,1);
 },steps:[
  async t=>{await t.open('customers','Seidel');return t.button('Portalzugang anlegen');},
  async t=>{const id=await t.idOf('quotes','Hartmann');t.pretend(id,{status:'published'});await t.walk('/quotes/'+id);return t.panel('Kundenportal');},
  async t=>{const id=await t.idOf('customers','Sommer');t.pretend('*',{portal_designs:[{revision_id:'stand',revision_number:2,planned_at:new Date().toISOString(),variant_id:'variante',variant_name:'Gestaltungsentwurf',project_id:'planung',name:'Herzform · Familie Sommer'}]});await t.walk('/customers/'+id);return t.word(/Entwurf zeigen/);},
  async t=>{await t.open('customers','Sommer');return t.word(/Nachrichten und E-Mails/);},
  async t=>{await t.open('customers','Sommer');return t.word(/^\s*Sperren/);},
 ]},
 change:{role:'OFFICE',steps:[
  async t=>{await t.go('/change-orders');return primary;},
  async t=>{await t.tap(primary,600);return t.button(/Position hinzufügen/);},
  async t=>{await t.open('change-orders','Hartmann');return t.button('Nachtrag beauftragen');},
 ]},
 orders:{steps:[
  async t=>{await t.open('orders','Hartmann');return next;},
  async t=>{if(t.phone){await t.tap(more(t));return t.seen(t.page.getByRole('menuitem',{name:/Zuständigkeit/}).or(t.page.getByRole('button',{name:/Zuständigkeit/})));}return t.button(/Zuständigkeit & Termin/);},
  async t=>{await t.open('orders','Hartmann');return'.registers';},
  async t=>t.panel('Verlauf'),
  async t=>{await t.go(new URL(t.page.url()).pathname+'?tab=services');return t.seen('.file-grid > .stack');},
 ]},
 assignment:{role:'EMPLOYEE',prepareRole:'OWNER',prepare:async t=>{
  // The person of the test account needs work for today.
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(new Date()),order=await t.idOf('orders','Hartmann'),person=await t.idOf('team?q=Employee','Jona Muster');
  await t.go('/dispatch?mode=day');if(await t.page.getByText('Aufmaß Küche').count())return;
  await t.command('workforce.dispatch.create',{title:'Aufmaß Küche',employee_id:person,order_id:order,starts_at:day+'T18:00:00Z',ends_at:day+'T20:00:00Z',location:'Beispielstraße 20, 85049 Ingolstadt'}).then(plan=>t.command('workforce.dispatch.confirmed',{},plan.id,plan.version));
 },steps:[
  async t=>{await t.go('/');return t.seen('main .field .body');},
  async t=>t.button(/beginnen/i),
  async t=>{await t.tap(t.link('Einsatz ansehen'),900);return t.button(/^Foto$/);},
 ]},
 dispatch:{role:'DISPATCHER',prepareRole:'OWNER',prepare:async t=>{
  // Something has to be open, otherwise nothing lies in the tray.
  await t.go('/work-packages?q=Zuschnitt');if(await t.page.getByText('Zuschnitt Arbeitsplatte').count())return;
  await t.command('projects.package.create',{name:'Zuschnitt Arbeitsplatte',order_id:await t.idOf('orders','Hartmann'),kind:'cutting',planned_hours:'4',planned_quantity:'4',unit:'h'});
 },steps:[
  async t=>{await t.go('/dispatch?mode=week');return[t.button('Tag'),t.button('Monat')];},
  async t=>{const open=t.page.getByRole('button',{name:/Arbeit(en)? ohne Termin(?! einklappen)/}).filter({visible:true});if(await open.count())await t.tap(open);return t.seen('.tray');},
  async t=>{await t.tap('.tray .assign',900);return[t.seen('.modal .when'),t.seen('.modal .people .candidate')];},
  async t=>{const id=await t.idOf('dispatch?view=list','Aufmaß Küche');t.pretend(id,{status:'draft'});await t.walk('/dispatch?mode=day');await t.tap(t.page.getByRole('button',{name:/Aufmaß Küche.*zuweisen/}),900);return t.button(/Einsatz bestätigen/);},
 ]},
 handover:{steps:[
  async t=>{await t.open('orders','Bergmann');await t.go(new URL(t.page.url()).pathname+'?tab=acceptance');return t.word(/Lieferschein anlegen/);},
  async t=>t.word(/Abnahme vorbereiten/),
  async t=>{await t.go('/defects');return primary;},
 ]},

 memorial:{steps:[
  async t=>{await t.go('/studio',900);return t.word(/Grabmalstudio/);},
  async t=>{await studio(t,'Seidel',t.phone?0:1);return{show:t.seen(t.page.locator('.canvas-panel svg text').filter({hasText:/^800$/})),pad:12};},
  async t=>{await studio(t,'Seidel',2);return panel(t,'textarea');},
  async t=>{await studio(t,'Seidel',3);return part(t,'Vor der Fertigung klären');},
 ]},
 room:{steps:[
  async t=>{await t.go('/studio',900);await t.tap(t.word(/Raum & Naturstein/));return t.word(/Raum & Naturstein/);},
  async t=>{await studio(t,'Bergmann');await add(t,/Bad einrichten/);return[t.word(/^\s*Raum\s/),t.word(/Tür \/ Fenster/)];},
  async t=>t.word(/Bad einrichten/),
  async t=>{if(!t.phone){await studio(t,'Arbeitsplatte',2);return t.seen('.workbench-panel');}
   await studio(t,'Arbeitsplatte');const plan=await t.seen('.canvas-panel svg').boundingBox();await t.page.touchscreen.tap(plan.x+plan.width*.4,plan.y+plan.height*.34);await t.settle(600);return t.seen('.selection-bar');},
  async t=>{await studio(t,'Waschtisch');await view3d(t);return view(t);},
 ]},
 stonework:{steps:[
  async t=>{await studio(t,'Arbeitsplatte');await t.tap(await add(t,/Baugruppe/),600);return{show:t.seen('.assembly-choice'),pad:4};},
  async t=>{await t.tap(t.word(/^\s*Treppe/),900);return t.word(/In den Plan setzen/);},
  async t=>{await studio(t,'Seidel',1);return part(t,'Kanten');},
  async t=>{await studio(t,'Arbeitsplatte',4);return t.word(/^\s*Werkliste/);},
 ]},
 slab:{steps:[
  async t=>{await studio(t,'Seidel',1);await t.tap(t.word(/Plattenfoto hinzufügen/),700);return t.seen(t.page.locator('.bench.drop'));},
  async t=>{await t.page.locator('dialog[open] input[type=file]').first().setInputFiles({name:'platte.jpg',mimeType:'image/jpeg',buffer:await slabPicture(t,true)});await t.settle(900);return t.seen('.slab-photo');},
  async t=>{
   // A picture that already lies with the plan, as it would after the upload.
   t.pretend('*',{plan_images:[{id:'platte',version_id:'platte',status:'available',mime_type:'image/jpeg',name:'Platte Impala 2800 x 1600 mm.jpg'}]});const flat=await slabPicture(t,false);await t.page.route('**/api/v1/document-versions/platte/image',route=>route.fulfill({contentType:'image/jpeg',body:flat}));
   const id=await t.idOf('studio?q=Seidel','Seidel');await t.walk('/studio/'+id,900);await t.tap('.planning-steps button:nth-of-type(1)',900);await t.tap(t.word(/Plattenfoto hinzufügen/),700);await t.tap(t.page.locator('dialog[open] ul button'),900);return t.seen('.slab-plan');},
  // Another plan: the first one now holds a photo that was never uploaded.
  async t=>{await studio(t,'Sommer');await view3d(t);return view(t);},
 ]},
 'show-plan':{steps:[
  async t=>{await studio(t,'Seidel');await view3d(t);return t.seen('.three-save');},
  async t=>{await studio(t,'Seidel',4);await t.tap(t.word(/Link erstellen/),900);return t.seen(t.page.locator('.share-dialog').getByRole('button',{name:'Link erstellen'}));},
  async t=>{await t.tap(t.page.locator('.share-dialog').getByRole('button',{name:'Link erstellen'}),2500);await t.page.locator('.share-dialog input[readonly]').first().evaluate(input=>{input.value='https://suite.beispiel.de/ansicht/7Kq2';});return t.word(/Weitergeben|Link kopieren/,t.page.locator('.share-dialog'));},
  async t=>t.word(/^\s*Sperren/,t.page.locator('.share-dialog')),
 ]},
 'plan-files':{steps:[
  async t=>{await studio(t,'Seidel',4);return part(t,'Planungsunterlagen');},
  async t=>part(t,'Dateien für Werkstatt und CAD'),
  async t=>{await studio(t,'Seidel');await view3d(t);if(t.phone)await t.tap('.camera-toggle');return t.word(/3D-Datei/);},
 ]},
 versions:{prepare:async t=>{
  await studio(t,'Seidel');await t.tap(await projectMenu(t,/Varianten & Stände/),900);if(await t.page.getByText('Heller Stein').count())return;
  await t.page.locator('#new-variant-name').fill('Heller Stein');await t.tap(t.button('Anlegen'),2500);
 },steps:[
  async t=>{await studio(t,'Seidel');await t.tap(await projectMenu(t,/Varianten & Stände/),900);return panel(t,'form.create');},
  async t=>{await studio(t,'Seidel');await t.tap(await projectMenu(t,/Varianten vergleichen/),2500);return t.word(/Diese Variante nehmen/);},
  async t=>{await studio(t,'Seidel');await t.tap(await projectMenu(t,/Varianten & Stände/),900);return t.button(/Aktuellen Stand benennen/);},
  async t=>{await studio(t,'Seidel',4);return t.word(/Fotorealistisches Bild erstellen/);},
  async t=>{await studio(t,'Seidel');return projectMenu(t,/Inschriften prüfen/);},
 ]},

 finance:{role:'OWNER',steps:[
  async t=>{await t.open('orders','Hartmann');await t.tap(t.page.locator('main a.register').filter({hasText:/^\s*Rechnung/}),700);return t.word(/Rechnungsentwurf anlegen/);},
  async t=>{await t.open('invoices','Hartmann');return t.button('Entwurf prüfen');},
  async t=>{const id=await t.idOf('invoices','Hartmann');t.pretend(id,{status:'validated'});await t.walk('/invoices/'+id);return t.button('Rechnung ausstellen');},
  async t=>{const id=await t.idOf('invoices','Seidel');t.pretend(id,{status:'issued',number:'RE-2026-0042'});await t.walk('/invoices/'+id);if(await t.page.getByRole('button',{name:'Korrektur erstellen'}).filter({visible:true}).count()===0)await t.tap(more(t));return t.word(/Korrektur erstellen/);},
 ]},
 payments:{role:'FINANCE',steps:[
  async t=>{await t.go('/payments');return primary;},
  async t=>{await t.open('payments','');return t.button('Zahlung zuordnen');},
  async t=>t.panel('Wofür das Geld verwendet ist'),
  async t=>{await t.go('/payments');if(t.phone)await t.tap('.section-trigger');return t.link(/^Offene Forderungen/);},
 ]},
 datev:{role:'OWNER',steps:[
  async t=>{await t.go('/settings?tab=finance');return[field(t,'DATEV-Beraternummer'),field(t,'DATEV-Mandantennummer')];},
  async t=>{await t.open('datev','Hartmann');return t.button(/Geprüften Stapel/);},
  async t=>t.word(/DATEV-Paket herunterladen/),
 ]},

 purchasing:{role:'OWNER',prepare:delivery,steps:[
  async t=>{await t.go('/purchase-orders');return primary;},
  async t=>{await t.open('purchase-orders','Naturstein');return t.button('Bestellstand freigeben');},
  async t=>{const id=await t.idOf('purchase-orders','Hartmann');t.pretend(id,{status:'approved'});await t.walk('/purchase-orders/'+id);if(await t.page.getByRole('button',{name:/Lieferzusage/}).filter({visible:true}).count()===0)await t.tap(more(t));return t.word(/Lieferzusage/);},
  async t=>{await t.open('purchase-orders','Granitplatten');return t.word(/Wareneingang buchen/);},
 ]},
 'goods-receipt':{role:'WORKSHOP',prepareRole:'OWNER',prepare:delivery,steps:[
  async t=>{await t.go('/purchase-orders');return t.phone?t.seen('main .mobile-record'):t.seen('main tbody tr');},
  async t=>{await t.open('purchase-orders','Granitplatten');return t.word(/Wareneingang buchen/);},
  async t=>{await t.tap(t.word(/Wareneingang buchen/),900);return t.word(/Neue Platte oder neuen Artikel/);},
  async t=>t.phone?t.word(/Foto aufnehmen/):t.word(/^\s*Datei auswählen\s*$/),
  async t=>{await t.open('purchase-orders','Granitplatten');return t.panel('Bestellte Positionen');},
 ]},
 'supplier-invoice':{role:'OWNER',steps:[
  async t=>{await t.go('/supplier-invoices');await t.tap(primary,900);return t.word(/Original hochladen/).locator('xpath=ancestor::*[self::section or self::fieldset or self::div][.//input[@type="file"]][1]');},
  async t=>{const id=await t.idOf('supplier-invoices','Hartmann');t.pretend(id,{status:'needs_review'});await t.walk('/supplier-invoices/'+id);return t.panel('Angaben');},
  async t=>t.word(/Sachlich und rechnerisch freigeben/),
 ]},
 inventory:{role:'WORKSHOP',steps:[
  async t=>{await t.go('/stock');if(t.phone)await t.tap(t.button(/Filter|Größe/),500);return[t.seen(t.page.getByLabel('Länge des Werkstücks in Millimetern')),t.seen(t.page.getByLabel('Breite des Werkstücks in Millimetern'))];},
  async t=>{await t.open('stock','Granitplatte');return t.word(/Material reservieren/);},
  async t=>{await t.tap(more(t));return[t.word(/Bewegung/),t.word(/Zuschnitt/)];},
 ]},
 count:{role:'WORKSHOP',prepare:async t=>{
  // A running count of the whole stock, next to the drafts of the demo data.
  await t.go('/inventory');if(await t.page.getByText('Jahresinventur').count())return;
  const count=await t.command('inventory.count.create',{name:'Jahresinventur',count_date:new Date().toISOString().slice(0,10)});await t.command('inventory.count.prepare',{},count.id,count.version);
 },steps:[
  async t=>{await t.open('inventory','Hartmann');return t.button('Zählung starten');},
  async t=>{await t.open('inventory','Jahresinventur');return t.panel('Bestand zählen');},
  async t=>t.word(/Inventur abschließen/),
 ]},

 time:{role:'EMPLOYEE',steps:[
  async t=>{await t.go('/time');return t.button('Arbeit starten');},
  async t=>t.button('Zeit nachtragen'),
  async t=>t.word(/Tag prüfen & abgeben/),
 ]},
 leave:{role:'EMPLOYEE',prepare:async t=>{
  await t.go('/leave');if(await t.page.locator('main tbody tr').count())return;
  const day=plus=>new Date(Date.now()+plus*86400000).toISOString().slice(0,10);
  await t.command('workforce.leave.create',{kind:'vacation',starts_on:day(40),ends_on:day(44),days:'5'});
 },steps:[
  async t=>{await t.go('/leave');return primary;},
  async t=>t.phone?t.seen('main .record-cards li, main .mobile-record, main .empty'):t.seen('main tbody tr, main .empty'),
  async t=>{const id=await t.idOf('leave','');t.pretend(id,{status:'approved'});await t.walk('/leave/'+id);return t.seen('main .record-head');},
 ]},
 review:{role:'OWNER',prepareRole:'EMPLOYEE',prepare:async t=>{
  // A plain working day of the test employee, handed in once.
  const day=new Date(Date.now()-3*86400000).toISOString().slice(0,10),already=cause=>{if(!/OVERLAP|TIME_EMPTY|überschneid|bereits/i.test(cause.message))throw cause;};
  await t.command('workforce.time.manual',{started_at:day+'T06:30:00Z',ended_at:day+'T15:00:00Z',break_started_at:day+'T11:00:00Z',break_minutes:'30',order_id:await t.idOf('orders','Hartmann'),activity:'workshop',reason:'Am Abend nachgetragen'}).then(()=>t.command('workforce.time.submit',{date:day})).catch(already);
 },steps:[
  async t=>{await t.go('/time');return t.word(/Teamzeiten prüfen/);},
  async t=>{await t.go('/time?tab=review');return t.seen('main .entry');},
  async t=>{await t.tap(t.button(/^(Ansehen|Prüfen)/),600);return t.seen(t.page.locator('.modal .modal-footer'));},
 ]},
 team:{role:'OWNER',steps:[
  async t=>{await t.go('/team');return primary;},
  async t=>{await t.open('team','Anna Beispiel');return t.panel('Angaben');},
  async t=>{await t.go('/work-calendars');await t.tap(primary,900);await t.page.getByLabel(/^Bezeichnung/).fill('Bayern 2027');const region=t.page.getByLabel(/^Feiertagsregion/).filter({visible:true}).first();await region.fill('Bayern');await region.press('Enter');await t.page.getByLabel(/^Jahr/).fill('2027');return t.word(/Gesetzliche Feiertage einsetzen/);},
  async t=>{await t.go('/settings?tab=users');return t.button('Persönlichen Zugang anlegen');},
 ]},

 documents:{steps:[
  async t=>{await t.open('orders','Hartmann');return t.word(/Datei hinzufügen/);},
  async t=>{await t.go('/documents');return t.phone?t.seen('main .mobile-record'):t.seen('main tbody tr');},
  async t=>'.search-field',
 ]},
 reports:{steps:[
  async t=>{await t.go('/reports',900);return t.seen('.marks');},
  async t=>t.seen('main .views'),
  async t=>t.word(/^\s*Was noch fehlt/),
 ]},

 assistant:{steps:[
  async t=>{await replies(t,{text:'Gern. Zwei Angaben fehlen mir noch, dann bereite ich den Entwurf vor.',missingInputs:['Welcher Stein ist gewünscht?','Bis wann soll das Angebot gelten?'],clarifications:[{question:'Welcher Stein ist gewünscht?',kind:'choice',options:['Impala','Alta','Noch offen']},{question:'Bis wann soll das Angebot gelten?',kind:'text',options:[]}],assumptions:['Lieferung bedeutet Anlieferung und Aufstellen auf dem Friedhof.']},{text:'Der Entwurf ist vorbereitet. Den Preis der Stele tragen Sie selbst ein.',proposal:{id:'beispiel',status:'pending',proposedCommands:[{name:'sales.quote.create',payload:{title:'Stele Impala · Familie Berger',valid_until:'2027-03-31',notes:'Stele 60 × 90 × 16 cm aus Impala, Lieferung im März.'}}]}});await t.go('/orders');await t.walk('/quotes');if(t.phone)return t.button('Assistent');return t.button('Assistent');},
  async t=>{await openAssistant(t);await say(t,'Angebot für Familie Berger: Stele 60 × 90 × 16 cm, Lieferung im März.');return t.seen('#assistant-message');},
  async t=>{await send(t);return[t.seen(t.page.locator('.chat-message.assistant').last().getByText('Noch zu klären').locator('..')),t.seen(t.page.locator('.chat-message.assistant').last().getByText('Welcher Stein ist gewünscht?').locator('..'))];},
  async t=>{await say(t,'Impala, gültig bis 31. März.');await send(t);const take=t.word(/Vorschlag übernehmen/);return take;},
 ]},
 'assistant-files':{steps:[
  async t=>{await replies(t,{text:'Ich habe diese Angaben gelesen: Höhe 90 cm, Breite 60 cm, Stärke 16 cm. Die zweite Zeile der Inschrift ist unscharf. Heißt es dort „1948“ oder „1943“?',missingInputs:['Heißt es dort „1948“ oder „1943“?'],clarifications:[{question:'Heißt es dort „1948“ oder „1943“?',kind:'choice',options:['1948','1943']}]});await t.go('/orders');await t.walk('/inquiries');await openAssistant(t);return t.button(/Foto \/ PDF/);},
  async t=>{await say(t,'Lies die Maße ab und bereite eine Planung vor.');return t.seen('#assistant-message');},
  async t=>{await send(t);return reply(t);},
 ]},
 'assistant-plan':{steps:[
  async t=>{await replies(t,{text:'Ich setze vier Blockstufen vor die Tür: 1.200 mm breit, je 160 mm hoch, Trittflächen gestockt. Maße und Wortlaut der übrigen Teile bleiben, wie sie sind.'});await t.walk('/studio/'+await t.idOf('studio?q=Bergmann','Bergmann'),1200);await t.tap('#studio-more');return t.word(/KI für diesen Schritt/);},
  async t=>{await t.tap(t.word(/KI für diesen Schritt/),900);await say(t,'Setze eine Treppe mit vier Stufen und gestockten Trittflächen vor die Tür.');return t.seen('#assistant-message');},
  async t=>{await send(t);return reply(t);},
 ]},

 company:{steps:[
  async t=>{await t.go('/settings?tab=company');return t.panel('Firmierung & Anschrift');},
  async t=>{await t.go('/settings?tab=numbering');return t.seen('main form .field');},
  async t=>{await t.go('/settings?tab=approvals');return t.seen('main .panel');},
 ]},
 users:{steps:[
  async t=>{await t.go('/settings?tab=users');return t.button('Persönlichen Zugang anlegen');},
  async t=>t.button('Rolle prüfen'),
  async t=>{await t.tap(t.button('Rolle prüfen'),900);return t.word(/Zugang aktiv/);},
 ]},
 numbering:{steps:[
  async t=>{await t.go('/settings?tab=numbering');return t.seen('main form .field');},
  async t=>t.seen(t.page.locator('.field').filter({has:t.page.locator('#numbering-template')})),
  async t=>[t.seen('#numbering-reason'),t.seen('#numbering-password')],
 ]},
 ai:{role:'SUPERADMIN',steps:[
  async t=>{await t.go('/settings?tab=integrations');return t.seen('#claude-api-key');},
  async t=>[t.seen('#claude-quick-model'),t.seen('#claude-quick-effort')],
  async t=>[t.seen('#claude-request-cost'),t.seen('#claude-monthly-budget')],
  async t=>{await t.go('/settings?tab=usage');return t.seen('.usage-header');},
 ]},
 system:{role:'SUPERADMIN',steps:[
  async t=>{await jobs(t);await t.go('/settings?tab=system');await t.walk('/'+t.jobList);return t.phone?t.seen('main .mobile-record'):t.seen('main tbody tr');},
  async t=>{await t.go('/settings?tab=system');return t.panel('System & Dienste');},
  async t=>{const id=await jobs(t);await t.walk('/jobs/'+id);return t.word(/Erneut ausführen/);},
 ]},
 backup:{role:'SUPERADMIN',steps:[
  async t=>{t.pretend('*',{backup:{configured:true,lastAt:new Date(Date.now()-14*3600000).toISOString(),records:12480,files:964,failedJob:null,late:false,running:false,changed:false}});await t.go('/jobs');await t.walk('/settings?tab=system');return t.panel('Datensicherung');},
  async t=>t.seen(t.page.locator('.definition-list > div').filter({hasText:'Seitdem'})),
  async t=>t.button('Jetzt sichern'),
  async t=>t.link('Mitteilungen öffnen'),
 ]},
};
