import {describe,expect,it} from 'vitest';
import {activeStatusGroups,activeStatusSql,isActiveStatus,modules} from '@schubert/contracts';
import {assertDatevRecord,datevDocumentDay} from '@schubert/documents';
import {parseBankStatement} from '../packages/application/src/bank-import.js';
import {berlinDay} from '../packages/application/src/business-day.js';
import {filteredWhere} from '../packages/application/src/read-filters.js';

const mapping={booking_date:'Tag',amount:'Euro',currency:'WKZ',reference:'Zweck'};
const camt=(statementId:string|null,entry:string)=>Buffer.from(`<Document><BkToCstmrStmt><Stmt>${statementId?`<Id>${statementId}</Id>`:''}<Ntry><Amt Ccy="EUR">120.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-10-17</Dt></BookgDt>${entry}</Ntry></Stmt></BkToCstmrStmt></Document>`);
const external=(statementId:string|null,entry:string)=>parseBankStatement(camt(statementId,entry),'application/xml')[0].external_id;

describe('bank statements',()=>{
  it('reads two-digit years and Windows-1252 umlauts of German bank files',()=>{
    const csv=Buffer.concat([Buffer.from('Tag;Euro;WKZ;Zweck\r\n17.10.26;12,50;EUR;Gr'),Buffer.from([0xfc]),Buffer.from('n\r\n')]);
    expect(parseBankStatement(csv,'text/csv',mapping)[0]).toMatchObject({booking_date:'2026-10-17',reference:'Grün'});
    expect(parseBankStatement(Buffer.from('Tag;Euro;WKZ;Zweck\r\n17.10.2026;12,50;EUR;Grün\r\n'),'text/csv',mapping)[0].reference).toBe('Grün');
  });
  it('does not take a restarting entry number for the same booking of another statement',()=>{
    expect(external('A','<NtryRef>1</NtryRef>')).not.toBe(external('B','<NtryRef>1</NtryRef>'));
    expect(external('A','<NtryRef>1</NtryRef>')).toBe(external('A','<NtryRef>1</NtryRef>'));
    expect(external(null,'<NtryRef>1</NtryRef>')||null).toBeNull();
    expect(external('A','<AcctSvcrRef>BANK-9</AcctSvcrRef>')).toBe(external('B','<AcctSvcrRef>BANK-9</AcctSvcrRef>'));
  });
});

describe('business day',()=>{
  it('uses the Berlin calendar day around midnight',()=>{
    expect(berlinDay('2026-12-31T23:30:00Z')).toBe('2027-01-01');
    expect(berlinDay('2026-06-30T22:30:00Z')).toBe('2026-07-01');
    expect(datevDocumentDay('2026-12-31T23:30:00Z')).toBe('2027-01-01');
    expect(datevDocumentDay('2026-12-31')).toBe('2026-12-31');
  });
  it('checks a DATEV record before a batch binds it and names the document',()=>{
    const record={number:'RE-1',date:'2026-10-17',currency:'EUR',accounts:{account:'10000',counter_account:'8400',tax_key:'3'}};
    expect(assertDatevRecord(record,2026)).toMatchObject({number:'RE-1',day:'2026-10-17'});
    expect(()=>assertDatevRecord({...record,currency:'USD'},2026)).toThrow(/Beleg RE-1/);
    expect(()=>assertDatevRecord({...record,number:'RE#1'},2026)).toThrow(/Belegnummer/);
    expect(()=>assertDatevRecord({...record,date:'2026-12-31T23:30:00Z'},2026)).toThrow(/Wirtschaftsjahr/);
  });
});

describe('grouped status "in Arbeit"',()=>{
  const where=(slug:string,status:string)=>{const params:unknown[]=[];return{sql:filteredWhere(modules.find(module=>module.slug===slug)!,new URL('http://test.invalid/?status='+status),params as any[]),params};};
  it('filters every supported list with the shared definition',()=>{
    for(const slug of Object.keys(activeStatusGroups) as (keyof typeof activeStatusGroups)[])expect(where(slug,'active')).toEqual({sql:' AND '+activeStatusSql(slug),params:[]});
    expect(isActiveStatus('orders','confirmed')).toBe(true);expect(isActiveStatus('orders','cancelled')).toBe(false);
    expect(isActiveStatus('invoices','validated')).toBe(true);expect(isActiveStatus('invoices','issued')).toBe(false);
  });
  it('keeps the plain status "active" of other modules',()=>expect(where('customers','active').params).toContain('active'));
});
