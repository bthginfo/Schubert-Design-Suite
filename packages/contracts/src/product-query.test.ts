import {describe,expect,it} from 'vitest';
import {editDistance,matchesProduct,parseProductQuery,parseProductSize} from './product-query.js';
const wanne={text:'Kaldewei CONODUO · Badewanne 732',shape:'bathtub_rect',sizesMm:[1700,750,null]},basin={text:'Agape Pear · Wandwaschtisch ACER08950R_',shape:'washbasin',sizesMm:[550,490,180]};
const finds=(query:string,product=wanne)=>matchesProduct(parseProductQuery(query,['Kaldewei','Agape','Duravit','CONODUO']),product);
describe('everyday product search',()=>{
 it('finds words in any order, synonyms and plurals',()=>{expect(finds('wanne kaldewei')).toBe(true);expect(finds('Badewannen')).toBe(true);expect(finds('Waschbecken Agape',basin)).toBe(true);expect(finds('waschbecken')).toBe(false);});
 it('understands sizes with and without unit',()=>{for(const query of['wanne 170','wanne 170 cm','wanne 170x75','wanne 1700 x 750 mm','wanne 1,7 m'])expect(finds(query),query).toBe(true);expect(finds('wanne 180x80')).toBe(false);});
 it('corrects small typing errors and says so',()=>{const query=parseProductQuery('Kaldewie wanne',['Kaldewei']);expect(query.corrected).toBe('Kaldewei wanne');expect(matchesProduct(query,wanne)).toBe(true);expect(parseProductQuery('kaldewei',['Kaldewei']).corrected).toBeNull();});
 it('keeps article numbers literal',()=>{expect(finds('acer08950r',basin)).toBe(true);expect(finds('acer0797',basin)).toBe(false);});
 it('limits the distance',()=>{expect(editDistance('wanne','wnane')).toBe(1);expect(editDistance('wc','waschtisch')).toBeGreaterThan(2);});
});
describe('pasted sizes',()=>{
 it('reads chains and named axes',()=>{
  expect(parseProductSize('1.800 x 850 x 530 mm')).toEqual({width:'1800',depth:'850',height:'530'});expect(parseProductSize('Maße: 180 x 85 x 53 cm')).toEqual({width:'1800',depth:'850',height:'530'});
  expect(parseProductSize('60,5x46 cm')).toEqual({width:'605',depth:'460',height:null});expect(parseProductSize('Breite: 60 cm, Tiefe 46 cm, Höhe 15 cm')).toEqual({width:'600',depth:'460',height:'150'});
  expect(parseProductSize('B 600 mm H 150 mm T 460 mm')).toEqual({width:'600',depth:'460',height:'150'});expect(parseProductSize('Artikel 233560')).toBeNull();
 });
 it('finds ceiling lights and grave lanterns under their everyday words',()=>{expect(parseProductQuery('Deckenleuchte',[]).terms.flatMap(term=>term.shapes)).toEqual(['ceiling_light']);expect(parseProductQuery('Lampe',[]).terms.flatMap(term=>term.shapes)).toContain('lantern');expect(parseProductQuery('Grablaterne',[]).terms.flatMap(term=>term.shapes)).toEqual(['lantern']);});
});
