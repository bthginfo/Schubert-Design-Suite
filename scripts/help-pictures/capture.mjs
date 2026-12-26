// Takes the pictures of the help guides: one per step, for the phone and for the computer, with the place to look at.
//
//   node scripts/help-pictures/capture.mjs              all guides
//   node scripts/help-pictures/capture.mjs sales time   only these guides
//   … --phone | --desktop                               only one of the two sizes
//
// It walks through the running local app (HELP_BASE_URL, default http://127.0.0.1:5173) with its demo data and the
// test accounts of .env.testing.local. What happens before each picture stands in recipes.mjs. docs/help-pictures.md
// explains when the pictures have to be taken again.
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {config} from 'dotenv';
import {chromium} from '@playwright/test';
import {guides} from '../../apps/web/src/lib/client/help-content.ts';
import {recipes} from './recipes.mjs';
import {invented} from './words.mjs';

config({path:'.env.testing.local',quiet:true});
const base=process.env.HELP_BASE_URL||'http://127.0.0.1:5173';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Help pictures are taken only on a local app with demo data.');
const folder=new URL('../../apps/web/static/help/',import.meta.url),manifestFile=new URL('../../apps/web/src/lib/client/help-pictures.json',import.meta.url);
/** The phone picture is a strip of the screen around the place, so that it stays readable inside a card. */
const sizes={phone:{width:390,height:740,strip:460,scale:2},desktop:{width:1200,height:750,strip:750,scale:1.5}};
const words=process.argv.slice(2),only=words.filter(word=>!word.startsWith('--')),devices=Object.keys(sizes).filter(name=>!words.some(word=>word.startsWith('--')&&word.slice(2) in sizes)||words.includes('--'+name));
const wanted=guides.filter(guide=>!only.length||only.includes(guide.id));
/** Tells the test whether a step was reworded after its picture was taken. */
export const stepMark=text=>createHash('sha256').update(text).digest('hex').slice(0,8);

