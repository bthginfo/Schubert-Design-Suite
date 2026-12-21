import {describe,it,expect} from 'vitest';
import {TIME_BATCH_LIMIT,moduleBySlug,statusNames,timeBatchSchema} from '@schubert/contracts';
import {databaseErrorAnswer,exportValue} from '@schubert/application';
import {DomainError,escapeCsv} from '@schubert/domain';
import {TIME_BATCH_SIZE,timeBatches} from '../apps/web/src/lib/client/offline-time.ts';
import {countBasis} from '../apps/web/src/lib/client/inventory-count.ts';
import {display,label,statuses} from '../apps/web/src/lib/client/api.ts';

describe('Answers to refusals of the database',()=>{
  it('explains overlapping times as a conflict without internal details',()=>{
    const answer=databaseErrorAnswer({code:'23P01',message:'private SQL detail'});
    expect(answer).toMatchObject({status:409,code:'TIME_OVERLAP'});expect(answer!.message).toContain('überschneidet');expect(JSON.stringify(answer)).not.toContain('SQL');
  });
  it('keeps the known answers and leaves everything else to the general failure',()=>{
    expect(databaseErrorAnswer({code:'23505'})).toMatchObject({status:409,code:'DUPLICATE'});expect(databaseErrorAnswer({code:'23503'})).toMatchObject({status:422,code:'REFERENCE'});
    for(const other of [{code:'42P01'},{code:'toString'},new DomainError('FORBIDDEN','Kein Zugriff.',403),new Error('x'),null,undefined])expect(databaseErrorAnswer(other)).toBeNull();
  });
});
describe('Limit of the time batch endpoint',()=>{
  const commands=(count:number)=>({commands:Array.from({length:count},(_,i)=>({command_id:String(i)}))});
  it('accepts a full request and refuses an empty or longer one',()=>{
    expect(timeBatchSchema.safeParse(commands(TIME_BATCH_LIMIT)).success).toBe(true);
    expect([0,TIME_BATCH_LIMIT+1].map(count=>timeBatchSchema.safeParse(commands(count)).success)).toEqual([false,false]);
  });
  it('never lets the browser send more than the endpoint accepts',()=>{
    expect(TIME_BATCH_SIZE).toBe(TIME_BATCH_LIMIT);
    const batches=timeBatches(Array.from({length:TIME_BATCH_LIMIT*2+1},(_,i)=>({client_sequence:i,sync_status:'pending'})));
    expect(batches.map(batch=>timeBatchSchema.safeParse({commands:batch}).success)).toEqual([true,true,true]);
  });
});
describe('Readable export values',()=>{
  it('uses the labels of the screen and leaves amounts and days untouched',()=>{
    const invoices=moduleBySlug('invoices')!,tasks=moduleBySlug('tasks')!;
    expect(exportValue(invoices,'status','partially_paid')).toBe(statusNames.partially_paid);expect(statuses).toBe(statusNames);expect(display('partially_paid','status')).toBe('Teilweise bezahlt');expect(label('due_date')).toBe('Fällig am');
    expect(exportValue(invoices,'kind','normal')).toBe('Rechnung');expect(exportValue(tasks,'priority','normal')).toBe('Normal');expect(exportValue(tasks,'title','family')).toBe('family');
    expect(exportValue(invoices,'gross_total','1234.50')).toBe('1234.50');expect(exportValue(invoices,'due_date','2026-12-21')).toBe('2026-12-21');
    expect(exportValue(tasks,'created_at',new Date('2026-12-21T23:30:00Z'))).toBe('2026-12-22 00:30');expect([exportValue(tasks,'x',true),exportValue(tasks,'x',null)]).toEqual(['Ja','']);
    expect(escapeCsv(exportValue(tasks,'title','=SUMME(A1)'))).toBe('"\'=SUMME(A1)"');
    // Negative amounts stay numbers; anything else that starts like a formula does not.
    expect(escapeCsv('-125.50')).toBe('"-125.50"');for(const text of ['-1+1','-cmd','+49 841','@x'])expect(escapeCsv(text)).toBe(`"'${text}"`);
  });
});
describe('Figures of an inventory count',()=>{
  const line={expected_quantity:'10.000000',current_quantity:'7.000000',counted_quantity:null,resolved_observation_id:null};
  it('compares with the current book stock until something is counted',()=>{
    expect(countBasis(line,[])).toEqual({book:'7.000000',moved:-3,deviation:null,counted:false});
    expect(countBasis({...line,current_quantity:'10'},[])?.moved).toBe(0);
  });
  it('keeps the book stock of the counting moment afterwards',()=>{
    const counted={...line,current_quantity:'2',counted_quantity:'6.5',resolved_observation_id:'o1'};
    expect(countBasis(counted,[{id:'o1',book_quantity:'7'}])).toEqual({book:'7',moved:-3,deviation:-.5,counted:true});
    expect(countBasis(counted,[{id:'o1',book_quantity:null}])).toEqual({book:'10.000000',moved:0,deviation:-3.5,counted:true});
  });
  it('shows nothing for a blind count',()=>{expect(countBasis({counted_quantity:'6'},[])).toBeNull();});
});
