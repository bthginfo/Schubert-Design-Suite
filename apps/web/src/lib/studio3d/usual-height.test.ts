import {describe,expect,it} from 'vitest';
import {usualHeight} from './usual-height.ts';
describe('usual height above the floor',()=>{
 it('hangs basins, urinals and vanity units by their upper edge',()=>{expect(usualHeight('washbasin',160)).toBe(690);expect(usualHeight('washbasin_double',140)).toBe(710);expect(usualHeight('urinal',600)).toBe(550);expect(usualHeight('cabinet',615,{installation:'wandhängend'})).toBe(85);});
 it('keeps standing things on the floor',()=>{expect(usualHeight('wc_floor',400,{installation:'freistehend'})).toBe(0);expect(usualHeight('radiator_panel',2270,{installation:'freistehend'})).toBe(0);expect(usualHeight('faucet',1000)).toBe(0);expect(usualHeight('cabinet',760)).toBe(0);expect(usualHeight('bathtub_oval',580)).toBe(0);});
 it('leaves tall mirrors and radiators below the ceiling',()=>{expect(usualHeight('mirror',800)).toBe(1100);expect(usualHeight('mirror',1800)).toBe(300);expect(usualHeight('radiator',1950)).toBe(150);expect(usualHeight('cabinet',900,{name:'Option · Spiegelschrank mit Beleuchtung'})).toBe(1100);});
});
