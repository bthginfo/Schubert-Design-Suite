<script lang="ts">
  import {tick,untrack} from 'svelte';
  import {planningPresets,type PlanningPreset} from '@schubert/contracts';
  import {lengthInput,lengthLabel} from '@schubert/geometry';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import Icon from '../Icon.svelte';
  import PlanImage from '../PlanImage.svelte';
  import ReferencePicker from '../ReferencePicker.svelte';
  import LengthInput from './LengthInput.svelte';
  import {emptyMeasures,looksLikeCentimetres,memorialChoices,proposedMeasures,roomChoices,secondMeasure,startPicture,startValues,withProposal,SHEET_RATIO,type StartChoice,type StartMeasures,type StartValues} from './start-draft.ts';
  import type {UsualSize} from './usual-sizes.ts';

  type Props={
    name:string;kind:'memorial'|'room_plan';presetId:PlanningPreset;method:'dimensions'|'source';
    orderId:string;customerId:string;siteId:string;gravePlotId:string;
    customer:{id:string;name:string}|null;order:any;lookups:any;canViewCustomers:boolean;canEdit:boolean;creating:boolean;
    /** Address of the plan that is just being opened: the sheet travels into the drawing. */
    morph?:string|null;
    onstart:(values:StartValues|null)=>void;
  };
  let {name=$bindable(),kind=$bindable(),presetId=$bindable(),method=$bindable(),orderId=$bindable(),customerId=$bindable(),siteId=$bindable(),gravePlotId=$bindable(),customer,order,lookups,canViewCustomers,canEdit,creating,morph=null,onstart}:Props=$props();
  const uid=$props.id(),units=usePlanningUnits();
  let shapeKey=$state('rectangle'),modelKey=$state('bath'),memorial=$state<StartMeasures>(emptyMeasures()),room=$state<StartMeasures>(emptyMeasures());
  const choices=$derived(kind==='memorial'?memorialChoices:roomChoices),choice=$derived<StartChoice>(kind==='memorial'?memorialChoices.find(item=>item.key===shapeKey)!:roomChoices.find(item=>item.key===modelKey)!);
  const m=$derived(kind==='memorial'?memorial:room),second=$derived(secondMeasure(choice)),isRoom=$derived(choice.kind==='room'||choice.kind==='corner_room'),round=$derived(choice.key==='circle');
  const preset=$derived(planningPresets.find(item=>item.id===presetId&&item.kind===kind)??planningPresets.find(item=>item.kind===kind)!);
  /** The picture follows a short pause in typing, so „9“ on the way to „900“ never flashes up. */
  let shown=$state.raw<StartMeasures>(emptyMeasures());
  $effect(()=>{const next={...m},apply=()=>{shown=next;};if(untrack(()=>typing)){const timer=setTimeout(apply,280);return()=>clearTimeout(timer);}apply();});
  let typing=$state(false);
  const picture=$derived(startPicture(choice,shown)),values=$derived(startValues(choice,m)),tiny=$derived(looksLikeCentimetres(choice,shown));
  /** Grey figures in empty fields: a usual size as a proposal, never as a value. */
  const proposal=$derived.by(()=>{const next=proposedMeasures(choice,shown);return Object.fromEntries(Object.entries(next).map(([key,value])=>[key,value?lengthInput(value,units.unit):''])) as StartMeasures;});
  const needed=$derived<(keyof StartMeasures)[]>(['width',...(round?[]:[second]),'thickness',...(isRoom?['height' as const]:[]),...(choice.kind==='corner_room'?['notchWidth' as const,'notchDepth' as const]:[])]),open=$derived(needed.some(key=>!m[key].trim()));
  function takeProposal(){Object.assign(m,withProposal(choice,m));typing=false;}
  const problem=$derived(!picture&&(shown.width||shown[second])?'Mit diesen Maßen lässt sich die Form nicht zeichnen.':'');
  const suggested=$derived(kind==='memorial'?`Grabmal ${choice.label}`:choice.key==='bath'?'Bad':choice.key==='room'?'Raum mit Ecke':choice.label);
  const labels=$derived(isRoom?{width:'Breite',second:'Tiefe'}:choice.kind==='piece'?{width:'Länge',second:'Tiefe'}:{width:round?'Durchmesser':'Breite',second:'Höhe'});
  const percent=(value:number,from:number,size:number)=>`${((value-from)/size*100).toFixed(2)}%`;
  const at=$derived.by(()=>{if(!picture)return null;const f=picture.frame,px=f.w/440,{x0,x1,y0,y1,outside}=picture;
    return{px,line:Math.round(f.h*.092+outside),wx:percent((x0+x1)/2,f.x,f.w),wy:percent(y1+outside+f.h*.092,f.y,f.h),hx:percent(x0-outside-f.w*.05,f.x,f.w),hy:percent((y0+y1)/2,f.y,f.h),side:Math.round(f.w*.05+outside)};});
  /** Marks of the folding rule: a line every ten, a number every twenty centimetres. */
  const marks=$derived(picture?.rule?Array.from({length:picture.rule.height/100+1},(_,i)=>i*100):[]);
  function pick(next:StartChoice){
    if(next.shape){shapeKey=next.key;if(next.key==='circle'&&memorial.width)memorial.height=memorial.width;}
    else{const before=choice;modelKey=next.key;if(next.preset)presetId=next.preset;if(before.kind!==next.kind||before.preset!==next.preset||before.part!==next.part)room=emptyMeasures();}
  }
  function presetChanged(value:PlanningPreset){presetId=value;if(kind==='room_plan'&&choice.preset!==value){const next=roomChoices.find(item=>item.preset===value);if(next)pick(next);}}
  function fill(size:UsualSize){const target=kind==='memorial'?memorial:room;Object.assign(target,{width:size.width,height:size.height,thickness:size.thickness??'',depth:size.depth??target.depth,sill:size.sill??target.sill,notchWidth:size.notch?.[0]??'',notchDepth:size.notch?.[1]??''});typing=false;}
  const active=(size:UsualSize)=>m.width===size.width&&m.height===size.height&&(!size.depth||m.depth===size.depth)&&m.thickness===(size.thickness??'');
  const short=(size:UsualSize)=>choice.kind==='stone'?size.name.replace(/ × \d+ cm$/,''):size.name.replace(/ c?m$/,'').replace(/(\d) × \d+$/,(all,digit)=>choice.kind==='piece'?digit:all);
  function asCentimetres(){const target=kind==='memorial'?memorial:room;for(const key of Object.keys(target) as (keyof StartMeasures)[])if(target[key]&&Number(target[key])<(isRoom?700:choice.kind==='piece'?400:200))target[key]=String(Number(target[key])*10);units.unit='cm';typing=false;}
  let form:HTMLFormElement;
  /** Return leads from the first to the second measure before it starts the plan. */
  function next(event:KeyboardEvent){if(event.key!=='Enter')return;const inputs=[...form.querySelectorAll<HTMLInputElement>('.sheet input')],empty=inputs.find(input=>input!==event.currentTarget&&!input.value.trim());if(empty){event.preventDefault();(event.currentTarget as HTMLElement).dispatchEvent(new Event('change',{bubbles:true}));empty.focus();}}
  async function begin(event:SubmitEvent){event.preventDefault();if(!name.trim())name=suggested;await tick();onstart(method==='dimensions'?values:null);}
