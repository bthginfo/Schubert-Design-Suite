import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import {login} from './login.js';
import {studioPanel,studioAdd,chooseSelect,visibleSelect,studioFullscreen,studioMore,studioAction} from './select-choice.js';

const evidence='work/studio-clarity-2026-10-26/browser';
async function createPlan(page:Page,kind:'memorial'|'room_plan'='memorial'){
 const response=await page.request.post('/api/v1/commands',{headers:{origin:new URL(page.url()).origin},data:{name:'planning.project.create',payload:{kind,name:'TEST · Einfaches Studio '+kind+' '+randomUUID().slice(0,8)},idempotencyKey:randomUUID()}});
 expect(response.ok()).toBe(true);const {result}=await response.json();await page.goto(`/studio/${result.project.id}?variant=${result.variant.id}`);await expect(page.locator('.studio-workspace')).toBeVisible();return result;
}
async function addStone(page:Page){
 await page.getByRole('button',{name:'Ersten Stein anlegen',exact:true}).click();const dialog=page.getByRole('dialog');
 for(const [name,value] of [['Breite (mm)','800'],['Höhe (mm)','1200'],['Materialstärke (mm)','160']])await dialog.getByLabel(name,{exact:true}).fill(value);
 await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
}
async function bluePixels(page:Page){
 const buffer=await page.locator('.three-canvas canvas').screenshot();
 return page.evaluate(async data=>{const image=await createImageBitmap(new Blob([new Uint8Array(data)],{type:'image/png'}));const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let count=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]>90&&pixels[i+2]>pixels[i]*1.45&&pixels[i+2]>pixels[i+1]*1.3)count++;image.close();return count;},Array.from(buffer));
}
test.beforeAll(async()=>{await mkdir(evidence,{recursive:true});});