const browser=await chromium.launch({executablePath:process.env.UAT_BROWSER_EXECUTABLE||undefined,args:['--font-render-hinting=none'],/* date fields follow the language of the browser itself */env:{...process.env,LANGUAGE:'de'}});
const sessions=new Map();
async function cookiesFor(role){
 if(!sessions.has(role))sessions.set(role,(async()=>{
  const context=await browser.newContext({baseURL:base});
  for(let attempt=0;attempt<8;attempt++){
   const answer=await context.request.post('/api/auth/sign-in/email',{headers:{origin:new URL(base).origin},data:{email:process.env[`TEST_${role}_EMAIL`],password:process.env[`TEST_${role}_PASSWORD`]}});
   if(answer.ok()){const cookies=await context.cookies();await context.close();return cookies;}
   if(answer.status()!==429)throw Error(`${role}: Anmeldung ${answer.status()}`);
   await new Promise(done=>setTimeout(done,1000*Math.min(30,Number(answer.headers()['x-retry-after'])||10)+500));
  }
  throw Error(`${role}: Anmeldung gesperrt`);
 })());
 return sessions.get(role);
}
async function openPage(role,device){
 const size=sizes[device],context=await browser.newContext({baseURL:base,viewport:{width:size.width,height:size.height},deviceScaleFactor:size.scale,isMobile:device==='phone',hasTouch:device==='phone',locale:'de-DE',timezoneId:'Europe/Berlin',serviceWorkers:'block',reducedMotion:'reduce'});
 await context.addCookies(await cookiesFor(role));
 // Demo names carry „TEST“ in front. The pictures show them the way a real entry would look.
 const pretended=new Map();
 await context.route(url=>url.origin===new URL(base).origin,async route=>{
  const request=route.request();if(!['document','fetch','xhr'].includes(request.resourceType())||request.method()!=='GET')return route.fallback();
  const answer=await route.fetch().catch(()=>null);if(!answer)return route.abort().catch(()=>{});
  if(!/html|json/.test(answer.headers()['content-type']??''))return route.fulfill({response:answer});
  return route.fulfill({response:answer,body:invented(asIf(await answer.text(),pretended))}).catch(()=>{});
 });
 const page=await context.newPage();page.setDefaultTimeout(5000);
 await page.addInitScript(()=>{const add=()=>{const style=document.createElement('style');style.textContent='*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}.training-chip,.undo-toast{display:none!important}';document.head.append(style);};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',add):add();});
 return{page,context,pretended};
}
/** Shows a record in a later state than the demo data has, such as an issued invoice, without issuing one. Only the answer to a click inside the app changes; nothing is saved. */
function asIf(text,pretended){
 if(!pretended.size||!text.startsWith('{'))return text;
 let answer;try{answer=JSON.parse(text);}catch{return text;}
 for(const node of answer.nodes??[])if(Array.isArray(node?.data)){const values=node.data;
  // The answer is a flat list in which every value stands once and the others name its place.
  const put=value=>{const at=values.push(null)-1;values[at]=Array.isArray(value)?value.map(put):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([name,part])=>[name,put(part)])):value;return at;};
  for(const value of [...values])if(value&&typeof value==='object'&&!Array.isArray(value)){
  for(const [name,wanted] of pretended.get('*')?Object.entries(pretended.get('*')):[])if(name in value)value[name]=put(wanted);
  const fields=pretended.get(values[value.id]);if(fields)for(const [name,wanted] of Object.entries(fields)){if(name in value)value[name]=put(wanted);}
 }}
 return JSON.stringify(answer);
}
/** The words a recipe is written with. */
function toolsFor(page,device,pretended=new Map()){
 const settle=async(wait=250)=>{await page.waitForLoadState('networkidle',{timeout:4000}).catch(()=>{});await page.waitForTimeout(wait);if(await page.locator('dialog.onboarding[open]').count()){await page.keyboard.press('Escape');await page.locator('dialog.onboarding').waitFor({state:'detached',timeout:9000}).catch(()=>{});}};
 const seen=target=>(typeof target==='string'?page.locator(target):target).filter({visible:true}).first();
 return{page,phone:device==='phone',settle,seen,
  go:async(url,wait)=>{await page.goto(url);await settle(wait);},
  button:(name,scope=page)=>seen(scope.getByRole('button',{name})),link:(name,scope=page)=>seen(scope.getByRole('link',{name})),
  /** Anything that can be pressed and carries these words. */
  word:(name,scope=page)=>seen(scope.locator('button,a,summary,label,[role=menuitem],[role=tab]').filter({hasText:name})),
  panel:(title,scope='main')=>seen(page.locator(`${scope} section, ${scope} .panel`).filter({has:page.getByRole('heading',{name:title})})),
  /** Opens an entry of a list by a word of its name. */
  open:async(slug,name,wait)=>{await page.goto('/'+slug);await settle();const link=seen(page.locator(`main a[href^="/${slug.split('?')[0]}/"]`).filter({hasText:name}));await page.goto(await link.getAttribute('href'));await settle(wait);},
  /** Moves on inside the app, the way a click on a link does. */
  walk:async(url,wait)=>{await page.evaluate(href=>{const link=document.createElement('a');link.href=href;link.textContent='·';document.body.append(link);link.click();link.remove();},url);await page.waitForURL(at=>at.pathname+at.search===url||at.pathname===url,{timeout:9000});await settle(wait);},
  pretend:(id,fields)=>pretended.set(id,{...pretended.get(id),...fields}),
  /** A real step in the demo company, for what the demo data lacks. */
  command:async(name,payload={},id,expectedVersion)=>{const answer=await page.request.post('/api/v1/commands',{headers:{origin:new URL(base).origin},data:{name,id,expectedVersion,payload,idempotencyKey:randomUUID()}});if(!answer.ok())throw Error(`${name}: ${answer.status()} ${(await answer.text()).slice(0,200)}`);return(await answer.json()).result;},
  /** The id of an entry of a list by a word of its name. */
  idOf:async(slug,name)=>{await page.goto('/'+slug);await settle();return(await seen(page.locator(`main a[href^="/${slug.split('?')[0]}/"]`).filter({hasText:name})).getAttribute('href')).split(/[/?#]/)[2];},
  tap:async(target,wait=300)=>{await seen(target).click();await settle(wait);}};
}
/** The part of an element that can be seen: what a scrolling area around it cuts off does not count. */
function shown(node){
 let {left,top,right,bottom}=node.getBoundingClientRect();
 // Bare text and rows without a surface of their own get a little air, or the frame would touch the words.
 const style=getComputedStyle(node),air=parseFloat(style.paddingLeft)<6&&parseFloat(style.borderLeftWidth)<1&&!node.matches('input,select,canvas,svg,img')?6:0;
 left-=air;right+=air;
 for(let around=node.parentElement;around&&around!==document.body;around=around.parentElement)if(getComputedStyle(around).overflowY!=='visible'){const box=around.getBoundingClientRect();left=Math.max(left,box.left);top=Math.max(top,box.top);right=Math.min(right,box.right);bottom=Math.min(bottom,box.bottom);}
 return{x:left,y:top,width:Math.max(0,right-left),height:Math.max(0,bottom-top)};
}
async function boxOf(page,targets,pad){
 const boxes=[];for(const target of targets){const place=(typeof target==='string'?page.locator(target):target).filter({visible:true}).first();await place.waitFor({state:'visible'});boxes.push(await place.evaluate(shown));}
 const left=Math.min(...boxes.map(b=>b.x))-pad,top=Math.min(...boxes.map(b=>b.y))-pad,right=Math.max(...boxes.map(b=>b.x+b.width))+pad,bottom=Math.max(...boxes.map(b=>b.y+b.height))+pad;
 return{left,top,right,bottom};
}
async function shoot(page,device,answer){
 const size=sizes[device],plan=answer&&typeof answer==='object'&&'show' in answer?answer:{show:answer},targets=[plan.show].flat(),pad=plan.pad??6;
 const first=(typeof targets[0]==='string'?page.locator(targets[0]):targets[0]).filter({visible:true}).first();await first.waitFor({state:'visible'});
 if(!plan.still)await first.evaluate((node,phone)=>{const box=node.getBoundingClientRect(),bar=document.querySelector('.topbar')?.getBoundingClientRect().bottom??0,foot=innerHeight-(phone?96:24);
  let cut=false;for(let around=node.parentElement;around&&around!==document.body;around=around.parentElement)if(getComputedStyle(around).overflowY!=='visible'){const edge=around.getBoundingClientRect();cut||=box.top<edge.top-1||box.bottom>edge.bottom+1;}
  const beside=box.width<innerWidth&&(box.left<0||box.right>innerWidth);
  if(!cut&&!beside&&box.top>=bar&&box.bottom<=foot)return;
  node.scrollIntoView({block:box.height>foot-bar-40?'start':'center',inline:beside?'center':'nearest',behavior:'instant'});const now=node.getBoundingClientRect();if(!node.closest('dialog,.modal')&&now.top<bar+16)window.scrollBy({top:now.top-bar-16,behavior:'instant'});},device==='phone');
 await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement&&!document.activeElement.closest('[data-keep-focus]'))document.activeElement.blur();});
 await page.mouse.move(0,0);await page.waitForTimeout(150);
 const box=await boxOf(page,targets,pad),middle=(Math.max(0,box.top)+Math.min(size.height,box.bottom))/2;
 const top=size.strip===size.height?0:Math.round(Math.max(0,Math.min(size.height-size.strip,box.bottom-box.top>size.strip-40?box.top-20:middle-size.strip/2)));
 const x=Math.max(5,box.left),y=Math.max(5,box.top-top),right=Math.min(size.width-5,box.right),bottom=Math.min(size.strip-5,box.bottom-top);
 if(right-x<16||bottom-y<16)throw Error(`Ziel nicht im Bild (${Math.round(x)},${Math.round(y)},${Math.round(right)},${Math.round(bottom)})`);
 const cdp=await page.context().newCDPSession(page),scroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
 const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:72,clip:{x:scroll.x,y:scroll.y+top,width:size.width,height:size.strip,scale:1},captureBeyondViewport:false});await cdp.detach();
 const bytes=Buffer.from(data,'base64'),name=createHash('sha256').update(bytes).digest('hex').slice(0,12)+'.webp';await writeFile(new URL(name,folder),bytes);
 const share=(value,whole)=>Math.round(value/whole*10000)/100;
 return{src:name,box:[share(x,size.width),share(y,size.strip),share(right-x,size.width),share(bottom-y,size.strip)],bytes:bytes.length};
}

