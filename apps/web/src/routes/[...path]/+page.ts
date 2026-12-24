import {browser} from '$app/env';

/**
 * The studio is by far the largest area of the suite. Its start page arrives finished from the server; the drawing
 * tools of an open plan load while the picture of the plan already stands on the page.
 */
export async function load({data}:{data:any}){
  if(data.view!=='studio')return data;
  if(data.detail){if(browser)void import('#lib/components/Studio.svelte').catch(()=>{});return data;}
  // Without a connection the page itself offers to try again.
  return {...data,StudioHome:await import('#lib/components/studio/StudioHome.svelte').then(module=>module.default,()=>null)};
}
