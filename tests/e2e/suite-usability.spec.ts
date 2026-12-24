import {openQaRoom} from './qa-room.js';
import {studioPanel,studioAdd,studioMetadata,studioFullscreen} from './select-choice.js';
import {chooseSelect,nativeSelect} from './select-choice.js';
import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {ensureFeedbackButton,login} from './login.js';

async function open(page:Page,path:string){await page.goto(path);await page.waitForLoadState('networkidle');}
const room=openQaRoom;

test('Suite search opens a real draft without writing and returns keyboard focus', async ({ page }) => {
  await login(page, 'OWNER');
  await open(page, '/customers');
  const requests: string[] = [];
  const observe = (request: import('@playwright/test').Request) => {
    if (request.url().includes('/api/') || request.isNavigationRequest()) requests.push(request.url());
  };
  const trigger = page.getByRole('button', { name: /^Suite durchsuchen/ });
  const search = page.getByRole('dialog', { name: 'Suite durchsuchen', exact: true });
  const input = search.getByRole('searchbox', { name: 'Kunden, Vorgänge oder Bereiche suchen' });
  await trigger.focus();
  await page.keyboard.press('Control+k');
  await expect(input).toBeFocused();
  page.on('request', observe);
  await input.pressSequentially('angebot anlegen');
  await expect(search.getByRole('link', { name: 'Angebot anlegen', exact: true })).toBeVisible();
  await expect(search.getByRole('link', { name: /in Dokumenten suchen/ })).toHaveAttribute('href', '/documents?q=angebot%20anlegen');
  await input.press('ArrowDown');
  await expect(search.getByRole('link', { name: 'Angebot anlegen', exact: true })).toBeFocused();
  // Only the read-only, permission-checked record lookup may run while typing.
  expect(requests.filter(url => !new URL(url).pathname.startsWith('/api/v1/lookups/'))).toEqual([]);
  page.off('request', observe);
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await expect(trigger).toBeFocused();
  let writes = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/api/v1/commands')) writes++;
  });
  await trigger.click();
  await input.fill('angebot anlegen');
  await input.press('Enter');
  const editor = page.locator('.modal[role=dialog]');
  await expect(page).toHaveURL(/\/quotes(?:\?|$)/);
  await expect(editor.getByRole('combobox', { name: /^Kunde/ })).toBeVisible();
  await editor.getByRole('button', { name: 'Abbrechen', exact: true }).click();
  await page.reload();
  await expect(editor).toBeHidden();
  expect(writes).toBe(0);
});

test('List controls reveal options on demand and mobile search stays within role and viewport', async ({ page }) => {
  await login(page, 'OWNER');
  await open(page, '/customers');
  const filter = page.locator('.record-filter-toggle');
  await expect(filter).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('combobox', { name: 'Status filtern' })).toBeHidden();
  await filter.click();
  await expect(page.getByRole('combobox', { name: 'Status filtern' })).toBeVisible();
  await filter.click();
  // Without a bulk action there is nothing to select for; lists with one offer the selection.
  await expect(page.getByRole('button', { name: 'Auswählen', exact: true })).toHaveCount(0);
  await open(page, '/quotes');
  await page.getByRole('button', { name: 'Auswählen', exact: true }).click();
  const bulk = page.getByRole('checkbox', { name: 'Alle sichtbaren Einträge auswählen', exact: true });
  await bulk.check();
  await expect(bulk).toBeChecked();
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(bulk).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 720 });
  await login(page, 'EMPLOYEE');
  await open(page, '/');
  const menu = page.locator('.mobile-nav').getByRole('button', { name: 'Mehr', exact: true });
  await menu.click();
  await expect(page.locator('#workspace-sidebar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.getByRole('button', { name: /^Suite durchsuchen/ }).click();
  const search = page.getByRole('dialog', { name: 'Suite durchsuchen', exact: true });
  const input = search.getByRole('searchbox');
  await input.fill('rechnung');
  await expect(search.getByRole('link', { name: /Rechnungsentwurf/ })).toHaveCount(0);
  await input.fill('arbeitszeit');
  await expect(search.getByRole('link', { name: 'Arbeitszeit erfassen', exact: true })).toBeVisible();
  const box = await search.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
});

