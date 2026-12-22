import {expect,test,type Locator,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {login} from './login.js';
import {chooseSelect} from './select-choice.js';

/** The working day of a stonemason in the studio: build it, finish it, read the list, hand out every file. */
async function newMemorial(page:Page,name:string){
 await page.goto('/studio');await page.getByRole('heading',{name:'Was möchten Sie planen?',exact:true}).waitFor();await page.getByRole('textbox',{name:'Projektname',exact:true}).fill(name);await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog');for(const [field,value]of[['Breite (mm)','600'],['Höhe (mm)','900'],['Materialstärke (mm)','120']] as const)await dialog.getByRole('textbox',{name:field,exact:true}).fill(value);
 await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
}
async function addStairs(page:Page){
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Baugruppe/}).click();
 await page.locator('.assembly-choice').getByRole('button',{name:/^Treppe/}).click();await page.getByRole('button',{name:'In den Plan setzen'}).click();await expect(page.getByRole('dialog')).toBeHidden();
}
async function saved(page:Page,button:Locator){const [download]=await Promise.all([page.waitForEvent('download',{timeout:60000}),button.click()]);return{name:download.suggestedFilename(),bytes:await readFile((await download.path())!)};}
const audit=async(page:Page)=>expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);

test('A stonemason builds stairs, works an edge and takes every file along',async({page})=>{
 test.setTimeout(240000);await login(page,'OFFICE');await newMemorial(page,'TEST Steinmetz '+randomUUID().slice(0,6));await addStairs(page);
 await expect(page.getByText('10 Steine',{exact:false}).first()).toBeVisible();const outline=page.locator('#studio-elements-panel');await page.locator('#studio-elements-toggle').click();
 // One tread gets a rounded front edge and a bush-hammered face.
 await outline.getByRole('button',{name:/^Trittstufe 1/}).first().click();const work=page.locator('.stone-work');await expect(work).toBeVisible();
 await work.getByRole('button',{name:/^Kante 1,/}).focus();await page.keyboard.press('Enter');const profile=work.getByLabel('Kantenprofil');await profile.selectOption('half_round');await expect(work.locator('ul li').first()).toBeVisible();
 await audit(page);await page.keyboard.press('Control+s');await expect(page.getByRole('button',{name:/^Gespeichert|^Speichern/}).first()).toBeVisible();
 await page.getByRole('navigation',{name:/Arbeitsschritte/}).getByRole('button',{name:/Präsentieren/}).click();
 const files=page.locator('.file-list');await expect(files).toBeVisible();
 const list=await saved(page,files.getByRole('button',{name:/^Werkliste/})),text=list.bytes.toString('utf8');expect(list.name).toMatch(/\.csv$/);expect(text.charCodeAt(0)).toBe(0xfeff);expect(text).toMatch(/Tritt|Stufe/);expect(text).toContain(';');
 const cad=(await saved(page,files.getByRole('button',{name:/^Bauteile 1:1/}))).bytes.toString('utf8');expect(cad).toContain('AC10');expect(cad.trimEnd()).toMatch(/EOF$/);expect(cad).toContain('1200');
 expect((await saved(page,files.getByRole('button',{name:/^Ansicht als Vektor/}))).bytes.toString('utf8')).toContain('<svg');
 expect(JSON.parse((await saved(page,files.getByRole('button',{name:/^Stückliste exportieren/}))).bytes.toString('utf8'))).toBeTruthy();
 const customer=await saved(page,page.getByRole('button',{name:'Kunden-PDF herunterladen'}));expect(customer.bytes.subarray(0,4).toString()).toBe('%PDF');
 await page.getByRole('radio',{name:/^Intern/}).check();const internal=await saved(page,page.getByRole('button',{name:'Internes PDF herunterladen'}));expect(internal.bytes.length).toBeGreaterThan(customer.bytes.length);
 await files.getByRole('button',{name:/^3D-Modell/}).click();await expect(page.locator('.three-canvas canvas')).toBeVisible();await page.getByRole('button',{name:'3D-Datei',exact:true}).click();
 const models=page.locator('#studio-model-files'),start={GLB:'glTF',USDZ:'PK',OBJ:'#',STL:''} as const;
 for(const [format,magic]of Object.entries(start)){const file=await saved(page,models.getByRole('button',{name:new RegExp('^'+format)}));expect(file.name.toLowerCase()).toContain('.'+format.toLowerCase());expect(file.bytes.length).toBeGreaterThan(1000);expect(file.bytes.subarray(0,magic.length).toString()).toBe(magic);}
});
test('A photo is taken from the 3D view and the picture request offers no empty promises',async({page})=>{
 test.setTimeout(180000);await login(page,'OFFICE');await newMemorial(page,'TEST Steinmetz Foto '+randomUUID().slice(0,6));await page.getByRole('button',{name:'3D',exact:true}).first().click();await expect(page.locator('.three-canvas canvas')).toBeVisible();
 await page.getByRole('button',{name:'Foto erstellen'}).click();const dialog=page.getByRole('dialog',{name:'Foto der Planung'});await expect(dialog.getByRole('button',{name:'Als JPG speichern'})).toBeEnabled({timeout:90000});await audit(page);
 const photo=await saved(page,dialog.getByRole('button',{name:'Als JPG speichern'}));expect(photo.bytes.subarray(0,2).toString('hex')).toBe('ffd8');expect(photo.bytes.length).toBeGreaterThan(60000);
 // Light and viewpoint work without any assistant.
 await dialog.getByRole('radio',{name:'Abendsonne',exact:true}).check({force:true});await dialog.getByRole('radio',{name:'Schräg',exact:true}).check({force:true});await expect(dialog.getByRole('button',{name:'Als JPG speichern'})).toBeEnabled({timeout:90000});
 await expect(dialog.getByRole('button',{name:'Alles zurücksetzen'})).toBeVisible();await expect(dialog.getByRole('radio',{name:'Im Raum',exact:true})).toHaveCount(0);
});
test('A description sets light and viewpoint and can be taken back',async({page})=>{
 test.skip(process.env.UAT_AI_TOOL_PROVIDER!=='synthetic-local','Requires the local synthetic SDK transport.');
 test.setTimeout(180000);await login(page,'OFFICE');await newMemorial(page,'TEST Steinmetz Regie '+randomUUID().slice(0,6));await page.getByRole('button',{name:'3D',exact:true}).first().click();await expect(page.locator('.three-canvas canvas')).toBeVisible();
 await page.getByRole('button',{name:'Foto erstellen'}).click();const dialog=page.getByRole('dialog',{name:'Foto der Planung'});await expect(dialog.getByRole('radio',{name:'Tageslicht',exact:true})).toBeChecked();
 const [request]=await Promise.all([page.waitForRequest(item=>item.url().endsWith('/ai/photo-direction')),dialog.getByRole('button',{name:'Warmes Abendlicht, ruhig und würdevoll'}).click()]);const sent=request.postDataJSON();expect(sent.image).toBeNull();expect(sent.scene.parts).toContainEqual({what:'Grabstein',count:1});expect(JSON.stringify(sent)).not.toContain('Regie');
 await expect(dialog.locator('.photo-answer')).toContainText('Transportprüfung');await expect(dialog.getByRole('radio',{name:'Abendsonne',exact:true})).toBeChecked();await expect(dialog.getByRole('radio',{name:'Schräg',exact:true})).toBeChecked();
 await dialog.getByRole('button',{name:'Vorherige Einstellung'}).click();await expect(dialog.getByRole('radio',{name:'Tageslicht',exact:true})).toBeChecked();
});
test('A product is found by plain words, and a missing one is added in the same dialog',async({page})=>{
 test.setTimeout(150000);await login(page,'OFFICE');await newMemorial(page,'TEST Steinmetz Suche '+randomUUID().slice(0,6));const dialog=page.getByRole('dialog'),open=async()=>{await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Zubehör/}).click();};
 await open();const search=dialog.locator('#add-product-version'),results=dialog.getByRole('list',{name:'Gefundene Produkte'});await search.fill('strassaker laterne');await expect(results.getByRole('button',{name:/LAT74/})).toBeVisible();await expect(dialog.getByRole('status').first()).toContainText('Strassacker');await audit(page);
 await search.press('ArrowDown');await expect(results.getByRole('button').first()).toBeFocused();await results.getByRole('button',{name:/LAT74/}).click();await expect(dialog.getByText('100 × 110 × 185 mm')).toBeVisible();await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
 const name='Bronzeschale '+randomUUID().slice(0,6);await open();await search.fill(name);await dialog.getByRole('button',{name:/selbst anlegen/}).click();await expect(dialog.getByRole('textbox',{name:'Name'})).toHaveValue(name);await audit(page);
 for(const [field,value]of[['Breite (mm)','320'],['Tiefe (mm)','320'],['Höhe (mm)','140']] as const)await dialog.getByRole('textbox',{name:field,exact:true}).fill(value);await dialog.getByRole('button',{name:'Speichern und auswählen'}).click();
 await expect(dialog.getByText('320 × 320 × 140 mm')).toBeVisible();await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();
});
test('A stone is found by colour or a mistyped name, and an own one is ready at once',async({page})=>{
 test.setTimeout(120000);await login(page,'OFFICE');await newMemorial(page,'TEST Steinmetz Stein '+randomUUID().slice(0,6));await page.locator('#studio-elements-toggle').click();await page.locator('#studio-elements-panel').getByRole('button',{name:/Grabstein/}).first().click();
 const finder=page.locator('#studio-inspector .stone-finder, .inspector .stone-finder').first(),search=finder.getByRole('searchbox'),stones=finder.getByRole('group',{name:'Stein auswählen'});await search.fill('impla');await expect(stones.getByRole('button',{name:/^Impala/}).first()).toBeVisible();await expect(finder.getByRole('status')).toContainText('ähnlich geschrieben');
 await search.fill('');await finder.getByRole('button',{name:'Grün',exact:true}).click();await expect(finder.getByRole('status')).toContainText('in Grün');await audit(page);await finder.getByRole('button',{name:'Grün',exact:true}).click();
 const name='Hausstein '+randomUUID().slice(0,6);await search.fill(name);await finder.getByRole('button',{name:/selbst anlegen/}).click();await expect(finder.getByRole('textbox',{name:'Name des Steins'})).toHaveValue(name);await finder.getByRole('button',{name:'Speichern und verwenden'}).click();await expect(finder.getByRole('alert')).toContainText('Farbe');
 await finder.getByRole('button',{name:'Blau',exact:true}).click();await audit(page);await finder.getByRole('button',{name:'Speichern und verwenden'}).click();await expect(finder.locator('.chosen-stone')).toContainText(name);await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();
});
test('Stairs can be set and read on a phone without sideways scrolling',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width:390,height:844});await login(page,'OFFICE');await newMemorial(page,'TEST Steinmetz Handy '+randomUUID().slice(0,6));await addStairs(page);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);await page.locator('#studio-elements-toggle').click();await expect(page.locator('#studio-elements-panel').getByRole('button',{name:/^Treppe/}).first()).toBeVisible();await audit(page);
});
test('Bathroom equipment lands on the countertop and inside the room',async({page})=>{
 test.setTimeout(150000);await login(page,'OFFICE');await page.goto('/studio');await page.getByRole('heading',{name:'Was möchten Sie planen?',exact:true}).waitFor();
 await page.getByRole('button',{name:/Raum & Naturstein/}).first().click();await page.getByRole('textbox',{name:'Projektname',exact:true}).fill('TEST Ausstattung '+randomUUID().slice(0,6));await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog'),apply=dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true});await dialog.getByRole('button',{name:/^Bad 3,00/}).click();await apply.click();await expect(dialog).toBeHidden();
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Baugruppe/}).click();await page.locator('.assembly-choice').getByRole('button',{name:/^Arbeitsplatte/}).click();await page.getByRole('button',{name:'In den Plan setzen'}).click();await expect(dialog).toBeHidden();
 // Autosave may store the first object before the second is chosen.
 const sent:any[]=[];page.on('request',request=>{if(request.method()!=='GET'&&request.postData()?.includes('"elementId"')||request.postData()?.includes('add_element'))sent.push(request.postDataJSON());});
 for(const [index,name]of['Waschschale, rund','Badewanne, oval freistehend'].entries()){
  await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Ausstattung/}).click();if(!index)await audit(page);
  await dialog.getByRole('button',{name,exact:true}).click();await expect(dialog.getByRole('textbox',{name:'Breite (mm)',exact:true})).toHaveValue(index?'1700':'420');await apply.click();await expect(dialog).toBeHidden();
 }
 // The stored plan is what counts, not the picture of it.
 await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();await expect.poll(()=>JSON.stringify(sent)).toContain('Badewanne');
 const found:any[]=[];const collect=(value:any)=>{if(value&&typeof value==='object'){if(value.kind&&value.label)found.push(value);Object.values(value).forEach(collect);}};sent.forEach(collect);const elements=found;
 const bowl=elements.find(item=>item.label==='Waschschale'),tub=elements.find(item=>item.label==='Badewanne'),top=elements.find(item=>item.kind==='stone_piece'&&item.purpose==='countertop');
 expect(bowl.transform.position.zMm).toBe(top.transform.position.zMm);expect(Math.abs(Number(bowl.transform.rotationDeg.z))).toBe(180);
 for(const axis of['xMm','yMm'])expect(Number(tub.transform.position[axis])).toBeGreaterThanOrEqual(0);expect(Number(tub.transform.position.xMm)).toBeLessThanOrEqual(3000);expect(Number(tub.transform.position.yMm)).toBeLessThanOrEqual(2400);
});
test('The large portfolio is browsed by brand, kind and series down to one product',async({page})=>{
 test.setTimeout(150000);await login(page,'OFFICE');await page.goto('/studio');await page.getByRole('heading',{name:'Was möchten Sie planen?',exact:true}).waitFor();
 await page.getByRole('button',{name:/Raum & Naturstein/}).first().click();await page.getByRole('textbox',{name:'Projektname',exact:true}).fill('TEST Portfolio '+randomUUID().slice(0,6));await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog'),apply=dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true});await dialog.getByRole('button',{name:/^Bad 3,00/}).click();await apply.click();await expect(dialog).toBeHidden();
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Ausstattung/}).click();
 const status=dialog.locator('.finder-status').first(),results=dialog.getByRole('list',{name:'Gefundene Produkte'});await dialog.getByText('Nach Marke stöbern').click();await dialog.getByRole('group',{name:'Marken'}).getByRole('button',{name:/^Kaldewei/}).click();
 await expect(status).toContainText(/30 von \d{3} Produkten/);await audit(page);await dialog.getByRole('button',{name:'Weitere Produkte anzeigen'}).click();await expect(status).toContainText(/90 von \d{3} Produkten/);
 await dialog.getByRole('group',{name:'Art eingrenzen'}).getByRole('button',{name:/^Duschwanne/}).click();await expect(status).toContainText(/30 von \d{2,3} Produkten/);const series=dialog.getByRole('group',{name:'Serie eingrenzen'});await series.getByRole('button',{name:/weitere$/}).click();await series.getByRole('button',{name:/^SUPERPLAN ZERO/}).click();
 const search=dialog.locator('#add-product-version');await expect(search).toHaveValue(/Kaldewei Duschwanne SUPERPLAN ZERO/i);await search.fill('superplan zero 90x120');await expect(results.getByRole('button').first()).toContainText('1200 × 900 mm');
 await results.getByRole('button').first().click();await expect(dialog.getByText('1200 × 900 mm').first()).toBeVisible();await apply.click();await expect(dialog).toBeHidden();
 // On a phone the filters stay in one line and leave the results in view.
 await page.setViewportSize({width:390,height:844});await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Ausstattung/}).click();await search.fill('kaldewei');await expect(results.getByRole('button').first()).toBeInViewport();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);await audit(page);
});
test('A brand is taken over into the own directory as a whole, and only once',async({page})=>{
 await login(page,'OWNER');await page.goto('/products');await page.getByText('Herstellerkatalog durchsuchen',{exact:true}).click();const brand=page.getByLabel('Marke',{exact:true}),take=page.getByRole('button',{name:'Übernehmen',exact:true});await expect(take).toBeDisabled();await expect(brand.locator('option')).not.toHaveCount(1);
 await brand.selectOption('Effe');await take.click();await expect(page.getByText(/Produkte in Ihr Verzeichnis übernommen|stehen bereits in Ihrem Verzeichnis/)).toBeVisible();await take.click();await expect(page.getByText('Diese Produkte stehen bereits in Ihrem Verzeichnis.')).toBeVisible();await audit(page);
});
test('A wall takes a covering in strips, and a ceiling light hangs below the ceiling',async({page})=>{
 test.setTimeout(150000);await login(page,'OFFICE');await page.goto('/studio');await page.getByRole('heading',{name:'Was möchten Sie planen?',exact:true}).waitFor();
 await page.getByRole('button',{name:/Raum & Naturstein/}).first().click();await page.getByRole('textbox',{name:'Projektname',exact:true}).fill('TEST Wandbelag '+randomUUID().slice(0,6));await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog'),apply=dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true});await dialog.getByRole('button',{name:/^Bad 3,00/}).click();await apply.click();await expect(dialog).toBeHidden();
 const sent:any[]=[];page.on('request',request=>{if(request.method()!=='GET'&&request.postData()?.includes('add_element'))sent.push(request.postDataJSON());});
 const elements=()=>{const found:any[]=[];const collect=(value:any)=>{if(value&&typeof value==='object'){if(value.kind&&value.label)found.push(value);Object.values(value).forEach(collect);}};sent.forEach(collect);return found;};
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Ausstattung/}).click();await dialog.locator('#add-product-version').fill('Nimbus Deckenleuchte');await dialog.locator('.results button').first().click();await expect(dialog.locator('.selected-product')).toContainText('Quelle ansehen (Händler)');await apply.click();await expect(dialog).toBeHidden();
 await page.locator('#studio-elements-toggle').click();await page.locator('#studio-elements-panel').getByRole('button',{name:/Wand 1/}).first().click();
 await page.getByLabel('Wandbelag in Bahnen').selectOption({label:'Glamora GlamFusion Plus, Bahn 95 cm'});
 await expect(page.locator('.cover-count')).toContainText('Bahnen');await expect(page.locator('.covering')).toContainText('0,4 mm stark');await audit(page);
 await page.getByLabel('Wandbelag in Bahnen').selectOption({label:'Wall&decò WET System, Bahn 94 cm'});await expect(page.locator('.covering')).toContainText('Quelle ansehen (Händler)');
 await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();await expect.poll(()=>JSON.stringify(sent)).toContain('GlamFusion');
 const light=elements().find(item=>item.displayShape==='ceiling_light'),cover=elements().find(item=>item.kind==='surface');expect(Number(light.transform.position.zMm)).toBeGreaterThan(2000);expect(cover.transform.rotationDeg.x).toBe('90');expect(cover.surfaceType).toBe('wall');
 // The covering is known again from the wall it lies on.
 await page.locator('#studio-elements-panel').getByRole('button',{name:/Wand 1/}).first().click();await expect(page.locator('.covering').getByRole('button',{name:/Wall&decò WET System öffnen/})).toBeVisible();
});
test('A bathroom is furnished in one step and its plan becomes a saved quote',async({page})=>{
 test.setTimeout(240000);await login(page,'OFFICE');const name='TEST Bad Angebot '+randomUUID().slice(0,6);
 await page.goto('/studio');await page.getByRole('button',{name:/Raum & Naturstein/}).click();await page.getByRole('textbox',{name:'Projektname',exact:true}).fill(name);await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog');for(const [field,value]of[['Lichte Raumbreite (mm)','3400'],['Lichte Raumtiefe (mm)','2600'],['Raumhöhe (mm)','2550'],['Wandstärke ohne Belag (mm)','120']] as const)await dialog.getByRole('textbox',{name:field,exact:true}).fill(value);
 await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Bad einrichten/}).click();
 await expect(page.getByRole('heading',{name:'Bad einrichten'})).toBeVisible();await expect(dialog.locator('li svg')).toHaveCount(4);await audit(page);await dialog.getByRole('button',{name:/^Duschbad/}).click();await expect(dialog).toBeHidden();
 await expect(page.locator('.plan-shape.kind-catalog_object[tabindex="0"]').first()).toBeVisible();
 // The quote takes the saved state, so the open changes are stored first.
 await page.getByRole('button',{name:/^Projekt/}).first().click();await page.getByRole('button',{name:/^Angebot erstellen/}).first().click();await page.waitForURL(/\/quotes\?/,{timeout:30000});
 await expect(page.getByText(/^9 Positionen aus der Planung übernommen$/)).toBeVisible();await expect(page.getByLabel('Titel *')).toHaveValue(name);const lines=page.locator('.line-item');await expect(lines).toHaveCount(11);await expect(page.locator('#line-description-9')).toHaveValue('Lieferung');await expect(page.locator('#line-description-10')).toHaveValue('Montage');
 await expect(page.locator('#line-description-0')).toHaveValue(/Duschwanne/);await expect(page.locator('#line-price-0')).toHaveValue('');await audit(page);
 for(let i=0;i<11;i++)await page.locator('#line-price-'+i).fill('100');
 await chooseSelect(page,page.getByLabel('Kunde *'),{index:1});await page.getByRole('button',{name:'Speichern',exact:true}).click();await page.waitForURL(/\/quotes\/[0-9a-f-]{36}/,{timeout:30000});
 await expect(page.getByText(/1\.309,00\s€ brutto/).first()).toBeVisible();await expect(page.getByText(/Duschwanne/).first()).toBeVisible();
 await page.getByRole('link',{name:'Planung öffnen'}).click();await page.waitForURL(/\/studio\/[0-9a-f-]{36}\?variant=/);
});
test('An L-shaped room is drawn in one step, furnished and measured by its clear floor',async({page})=>{
 test.setTimeout(180000);const problems:string[]=[];page.on('pageerror',error=>problems.push(error.message));await login(page,'PLANNER');await page.goto('/studio');await page.getByRole('button',{name:/Raum & Naturstein/}).click();
 await page.getByRole('textbox',{name:'Projektname',exact:true}).fill('TEST L-Raum '+randomUUID().slice(0,6));await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:'L-Form'}).click();await dialog.getByRole('button',{name:/Bad 4,00/}).click();await audit(page);
 await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
 await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Bad einrichten/}).click();await expect(dialog.locator('li svg')).toHaveCount(4);await dialog.getByRole('button',{name:/^Wannenbad/}).click();await expect(dialog).toBeHidden();
 await expect(page.locator('.plan-shape.kind-catalog_object[tabindex="0"]').first()).toBeVisible();await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();
 await page.reload();await page.locator('#studio-elements-toggle').click();await page.locator('#studio-elements-panel').getByRole('button',{name:/^Raum\s+Raum$/}).click();await expect(page.getByText(/10,20\sm²/).first()).toBeVisible();await audit(page);
 await page.getByRole('button',{name:'3D',exact:true}).first().click();await expect(page.locator('.three-canvas canvas')).toBeVisible();expect(problems).toEqual([]);
});
test('A plan opened on the phone leads to a readable quote without sideways scrolling',async({page})=>{
 test.setTimeout(150000);await page.setViewportSize({width:390,height:844});await login(page,'OFFICE');await newMemorial(page,'TEST Angebot mobil '+randomUUID().slice(0,6));
 await page.getByRole('button',{name:/^Projekt/}).first().click();await page.getByRole('button',{name:/^Angebot erstellen/}).first().click();await page.waitForURL(/\/quotes\?/,{timeout:30000});
 await expect(page.getByText(/^1 Position aus der Planung übernommen$/)).toBeVisible();await expect(page.locator('#line-description-0')).toHaveValue(/600 × 900 × 120 mm/);expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
});
test('The 3D view stays large on the phone and keeps every tool beside an open panel',async({page})=>{
 test.setTimeout(150000);await page.setViewportSize({width:390,height:844});await login(page,'OFFICE');await newMemorial(page,'TEST Ansicht '+randomUUID().slice(0,6));
 await page.getByRole('button',{name:'3D',exact:true}).first().click();const canvas=page.locator('.three-canvas'),row=page.locator('.three-actions');await expect(canvas.locator('canvas')).toBeVisible();
 const clipped=()=>row.evaluate(node=>node.scrollWidth-node.clientWidth);
 expect((await canvas.boundingBox())!.height).toBeGreaterThan(300);expect(await clipped()).toBeLessThanOrEqual(0);expect((await row.boundingBox())!.height).toBeLessThan(60);
 await page.getByRole('button',{name:'Ansicht',exact:true}).click();await page.locator('#studio-camera-tools select').selectOption('studio');await audit(page);
 await page.setViewportSize({width:1100,height:800});const panel=page.locator('#studio-properties-toggle');if(await panel.getAttribute('aria-expanded')!=='true')await panel.click();
 await expect(page.getByRole('button',{name:'Foto erstellen'})).toBeInViewport({ratio:1});await expect(page.getByRole('button',{name:'3D-Datei',exact:true})).toBeInViewport({ratio:1});expect(await clipped()).toBeLessThanOrEqual(0);
});
