<script lang="ts">
  import {onDestroy,tick} from 'svelte';
  import {stoneSearch,stoneTone,stoneTones} from '@schubert/contracts';
  import {request} from '#lib/client/api.ts';
  import {useStoneLibrary} from '#lib/client/stone-library.svelte.ts';
  import Icon from '../Icon.svelte';
  import OwnStoneForm from './OwnStoneForm.svelte';
  import {stoneAppearance} from './stone-appearance.ts';
  let{id,materials=[],value='',onchange}:{id:string;materials?:any[];value?:string;onchange:(value:string)=>void}=$props();
  const library=useStoneLibrary(),first=6;
  let query=$state(''),tone=$state(''),limit=$state(first),changing=$state(false),own=$state(false),busy=$state(false),error=$state(''),asked=$state('');
  let timer:ReturnType<typeof setTimeout>|undefined,generation=0,root:HTMLDivElement;
  const stoneName=(material:any)=>String(material.name??'Ohne Bezeichnung').replace(/\s*·\s*Katalogreferenz$/,'');
  const facts=(material:any)=>[material.properties?.kind==='own_stone_entry'?'Eigener Stein':'',String(material.properties?.origin??'').includes(material.properties?.stoneType)?'':material.properties?.stoneType,material.properties?.origin].filter(Boolean).join(', ');
  const stones=$derived(library.merged(materials).map(material=>{const look=stoneAppearance(material);return{material,look,tone:stoneTone(look.color),text:[stoneName(material),material.properties?.stoneType,material.properties?.origin,material.properties?.supplier,...(Array.isArray(material.properties?.aliases)?material.properties.aliases:[])].filter(Boolean).join(' ')};}));
  const searched=$derived(stoneSearch(query,stones)),hits=$derived(searched.hits.map(index=>stones[index]!).filter(stone=>!tone||stone.look.known&&stone.tone===tone));
  const chosen=$derived(value?stones.find(stone=>stone.material.id===value)??null:null);
  /** The loaded library is searched while typing; only an unknown name asks the server for older or further stones. */
  function later(){
    clearTimeout(timer);limit=first;error='';const current=++generation,q=query.trim();busy=false;if(q.length<2||hits.length)return;
    busy=true;timer=setTimeout(async()=>{try{const result=await request('/api/v1/lookups/material-versions?'+new URLSearchParams({q}),undefined,'GET');if(current!==generation)return;library.add(Array.isArray(result)?result:result?.items??[]);asked=q;}
      catch(cause){if(current===generation)error=cause instanceof Error?cause.message:'Die Suche ist fehlgeschlagen. Bitte erneut versuchen.';}finally{if(current===generation)busy=false;}},300);
  }
  async function change(){changing=true;await tick();document.getElementById(id)?.focus();}
  async function choose(versionId:string){changing=own=false;query=tone='';limit=first;onchange(versionId);await tick();root?.querySelector<HTMLButtonElement>('.chosen-stone button')?.focus();}
  function keys(event:KeyboardEvent){if(event.key==='Enter')event.preventDefault();else if(event.key==='ArrowDown'){const next=root.querySelector<HTMLButtonElement>('.stones button');if(next){event.preventDefault();next.focus();}}}
  onDestroy(()=>{clearTimeout(timer);generation++;});
