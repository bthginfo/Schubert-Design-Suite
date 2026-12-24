import {expect,test,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {alive,login} from './login.js';

const label='Teilen: Link für Kunden erstellen';
async function newMemorial(page:Page,name:string){
 await page.goto('/studio');await alive(page);await page.getByRole('heading',{name:'Was möchten Sie planen?',exact:true}).waitFor();await page.getByRole('textbox',{name:'Projektname',exact:true}).fill(name);await page.getByRole('button',{name:'Planung beginnen',exact:true}).click();
 const dialog=page.getByRole('dialog');for(const [field,value]of[['Breite (mm)','600'],['Höhe (mm)','900'],['Materialstärke (mm)','120']] as const)await dialog.getByRole('textbox',{name:field,exact:true}).fill(value);
 await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
}
const audit=async(page:Page)=>expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);

test('Office shares an unsaved plan, the customer opens it without an account and loses access when it is revoked',async({page,browser,baseURL})=>{
 test.setTimeout(120000);const name='TEST Kundenlink '+randomUUID().slice(0,6);await login(page,'OFFICE');
 // A plan saves itself after a moment. Hold that back so the link is certainly requested while the plan is still unsaved.
 let letSave=()=>{};const held=new Promise<void>(done=>{letSave=done;});await page.route('**/api/v1/designs/*/commands',async route=>{await held;await route.continue();});await newMemorial(page,name);
 await page.getByRole('button',{name:label,exact:true}).click();const dialog=page.getByRole('dialog',{name:'Planung zeigen'});await audit(page);
 await dialog.getByLabel('Nachricht (optional)').fill('Bitte schauen Sie in Ruhe.');await dialog.getByLabel(/Maße zeigen/).check();await dialog.getByLabel('Mit Passwort schützen').check();await dialog.getByLabel('Passwort (mindestens 8 Zeichen)').fill('granit-2026');
 await dialog.getByRole('button',{name:'Speichern und Link erstellen'}).click();letSave();const link=await dialog.getByLabel('Link zur Planung').inputValue();expect(link).toContain('/ansicht/');
 const visitor=await browser.newContext({baseURL,viewport:{width:390,height:844},locale:'de-DE'}),guest=await visitor.newPage();const answer=await guest.goto(new URL(link).pathname);expect(answer!.headers()['cache-control']).toContain('no-store');
 await expect(guest.getByRole('heading',{name:'Planung ansehen'})).toBeVisible();expect(await guest.content()).not.toContain(name);await audit(guest);
 await guest.getByLabel('Passwort').fill('falsch-2026');await guest.getByRole('button',{name:'Ansicht öffnen'}).click();await expect(guest.getByRole('alert')).toBeVisible();
 await guest.getByLabel('Passwort').fill('granit-2026');await guest.getByRole('button',{name:'Ansicht öffnen'}).click();await expect(guest.getByRole('heading',{name})).toBeVisible();await expect(guest.locator('.three-canvas canvas')).toBeVisible();
 await expect(guest.getByText('600 × 900 × 120 mm')).toBeVisible();await expect(guest.getByText('Bitte schauen Sie in Ruhe.')).toBeVisible();await expect(guest.getByRole('button',{name:/Speichern|3D-Datei/})).toHaveCount(0);
 expect(await guest.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);await audit(guest);
 const drawing=await guest.request.get('/api/v1/shares/'+new URL(link).pathname.split('/').pop()+'/plan.pdf');expect(drawing.status()).toBe(200);expect((await drawing.body()).subarray(0,4).toString()).toBe('%PDF');
 await dialog.getByRole('button',{name:/Link „.*“ sperren/}).click();await dialog.getByRole('button',{name:'Endgültig sperren'}).click();await expect(dialog.getByRole('heading',{name:'Aktive Links'})).toHaveCount(0);
 await guest.reload();await expect(guest.getByRole('heading',{name:'Diese Ansicht ist nicht mehr verfügbar'})).toBeVisible();await visitor.close();
});
test('A planner learns who may create customer links',async({page})=>{
 await login(page,'PLANNER');await newMemorial(page,'TEST Kundenlink Planung '+randomUUID().slice(0,6));await page.getByRole('button',{name:label,exact:true}).click();
 await expect(page.getByText('Links für Kunden erstellen Büro und Geschäftsführung.',{exact:false})).toBeVisible();await expect(page.getByRole('button',{name:/Link erstellen/})).toHaveCount(0);
});
