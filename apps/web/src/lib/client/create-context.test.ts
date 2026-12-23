import {describe,it,expect} from 'vitest';
import {moduleBySlug} from '@schubert/contracts';
import {createContext,createHref,entitlementHref} from './create-context.ts';

describe('Editable quote start values',()=>{
  const fields=moduleBySlug('quotes')!.fields;
  const customer='53b239c7-d8d9-4829-903a-b6e6ff67c0fd';
  const lookups={customers:[{id:customer,name:'Müller'}]};
  it('copies server-authorized source text and customer without accepting arbitrary URL text or prices',()=>{
    const params=new URLSearchParams({title:'Fremder Text',notes:'URL-Injektion',currency:'USD',customer_id:customer});
    expect(createContext(fields,lookups,params,{title:'Grabmal Müller',notes:'Originalanfrage\n80 cm breit',customer_id:customer})).toEqual({title:'Grabmal Müller',notes:'Originalanfrage\n80 cm breit',customer_id:customer});
    expect(createContext(fields,lookups,params)).toEqual({customer_id:customer});
    expect(createContext(fields,lookups,params,{customer_id:'9de13f5b-7249-4302-bb76-fb43b9ac67b5'}).customer_id).toBeUndefined();
  });
  it('carries inquiry provenance only into the quote flow and requires valid IDs',()=>{
    const context={customer_id:customer,inquiry_id:customer,title:'untrusted',unit_price:'1'};
    const quote=new URL(createHref('quotes',context),'https://test.invalid');
    expect(quote.searchParams.get('inquiry_id')).toBe(customer);
    expect(quote.searchParams.has('title')).toBe(false);
    expect(new URL(createHref('orders',context),'https://test.invalid').searchParams.has('inquiry_id')).toBe(false);
    expect(new URL(createHref('quotes',{inquiry_id:'not-an-id'}),'https://test.invalid').searchParams.has('inquiry_id')).toBe(false);
  });
  it('opens every follow-up of an order with relations its list can filter by',()=>{
    const context={customer_id:customer,order_id:customer,site_id:customer};
    for(const slug of ['dispatch','work-packages','change-orders','purchase-orders','invoices','deliveries','acceptances','defects','tasks']){
      const target=moduleBySlug(slug)!,params=new URL(createHref(slug,context),'https://test.invalid').searchParams;
      expect(params.get('order_id'),slug).toBe(customer);
      for(const key of params.keys())if(key!=='create')expect(target.fields.some(field=>field.key===key),slug+' '+key).toBe(true);
    }
  });
  it('starts a stock item for a goods receipt empty, in the ordered unit',()=>{
    const fields=moduleBySlug('stock')!.fields,lookups={products:[{id:customer,name:'Test'}]};
    expect(createContext(fields,lookups,new URLSearchParams({product_id:customer,unit:'m2',quantity:'0'}))).toEqual({product_id:customer,unit:'m2',quantity:'0'});
    expect(createContext(fields,lookups,new URLSearchParams({unit:'erfunden',quantity:'5'}))).toEqual({});
  });
  it('opens a missing annual entitlement for the person and year of the leave request',()=>{
    const fields=moduleBySlug('leave-entitlements')!.fields,lookups={employees:[{id:customer,name:'Test'}],team:[{id:customer,name:'Test'}]};
    const params=new URL(entitlementHref(customer,2031,false),'https://test.invalid').searchParams;
    expect(createContext(fields,lookups,params)).toEqual({employee_id:customer,year:'2031',kind:'annual'});
    expect(createContext(fields,lookups,new URLSearchParams({year:'1e9',kind:'adjustment',days:'99'}))).toEqual({});
    expect(entitlementHref(customer,2031,true)).toBe('/leave-entitlements?employee_id='+customer);
  });
});