</script>
<div class="stone-finder" bind:this={root!}>
{#if value&&!changing}
  <div class="chosen-stone">
    <span class="swatch" style={chosen?`background-color:${chosen.look.color};${chosen.look.path?`background-image:url('${chosen.look.path}')`:''}`:''} aria-hidden="true"></span>
    <div class="copy"><strong>{chosen?stoneName(chosen.material):'Gespeicherter Stein'}</strong>{#if chosen}<p>{facts(chosen.material)||'Gesteinsart offen'}</p>{#if chosen.look.hint}<p>{chosen.look.hint}, deshalb neutral grau</p>{/if}{#if chosen.material.properties?.sourceUrl}<p><a href={chosen.material.properties.sourceUrl} target="_blank" rel="noreferrer">Beim Lieferanten ansehen</a></p>{/if}{/if}</div>
    <div class="chosen-actions"><button {id} type="button" class="btn small" onclick={change}>Ändern</button><button type="button" class="btn small" aria-label="Stein entfernen" onclick={()=>onchange('')}>Entfernen</button></div>
  </div>
{:else if own}
  <OwnStoneForm {id} startName={hits.length?'':query.trim()} oncancel={()=>own=false} onsaved={material=>{library.add([material]);void choose(material.id);}}/>
{:else}
  <div class="search-box"><Icon name="search" size={18}/><input {id} type="search" maxlength="120" autocomplete="off" placeholder="Name, Farbe oder Herkunft" bind:value={query} oninput={later} onkeydown={keys} aria-describedby={id+'-status'}/></div>
  <div class="tones" role="group" aria-label="Nach Farbe eingrenzen">{#each stoneTones as item}<button type="button" aria-pressed={tone===item.key} aria-label={item.label} title={item.label} onclick={()=>{tone=tone===item.key?'':item.key;limit=first;}}><span style={`background:${item.color}`}></span></button>{/each}</div>
  <p class="finder-status" id={id+'-status'} role="status">{#if busy}Wird gesucht …{:else if hits.length}{hits.length} {hits.length===1?'Stein':'Steine'}{tone?` in ${stoneTones.find(item=>item.key===tone)!.label}`:''}{searched.corrected?', ähnlich geschrieben':''}{:else if query||tone}Kein passender Stein{asked===query.trim()&&query?` zu „${asked}“`:''}.{:else}Noch keine Steine hinterlegt.{/if}</p>
  {#if error}<p class="problem" role="alert">{error} <button type="button" class="btn small" onclick={later}>Erneut suchen</button></p>{/if}
  <div class="stones" role="group" aria-label="Stein auswählen">{#each hits.slice(0,limit) as stone (stone.material.id)}<button type="button" aria-pressed={value===stone.material.id} title={facts(stone.material)} onclick={()=>choose(stone.material.id)}><span class="swatch" style={`background-color:${stone.look.color};${stone.look.path?`background-image:url('${stone.look.path}')`:''}`} aria-hidden="true"></span><strong>{stoneName(stone.material)}</strong><small>{stone.look.hint??facts(stone.material)}</small></button>{/each}</div>
  <div class="finder-actions">{#if hits.length>limit}<button type="button" class="btn small" onclick={()=>limit+=12}>Weitere Steine zeigen</button>{/if}<button type="button" class="btn small" onclick={()=>own=true}><Icon name="plus" size={15}/>{query.trim()&&!busy&&!hits.length?`„${query.trim().slice(0,30)}“ selbst anlegen`:'Eigenen Stein anlegen'}</button>{#if changing}<button type="button" class="btn small" onclick={()=>{changing=false;query=tone='';}}>Auswahl behalten</button>{/if}</div>
  <p class="note">Muster zeigen die typische Struktur. Plattenbild und Eignung prüfen Sie am Lieferantenmuster.</p>
{/if}
</div>
<style>
  .stone-finder{margin:6px 0 16px;font-weight:400}
  .search-box{display:flex;align-items:center;gap:10px;padding:0 13px;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--input-surface,var(--paper));color:var(--muted)}.search-box:focus-within{border-color:var(--forest);outline:2px solid var(--forest);outline-offset:1px}
  .search-box input{flex:1;box-sizing:border-box;width:100%;min-width:0;min-height:46px;margin:0;padding:0;border:0;outline:0;background:transparent;color:var(--ink);font:inherit;font-size:15px}
  .tones{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0 0 -4px}.tones button{display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:none;cursor:pointer}.tones span{width:24px;height:24px;border:1px solid var(--muted);border-radius:50%}.tones button[aria-pressed=true] span{outline:3px solid var(--forest);outline-offset:2px}.tones button:focus-visible{outline:2px solid var(--ink)}
  .finder-status{margin:6px 0 8px;color:var(--muted);font-size:14px;line-height:1.5}
  .stones{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px}.stones:empty{display:none}
  .stones button{display:flex;flex-direction:column;min-width:0;padding:0 0 9px;overflow:hidden;border:1px solid var(--line);border-radius:var(--radius-control);background:var(--paper);color:var(--ink);font:inherit;text-align:left;cursor:pointer}.stones button:hover{border-color:var(--forest)}.stones button[aria-pressed=true]{border-color:var(--forest);outline:1px solid var(--forest)}.stones button:focus-visible{outline:2px solid var(--forest);outline-offset:2px}
  .stones .swatch{height:66px;margin-bottom:8px;background-size:cover}.stones strong{padding:0 9px;font-size:14px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}.stones small{hyphens:auto;overflow-wrap:anywhere;padding:2px 9px 0;color:var(--muted);font-size:14px;line-height:1.35}
  .chosen-stone{display:flex;flex-wrap:wrap;align-items:center;gap:10px 13px;padding:10px;border:1px solid var(--forest);border-radius:var(--radius-control);background:var(--accent-wash)}.chosen-stone .swatch{flex:none;width:58px;height:58px;border-radius:4px;background-color:var(--line);background-size:cover}
  .copy{flex:1;min-width:110px}.copy strong{display:block;font-size:14.5px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}.copy p{margin:2px 0 0;color:var(--muted);font-size:14px;line-height:1.4}.copy a{color:var(--forest)}
  .chosen-actions,.finder-actions{display:flex;flex-wrap:wrap;gap:8px}.finder-actions{margin-top:10px}.finder-actions .btn{display:inline-flex;align-items:center;gap:7px;min-height:40px}.chosen-actions .btn{min-height:38px}
  .note{margin:10px 0 0;color:var(--muted);font-size:14px;line-height:1.5}.problem{margin:0 0 8px;padding:10px 12px;border-radius:var(--radius-control);background:var(--danger-wash);color:var(--danger);font-size:14px}
  @media(max-width:760px){.search-box input{min-height:48px;font-size:16px}.tones{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:0;margin-inline:-6px}.tones button{width:100%;height:46px}.tones span{width:28px;height:28px}.finder-actions .btn,.chosen-actions .btn{min-height:46px}}
</style>
