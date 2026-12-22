import {expect,it} from 'vitest';
import {modules} from '@schubert/contracts';
import {commandPermission} from '@schubert/application';

/** The interface may ask for more than the general right, because the command itself checks the narrower one. */
const narrower=['billing.invoice.issue','time.approve','finance','planning.release'];
it('offers an action only to people whose right the server accepts',()=>{
 const mismatches=modules.flatMap(module=>module.actions.filter(action=>commandPermission(action.name)!==(action.permission??module.permission)&&!narrower.includes(action.permission??'')).map(action=>`${module.slug}: ${action.name} shows for ${action.permission??module.permission}, server wants ${commandPermission(action.name)}`));
 expect(mismatches).toEqual([]);
});