/** Some steps need a state the demo data lacks, such as a published quote. It is brought about once, through the app itself, and stays. */
const readied=new Map();
function ready(id,recipe){
 if(!recipe.prepare)return Promise.resolve();
 if(!readied.has(recipe.prepare))readied.set(recipe.prepare,(async()=>{const {page,context}=await openPage(recipe.prepareRole??recipe.role??'OWNER','desktop');
  try{await recipe.prepare(toolsFor(page,'desktop'));}catch(cause){if(process.env.HELP_DEBUG)await page.screenshot({path:`${process.env.HELP_DEBUG}/${id}-0-desktop.png`}).catch(()=>{});throw cause;}finally{await context.close();}})());
 return readied.get(recipe.prepare);
}
await mkdir(folder,{recursive:true});
const problems=[];let taken=0,weight=0;
const queue=wanted.flatMap(guide=>devices.map(device=>({guide,device}))),results=[];
await Promise.all(Array.from({length:Number(process.env.HELP_WORKERS)||4}).map(async()=>{while(queue.length){
 const {guide,device}=queue.shift(),recipe=recipes[guide.id];if(!recipe){problems.push(`${guide.id}: kein Rezept`);continue;}
 if(recipe.steps.length!==guide.steps.length){problems.push(`${guide.id}: ${recipe.steps.length} Rezepte für ${guide.steps.length} Schritte`);continue;}
 await ready(guide.id,recipe).catch(cause=>problems.push(`${guide.id} Vorbereitung: ${cause.message.split('\n')[0]}`));
 const {page,context,pretended}=await openPage(recipe.role??'OWNER',device),tools=toolsFor(page,device,pretended);
 for(const [index,step] of recipe.steps.entries())try{
  const answer=await step(tools);await tools.settle(120);const picture=await shoot(page,device,answer);results.push({id:guide.id,index,device,...picture});taken++;weight+=picture.bytes;
 }catch(cause){problems.push(`${guide.id} ${index+1} ${device}: ${cause.message.split('\n')[0]}`);if(process.env.HELP_DEBUG)await page.screenshot({path:`${process.env.HELP_DEBUG}/${guide.id}-${index+1}-${device}.png`}).catch(()=>{});}
 await context.close();
}}));
await browser.close();
// Read only now, so that several runs for different guides can work side by side.
const manifest=JSON.parse(await readFile(manifestFile,'utf8').catch(()=>'{"guides":{}}'));
manifest.sizes=Object.fromEntries(Object.entries(sizes).map(([name,size])=>[name,[size.width,size.strip]]));
for(const {id,index,device,src,box} of results){const steps=manifest.guides[id]??=[];(steps[index]??={})[device]={src,box};steps[index].of=stepMark(guides.find(guide=>guide.id===id).steps[index]);}
const known=Object.fromEntries(guides.filter(guide=>manifest.guides[guide.id]).map(guide=>[guide.id,Array.from({length:guide.steps.length},(_,index)=>manifest.guides[guide.id][index]??{})]));
await writeFile(manifestFile,'{\n "sizes": '+JSON.stringify(manifest.sizes)+',\n "guides": {\n'+Object.entries(known).map(([id,steps])=>`  ${JSON.stringify(id)}: [\n${steps.map(step=>'   '+JSON.stringify({of:step.of,phone:step.phone,desktop:step.desktop})).join(',\n')}\n  ]`).join(',\n')+'\n }\n}\n');
// Nobody points at these files any more. Only a full run may tidy up; another one could still be writing.
const used=new Set(Object.values(known).flat().flatMap(step=>Object.keys(sizes).map(device=>step[device]?.src)));
if(!only.length)for(const file of await readdir(folder))if(file.endsWith('.webp')&&!used.has(file))await rm(new URL(file,folder));
console.log(`${taken} Bilder, ${(weight/1024/1024).toFixed(1)} MB, ${used.size} Dateien`);for(const problem of problems.sort())console.log('OFFEN',problem);
if(problems.length)process.exitCode=1;
