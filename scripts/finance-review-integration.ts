import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import type {ActorContext} from '@schubert/contracts';
import {activeStatusGroups} from '@schubert/contracts';
import {insert,one,rows,withTenant} from '@schubert/db';
import {rolePermissions} from '@schubert/domain';
import {baseData,executeCommand,exportTable,invalidateReads,loadPage,processPending,referenceSearch} from '@schubert/application';
import {invoiceValidationModel} from '../packages/application/src/invoice-model.js';
import {reportDetails} from '../packages/application/src/report-data.js';
import {mailAudienceIn} from '../packages/application/src/mail-evidence.js';
import {portalLogin,portalPage,portalToken} from '../packages/application/src/portal.js';

/** Money flows in an own synthetic tenant: payments, offsets, final invoices, DATEV, bank import, dunning and supplier credits. */
export async function financeReviewIntegration(test:(label:string,run:()=>Promise<void>)=>Promise<void>){
  assert(process.env.DATABASE_MIGRATION_URL&&process.env.VERCEL_ENV!=='production'&&process.env.APP_ENV!=='production','The finance review needs an isolated database with DATABASE_MIGRATION_URL.');
  const ctx:ActorContext={tenantId:randomUUID(),legalEntityId:randomUUID(),actorId:randomUUID(),employeeId:null,role:'SuperAdmin',permissions:rolePermissions.SuperAdmin,permissionVersion:1,actorType:'employee',identityAssurance:'individual_session',correlationId:randomUUID(),reauthenticatedAt:new Date()};
  const admin=new pg.Client({connectionString:process.env.DATABASE_MIGRATION_URL});await admin.connect();
  try{await admin.query('INSERT INTO tenants(id,name) VALUES($1,$2)',[ctx.tenantId,'Testbetrieb · Finanzprüfung']);await admin.query('INSERT INTO "user"(id,name,email,tenant_id) VALUES($1,$2,$3,$4)',[ctx.actorId,'Synthetische Finanzprüfung','review-'+ctx.actorId+'@example.invalid',ctx.tenantId]);}finally{await admin.end();}
  const call=(name:string,payload:Record<string,unknown>={},record?:any)=>{ctx.reauthenticatedAt=new Date();return executeCommand(ctx,{name,payload,id:record?.id,expectedVersion:record?.version,idempotencyKey:randomUUID()}) as Promise<any>;};
  const query=(sql:string,params:unknown[]=[])=>withTenant(ctx,db=>rows<any>(db,sql,params));
  const record=async(table:string,id:string)=>(await query('SELECT * FROM '+table+' WHERE id=$1',[id]))[0];
  const add=(table:string,values:Record<string,unknown>)=>withTenant(ctx,db=>insert(db,table,{...baseData(ctx),...values}) as Promise<any>);
  const page=(path:string,search='')=>{invalidateReads(ctx);return loadPage(ctx,path,new URL('https://test.invalid/'+path+'?'+search));};
  const refused=(code:string,message?:RegExp)=>(error:any)=>{assert.equal(error.code,code,error.message);if(message)assert.match(error.message,message);return true;};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date()),day=(offset:number)=>new Date(Date.parse(today)+offset*86_400_000).toISOString().slice(0,10),year=today.slice(0,4);
  const line=(amount:string,values:Record<string,unknown>={})=>({description:'Synthetische Prüfleistung',quantity:'1',unit:'piece',unit_price:amount,tax_rate:'19',tax_category:'S',discount_percent:'0',line_type:'item',selected:true,optional:false,...values});
  await withTenant(ctx,async db=>{await insert(db,'legal_entities',{...baseData(ctx),id:ctx.legalEntityId,name:'Testbetrieb',company_name:'Testbetrieb',country:'DE',status:'test'});await insert(db,'memberships',{...baseData(ctx),user_id:ctx.actorId,role:'SuperAdmin',permissions:[],active:true,status:'active'});});
  const accounts={account:'10000',counter_account:'8400',tax_key:'3'};
  await call('settings.update',{company_name:'Testbetrieb',street:'Teststraße 1',postal_code:'85051',city:'Ingolstadt',country:'DE',tax_number:'123/456/78901',iban:'DE89370400440532013000',bank_holder:'Testbetrieb',tax_profile:'standard',billing_approved:true,tax_approved:true,datev_approved:true,contract_approved:true,datev_advisor:'1001',datev_client:'10001',datev_account_length:4,datev_mapping:{S:accounts,advance:accounts,final:accounts,payment_incoming:{account:'1200',counter_account:'10000',tax_key:''}},approval_statement:'Nur synthetische Softwareabnahme im isolierten Testbetrieb.'},await record('legal_entities',ctx.legalEntityId));
  await withTenant(ctx,db=>db.query('UPDATE legal_entities SET archive_verified=true,einvoice_verified=true WHERE id=$1',[ctx.legalEntityId]));
  await call('privacy.retention.approve',{document_kind:'invoice',years:8,basis:'Ausschließlich synthetisches Rechnungsprofil',valid_from:'2025-01-01',responsible_person:'Prüfung',source_reference:'test:finance-review'});
  const source='https://www.gesetze-im-internet.de/ustg_1980/__27.html',end=(Number(year)+1)+'-12-31';
  const rule=async(name:string,domain:string,content:unknown)=>call('administration.rule.approve',{reason:'Synthetische technische Referenzprüfung.'},await call('administration.rule.create',{name,domain,source_url:source,valid_from:'2025-01-01',valid_until:end,review_due:end,content:JSON.stringify(content)}));
  await rule('Format','invoice_format',{schemaVersion:1,output:'en16931_hybrid',firstTransitionEnds:'2026-12-31',secondTransitionEnds:'2027-12-31',turnoverThreshold:'800000',smallInvoiceThreshold:'250',smallExcludedCategories:['AE','K'],sourceReferences:[source]});
  const closing=await rule('Schluss','invoice_settlement',{scope:'synthetic_test',treatment:'actual_cash_and_true_partial_separate'});
  const newCustomer=()=>call('crm.customer.create',{name:'Kunde '+randomUUID().slice(0,6),party_type:'person',street:'Weg 1',postal_code:'85051',city:'Ingolstadt',country:'DE'});
  const draft=(kind:string,customer:any,amount:string,values:Record<string,unknown>={})=>call('billing.invoice.create',{title:'Prüfung '+kind,customer_id:customer.id,kind,currency:'EUR',service_date:day(-20),due_date:day(-5),tax_category:'S',...(kind==='final'?{settlement_rule_version_id:closing.id}:{}),lines:[line(amount)],...values});
  // The external format worker is not part of this test. This writes exactly what its passing job stores.
  const checked=(invoice:any)=>withTenant(ctx,async db=>{const current=await one<any>(db,'SELECT * FROM invoices WHERE id=$1',[invoice.id]),model=await invoiceValidationModel(db,ctx,current);return one<any>(db,'UPDATE invoices SET validation_report=$1,version=version+1 WHERE id=$2 RETURNING *',[{...current.validation_report,formatValidated:true,modelHash:model.bindingHash},current.id]);});
  const issue=async(invoice:any)=>{const valid=await call('billing.invoice.validate',{},invoice);assert.deepEqual(valid.validation_report.blocking,[]);return call('billing.invoice.issue',{},await checked(valid));};
  const receivable=async(invoice:any)=>(await query('SELECT * FROM receivables WHERE invoice_id=$1',[invoice.id]))[0];
  const pay=(customer:any,amount:string,values:Record<string,unknown>={})=>call('billing.payment.create',{direction:'incoming',party_id:customer.id,amount,currency:'EUR',booking_date:today,...values});
  const allocate=async(payment:any,item:any,amount?:string)=>call('billing.payment.allocate',{target_kind:'receivable',target_id:item.id,...(amount?{amount}:{})},payment);
  const cancelInvoice=async(invoice:any)=>issue(await call('billing.invoice.correct',{reason:'Synthetische vollständige Stornierung',confirmed:true},await record('invoices',invoice.id)));
  const offset=(positive:any,negative:any,amount:string)=>call('finance.credit_offset.create',{target_kind:'receivable',positive_id:positive.id,negative_id:negative.id,amount,reason:'Vereinbarte Verrechnung'});
  const orderFor=async(customer:any,amount:string)=>{let quote=await call('sales.quote.create',{title:'Angebot',customer_id:customer.id,currency:'EUR',valid_until:day(30),lines:[line(amount)]});for(const step of ['review','approve','publish'])quote=await call('sales.quote.'+step,{},quote);return call('sales.quote.accept',{person_name:'Auftraggeber',statement:'Schriftlich angenommen.',channel:'written'},quote);};
  const original=async(mime='application/pdf')=>{const hash='h'+randomUUID(),blob=await add('blob_objects',{provider:'local',storage_key:'k'+randomUUID(),content_hash:hash,size_bytes:1,mime_type:mime,scan_status:'clean',status:'available'}),doc=await add('documents',{name:'Original',original_name:'original',size_bytes:1,mime_type:mime,content_hash:hash,status:'available'}),version=await add('document_versions',{document_id:doc.id,blob_object_id:blob.id,content_hash:hash,status:'available',revision:1});await withTenant(ctx,db=>db.query('UPDATE documents SET current_version_id=$1 WHERE id=$2',[version.id,doc.id]));return record('documents',doc.id);};

  await test('Finance: a payment is exact to the cent, fits the open amount by itself and is frozen after allocation',async()=>{
    const customer=await newCustomer(),invoice=await issue(await draft('normal',customer,'100'));
    await assert.rejects(()=>pay(customer,'10.005'),refused('PAYMENT_AMOUNT_FORMAT'));
    let payment=await pay(customer,'200');
    payment=await call('billing.payment.update',{amount:'150',notes:'Betrag korrigiert'},payment);assert.equal(payment.amount,'150.00');
    payment=await allocate(payment,await receivable(invoice));assert.equal(payment.status,'partially_allocated');
    assert.equal((await query('SELECT amount FROM payment_allocations WHERE payment_id=$1',[payment.id]))[0].amount,'119.00');
    assert.equal((await record('invoices',invoice.id)).payment_status,'paid');
    await assert.rejects(()=>call('billing.payment.update',{amount:'10'},payment),refused('PAYMENT_FROZEN'));
    await assert.rejects(()=>call('billing.payment.update',{direction:'outgoing'},payment),refused('PAYMENT_FROZEN'));
    payment=await call('billing.payment.update',{amount:'150.00',notes:'Nur der Vermerk'},payment);assert.equal(payment.notes,'Nur der Vermerk');
  });

  await test('Finance: locked accounting periods protect their payments and their own dates',async()=>{
    const customer=await newCustomer(),payment=await pay(customer,'50',{booking_date:'2025-02-10'});
    let period=await call('finance.period.create',{name:'Februar 2025',starts_on:'2025-02-01',ends_on:'2025-02-28'});
    period=await call('finance.period.lock',{reason:'Kanzleiabgleich'},period);
    await assert.rejects(()=>call('finance.period.update',{ends_on:'2025-02-02'},period),refused('PERIOD_LOCKED'));
    await assert.rejects(()=>call('billing.payment.update',{amount:'60'},payment),(error:any)=>/PERIOD/.test(error.code));
    const other=await pay(customer,'50',{booking_date:'2025-03-10'});await assert.rejects(()=>call('billing.payment.update',{booking_date:'2025-02-11'},other),(error:any)=>/PERIOD/.test(error.code));
  });

  await test('Finance: an advance is offset only with its own correction, any other credit is refused with its number',async()=>{
    const customer=await newCustomer(),order=await orderFor(customer,'1000');
    const own=await issue(await draft('advance',customer,'300',{order_id:order.id})),ownCredit=await cancelInvoice(own);
    const other=await issue(await draft('advance',customer,'200',{order_id:order.id})),normal=await issue(await draft('normal',customer,'100')),foreign=await cancelInvoice(normal);
    await assert.rejects(async()=>offset(await receivable(other),await receivable(foreign),'10'),refused('OFFSET_ADVANCE',new RegExp(other.number)));
    await assert.rejects(async()=>offset(await receivable(other),await receivable(ownCredit),'10'),refused('OFFSET_ADVANCE'));
    await assert.rejects(async()=>offset(await receivable(normal),await receivable(ownCredit),'10'),refused('OFFSET_ADVANCE',new RegExp(own.number)));
    await assert.rejects(async()=>offset(await receivable(own),await receivable(ownCredit),'10.005'));
    await offset(await receivable(own),await receivable(ownCredit),'357');assert.equal((await receivable(own)).open_amount,'0.00');
    await offset(await receivable(normal),await receivable(foreign),'119');
    const final=await call('billing.invoice.validate',{},await draft('final',customer,'1000',{order_id:order.id}));
    assert.equal(final.status,'validated','an advance cleared with its own correction does not block the final invoice');assert.equal((await checked(final)).status,'validated');
    // An offset booked before this rule existed is refused at the final invoice instead of charging the customer twice.
    await add('open_item_offsets',{target_kind:'receivable',positive_id:(await receivable(other)).id,negative_id:(await receivable(foreign)).id,amount:'10',party_id:customer.id,currency:'EUR',effective_on:today,reason:'Altbestand',status:'confirmed'});
    await assert.rejects(async()=>call('billing.invoice.validate',{},await draft('final',customer,'1000',{order_id:order.id})),refused('FINAL_ADVANCE_OFFSET',new RegExp(other.number)));
  });

  await test('Finance: a cancelled final invoice can be replaced and unpaid advances are shown as transferred',async()=>{
    const customer=await newCustomer(),order=await orderFor(customer,'1000');
    const paid=await issue(await draft('advance',customer,'200',{order_id:order.id})),open=await issue(await draft('advance',customer,'100',{order_id:order.id}));
    await allocate(await pay(customer,'238'),await receivable(paid),'238');
    const final=await issue(await draft('final',customer,'1000',{order_id:order.id}));assert.equal(final.payable_total,'952.00');
    assert.equal((await record('invoices',paid.id)).payment_status,'paid');assert.equal((await record('invoices',open.id)).payment_status,'transferred');
    await assert.rejects(async()=>call('billing.invoice.validate',{},await draft('final',customer,'1000',{order_id:order.id})),refused('FINAL_ALREADY_ISSUED'));
    // The cancellation credits what was charged, and both advances are back where they were before the final invoice.
    const cancelled=await cancelInvoice(final);assert.equal(cancelled.gross_total,'-1190.00');assert.equal(cancelled.payable_total,'-952.00');
    assert.equal((await record('invoices',paid.id)).payment_status,'paid');assert.equal((await receivable(open)).open_amount,'119.00');assert.equal((await receivable(open)).transferred_to_id,null);
    const again=await issue(await draft('final',customer,'1000',{order_id:order.id}));
    assert.equal(again.prepaid_total,'238.00');assert.equal(again.payable_total,'952.00');assert.equal((await receivable(open)).transferred_to_id,(await receivable(again)).id);
    const balance=(await query('SELECT sum(r.open_amount)::text amount FROM receivables r JOIN invoices i ON i.id=r.invoice_id WHERE i.order_id=$1 AND r.transferred_to_id IS NULL',[order.id]))[0].amount;assert.equal(balance,'952.00');
  });

  await test('Finance: the customer area never asks a second time for a carried-over, part-paid or cancelled invoice',async()=>{
    const customer=await newCustomer(),order=await orderFor(customer,'1000'),password='Synthetic!'+randomUUID();
    const access=await call('portal.access.create',{customer_id:customer.id,contact_name:'Synthetische Kundin',password,identity_assurance:'individual_session'});
    // Sharing needs an archived original from the external worker. This writes exactly the row that a share stores.
    const share=(invoice:any)=>add('portal_publications',{portal_access_id:access.id,entity_type:'invoice',entity_id:invoice.id,content_hash:'0'.repeat(64),audience:'customer',status:'published'});
    const advance=await issue(await draft('advance',customer,'100',{order_id:order.id})),part=await issue(await draft('normal',customer,'100')),cancelled=await issue(await draft('normal',customer,'200')),reduced=await issue(await draft('normal',customer,'300'));
    const token=(await portalLogin(portalToken(access.id,ctx.tenantId),password)).sessionToken;
    const shown=async(invoice:any)=>{const item=(await portalPage(new URL('https://test.invalid/portal/x'),randomUUID(),token) as any).records.find((row:any)=>row.entity_id===invoice.id);return[item.payment_status,Number(item.open_amount)];};
    for(const invoice of [advance,part,cancelled,reduced])await share(invoice);
    assert.deepEqual(await shown(advance),['open',119]);assert.deepEqual(await shown(cancelled),['open',238]);
    const final=await issue(await draft('final',customer,'1000',{order_id:order.id}));await share(final);
    assert.deepEqual(await shown(advance),['transferred',0]);assert.deepEqual(await shown(final),['open',1190]);
    await allocate(await pay(customer,'50'),await receivable(part));assert.deepEqual(await shown(part),['partially_paid',69]);
    // The cancellation counts from its issue, not only after the office has cleared both documents against each other.
    const credit=await cancelInvoice(cancelled);await share(credit);assert.deepEqual(await shown(cancelled),['open',0]);assert.deepEqual(await shown(credit),['open',-238]);
    await issue(await call('billing.invoice.update',{lines:[line('-100')]},await call('billing.invoice.correct',{reason:'Synthetischer Nachlass',confirmed:true},await record('invoices',reduced.id))));assert.deepEqual(await shown(reduced),['open',238]);
    await offset(await receivable(cancelled),await receivable(credit),'238');assert.deepEqual(await shown(cancelled),['paid',0]);assert.deepEqual(await shown(credit),['paid',0]);
  });

  await test('Finance: an edited checked invoice returns to draft, can be checked again and names a missing service date',async()=>{
    const customer=await newCustomer();let invoice=await checked(await call('billing.invoice.validate',{},await draft('normal',customer,'100')));
    const again=await call('billing.invoice.validate',{},invoice);assert.equal(again.status,'validated');
    invoice=await call('billing.invoice.update',{lines:[line('200')]},await checked(again));
    assert.deepEqual([invoice.status,invoice.legal_status,invoice.validation_report],['draft','draft',null]);
    await issue(invoice);
    const missing=await call('billing.invoice.validate',{},await draft('normal',customer,'100',{service_date:null}));
    assert.equal(missing.status,'draft');assert(missing.validation_report.blocking.includes('Leistungsdatum'));
    const bare=await call('crm.customer.create',{name:'Synthetischer Kunde ohne Anschrift '+randomUUID().slice(0,8)});
    let listed=await call('billing.invoice.validate',{},await draft('normal',bare,'100',{due_date:null}));
    assert.equal(listed.status,'draft','missing customer data keeps the draft instead of refusing one detail at a time');
    for(const item of ['Fällig am','Kunde: Kundentyp','Kunde: Straße','Kunde: Postleitzahl','Kunde: Ort'])assert(listed.validation_report.blocking.includes(item),item);
    assert(!listed.validation_report.blocking.some((item:string)=>item.startsWith('Regel: ')),'an approved format rule is not reported as missing');
    listed=await call('billing.invoice.update',{title:'Geänderter Entwurf'},listed);assert.equal(listed.validation_report,null,'a change clears the earlier check');
  });

  await test('Finance: optional quote positions need an explicit choice',async()=>{
    const customer=await newCustomer();let quote=await call('sales.quote.create',{title:'Mit Option',customer_id:customer.id,currency:'EUR',valid_until:day(30),lines:[line('1000'),line('250',{optional:true,selected:false})]});
    for(const step of ['review','approve','publish'])quote=await call('sales.quote.'+step,{},quote);
    const acceptance={person_name:'Auftraggeber',statement:'Schriftlich angenommen.',channel:'written'};
    await assert.rejects(()=>call('sales.quote.accept',acceptance,quote),refused('QUOTE_OPTIONS_REQUIRED'));
    const position=(await page('quotes/'+quote.id)).related.lines.find((item:any)=>item.optional).position;
    const options=await referenceSearch(ctx,'quote-options',{parentId:quote.id});assert.deepEqual(options.map((item:any)=>Number(item.position)),[position]);
    assert.equal((await call('sales.quote.accept',{...acceptance,selected_options:[position]},quote)).budget_net,'1250.00');
    assert.equal((await referenceSearch(ctx,'quote-options',{parentId:quote.id})).length,0);
  });

  await test('Finance: a wrong allocation is reversed, and a returned debit opens its invoice again',async()=>{
    const customer=await newCustomer(),first=await issue(await draft('normal',customer,'100')),second=await issue(await draft('normal',customer,'100'));
    let payment=await allocate(await pay(customer,'119'),await receivable(first));assert.equal(payment.status,'allocated');
    const allocation=(await query('SELECT * FROM payment_allocations WHERE payment_id=$1',[payment.id]))[0];
    payment=await call('billing.payment.allocation.reverse',{allocation_id:allocation.id,reason:'Falsche Rechnung gewählt'},payment);
    assert.equal(payment.status,'unallocated');assert.equal((await receivable(first)).open_amount,'119.00');assert.equal((await record('invoices',first.id)).payment_status,'open');
    await assert.rejects(()=>call('billing.payment.allocation.reverse',{allocation_id:allocation.id,reason:'Noch einmal'},payment),refused('ALLOCATION_REVERSED'));
    payment=await allocate(payment,await receivable(second));assert.equal((await record('invoices',second.id)).payment_status,'paid');
    const uses=(await page('payments/'+payment.id)).summary.paymentUses;assert.equal(uses.free,'0.00');assert.deepEqual(uses.allocations.map((item:any)=>!!item.reversed_reason),[true,false]);
    // The booked allocation itself is never changed.
    assert.equal((await query('SELECT amount FROM payment_allocations WHERE id=$1',[allocation.id]))[0].amount,'119.00');
    await assert.rejects(()=>query("UPDATE payment_allocation_reversals SET reason='x' WHERE allocation_id=$1",[allocation.id]));
    let back=await pay(customer,'119',{direction:'outgoing'});const offered=(await page('payments/'+back.id)).summary.paymentUses.counterparts;assert.deepEqual(offered.map((item:any)=>item.id),[payment.id]);
    await assert.rejects(()=>call('billing.payment.return',{original_payment_id:payment.id,kind:'refund',reason:'Falsch gewählt'},back),refused('PAYMENT_RETURN_USED'));
    back=await call('billing.payment.return',{original_payment_id:payment.id,kind:'returned',reason:'Konto nicht gedeckt'},back);assert.equal(back.status,'allocated');
    assert.equal((await receivable(second)).open_amount,'119.00');assert.equal((await record('invoices',second.id)).payment_status,'open');assert.equal((await record('payments',payment.id)).status,'allocated');
    await assert.rejects(async()=>allocate(await record('payments',payment.id),await receivable(second)),(error:any)=>/PAYMENT|ALLOCATION/.test(error.code));
  });

  await test('Finance: a repaid surplus settles both payments and leaves the invoice paid',async()=>{
    const customer=await newCustomer(),invoice=await issue(await draft('normal',customer,'100'));let payment=await allocate(await pay(customer,'150'),await receivable(invoice));
    assert.equal(payment.status,'partially_allocated');const other=await pay(await newCustomer(),'31',{direction:'outgoing'});
    await assert.rejects(()=>call('billing.payment.return',{original_payment_id:payment.id,kind:'refund',reason:'Fremde Zahlung'},other),refused('PAYMENT_RETURN_SCOPE'));
    const back=await call('billing.payment.return',{original_payment_id:payment.id,kind:'refund',reason:'Zu viel überwiesen'},await pay(customer,'31',{direction:'outgoing'}));
    assert.equal(back.status,'allocated');assert.equal((await record('payments',payment.id)).status,'allocated');assert.equal((await record('invoices',invoice.id)).payment_status,'paid');
    const report=await withTenant(ctx,db=>reportDetails(db,ctx,new URL('https://test.invalid/reports')));assert(report);
  });

  await test('Finance: a payment that a final invoice already counts stays allocated until that invoice is corrected',async()=>{
    const customer=await newCustomer(),order=await orderFor(customer,'1000'),advance=await issue(await draft('advance',customer,'200',{order_id:order.id})),payment=await allocate(await pay(customer,'238'),await receivable(advance));
    const final=await issue(await draft('final',customer,'1000',{order_id:order.id})),allocation=(await query('SELECT id FROM payment_allocations WHERE payment_id=$1',[payment.id]))[0];
    await assert.rejects(()=>call('billing.payment.allocation.reverse',{allocation_id:allocation.id,reason:'Zu spät bemerkt'},payment),refused('PAYMENT_TRANSFERRED'));
    await cancelInvoice(final);await call('billing.payment.allocation.reverse',{allocation_id:allocation.id,reason:'Jetzt möglich'},await record('payments',payment.id));assert.equal((await receivable(advance)).open_amount,'238.00');
  });

  await test('Finance: an invoice is corrected once, and a correction is never corrected',async()=>{
    const customer=await newCustomer(),invoice=await issue(await draft('normal',customer,'100')),correct=async(target:any)=>call('billing.invoice.correct',{reason:'Synthetische Stornierung',confirmed:true},await record('invoices',target.id));
    const first=await correct(invoice);await assert.rejects(()=>correct(invoice),refused('CREDIT_DRAFT_EXISTS'));
    assert.equal((await page('invoices/'+invoice.id)).summary.correction.draft_id,first.id);
    const credit=await issue(first);await assert.rejects(()=>correct(credit),refused('CREDIT_ORIGINAL'));await assert.rejects(()=>correct(invoice),refused('CREDIT_COMPLETE'));
    assert.equal((await page('invoices/'+invoice.id)).summary.correction.complete,true);
  });

  await test('Finance: a refused quote keeps its reason, and a cancelled order takes back what lies ahead',async()=>{
    const customer=await newCustomer();let quote=await call('sales.quote.create',{title:'Absage',customer_id:customer.id,currency:'EUR',valid_until:day(30),lines:[line('500')]});
    for(const step of ['review','approve','publish'])quote=await call('sales.quote.'+step,{},quote);
    quote=await call('sales.quote.reject',{reason:'Andere Firma beauftragt'},quote);assert.deepEqual([quote.status,quote.decision_reason],['rejected','Andere Firma beauftragt']);
    await assert.rejects(()=>call('sales.quote.accept',{person_name:'Auftraggeber',statement:'Doch angenommen.',channel:'written'},quote));
    const order=await orderFor(customer,'1000'),worker=await add('employees',{name:'Synthetische Monteurperson',status:'active',active:true});
    const visit=await add('dispatch_assignments',{order_id:order.id,employee_id:worker.id,title:'Montage',starts_at:new Date(Date.now()+86400000),ends_at:new Date(Date.now()+90000000),status:'confirmed'});
    const past=await add('dispatch_assignments',{order_id:order.id,employee_id:worker.id,title:'Aufmaß',starts_at:new Date(Date.now()-90000000),ends_at:new Date(Date.now()-86400000),status:'confirmed'});
    const task=await add('work_packages',{order_id:order.id,name:'Zuschnitt',status:'open'}),invoice=await issue(await draft('normal',customer,'100',{order_id:order.id}));
    const supplier=await call('purchasing.supplier.create',{name:'Lieferant '+randomUUID().slice(0,6)}),purchase=await add('purchase_orders',{title:'Material',number:'BE-'+randomUUID().slice(0,6),supplier_id:supplier.id,order_id:order.id,currency:'EUR',status:'sent'});
    const cancel=async(values:Record<string,unknown>={})=>call('sales.order.cancel',{reason:'Bauvorhaben abgesagt',confirmed:true,...values},await record('orders',order.id));
    await assert.rejects(()=>cancel(),refused('ORDER_CANCEL_INVOICES',new RegExp(invoice.number)));await cancelInvoice(invoice);
    await assert.rejects(()=>cancel(),refused('ORDER_CANCEL_PURCHASES',new RegExp(purchase.number)));
    assert.equal((await page('orders/'+order.id)).summary.orderCancel.appointments,1);
    const cancelled=await cancel({purchases_settled:true});assert.deepEqual([cancelled.status,cancelled.cancellation_reason],['cancelled','Bauvorhaben abgesagt']);
    assert.equal((await record('dispatch_assignments',visit.id)).status,'cancelled');assert.equal((await record('dispatch_assignments',past.id)).status,'confirmed');assert.equal((await record('work_packages',task.id)).status,'cancelled');
    assert.equal((await query("SELECT count(*)::int n FROM outbox_events WHERE aggregate_id=$1 AND event_type LIKE 'workforce.dispatch.cancelled%'",[visit.id]))[0].n,1);
    await assert.rejects(()=>cancel({purchases_settled:true}),refused('ORDER_STATE'));
  });

  await test('Finance: a reminder is not sent once its invoice is paid',async()=>{
    const customer=await newCustomer(),invoice=await issue(await draft('normal',customer,'100')),item=await receivable(invoice),source=await original();
    const matter=await add('dunning_cases',{receivable_id:item.id,status:'open'});await add('dunning_events',{case_id:matter.id,document_id:source.id,stage:1,snapshot:{},content_hash:'h'+randomUUID(),status:'confirmed'});
    const version=(await query('SELECT id FROM document_versions WHERE document_id=$1',[source.id]))[0],files=[{document_version_id:version.id,entity_type:'dunning',entity_id:matter.id}];
    await allocate(await pay(customer,'119'),item);
    await assert.rejects(()=>withTenant(ctx,db=>mailAudienceIn(db,ctx,files)),refused('REMINDER_SETTLED',new RegExp(invoice.number)));
  });

  await test('Finance: accepted change orders reach the invoice proposal and count once in the report',async()=>{
    const customer=await newCustomer();let order=await call('sales.order.create',{title:'Direktauftrag',customer_id:customer.id,currency:'EUR',lines:[line('1000')]});
    const change=(amount:string)=>call('sales.change.create',{title:'Nachtrag '+amount,order_id:order.id,reason:'Mehrleistung',lines:[line(amount)]}),accept=async(record:any)=>call('sales.change.accept',{person_name:'Auftraggeber',statement:'Mit dem Nachtrag einverstanden',channel:'written'},record);
    const early=await change('200');await assert.rejects(()=>accept(early),refused('CHANGE_ORDER_DRAFT'));
    await call('sales.order.confirm',{person_name:'Auftraggeber',statement:'Bestätigt den Auftrag',channel:'written'},await record('orders',order.id));await accept(early);
    const proposal=(await page('invoices','source=order&order_id='+order.id)).summary.orderSource;
    assert.deepEqual(proposal.lines.map((item:any)=>[item.position,Number(item.unit_price)]),[[1,1000],[2,200]]);assert(!('cost_unit' in proposal.lines[1]));
    assert.deepEqual(proposal.changes.map((item:any)=>[item.number,item.line_count]),[[early.number,1]]);
    // What was already billed for the order is named, so nobody bills it twice; a full cancellation frees it again.
    const billed=async()=>(await page('invoices','source=order&order_id='+order.id)).summary.orderSource.billed.map((item:any)=>[item.kind,item.status]);
    assert.deepEqual(await billed(),[]);const first=await draft('normal',customer,'1000',{order_id:order.id});assert.deepEqual(await billed(),[['normal','draft']]);
    const issued=await issue(first);assert.equal((await billed()).length,1);
    await cancelInvoice(issued);assert.deepEqual(await billed(),[]);
    const confirmed=async(id:string)=>(await withTenant(ctx,db=>reportDetails(db,ctx,new URL('https://test.invalid/reports')))).order_costs.find((row:any)=>row.id===id)?.ordered_net;
    assert.equal(Number(await confirmed(order.id)),1200);
    // Data from before this rule: the change was accepted first and is already part of the confirmed budget.
    const old=await add('orders',{title:'Altbestand',customer_id:customer.id,currency:'EUR',budget_net:'1200',status:'confirmed'}),at=(minutes:number)=>new Date(Date.now()-minutes*60_000);
    await add('change_orders',{title:'Altnachtrag',order_id:old.id,currency:'EUR',amount_net:'200',accepted_at:at(20),status:'accepted'});
    await add('order_confirmations',{order_id:old.id,content_hash:'h'+randomUUID(),snapshot:{order:{budget_net:'1200.00'}},created_at:at(10),status:'confirmed'});
    assert.equal(Number(await confirmed(old.id)),1200);
    order=await record('orders',order.id);const late=await change('50');await withTenant(ctx,db=>db.query("UPDATE orders SET status='completed' WHERE id=$1",[order.id]));await assert.rejects(()=>accept(late),refused('CHANGE_ORDER_CLOSED'));
  });

  await test('Finance: DATEV refuses unusable records before binding them and releases a failed batch',async()=>{
    const customer=await newCustomer(),payment=await pay(customer,'75',{currency:'USD',booking_date:'2025-05-10'}),range={starts_on:'2025-05-01',ends_on:'2025-05-31'};
    const refusedBatch=await call('finance.datev.create',{name:'Mai',...range});await assert.rejects(()=>call('finance.datev.prepare',{},refusedBatch),refused('DATEV_CURRENCY',new RegExp(payment.number)));
    assert.equal((await query('SELECT id FROM datev_export_items WHERE batch_id=$1',[refusedBatch.id])).length,0);
    await call('billing.payment.update',{currency:'EUR'},payment);
    let batch=await call('finance.datev.prepare',{},refusedBatch);assert.equal(batch.status,'generating');
    await assert.rejects(async()=>call('billing.payment.update',{amount:'80'},await record('payments',payment.id)),refused('PAYMENT_FROZEN',/DATEV/));
    await assert.rejects(()=>call('finance.datev.cancel',{reason:'Fehlgeschlagen'},batch),refused('DATEV_CANCEL_RUNNING'));
    await withTenant(ctx,db=>db.query("UPDATE job_runs SET status='failed' WHERE job_type='datev.export' AND payload->>'batchId'=$1",[batch.id]));
    batch=await call('finance.datev.cancel',{reason:'Paket konnte nicht erzeugt werden'},batch);assert.equal(batch.status,'cancelled');
    const next=await call('finance.datev.prepare',{},await call('finance.datev.create',{name:'Mai neu',...range}));assert.equal(next.status,'generating');
  });

  await test('Finance: an unreadable bank statement returns to draft with its reason and a checked duplicate is booked',async()=>{
    const account=await add('bank_account_versions',{name:'Konto',iban:'DE89370400440532013000',holder:'Testbetrieb',verified_by:ctx.actorId,verified_at:new Date(),valid_from:'2025-01-01',status:'verified'}),doc=await original('text/csv');
    let batch=await call('finance.bank.import.create',{name:'Auszug',document_id:doc.id,bank_account_id:account.id});batch=await call('finance.bank.import.stage',{mapping:{amount:'Euro'}},batch);
    await withTenant(ctx,db=>db.query("UPDATE documents SET status='quarantine' WHERE id=$1",[doc.id]));
    const job=(await query("SELECT id FROM job_runs WHERE job_type='bank.statement.stage' AND payload->>'batchId'=$1",[batch.id]))[0];await processPending(ctx,1,job.id);
    batch=await record('bank_statement_imports',batch.id);assert.equal(batch.status,'draft');assert.match(batch.notes,/nicht freigegeben/);assert.match(batch.validation_report.error,/nicht freigegeben/);
    const customer=await newCustomer(),transaction=(duplicate:boolean)=>add('bank_transactions',{import_id:batch.id,bank_account_id:account.id,booking_date:today,amount:'25',currency:'EUR',reference:'Gleiche Zahlung',external_id:'REF-1',fingerprint:'f'+randomUUID(),duplicate_review:duplicate,status:'needs_review'});
    const first=await transaction(false),second=await transaction(true),decision={party_id:customer.id,target_kind:'unallocated',reason:'Geprüfte Bankbuchung'};
    await call('finance.bank.transaction.confirm',decision,first);
    await assert.rejects(()=>call('finance.bank.transaction.confirm',decision,second),refused('BANK_DUPLICATE_REVIEW'));
    assert.equal((await call('finance.bank.transaction.confirm',{...decision,duplicate_confirmed:true},second)).status,'confirmed');
    assert.equal((await query('SELECT id FROM payments WHERE party_id=$1',[customer.id])).length,2);
  });

  await test('Finance: an abandoned bank statement can be read again, a running one cannot',async()=>{
    const account=await add('bank_account_versions',{name:'Konto',iban:'DE89370400440532013000',holder:'Testbetrieb',verified_by:ctx.actorId,verified_at:new Date(),valid_from:'2025-01-01',status:'verified'}),doc=await original('text/csv');
    let batch=await call('finance.bank.import.create',{name:'Alter Auszug',document_id:doc.id,bank_account_id:account.id});await assert.rejects(()=>call('finance.bank.import.restart',{},batch),refused('BANK_IMPORT_STATE'));
    batch=await call('finance.bank.import.stage',{},batch);await assert.rejects(()=>call('finance.bank.import.restart',{},batch),refused('BANK_IMPORT_RUNNING'));
    await withTenant(ctx,db=>db.query("UPDATE job_runs SET status='failed' WHERE job_type='bank.statement.stage' AND payload->>'batchId'=$1",[batch.id]));
    batch=await call('finance.bank.import.restart',{},batch);assert.equal(batch.status,'processing');
    assert.equal((await query("SELECT id FROM job_runs WHERE job_type='bank.statement.stage' AND payload->>'batchId'=$1 AND status='pending'",[batch.id])).length,1);
  });

  await test('Finance: a dispute never lifts a manual dunning block and a closed case can be reopened as a new one',async()=>{
    const customer=await newCustomer(),invoice=await issue(await draft('normal',customer,'100')),item=await receivable(invoice),input={receivable_id:item.id,next_due_date:day(14),reason:'Offene Rechnung'};
    let dunning=await call('finance.dunning.case.create',input);await assert.rejects(()=>call('finance.dunning.case.create',input),refused('DUNNING_EXISTS'));
    const dispute=async(disputed:boolean)=>{await call('finance.receivable.dispute',{disputed,reason:'Interner Einwand'},await receivable(invoice));dunning=await record('dunning_cases',dunning.id);};
    await dispute(true);assert.deepEqual([dunning.blocked,dunning.reason],[true,'Offene Rechnung']);await dispute(false);assert.equal(dunning.blocked,false);
    dunning=await call('finance.dunning.case.block',{blocked:true,reason:'Stundung vereinbart'},dunning);await dispute(false);assert.deepEqual([dunning.status,dunning.blocked,dunning.reason],['blocked',true,'Offene Rechnung']);
    await assert.rejects(()=>call('finance.dunning.case.update',{next_due_date:day(20)},dunning),refused('DUNNING_STATE'));
    dunning=await call('finance.dunning.case.block',{blocked:false,reason:'Stundung beendet'},dunning);
    const other=await receivable(await issue(await draft('normal',customer,'50')));
    await assert.rejects(()=>call('finance.dunning.case.update',{receivable_id:other.id},dunning),refused('DUNNING_RECEIVABLE'));
    await assert.rejects(()=>call('finance.dunning.case.update',{fee:'5'},dunning),refused('DUNNING_FEE_RULE'));
    dunning=await call('finance.dunning.case.update',{next_due_date:day(20),reason:''},dunning);assert.equal(dunning.reason,null);
    // A letter sets a deadline; the next one waits for it.
    await query("UPDATE receivables SET due_date=$1 WHERE id=$2 RETURNING id",[day(-20),item.id]);
    dunning=await call('finance.dunning.case.advance',{},dunning);await query("UPDATE dunning_cases SET status='ready' WHERE id=$1 RETURNING id",[dunning.id]);
    await assert.rejects(()=>call('finance.dunning.case.advance',{next_due_date:day(30)},dunning),refused('DUNNING_RUNNING'));
    await query("UPDATE dunning_events SET snapshot=jsonb_set(snapshot,'{next_due_date}',to_jsonb($1::text)) WHERE case_id=$2 RETURNING id",[day(-1),dunning.id]);
    dunning=await call('finance.dunning.case.advance',{next_due_date:day(10)},dunning);assert.deepEqual([dunning.stage,dunning.snapshot.next_due_date],[2,day(10)]);
    await query("UPDATE dunning_cases SET status='ready' WHERE id=$1 RETURNING id",[dunning.id]);
    dunning=await call('finance.dunning.case.close',{reason:'Kunde zahlt morgen'},dunning);assert.deepEqual([dunning.reason,dunning.notes],[null,'Kunde zahlt morgen']);assert.equal((await call('finance.dunning.case.create',input)).status,'draft');
  });

  await test('Finance: supplier totals must match stored lines and credits give invoiced quantities back',async()=>{
    const supplier=await call('purchasing.supplier.create',{name:'Lieferant '+randomUUID().slice(0,6),party_type:'organization'}),doc=await original(),product=await add('products',{name:'Platte',status:'active'});
    const order=await add('purchase_orders',{title:'Bestellung',supplier_id:supplier.id,currency:'EUR',status:'approved'}),item=(quantity:string,price:string)=>line(price,{quantity,product_id:product.id});
    await add('purchase_order_lines',{parent_id:order.id,position:1,description:'Platte',quantity:'10',unit:'piece',unit_price:'10',tax_rate:'19',discount_percent:'0',net_amount:'100',line_type:'item',optional:false,selected:true,product_id:product.id});
    const stock=await add('stock_items',{name:'Platte',product_id:product.id,quantity:'10',unit:'piece',status:'available'});await add('goods_receipts',{purchase_order_id:order.id,stock_item_id:stock.id,product_id:product.id,quantity:'10',unit:'piece',receipt_date:today,status:'confirmed'});
    const document=(kind:string,number:string,net:string,tax:string,gross:string,lines:unknown[])=>call('purchasing.invoice.create',{title:number,supplier_id:supplier.id,supplier_number:number,kind,currency:'EUR',invoice_date:today,document_id:doc.id,purchase_order_id:order.id,net_total:net,tax_total:tax,gross_total:gross,lines});
    let invoice=await document('invoice','L-1','100','19','119',[item('10','10')]);
    await assert.rejects(()=>call('purchasing.invoice.update',{net_total:'200',tax_total:'38',gross_total:'238'},invoice),refused('INVOICE_LINES_SUMS'));
    invoice=await call('purchasing.invoice.approve',{},await call('purchasing.invoice.update',{notes:'Geprüft'},invoice));
    await assert.rejects(async()=>call('purchasing.invoice.approve',{},await document('credit','G-0','-120','-22.8','-142.8',[item('12','-10')])),refused('THREE_WAY_MATCH'));
    const credit=await call('purchasing.invoice.approve',{},await document('credit','G-1','-40','-7.6','-47.6',[item('4','-10')]));assert.equal(credit.validation_report.quantityMatch,true);
    // A price reduction does not make the quantity billable again.
    await call('purchasing.invoice.approve',{review_exception:'Preisnachlass wegen Kratzern, Menge bleibt abgerechnet.'},await document('credit','G-2','-6','-1.14','-7.14',[item('6','-1')]));
    await assert.rejects(async()=>call('purchasing.invoice.approve',{},await document('invoice','L-2','50','9.5','59.5',[item('5','10')])),refused('THREE_WAY_MATCH'));
    assert.equal((await call('purchasing.invoice.approve',{},await document('invoice','L-3','40','7.6','47.6',[item('4','10')]))).validation_report.quantityMatch,true);
  });

  await test('Finance: an issued invoice leads to its payment, and open items are recognisable in every picker',async()=>{
    const customer=await newCustomer(),other=await newCustomer(),invoice=await issue(await draft('normal',customer,'100')),foreign=await issue(await draft('normal',other,'50')),item=await receivable(invoice);
    const detail=await page('invoices/'+invoice.id);assert.deepEqual(detail.summary.openItem,{kind:'receivable',id:item.id,open_amount:'119.00',currency:'EUR'});
    const issued=await record('invoices',invoice.id);assert(detail.lookups['finance-rules'].some((row:any)=>row.id===issued.rule_version_id&&row.name==='Format'));
    const start=(await page('payments','create=1&receivable_id='+item.id)).summary.createInitialValues;
    assert.deepEqual(start,{party_id:customer.id,direction:'incoming',amount:'119.00',currency:'EUR',reference:issued.number});
    // Only the open item decides: free text in the address proposes nothing.
    assert.equal((await page('payments','create=1&amount=5&reference=x')).summary.createInitialValues,undefined);
    assert.equal((await page('payments','create=1&receivable_id='+randomUUID())).summary.createInitialValues,undefined);
    const choices=await referenceSearch(ctx,'receivables',{parentId:customer.id}) as any[];
    assert.deepEqual(choices.map(row=>row.name),[`${issued.number} · ${customer.name} · offen 119,00 €`]);
    assert.deepEqual((await referenceSearch(ctx,'receivables',{q:other.name}) as any[]).map(row=>row.id),[(await receivable(foreign)).id]);
    await referenceSearch(ctx,'payables',{});await referenceSearch(ctx,'planning-projects',{});
    const payment=await call('billing.payment.create',{...start,booking_date:today});
    await call('billing.payment.allocate',{target_kind:'receivable',target_id:item.id},payment);
    assert.equal((await page('invoices/'+invoice.id)).summary.openItem,undefined);
    await assert.rejects(async()=>call('billing.payment.allocate',{target_kind:'receivable',target_id:(await receivable(foreign)).id},await record('payments',payment.id)));
    // The audit names what happened, to which record and by whom; the export keeps the recorded identifiers.
    const entry=(await page('audit')).records.find((row:any)=>row.aggregate_id===payment.id&&row.action==='billing.payment.allocate');
    assert.equal(entry.action_name,'Zahlung zuordnen');assert.match(entry.record_name,/^Zahlung · /);assert.equal(entry.actor_name,'Synthetische Finanzprüfung');assert.equal(entry.record_href,'/payments/'+payment.id);
    const searched=(await page('audit','q=zahlung zuordnen')).records;assert(searched.length&&searched.every((row:any)=>row.action==='billing.payment.allocate'));
    const exported=(await exportTable(ctx,'audit',new URL('https://test.invalid/?q=billing.payment.allocate'))).records.find((row:any)=>row.aggregate_id===payment.id)!;
    assert.equal(exported.action_name,'Zahlung zuordnen');assert.equal(exported.actor_name,'Synthetische Finanzprüfung');
  });

  await test('Finance: status=active lists exactly what the dashboard counts',async()=>{
    const metrics=(await page('')).summary,active=async(slug:string)=>(await page(slug,'status=active')).records.length;
    const count=async(table:string,slug:keyof typeof activeStatusGroups)=>{const group=activeStatusGroups[slug] as any;return (await query('SELECT status FROM '+table)).filter((row:any)=>group.only?group.only.includes(row.status):!group.except.includes(row.status)).length;};
    const nested=metrics.metrics??metrics;assert.equal(await active('orders'),Number(nested.activeOrders));assert.equal(await active('quotes'),Number(nested.openQuotes));
    assert(Number(nested.activeOrders)>0);assert.equal(await active('invoices'),await count('invoices','invoices'));assert.equal(await active('purchase-orders'),await count('purchase_orders','purchase-orders'));
  });

  await test('Finance: wrong target figures of a system change can be corrected while the posting lock stays',async()=>{
    const proof=(await original()) as any,version=(await query('SELECT id FROM document_versions WHERE document_id=$1',[proof.id]))[0];
    let cut=await call('migration.cutover.create',{name:'Wechsel',source_system:'csv'});const fence=(customers:number)=>({source_fence_kind:'write_stop',source_fence_statement:'Im bisherigen System wird nichts mehr eingegeben.',evidence_document_version_id:version.id,source_totals:{counts:{customers,suppliers:0,products:0,orders:0,invoices:0,payments:0,employees:0,historical_documents:0},currencies:{}}});
    cut=await call('migration.cutover.fence',fence(7),cut);const locked=async()=>(await record('legal_entities',ctx.legalEntityId)).recovery_locked;assert.equal(await locked(),true);
    let batch=await add('import_batches',{name:'Bestand',source_system:'csv',status:'committed',created_at:new Date(Date.now()+60000)});
    cut=await call('migration.cutover.attach',{batch_ids:[batch.id],is_final_delta:true},cut);cut=await call('migration.cutover.reconcile',{},cut);assert.equal(cut.reconciliation.matches,false);
    cut=await call('migration.cutover.detach',{batch_id:batch.id},cut);assert.equal((await record('import_batches',batch.id)).cutover_id,null);
    cut=await call('migration.cutover.reopen',{reason:'Anzahl der Kunden war falsch'},cut);assert.equal(cut.status,'draft');assert.equal(await locked(),true);
    cut=await call('migration.cutover.fence',fence(0),cut);cut=await call('migration.cutover.attach',{batch_ids:[batch.id],is_final_delta:false},cut);batch=await record('import_batches',batch.id);assert.equal(batch.cutover_id,cut.id);
    await withTenant(ctx,db=>db.query('UPDATE legal_entities SET recovery_locked=false WHERE id=$1',[ctx.legalEntityId]));
  });
}