test('Collapsible navigation persists per user, keeps keyboard labels and leaves mobile independent without requests',async({page,browser})=>{
 test.setTimeout(150000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await ensureFeedbackButton(browser);await login(page,'OWNER');await open(page,'/customers');
 const shell=page.locator('.app-shell'),sidebar=page.locator('#workspace-sidebar');
 if(await page.getByRole('button',{name:'Seitenleiste ausklappen',exact:true}).isVisible())await page.getByRole('button',{name:'Seitenleiste ausklappen',exact:true}).click();
 const requests:string[]=[];const observe=(r:any)=>{if(r.url().includes('/api/'))requests.push(r.method()+' '+new URL(r.url()).pathname);};page.on('request',observe);
 await page.getByRole('button',{name:'Seitenleiste einklappen',exact:true}).click();await expect(shell).toHaveAttribute('data-sidebar-collapsed','true');await expect(sidebar).toHaveCSS('width','72px');expect(requests).toEqual([]);page.off('request',observe);
 const office=sidebar.getByRole('link',{name:'Büro',exact:true});await office.focus();await expect(page.locator('.rail-tooltip')).toContainText('Büro');await office.click();await expect(page).toHaveURL(/\/office$/);await expect(shell).toHaveAttribute('data-sidebar-collapsed','true');
 await page.reload();await expect(shell).toHaveAttribute('data-sidebar-collapsed','true');await expect(sidebar.getByRole('button',{name:'Feedback',exact:true})).toBeVisible();await expect(sidebar.getByRole('button',{name:'Abmelden',exact:true})).toBeVisible();
 await page.setViewportSize({width:375,height:812});await page.locator('.mobile-nav').getByRole('button',{name:'Mehr',exact:true}).click();await expect(sidebar).toHaveCSS('width','375px');await expect(sidebar.getByRole('link',{name:'Kunden & Projekte',exact:true})).toBeVisible();await page.keyboard.press('Tab');expect(await page.evaluate(()=>!!document.activeElement?.closest('#workspace-sidebar'))).toBe(true);await page.keyboard.press('Escape');await expect(page.locator('.mobile-nav').getByRole('button',{name:'Mehr',exact:true})).toBeFocused();await expect(sidebar).toHaveAttribute('inert','');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.setViewportSize({width:1440,height:1000});await expect(sidebar).toHaveCSS('width','72px');
 await login(page,'EMPLOYEE');await expect(shell).toHaveAttribute('data-sidebar-collapsed','false');await expect(sidebar.getByRole('link',{name:'Büro',exact:true})).toHaveCount(0);
 await login(page,'OWNER');await expect(shell).toHaveAttribute('data-sidebar-collapsed','true');await page.getByRole('button',{name:'Seitenleiste ausklappen',exact:true}).click();await expect(shell).toHaveAttribute('data-sidebar-collapsed','false');expect(errors).toEqual([]);
});

test('Assistant entry restores focus, clears modal controls and follows the fullscreen studio without paid calls',async({page})=>{
 test.setTimeout(150000);await login(page,'OWNER');let paidCalls=0;await page.route('**/api/v1/ai/chat',route=>{paidCalls++;return route.abort();});
 await open(page,'/customers');const fab=page.getByRole('button',{name:'Assistent',exact:true});await expect(fab).toHaveCount(1);await fab.click();const companion=page.getByRole('dialog',{name:'Assistent',exact:true});await expect(companion.getByRole('button',{name:/^Chat(?: · \d+)?$/})).toHaveAttribute('aria-pressed','true');const help=companion.getByRole('button',{name:'Hilfe für diese Seite',exact:true});await help.click();await expect(help).toHaveAttribute('aria-pressed','true');await companion.getByRole('button',{name:'Assistent schließen',exact:true}).click();await expect(fab).toBeFocused();
 await page.getByRole('button',{name:'Kunde anlegen',exact:true}).click();await expect(page.locator('.modal')).toBeVisible();await expect(fab).toBeHidden();await page.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(fab).toBeVisible();
 await page.setViewportSize({width:375,height:812});await fab.scrollIntoViewIfNeeded();const f=await fab.boundingBox(),n=await page.locator('.mobile-nav').boundingBox();expect(f!.y+f!.height).toBeLessThanOrEqual(n!.y-4);await fab.click();await expect(companion).toHaveAttribute('aria-modal','true');await page.keyboard.press('Escape');await expect(fab).toBeFocused();
 await page.setViewportSize({width:1440,height:1000});await room(page);await studioFullscreen(page,true);await expect(page.locator('.studio-root')).toHaveClass(/is-fullscreen/);await expect(fab).toBeVisible();expect(await fab.evaluate(el=>!!el.closest('.studio-root'))).toBe(true);await fab.click();await expect(companion).toBeVisible();const audit=await new AxeBuilder({page}).include('#assistant-drawer').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(audit.violations.filter(v=>['serious','critical'].includes(v.impact||''))).toEqual([]);await companion.getByRole('button',{name:'Assistent schließen',exact:true}).click();await expect(fab).toBeFocused();await studioFullscreen(page,false);expect(await fab.evaluate(el=>!!el.closest('.studio-root'))).toBe(false);expect(paidCalls).toBe(0);
});

test('Order to Studio keeps its scope through search and creates an actually linked draft',async({page})=>{
 test.setTimeout(150000);await login(page,'OWNER');await open(page,'/orders');const order=page.locator('.data-table tbody tr:first-child .record-title').first();const href=await order.getAttribute('href');expect(href).toMatch(/^\/orders\//);const orderId=href!.split('/').at(-1)!;await order.click();
 await page.locator('.registers').getByRole('link',{name:/^Planung/}).click();const link=page.getByRole('link',{name:/^(Planungen zu diesem Auftrag öffnen|Planung beginnen)$/}).first();await expect(link).toHaveAttribute('href','/studio?order='+orderId);await link.click();await expect(await nativeSelect(page,page.getByRole('combobox',{name:'Auftragsbezug',exact:true}))).toHaveValue(orderId);
 await page.getByLabel('Planung suchen',{exact:true}).fill('Unbekannter Suchbegriff '+randomUUID());await page.locator('.project-search').getByRole('button',{name:'Suchen',exact:true}).click();await expect(page).toHaveURL(new RegExp('order='+orderId));await expect(await nativeSelect(page,page.getByRole('combobox',{name:'Auftragsbezug',exact:true}))).toHaveValue(orderId);
 await page.getByLabel('Projektname',{exact:true}).fill('TEST · Durchgehender Auftragsbezug '+randomUUID().slice(0,8));const created=page.waitForResponse(r=>r.url().endsWith('/api/v1/commands')&&r.request().postDataJSON()?.name==='planning.project.create');await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();const response=await created;expect(response.ok()).toBe(true);const payload=await response.json();expect(payload.result.project.order_id).toBe(orderId);await expect(page.locator('.studio-workspace')).toBeVisible();await page.keyboard.press('Escape');await page.locator('#studio-project-actions').click();await page.locator('#studio-project-menu summary').click();await expect(page.locator('#studio-project-menu').getByRole('link',{name:'Zur Projektübersicht',exact:true})).toHaveAttribute('href','/studio?order='+orderId);
});

test('Contextual office drafts retain references, open once and do not write on arrival',async({page})=>{
 test.setTimeout(120000);await login(page,'OWNER');await open(page,'/customers');const href=await page.locator('.data-table tbody tr:first-child .record-title').first().getAttribute('href'),customerId=href!.split('/').at(-1)!;
 const writes:string[]=[];page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/v1/commands'))writes.push(r.postDataJSON()?.name);});await open(page,'/quotes?customer_id='+customerId+'&create=1');const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();await expect(dialog.locator('#field-customer_id')).toHaveValue(customerId);expect(writes).toEqual([]);await dialog.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(dialog).toBeHidden();await page.reload();await expect(page.getByRole('dialog')).toBeHidden();expect(writes).toEqual([]);
 // A genuinely new visit to the same create link must work after consumption.
 await open(page,'/quotes?customer_id='+customerId+'&create=1');await expect(dialog).toBeVisible();await expect(dialog.locator('#field-customer_id')).toHaveValue(customerId);await dialog.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(dialog).toBeHidden();expect(writes).toEqual([]);
 await open(page,'/quotes?customer_id='+randomUUID()+'&create=1');await expect(dialog).toBeVisible();await expect(dialog.locator('#field-customer_id')).toHaveValue('');expect(writes).toEqual([]);await dialog.getByRole('button',{name:'Abbrechen',exact:true}).click();
});

test('Monthly dispatch opens an editable suggested period for the chosen day without saving',async({page})=>{
 test.setTimeout(120000);await login(page,'OWNER');await open(page,'/dispatch?mode=month&date=2026-10-23');const writes:string[]=[];page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/v1/commands'))writes.push(r.postDataJSON()?.name);});await page.getByRole('button',{name:'Einsatz für diesen Tag anlegen',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();await expect(dialog.locator('#field-starts_at')).toHaveValue('2026-10-23T08:00');await expect(dialog.locator('#field-ends_at')).toHaveValue('2026-10-23T09:00');await dialog.locator('#field-starts_at').fill('2026-10-23T10:00');await expect(dialog.locator('#field-starts_at')).toHaveValue('2026-10-23T10:00');expect(writes).toEqual([]);await dialog.getByRole('button',{name:'Abbrechen',exact:true}).click();if(await dialog.getByRole('button',{name:'Ungespeicherte Eingaben verwerfen',exact:true}).count())await dialog.getByRole('button',{name:'Ungespeicherte Eingaben verwerfen',exact:true}).click();await expect(dialog).toBeHidden();expect(writes).toEqual([]);
 await page.getByRole('button',{name:/^Samstag, 24\. Oktober 2026, \d+ Einsätze$/}).click();await expect(page.getByLabel('Kalenderdatum',{exact:true})).toHaveValue('2026-10-24');const staff=page.getByRole('combobox',{name:'Mitarbeiter filtern',exact:true});expect(await (await nativeSelect(page,staff)).locator('option').count()).toBeGreaterThan(1);await chooseSelect(page,staff,{index:1});await page.waitForLoadState('networkidle');const employeeId=await (await nativeSelect(page,staff)).inputValue();await expect(page.getByLabel('Kalenderdatum',{exact:true})).toHaveValue('2026-10-24');await page.getByRole('button',{name:'Einsatz für diesen Tag anlegen',exact:true}).click();await expect(dialog.locator('#field-starts_at')).toHaveValue('2026-10-24T08:00');await expect(dialog.locator('#field-ends_at')).toHaveValue('2026-10-24T09:00');await expect(dialog.locator('#field-employee_id')).toHaveValue(employeeId);expect(writes).toEqual([]);await dialog.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(dialog).toBeHidden();expect(writes).toEqual([]);
});

test('Studio blocks navigation after an unconfirmed edit and keeps failed saves and local backup honest',async({page})=>{
 test.setTimeout(150000);await login(page,'PLANNER');await room(page);const studioUrl=page.url(),revision=await page.locator('.revision-chip').innerText();let attempts=0;
 await page.route('**/api/v1/designs/*/commands',route=>{attempts++;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:{message:'TEST: Speichern aktuell nicht verfügbar.'}})});});
 await studioPanel(page,'elements');await page.locator('.element-tree button').filter({has:page.locator('small').filter({hasText:/^Wand$/})}).first().click();const shape=page.locator('.plan-shape.kind-wall').first();await shape.focus();await page.keyboard.press('ArrowRight');await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeEnabled();await page.locator('#studio-project-actions').click();await page.locator('#studio-project-menu summary').click();await page.locator('#studio-project-menu').getByRole('link',{name:'Zur Projektübersicht',exact:true}).click();const guard=page.getByRole('dialog',{name:'Änderungen noch nicht gespeichert',exact:true});await expect(guard).toBeVisible();await expect(page).toHaveURL(studioUrl);
 await guard.getByRole('button',{name:'Speichern und wechseln',exact:true}).click();await expect(guard.getByRole('alert')).toContainText('nicht verfügbar');await expect(page).toHaveURL(studioUrl);await expect(page.locator('.revision-chip')).toHaveText(revision);expect(attempts).toBeGreaterThan(0);
 await guard.getByRole('button',{name:'Weiter bearbeiten',exact:true}).click();await expect(guard).toBeHidden();await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeEnabled();await page.locator('#studio-project-actions').click();await page.locator('#studio-project-menu summary').click();await page.locator('#studio-project-menu').getByRole('link',{name:'Zur Projektübersicht',exact:true}).click();await expect(guard).toBeVisible();await guard.getByRole('button',{name:'Ohne Speichern wechseln',exact:true}).click();await expect(page).not.toHaveURL(studioUrl);
 const backups=await page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('schubert-studio:')).map(key=>JSON.parse(sessionStorage.getItem(key)!).operations?.length||0));expect(backups.some(n=>n>0)).toBe(true);
});

