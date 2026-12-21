import {describe,it,expect} from 'vitest';
import {modules} from '@schubert/contracts';
import {registeredCommands} from '@schubert/application';
import {allowedActions} from '../packages/application/src/portal.js';
import {dayTotals} from '../packages/application/src/time-review.js';
import {timeBatches} from '../apps/web/src/lib/client/offline-time.ts';

describe('Operations review rules',()=>{
  it('sends long offline periods completely, in order and in requests the server accepts',()=>{
    const commands=Array.from({length:250},(_,i)=>({client_sequence:250-i,sync_status:i%50===0?'confirmed':i%2?'pending':'waiting'}));
    const batches=timeBatches(commands),sent=batches.flat().map(c=>c.client_sequence);
    expect(batches.map(b=>b.length)).toEqual([100,100,45]);expect(sent).toEqual([...sent].sort((a,b)=>a-b));
    expect(timeBatches([{client_sequence:1,sync_status:'conflict'},{client_sequence:2,sync_status:'resolved'}])).toEqual([]);
  });
  it('offers a binding portal acceptance only until the last day of the quote',()=>{
    const quote=(valid_until:string|null)=>({entity_type:'quote',quote_status:'published',revision_id:'v1',current_quote_version:'v1',quote_snapshot:{quote:{valid_until}}}),offered=(until:string|null)=>allowedActions(quote(until),{allow_binding:true},{contract_approved:true},'2026-12-21').includes('quote_acceptance');
    expect([offered('2026-12-22'),offered('2026-12-21'),offered('2026-12-20'),offered(null)]).toEqual([true,true,false,false]);
    expect(allowedActions(quote('2026-12-20'),{allow_binding:true},{contract_approved:true},'2026-12-21')).toContain('change_request');
  });
  it('counts time between two sessions as rest and recorded breaks once',()=>{
    const segment=(kind:string,from:string,to:string)=>({kind,started_at:`2026-12-15T${from}:00Z`,ended_at:`2026-12-15T${to}:00Z`});
    expect(dayTotals([segment('work','11:00','15:00'),segment('work','06:00','08:00'),segment('break','08:00','08:15'),segment('work','08:15','10:00')])).toEqual({workSeconds:7.75*3600,breakSeconds:4500});
    expect(dayTotals([])).toEqual({workSeconds:0,breakSeconds:0});
  });
  it('has a handler or a defined target state behind every offered action',()=>{
    const handlers=new Set(registeredCommands());
    expect(modules.flatMap(m=>m.actions.filter(a=>!a.targetStatus&&!handlers.has(a.name)).map(a=>a.name))).toEqual([]);
  });
});
