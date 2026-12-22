import {describe,expect,it} from 'vitest';
import {commandName,jobNames,recordKindName} from '@schubert/contracts';
import {registeredCommands} from '@schubert/application';
import {readFileSync,readdirSync} from 'node:fs';

describe('readable names for recorded work',()=>{
 it('names every registered command, so the audit never shows a technical name alone',()=>{
  expect(registeredCommands().filter(name=>!commandName(name))).toEqual([]);
 });
 it('names every background job',()=>{
  const folder='packages/application/src/',sources=readdirSync(folder).filter(file=>file.endsWith('.ts')).map(file=>readFileSync(folder+file,'utf8')).join('\n');
  const types=[...new Set([...sources.matchAll(/job_type(?::|===)'([a-z._]+)'/g)].map(match=>match[1]))];
  expect(types.length).toBeGreaterThan(20);expect(types.filter(type=>!jobNames[type])).toEqual([]);
 });
 it('keeps an unknown command unnamed and names the kind of record',()=>{
  expect(commandName('something.unknown')).toBeUndefined();expect(recordKindName('invoices')).toBe('Rechnung');expect(recordKindName('parties')).toBe('Geschäftspartner');expect(recordKindName('nothing')).toBeUndefined();
 });
});
