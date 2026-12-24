import {expect,test,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import {login} from './login.js';
import {studioPanel} from './select-choice.js';

async function command(page:Page,name:string,payload:unknown){
  const response=await page.request.post('/api/v1/commands',{headers:{origin:new URL(page.url()).origin},data:{name,payload,idempotencyKey:randomUUID()}});
  expect(response.ok(),await response.text()).toBe(true);return(await response.json()).result;
}
async function roomPlan(page:Page,name:string,shape:'Rechteck'|'L-Form'){
  const result=await command(page,'planning.project.create',{kind:'room_plan',name:`TEST ${name} ${randomUUID().slice(0,6)}`});
  await page.goto(`/studio/${result.project.id}?variant=${result.variant.id}`);await expect(page.locator('.studio-workspace')).toBeVisible();
  await page.getByRole('button',{name:'Raum anlegen',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:shape,exact:true}).click();
  await dialog.getByRole('button',{name:/4,00 × 3,00/}).click();await dialog.getByRole('button',{name:'In den Plan übernehmen',exact:true}).click();await expect(dialog).toBeHidden();
}
async function save(page:Page){const button=page.getByRole('button',{name:'Speichern',exact:true});if(await button.isEnabled())await button.click();await expect(button).toBeDisabled();}

for(const phone of [false,true])test(`plans a sloped ceiling ${phone?'on the phone':'at the desk'} and keeps it`,async({page})=>{
  await page.setViewportSize(phone?{width:390,height:844}:{width:1440,height:950});
  await login(page,'PLANNER');await roomPlan(page,'Dachraum','Rechteck');
  const slopes=page.locator('.slopes');if(!await slopes.isVisible())await studioPanel(page,'properties');
  await slopes.getByRole('button',{name:'Dachschräge hinzufügen',exact:true}).click();
  await slopes.getByLabel('Kniestock',{exact:true}).fill('90 cm');await slopes.getByLabel('Kniestock',{exact:true}).press('Tab');
  await slopes.getByLabel('Volle Höhe ab',{exact:true}).fill('1600');await slopes.getByLabel('Volle Höhe ab',{exact:true}).press('Tab');
  await expect(slopes.getByLabel('Dachneigung',{exact:true})).toHaveValue('45');
  await slopes.getByRole('button',{name:'Dachschräge anlegen',exact:true}).click();
  await expect(slopes.getByRole('group',{name:'Wand 1, unten im Plan'})).toBeVisible();await expect(slopes).toContainText('9,05 m²');
  // What cannot be built is refused beside the field, and the old value returns.
  await slopes.getByLabel('Kniestock',{exact:true}).fill('2600');await slopes.getByLabel('Kniestock',{exact:true}).press('Tab');
  await expect(slopes.getByRole('alert')).toContainText('Kniestock');await expect(slopes.getByLabel('Kniestock',{exact:true})).toHaveValue('900');
  const audit=await new AxeBuilder({page}).include('.slopes').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(audit.violations).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);
  if(phone)await page.getByRole('button',{name:'Eigenschaften schließen',exact:true}).click();
  await expect(page.locator('.height-line')).toHaveText(['Höhe 2,00 m','Volle Höhe 2,50 m']);
  await save(page);await page.reload();await expect(page.locator('.height-line')).toHaveCount(2);
});

test('a tap on a short wall shows its measure, a tap beside the plan puts it away',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),page=await context.newPage();
  await login(page,'PLANNER');await roomPlan(page,'Kurze Wand','L-Form');
  const close=page.getByRole('button',{name:'Eigenschaften schließen',exact:true});if(await close.isVisible())await close.click();
  const measures=page.locator('.dimension-annotation text'),chosen=page.locator('.plan-shape[aria-pressed="true"]'),canvas=(await page.locator('.plan-shape.kind-room').first().boundingBox())!;
  const beside=()=>page.touchscreen.tap(Math.max(12,canvas.x-40),canvas.y+canvas.height+60);
  await beside();await expect(chosen).toHaveCount(0);const quiet=await measures.count();
  let revealed=false;for(const wall of await page.locator('.plan-shape.kind-wall').all()){const box=(await wall.boundingBox())!;await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);await expect(chosen.first()).toBeVisible();if(await measures.count()>quiet)revealed=true;}
  expect(revealed).toBe(true);await beside();await expect(chosen).toHaveCount(0);await expect(measures).toHaveCount(quiet);await context.close();
});

test('a quote draft says what changed in its plan and takes it over',async({page})=>{
  test.setTimeout(120_000);await page.setViewportSize({width:1440,height:1000});await login(page,'OWNER');
  const customer=`TEST Planstand ${randomUUID().slice(0,6)}`;await command(page,'crm.customer.create',{name:customer});
  await roomPlan(page,'Planstand','L-Form');const dialog=page.getByRole('dialog');
  await page.locator('#studio-add-element').click();await page.locator('#studio-add-menu').getByRole('button',{name:/^Bad einrichten/}).click();await dialog.getByRole('button',{name:/^Duschbad/}).first().click();await expect(dialog).toBeHidden();
  await save(page);const studio=page.url();
  await page.getByRole('button',{name:/^Projekt/}).first().click();await page.getByRole('button',{name:/^Angebot erstellen/}).first().click();await page.waitForURL(/\/quotes\?/);
  const lines=page.locator('.line-item');await expect(lines.first()).toBeVisible();const before=await lines.count();for(let i=0;i<before;i++)await page.locator(`#line-price-${i}`).fill('100');
  const combo=page.getByRole('combobox',{name:'Kunde *'});await combo.click();await page.keyboard.type(customer);await page.getByRole('option',{name:new RegExp(customer)}).first().click();
  await page.getByRole('button',{name:'Speichern',exact:true}).click();await page.waitForURL(/\/quotes\/[0-9a-f-]{36}/);const quote=page.url();await expect(page.locator('.plan-changes')).toHaveCount(0);
  await page.goto(studio);await expect(page.locator('.studio-workspace')).toBeVisible();await studioPanel(page,'elements');await page.locator('#studio-elements-panel').getByRole('button',{name:/^Spiegel/}).first().click();
  await page.getByRole('button',{name:'Löschen',exact:true}).first().click();const confirm=dialog.getByRole('button',{name:/Entfernen|Löschen/}).first();if(await confirm.isVisible())await confirm.click();await save(page);
  await page.goto(quote);await expect(page.locator('.plan-changes')).toContainText('Spiegel');await page.getByRole('button',{name:'Ins Angebot übernehmen',exact:true}).click();
  await expect(dialog.locator('.line-item')).toHaveCount(before-1);await dialog.getByRole('button',{name:'Speichern',exact:true}).click();await expect(dialog).toBeHidden();await expect(page.locator('.plan-changes')).toHaveCount(0);
});
