import {describe,it,expect} from 'vitest';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {rolePermissions} from '@schubert/domain';
import {everydayGuides,faqs,faqsFor,guides,helpFor,helpMatches,helpSections,helpTopic} from '../apps/web/src/lib/client/help-content.js';
import {tourSteps} from '../apps/web/src/lib/client/onboarding-tour.js';

const source=(dir:string):string=>readdirSync(dir,{withFileTypes:true}).map(entry=>entry.isDirectory()?source(join(dir,entry.name)):/\.(svelte|ts)$/.test(entry.name)&&!/\.test\.ts$|help-content|onboarding-tour/.test(entry.name)?readFileSync(join(dir,entry.name),'utf8'):'').join('\n');
const interfaceText=(source('apps/web/src')+source('packages/contracts/src')).replaceAll('&amp;','&').replaceAll('\u2019','’');
/** Quoted text that is an example or a placeholder, not something on screen. */
const examples=[/^Angebot für Familie/,/^Lies die Maße/,/^TEST$/];
/** "Kunde anlegen" and its siblings are assembled from the record name. */
const onScreen=(label:string)=>interfaceText.includes(label)||label.endsWith(' anlegen')&&interfaceText.includes(label.slice(0,-' anlegen'.length));
const quoted=(text:string)=>[...text.matchAll(/„([^“]+)“/g)].map(match=>match[1]);

describe('Help area',()=>{
 it('only names buttons and pages that exist in the interface',()=>{
  const texts=[...guides.flatMap(g=>[g.intro,...g.steps,g.tip??'']),...faqs.flatMap(f=>[f.q,f.a]),...tourSteps(rolePermissions.SuperAdmin).flatMap(s=>[s.title,s.body,s.hint])];
  const missing=[...new Set(texts.flatMap(quoted))].filter(label=>!examples.some(example=>example.test(label))&&!onScreen(label));
  expect(missing).toEqual([]);
 });
 it('files every guide and question under a known section with unique ids',()=>{
  const known=helpSections.map(section=>section.id);
  for(const entry of [...guides,...faqs])expect(known).toContain(entry.section);
  expect(new Set(guides.map(g=>g.id)).size).toBe(guides.length);
  for(const guide of guides){expect(guide.steps.length).toBeGreaterThanOrEqual(3);expect(guide.steps.length).toBeLessThanOrEqual(5);}
 });
 it.each(Object.entries(rolePermissions).filter(([role])=>role!=='Portal'))('gives %s everyday tasks that the role may use',(role,permissions)=>{
  const start=everydayGuides(role,permissions);
  expect(start.length).toBeGreaterThanOrEqual(2);
  expect(start.length).toBeLessThanOrEqual(4);
  for(const guide of start)expect(helpFor(permissions)).toContain(guide);
  expect(faqsFor(permissions).every(faq=>!faq.permission||permissions.includes(faq.permission)||permissions.includes(faq.permission+'.read'))).toBe(true);
 });
 it('opens the guide for the page a person came from',()=>{
  const admin=rolePermissions.SuperAdmin;
  expect(helpTopic('quotes',null,admin)?.id).toBe('sales');
  expect(helpTopic('settings','numbering',admin)?.id).toBe('numbering');
  expect(helpTopic('settings','integrations',admin)?.id).toBe('ai');
  expect(helpTopic('time',null,rolePermissions.HR)?.id).toBe('time');
  expect(helpTopic('time','review',rolePermissions.HR)?.id).toBe('review');
  expect(helpTopic('invoices',null,rolePermissions.Employee)).toBeUndefined();
  expect(helpTopic(null,null,admin)).toBeUndefined();
 });
 it('finds guides by everyday words in any order and without umlauts',()=>{
  const find=(term:string)=>guides.filter(g=>helpMatches(term,g.title,g.intro,g.words,...g.steps)).map(g=>g.id);
  expect(find('krank')).toContain('leave');
  expect(find('mahnung')).toContain('payments');
  expect(find('schreiben rechnung')).toContain('finance');
  expect(find('masse stein')).toContain('memorial');
  expect(find('maengel')).toContain('handover');
  expect(find('xyzkeinbegriff')).toEqual([]);
 });
});
