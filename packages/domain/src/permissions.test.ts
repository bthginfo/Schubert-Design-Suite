import {expect,it} from 'vitest';
import {memberPermissions,rolePermissions} from './index.js';
it('lets everyone who buys also receive, and the workshop only receive',()=>{
 for(const role of ['Owner','Office','Finance','SuperAdmin'])expect(memberPermissions(role)).toContain('purchasing.receive');
 expect(rolePermissions.Workshop).toContain('purchasing.receive');expect(rolePermissions.Workshop).not.toContain('purchasing');
 for(const role of ['Employee','Planner','Dispatcher','HR','TaxAdvisor','TechAdmin'])expect(memberPermissions(role)).not.toContain('purchasing.receive');
 expect(memberPermissions('Employee',['purchasing'])).toContain('purchasing.receive');expect(memberPermissions('unknown',null)).toEqual([]);
});
