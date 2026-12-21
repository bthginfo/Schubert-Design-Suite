import {randomUUID} from 'node:crypto';
import {expect,type Page} from '@playwright/test';

const name='Synthetische Studio-QA Raum 4200 × 3200';
/** Open the shared synthetic room; create it through the normal dialog when the test database does not have it yet. */
export async function openQaRoom(page:Page){
 await page.goto('/studio?q=Synthetische%20Studio-QA');await page.locator('.app-shell[aria-busy="false"]').waitFor();
 await expect(page.getByRole('heading',{name:'Was möchten Sie planen?'})).toBeVisible();
 const link=page.getByRole('link',{name:/Synthetische Studio-QA Raum /}).first();
 if(!await link.count()){await createQaRoom(page);await page.goto('/studio?q=Synthetische%20Studio-QA');}
 await link.click();await expect(page.locator('.studio-workspace')).toBeVisible();
}
async function createQaRoom(page:Page){
 const response=await page.request.post('/api/v1/commands',{headers:{origin:new URL(page.url()).origin},data:{name:'planning.project.create',payload:{kind:'room_plan',name},idempotencyKey:randomUUID()}});
 expect(response.ok()).toBe(true);const {result}=await response.json();await page.goto(`/studio/${result.project.id}?variant=${result.variant.id}`);
 await expect(page.locator('.studio-workspace')).toBeVisible();await page.getByRole('button',{name:'Raum anlegen',exact:true}).click();const dialog=page.getByRole('dialog');
 for(const [label,value] of [['Lichte Raumbreite (mm)','4200'],['Lichte Raumtiefe (mm)','3200'],['Raumhöhe (mm)','2600'],['Wandstärke ohne Belag (mm)','200']])await dialog.getByLabel(label,{exact:true}).fill(value);
 await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
 await page.getByRole('button',{name:'Speichern',exact:true}).click();await expect(page.getByRole('button',{name:'Speichern',exact:true})).toBeDisabled();
}
