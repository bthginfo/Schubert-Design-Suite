/**
 * Checks before every build that the lettering fonts and the 3D library are exactly the files whose source and
 * licence are on record. Fonts can be fetched again; the 3D library is prepared from its sources (docs/third-party-notices.md)
 * and only shipped from this repository.
 */
import{readFile,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function exists(path,hash){try{return digest(await readFile(root+'apps/web/static'+path))===hash;}catch{return false;}}
async function fetchBytes(url){const parsed=new URL(url);if(parsed.hostname!=='raw.githubusercontent.com'||parsed.protocol!=='https:')throw Error('Unapproved planning-asset origin.');const response=await fetch(url,{headers:{'User-Agent':'Schubert-Design-Suite build-assets/1.0'},signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('Planning asset download failed: '+response.status);return new Uint8Array(await response.arrayBuffer());}
const fonts=JSON.parse(await readFile(root+'apps/web/static/planning-fonts/manifest.json','utf8')),library=JSON.parse(await readFile(root+'apps/web/src/lib/studio3d/library.json','utf8'));
for(const font of fonts){if(await exists(font.path,font.sha256))continue;const bytes=await fetchBytes(font.downloadUrl);if(digest(bytes)!==font.sha256)throw Error('Planning font source hash changed: '+font.key);await writeFile(root+'apps/web/static'+font.path,bytes);}
const files=[];(function collect(value,source){if(!value||typeof value!=='object')return;const origin=value.source??source;if(typeof value.path==='string'&&value.path.startsWith('/planning-materials/'))files.push({path:value.path,sha256:value.sha256,source:origin});for(const child of Object.values(value))collect(child,origin);})(library,null);
if(files.length<20)throw Error('The 3D library is incomplete.');
for(const file of files){if(!file.sha256||!file.source)throw Error('3D library file without source or hash: '+file.path);if(!await exists(file.path,file.sha256))throw Error('3D library file missing or changed: '+file.path);}
console.log(`Planning fonts and ${files.length} files of the 3D library verified.`);
