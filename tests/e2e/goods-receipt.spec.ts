import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {login} from './login.js';
import {chooseSelect,nativeSelect,visibleSelect} from './select-choice.js';

test('The workshop finds an overdue delivery on its phone and books the proposed goods',async({page,browser})=>{
  await login(page,'OWNER');
  const origin=new URL(page.url()).origin,name=randomUUID().slice(0,8);
  const command=async(command:string,payload:Record<string,unknown>,record?:{id:string;version:number})=>{
    const response=await page.request.post('/api/v1/commands',{headers:{origin},data:{name:command,payload,id:record?.id,expectedVersion:record?.version,idempotencyKey:randomUUID()}}),body=await response.json();
    expect(response.ok(),body.error?.message).toBeTruthy();return body.result;
  };
  const supplier=await command('purchasing.supplier.create',{name:'TEST Lieferant '+name}),product=await command('catalog.product.create',{name:'TEST Dübel '+name,unit:'piece',kind:'merchandise'});
  await command('inventory.item.create',{name:'TEST Regal '+name,unit:'piece',quantity:'0',product_id:product.id});
  // The other unit needs a proven conversion, so it is offered but never proposed.
  await command('inventory.item.create',{name:'TEST Fläche '+name,unit:'m2',quantity:'0',product_id:product.id});
  const order=await command('purchasing.order.create',{title:'TEST Lieferung '+name,supplier_id:supplier.id,currency:'EUR',delivery_date:'2001-01-02',lines:[{description:'Dübel',quantity:'12',unit:'piece',unit_price:'2',tax_rate:'19',product_id:product.id}]});
  await command('purchasing.order.approve',{},order);
  const phone=await browser.newContext({viewport:{width:390,height:844}});
  try{
    const worker=await phone.newPage();await login(worker,'WORKSHOP');
    const expected=worker.getByRole('region',{name:'Erwartete Lieferungen'}),delivery=expected.getByRole('link',{name:new RegExp('TEST Lieferung '+name)});
    await expect(delivery).toContainText('Überfällig seit 2. Januar 2001');await expect(expected).not.toContainText('€');await delivery.click();
    await worker.locator('main').getByRole('button',{name:/Wareneingang buchen/}).first().click();
    const dialog=worker.getByRole('dialog');await expect(await visibleSelect(worker,dialog.locator('#action-stock_item_id'))).toHaveValue(new RegExp('TEST Regal '+name+'.*Stück'));
    await expect(dialog.locator('#action-quantity')).toHaveValue('12');await dialog.locator('#action-quantity').fill('5');await dialog.locator('#action-reason').fill('Lieferschein 4711');
    await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:/Wareneingang buchen/}).click();await expect(dialog).toHaveCount(0);
    await worker.locator('main').getByRole('button',{name:/Wareneingang buchen/}).first().click();await expect(worker.getByRole('dialog').locator('#action-quantity')).toHaveValue('7');
  }finally{await phone.close();}
});

