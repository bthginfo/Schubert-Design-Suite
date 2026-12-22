import {describe,expect,it} from 'vitest';
import {parseProductQuery} from '@schubert/contracts';
import {findPublicProducts,occursInPublicProducts,publicNames} from './catalog-public-search.js';
const parse=(q:string)=>parseProductQuery(q,publicNames,occursInPublicProducts),find=(q:string)=>findPublicProducts(parse(q));
describe('search in the built-in portfolio',()=>{
 it('shows the range of a brand on the first page and offers its kinds and series',()=>{
  const {items,refine}=find('Kaldewei');expect(items.length).toBeGreaterThan(200);expect(new Set(items.slice(0,30).map(item=>item.name.split(' · ')[0])).size).toBeGreaterThan(20);
  expect(refine.some(item=>item.kind==='maker')).toBe(false);expect(refine.filter(item=>item.kind==='type').map(item=>item.label)).toEqual(expect.arrayContaining(['Badewanne','Duschwanne','Waschtisch']));expect(refine.some(item=>item.kind==='series'&&item.label==='SUPERPLAN')).toBe(true);
 });
 it('puts the size that was asked for first',()=>{
  for(const [query,width,depth] of [['kaldewei superplan 90x120','1200','900'],['duschwanne 140x90','1400','900'],['geberit waschtisch 60','600',null]] as const){const first=find(query).items[0]!;expect(first.width,query).toBe(width);if(depth)expect(first.depth,query).toBe(depth);}
  const mirror=find('spiegel 80x60').items[0]!;expect([mirror.width,mirror.height].map(Number).sort((a,b)=>a-b)).toEqual([600,800]);
 });
 it('finds the new kinds under everyday words',()=>{for(const [query,shape] of [['Urinal','urinal'],['Wandleuchte','wall_light'],['runder Spiegel','mirror_round'],['Doppelwaschtisch','washbasin_double'],['Stand-WC','wc_floor']] as const)expect(find(query).items[0]?.shape,query).toBe(shape);expect(find('Spiegelschrank').items.every(item=>/spiegelschrank/i.test(item.name+item.notes))).toBe(true);});
 it('corrects typing errors but leaves words alone that occur in a product',()=>{
  for(const [query,wanted] of [['kaldewie','Kaldewei'],['gebertt','Geberit'],['strassaker','Strassacker'],['dornbrcht','Dornbracht'],['idaegroup','Ideagroup']] as const)expect(parse(query).corrected,query).toBe(wanted);
  for(const query of ['urinal','hocker','halbrund','lichtspiegel','ablage','eiche','weiß','schwarz','klein','oval','glas','ecke','handbrause','chrom','matt','gebraucht','freistehend','wandhängend','unterputz','niedrig','groß','breite','massiv'])expect(parse(query).corrected,query).toBeNull();
 });
 it('never offers a refinement that leads nowhere',()=>{const dead:string[]=[];for(const query of ['','kaldewei','geberit','inbani','spiegel','waschtisch 60','cosmic','devon'])for(const item of find(query).refine){const next=find((query+' '+item.add).trim()).items.length;if(next<item.count)dead.push(query+' + '+item.add+': '+next+' < '+item.count);}expect(dead).toEqual([]);});
 it('answers quickly enough for every keystroke',()=>{const from=performance.now();for(let i=0;i<20;i++)find(['spiegel 80','kaldewei','waschtisch 60 cm','wandarmatur'][i%4]!);expect((performance.now()-from)/20).toBeLessThan(60);});
});
