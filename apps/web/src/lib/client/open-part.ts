import {goto,refreshAll} from '$app/navigation';
import {awaitingData} from './freshness';

/**
 * Opens another part of the same page: the address changes, nothing is loaded for it. SvelteKit gives up a reload that is
 * still running when the address changes, so a note saved a moment ago would stay invisible until the next visit. In that
 * case the reload starts again.
 */
export async function openPart(url:string|URL,state:App.PageState,replace=false){
 await goto(url,{shallow:true,replace,state});
 if(awaitingData())void refreshAll().catch(()=>{});
}