</script>

<section class="studio-entry" id="neue-planung" aria-labelledby="{uid}-title">
  <header class="entry-intro">
    <h2 id="{uid}-title">Was möchten Sie planen?</h2>
    <div class="entry-types" data-tour="studio-types">
      <button type="button" aria-pressed={kind==='memorial'} onclick={()=>kind='memorial'}><span>Grabmalstudio<small>Stein, Inschrift & Erinnerung</small></span></button>
      <button type="button" aria-pressed={kind==='room_plan'} onclick={()=>kind='room_plan'}><span>Raum & Naturstein<small>Aufmaß, Bauteile & Material</small></span></button>
    </div>
  </header>
  <form class="project-form {kind}" bind:this={form!} onsubmit={begin}>
    <fieldset class="shelf"><legend class="sr-only">{kind==='memorial'?'Form des Steins':'Womit beginnen Sie?'}</legend>
      {#each choices as item (item.key)}
        <label class="blank" class:chosen={item.key===choice.key}><input type="radio" name="{uid}-choice" checked={item.key===choice.key} onchange={()=>pick(item)}/><span class="blank-picture"><img src={item.picture} alt="" decoding="async" width={kind==='memorial'?342:520} height="440"/></span><span class="blank-name">{item.label.replace('Abgeschrägte','Abge\u00ADschrägte')}</span></label>
      {/each}
    </fieldset>
    <div class="sheet-side">
      <div class="sheet" style="--ratio:{SHEET_RATIO}" data-morph={morph}>
        {#if method==='source'}
          <div class="source-sheet"><svg viewBox="0 0 320 210" aria-hidden="true"><path class="photo" d="M20 26h280v158H20z"/><path d="M20 26h280v158H20zM20 142l66-52 54 40 40-30 120 72"/><path class="mark" d="M112 156V74h54v82M112 170h54M112 165v10M166 165v10"/></svg><p>Nach dem Anlegen wählen Sie Ihren Plan oder Ihr Foto aus und legen den Maßstab fest.</p></div>
        {:else}
          {#if picture&&at}
            {@const f=picture.frame}
            <PlanImage card={picture.card} size="l" section={f}/>
            <svg class="dims" viewBox="{f.x} {f.y} {f.w} {f.h}" aria-hidden="true">
              {#if picture.rule}<g class="rule">
                <rect x={picture.rule.x} y={-picture.rule.height} width={at.px*9} height={picture.rule.height}/>
                <path d={marks.map(mark=>`M${picture.rule!.x} ${-mark}h${at.px*(mark%200?4.5:9)}`).join('')}/>
                {#each marks.filter(mark=>mark&&mark%200===0) as mark}<text x={picture.rule.x+at.px*13} y={-mark+at.px*4} font-size={at.px*11}>{mark/10}</text>{/each}
              </g>{/if}
              <path class="line" d="M{picture.x0} {picture.y1+picture.outside+at.px*7}V{picture.y1+at.line+at.px*5}M{picture.x1} {picture.y1+picture.outside+at.px*7}V{picture.y1+at.line+at.px*5}M{picture.x0-at.px*6} {picture.y1+at.line}H{picture.x1+at.px*6}"/>
              <path class="tick" d="M{picture.x0-at.px*4} {picture.y1+at.line+at.px*4}l{at.px*8} {-at.px*8}M{picture.x1-at.px*4} {picture.y1+at.line+at.px*4}l{at.px*8} {-at.px*8}"/>
              {#if !round}<path class="line" d="M{picture.x0-picture.outside-at.px*7} {picture.y0}H{picture.x0-at.side-at.px*5}M{picture.x0-picture.outside-at.px*7} {picture.y1}H{picture.x0-at.side-at.px*5}M{picture.x0-at.side} {picture.y0-at.px*6}V{picture.y1+at.px*6}"/>
              <path class="tick" d="M{picture.x0-at.side-at.px*4} {picture.y0+at.px*4}l{at.px*8} {-at.px*8}M{picture.x0-at.side-at.px*4} {picture.y1+at.px*4}l{at.px*8} {-at.px*8}"/>{/if}
            </svg>
          {/if}
          {#if problem}<p class="sheet-problem" role="alert">{problem}</p>{/if}
          <label class="measure across" style="left:{at?.wx??'50%'};top:{at?.wy??'88%'}"><span>{labels.width}</span><LengthInput value={m.width} placeholder={proposal.width} autocomplete="off" oninput={event=>{typing=true;m.width=event.currentTarget.value;}} onchange={event=>{typing=false;m.width=event.currentTarget.value;}} onkeydown={next}/><i aria-hidden="true">{units.unit}</i></label>
          {#if !round}<label class="measure up" style="left:{at?.hx??'22%'};top:{at?.hy??'45%'}"><span>{labels.second}</span><LengthInput value={m[second]} placeholder={proposal[second]} autocomplete="off" oninput={event=>{typing=true;m[second]=event.currentTarget.value;}} onchange={event=>{typing=false;m[second]=event.currentTarget.value;}} onkeydown={next}/><i aria-hidden="true">{units.unit}</i></label>{/if}
          <div class="sheet-units" role="group" aria-label="Maßeinheit für die Eingabe">{#each units.choices as unit}<button type="button" aria-pressed={units.unit===unit} onclick={()=>units.unit=unit}>{unit}</button>{/each}</div>
        {/if}
      </div>
      {#if method==='dimensions'}
        {#if tiny}<p class="tiny-note" role="status"><span>So klein? Das wären {lengthLabel(shown.width||shown[second],units.unit)} {units.unit}.</span><button type="button" class="btn small" onclick={asCentimetres}>Als Zentimeter übernehmen</button></p>{/if}
        {#if open}<p class="proposal"><span>Graue Zahlen sind ein Vorschlag.</span><button type="button" onclick={takeProposal}>Vorschlag übernehmen</button></p>{/if}
        <div class="further" class:rooms={isRoom}>
          {#if isRoom}<label><span>Raumhöhe</span><LengthInput bind:value={m.height} placeholder={proposal.height} autocomplete="off"/></label><label><span>Wandstärke</span><LengthInput bind:value={m.thickness} placeholder={proposal.thickness} autocomplete="off"/></label>
            {#if choice.kind==='corner_room'}<label><span>Ecke, Breite</span><LengthInput bind:value={m.notchWidth} placeholder={proposal.notchWidth} autocomplete="off"/></label><label><span>Ecke, Tiefe</span><LengthInput bind:value={m.notchDepth} placeholder={proposal.notchDepth} autocomplete="off"/></label>{/if}
          {:else}<label><span>Stärke</span><LengthInput bind:value={m.thickness} placeholder={proposal.thickness||'offen'} autocomplete="off"/></label>{/if}
          <div class="usual" role="group" aria-labelledby="{uid}-usual"><span id="{uid}-usual">Übliche Größen in {isRoom?'m':'cm'}</span>{#each choice.sizes as size}<button type="button" aria-pressed={active(size)} title={size.detail} onclick={()=>fill(size)}>{short(size)}</button>{/each}</div>
        </div>
      {/if}
    </div>
    <div class="details">
      <div class="naming">
        <label class="named" for="{uid}-name">Projektname</label><input id="{uid}-name" bind:value={name} maxlength="200" autocomplete="off" placeholder={suggested}/>
        <label class="named" for="{uid}-preset">Vorhaben</label><select id="{uid}-preset" use:searchableSelect={preset.id} value={preset.id} onchange={event=>presetChanged(event.currentTarget.value as PlanningPreset)}>{#each planningPresets.filter(item=>item.kind===kind) as item}<option value={item.id}>{item.label}</option>{/each}</select>
      </div>
      <details class="project-associations" open={!!customer||!!order}><summary>{customer?'Auftrag oder Objekt zuordnen':'Kunde & Auftrag zuordnen'}<span>{orderId||siteId||gravePlotId?'Zugeordnet':customer?customer.name:'Optional'}</span></summary>
        <div>{#if !customer&&canViewCustomers}<label>Kunde<ReferencePicker id="planning-project-customer" reference="customers" bind:value={customerId}/></label>{/if}
        <label>Auftragsbezug<ReferencePicker id="planning-project-order" reference="orders" bind:value={orderId} initial={lookups?.orders??[]} parentId={customer?.id??(customerId||undefined)}/></label>
        <label>{kind==='memorial'?'Grabstätte':'Objekt / Baustelle'}<ReferencePicker id="planning-project-object" reference={kind==='memorial'?'graves':'sites'} value={kind==='memorial'?gravePlotId:siteId} initial={kind==='memorial'?(lookups?.grave_plots??[]):(lookups?.sites??[])} parentId={customer?.id??(customerId||undefined)} onchange={id=>{if(kind==='memorial')gravePlotId=id;else siteId=id;}}/></label></div></details>
      <div class="begin">
        <div class="start-method" role="group" aria-label="Wie möchten Sie beginnen?"><button type="button" aria-pressed={method==='dimensions'} onclick={()=>method='dimensions'}>Mit Maßen</button><button type="button" aria-pressed={method==='source'} onclick={()=>method='source'}>Mit Plan / Foto</button></div>
        <button class="btn primary large" type="submit" disabled={creating||!canEdit}>{creating?'Wird angelegt …':'Planung beginnen'}{#if !creating}<Icon name="chevron" size={16}/>{/if}</button>
      </div>
      <p class="start-hint">{[method==='source'?'Maße tragen Sie später am Bild ein.':values.complete?`${kind==='memorial'?'Der Stein':isRoom?'Der Raum':'Die Platte'} liegt danach mit diesen Maßen im Plan.`:needed.some(key=>m[key].trim())?'Fehlende Maße fragt das Studio im nächsten Schritt ab.':'',kind==='room_plan'?'Die Modelle sind Beispiele, Ihre Planung beginnt leer.':''].filter(Boolean).join(' ')}</p>
    </div>
  </form>
</section>

<style>
  .studio-entry { scroll-margin-top: calc(var(--topbar) + 12px); container: entry / inline-size; margin-bottom: 40px; }
  .entry-intro { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; margin-bottom: 20px; }
  .entry-types { display: flex; gap: 4px; padding: 4px; border-radius: var(--radius-panel); background: var(--well); }
  .entry-types button { min-height: 52px; padding: 6px 18px; border-radius: var(--radius-control); color: var(--muted); font-weight: 600; line-height: 1.3; text-align: left; }
  .entry-types small { display: block; font-weight: 400; }
  .entry-types button[aria-pressed=true], .start-method button[aria-pressed=true] { background: var(--surface-raised); box-shadow: var(--contact); color: var(--ink); }
  .project-form { display: grid; grid-template: 'sheet shelf' auto 'sheet details' 1fr / minmax(360px, 5fr) minmax(0, 8fr); gap: 20px 36px; align-items: start; }
  .shelf { grid-area: shelf; } .sheet-side { grid-area: sheet; } .details { grid-area: details; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }

  /* Blanks standing on the bench: no boxes, their own shadow holds them. */
  .shelf { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 14px 4px; }
  .blank { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 4px 2px 8px; border-radius: var(--radius-control); cursor: pointer; }
  .blank input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .blank-picture { display: block; }
  .blank img { display: block; width: 100%; height: auto; }
  .blank-name { margin-inline: -2px; padding-top: 5px; color: var(--muted); font-size: var(--type-note); letter-spacing: -.02em; line-height: 1.25; text-align: center; hyphens: manual; overflow-wrap: normal; }
  .blank.chosen { background: var(--surface-raised); box-shadow: 0 0 0 2px var(--forest), var(--contact); }
  .blank.chosen .blank-name { color: var(--ink); font-weight: 600; }
  .blank:has(input:focus-visible) { outline: 2px solid var(--forest); outline-offset: 4px; }
  @media (hover: hover) { .blank:not(.chosen):hover { background: var(--wash); } .blank:not(.chosen):hover .blank-name { color: var(--ink); } }
  .room_plan .shelf { grid-template: repeat(2, minmax(0, 1fr)) / 2fr 1.12fr 1.12fr; gap: 8px; }
  .room_plan .blank:nth-child(2) { grid-row: 1 / 3; }
  .room_plan .blank-picture { flex: 1; min-height: 128px; }
  .room_plan .blank img { position: absolute; inset: 6px 6px 34px; width: calc(100% - 12px); height: calc(100% - 40px); object-fit: contain; object-position: 50% 60%; }

  /* The sheet stays white in dark mode, like every sheet in the studio. */
  .sheet { position: relative; aspect-ratio: var(--ratio); border-radius: 3px; background: #fcfcfd; box-shadow: var(--cast); color-scheme: light; color: var(--ink); }
  .sheet :global(.plan-image) { transition: none; }
  .dims { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .dims path { fill: none; stroke: #5b605d; stroke-width: 1px; vector-effect: non-scaling-stroke; }
  .dims .tick { stroke: #1d1f1e; stroke-width: 1.6px; }
  .rule rect { fill: #f0d48d; stroke: #a88742; stroke-width: .8px; vector-effect: non-scaling-stroke; }
  .rule path { stroke: #54410f; }
  .rule text { fill: #6c6a63; font-family: Inter, sans-serif; font-variant-numeric: tabular-nums; }
  .measure { position: absolute; display: grid; grid-template-columns: 1fr auto; align-items: baseline; width: 100px; padding: 4px 9px 0; transform: translate(-50%, -50%); border-radius: var(--radius-control); background: #fff; box-shadow: 0 0 0 1px var(--field-edge); cursor: text; }
  .measure.up { transform: translate(-100%, -50%); margin-left: 14px; }
  .measure:focus-within { box-shadow: 0 0 0 2px var(--forest); }
  .measure > span { grid-column: 1 / -1; color: var(--muted); font-size: var(--type-note); line-height: 1.2; }
  .measure i, .further label i { color: var(--muted); font-size: var(--type-note); font-style: normal; }
  .measure :global(input) { width: 100%; min-height: 32px; padding: 0 5px 2px 0; border: 0; outline: 0; background: transparent; font-size: 1.125rem; font-weight: 600; }
  .measure :global(.length-error) { position: absolute; top: calc(100% + 6px); left: 0; z-index: 2; width: 220px; margin: 0; padding: 8px 10px; border-radius: var(--radius-control); background: var(--danger-wash); }
  .sheet-units { position: absolute; top: 4px; left: 8px; display: flex; }
  .sheet-units button { min-width: 44px; min-height: 44px; padding: 0 8px; border-radius: var(--radius-mark); color: var(--muted); font-size: var(--type-note); }
  .sheet-units button[aria-pressed=true] { color: var(--ink); font-weight: 600; box-shadow: inset 0 -2px 0 var(--forest); border-radius: 0; }
  .sheet-problem { position: absolute; inset: 40% 10% auto; color: var(--danger); text-align: center; }
  .source-sheet { display: grid; place-content: center; justify-items: center; gap: 18px; height: 100%; padding: 24px; text-align: center; }
  .source-sheet svg { width: min(100%, 300px); }
  .source-sheet path { fill: none; stroke: #8f8d85; stroke-width: 1.5; stroke-linejoin: round; } .source-sheet .photo { fill: #ececf0; stroke: none; } .source-sheet .mark { stroke: var(--forest); stroke-width: 2; }
  .source-sheet p { max-width: 34ch; }
  .proposal { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 14px; margin-top: 10px; font-size: var(--type-note); }
  .proposal button { min-height: 44px; color: var(--forest); font-weight: 600; } @media (hover: hover) { .proposal button:hover { text-decoration: underline; text-underline-offset: 4px; } }
  .sheet :global(input::placeholder), .further :global(input::placeholder) { color: var(--muted); font-weight: 400; opacity: 1; }
  .tiny-note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; margin-top: 14px; color: var(--ink); }
  .further { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 14px 16px; margin-top: 12px; }
  .further label { flex: 0 0 84px; } .further.rooms label { flex-basis: 112px; }
  .further label > span { display: block; margin-bottom: 5px; color: var(--muted); font-size: var(--type-note); }
  .further :global(input) { min-height: 44px; border-color: var(--field-edge); background: var(--input-surface); font-size: 1rem; }
  .usual { display: flex; flex: 1 1 100%; flex-wrap: wrap; gap: 5px 6px; order: -1; }
  .usual span { flex: 0 0 100%; color: var(--muted); font-size: var(--type-note); }
  .usual button { min-height: 44px; padding: 4px 13px; border-radius: var(--radius-control); background: var(--wash); font-size: var(--type-note); font-variant-numeric: tabular-nums; }
  .usual button[aria-pressed=true] { background: var(--surface-raised); box-shadow: inset 0 0 0 2px var(--forest); font-weight: 600; }
  @media (hover: hover) { .usual button:not([aria-pressed=true]):hover, .entry-types button:not([aria-pressed=true]):hover, .start-method button:not([aria-pressed=true]):hover { color: var(--ink); background: var(--line-soft); } }

  .naming { display: grid; grid-template: 'a b' auto 'c d' auto / minmax(0, 3fr) minmax(0, 2fr); gap: 6px 16px; }
  .naming .named { font-weight: 550; } .naming > :nth-child(2) { grid-row: 2; grid-column: 1; }
  .naming > :nth-child(n + 4) { grid-row: 2; grid-column: 2; }
  .naming input, .naming select, .naming :global(.select-control) { width: 100%; min-width: 0; min-height: 48px; }
  .naming input { padding: 11px 13px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); color: var(--ink); }
  .naming input:focus { border-color: var(--forest); outline: 2px solid var(--forest); outline-offset: 1px; }
  .project-associations { margin-top: 14px; border-block: 1px solid var(--line); }
  .project-associations summary { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 48px; font-weight: 550; } .project-associations summary span { color: var(--muted); font-weight: 400; overflow-wrap: break-word; text-align: right; }
  .project-associations > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px 16px; padding: 4px 0 18px; } .project-associations label { display: grid; gap: 6px; min-width: 0; font-weight: 550; }
  .begin { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 18px; }
  .start-method { display: flex; gap: 4px; padding: 4px; border-radius: var(--radius-panel); background: var(--well); }
  .start-method button { min-height: 48px; padding: 6px 16px; border-radius: var(--radius-control); color: var(--muted); font-weight: 550; }
  .begin .btn { flex: 1 1 220px; max-width: 320px; }
  .start-hint { margin-top: 12px; font-size: var(--type-note); }

  @container entry (max-width: 860px) {
    .project-form { grid-template: 'shelf' auto 'sheet' auto 'details' auto / minmax(0, 1fr); gap: 20px; }
    .shelf { display: flex; gap: 4px; margin-inline: -14px; padding: 4px 14px 8px; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding: 14px; scrollbar-width: thin; }
    .blank { flex: 0 0 104px; scroll-snap-align: start; }
    .room_plan .shelf { display: flex; } .room_plan .blank { flex-basis: 158px; } .room_plan .blank-picture { flex: none; height: 128px; }
    .sheet { max-width: 620px; margin-inline: auto; }
    .further, .tiny-note, .proposal { max-width: 620px; margin-inline: auto; }
  }
  @container entry (max-width: 560px) {
    .entry-intro { display: block; } .entry-types { margin-top: 14px; } .entry-types button { flex: 1; padding-inline: 12px; }
    .naming { display: flex; flex-direction: column; gap: 6px; } .naming > :nth-child(3) { margin-top: 8px; }
    .measure { width: 88px; padding-inline: 7px; }
    /* The units get a strip of their own above the drawing; on a small sheet the stone reaches up to them. */
    .sheet { margin-top: 44px; border-top-left-radius: 0; border-top-right-radius: 0; box-shadow: none; }
    .sheet::before { content: ''; position: absolute; inset: -44px 0 100%; border-radius: 14px 14px 0 0; background: inherit; }
    .sheet-units { top: -44px; }
    .begin { flex-direction: column; align-items: stretch; } .start-method button { flex: 1; } .begin .btn { max-width: none; flex: none; }
  }
</style>