test('The workshop photographs the delivery note, creates the slab and is back in the booking',async({page,browser})=>{
  await login(page,'OWNER');
  const origin=new URL(page.url()).origin,name=randomUUID().slice(0,8);
  const command=async(command:string,payload:Record<string,unknown>,record?:{id:string;version:number})=>{
    const response=await page.request.post('/api/v1/commands',{headers:{origin},data:{name:command,payload,id:record?.id,expectedVersion:record?.version,idempotencyKey:randomUUID()}}),body=await response.json();
    expect(response.ok(),body.error?.message).toBeTruthy();return body.result;
  };
  const supplier=await command('purchasing.supplier.create',{name:'TEST Steinlieferant '+name}),product=await command('catalog.product.create',{name:'TEST Granit '+name,unit:'m2',kind:'merchandise'});
  // Two slabs already fit, so nothing could be proposed without knowing the new one.
  for(const nr of ['A','B'])await command('inventory.item.create',{name:`TEST Platte ${nr} ${name}`,unit:'m2',kind:'slab',quantity:'0',width_mm:'2000',height_mm:'1000',thickness_mm:'30',product_id:product.id});
  const order=await command('purchasing.order.create',{title:'TEST Platten '+name,supplier_id:supplier.id,currency:'EUR',lines:[{description:'Granit 30 mm',quantity:'9',unit:'m2',unit_price:'2',tax_rate:'19',product_id:product.id}]});
  await command('purchasing.order.approve',{},order);
  const phone=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const worker=await phone.newPage();await login(worker,'WORKSHOP');await worker.goto('/purchase-orders/'+order.id);
    const book=worker.locator('main').getByRole('button',{name:/Wareneingang buchen/}).first(),dialog=worker.getByRole('dialog');await book.click();
    const photo=dialog.getByRole('group',{name:'Lieferschein'}),chooser=worker.waitForEvent('filechooser');await photo.getByRole('button',{name:'Foto aufnehmen'}).click();
    const picture=await worker.evaluate(text=>{const canvas=document.createElement('canvas');canvas.width=600;canvas.height=800;const context=canvas.getContext('2d')!;context.fillText(text,40,40);return canvas.toDataURL('image/png').split(',')[1]!;},name);
    await (await chooser).setFiles({name:'IMG_0001.png',mimeType:'image/png',buffer:Buffer.from(picture,'base64')});
    const filed=photo.getByRole('listitem').filter({hasText:/Lieferschein PUR-.*\.png/});await expect(filed).toBeVisible({timeout:20_000});await expect(photo).toContainText(/Bei der Bestellung abgelegt/);
    await dialog.getByRole('link',{name:/im Lager anlegen/}).click();await expect(worker).toHaveURL(/\/stock/);
    await dialog.locator('#field-name').fill('TEST Neue Platte '+name);await chooseSelect(worker,dialog.locator('#field-kind'),{value:'slab'});
    for(const [key,value] of [['width_mm','3000'],['height_mm','2000'],['thickness_mm','30']])await dialog.locator('#field-'+key).fill(value!);
    await dialog.getByRole('button',{name:'Speichern'}).click();await expect(worker).toHaveURL(new RegExp('/purchase-orders/'+order.id+'$'));
    await expect(await visibleSelect(worker,dialog.locator('#action-stock_item_id'))).toHaveValue(new RegExp('TEST Neue Platte '+name));await expect(dialog.locator('#action-quantity')).toHaveValue('6');await expect(filed).toBeVisible();
    await dialog.locator('#action-reason').fill('Lieferschein 4712');await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:/Wareneingang buchen/}).click();await expect(dialog).toHaveCount(0);
    await expect(worker.locator('main')).toContainText('Teilweise');await worker.reload();await expect(book).toBeVisible();await expect(dialog).toHaveCount(0);
  }finally{await phone.close();}
  await page.goto('/purchase-orders/'+order.id+'?tab=documents');await expect(page.locator('main')).toContainText('Lieferschein PUR-');
});

test('Employment and calendar take their holiday region from the same list',async({page})=>{
  await login(page,'HR');
  await page.goto('/work-calendars?create=1');const dialog=page.getByRole('dialog'),region=dialog.locator('#field-region');
  await dialog.locator('#field-name').fill('TEST Kalender '+randomUUID().slice(0,8));await dialog.locator('#field-year').fill('2031');await chooseSelect(page,region,{label:'Rheinland-Pfalz'});
  await dialog.getByRole('button',{name:/Gesetzliche Feiertage/}).click();await expect(dialog.locator('#field-holiday_dates')).toHaveValue(/01\.11\.2031|2031-11-01/);
  // A region outside the list stays possible, for example a city with a holiday of its own.
  await chooseSelect(page,region,{label:'Andere Region'});await dialog.getByLabel('Name der anderen Feiertagsregion').fill('Augsburg');
  await expect(await nativeSelect(page,region)).toHaveValue('other');await dialog.getByRole('button',{name:'Speichern'}).click();await expect(dialog).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Augsburg');
  await page.goto('/employment-periods?create=1');await expect((await nativeSelect(page,page.locator('#field-holiday_region'))).locator('option',{hasText:'Rheinland-Pfalz'})).toHaveCount(1);
});
