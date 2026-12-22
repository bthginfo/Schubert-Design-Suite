import {describe,expect,it} from 'vitest';
import {lineNet,salesLine} from '../apps/web/src/lib/client/sales-line.ts';

const line=(changes:Record<string,unknown>={})=>({description:'Arbeitsplatte',quantity:'2,4',unit:'piece',unit_price:'489,50',tax_rate:'19',line_type:'item',...changes});
describe('net amount beside a position while it is typed',()=>{
  it('uses German number input and the domain rounding',()=>{
    expect(lineNet(line())).toBe('1174.80');
    expect(lineNet(line({unit_price:'1.489,50',quantity:'1'}))).toBe('1489.50');
    expect(lineNet(line({discount_percent:'10'}))).toBe('1057.32');
  });
  it('shows nothing for an open or invalid entry instead of a wrong zero',()=>{
    expect(lineNet(line({unit_price:''}))).toBeNull();
    expect(lineNet(line({unit_price:'abc'}))).toBeNull();
    expect(lineNet(line({quantity:'2,,4'}))).toBeNull();
  });
  it('prices a deselected option but no heading or text line',()=>{
    expect(lineNet(line({optional:true,selected:false}))).toBe('1174.80');
    for(const line_type of ['heading','text','subtotal'])expect(lineNet(line({line_type}))).toBeNull();
  });
  it('falls back to safe values the server contract accepts',()=>{
    expect(salesLine({description:'x',unit:'unbekannt',line_type:'fremd'})).toMatchObject({unit:'piece',line_type:'item',optional:false,tax_category:null});
  });
});
