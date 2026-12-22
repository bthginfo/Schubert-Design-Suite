import {existsSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {stoneLooks,UNKNOWN_LOOK_COLOR} from '@schubert/contracts';
import {stoneCatalog} from '../../../../../../packages/application/src/stone-catalog-data.ts';
import library from '../../studio3d/library.json' with {type:'json'};
import {stoneAppearance,UNKNOWN_STONE_HINT} from './stone-appearance.ts';

const catalog=(name:string,family:string,sourceKey='')=>({name:name+' · Katalogreferenz',properties:{family,stoneType:family,sourceKey}});
const brightness=(color:string)=>[1,3,5].reduce((sum,at)=>sum+parseInt(color.slice(at,at+2),16),0)/3;

describe('stone appearance',()=>{
  it('has a profile, a structure map and a preview for every catalogue stone',()=>{
    for(const stone of stoneCatalog){
      const look=stoneLooks[stone.key];expect(look,stone.key).toBeTruthy();expect(library.structures.some(item=>item.id===look!.structure),stone.key).toBe(true);
      const shown=stoneAppearance(catalog(stone.name,stone.family,stone.key));expect(shown.known,stone.key).toBe(true);expect(existsSync('apps/web/static'+shown.path),stone.key).toBe(true);
    }
    expect(Object.keys(stoneLooks)).toHaveLength(stoneCatalog.length);
  });
  it('draws Belgian bluestone dark, not as beige sandstone',()=>{
    expect(brightness(stoneAppearance(catalog('Belgisch (Granit)','kalkstein','belgian-blue-limestone')).color)).toBeLessThan(90);
    expect(brightness(stoneAppearance(catalog('Belgisch (Granit)','kalkstein')).color)).toBeLessThan(90);
  });
  it('uses a neutral grey with a hint when the data names no colour',()=>{
    expect(stoneAppearance(catalog('Hausstein','granit'))).toMatchObject({known:false,color:UNKNOWN_LOOK_COLOR,path:null,hint:UNKNOWN_STONE_HINT});
    expect(stoneAppearance(catalog('Granit','granit')).known).toBe(false);
    expect(stoneAppearance(null).known).toBe(false);
  });
  it('prefers an explicit colour property and recognises trade names in own records',()=>{
    expect(stoneAppearance({name:'Hausstein',properties:{family:'granit',color:'#123456'}}).color).toBe('#123456');
    expect(stoneAppearance({name:'Bianco Carrara C, 2 cm',properties:{}}).path).toContain('bianco-carrara');
    expect(brightness(stoneAppearance(catalog('Nero Assoluto Zimbabwe','granit')).color)).toBeLessThan(50);
    expect(brightness(stoneAppearance(catalog('Marmor weiß','marmor')).color)).toBeGreaterThan(220);
  });
  it('names the finish the picture shows',()=>{
    expect(stoneAppearance(catalog('Impala','granit','impala')).finish).toBe('Poliert');
    expect(stoneAppearance(catalog('Impala','granit','impala'),'flamed').finish).toBe('Geflammt');
  });
});
