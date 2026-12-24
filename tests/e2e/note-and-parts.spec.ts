import {expect,test,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {alive,login} from './login.js';

async function command(page:Page,name:string,payload:Record<string,unknown>){
 const response=await page.request.post('/api/v1/commands',{headers:{origin:new URL(page.url()).origin},data:{name,payload,idempotencyKey:randomUUID()}});
 expect(response.status(),name).toBe(200);
 return (await response.json()).result;
}

test('A note saved right before another part of the order opens is shown there',async({page})=>{
 await login(page);
 const marker=randomUUID().slice(0,7);
 const customer=await command(page,'crm.customer.create',{name:'TEST · Notiz '+marker,party_type:'person',street:'TEST 4',postal_code:'85435',city:'Erding',country:'DE'});
 const order=await command(page,'sales.order.create',{title:'TEST · Notiz '+marker,customer_id:customer.id,currency:'EUR',lines:[{description:'Aufmaß',quantity:'1',unit:'piece',unit_price:'200',tax_rate:'19'}]});
 await page.goto(`/orders/${order.id}?tab=communication`);await alive(page);
 // The reload after saving takes its time, the next part opens at once: the running reload is given up on the way.
 await page.route('**/__data.json*',async route=>{await new Promise(resolve=>setTimeout(resolve,1200));await route.continue();});
 const text='Grabstelle vor Ort zeigen lassen '+marker;
 await page.locator('textarea').first().fill(text);
 const saved=page.waitForResponse(response=>response.url().endsWith('/api/v1/commands')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'Notiz speichern',exact:true}).click();
 expect((await saved).status()).toBe(200);
 await page.getByRole('link',{name:'Zum Verlauf'}).click();
 await expect(page).toHaveURL(new RegExp(`/orders/${order.id}$`));
 await expect(page.getByText(text).first()).toBeVisible({timeout:15_000});
});