test('Lettering prerequisites retain typed text, cancel cleanly and require a deliberate surface when several stones fit',async({page})=>{
 test.setTimeout(240000);await login(page,'PLANNER');
 const created=await page.request.post('/api/v1/commands',{headers:{origin:new URL(page.url()).origin},data:{name:'planning.project.create',payload:{kind:'memorial',name:'TEST · Bauteilwahl '+randomUUID().slice(0,8)},idempotencyKey:randomUUID()}});expect(created.ok()).toBe(true);const {result}=await created.json();await open(page,'/studio/'+result.project.id+'?variant='+result.variant.id);
 const inscription=page.getByRole('dialog',{name:'Inschrift ergänzen',exact:true}),stone=page.getByRole('dialog',{name:'Grabstein anlegen',exact:true}),text='Erika Winter\n1949 – 2026';let designWrites=0;page.on('request',r=>{if(r.method()==='POST'&&/\/api\/v1\/designs\/[^/]+\/commands$/.test(new URL(r.url()).pathname))designWrites++;});
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Inschrift /}).click();await inscription.getByLabel('Text der Inschrift',{exact:true}).fill(text);await expect(inscription.getByRole('combobox',{name:'Beschriftungsfläche',exact:true})).toBeDisabled();await inscription.getByRole('button',{name:'Zuerst Stein anlegen',exact:true}).click();await stone.getByLabel('Bezeichnung',{exact:true}).fill('Verworfener Stein');await stone.getByRole('button',{name:'Abbrechen',exact:true}).click();await expect(inscription.getByLabel('Text der Inschrift',{exact:true})).toHaveValue(text);await inscription.getByRole('button',{name:'Abbrechen',exact:true}).click();expect(designWrites).toBe(0);
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Inschrift /}).click();await inscription.getByLabel('Text der Inschrift',{exact:true}).fill(text);await inscription.getByRole('button',{name:'Zuerst Stein anlegen',exact:true}).click();
 async function fillStone(name:string){await stone.getByLabel('Bezeichnung',{exact:true}).fill(name);await stone.getByLabel('Breite (mm)',{exact:true}).fill('800');await stone.getByLabel('Höhe (mm)',{exact:true}).fill('1200');await stone.getByLabel('Materialstärke (mm)',{exact:true}).fill('160');await stone.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(stone).toBeHidden();}
 await fillStone('Stein A');await expect(inscription.getByLabel('Text der Inschrift',{exact:true})).toHaveValue(text);await expect(await nativeSelect(page,inscription.getByRole('combobox',{name:'Beschriftungsfläche',exact:true}))).not.toHaveValue('');await inscription.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(page.locator('.lettering-preview')).toBeVisible();
 await studioAdd(page,'Stein / Sockel');await fillStone('Stein B');await studioPanel(page,'elements');await page.locator('#studio-elements-panel').getByRole('button',{name:'Auswahl aufheben',exact:true}).click();await studioAdd(page,'Inschrift');const surface=inscription.getByRole('combobox',{name:'Beschriftungsfläche',exact:true});await expect(await nativeSelect(page,surface)).toHaveValue('');await inscription.getByLabel('Text der Inschrift',{exact:true}).fill('Bewusst auf Stein B');await inscription.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(inscription).toBeVisible();expect(await (await nativeSelect(page,surface)).evaluate((el:HTMLSelectElement)=>el.checkValidity())).toBe(false);await chooseSelect(page,surface,{label:'Stein B'});const chosenSurface=await (await nativeSelect(page,surface)).inputValue();
 const persisted=page.waitForResponse(r=>r.ok()&&/\/api\/v1\/designs\/[^/]+\/commands$/.test(new URL(r.url()).pathname)&&JSON.stringify(r.request().postDataJSON()?.operations||[]).includes('Bewusst auf Stein B'));await inscription.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();const saved=await(await persisted).json(),raw=(saved.result??saved).revision.snapshot,snapshot=typeof raw==='string'?JSON.parse(raw):raw;expect(snapshot.elements.find((el:any)=>el.kind==='inscription'&&el.exactText==='Bewusst auf Stein B')?.surfaceElementId).toBe(chosenSurface);await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled({timeout:30000});await page.reload();await expect(page.locator('.lettering-preview')).toHaveCount(2);
});
