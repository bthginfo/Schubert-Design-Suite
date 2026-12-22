import {expect,test,type Locator,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {login} from './login.js';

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
 for(const [index,name]of['Waschschale, rund','Badewanne, oval freistehend'].entries()){
  await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Ausstattung/}).click();if(!index)await audit(page);
  await dialog.getByRole('button',{name,exact:true}).click();await expect(dialog.getByRole('textbox',{name:'Breite (mm)',exact:true})).toHaveValue(index?'1700':'420');await apply.click();await expect(dialog).toBeHidden();
 }
 // The stored plan is what counts, not the picture of it.
 const sent:any[]=[];page.on('request',request=>{if(request.method()!=='GET'&&request.postData()?.includes('Badewanne'))sent.push(request.postDataJSON());});
 await page.keyboard.press('Control+s');await expect(page.getByText(/^Gespeichert/).first()).toBeVisible();expect(sent.length).toBeGreaterThan(0);
 const found:any[]=[];const collect=(value:any)=>{if(value&&typeof value==='object'){if(value.kind&&value.label)found.push(value);Object.values(value).forEach(collect);}};sent.forEach(collect);const elements=found;
 const bowl=elements.find(item=>item.label==='Waschschale'),tub=elements.find(item=>item.label==='Badewanne'),top=elements.find(item=>item.kind==='stone_piece'&&item.purpose==='countertop');
 expect(bowl.transform.position.zMm).toBe(top.transform.position.zMm);expect(Math.abs(Number(bowl.transform.rotationDeg.z))).toBe(180);
 for(const axis of['xMm','yMm'])expect(Number(tub.transform.position[axis])).toBeGreaterThanOrEqual(0);expect(Number(tub.transform.position.xMm)).toBeLessThanOrEqual(3000);expect(Number(tub.transform.position.yMm)).toBeLessThanOrEqual(2400);
});
