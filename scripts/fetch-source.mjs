/**
 * Fetches a file of a pinned source for the build. A short outage of the file server must not stop a release, so
 * outages are tried again after a pause; a definite answer such as 404 ends at once. The caller checks the hash.
 */
export const pauses=[2000,5000,15000,30000];
const passing=status=>status===408||status===429||status>=500;
export async function fetchSource(url,{request=fetch,wait=ms=>new Promise(done=>setTimeout(done,ms)),log=console.warn}={}){
 const parsed=new URL(url);if(parsed.hostname!=='raw.githubusercontent.com'||parsed.protocol!=='https:')throw Error('Unapproved planning-asset origin.');
 const name=decodeURIComponent(parsed.pathname.split('/').at(-1));
 for(let attempt=0;;attempt++){
  let reason;
  try{
   const response=await request(url,{headers:{'User-Agent':'Schubert-Design-Suite build-assets/1.0'},signal:AbortSignal.timeout(30000)});
   if(response.ok)return new Uint8Array(await response.arrayBuffer());
   reason=String(response.status);
   if(!passing(response.status))attempt=pauses.length;
  }catch(error){reason=error instanceof Error?error.cause?.code??error.name:'network';}
  if(attempt>=pauses.length)throw Error(`Planning asset download failed: ${name}: ${reason}`);
  log(`${name}: ${reason}, next attempt in ${pauses[attempt]/1000} s (${attempt+2} of ${pauses.length+1}).`);
  await wait(pauses[attempt]);
 }
}
