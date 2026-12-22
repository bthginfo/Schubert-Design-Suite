import {describe,expect,it} from 'vitest';
import {noteParts} from './note-links';
const a='56c72f91-b343-4bbd-b509-9acc10789a2f',b='4f25624f-8006-4d9c-9c3a-81a5226d9d84';
describe('source addresses inside notes',()=>{
 it('turns the address of a plan and an inquiry into a named link',()=>{
  expect(noteParts(`Quelle: Planung Bad, Revision 3\n/studio/${a}?variant=${b}\nBitte prüfen`)).toEqual([{text:'Quelle: Planung Bad, Revision 3\n'},{text:'Planung öffnen',href:`/studio/${a}?variant=${b}`},{text:'\nBitte prüfen'}]);
  expect(noteParts(`[Fortsetzung in der ursprünglichen Anfrage: /inquiries/${a}]`)[1]).toEqual({text:'Anfrage öffnen',href:`/inquiries/${a}`});
 });
 it('never links foreign addresses or other pages',()=>{
  for(const text of [`https://example.com/studio/${a}`,`//example.com/studio/${a}`,`/api/v1/files/${a}`,`/studio/${a}/../../login`,'javascript:alert(1)','',null])expect(noteParts(text).some(part=>part.href)).toBe(false);
 });
});
