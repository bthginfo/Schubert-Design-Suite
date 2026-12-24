import {onNavigate} from '$app/navigation';

/** Marks the picture that stands for a record. The same key on both pages means: the same thing. */
export const morphSelector=(key:string)=>`[data-morph="${CSS.escape(key)}"]`;

/** A record's address without its query, for example „/orders/1f…“. */
const recordPath=(url:URL|undefined)=>url?.pathname.replace(/\/+$/,'')??'';

/**
 * Cross-fades between pages and lets the opened record's picture travel from the list into the record
 * and back. Only that one picture is named while the change runs; two equal names would cancel it.
 */
export function pageTransitions():void{
 onNavigate(navigation=>{
  if(!document.startViewTransition||!navigation.to||navigation.willUnload||(navigation as {shallow?:boolean}).shallow)return;
  const from=recordPath(navigation.from?.url),to=recordPath(navigation.to.url);
  if(from===to||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  // Large drawings and calendars change without a picture taken of them.
  if(document.querySelector('.studio-root.workbench'))return;
  const visible=(key:string)=>[...document.querySelectorAll<HTMLElement>(morphSelector(key))].find(node=>{const box=node.getBoundingClientRect();return box.width>0&&box.bottom>0&&box.top<innerHeight;})??null;
  const leaving=visible(to)??visible(from);
  const key=leaving?.dataset.morph;
  return new Promise<void>(resolve=>{
   if(leaving)leaving.style.viewTransitionName='shared';
   const change=document.startViewTransition(async()=>{
    resolve();await navigation.complete.catch(()=>{});
    if(leaving)leaving.style.viewTransitionName='';
    const arriving=key?visible(key):null;
    if(arriving){arriving.style.viewTransitionName='shared';void change.finished.finally(()=>{arriving.style.viewTransitionName='';});}
   });
   // A skipped or interrupted change is no error for the person working.
   change.ready.catch(()=>{});change.finished.catch(()=>{});change.updateCallbackDone.catch(()=>{});
  });
 });
}
