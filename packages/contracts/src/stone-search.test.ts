import {describe,expect,it} from 'vitest';
import {stoneSearch,stoneTone} from './stone-search.js';
const stones=[{text:'Nero Impala Gabbro Südafrika',tone:'black'},{text:'Bianco Carrara Marmor Italien',tone:'white'},{text:'Jura gelb Kalkstein Deutschland',tone:'beige'}] as const;
describe('stone search',()=>{
 it('finds names, types, origins and colours in any order',()=>{expect(stoneSearch('impala',stones).hits).toEqual([0]);expect(stoneSearch('italien marmor',stones).hits).toEqual([1]);expect(stoneSearch('schwarz',stones).hits).toEqual([0]);expect(stoneSearch('hell kalk',stones).hits).toEqual([2]);expect(stoneSearch('sudafrika',stones).hits).toEqual([0]);});
 it('forgives a typing error and says so',()=>{expect(stoneSearch('carara',stones)).toEqual({hits:[1],corrected:true});expect(stoneSearch('zzzzz',stones)).toEqual({hits:[],corrected:false});expect(stoneSearch('',stones).hits).toHaveLength(3);});
 it('sorts colours into the tones people name',()=>{expect(stoneTone('#26292a')).toBe('black');expect(stoneTone('#ebeae6')).toBe('white');expect(stoneTone('#d9cbb1')).toBe('beige');expect(stoneTone('#9a9e9c')).toBe('grey');expect(stoneTone('#5d6f5c')).toBe('green');expect(stoneTone('#6f8798')).toBe('blue');expect(stoneTone('#b57f70')).toBe('red');expect(stoneTone('#7d6150')).toBe('red');});
});
