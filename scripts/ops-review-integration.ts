import assert from 'node:assert/strict';
import {createHmac,generateKeyPairSync,randomUUID,sign} from 'node:crypto';
import {createServer} from 'node:http';
import {withTenant,insert,insertMany,one,rows} from '@schubert/db';
import {baseData,executeCommand,exportTable,invalidateReads,loadPage,processPending,referenceSearch} from '@schubert/application';
import {hash} from '../packages/application/src/core.js';
import {runErasure} from '../packages/application/src/privacy.js';
import {createSuiteReadScope} from '../packages/application/src/assistant-suite.js';
import {rolePermissions} from '@schubert/domain';
import {portalToken,portalLogin,portalContext,portalPage,portalMessage,portalDeclaration} from '../packages/application/src/portal.js';
import {dispatchNotifications} from '../packages/application/src/notifications.js';
import {reconcileWork} from '../packages/application/src/reconcile.js';
import {scheduleBackupIn} from '../packages/application/src/backup.js';
import {backupStatus} from '../packages/application/src/backup-status.js';
import {assertDocumentTarget} from '../packages/application/src/document-access.js';
import type {ActorContext} from '@schubert/contracts';

/** Regression checks for the operations review: stock, purchasing, time, leave, tasks, imports and lists. */
export async function opsReviewIntegration(actor:(role:string)=>ActorContext,test:(label:string,run:()=>Promise<void>)=>Promise<void>){
 const owner=actor('Owner');
 const call=async(ctx:ActorContext,name:string,payload:Record<string,unknown>={},record?:any):Promise<any>=>{const result=await executeCommand(ctx,{name,id:record?.id,expectedVersion:record?.version,idempotencyKey:randomUUID(),payload});invalidateReads(ctx);return result;};
 const query=(sql:string,params:unknown[]=[])=>withTenant(owner,db=>rows<any>(db,sql,params));
 const record=(table:string,id:string)=>withTenant(owner,db=>one<any>(db,'SELECT * FROM '+table+' WHERE id=$1',[id])) as Promise<any>;
 /** Finds the amounts of the test order as whole numbers, never as digits inside an identifier. */
 const priced=(value:unknown)=>/(?<![\w-])(?:417|1251|1488)(?:\.\d+)?(?![\w-])/.test(JSON.stringify(value));
 const page=(ctx:ActorContext,path:string):Promise<any>=>{invalidateReads(ctx);const url=new URL('https://test.invalid/'+path);return loadPage(ctx,url.pathname,url);};
 const code=(expected:string)=>(error:any)=>{assert.equal(error.code,expected);return true;};
 const person=async(role='Employee'):Promise<ActorContext>=>{const marker=randomUUID(),user=await call(owner,'administration.user.create',{name:'Synthetische Person '+marker,email:'ops-'+marker+'@example.invalid',password:'Synthetic!'+randomUUID(),role}),profile=await call(owner,'workforce.employee.create',{name:user.name,user_id:user.user_id});return{...actor(role),role:role as ActorContext['role'],permissions:rolePermissions[role as keyof typeof rolePermissions],actorId:user.user_id,employeeId:profile.id};};
 const order=async()=>{const customer=await call(owner,'crm.customer.create',{name:'Synthetischer Kunde '+randomUUID()});return call(owner,'sales.order.create',{title:'Synthetischer Auftrag '+randomUUID(),customer_id:customer.id,currency:'EUR'});};
 const location=()=>call(owner,'inventory.location.create',{name:'Synthetischer Lagerort '+randomUUID()});
 const stock=(data:Record<string,unknown>)=>call(owner,'inventory.item.create',{name:'Synthetischer Bestand '+randomUUID(),unit:'m',...data});
 const file={mime_type:'application/pdf',size_bytes:1,content_hash:'0'.repeat(64)};
 const actual=(from:string,to:string)=>({started_at:from,ended_at:to,breaks:[],order_id:null,activity:'Allgemeines',reason:'Synthetische Nacherfassung'});

 await test('Paging a list with rows from one transaction reaches every row exactly once',async()=>{
  const marker='Synthetik Seite '+randomUUID();
  await withTenant(owner,db=>insertMany(db,'parties',Array.from({length:60},(_,i)=>({...baseData(owner),id:randomUUID(),name:marker+' '+i,is_customer:true,active:true,status:'active'}))));
  const seen:string[]=[];let cursor:string|null=null;
  for(let i=0;i<5;i++){const result:any=await page(owner,'customers?q='+encodeURIComponent(marker)+(cursor?'&cursor='+encodeURIComponent(cursor):''));seen.push(...result.records.map((r:any)=>r.id));assert(result.records.every((r:any)=>!('cursor_created' in r)));if(!result.summary.hasMore)break;cursor=result.summary.nextCursor;}
  assert.equal(seen.length,60);assert.equal(new Set(seen).size,60);
 });
 await test('An inventory count compares with the book stock at the moment of counting and settles state and value',async()=>{
  const place=await location(),job=await order(),used=await stock({quantity:'10',cost_total:'100',location_id:place.id}),empty=await stock({quantity:'2',cost_total:'20',location_id:place.id}),gone=await stock({quantity:'4',cost_total:'40',location_id:place.id});
  await call(owner,'inventory.stock.move',{kind:'consume',quantity:'2',order_id:job.id,reason:'Vollständig verbraucht'},empty);
  let count=await call(owner,'inventory.count.create',{name:'Synthetische Zählung '+randomUUID(),count_date:'2026-12-21',location_id:place.id});count=await call(owner,'inventory.count.prepare',{},count);
  await call(owner,'inventory.stock.move',{kind:'consume',quantity:'3',order_id:job.id,reason:'Entnahme vor dem Zählen'},used);
  const lines=await query('SELECT * FROM inventory_count_lines WHERE inventory_count_id=$1',[count.id]),counted:Record<string,string>={[used.id]:'7',[empty.id]:'5',[gone.id]:'0'};
  for(const line of lines)await call(owner,'inventory.count.record',{counted_quantity:counted[line.stock_item_id]},line);
  await call(owner,'inventory.stock.move',{kind:'consume',quantity:'1',order_id:job.id,reason:'Entnahme nach dem Zählen'},await record('stock_items',used.id));
  // A second count after that withdrawal confirms the first one, although the plain number differs.
  await call(owner,'inventory.count.record',{counted_quantity:'6'},await record('inventory_count_lines',lines.find(l=>l.stock_item_id===used.id).id));
  await call(owner,'inventory.count.close',{reason:'Zählung geprüft'},count);
  const a=await record('stock_items',used.id),b=await record('stock_items',empty.id),c=await record('stock_items',gone.id);
  assert.equal(Number(a.quantity),6);assert.equal(Number(a.cost_total),60);
  assert.equal(Number(b.quantity),5);assert.equal(b.status,'available');assert.equal(b.cost_total,null);
  assert.equal(Number(c.quantity),0);assert.equal(c.status,'consumed');assert.equal(Number(c.cost_total),0);
  await call(owner,'inventory.stock.reserve',{order_id:job.id,quantity:'1'},b);
 });
 await test('Contradictory counts still need a decision, and the chosen count keeps later withdrawals booked',async()=>{
  const place=await location(),job=await order(),item=await stock({quantity:'10',cost_total:'100',location_id:place.id});let count=await call(owner,'inventory.count.create',{name:'Synthetische Klärung '+randomUUID(),count_date:'2026-12-21',location_id:place.id});count=await call(owner,'inventory.count.prepare',{},count);
  const [line]=await query('SELECT * FROM inventory_count_lines WHERE inventory_count_id=$1',[count.id]);await call(owner,'inventory.count.record',{counted_quantity:'10'},line);
  await call(owner,'inventory.stock.move',{kind:'consume',quantity:'2',order_id:job.id,reason:'Entnahme nach dem Zählen'},item);await call(owner,'inventory.count.record',{counted_quantity:'9'},await record('inventory_count_lines',line.id));
  await assert.rejects(()=>call(owner,'inventory.count.close',{reason:'Noch ungeklärt'},count),code('COUNT_INCOMPLETE'));
  const [first]=await query('SELECT id,book_quantity::text FROM inventory_count_observations WHERE line_id=$1 AND quantity=10',[line.id]);assert.equal(Number(first.book_quantity),10);
  await call(owner,'inventory.count.resolve',{observation_id:first.id,reason:'Erste Zählung nach Prüfung bestätigt'},await record('inventory_count_lines',line.id));await call(owner,'inventory.count.close',{reason:'Widerspruch geklärt'},count);
  assert.equal(Number((await record('stock_items',item.id)).quantity),8);
 });
 await test('A count needs stock and keeps its place once it runs',async()=>{
  const place=await location(),other=await location();let count=await call(owner,'inventory.count.create',{name:'Synthetische Zählung '+randomUUID(),count_date:'2026-12-21',location_id:place.id});
  await assert.rejects(()=>call(owner,'inventory.count.prepare',{},count),code('COUNT_EMPTY'));
  await stock({quantity:'4',cost_total:'8',location_id:place.id});const used=await stock({kind:'slab',unit:'m2',quantity:'1',cost_total:'5',location_id:place.id,width_mm:'1000',height_mm:'1000'}),job=await order();
  await call(owner,'inventory.stock.move',{kind:'consume',quantity:'1',order_id:job.id,reason:'Platte aufgebraucht'},used);
  count=await call(owner,'inventory.count.prepare',{},count);
  const lines=await query('SELECT stock_item_id FROM inventory_count_lines WHERE inventory_count_id=$1',[count.id]);assert.equal(lines.length,1);assert.notEqual(lines[0].stock_item_id,used.id);
  await assert.rejects(()=>call(owner,'inventory.count.update',{location_id:other.id},count),code('COUNT_SCOPE_FIXED'));
 });
 await test('Consumption without an order can be returned, and foreign orders stay closed to unassigned people',async()=>{
  const job=await order();let item=await stock({quantity:'10',cost_total:'100'});
  item=await call(owner,'inventory.stock.move',{kind:'consume',quantity:'4',reason:'Werkstattbedarf'},item);
  const [free]=await query("SELECT id FROM stock_movements WHERE stock_item_id=$1 AND kind='consume'",[item.id]);
  item=await call(owner,'inventory.stock.move',{kind:'return',quantity:'1',source_movement_id:free.id,reason:'Nicht gebraucht'},item);assert.equal(Number(item.quantity),7);assert.equal(Number(item.cost_total),70);
  item=await call(owner,'inventory.stock.move',{kind:'consume',quantity:'2',order_id:job.id,reason:'Für den Auftrag'},item);
  const [bound]=await query("SELECT id FROM stock_movements WHERE stock_item_id=$1 AND kind='consume' AND order_id=$2",[item.id,job.id]);
  item=await call(owner,'inventory.stock.move',{kind:'return',quantity:'1',source_movement_id:bound.id,reason:'Rest zurück'},item);
  const [back]=await query("SELECT order_id FROM stock_movements WHERE source_movement_id=$1",[bound.id]);assert.equal(back.order_id,job.id);
  const worker=await person('Workshop');await assert.rejects(()=>call(worker,'inventory.stock.reserve',{order_id:job.id,quantity:'1'},item),code('NOT_FOUND'));await assert.rejects(()=>call(worker,'inventory.stock.move',{kind:'consume',quantity:'1',order_id:job.id,reason:'Fremder Auftrag'},item),code('NOT_FOUND'));
 });
 await test('A partly used slab is cut from what is left and one slab cannot grow by a receipt',async()=>{
  const job=await order();let slab=await stock({kind:'slab',quantity:'6',unit:'m2',width_mm:'3000',height_mm:'2000',cost_total:'600'});
  await assert.rejects(()=>call(owner,'inventory.stock.move',{kind:'receipt',quantity:'1',receipt_cost:'50',reason:'Weitere Ware'},slab),code('SLAB_RECEIPT'));
  slab=await call(owner,'inventory.stock.move',{kind:'consume',quantity:'4',order_id:job.id,reason:'Teil verbraucht'},slab);
  const part=(area:string)=>[{name:'Teil',kind:'finished',quantity:'1',unit:'piece',area_mm2:'1500000'},{name:'Verschnitt',kind:'scrap',quantity:'1',unit:'piece',area_mm2:area}];
  await assert.rejects(()=>call(owner,'inventory.cutting.complete',{outputs:part('4500000')},slab));
  const result=await call(owner,'inventory.cutting.complete',{outputs:part('500000')},slab);assert.equal(Number(result.outputs[0].cost_total),150);
 });
 await test('A reservation follows the finished parts of a cut while a remnant becomes free',async()=>{
  const job=await order();let slab=await stock({kind:'slab',quantity:'6',unit:'m2',width_mm:'3000',height_mm:'2000',cost_total:'600'});slab=await call(owner,'inventory.stock.reserve',{order_id:job.id,quantity:'6'},slab);
  const [part,rest]=(await call(owner,'inventory.cutting.complete',{outputs:[{name:'Teil',kind:'finished',quantity:'1',unit:'piece',area_mm2:'4000000'},{name:'Rest',kind:'remnant',quantity:'1',unit:'piece',area_mm2:'2000000'}]},slab)).outputs;
  assert.equal(part.status,'reserved');assert.equal(Number(part.reserved_quantity),1);assert.equal(rest.status,'available');assert.equal(Number(rest.reserved_quantity),0);
 });
 await test('A task for a new inquiry closes itself once somebody took the inquiry on',async()=>{
  const taken=await call(owner,'crm.inquiry.create',{title:'Synthetische Anfrage '+randomUUID()}),waiting=await call(owner,'crm.inquiry.create',{title:'Synthetische Anfrage '+randomUUID()});
  for(let i=0;i<40&&await dispatchNotifications(owner,500)>0;i++);
  const state=async(id:string)=>(await query("SELECT t.status FROM tasks t JOIN outbox_events e ON e.id=t.source_event_id WHERE e.aggregate_type='inquiries' AND e.aggregate_id=$1",[id])).map(t=>t.status);
  assert.deepEqual(await state(taken.id),['open']);await call(owner,'crm.inquiry.qualifying',{},taken);for(let i=0;i<40&&await dispatchNotifications(owner,500)>0;i++);
  assert.deepEqual(await state(taken.id),['done']);assert.deepEqual(await state(waiting.id),['open']);
 });
 await test('Internal order notes never reach the confirmation a customer receives',async()=>{
  const secret='Intern '+randomUUID(),job=await order();await withTenant(owner,db=>insertMany(db,'order_lines',[{...baseData(owner),id:randomUUID(),parent_id:job.id,position:1,description:'Synthetische Leistung',quantity:'1',unit:'piece',unit_price:'100',tax_rate:'19',net_amount:'100',line_type:'item',selected:true,status:'draft'}]));
  const noted=await call(owner,'sales.order.update',{notes:secret},job);await call(owner,'sales.order.confirm',{},noted);
  const stored=await query("SELECT snapshot::text FROM business_document_versions WHERE entity_id=$1 UNION ALL SELECT snapshot::text FROM order_confirmations WHERE order_id=$1",[job.id]);assert.equal(stored.length,2);assert(stored.every(s=>!s.snapshot.includes(secret)));
 });
 await test('A partial transfer splits the stock, keeps the reservation covered and never moves more than exists',async()=>{
  const from=await location(),to=await location(),job=await order();let item=await stock({quantity:'10',cost_total:'100',location_id:from.id});
  await assert.rejects(()=>call(owner,'inventory.stock.move',{kind:'transfer',quantity:'999',target_location_id:to.id,reason:'Zu viel'},item),code('STOCK_UNAVAILABLE'));
  await assert.rejects(()=>call(owner,'inventory.stock.move',{kind:'transfer',quantity:'1',target_location_id:from.id,reason:'Gleicher Ort'},item),code('LOCATION_UNCHANGED'));
  item=await call(owner,'inventory.stock.reserve',{order_id:job.id,quantity:'7'},item);
  await assert.rejects(()=>call(owner,'inventory.stock.move',{kind:'transfer',quantity:'4',target_location_id:to.id,reason:'Reserviert'},item),code('STOCK_UNAVAILABLE'));
  item=await call(owner,'inventory.stock.move',{kind:'transfer',quantity:'2',target_location_id:to.id,reason:'Teilmenge'},item);
  assert.equal(item.location_id,from.id);assert.equal(Number(item.quantity),8);assert.equal(Number(item.cost_total),80);assert.equal(Number(item.reserved_quantity),7);
  const [part]=await query('SELECT * FROM stock_items WHERE name=$1 AND id<>$2',[item.name,item.id]);assert.equal(part.location_id,to.id);assert.equal(Number(part.quantity),2);assert.equal(Number(part.cost_total),20);assert.equal(part.status,'available');
  const moved=await query("SELECT quantity::text FROM stock_movements WHERE kind='transfer' AND stock_item_id=ANY($1::uuid[]) ORDER BY quantity",[[item.id,part.id]]);assert.deepEqual(moved.map(m=>Number(m.quantity)),[-2,2]);
  item=await call(owner,'inventory.stock.move',{kind:'transfer',quantity:'8',target_location_id:to.id,reason:'Vollständig'},item);assert.equal(item.location_id,to.id);assert.equal(item.status,'reserved');
 });
 await test('A consumed slab cannot be cut again and a receipt never silently drops a known valuation',async()=>{
  const slab=await stock({kind:'slab',quantity:'6',unit:'m2',width_mm:'3000',height_mm:'2000',cost_total:'600'}),outputs=[{name:'Teil',kind:'finished',quantity:'1',width_mm:'2000',height_mm:'2000',unit:'piece'},{name:'Rest',kind:'remnant',quantity:'1',width_mm:'1000',height_mm:'2000',unit:'piece'}];
  await call(owner,'inventory.cutting.complete',{outputs},slab);await assert.rejects(async()=>call(owner,'inventory.cutting.complete',{outputs},await record('stock_items',slab.id)),code('CUTTING_STOCK'));
  assert.equal((await query('SELECT count(*)::int n FROM cutting_jobs WHERE stock_item_id=$1',[slab.id]))[0].n,1);
  const valued=await stock({quantity:'10',cost_total:'100'});
  // A slab can arrive before its price is known; the cost is entered once and never replaced.
  let unpriced=await stock({name:'Unbewertete Platte',kind:'slab',quantity:'5.14',unit:'m2',width_mm:'3205',height_mm:'1605',thickness_mm:'20',cost_total:null});
  const halves=[{name:'Teil A',kind:'finished',quantity:'1',width_mm:'3205',height_mm:'800'},{name:'Teil B',kind:'finished',quantity:'1',width_mm:'3205',height_mm:'805'}];
  await assert.rejects(()=>call(owner,'inventory.cutting.complete',{outputs:halves,confirmed:true},unpriced),code('COST_REQUIRED'));
  await assert.rejects(()=>call(actor('Workshop'),'inventory.stock.value',{cost_total:'500',reason:'Rechnung'},unpriced),(e:any)=>e.status===403);
  unpriced=await call(owner,'inventory.stock.value',{cost_total:'500,50',reason:'Lieferantenrechnung',confirmed:true},unpriced);assert.equal(unpriced.cost_total,'500.50');
  await assert.rejects(()=>call(owner,'inventory.stock.value',{cost_total:'1',reason:'Nochmals'},unpriced),code('COST_KNOWN'));
  await call(owner,'inventory.cutting.complete',{outputs:halves,confirmed:true},unpriced);
  await assert.rejects(()=>call(owner,'inventory.stock.move',{kind:'receipt',quantity:'1',reason:'Ohne Kosten'},valued),code('RECEIPT_COST_REQUIRED'));
  assert.equal(Number((await call(owner,'inventory.stock.move',{kind:'receipt',quantity:'1',receipt_cost:'12,50',reason:'Mit Kosten'},valued)).cost_total),112.5);
 });
 await test('Completing an order frees its reserved material and a release needs the shown reservation version',async()=>{
  const customer=await call(owner,'crm.customer.create',{name:'Synthetischer Kunde '+randomUUID()}),job=await call(owner,'sales.order.create',{title:'Synthetischer Abschluss '+randomUUID(),customer_id:customer.id,currency:'EUR',lines:[{description:'Leistung',quantity:'1',unit:'piece',unit_price:'100',tax_rate:'19'}]}),next=await order(),item=await stock({quantity:'10'});await call(owner,'inventory.stock.reserve',{order_id:job.id,quantity:'10'},item);
  const shown=(await page(owner,'stock/'+item.id)).related.stock_reservations[0];assert.equal(shown.version,1);
  await assert.rejects(()=>call(owner,'inventory.stock.release',{},{id:shown.id,version:shown.version+1}),code('VERSION_CONFLICT'));
  await call(owner,'inventory.stock.release',{},shown);let free=await record('stock_items',item.id);assert.equal(free.status,'available');
  await call(owner,'inventory.stock.reserve',{order_id:job.id,quantity:'10'},free);
  await call(owner,'sales.order.confirm',{reason:'Durch Kunden bestätigt',confirmation_channel:'written'},await record('orders',job.id));
  await call(owner,'sales.order.complete',{},await record('orders',job.id));
  free=await record('stock_items',item.id);assert.equal(Number(free.reserved_quantity),0);assert.equal(free.status,'available');
  assert.equal((await query("SELECT count(*)::int n FROM stock_reservations WHERE order_id=$1 AND status='active'",[job.id]))[0].n,0);
  await call(owner,'inventory.stock.reserve',{order_id:next.id,quantity:'4'},free);
 });
 await test('The workshop counts goods in without seeing prices, suppliers or other purchasing steps',async()=>{
  const worker=await person('Workshop'),supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()}),product=await call(owner,'catalog.product.create',{name:'Synthetischer Artikel '+randomUUID(),unit:'piece',kind:'merchandise'});
  const item=await stock({quantity:'0',unit:'piece',product_id:product.id}),created=await call(owner,'purchasing.order.create',{title:'Synthetische Lieferung',supplier_id:supplier.id,currency:'EUR',lines:[{description:'Platte',quantity:'3',unit:'piece',unit_price:'417',tax_rate:'19',product_id:product.id}]});
  await assert.rejects(()=>call(worker,'purchasing.order.approve',{},created),code('FORBIDDEN'));
  await assert.rejects(()=>page(worker,'purchase-orders/'+created.id),code('NOT_FOUND'));
  await call(owner,'purchasing.order.approve',{},await record('purchase_orders',created.id));const po=await record('purchase_orders',created.id),shown=await page(worker,'purchase-orders/'+po.id);
  assert.deepEqual(shown.module.actions.filter((step:any)=>step.permission).map((step:any)=>step.name),['purchasing.goods.receive']);assert(!priced([shown.detail,shown.related]));
  assert(shown.navigation.some((area:any)=>area.slug==='purchase-orders'));for(const slug of ['suppliers','material-requirements','supplier-invoices']){assert(!shown.navigation.some((area:any)=>area.slug===slug));await assert.rejects(()=>page(worker,slug),code('FORBIDDEN'));}
  assert.deepEqual((await referenceSearch(worker,'stock',{parentId:po.id})).map((row:any)=>row.id),[item.id]);
  // The only item in the ordered unit is proposed with what is missing; a second one leaves the choice to the person.
  const area=await stock({quantity:'0',unit:'m2',product_id:product.id}),line=async()=>(await page(worker,'purchase-orders/'+po.id)).related.lines[0];
  assert.deepEqual([(await line()).stock_item_id,(await line()).open_quantity],[item.id,'3']);assert.deepEqual((await referenceSearch(worker,'stock',{parentId:po.id})).map((row:any)=>row.id),[item.id,area.id]);
  // A slab that is already in stock completely cannot take more, so it is neither offered nor proposed.
  const full=await stock({quantity:'2',unit:'m2',kind:'slab',width_mm:'2000',height_mm:'1000',thickness_mm:'30',product_id:product.id});assert(!(await referenceSearch(worker,'stock',{parentId:po.id})).some((row:any)=>row.id===full.id));
  const receipt=await call(worker,'purchasing.goods.receive',{stock_item_id:item.id,quantity:'3',reason:'Lieferschein 4711'},po);assert(!priced(receipt));
  assert.equal((await record('purchase_orders',po.id)).status,'received');assert.equal(Number((await record('stock_items',item.id)).quantity),3);
  for(const role of ['Employee','Planner','Dispatcher'])await assert.rejects(async()=>page(await person(role),'purchase-orders'),code('FORBIDDEN'));
 });
 await test('The start page names goods that are due or overdue to those who receive them, without prices',async()=>{
  const worker=await person('Workshop'),supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()}),product=await call(owner,'catalog.product.create',{name:'Synthetischer Artikel '+randomUUID(),unit:'piece',kind:'merchandise'});
  const day=(offset:number)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(Date.now()+offset*86400000));
  const make=async(delivery_date:string,release=true)=>{const po=await call(owner,'purchasing.order.create',{title:'Synthetische Lieferung',supplier_id:supplier.id,currency:'EUR',delivery_date,lines:[{description:'Platte',quantity:'3',unit:'piece',unit_price:'417',tax_rate:'19',product_id:product.id}]});if(release)await call(owner,'purchasing.order.approve',{},await record('purchase_orders',po.id));return po.id;};
  // Earlier than anything else in the fixture, so the shortened list shows them.
  const overdue=await make('2001-01-02'),received=await make('2001-01-03'),draft=await make('2001-01-04',false),later=await make(day(8)),before=(await page(worker,'')).summary.expectedDeliveries;
  assert.equal(before.items[0].id,overdue);assert.equal(before.items[0].expected_on,'2001-01-02');assert.equal(before.items[0].supplier_name,supplier.name);assert.equal(before.items[0].confirmed,false);assert(!priced(before));
  assert.equal(before.items[1].id,received);assert(!before.items.some((row:any)=>[draft,later].includes(row.id)));
  const due=await make(day(7)),fresh=async(ctx:any)=>(await page(ctx,'')).summary.expectedDeliveries;assert.equal((await fresh(owner)).total,before.total+1);
  await call(owner,'purchasing.order.close',{reason:'Synthetisch beendet'},await record('purchase_orders',received));assert.equal((await fresh(worker)).total,before.total);assert(due);
  for(const role of ['Employee','Planner','Dispatcher'])assert.equal(await fresh(await person(role)),undefined);
 });
 await test('An overdue delivery is brought up once per promised day and settles itself',async()=>{
  const supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()}),product=await call(owner,'catalog.product.create',{name:'Synthetischer Artikel '+randomUUID(),unit:'piece',kind:'merchandise'}),item=await stock({quantity:'0',unit:'piece',product_id:product.id});
  const make=async(delivery_date:string|null)=>{const po=await call(owner,'purchasing.order.create',{title:'Synthetische Lieferung',supplier_id:supplier.id,currency:'EUR',delivery_date,lines:[{description:'Platte',quantity:'3',unit:'piece',unit_price:'417',tax_rate:'19',product_id:product.id}]});await call(owner,'purchasing.order.approve',{},await record('purchase_orders',po.id));return po.id;};
  const late=await make('2001-02-03'),moved=await make('2001-02-04'),future=await make('2099-01-01'),undated=await make(null),service={...owner,actorId:'scheduled-reconciliation',actorType:'service' as const};
  const tasks=(id:string,status='open')=>query("SELECT title,status,description FROM tasks WHERE action_link=$1 AND title='Lieferung ist überfällig' AND status=$2",['/purchase-orders/'+id,status]),settle=async()=>{for(let round=0;round<50&&await dispatchNotifications(owner,500);round++);};
  await reconcileWork(service);await settle();assert.equal((await tasks(late)).length,1);assert.equal((await tasks(moved)).length,1);assert.equal((await tasks(future)).length+(await tasks(undated)).length,0);
  const told=await query("SELECT m.role FROM notifications n JOIN memberships m ON m.user_id=n.user_id WHERE n.link=$1 AND n.title='Lieferung ist überfällig'",['/purchase-orders/'+late]);assert(told.some(row=>row.role==='Office'));assert(!told.some(row=>['Workshop','Employee','Planner'].includes(row.role)));
  // A partial delivery changes the order, not the missed day.
  await call(owner,'purchasing.goods.receive',{stock_item_id:item.id,quantity:'1',reason:'Teillieferung'},await record('purchase_orders',late));await reconcileWork(service);await settle();assert.equal((await tasks(late)).length,1);
  await call(owner,'purchasing.goods.receive',{stock_item_id:item.id,quantity:'2',reason:'Rest'},await record('purchase_orders',late));await query("UPDATE purchase_orders SET confirmed_delivery_date='2099-01-01',version=version+1 WHERE id=$1",[moved]);await settle();
  assert.equal((await tasks(late)).length,0);assert.equal((await tasks(late,'done')).length,1);assert.equal((await tasks(moved)).length,0);assert.equal((await tasks(moved,'done')).length,1);
  // The new day passes as well: that is news again.
  await query("UPDATE purchase_orders SET confirmed_delivery_date='2001-03-01',version=version+1 WHERE id=$1",[moved]);await reconcileWork(service);await settle();assert.equal((await tasks(moved)).length,1);
 });
 await test('A backup is due after a change and once a week without one',async()=>{
  const before=process.env.BACKUP_VAULT_URL,undo=new Error('undo');process.env.BACKUP_VAULT_URL='http://127.0.0.1:1';
  try{for(const [backed,age,expected] of [[5,'1 day',0],[4,'1 day',1],[5,'7 days',1]] as const)await assert.rejects(()=>withTenant(owner,async db=>{
   await db.query("UPDATE job_runs SET status='completed' WHERE job_type='backup.create'");await db.query('DELETE FROM backup_states');
   await db.query("INSERT INTO backup_states(tenant_id,legal_entity_id,status,dirty_version,backed_version,last_snapshot_at) VALUES($1,$2,'secured',5,$3,now()-$4::interval)",[owner.tenantId,owner.legalEntityId,backed,age]);
   await scheduleBackupIn(db,owner);const open=(await db.query("SELECT count(*)::int n FROM job_runs WHERE job_type='backup.create' AND status='pending'")).rows[0].n;assert.equal(open,expected);throw undo;
  }),error=>error===undo);}finally{if(before===undefined)delete process.env.BACKUP_VAULT_URL;else process.env.BACKUP_VAULT_URL=before;}
 });
 await test('A missing backup is shown honestly, reported once and settled by the next proven copy',async()=>{
  const service={...owner,actorId:'scheduled-reconciliation',actorType:'service' as const},before=process.env.BACKUP_VAULT_URL,settle=async()=>{for(let round=0;round<50&&await dispatchNotifications(owner,500);round++);};
  const kept=await query("SELECT * FROM backup_states WHERE legal_entity_id=$1",[owner.legalEntityId]);const set=(sql:string)=>query('UPDATE backup_states SET '+sql+' WHERE legal_entity_id=$1',[owner.legalEntityId]);
  if(!kept.length)await query("INSERT INTO backup_states(tenant_id,legal_entity_id,status) VALUES($1,$2,'secured')",[owner.tenantId,owner.legalEntityId]);
  const state=(await query('SELECT id FROM backup_states WHERE legal_entity_id=$1',[owner.legalEntityId]))[0].id;await query("UPDATE job_runs SET status='completed' WHERE job_type='backup.create'");
  const tasks=(status='open')=>query("SELECT t.action_link FROM tasks t JOIN outbox_events e ON e.id=t.source_event_id WHERE e.event_type='system.backup.overdue.v1' AND e.aggregate_id=$1 AND t.status=$2",[state,status]),status=()=>withTenant(owner,db=>backupStatus(db,owner));
  try{
   delete process.env.BACKUP_VAULT_URL;assert.equal((await status()).configured,false);
   await set("last_snapshot_at=now()-interval '2 days',dirty_version=5,backed_version=5");assert.deepEqual([(await status()).late,(await status()).changed],[false,false]);await reconcileWork(service);await settle();assert.equal((await tasks()).length,0);
   await set("last_snapshot_at=now()-interval '9 days',dirty_version=6");assert.deepEqual([(await status()).late,(await status()).changed],[true,true]);
   // A backup that was only just scheduled gets its chance first; without one, somebody has to know.
   process.env.BACKUP_VAULT_URL='http://127.0.0.1:1';await reconcileWork(service);await settle();assert.equal((await tasks()).length,0);assert.equal((await status()).running,true);
   await query("UPDATE job_runs SET created_at=now()-interval '2 days' WHERE job_type='backup.create' AND status='pending'");await reconcileWork(service);await reconcileWork(service);await settle();
   assert.deepEqual((await tasks()).map(row=>row.action_link),['/settings?tab=system']);
   const told=await query("SELECT DISTINCT m.role FROM notifications n JOIN memberships m ON m.user_id=n.user_id WHERE n.title='Datensicherung ist überfällig'");assert(told.some(row=>row.role==='Owner'));assert(told.every(row=>['SuperAdmin','Owner','TechAdmin'].includes(row.role)));
   await query("UPDATE job_runs SET status='failed' WHERE job_type='backup.create' AND status='pending'");assert.match((await status()).failedJob??'',/^[0-9a-f-]{36}$/);
   await set("last_snapshot_at=now(),backed_version=6");await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()});await settle();assert.equal((await tasks()).length,0);assert.equal((await tasks('done')).length,1);
   assert.equal((await page(owner,'settings')).summary.backup.late,false);assert.equal((await page(owner,'')).summary.backup,undefined);
  }finally{if(before===undefined)delete process.env.BACKUP_VAULT_URL;else process.env.BACKUP_VAULT_URL=before;await query("UPDATE job_runs SET status='completed' WHERE job_type='backup.create'");}
 });
 await test('A slab created for a delivery is proposed for it, and its delivery note is filed with the order',async()=>{
  const worker=await person('Workshop'),supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()}),make=()=>call(owner,'catalog.product.create',{name:'Synthetische Platte '+randomUUID(),unit:'m2',kind:'merchandise'}),first=await make(),second=await make();
  const line=(product:any,quantity:string)=>({description:'Platte',quantity,unit:'m2',unit_price:'417',tax_rate:'19',product_id:product.id}),created=await call(owner,'purchasing.order.create',{title:'Synthetische Platten',supplier_id:supplier.id,currency:'EUR',lines:[line(first,'4'),line(second,'6')]});await call(owner,'purchasing.order.approve',{},await record('purchase_orders',created.id));
  const slab=(product:any,unit='m2')=>stock({quantity:'0',unit,kind:'slab',width_mm:'2000',height_mm:'1000',thickness_mm:'30',product_id:product.id}),older=await slab(second),fresh=await slab(second),pieces=await slab(second,'piece'),unrelated=await slab(await make());
  const lines=async(receive:string)=>(await page(worker,'purchase-orders/'+created.id+'?receive='+encodeURIComponent(receive))).related.lines;
  assert(older&&(await lines('')).every((row:any)=>!row.created_for&&row.stock_item_id===null));
  const [untouched,wanted]=await lines(fresh.id);assert.equal(untouched.created_for,undefined);assert.equal(wanted.stock_item_id,fresh.id);assert.equal(Number(wanted.proposed_quantity),2);
  const converted=(await lines(pieces.id))[1];assert.equal(converted.stock_item_id,pieces.id);assert.equal(converted.proposed_quantity,null);
  for(const foreign of [unrelated.id,randomUUID(),"' OR 1=1"])assert((await lines(foreign)).every((row:any)=>!row.created_for));
  await withTenant(worker,db=>assertDocumentTarget(db,worker,'purchase-orders',created.id));const planner=await person('Planner');await assert.rejects(()=>withTenant(planner,db=>assertDocumentTarget(db,planner,'purchase-orders',created.id)),code('FORBIDDEN'));
  const note=(ctx:ActorContext,status:string)=>withTenant(owner,db=>insert(db,'documents',{...baseData(ctx),name:'Lieferschein',original_name:'l.jpg',...file,visibility:'internal',entity_type:'purchase-orders',entity_id:created.id,status})) as Promise<any>;
  const book=async(source_document_id:string)=>call(worker,'purchasing.goods.receive',{stock_item_id:fresh.id,quantity:'2',reason:'Lieferschein 4712',source_document_id},await record('purchase_orders',created.id));
  await assert.rejects(async()=>book((await note(worker,'quarantine')).id),code('GOODS_SOURCE'));await assert.rejects(async()=>book((await note(owner,'available')).id),code('NOT_FOUND'));
  const checked=await note(worker,'available'),receipt=await book(checked.id);assert.equal(receipt.source_document_id,checked.id);
 });
 await test('A released purchase order stays unchanged, is received by its goods and can be closed honestly',async()=>{
  const supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()}),product=await call(owner,'catalog.product.create',{name:'Synthetischer Artikel '+randomUUID(),unit:'piece',kind:'merchandise'});
  const line=(data:Record<string,unknown>)=>({description:'Position',quantity:'10',unit:'piece',unit_price:'5',tax_rate:'19',...data}),freight=line({description:'Fracht pauschal',quantity:'1',unit:'package'});
  const approved=async(lines:unknown[])=>{const po=await call(owner,'purchasing.order.create',{title:'Synthetische Bestellung',supplier_id:supplier.id,currency:'EUR',lines});await call(owner,'purchasing.order.approve',{},await record('purchase_orders',po.id));return record('purchase_orders',po.id);};
  const item=await stock({quantity:'0',unit:'piece',product_id:product.id}),goods=await approved([line({product_id:product.id}),freight]);
  await assert.rejects(()=>call(owner,'purchasing.order.update',{title:'Nachträglich geändert',lines:[line({unit_price:'1'})]},goods),code('IMMUTABLE_STATE'));
  await call(owner,'purchasing.goods.receive',{stock_item_id:item.id,quantity:'4',reason:'Teillieferung'},goods);assert.equal((await record('purchase_orders',goods.id)).status,'partially_received');
  // The order shows what is still missing and the receipt offers only stock items of the ordered product.
  const other=await stock({quantity:'0',unit:'piece'}),shownLines=(await page(owner,'purchase-orders/'+goods.id)).related.lines;assert.equal(Number(shownLines[0].received_quantity),4);assert.equal(shownLines[1].received_quantity,undefined);
  assert.deepEqual((await referenceSearch(owner,'stock',{parentId:goods.id})).map((row:any)=>row.id),[item.id]);
  await assert.rejects(()=>call(owner,'purchasing.goods.receive',{stock_item_id:other.id,quantity:'1',reason:'Falscher Artikel'},{id:goods.id,version:goods.version+1}));
  await call(owner,'purchasing.goods.receive',{stock_item_id:item.id,quantity:'6',reason:'Restlieferung'},await record('purchase_orders',goods.id));assert.equal((await record('purchase_orders',goods.id)).status,'received');
  const service=await approved([freight]);await assert.rejects(()=>call(owner,'purchasing.order.close',{reason:'kurz'},service));assert.equal((await call(owner,'purchasing.order.close',{reason:'Leistung vollständig erbracht'},service)).status,'received');
  const open=await approved([line({product_id:product.id})]);assert.equal((await call(owner,'purchasing.order.close',{reason:'Lieferant liefert nicht mehr'},open)).status,'closed');
 });
 await test('The customer portal offers only what fits the shared item, and both sides read each other',async()=>{
  const customer=await call(owner,'crm.customer.create',{name:'Synthetischer Portalkunde '+randomUUID()}),password='Synthetic!'+randomUUID();
  let quote=await call(owner,'sales.quote.create',{title:'Synthetisches Portalangebot',customer_id:customer.id,currency:'EUR',valid_until:'2099-12-31',lines:[{description:'Synthetische Leistung',quantity:'2',unit:'piece',unit_price:'50',tax_rate:'19',discount_percent:'0',line_type:'item',optional:false,selected:true}]});
  for(const step of ['review','approve','publish'])quote=await call(owner,'sales.quote.'+step,{confirmed:true},quote);
  const access=await call(owner,'portal.access.create',{customer_id:customer.id,contact_name:'Synthetische Kundin',password,identity_assurance:'individual_session'}),other=await call(owner,'portal.access.create',{customer_id:customer.id,contact_name:'Zweiter Kontakt',password,identity_assurance:'shared_access'});
  const publication=await withTenant(owner,db=>insert(db,'portal_publications',{...baseData(owner),portal_access_id:access.id,entity_type:'quote',entity_id:quote.id,revision_id:quote.published_version_id,content_hash:'0'.repeat(64),audience:'customer',status:'published'})) as any;
  const session=async(id:string)=>(await portalLogin(portalToken(id,owner.tenantId),password)).sessionToken,token=await session(access.id),view=async(key=token):Promise<any>=>portalPage(new URL('https://test.invalid/portal/x'),randomUUID(),key),ctx=await portalContext(token,randomUUID());
  // Without an accepted quote there is no contract that could be withdrawn from.
  let item=(await view()).records[0];assert.equal(item.state,'open');assert(item.allowed_actions.includes('change_request'));assert(!item.allowed_actions.includes('withdrawal'));
  await portalMessage(ctx,{body:'Synthetische Frage',idempotencyKey:randomUUID()});
  await assert.rejects(()=>call(owner,'communication.message.create',{customer_id:customer.id,visibility:'customer',body:'Ohne Empfänger'}),code('MESSAGE_RECIPIENT'));
  await call(owner,'communication.message.create',{customer_id:customer.id,visibility:'customer',portal_access_id:access.id,body:'Synthetische Antwort'});await call(owner,'communication.message.create',{customer_id:customer.id,body:'Nur intern'});
  assert.deepEqual((await view()).related.messages.map((row:any)=>[row.body,row.from_company]),[['Synthetische Antwort',true],['Synthetische Frage',false]]);assert.equal((await view(await session(other.id))).related.messages.length,0);
  await portalDeclaration(ctx,{kind:'change_request',publication_id:publication.id,statement:'Bitte die Kante polieren',person_name:'Synthetische Kundin',confirmed:true,idempotencyKey:randomUUID()});
  for(let round=0;round<50&&await dispatchNotifications(owner,500);round++);
  const tasks=await query("SELECT title,action_link FROM tasks WHERE action_link LIKE $1",['/customers/'+customer.id+'%']);assert.deepEqual(tasks.map(row=>row.title).sort(),['Nachricht aus dem Kundenportal','Änderungswunsch des Kunden prüfen'].sort(),'compared without the database collation');
  const file=await page(owner,'customers/'+customer.id);assert.equal(file.related.portal_declarations.length,1);assert.equal(file.related.portal_publications.length,1);assert(file.related.messages.some((row:any)=>row.from_customer&&row.portal_contact==='Synthetische Kundin'));
  await call(owner,'sales.quote.accept',{person_name:'Synthetische Kundin',statement:'Ich nehme das Angebot an.',channel:'written',selected_options:[]},quote);
  item=(await view()).records[0];assert.equal(item.state,'accepted');assert(item.allowed_actions.includes('withdrawal'));assert(!item.allowed_actions.includes('change_request'));
  await portalDeclaration(ctx,{kind:'withdrawal',publication_id:publication.id,statement:'Hiermit widerrufe ich den Vertrag.',person_name:'Synthetische Kundin',confirmed:true,idempotencyKey:randomUUID()});
  item=(await view()).records[0];assert.deepEqual(item.allowed_actions,[]);assert.equal(item.declared[0].kind,'withdrawal');
  // The withdrawal leads to the order it is about, and the order shows what the customer wrote.
  const withdrawn=(await query('SELECT id FROM orders WHERE customer_id=$1',[customer.id]))[0].id,duty=(await query("SELECT order_id,action_link FROM tasks WHERE title LIKE 'Widerruf eingegangen%' AND order_id=$1",[withdrawn]))[0];assert.equal(duty.action_link,'/orders/'+withdrawn+'?tab=communication');
  const orderPage=await page(owner,'orders/'+withdrawn);assert(orderPage.related.portal_declarations.some((row:any)=>row.kind==='withdrawal'));assert(orderPage.related.messages.some((row:any)=>row.body==='Synthetische Frage'));assert(!orderPage.related.messages.some((row:any)=>row.body==='Nur intern'));
  await call(owner,'portal.publication.revoke',{},publication);assert.equal((await view()).records.length,0);await assert.rejects(()=>call(owner,'portal.publication.revoke',{},publication),code('PUBLICATION_SCOPE'));
 });
 await test('No trigger reads a column its table does not have',async()=>{
  const missing=await withTenant(owner,async db=>(await db.query(`SELECT DISTINCT c.relname,p.proname,lower(m[1]) field FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_proc p ON p.oid=g.tgfoid,LATERAL regexp_matches(p.prosrc,'(?:NEW|OLD)\\.([a-z_]+)','gi') m
   WHERE NOT g.tgisinternal AND NOT EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname=lower(m[1]) AND NOT a.attisdropped)`)).rows);assert.deepEqual(missing,[]);
 });
 await test('Leave and planned work are reconciled explicitly in both directions',async()=>{
  const worker=await person(),job=await order(),plan=(title:string,day:string)=>call(owner,'workforce.dispatch.create',{title,employee_id:worker.employeeId,order_id:job.id,starts_at:day+'T07:00:00Z',ends_at:day+'T15:00:00Z'});
  const draft=await plan('Synthetische Montage','2027-01-12'),leave=await call(worker,'workforce.leave.create',{kind:'unavailable',starts_on:'2027-01-11',ends_on:'2027-01-15',days:'5'});
  // The approving person sees planned work and other absences before deciding; the requesting person does not get this overview.
  const colleague=await person();await call(colleague,'workforce.leave.create',{kind:'unavailable',starts_on:'2027-01-14',ends_on:'2027-01-14',days:'1'});
  const decision=(await page(owner,'leave/'+leave.id)).summary.leaveDecision;assert.deepEqual(decision.assignments.map((row:any)=>row.title),['Synthetische Montage']);assert.equal(decision.absences.length,1);assert.equal(decision.balance,null);
  assert.equal((await page(worker,'leave/'+leave.id)).summary.leaveDecision,undefined);
  // What still blocks a vacation is visible before anybody approves, in the same words the command would refuse with.
  const holiday=await call(colleague,'workforce.leave.create',{kind:'vacation',starts_on:'2027-02-01',ends_on:'2027-02-02',days:'2'}),balance=async()=>(await page(owner,'leave/'+holiday.id)).summary.leaveDecision.balance;
  assert.equal((await balance()).enough,false);const entitlement=await call(owner,'workforce.entitlement.create',{employee_id:colleague.employeeId,year:2027,days:'28',kind:'annual'});assert.equal((await balance()).draft,true);
  await call(owner,'workforce.entitlement.approve',{reason:'Laut Vertrag geprüft'},entitlement);const blocked=await balance();assert.equal(blocked.enough,true);assert.match(blocked.obstacle.message,/01\.02\.2027/);assert(['employment-periods','work-schedules'].includes(blocked.obstacle.area));
  await assert.rejects(()=>call(owner,'workforce.leave.approve',{},holiday),(error:any)=>error.message===blocked.obstacle.message);
  const release=async(name:string,payload:Record<string,unknown>)=>call(owner,name+'.approve',{reason:'Laut Vertrag geprüft'},await call(owner,name+'.create',payload)),region='DE-RP';
  await release('workforce.employment',{employee_id:colleague.employeeId,starts_on:'2027-01-01',weekly_hours:'40',holiday_region:'RLP'});assert.equal((await balance()).obstacle.area,'work-schedules');
  await release('workforce.schedule',{employee_id:colleague.employeeId,valid_from:'2027-01-01',mon:'8',tue:'8',wed:'8',thu:'8',fri:'8',sat:'0',sun:'0'});assert.equal((await balance()).obstacle.area,'work-calendars');
  const calendar=await release('workforce.calendar',{name:'Synthetische Feiertage',region,year:2027,holiday_dates:'2027-01-01\n25.12.2027'});assert.equal(calendar.region,'Rheinland-Pfalz');assert.deepEqual(calendar.holidays,['2027-01-01','2027-12-25']);
  assert.equal((await balance()).obstacle,null);assert.equal((await call(owner,'workforce.leave.approve',{},holiday)).status,'approved');
  // Opening balance and credit share the same protection: released once, then frozen.
  const opening=await release('workforce.time_opening',{employee_id:colleague.employeeId,as_of:'2027-01-01',hours:'2.5',reason:'Übernommener Saldo'});assert.equal(opening.seconds,9000);
  assert.equal((await release('workforce.time_adjustment',{employee_id:colleague.employeeId,effective_on:'2027-01-05',hours:'1',kind:'other',reason:'Synthetische Gutschrift'})).status,'approved');
  for(const [table,row]of [['work_calendars',calendar],['time_account_openings',opening]] as const)await assert.rejects(()=>withTenant(owner,db=>db.query(`UPDATE ${table} SET notes='x' WHERE id=$1`,[row.id])),/hr_basis_frozen/);
  await assert.rejects(()=>call(owner,'workforce.leave.approve',{},leave),(error:any)=>error.code==='LEAVE_ASSIGNMENTS'&&error.message.includes('Synthetische Montage')&&!!error.fields.confirm_affected_assignments);
  assert.equal((await call(owner,'workforce.leave.approve',{confirm_affected_assignments:true},leave)).status,'approved');
  await assert.rejects(()=>call(owner,'workforce.dispatch.confirmed',{},draft),code('DISPATCH_ABSENCE'));
  const free=await plan('Synthetischer Aufbau','2027-01-19');assert.equal((await call(owner,'workforce.dispatch.confirmed',{},free)).status,'confirmed');
 });
 await test('Changing a leave request follows the same rules as creating it',async()=>{
  const worker=await person(),other=await person(),create=(from:string,to:string)=>call(worker,'workforce.leave.create',{kind:'vacation',starts_on:from,ends_on:to,days:'5'}),first=await create('2027-03-01','2027-03-05'),second=await create('2027-03-08','2027-03-12');
  await assert.rejects(()=>call(other,'workforce.leave.update',{days:'1'},second));
  await assert.rejects(()=>call(worker,'workforce.leave.update',{starts_on:'2027-03-02'},second),code('LEAVE_OVERLAP'));
  await assert.rejects(()=>call(worker,'workforce.leave.update',{ends_on:'2027-02-01'},second),code('LEAVE_INTERVAL'));
  await assert.rejects(()=>call(worker,'workforce.leave.update',{days:'0'},second),code('LEAVE_DAYS'));
  await assert.rejects(()=>call(worker,'workforce.leave.update',{employee_id:other.employeeId},second),code('LEAVE_EMPLOYEE'));
  const changed=await call(worker,'workforce.leave.update',{ends_on:'2027-03-11',days:'4'},second);assert.equal(Number(changed.days),4);
  const rejected=await call(owner,'workforce.leave.reject',{reason:'Betrieblich nicht möglich'},first);await assert.rejects(()=>call(worker,'workforce.leave.update',{days:'4'},rejected),code('LEAVE_STATE'));
 });
 await test('The same person can never be credited for overlapping recordings, and a correction can be rejected',async()=>{
  const worker=await person();await call(worker,'workforce.time.manual',actual('2026-12-14T07:00:00Z','2026-12-14T11:00:00Z'));const second=await call(worker,'workforce.time.manual',actual('2026-12-14T12:00:00Z','2026-12-14T16:00:00Z'));
  await assert.rejects(()=>call(worker,'workforce.time.manual',actual('2026-12-14T10:00:00Z','2026-12-14T12:00:00Z')),code('TIME_OVERLAP'));
  const propose=(from:string,to:string)=>call(worker,'workforce.time.propose_correction',{reason:'Beginn war falsch',session_id:second.id,new_snapshot:actual(from,to)},second);
  await assert.rejects(()=>propose('2026-12-14T07:00:00Z','2026-12-14T16:00:00Z'),code('TIME_OVERLAP'));
  // Free when requested, taken when decided.
  const late=await propose('2026-12-14T12:00:00Z','2026-12-14T18:00:00Z');await call(worker,'workforce.time.manual',actual('2026-12-14T17:00:00Z','2026-12-14T19:00:00Z'));
  await assert.rejects(()=>call(owner,'workforce.time.correction.approve',{reason:'Geprüft'},late),code('TIME_OVERLAP'));
  await assert.rejects(()=>call(owner,'workforce.time.correction.reject',{reason:''},late),code('REASON_REQUIRED'));
  await assert.rejects(()=>call(worker,'workforce.time.correction.reject',{reason:'Selbst entschieden'},late));
  const rejected=await call(owner,'workforce.time.correction.reject',{reason:'Überschneidet sich mit späterer Zeit'},late);assert.equal(rejected.status,'rejected');
  assert(!(await page(owner,'time?tab=review')).related.review_corrections.some((c:any)=>c.id===late.id));
  assert.equal((await page(worker,'time')).related.time_corrections.find((c:any)=>c.id===late.id).decision_note,'Überschneidet sich mit späterer Zeit');
  const submission=await call(worker,'workforce.time.submit',{date:'2026-12-14'});await call(owner,'workforce.time.approve',{reason:'Geprüft und bestätigt'},submission);
  assert.equal((await query('SELECT sum(seconds)::int s FROM time_account_ledger WHERE employee_id=$1',[worker.employeeId]))[0].s,10*3600);
 });
 await test('An approved correction settles unsent recordings, so the next session can start',async()=>{
  const worker=await person(),op=(kind:string,session:string,command:string,depends:string|null,at:string)=>executeCommand(worker,{name:'workforce.time.'+kind,id:session,idempotencyKey:command,payload:{command_id:command,device_id:'synthetic',client_sequence:1,time_session_id:session,depends_on_command_id:depends,occurred_at:at,timezone:'Europe/Berlin',activity:'general'}});
  const session=randomUUID(),start=randomUUID(),finish=randomUUID();await op('start',session,start,null,'2026-12-17T07:00:00Z');
  const next=()=>op('start',randomUUID(),randomUUID(),finish,'2026-12-18T07:00:00Z');await assert.rejects(next,code('DEPENDENCY_WAITING'));
  const correction=await call(worker,'workforce.time.propose_correction',{reason:'Ende wurde nicht übertragen',session_id:session,new_snapshot:actual('2026-12-17T07:00:00Z','2026-12-17T08:00:00Z'),original_command_ids:[finish],original_commands:[{command_id:finish,command_name:'workforce.time.finish',time_session_id:session,depends_on_command_id:start,occurred_at:'2026-12-17T08:00:00Z',payload:{}}]});
  await call(owner,'workforce.time.correction.approve',{reason:'Geprüft'},correction);
  const closed=await record('time_sessions',session);assert.equal(closed.active,false);assert.equal(closed.status,'finished');assert.equal(new Date(closed.ended_at).toISOString(),'2026-12-17T08:00:00.000Z');
  await next();
 });
 await test('Break and overtime checks cover the whole day, and labour cost follows the Berlin calendar day',async()=>{
  const gap=await person();await call(gap,'workforce.time.manual',actual('2026-12-15T06:00:00Z','2026-12-15T10:00:00Z'));await call(gap,'workforce.time.manual',actual('2026-12-15T11:00:00Z','2026-12-15T15:00:00Z'));
  assert.deepEqual((await call(gap,'workforce.time.submit',{date:'2026-12-15'})).warnings,[]);
  await call(gap,'workforce.time.manual',actual('2026-12-16T05:00:00Z','2026-12-16T11:00:00Z'));assert.deepEqual((await call(gap,'workforce.time.submit',{date:'2026-12-16'})).warnings,[]);
  await call(gap,'workforce.time.manual',actual('2026-12-16T11:00:00Z','2026-12-16T17:00:00Z'));assert.equal((await call(gap,'workforce.time.submit',{date:'2026-12-16'})).warnings.length,2);
  const night=await person();for(const [from,rate] of [['2026-01-01','40'],['2026-12-01','60']])await call(owner,'workforce.cost_rate.approve',{reason:'Geprüft und bestätigt'},await call(owner,'workforce.cost_rate.create',{employee_id:night.employeeId,valid_from:from,rate,currency:'EUR',kind:'internal'}));
  await call(night,'workforce.time.manual',actual('2026-11-30T23:30:00Z','2026-12-01T03:30:00Z'));await call(owner,'workforce.time.approve',{reason:'Geprüft und bestätigt'},await call(night,'workforce.time.submit',{date:'2026-12-01'}));
  assert.equal(Number((await query('SELECT sum(amount)::text a FROM labor_cost_ledger WHERE employee_id=$1',[night.employeeId]))[0].a),240);
 });
 await test('People can work on what is assigned to them and see the tasks they created, but not change foreign ones',async()=>{
  const worker=await person(),stranger=await person(),job=await order(),work=await call(owner,'projects.package.create',{name:'Synthetischer Arbeitsschritt',order_id:job.id,unit:'piece',planned_quantity:'1',assigned_to:worker.employeeId});
  await assert.rejects(()=>call(stranger,'projects.package.in_progress',{},work),code('NOT_FOUND'));await assert.rejects(()=>call(worker,'projects.package.update',{name:'Umbenannt'},work),code('NOT_FOUND'));
  assert.equal((await call(worker,'projects.package.in_progress',{},work)).status,'in_progress');
  const task=await call(worker,'communication.task.create',{title:'Synthetische Aufgabe '+randomUUID(),assigned_to:owner.employeeId});
  assert((await page(worker,'tasks')).records.some((r:any)=>r.id===task.id));assert.equal((await page(worker,'tasks/'+task.id)).detail.id,task.id);assert(!(await page(stranger,'tasks')).records.some((r:any)=>r.id===task.id));
  // The personnel department has no business with customer work; its own tasks stay.
  const personnel=await person('HR'),own=await call(personnel,'communication.task.create',{title:'Synthetische Personalaufgabe '+randomUUID()}),listed=(await page(personnel,'tasks')).records.map((r:any)=>r.id);
  assert(listed.includes(own.id));assert(!listed.includes(task.id));assert(!(await page(personnel,'')).related.tasks.some((r:any)=>r.id===task.id));
  await assert.rejects(()=>call(stranger,'communication.task.done',{},task),code('NOT_FOUND'));assert.equal((await call(owner,'communication.task.done',{},task)).status,'done');
 });
 const importBatch=async(count:number,tag:string)=>{const id=randomUUID();await withTenant(owner,async db=>{await insertMany(db,'import_batches',[{...baseData(owner),id,name:'Synthetischer Import '+tag,source_system:'csv',import_kind:'customers',status:'needs_review',mapping:{},validation_report:{}}]);await insertMany(db,'staging_records',Array.from({length:count},(_,i)=>({...baseData(owner),id:randomUUID(),batch_id:id,row_number:i+1,entity_type:'customers',legacy_id:tag+'-'+i,data:{name:'Synthetik '+tag+' '+i,number:tag+'-'+i},errors:[],status:'reviewed'})));});return record('import_batches',id);};
 await test('Large imports stay fully reachable and a withdrawn import can be repeated',async()=>{
  let batch=await importBatch(300,'GR'+randomUUID().slice(0,8)),rounds=0;
  while(batch.status==='needs_review'&&rounds++<5){const open=(await page(owner,'imports/'+batch.id)).related.staging_records.filter((r:any)=>!r.committed_id);assert(open.length>0);batch=await call(owner,'migration.import.commit',{row_ids:open.map((r:any)=>r.id)},batch);}
  assert.equal(batch.status,'committed');
  const tag='WD'+randomUUID().slice(0,8),ids=async(id:string)=>(await query('SELECT id FROM staging_records WHERE batch_id=$1',[id])).map(r=>r.id);
  const wrong=await importBatch(2,tag);await call(owner,'migration.import.rollback',{reason:'Falsche Datei gewählt'},await call(owner,'migration.import.commit',{row_ids:await ids(wrong.id)},wrong));
  const again=await importBatch(2,tag),result=await call(owner,'migration.import.commit',{row_ids:await ids(again.id)},again);assert.equal(result.validation_report.imported,2);assert.equal(result.validation_report.duplicates,0);
  const active=await query('SELECT number FROM parties WHERE name LIKE $1 AND active ORDER BY number',['Synthetik '+tag+'%']);assert.deepEqual(active.map(p=>p.number),[tag+'-0',tag+'-1']);
 });
 await test('Price lists stay open until every row is decided, and rollback never revives a withdrawn price',async()=>{
  const supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Preislieferant '+randomUUID()}),product=await call(owner,'catalog.product.create',{name:'Synthetischer Preisartikel '+randomUUID(),unit:'piece',kind:'merchandise'});
  const list=async(amounts:string[])=>{const id=randomUUID(),documentId=randomUUID();await withTenant(owner,async db=>{await insertMany(db,'documents',[{...baseData(owner),id:documentId,name:'Synthetische Preisliste',original_name:'preise.csv',...file,status:'available'}]);await insertMany(db,'price_import_batches',[{...baseData(owner),id,name:'Synthetische Preise',supplier_id:supplier.id,document_id:documentId,valid_from:'2026-12-01',status:'needs_review'}]);await insertMany(db,'price_import_rows',amounts.map((amount,i)=>({...baseData(owner),id:randomUUID(),batch_id:id,row_number:i+1,product_id:product.id,sku:'S'+i,amount,basis_quantity:'1',unit:'piece',currency:'EUR',errors:[],status:'reviewed'})));});return record('price_import_batches',id);};
  const shown=async(batch:any)=>(await page(owner,'price-imports/'+batch.id)).related.price_import_rows.filter((r:any)=>!r.approved).map((r:any)=>r.id),approve=async(batch:any,ids?:string[])=>call(owner,'catalog.price_import.approve',{row_ids:ids??await shown(batch)},batch);
  const active=async()=>(await query('SELECT amount::text FROM supplier_price_versions WHERE supplier_id=$1 AND active',[supplier.id])).map(v=>Number(v.amount)),back=(batch:any)=>call(owner,'catalog.price_import.rollback',{reason:'Falsche Liste'},batch);
  const base=await approve(await list(['5'])),first=await approve(await list(['10'])),second=await approve(await list(['20','21']));assert.deepEqual(await active(),[21]);
  await back(first);assert.deepEqual(await active(),[21]);await back(second);assert.deepEqual(await active(),[5]);await back(base);assert.deepEqual(await active(),[]);
  let big=await list(Array.from({length:260},()=>'1'));big=await approve(big);assert.equal(big.status,'needs_review');big=await approve(big);assert.equal(big.status,'approved');
  let part=await list(['30','31']);part=await approve(part,(await shown(part)).slice(0,1));assert.equal(part.status,'needs_review');part=await call(owner,'catalog.price_import.close',{reason:'Zweite Zeile entfällt'},part);assert.equal(part.status,'approved');
 });
 await test('An archived document leaves the list, is found in the archive and can be brought back',async()=>{
  const id=randomUUID(),name='Synthetisches Archivblatt '+id;await withTenant(owner,db=>insertMany(db,'documents',[{...baseData(owner),id,name,original_name:'archiv.pdf',...file,status:'available'}]));
  const found=async(archived:boolean)=>(await page(owner,'documents?q='+encodeURIComponent(name)+(archived?'&archived=true':''))).records.length;
  assert.deepEqual([await found(false),await found(true)],[1,0]);const archived=await call(owner,'documents.document.archive',{},await record('documents',id));assert.deepEqual([await found(false),await found(true)],[0,1]);
  await call(owner,'documents.document.unarchive',{},archived);assert.deepEqual([await found(false),await found(true)],[1,0]);
 });
 await test('People hear about confirmed work and decided corrections, and approvers about foreign leave requests',async()=>{
  const worker=await person(),approver=await person('Dispatcher'),job=await order(),work=await call(owner,'workforce.dispatch.create',{title:'Synthetischer Einsatz',employee_id:worker.employeeId,order_id:job.id,starts_at:'2027-02-12T07:00:00Z',ends_at:'2027-02-12T15:00:00Z'});
  await call(owner,'workforce.dispatch.confirmed',{},work);const ownLeave=await call(approver,'workforce.leave.create',{kind:'other',starts_on:'2027-05-03',ends_on:'2027-05-03',days:'1'}),foreignLeave=await call(worker,'workforce.leave.create',{kind:'other',starts_on:'2027-05-04',ends_on:'2027-05-04',days:'1'});
  const session=await call(worker,'workforce.time.manual',actual('2026-12-11T07:00:00Z','2026-12-11T11:00:00Z')),correction=await call(worker,'workforce.time.propose_correction',{reason:'Ende war falsch',session_id:session.id,new_snapshot:actual('2026-12-11T07:00:00Z','2026-12-11T12:00:00Z')},session);await call(owner,'workforce.time.correction.reject',{reason:'Beleg fehlt noch'},correction);
  for(let i=0;i<40&&await dispatchNotifications(owner,500)>0;i++);
  const mine=async(ctx:ActorContext)=>query('SELECT title,link FROM notifications WHERE user_id=$1',[ctx.actorId]),own=await mine(worker);
  assert.equal(own.find(n=>n.title==='Ihr Einsatzplan wurde aktualisiert')?.link,'/orders/'+job.id);assert(own.some(n=>n.title==='Ihr Korrekturantrag wurde entschieden'));
  const requests=(await mine(approver)).filter(n=>n.title==='Urlaubsantrag zur Entscheidung').map(n=>n.link);assert(requests.includes('/leave/'+foreignLeave.id));assert(!requests.includes('/leave/'+ownLeave.id));
 });
 await test('The customer overview counts and lists only documents that are not archived',async()=>{
  const customer=await call(owner,'crm.customer.create',{name:'Synthetischer Aktenkunde '+randomUUID()}),docs=['a','b'].map(name=>({...baseData(owner),id:randomUUID(),name:'Synthetische Akte '+name,original_name:name+'.pdf',...file,status:'available',entity_type:'customers',entity_id:customer.id}));
  await withTenant(owner,db=>insertMany(db,'documents',docs));const tile=async()=>(await page(owner,'customers/'+customer.id)).summary.customerWorkspace.sections.find((section:any)=>section.key==='documents');
  assert.equal((await tile()).total,2);await call(owner,'documents.document.archive',{},await record('documents',docs[0]!.id));
  const after=await tile();assert.equal(after.total,1);assert.deepEqual(after.items.map((item:any)=>item.id),[docs[1]!.id]);
 });
 await test('The assistant finds tasks a person created for others, but no foreign tasks',async()=>{
  const worker=await person(),marker='Synthetische Aufgabe '+randomUUID(),mine=await call(worker,'communication.task.create',{title:marker+' eigene',priority:'normal'});await call(owner,'communication.task.create',{title:marker+' fremde',priority:'normal'});
  assert.notEqual((await record('tasks',mine.id)).assigned_to,worker.employeeId);
  const found:any=await withTenant(worker,db=>createSuiteReadScope().lookup(db,worker,{area:'tasks',query:marker,status:null,from:null,to:null,details:false}));assert.deepEqual(found.items.map((item:any)=>item.id),[mine.id]);
 });
 await test('Running time can be finished after its appointment was cancelled, but not started or switched to it',async()=>{
  const worker=await person(),job=await order(),visit=await withTenant(owner,db=>insert(db,'dispatch_assignments',{...baseData(owner),order_id:job.id,employee_id:worker.employeeId,title:'Synthetischer Einsatz',starts_at:new Date(Date.now()+3600000),ends_at:new Date(Date.now()+7200000),status:'confirmed'}) as Promise<any>);
  const sessionId=randomUUID();let sequence=1;const track=(kind:string,minutes:number,version?:number,id=sessionId)=>{const commandId=randomUUID();return executeCommand(worker,{name:'workforce.time.'+kind,id,expectedVersion:version,idempotencyKey:commandId,payload:{command_id:commandId,device_id:'Prüfgerät',client_sequence:sequence++,time_session_id:id,occurred_at:new Date(Date.now()-minutes*60000).toISOString(),timezone:'Europe/Berlin',order_id:job.id,activity:'Montage'}}) as Promise<any>;};
  const started=await track('start',30);await call(owner,'workforce.dispatch.cancelled',{reason:'Einsatz wird verschoben'},visit);
  const paused=await track('pause',20,started.version),resumed=await track('resume',10,paused.version),finished=await track('finish',1,resumed.version);assert.equal(finished.status,'finished');
  await assert.rejects(track('start',0,undefined,randomUUID()));
 });
 await test('Finance and tax advice export only their own absences, like the list shows them',async()=>{
  const worker=await person();await call(worker,'workforce.leave.create',{kind:'unavailable',starts_on:'2027-06-07',ends_on:'2027-06-08',days:'2',notes:'Vertraulich'});
  for(const role of ['Finance','TaxAdvisor']){const reader=await person(role),table=await exportTable(reader,'leave',new URL('https://test.invalid/?kind=leave'));assert.equal(table.records.length,0,role);}
 });
 await test('A person withdraws an own undecided leave request, nobody else does and a decided one stays',async()=>{
  const worker=await person(),other=await person(),create=(from:string)=>call(worker,'workforce.leave.create',{kind:'unavailable',starts_on:from,ends_on:from,days:'1'}),request=await create('2027-07-05');
  await assert.rejects(call(other,'workforce.leave.withdraw',{},request));assert.equal((await call(worker,'workforce.leave.withdraw',{},request)).status,'cancelled');
  const decided=await create('2027-07-05');const rejected=await call(owner,'workforce.leave.reject',{reason:'Betrieblich nicht möglich'},decided);await assert.rejects(call(worker,'workforce.leave.withdraw',{},rejected),code('LEAVE_STATE'));
 });
 await test('An exhausted interrupted job ends as failed instead of running again forever',async()=>{
  const job=await withTenant(owner,db=>insert(db,'job_runs',{...baseData(owner),name:'Synthetischer Abbruch',job_type:'no.such',payload:{},status:'running',attempts:5,max_attempts:5,next_attempt_at:new Date(Date.now()-3600000),lease_until:new Date(Date.now()-3600000)}) as Promise<any>);
  await processPending({...owner,actorType:'service'},1,job.id);const ended=await record('job_runs',job.id);assert.equal(ended.status,'failed');assert.match(ended.last_error,/mehrmals/);
 });
 await test('An archived file comes back when it is uploaded again, an erased one is stored anew',async()=>{
  const duplicate=async(state:Record<string,unknown>)=>{const job=await order(),doc=await withTenant(owner,db=>insert(db,'documents',{...baseData(owner),name:'Original',original_name:'original.pdf',...file,entity_type:'orders',entity_id:job.id,visibility:'internal',...state}) as Promise<any>);
   const fields={name:'Original',original_name:'original.pdf',...file,storage_key:owner.tenantId+'/'+randomUUID(),entity_type:'orders',entity_id:job.id},before=process.env.BETTER_AUTH_SECRET;process.env.BETTER_AUTH_SECRET??='synthetic-upload-secret-0123456789abcdef';
   const signature=createHmac('sha256',process.env.BETTER_AUTH_SECRET).update(owner.tenantId+':'+owner.legalEntityId+':'+owner.actorId+':'+hash(fields)).digest('hex'),result=await call(owner,'documents.upload.register',{...fields,registration_signature:signature});if(before===undefined)delete process.env.BETTER_AUTH_SECRET;
   return{doc,result};};
  const archived=await duplicate({status:'available',archived:true});assert.equal(archived.result.id,archived.doc.id);assert.equal((await record('documents',archived.doc.id)).archived,false);
  const erased=await duplicate({status:'erased'});assert.notEqual(erased.result.id,erased.doc.id);assert.equal(erased.result.status,'quarantine');
 });
 await test('A blocked erasure request ends with a reason, evidence and without erasing anything',async()=>{
  const admin={...owner,reauthenticatedAt:new Date()},customer=await call(owner,'crm.customer.create',{name:'Synthetisches Profil '+randomUUID()});await call(owner,'sales.order.create',{title:'Synthetischer laufender Auftrag',customer_id:customer.id,currency:'EUR'});
  const request=()=>call(admin,'privacy.erasure.request',{party_id:customer.id,reason:'Synthetischer Antrag der betroffenen Person'}),open=await request();assert(open.decision.blockers.length);
  await assert.rejects(call({...owner,reauthenticatedAt:null},'privacy.erasure.reject',{reason:'Laufender Auftrag besteht noch'},open));await assert.rejects(call(admin,'privacy.erasure.reject',{reason:'kurz'},open));await assert.rejects(call(actor('Office'),'privacy.erasure.reject',{reason:'Laufender Auftrag besteht noch'},open));
  await assert.rejects(call(admin,'privacy.erasure.reject',{reason:'Laufender Auftrag besteht noch'},{...open,version:open.version+1}),code('VERSION_CONFLICT'));
  const ended=await call(admin,'privacy.erasure.reject',{reason:'Laufender Auftrag besteht noch'},open);assert.equal(ended.status,'rejected');assert.equal(ended.decision.rejection.reason,'Laufender Auftrag besteht noch');assert(ended.decision.blockers.length);
  assert.equal((await query("SELECT 1 FROM audit_events WHERE aggregate_id=$1 AND action='privacy.erasure.reject'",[open.id])).length,1);assert.equal((await query("SELECT 1 FROM outbox_events WHERE aggregate_id=$1 AND event_type='privacy.erasure.reject.v1'",[open.id])).length,1);
  await assert.rejects(call(admin,'privacy.erasure.reject',{reason:'Ein zweites Mal beenden'},ended),code('ERASURE_STATE'));await assert.rejects(call(admin,'privacy.erasure.approve',{},ended),code('ERASURE_STATE'));assert.equal((await record('parties',customer.id)).name,customer.name);
  // Withdrawn after the approval: the waiting erasure is cancelled, a running one can no longer be stopped.
  const free=await call(owner,'crm.customer.create',{name:'Synthetisches freies Profil '+randomUUID()}),approve=async()=>call(admin,'privacy.erasure.approve',{},await call(admin,'privacy.erasure.request',{party_id:free.id,reason:'Synthetischer Antrag ohne Sperrgrund'})),job=async(id:string)=>(await query("SELECT * FROM job_runs WHERE job_type='privacy.erase' AND payload->>'deletionJobId'=$1",[id]))[0];
  const withdrawn=await approve();await call(admin,'privacy.erasure.reject',{reason:'Die Person hat den Antrag zurückgezogen'},withdrawn);assert.equal((await job(withdrawn.id)).status,'cancelled');
  const running=await approve();await query("UPDATE job_runs SET status='running',lease_until=now()+interval '5 minutes' WHERE id=$1",[(await job(running.id)).id]);await assert.rejects(call(admin,'privacy.erasure.reject',{reason:'Die Person hat den Antrag zurückgezogen'},running),code('ERASURE_RUNNING'));
  await query("UPDATE job_runs SET status='cancelled',lease_until=NULL WHERE id=$1",[(await job(running.id)).id]);
 });
 await test('Erasing a profile closes its customer portal and removes the contact name',async()=>{
  const customer=await call(owner,'crm.customer.create',{name:'Synthetisches Portalprofil '+randomUUID()}),access=await withTenant(owner,db=>insert(db,'portal_accesses',{...baseData(owner),customer_id:customer.id,contact_name:'Synthetische Kontaktperson',password_hash:'x',token_hash:'t'+randomUUID(),identity_assurance:'individual_session',expires_at:new Date(Date.now()+86400000),status:'active'}) as Promise<any>);
  const request=await withTenant(owner,db=>insert(db,'deletion_jobs',{...baseData(owner),party_id:customer.id,reason:'Synthetischer Antrag',decision:{},status:'approved'}) as Promise<any>),lease=await withTenant(owner,db=>insert(db,'job_runs',{...baseData(owner),name:'Entfernung',job_type:'privacy.erase',payload:{deletionJobId:request.id},status:'running',fencing_token:1,lease_until:new Date(Date.now()+600000)}) as Promise<any>);
  // The separate vault is not part of this test. This answers exactly what it signs for a stored journal entry.
  const keys=generateKeyPairSync('ed25519'),vault=createServer((request,response)=>{let body='';request.on('data',part=>body+=part);request.on('end',()=>{const proof={entryHash:hash(JSON.parse(body).entry),key:'synthetic'};response.end(JSON.stringify({...proof,signature:sign(null,Buffer.from(JSON.stringify(proof)),keys.privateKey).toString('base64')}));});});
  await new Promise<void>(resolve=>vault.listen(0,'127.0.0.1',resolve));const names=['BACKUP_VAULT_URL','BACKUP_TRIGGER_SECRET','BACKUP_SIGN_PUBLIC_KEY'],before=names.map(name=>process.env[name]);
  try{process.env.BACKUP_VAULT_URL='http://127.0.0.1:'+(vault.address() as any).port;process.env.BACKUP_TRIGGER_SECRET='synthetic';process.env.BACKUP_SIGN_PUBLIC_KEY=keys.publicKey.export({type:'spki',format:'pem'}).toString();assert.equal((await runErasure(owner,lease,async()=>undefined)).deleted,true);}
  finally{names.forEach((name,index)=>{if(before[index]===undefined)delete process.env[name];else process.env[name]=before[index];});vault.close();}
  const closed=await record('portal_accesses',access.id);assert.deepEqual([closed.status,closed.contact_name,!!closed.revoked_at],['revoked','Entfernter Kontakt',true]);assert.equal((await record('parties',customer.id)).status,'erased');await query("UPDATE job_runs SET status='completed',lease_until=NULL WHERE id=$1",[lease.id]);
 });
 await test('Nobody is notified about their own action, while planned own work and the resulting task remain',async()=>{
  const office=await person('Office'),planner=await person('Dispatcher'),job=await order(),customer=await call(owner,'crm.customer.create',{name:'Synthetischer Anfragekunde '+randomUUID()});
  const inquiry=await call(office,'crm.inquiry.create',{title:'Synthetische Anfrage '+randomUUID(),customer_id:customer.id,channel:'phone',business_unit:'bath'});
  const work=await call(planner,'workforce.dispatch.create',{title:'Eigener synthetischer Einsatz',employee_id:planner.employeeId,order_id:job.id,starts_at:'2027-03-12T07:00:00Z',ends_at:'2027-03-12T15:00:00Z'});await call(planner,'workforce.dispatch.confirmed',{},work);
  for(let i=0;i<40&&await dispatchNotifications(owner,500)>0;i++);
  const event=(await query("SELECT id FROM outbox_events WHERE aggregate_id=$1 AND event_type='crm.inquiry.create.v1'",[inquiry.id]))[0],told=(await query('SELECT user_id FROM notifications WHERE event_id=$1',[event.id])).map(row=>row.user_id);
  assert(!told.includes(office.actorId));assert(told.includes(owner.actorId));assert.equal((await query('SELECT id FROM tasks WHERE source_event_id=$1',[event.id])).length,1);
  assert((await query('SELECT title FROM notifications WHERE user_id=$1',[planner.actorId])).some(row=>row.title==='Ihr Einsatzplan wurde aktualisiert'));
 });
 await test('A changed access right reaches the affected person, not the person who changed it',async()=>{
  const worker=await person(),membership=(await query('SELECT id,version FROM memberships WHERE user_id=$1',[worker.actorId]))[0];
  await call({...owner,reauthenticatedAt:new Date()},'administration.membership.update',{role:'Workshop',reason:'Synthetischer Rollenwechsel'},membership);for(let i=0;i<40&&await dispatchNotifications(owner,500)>0;i++);
  const told=(await query("SELECT n.user_id FROM notifications n JOIN outbox_events e ON e.id=n.event_id WHERE e.aggregate_id=$1 AND n.title='Zugangsberechtigung wurde geändert'",[membership.id])).map(row=>row.user_id);
  assert(told.includes(worker.actorId));assert(!told.includes(owner.actorId));
 });
 await test('An open count shows the current book stock, a blind count reveals none',async()=>{
  const place=await location(),item=await stock({quantity:'10',location_id:place.id}),job=await order(),prepare=async(blind:boolean)=>call(owner,'inventory.count.prepare',{},await call(owner,'inventory.count.create',{name:'Synthetische Zählung '+randomUUID(),count_date:'2026-12-21',location_id:place.id,blind})),shown=async(id:string)=>(await page(owner,'inventory/'+id)).related;
  const open=await prepare(false),blind=await prepare(true);await call(owner,'inventory.stock.move',{kind:'consume',quantity:'3',order_id:job.id,reason:'Entnahme vor dem Zählen'},item);
  const line=(await shown(open.id)).inventory_count_lines[0];assert.deepEqual([Number(line.expected_quantity),Number(line.current_quantity)],[10,7]);await call(owner,'inventory.count.record',{counted_quantity:'7'},line);assert.equal(Number((await shown(open.id)).count_observations[0].book_quantity),7);
  const hidden=(await shown(blind.id)).inventory_count_lines[0];await call(owner,'inventory.count.record',{counted_quantity:'7'},hidden);const after=await shown(blind.id);
  for(const row of [hidden,after.inventory_count_lines[0],after.count_observations[0]])for(const key of ['expected_quantity','current_quantity','book_quantity'])assert(!(key in row),key);
 });
 await test('An export names people, records and states instead of internal references and keeps amounts exact and protected',async()=>{
  const marker='=Synthetik '+randomUUID(),customer=await call(owner,'crm.customer.create',{name:marker}),employee=await person(),job=await call(owner,'sales.order.create',{title:marker+' Auftrag',customer_id:customer.id,currency:'EUR',budget_net:'1234.50'}),work=await call(owner,'communication.task.create',{title:marker+' Aufgabe',priority:'high',assigned_to:employee.employeeId,order_id:job.id});
  const table=(ctx:ActorContext,slug:string)=>exportTable(ctx,slug,new URL('https://test.invalid/?q='+encodeURIComponent(marker)));
  const orders=await table(owner,'orders');assert.equal(orders.headers.customer_name,'Kunde');assert.equal(orders.records.length,1);assert.equal(orders.records[0]!.customer_name,marker);assert.notEqual(orders.records[0]!.status,job.status);
  const row=(await table(owner,'tasks')).records.find(item=>item.title===work.title)!;assert.equal(row.priority,'Hoch');assert.equal(row.status,'Offen');assert.match(String(row.assigned_to),/Synthetische Person/);
  const product=await call(owner,'catalog.product.create',{name:marker+' Produkt',kind:'merchandise',unit:'piece'});await withTenant(owner,db=>insertMany(db,'material_requirements',[{...baseData(owner),id:randomUUID(),order_id:job.id,product_id:product.id,quantity:'2.5',unit:'piece',required_on:'2027-01-15',status:'draft'}]));
  const need=(await exportTable(owner,'material-requirements',new URL('https://test.invalid/?order_id='+job.id))).records[0]!;assert.equal(need.order_id,[job.number,job.title].filter(Boolean).join(' · '));assert.equal(need.unit,'Stück');assert.equal(Number(need.quantity),2.5);assert.equal(need.required_on,'2027-01-15');
  for(const slug of ['orders','tasks','material-requirements','audit','supplier-invoices','invoices','documents','bank-imports','dunning','liquidity-openings','stock','leave']){const data=await exportTable(owner,slug,new URL('https://test.invalid/')).catch(error=>{if(error.code==='EXPORT_SIZE')return null;throw error;});if(!data)continue;assert.equal(new Set(Object.keys(data.headers)).size,data.columns.length);
   for(const record of data.records)for(const [key,value] of Object.entries(record)){if(slug==='audit'&&key==='aggregate_id')continue;assert(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(value)),slug+'.'+key);assert(!(value instanceof Date)&&typeof value!=='object',slug+'.'+key);}}
  const invoices=await exportTable({...actor('TechAdmin'),permissions:[...actor('TechAdmin').permissions,'finance','billing']},'invoices',new URL('https://test.invalid/'));assert(invoices.records.every(item=>item.gross_total===''));
 });
 await test('An order shows how far planning, purchasing, work and payment really are',async()=>{
  const job=await order(),state=async(ctx=owner)=>{const {planning_status,procurement_status,execution_status,payment_status}=(await page(ctx,'orders/'+job.id)).detail;return[planning_status,procurement_status,execution_status,payment_status];};
  assert.deepEqual(await state(),['not_started','no_need','unplanned','not_invoiced']);
  const survey=await call(owner,'projects.package.create',{name:'Aufmaß vor Ort',order_id:job.id,kind:'survey',planned_quantity:'1',unit:'h',completion_criteria:'Erledigt'}),mount=await call(owner,'projects.package.create',{name:'Montage',order_id:job.id,kind:'assembly',planned_quantity:'1',unit:'h',completion_criteria:'Erledigt'});
  assert.equal((await state())[0],'survey_open');
  await call(owner,'planning.project.create',{name:'Synthetische Planung '+randomUUID(),kind:'room_plan',order_id:job.id});
  assert.equal((await state())[0],'in_planning');
  const supplier=await call(owner,'purchasing.supplier.create',{name:'Synthetischer Lieferant '+randomUUID()}),product=await call(owner,'catalog.product.create',{name:'Synthetisches Produkt '+randomUUID(),sku:'SYN-'+randomUUID(),unit:'piece',kind:'merchandise'});
  const po=await call(owner,'purchasing.order.create',{title:'Synthetische Bestellung',supplier_id:supplier.id,order_id:job.id,currency:'EUR',lines:[{description:'Ware',product_id:product.id,quantity:'2',unit:'piece',unit_price:'10',tax_rate:'19'}]});
  assert.equal((await state())[1],'order_prepared');
  await call(owner,'purchasing.order.approve',{},await record('purchase_orders',po.id));assert.equal((await state())[1],'ordered');
  await withTenant(owner,db=>db.query("UPDATE purchase_orders SET status='partially_received' WHERE id=$1",[po.id]));assert.equal((await state())[1],'partially_received');
  await withTenant(owner,db=>db.query("UPDATE purchase_orders SET status='received' WHERE id=$1",[po.id]));assert.equal((await state())[1],'received');
  const finish=async(id:string)=>withTenant(owner,db=>db.query("UPDATE work_packages SET status='done' WHERE id=$1",[id]));
  await finish(survey.id);assert.equal((await state())[2],'in_progress');await finish(mount.id);assert.equal((await state())[2],'work_done');
  assert.equal((await state(actor('Planner')))[3],rolePermissions.Planner.some(p=>/^(finance|sales)/.test(p))?'not_invoiced':null);
  // Goods that never came are not reported as received, and a paid advance does not settle the order.
  await withTenant(owner,db=>db.query("UPDATE purchase_orders SET status='closed' WHERE id=$1",[po.id]));assert.equal((await state())[1],'no_need');
  const bill=await withTenant(owner,async db=>insert(db,'invoices',{...baseData(owner),title:'Anzahlung',kind:'advance',customer_id:job.customer_id,order_id:job.id,gross_total:'119.00',status:'draft'}) as Promise<any>);
  await withTenant(owner,db=>insert(db,'receivables',{...baseData(owner),invoice_id:bill.id,party_id:job.customer_id,original_amount:'119.00',open_amount:'0.00',currency:'EUR',status:'paid'}));
  assert.equal((await state())[3],'billed_paid');
  const scope=createSuiteReadScope(),told:any=await withTenant(owner,db=>scope.lookup(db,owner,{area:'orders',query:job.number,status:null,from:null,to:null,details:false} as any));assert.equal(told.items[0].payment_status,'billed_paid');assert.equal(told.items[0].procurement_status,'no_need');
  const list=await page(owner,'orders?q='+encodeURIComponent(job.title));assert.equal(list.records.length,1);
 });
 await test('An order is settled only once its whole value is invoiced, and names its open defects',async()=>{
  const job=await order(),state=async()=>{const {payment_status,open_work,open_defects}=(await page(owner,'orders/'+job.id)).detail;return[payment_status,open_work,open_defects];};
  const value=(net:string)=>withTenant(owner,db=>db.query('UPDATE orders SET budget_net=$2 WHERE id=$1',[job.id,net])),open=(id:string,amount:string)=>withTenant(owner,db=>db.query('UPDATE receivables SET open_amount=$2 WHERE invoice_id=$1',[id,amount]));
  const bill=(kind:string,net:string,gross:string,more:Record<string,unknown>={})=>withTenant(owner,async db=>{const invoice:any=await insert(db,'invoices',{...baseData(owner),title:'Synthetische Rechnung',kind,customer_id:job.customer_id,order_id:job.id,net_total:net,gross_total:gross,status:'issued',issued_at:new Date(),...more});await insert(db,'receivables',{...baseData(owner),invoice_id:invoice.id,party_id:job.customer_id,original_amount:gross,open_amount:gross,currency:'EUR',status:'open'});return invoice;});
  await value('1000');const first=await bill('normal','1000','1190.00');assert.deepEqual(await state(),['open',0,0]);
  await open(first.id,'190.00');assert.equal((await state())[0],'partially_paid');await open(first.id,'0.00');assert.equal((await state())[0],'paid');
  // A change accepted after the paid invoice raises only the value of the order.
  await value('1300');assert.equal((await state())[0],'rest_unbilled');await value('1000');
  // A correction counts from its issue, not only once the office has cleared both documents against each other.
  await open(first.id,'1190.00');const part=await bill('correction','-400','-476.00',{corrects_invoice_id:first.id});assert.equal((await state())[0],'open');
  await open(first.id,'476.00');assert.equal((await state())[0],'paid');
  await open(first.id,'1190.00');await bill('correction','-600','-714.00',{corrects_invoice_id:first.id});assert.equal((await state())[0],'corrected');
  const listed=(await page(owner,'invoices?order_id='+job.id)).records;assert.deepEqual([first.id,part.id].map(id=>listed.find((row:any)=>row.id===id)?.corrected??null),[true,null]);
  const defect=await call(owner,'projects.defect.create',{title:'Synthetischer Mangel',order_id:job.id});assert.deepEqual((await state()).slice(1),[0,1]);
  await call(owner,'projects.defect.done',{reason:'Synthetische Nacharbeit erledigt',confirmed:true},await record('defects',defect.id));assert.deepEqual((await state()).slice(1),[0,0]);
 });
}