test('3D shows the actual literal inscription as visible pixels after reload, font and camera changes',async({page})=>{
 // Software rendering in the test browser is slow: wait for the plan to say it is done, then look at the pixels.
 const shown=()=>expect(page.locator('.lettering-status')).toContainText('1 Inschrift dargestellt',{timeout:45000});test.setTimeout(240000);const warnings:string[]=[];page.on('console',message=>{if(message.type()==='warning')warnings.push(message.text());});await login(page,'PLANNER');const plan=await createPlan(page);await addStone(page);
 await page.getByRole('button',{name:'Inschrift ergänzen',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Text der Inschrift',{exact:true}).fill('Anna Müller\n1948 – 2025');await dialog.getByLabel('Schriftfarbe',{exact:true}).fill('#174bd8');await dialog.getByLabel('Gewünschte Zeichenhöhe (mm)',{exact:true}).fill('65');await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled({timeout:30000});
 await page.getByRole('button',{name:'3D',exact:true}).click();await shown();await expect.poll(()=>bluePixels(page)).toBeGreaterThan(80);
 const inspector=await studioPanel(page,'properties');await chooseSelect(page,inspector.getByLabel('Entwurfsschrift',{exact:true}),'lora');await shown();await expect.poll(()=>bluePixels(page)).toBeGreaterThan(80);await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled();
 await page.reload();await page.getByRole('button',{name:'3D',exact:true}).click();await expect(page.locator('.three-canvas canvas')).toBeVisible();await shown();await page.screenshot({path:evidence+'/lettering-first-view.png'});await expect.poll(()=>bluePixels(page),{message:'The inscription must appear immediately, before moving the 3D camera',timeout:20000}).toBeGreaterThan(80);
 await page.locator('.camera-toggle').click();await page.getByRole('button',{name:'Vorn',exact:true}).click();await page.locator('.camera-toggle').click();
 await page.screenshot({path:evidence+'/lettering-3d.png',animations:'disabled'});await writeFile(evidence+'/lettering-diagnostics.json',JSON.stringify({plan:plan.project.id,warnings,bluePixels:await bluePixels(page)},null,2));
 await expect.poll(()=>bluePixels(page),{message:'The saved blue inscription must actually appear in the 3D frame',timeout:15000}).toBeGreaterThan(80);
 // Rotating the camera must not accidentally select or open the inspector.
 const frame=page.locator('.three-canvas canvas'),box=(await frame.boundingBox())!;await page.mouse.move(box.x+box.width*.5,box.y+box.height*.3);await page.mouse.down();await page.mouse.move(box.x+box.width*.58,box.y+box.height*.36,{steps:8});await page.mouse.up();await expect(page.locator('#studio-properties-panel')).toHaveCount(0);
 await page.getByRole('button',{name:'Schriftseite anzeigen',exact:true}).click();await expect.poll(()=>bluePixels(page)).toBeGreaterThan(80);await frame.click({position:{x:box.width*.5,y:box.height*.2}});await expect(page.locator('#studio-properties-panel')).toBeVisible();
 const placement=page.locator('.placement-details').filter({has:page.locator('summary').filter({hasText:'Position & Ausrichtung'})});await placement.locator('summary').click();await page.getByLabel('Drehung um Z (Grad)',{exact:true}).fill('180');await page.getByLabel('Drehung um Z (Grad)',{exact:true}).press('Tab');await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Schriftseite anzeigen',exact:true}).click();await expect.poll(()=>bluePixels(page)).toBeGreaterThan(80);await page.screenshot({path:evidence+'/lettering-rotated-host.png',animations:'disabled'});
 const tree=await studioPanel(page,'elements');await tree.locator('.element-tree button').filter({hasText:/^Inschrift/}).first().click();await page.locator('.inspector-body').evaluate(node=>node.scrollTop=node.scrollHeight);await expect.poll(()=>page.locator('.inspector-body').evaluate(node=>node.scrollTop)).toBeGreaterThan(0);await tree.locator('.element-tree button').filter({hasText:/^Grabstein/}).first().click();await expect.poll(()=>page.locator('.inspector-body').evaluate(node=>node.scrollTop)).toBe(0);await expect(page.getByRole('heading',{name:'Außenmaße & Material',exact:true})).toBeInViewport();

});

async function audit(page:Page){const result=await new AxeBuilder({page}).include('.studio-root').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();expect(result.violations).toEqual([]);}
async function noOverflow(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);}

test('A real font download failure is explained and Retry loads the real font without losing the inscription',async({page})=>{
 test.setTimeout(150000);await login(page,'PLANNER');await createPlan(page);await addStone(page);let blocked=0;await page.route('**/planning-fonts/lora.ttf',route=>{blocked++;return route.abort('failed');});
 await page.getByRole('button',{name:'Inschrift ergänzen',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Text der Inschrift',{exact:true}).fill('Erika Weiß\n1938 – 2026');await chooseSelect(page,dialog.getByLabel('Entwurfsschrift',{exact:true}),'lora');await dialog.getByLabel('Schriftfarbe',{exact:true}).fill('#174bd8');await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();await page.getByRole('button',{name:'3D',exact:true}).click();await expect(page.locator('.lettering-status')).toContainText('nicht darstellbar');expect(blocked).toBeGreaterThan(0);await page.screenshot({path:evidence+'/lettering-font-failure.png',animations:'disabled'});
 await page.unroute('**/planning-fonts/lora.ttf');await page.getByRole('button',{name:'Erneut laden',exact:true}).click();await expect(page.locator('.lettering-status')).toContainText('1 Inschrift dargestellt');await expect.poll(()=>bluePixels(page)).toBeGreaterThan(80);await page.getByRole('button',{name:'Front',exact:true}).click();await expect(page.locator('.lettering-preview text')).toHaveText(['Erika Weiß','1938 – 2026']);
});

for(const kind of ['memorial','room_plan'] as const)test('Understandable '+kind+' tools, progressive properties and accessible mobile/fullscreen layout',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await login(page,'PLANNER');await createPlan(page,kind);
 await (await studioMore(page)).locator('#studio-help-toggle').click();const help=page.locator('#studio-help-menu');await expect(help).toBeVisible();await expect(help.locator('ol>li')).toHaveCount(4);await audit(page);await page.keyboard.press('Escape');await expect(page.locator('#studio-more')).toBeFocused();
 await studioAdd(page,kind==='memorial'?'Stein / Sockel':'Raum');const dialog=page.getByRole('dialog');
 const fields=kind==='memorial'?[['Breite (mm)','800'],['Höhe (mm)','1200'],['Materialstärke (mm)','160']]:[['Lichte Raumbreite (mm)','4200'],['Lichte Raumtiefe (mm)','3200'],['Raumhöhe (mm)','2600'],['Wandstärke ohne Belag (mm)','200']];for(const [name,value]of fields)await dialog.getByLabel(name,{exact:true}).fill(value);await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
 await expect(page.locator('.element-metadata')).not.toHaveAttribute('open','');await expect(page.locator('#studio-properties-panel')).toBeVisible();
 if(kind==='memorial'){
  await page.locator('.technical-references>summary').click();const finish=await visibleSelect(page,page.getByLabel('Freigegebene Oberfläche',{exact:true}));await expect(finish).toBeVisible();const padding=await finish.evaluate(el=>{const s=getComputedStyle(el);return{left:parseFloat(s.paddingLeft),top:parseFloat(s.paddingTop),right:parseFloat(s.paddingRight)};});expect(padding.left).toBeGreaterThanOrEqual(12);expect(padding.top).toBeGreaterThanOrEqual(9);expect(padding.right).toBeGreaterThanOrEqual(40);await finish.click();await finish.press('Escape');await expect(finish).toBeFocused();await page.screenshot({path:evidence+'/dropdown-padding.png',animations:'disabled'});await page.locator('.technical-references>summary').click();
 }
 await studioAction(page,'Stückliste');await expect(page.locator('.bom-panel')).toBeVisible();await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();
 await (await studioMore(page)).getByRole('button',{name:/^Plan bewegen/}).click();await expect(page.locator('.drawing-area>svg[role=application]')).toHaveClass(/pan-mode/);await page.locator('#studio-select-tool').click();await expect(page.locator('#studio-select-tool')).toHaveAttribute('aria-pressed','true');
 // A click on the drawing brings the actual selected element's editable properties into view.
 const shape=page.locator('svg[role=application] .plan-shape:not([aria-hidden=true])').first();await shape.focus();await shape.press('Enter');await expect(page.locator('#studio-properties-panel')).toBeVisible();await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();
 if(kind==='memorial'){
  await studioPanel(page,'properties');await page.getByRole('button',{name:'Sperren',exact:true}).click();await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();
  // Closed on purpose the sheet stays away; a click on the locked stone offers its tools right at the part, and from there its properties.
  await shape.locator('path').first().click();await expect(page.locator('#studio-properties-panel')).toHaveCount(0);await expect(page.locator('.selection-bar')).toBeVisible();await studioPanel(page,'properties');await expect(page.locator('.inspector-info')).toContainText('gesperrt');await page.getByRole('button',{name:'Entsperren',exact:true}).click();await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();
 }
 for(const viewport of [{width:1440,height:1000},{width:1180,height:650},{width:390,height:844},{width:375,height:812}]){await page.setViewportSize(viewport);await noOverflow(page);await audit(page);const drawing=(await page.locator('svg[role=application]').boundingBox())!;expect(drawing.height).toBeGreaterThanOrEqual(220);await page.screenshot({path:evidence+'/'+kind+'-'+viewport.width+'.png',animations:'disabled'});}
 await studioFullscreen(page,true);await expect(page.locator('.studio-root')).toHaveClass(/is-fullscreen/);await noOverflow(page);await audit(page);await studioPanel(page,'properties');await expect(page.locator('#studio-properties-panel')).toHaveJSProperty('tagName','DIALOG');await audit(page);await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();await page.screenshot({path:evidence+'/'+kind+'-fullscreen-mobile.png',animations:'disabled'});await studioFullscreen(page,false);expect(errors).toEqual([]);
});

test('Dark blue studio and backoffice ReferencePicker retain readable spacing and keyboard behavior',async({page})=>{
 test.setTimeout(180000);await login(page,'SUPERADMIN');await page.goto('/account');const appearance=page.locator('.appearance-settings');await appearance.getByRole('radio',{name:/^Dunkel /}).check();await appearance.getByRole('radio',{name:'Hellblau',exact:true}).check();const save=page.getByRole('button',{name:'Darstellung speichern',exact:true});if(await save.isEnabled()){await save.click();await expect(appearance.getByRole('status')).toContainText('gespeichert');}
 try{
  await createPlan(page);await addStone(page);await page.locator('.technical-references>summary').click();await audit(page);await page.screenshot({path:evidence+'/memorial-dark-properties.png',animations:'disabled'});await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();await page.setViewportSize({width:390,height:844});await noOverflow(page);await audit(page);await page.screenshot({path:evidence+'/memorial-dark-mobile.png',animations:'disabled'});
  await page.goto('/orders');await page.getByRole('button',{name:'Auftrag anlegen',exact:true}).click();const dialog=page.getByRole('dialog'),customer=await visibleSelect(page,dialog.locator('#field-customer_id'));await expect(customer).toBeVisible();expect(await customer.evaluate(el=>parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThanOrEqual(12);await customer.click();await customer.press('Escape');await expect(customer).toBeFocused();await page.screenshot({path:evidence+'/office-dropdown-dark-mobile.png',animations:'disabled'});await page.keyboard.press('Escape');
 }finally{await page.goto('/account');await page.getByRole('button',{name:'Schubert-Standard auswählen',exact:true}).click();if(await save.isEnabled()){await save.click();await expect(appearance.getByRole('status')).toContainText('gespeichert');}}
});

test('The desktop companion leaves studio tools usable during chat and in native fullscreen',async({page})=>{
 test.setTimeout(150000);await login(page,'PLANNER');await createPlan(page);await addStone(page);await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();let aiCalls=0;await page.route('**/api/v1/ai/chat',route=>{aiCalls++;return route.abort();});await page.getByRole('button',{name:'Assistent',exact:true}).click();const assistant=page.locator('#assistant-drawer');await expect(assistant).toBeVisible();
 for(const width of [1440,1180]){
  await page.setViewportSize({width,height:1000});await expect.poll(()=>page.locator('.studio-root').evaluate(root=>root.getBoundingClientRect().right<=document.querySelector('#assistant-drawer')!.getBoundingClientRect().left)).toBe(true);await studioPanel(page,'elements');await page.locator('.element-tree button').filter({hasText:'Grabstein'}).first().click();
  // Either way the stone stays free: from 900 px on the list keeps its place beside it, below that it closes by itself.
  const list=page.locator('#studio-elements-panel');
  if(width===1440){await expect(list).toBeVisible();await expect.poll(async()=>{const panel=(await list.boundingBox())!,stone=(await page.locator('.plan-shape').first().boundingBox())!,chat=(await assistant.boundingBox())!;return panel.x+panel.width<=stone.x&&stone.x+stone.width<=chat.x;}).toBe(true);await page.getByRole('button',{name:'Bauteile schließen',exact:true}).click();}
  await expect(list).toHaveCount(0);await expect(assistant).toBeVisible();await studioPanel(page,'properties');await expect(page.locator('.inspector')).toContainText('Außenmaße & Material');await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();await noOverflow(page);await page.screenshot({path:evidence+'/studio-ai-'+width+'.png',animations:'disabled'});
 }
 await studioFullscreen(page,true);await expect(page.locator('.studio-root')).toHaveAttribute('data-fullscreen-mode','native');await expect(assistant).toBeVisible();await expect.poll(()=>page.locator('.canvas-panel').evaluate(canvas=>canvas.getBoundingClientRect().right<=document.querySelector('#assistant-drawer')!.getBoundingClientRect().left)).toBe(true);await studioPanel(page,'elements');await page.locator('.element-tree button').filter({hasText:'Grabstein'}).first().click();await page.screenshot({path:evidence+'/studio-ai-fullscreen.png',animations:'disabled'});await studioFullscreen(page,false);await assistant.getByRole('button',{name:'Assistent schließen',exact:true}).click();await expect(assistant).toHaveCount(0);await expect.poll(()=>page.locator('.studio-root').evaluate(root=>root.getBoundingClientRect().width)).toBeGreaterThan(900);expect(aiCalls).toBe(0);
});
