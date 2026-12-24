import {expect,test,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {alive,login} from './login.js';
import {chooseSelect} from './select-choice.js';

const audit=async(page:Page)=>expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
async function command(page:Page,name:string,payload:object,record?:{id:string;version:number}){
 const response=await page.request.post('/api/v1/commands',{headers:{origin:new URL(page.url()).origin},data:{name,payload,idempotencyKey:randomUUID(),...(record?{id:record.id,expectedVersion:record.version}:{})}}),body=await response.json();
 expect(response.ok(),name+': '+JSON.stringify(body.error??'')).toBe(true);return body.data??body.result??body;
}
test('The office sets its own delivery, installation and waste once and gets clear feedback',async({page})=>{
 await login(page,'OWNER');await page.goto('/settings?tab=planning-quotes');await alive(page);await expect(page.getByRole('heading',{name:'Angebote aus Planungen',exact:true})).toBeVisible();await audit(page);
 const waste=page.getByLabel('Verschnitt bei Belägen in Prozent'),save=page.getByRole('button',{name:'Vorgaben speichern'}),before=await waste.inputValue();
 await waste.fill('zehn');await save.click();await expect(page.getByRole('alert')).toContainText('Prozentzahl');
 await waste.fill('7,5');await save.click();await expect(page.getByRole('status').filter({hasText:'Gespeichert'})).toBeVisible();await page.reload();await alive(page);await expect(waste).toHaveValue('7,5');
 await waste.fill(before);await save.click();await expect(page.getByRole('status').filter({hasText:'Gespeichert'})).toBeVisible();
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
});
test('A quote with options is accepted from the list with the choice of the customer',async({page})=>{
 await login(page,'OWNER');const suffix=randomUUID().slice(0,6),title='TEST Option Liste '+suffix,line=(description:string,unit_price:string,extra={})=>({description,quantity:'1',unit:'piece',unit_price,tax_rate:'19',discount_percent:'0',line_type:'item',optional:false,selected:true,...extra});
 const customer=await command(page,'crm.customer.create',{name:'TEST Kunde '+suffix}),valid=new Date(Date.now()+30*864e5).toISOString().slice(0,10);
 let quote=await command(page,'sales.quote.create',{title,customer_id:customer.id,currency:'EUR',valid_until:valid,lines:[line('Grabstein','1000'),line('Grablaterne aus Bronze','250',{optional:true,selected:false})]});
 for(const step of ['review','approve','publish'])quote=await command(page,'sales.quote.'+step,{},quote);
 await page.goto('/quotes?q='+encodeURIComponent(title));await page.getByRole('button',{name:'Auswählen',exact:true}).click();await page.getByRole('row').filter({hasText:title}).getByRole('checkbox').check();
 await page.locator('.notice').getByRole('button',{name:/Annahme/}).click();const dialog=page.getByRole('dialog');
 await dialog.getByRole('checkbox',{name:/Grablaterne aus Bronze.*250,00/}).check();await audit(page);
 await dialog.getByLabel(/^Annehmende Person/).fill('Testperson');await dialog.getByLabel(/^Annahmeerklärung/).fill('Schriftlich angenommen mit Laterne.');await chooseSelect(page,dialog.locator('#action-channel'),{value:'written'});
 const confirm=dialog.getByRole('checkbox').last();if(!await confirm.isChecked())await confirm.check();
 await dialog.locator('footer').getByRole('button').last().click();await expect(page.getByText(/Annahme dokumentiert/).first()).toBeVisible({timeout:20000});
 await page.goto('/orders?q='+encodeURIComponent(title));await page.getByRole('link',{name:title}).first().click();await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);await expect(page.getByText(/1\.250,00/).first()).toBeVisible();
});
