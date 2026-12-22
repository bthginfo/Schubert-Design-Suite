import {getContext,setContext} from 'svelte';

const key=Symbol('schubert-stone-library');
/** Stones that were found or added after the page was loaded; plan, 3D view and lists need them before the next reload. */
export class StoneLibrary {
  added:any[]=$state.raw([]);
  add(rows:any[]){const present=new Set(this.added.map(row=>row.id));const fresh=rows.filter(row=>!present.has(row.id));if(fresh.length)this.added=[...fresh,...this.added];}
  merged(loaded:any[]=[]){const present=new Set(loaded.map(row=>row.id));const extra=this.added.filter(row=>!present.has(row.id));return extra.length?[...extra,...loaded]:loaded;}
}
export const provideStoneLibrary=()=>setContext(key,new StoneLibrary());
export const useStoneLibrary=()=>getContext<StoneLibrary|undefined>(key)??new StoneLibrary();
