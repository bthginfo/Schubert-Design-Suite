import {expect,it} from 'vitest';
import {modules} from '@schubert/contracts';
import {actionDoneText} from '../apps/web/src/lib/client/action-done.ts';

it('confirms every record action by what happened, never by repeating the button',()=>{
 const generic=modules.flatMap(module=>module.actions).filter(action=>actionDoneText(action).startsWith('Erledigt:')).map(action=>action.name);
 expect(generic).toEqual([]);
});
it('names a newly created record and a missing invoice detail',()=>{
 expect(actionDoneText({name:'sales.quote.accept',label:'Annahme dokumentieren'},{number:'AUF-1'})).toBe('Annahme dokumentiert. Auftrag AUF-1 angelegt.');
 expect(actionDoneText({name:'billing.invoice.validate',label:'Entwurf prüfen'},{validation_report:{blocking:['x']}})).toContain('fehlen');
});
