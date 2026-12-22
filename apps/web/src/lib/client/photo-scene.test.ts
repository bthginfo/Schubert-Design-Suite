import {describe,expect,it} from 'vitest';
import {photoRequestSchema,plainPhoto,type DesignSnapshot} from '@schubert/contracts';
import {photoScene} from './photo-scene.ts';

const stone='11111111-1111-4111-8111-111111111111';
const snapshot={kind:'memorial',elements:[
 {id:'a',kind:'stone_piece',label:'Grabstein Familie Mustermann',purpose:'memorial',phase:'new',materialId:stone},
 {id:'b',kind:'inscription',label:'Inschrift',text:'Erika Mustermann 1940',phase:'new'},
 {id:'c',kind:'catalog_object',label:'Laterne Mustermann',displayShape:'lantern',phase:'new'},
 {id:'d',kind:'stone_piece',label:'Alt',purpose:'base',phase:'demolition'},
]} as unknown as DesignSnapshot;
describe('photo request',()=>{
 it('describes the plan without names or inscriptions',()=>{
  const scene=photoScene(snapshot,{x:.8,y:1.1,z:1.8},[{id:stone,name:'Impala'},{id:'22222222-2222-4222-8222-222222222222',name:'Nicht verwendet'}]);
  expect(scene).toMatchObject({kind:'memorial',widthCm:80,heightCm:110,depthCm:180,stones:['Impala']});
  expect(scene.parts.map(part=>part.what)).toEqual(expect.arrayContaining(['Grabstein','Inschrift']));expect(scene.parts.some(part=>part.what==='Sockel')).toBe(false);
  expect(JSON.stringify(scene)).not.toMatch(/Mustermann|Erika|1940/);
  expect(photoRequestSchema.safeParse({wish:'Warmes Abendlicht',scene,current:plainPhoto(),image:null,requestId:stone}).success).toBe(true);
 });
 it('limits settings to what the studio can photograph',()=>{
  const current={...plainPhoto(),turnDeg:400,closeness:0,brightness:-9};
  expect(photoRequestSchema.shape.current.parse(current)).toMatchObject({turnDeg:75,closeness:.6,brightness:-1});
  expect(photoRequestSchema.shape.current.safeParse({...current,stone:'Marmor'}).success).toBe(false);
 });
});
