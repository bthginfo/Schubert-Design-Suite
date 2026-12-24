<script lang="ts">
  import {reportLengthValidity} from '#lib/client/length-validation.ts';
  import LengthInput from './LengthInput.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {onMount,tick,untrack} from 'svelte';
  import {invalidateAll} from '$app/navigation';
  import type {DesignSnapshot,DesignOperation,DesignElement,Measure} from '@schubert/contracts';
  import {calibrateReference,sourcePointToMm,parseMillimetres,targetMeasure,mm,D,worldMatrix,worldPoint,applyMatrix,inverseRigidMatrix,lengthInput,type PlanReference,type SourcePoint} from '@schubert/geometry';
  import {request} from '#lib/client/api.ts';
  import {uploadOriginal} from '#lib/client/uploads.ts';
  import Icon from '../Icon.svelte';
  import StageDialog from './StageDialog.svelte';
  import FileDrop from './FileDrop.svelte';
  const units=usePlanningUnits();
  /** Lays a sketch, a floor plan or a photo under the plan: choose the picture, give it a scale by two known lengths, trace from it. */
  let{snapshot,documents=[],referenceId='',initialSourceVersion='',disabled=false,onapply,onclose}:{snapshot:DesignSnapshot;documents?:any[];referenceId?:string;initialSourceVersion?:string;disabled?:boolean;onapply:(operations:DesignOperation[],id?:string)=>void;onclose:()=>void}=$props();
  type Axis='x'|'y'|'control';type Tool=Axis|'wall'|'opening'|'text';type Line={a:SourcePoint;b:SourcePoint};
  type Segment=Line&{axis:Axis;length:string};
  let step=$state<'picture'|'scale'|'take'>('picture'),sourceVersion=$state(''),pageIndex=$state(1),sourceKind:PlanReference['sourceKind']=$state('pdf_plan'),title=$state('Vorlage'),preview:any=$state(null),busy=$state(false),error=$state(''),notice=$state(''),localReferenceId=$state(''),segments:Segment[]=$state([]),tool=$state<Tool>('x'),trace:Line|null=$state(null),tolerance=$state(''),orthogonal=$state(false),opacity=$state(.35),height=$state(''),thickness=$state(''),wallId=$state(''),openingWidth=$state(''),openingHeight=$state(''),selectedText=$state(''),importedValue=$state(''),importUnit=$state(''),attempts=$state(0),imageWidth=$state(0),imageHeight=$state(0),search=$state('');
  let waiting=$state<{name:string;version:string}|null>(null),looks=$state(0);
  const kinds:{key:PlanReference['sourceKind'];name:string}[]=[{key:'pdf_plan',name:'PDF-Plan'},{key:'scan',name:'Scan'},{key:'sketch',name:'Skizze'},{key:'room_photo',name:'Foto'}];
  const existing=$derived(snapshot.elements.find(e=>e.id===(localReferenceId||referenceId)&&e.kind==='plan_reference') as PlanReference|undefined);
  const sources=$derived(documents.filter(d=>['application/pdf','image/png','image/jpeg','image/webp','image/tiff'].includes(d.mime_type)));
  const source=$derived(sources.find(d=>(d.version_id??d.id)===sourceVersion));
  const found=$derived(sources.filter(d=>String(d.name??'').toLowerCase().includes(search.trim().toLowerCase())));
  const own=$derived(found.filter(d=>d.entity_id===snapshot.planningProjectId)),others=$derived(found.filter(d=>d.entity_id!==snapshot.planningProjectId));
  const previewUrl=$derived((preview?.document_id&&(preview.previewDocumentVersionId??preview.document_version_id)?'/api/v1/documents/'+preview.document_id+'/download?version='+(preview.previewDocumentVersionId??preview.document_version_id)+'&inline=1':preview?.preview_url)??(existing?.previewDocumentId?`/api/v1/documents/${existing.previewDocumentId}/download?version=${existing.previewDocumentVersionId}&inline=1`:null));
  const originalUrl=$derived(source?`/api/v1/documents/${source.document_id}/download?version=${source.version_id??source.id}&inline=1`:existing?`/api/v1/documents/${existing.sourceDocumentId}/download?version=${existing.sourceDocumentVersionId}&inline=1`:null);
  const walls=$derived(snapshot.elements.filter(e=>e.kind==='wall')),pdf=$derived(source?.mime_type==='application/pdf'||!source&&existing?.sourceKind==='pdf_plan');
  const shown=$derived(!!previewUrl&&!!imageWidth&&!!imageHeight),preparing=$derived(['pending','running','retry'].includes(preview?.status)),photo=$derived.by(()=>sourceKind==='room_photo');
  const has=(axis:Axis)=>segments.find(s=>s.axis===axis);
  onMount(()=>{
    if(existing){sourceVersion=existing.sourceDocumentVersionId;pageIndex=existing.pageIndex+1;sourceKind=existing.sourceKind;title=existing.label;opacity=existing.opacity;tolerance=existing.calibration.toleranceMm;orthogonal=existing.calibration.orthogonalAxesDeclared;segments=existing.calibration.segments.map(s=>({...s,length:snapshot.measurements[s.lengthMeasureId]?.valueMm??''}));imageWidth=existing.widthPx;imageHeight=existing.heightPx;step=calibrateReference(snapshot,existing).usable?'take':'scale';tool=step==='take'?'wall':'x';}
    else if(initialSourceVersion)pick(initialSourceVersion);
  });
  $effect(()=>{const id=preview?.job_id,status=preview?.status;if(!id||!['pending','running','retry'].includes(status)||attempts>=15)return;let active=true;const timer=setTimeout(async()=>{try{const next=await request(`/api/v1/planning/source-preview/${id}`,undefined,'GET');if(active){preview=next;attempts++;ready(next);}}catch(problem){if(active)error=(problem as Error).message;}},Math.min(20000,3000*1.5**attempts));return()=>{active=false;clearTimeout(timer);};});
  // A new file is checked first; a few glances with growing pauses, then a button.
  $effect(()=>{if(!waiting||looks>=5)return;const timer=setTimeout(()=>void lookAgain(),3000*1.7**looks);return()=>clearTimeout(timer);});
  $effect(()=>{const arrived=waiting?.version&&sources.some(d=>(d.version_id??d.id)===waiting!.version)?waiting.version:'';if(arrived)untrack(()=>{waiting=null;pick(arrived);});});
  async function lookAgain(){looks++;try{await invalidateAll();}catch(problem){error=(problem as Error).message;}}
  function ready(next:any){if(!next?.width||!next?.height||next.status&&!['completed','available'].includes(next.status))return;imageWidth=next.width;imageHeight=next.height;if(step==='picture'){step='scale';tool='x';}}
  /** Choosing a file shows it at once; nothing is stored in the plan by that. */
  function pick(version:string){sourceVersion=version;pageIndex=1;setSource();if(!disabled)void loadPreview();}
  function setSource(){preview=null;localReferenceId='';segments=[];trace=null;imageWidth=imageHeight=0;error='';notice='';const chosen=sources.find(d=>(d.version_id??d.id)===sourceVersion);if(chosen){title=chosen.name??'Vorlage';sourceKind=chosen.mime_type==='application/pdf'?'pdf_plan':'scan';}}
  function turnTo(page:number){if(!Number.isInteger(page)||page<1||page>10000||page===pageIndex&&shown)return;pageIndex=page;segments=[];trace=null;imageWidth=imageHeight=0;preview=null;void loadPreview();}
  function another(){sourceVersion='';setSource();step='picture';}
  async function upload(file:File){error='';busy=true;try{const result=await uploadOriginal(file,'planning_project',snapshot.planningProjectId);waiting={name:file.name,version:result.current_version_id??result.document?.current_version_id??''};looks=0;await invalidateAll();}catch(problem){error=(problem as Error).message;}finally{busy=false;}}
  async function loadPreview(){if(!sourceVersion)return;busy=true;error='';attempts=0;const wanted=sourceVersion+':'+pageIndex;try{const next=await request('/api/v1/planning/source-preview',{document_version_id:sourceVersion,page_index:Number(pageIndex)-1});if(wanted!==sourceVersion+':'+pageIndex)return;preview=next;ready(next);}catch(problem){if(wanted===sourceVersion+':'+pageIndex)error=(problem as Error).message;}finally{busy=false;}}

  $effect(()=>{void step;void tick().then(()=>{for(let box=document.getElementById('source-controls')?.parentElement;box&&box.tagName!=='DIALOG';box=box.parentElement)box.scrollTop=0;});});

  // Drawing on the picture: pull a line, or tap its two ends. Ends stay movable, also with the arrow keys.
  let sheet:SVGSVGElement|undefined=$state(),sheetWidth=$state(0),zoom=$state(1),grip:'a'|'b'|null=$state(null),spot:SourcePoint|null=$state(null),spotLeft=$state(false),started=false;
  const u=$derived(sheetWidth?imageWidth/sheetWidth:1);
  const line=$derived<Line|null>(tool==='text'?null:tool==='wall'||tool==='opening'?trace:has(tool)??null);
  const drawable=$derived(!disabled&&shown&&(step==='scale'&&!photo||step==='take'&&tool!=='text'));
  const point=(event:PointerEvent):SourcePoint=>{const rect=sheet!.getBoundingClientRect(),clamp=(value:number,max:number)=>Math.min(max,Math.max(0,value));return{xPx:mm(clamp((event.clientX-rect.left)/rect.width*imageWidth,imageWidth)),yPx:mm(clamp((event.clientY-rect.top)/rect.height*imageHeight,imageHeight))};};
  const apart=(l:Line)=>Math.hypot(Number(l.a.xPx)-Number(l.b.xPx),Number(l.a.yPx)-Number(l.b.yPx));
  function setLine(next:Line){notice='';if(tool==='wall'||tool==='opening')trace=next;else if(tool!=='text'){const axis=tool,old=has(axis);segments=[...segments.filter(s=>s.axis!==axis),{axis,...next,length:old?.length??''}];}}
  function down(event:PointerEvent){
    if(event.button!==0||!drawable)return;event.preventDefault();const p=point(event),end=(event.target as Element).closest('[data-end]')?.getAttribute('data-end') as 'a'|'b'|null;
    sheet!.setPointerCapture(event.pointerId);spot=p;look(event);
    if(end){grip=end;return;}
    if(started&&line){started=false;grip='b';setLine({a:line.a,b:p});return;}
    started=false;grip='b';setLine({a:p,b:p});
  }
  function move(event:PointerEvent){if(!grip||!line)return;const p=point(event);spot=p;look(event);setLine(grip==='a'?{a:p,b:line.b}:{a:line.a,b:p});}
  function up(){if(!grip)return;grip=null;spot=null;if(!line)return;if(apart(line)<u*6){started=true;return;}finish();}
  function look(event:PointerEvent){const rect=sheet!.closest('.board')!.getBoundingClientRect();spotLeft=event.clientX-rect.left>rect.width/2;}
  function finish(){started=false;if(step==='scale'&&matchMedia('(pointer: fine)').matches)void tick().then(()=>document.getElementById('source-length-'+tool)?.focus());}
  function nudge(event:KeyboardEvent,end:'a'|'b'){const by=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]} as Record<string,number[]>)[event.key];if(!by||!line||disabled)return;event.preventDefault();const far=event.shiftKey?10:1,p=line[end],next={xPx:mm(Math.min(imageWidth,Math.max(0,Number(p.xPx)+by[0]!*far))),yPx:mm(Math.min(imageHeight,Math.max(0,Number(p.yPx)+by[1]!*far)))};setLine(end==='a'?{a:next,b:line.b}:{a:line.a,b:next});}
  const byNumbers=()=>setLine({a:{xPx:mm(imageWidth*.25),yPx:mm(imageHeight*.5)},b:{xPx:mm(imageWidth*.75),yPx:mm(imageHeight*.5)}});
  function typed(end:'a'|'b',part:'xPx'|'yPx',value:string){if(line&&value.trim()&&Number.isFinite(Number(value.replace(',','.'))))setLine({...line,[end]:{...line[end],[part]:mm(value.replace(',','.'))}});}
  function select(next:Tool){tool=next;trace=null;started=false;error='';}
  const drawn=$derived.by(()=>[...segments.map(s=>({key:s.axis as Tool,a:s.a,b:s.b,text:s.length?lengthInput(s.length,units.unit)+' '+units.unit:''})),...(trace?[{key:tool,...trace,text:''}]:[])].filter(item=>step==='scale'||!['x','y','control'].includes(item.key)));

  function draft(){
    const sourceId=source?.document_id??existing?.sourceDocumentId,sourceHash=preview?.sourceHash??source?.content_hash??existing?.sourceHash;
    const previewVersion=preview?.previewDocumentVersionId??preview?.document_version_id??existing?.previewDocumentVersionId,previewId=preview?.document_id??existing?.previewDocumentId,previewHash=preview?.previewHash??existing?.previewHash;
    if(!sourceId||!sourceHash||!sourceVersion||!previewVersion||!previewId||!previewHash||!imageWidth||!imageHeight)throw new Error('Das Bild ist noch nicht fertig vorbereitet.');
    const measurements:Record<string,Measure>={},calibrationSegments=segments.map(s=>{const length=parseMillimetres(s.length);if(length===null||new D(length).lte(0))throw new Error(s.axis==='control'?'Es fehlt noch die Länge der Kontrolle.':s.axis==='y'?'Es fehlt noch die Länge quer dazu.':'Es fehlt noch die Länge der ersten Strecke.');const id=crypto.randomUUID();measurements[id]={...targetMeasure(length),origin:'import',isEstimated:true,evidenceVersionId:sourceVersion};return{axis:s.axis,a:s.a,b:s.b,lengthMeasureId:id};});
    // Without a line there is nothing to deviate from; 0 is the strictest value and admits no scale by itself.
    const tol=tolerance.trim()||segments.length?parseMillimetres(tolerance):'0';if(tol===null||new D(tol).lt(0))throw new Error('Wählen Sie noch, wie viel die Kontrolle abweichen darf.');
    const reference:PlanReference={id:existing?.id??crypto.randomUUID(),label:title,parentId:existing?.parentId??snapshot.frames[0].id,phase:'existing',locked:false,sourceEvidenceVersionIds:[sourceVersion],kind:'plan_reference',transform:existing?.transform??{position:{xMm:'0',yMm:'0',zMm:'0'},rotationDeg:{x:'0',y:'0',z:'0'}},sourceDocumentId:sourceId,sourceDocumentVersionId:sourceVersion,sourceHash,previewDocumentId:previewId,previewDocumentVersionId:previewVersion,previewHash,pageIndex:Number(pageIndex)-1,widthPx:imageWidth,heightPx:imageHeight,sourceKind,calibration:{segments:calibrationSegments,toleranceMm:tol,orthogonalAxesDeclared:orthogonal,reviewStatus:'unreviewed'},opacity};
    const temporary={...snapshot,measurements:{...snapshot.measurements,...measurements},elements:[...snapshot.elements.filter(e=>e.id!==reference.id),reference]};return{reference,measurements,temporary,report:calibrateReference(temporary,reference)};
  }
  const length=(value:string)=>`${lengthInput(value,units.unit)}\u00a0${units.unit}`;
  /** The length stands on a small plate beyond one end of its line: the middle belongs to the figure in the plan itself, the ends to the fingers. */
  type Plate={x:number;y:number;w:number;h:number};
  const plate=(l:Line,text:string,taken:Plate[]):Plate=>{
    const ax=Number(l.a.xPx),ay=Number(l.a.yPx),bx=Number(l.b.xPx),by=Number(l.b.yPx),long=Math.hypot(bx-ax,by-ay)||1,dx=(bx-ax)/long,dy=(by-ay)/long,w=u*(text.length*9.4+20),h=u*28;
    const along=Math.abs(dx)*w/2+Math.abs(dy)*h/2+u*16,across=Math.abs(dy)*w/2+Math.abs(dx)*h/2+u*16,back=along-u*4;let nx=dy,ny=-dx;if(((ax+bx)/2-imageWidth/2)*nx+((ay+by)/2-imageHeight/2)*ny<0){nx=-nx;ny=-ny;}
    const first=dx+dy<0?1:0,ends=[[ax,ay,-1],[bx,by,1]] as const,order=[ends[first]!,ends[1-first]!];
    const spots=[...order.map(([x,y,out])=>[x+dx*out*along,y+dy*out*along] as const),...[1,-1].flatMap(side=>order.map(([x,y,out])=>[x-dx*out*back+nx*side*across,y-dy*out*back+ny*side*across] as const))];
    const inside=([x,y]:readonly[number,number])=>x>=w/2&&y>=h/2&&x<=imageWidth-w/2&&y<=imageHeight-h/2,free=([x,y]:readonly[number,number])=>taken.every(t=>Math.abs(t.x-x)>=(t.w+w)/2||Math.abs(t.y-y)>=(t.h+h)/2),keep=(value:number,half:number,max:number)=>Math.min(Math.max(value,half),Math.max(half,max-half));
    const [x,y]=spots.find(spot=>inside(spot)&&free(spot))??spots.find(inside)??[keep(spots[2]![0],w/2,imageWidth),keep(spots[2]![1],h/2,imageHeight)];
    return{x,y,w,h};
  };
  /** One after the other, so that no plate covers another one or an end that can be taken hold of. */
  const plates=$derived.by(()=>{const taken:Plate[]=drawn.flatMap(item=>[item.a,item.b].map(p=>({x:Number(p.xPx),y:Number(p.yPx),w:u*28,h:u*28}))),placed:Record<string,Plate>={};for(const item of drawn)if(item.text)taken.push(placed[item.key]=plate(item,item.text,taken));return placed;});
  /** The outcome in one sentence, while the lines are being drawn. */
  const verdict=$derived.by<{ok:boolean;text:string}>(()=>{
    if(!shown)return{ok:false,text:''};
    if(photo)return{ok:false,text:'Ein schräg aufgenommenes Foto hat keinen einheitlichen Maßstab. Es bleibt als Bild bei der Planung.'};
    if(!has('x'))return{ok:false,text:'Es fehlt noch eine Strecke, deren Länge Sie kennen.'};
    if(!has('x')!.length.trim())return{ok:false,text:'Es fehlt noch die Länge der ersten Strecke.'};
    if(!has('control'))return{ok:false,text:'Es fehlt noch die zweite Strecke zur Kontrolle.'};
    try{const {report,reference}=draft();
      if(report.usable)return{ok:true,text:`Passt. Die Kontrolle weicht ${length(report.controlErrorMm!)} ab.`};
      const reason=report.reasons[0]??'';
      return{ok:false,text:/weicht um/.test(reason)?`Passt noch nicht: Die Kontrolle weicht ${length(report.controlErrorMm!)} ab, erlaubt sind ${length(reference.calibration.toleranceMm)}. Prüfen Sie Längen und Enden.`:/rechtwinklig/.test(reason)?'Bestätigen Sie noch, dass beide Richtungen im rechten Winkel stehen.':/unabhängig/.test(reason)?'Die Kontrolle muss eine andere Strecke sein als die erste.':/zu kurz/.test(reason)?'Die Strecke ist zu kurz. Zeichnen Sie eine längere.':reason};
    }catch(problem){return{ok:false,text:(problem as Error).message};}
  });
  const skew=$derived.by(()=>{if(!verdict.ok)return'';try{return Number(draft().report.scaleDifferencePercent)>1?'Das Bild ist in einer Richtung gestreckt. Beide Richtungen werden getrennt gerechnet; prüfen Sie wichtige Maße am Original.':'';}catch{return'';}});
  function saveReference(){if(!reportLengthValidity(document.getElementById('source-controls')))return;error='';try{const d=draft();const ops:DesignOperation[]=existing?[{type:'set_plan_calibration',elementId:existing.id,calibration:d.reference.calibration,opacity,measurements:d.measurements}]:[{type:'add_element',element:d.reference,measurements:d.measurements}];onapply(ops,d.reference.id);localReferenceId=d.reference.id;notice=d.report.usable?'Das Bild liegt jetzt im richtigen Maßstab unter dem Plan.':'Das Bild ist bei der Planung gespeichert, noch ohne Maßstab.';step='take';select(d.report.usable&&snapshot.kind==='room_plan'?'wall':'text');}catch(problem){error=(problem as Error).message;}}
  const scaled=$derived(!!existing&&calibrateReference(snapshot,existing).usable);
  function localPoint(p:SourcePoint){if(!existing)throw new Error('Legen Sie das Bild zuerst unter den Plan.');const point=sourcePointToMm(snapshot,existing,p),world=applyMatrix(point,worldMatrix(snapshot,existing.id));return applyMatrix(world,inverseRigidMatrix(worldMatrix(snapshot,snapshot.frames[0].id)));}
  const base=(kind:DesignElement['kind'],label:string)=>({id:crypto.randomUUID(),label,parentId:snapshot.frames[0].id,phase:'existing' as const,locked:false,sourceEvidenceVersionIds:[existing!.sourceDocumentVersionId],kind});
  function adoptWall(){if(!reportLengthValidity(document.getElementById('source-controls')))return;error='';try{if(!trace||!existing)throw new Error('Ziehen Sie zuerst eine Linie entlang der Wand.');const a=localPoint(trace.a),b=localPoint(trace.b);if(new D(a.xMm).eq(b.xMm)&&new D(a.yMm).eq(b.yMm))throw new Error('Anfang und Ende der Wand müssen verschieden sein.');const h=height.trim()?parseMillimetres(height):null,t=thickness.trim()?parseMillimetres(thickness):null;if(height.trim()&&h===null||thickness.trim()&&t===null)throw new Error('Höhe und Stärke der Wand bitte als Zahl eingeben.');
      const fresh:DesignElement[]=[],nodes=[a,b].map((point,i)=>{const found=snapshot.elements.find(n=>n.kind==='node'&&n.parentId===snapshot.frames[0].id&&new D(n.point.xMm).minus(point.xMm).abs().lte('0.01')&&new D(n.point.yMm).minus(point.yMm).abs().lte('0.01')&&new D(n.point.zMm).minus(point.zMm).abs().lte('0.01'));if(found)return found;const node={...base('node',`Import · Wandknoten ${i+1}`),kind:'node' as const,point};fresh.push(node);return node;}),id=crypto.randomUUID(),heightId=crypto.randomUUID(),coreId=crypto.randomUUID(),lengthId=crypto.randomUUID();
      const imported=(value:string|null):Measure=>({...targetMeasure(value),origin:'import',isEstimated:true,evidenceVersionId:existing!.sourceDocumentVersionId});const far=mm(Math.hypot(Number(b.xMm)-Number(a.xMm),Number(b.yMm)-Number(a.yMm)));
      const wall:DesignElement={...base('wall','Import · Wand'),id,kind:'wall',startNodeId:nodes[0].id,endNodeId:nodes[1].id,heightMeasureId:heightId,coreThicknessMeasureId:coreId,layers:[]};
      const dimension:DesignElement={...base('dimension','Import · ungeprüfte Wandlänge'),kind:'dimension',refs:nodes.map(n=>({elementId:n.id,feature:'point'})),measureId:lengthId,mode:'driving',offsetMm:'0'};
      onapply([...fresh.map(element=>({type:'add_element' as const,element})),{type:'add_element',element:wall,measurements:{[heightId]:imported(h),[coreId]:imported(t),[lengthId]:imported(far)}},{type:'add_element',element:dimension}],id);trace=null;notice=`Wand mit ${length(far)} übernommen. Bitte vor Ort nachmessen.`;
    }catch(problem){error=(problem as Error).message;}}
  function adoptOpening(){if(!reportLengthValidity(document.getElementById('source-controls')))return;error='';try{if(!existing||!trace)throw new Error('Ziehen Sie zuerst eine Linie über die Öffnung.');const wall=snapshot.elements.find(e=>e.id===wallId&&e.kind==='wall');if(wall?.kind!=='wall')throw new Error('Wählen Sie die Wand, in der die Öffnung liegt.');const a=worldPoint(snapshot,wall.startNodeId),b=worldPoint(snapshot,wall.endNodeId),long=Math.hypot(Number(b.xMm)-Number(a.xMm),Number(b.yMm)-Number(a.yMm));if(!long)throw new Error('Diese Wand hat noch keine Länge.');const p=applyMatrix(localPoint(trace.a),worldMatrix(snapshot,snapshot.frames[0].id)),q=applyMatrix(localPoint(trace.b),worldMatrix(snapshot,snapshot.frames[0].id)),ux=(Number(b.xMm)-Number(a.xMm))/long,uy=(Number(b.yMm)-Number(a.yMm))/long,s=[p,q].map(v=>(Number(v.xMm)-Number(a.xMm))*ux+(Number(v.yMm)-Number(a.yMm))*uy),off=mm(Math.min(...s)),width=openingWidth.trim()?parseMillimetres(openingWidth):mm(Math.abs(s[1]-s[0])),h=openingHeight.trim()?parseMillimetres(openingHeight):null;if(width===null||new D(width).lte(0))throw new Error('Die lichte Breite fehlt noch.');
      const allowance=Math.max(Number(existing.calibration.toleranceMm),Number(snapshot.measurements[wall.coreThicknessMeasureId]?.valueMm??0)/2)+.01;if([p,q].some(v=>Math.abs((Number(v.xMm)-Number(a.xMm))*uy-(Number(v.yMm)-Number(a.yMm))*ux)>allowance))throw new Error('Die Linie liegt nicht auf der gewählten Wand.');
      const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()],measurements=Object.fromEntries([off,width,h,'0'].map((v,i)=>[ids[i],{...targetMeasure(v),origin:'import' as const,isEstimated:true,evidenceVersionId:existing!.sourceDocumentVersionId}]));const element:DesignElement={...base('opening','Import · Öffnung'),kind:'opening',wallId:wall.id,openingType:'door',offsetAlongWallMeasureId:ids[0],widthMeasureId:ids[1],heightMeasureId:ids[2],sillHeightMeasureId:ids[3],hingeSide:null,openingDirection:'none'};onapply([{type:'add_opening',element,measurements}],element.id);trace=null;notice=`Öffnung mit ${length(width)} Breite übernommen. Anschlag und Öffnungsrichtung sind noch offen.`;
    }catch(problem){error=(problem as Error).message;}}
  function adoptText(){error='';try{if(!existing||!selectedText.trim())throw new Error('Tippen Sie zuerst eine Zahl im Bild an oder schreiben Sie ab, was dort steht.');const raw=parseMillimetres(importedValue);if(raw===null)throw new Error('Geben Sie das Maß als Zahl ein.');if(!importUnit)throw new Error('Wählen Sie noch die Einheit, in der das Maß im Bild steht.');const value=mm(new D(raw).times(importUnit==='m'?1000:importUnit==='cm'?10:1)),id=crypto.randomUUID(),measurement={...targetMeasure(value),origin:'import' as const,isEstimated:true,evidenceVersionId:existing.sourceDocumentVersionId};const element:DesignElement={...base('dimension',`Quelle: ${selectedText.slice(0,200)}`),kind:'dimension',refs:[{elementId:existing.id,feature:'imported_measure_text'}],measureId:id,mode:'driving',offsetMm:'0'};onapply([{type:'add_element',element,measurements:{[id]:measurement}}],element.id);notice=`Maß ${length(value)} übernommen. Ihr Aufmaß bleibt unverändert.`;selectedText='';importedValue='';}catch(problem){error=(problem as Error).message;}}
  function chooseText(text:any){selectedText=text.text;const number=String(text.text).match(/\d+(?:[.,]\d+)?/)?.[0];if(number&&!importedValue)importedValue=number;}
  const stepName={picture:'Bild',scale:'Maßstab',take:'Übernehmen'} as const;
  const guide=$derived(!drawable?'':started?'Jetzt das andere Ende antippen':line?'Enden lassen sich noch verschieben':tool==='control'?'Zweite Strecke einzeichnen':tool==='y'?'Strecke quer zur ersten einzeichnen':tool==='wall'?'Linie entlang der Wand ziehen':tool==='opening'?'Linie über die Öffnung ziehen':'Linie entlang der bekannten Strecke ziehen');
</script>

{#snippet file(item:any)}
  <button type="button" class="file" onclick={()=>pick(item.version_id??item.id)} {disabled}><span class="thumb">{#if item.entity_id===snapshot.planningProjectId&&item.mime_type!=='application/pdf'&&item.mime_type!=='image/tiff'}<img src={`/api/v1/document-versions/${item.version_id??item.id}/image`} alt="" loading="lazy" onerror={event=>(event.currentTarget as HTMLImageElement).remove()}/>{/if}<Icon name={item.mime_type==='application/pdf'?'file':'image'} size={20}/></span><span class="name">{item.name}<small>{item.mime_type==='application/pdf'?'PDF':'Bild'}</small></span></button>
{/snippet}
{#snippet strip(axis:Axis,mark:string,name:string,hint:string)}{@const own=segments.find(s=>s.axis===axis)}
  <div class={['strip',axis,{active:tool===axis}]}>
    <button type="button" class="aim" aria-pressed={tool===axis} onclick={()=>select(axis)} disabled={disabled}><i>{mark}</i><span><strong>{name}</strong><small>{own?'Eingezeichnet':hint}</small></span></button>
    {#if own}<div class="long"><label for={'source-length-'+axis}>Länge ({units.unit})</label><LengthInput id={'source-length-'+axis} bind:value={own.length} placeholder={units.unit} {disabled} onkeydown={event=>{if(event.key==='Enter'&&axis==='x'&&!has('control')){event.preventDefault();(event.currentTarget as HTMLInputElement).blur();select('control');}}}/><button type="button" class="drop" aria-label={name+' entfernen'} onclick={()=>{segments=segments.filter(s=>s.axis!==axis);select(axis);}} {disabled}><Icon name="trash" size={18}/></button></div>{/if}
  </div>
{/snippet}

{#snippet tools()}
  {#if guide}<p class="guide" aria-live="polite">{guide}</p>{/if}
  {#if pdf&&!existing}<div class="pages" role="group" aria-label="Seite im PDF"><button type="button" aria-label="Vorige Seite" disabled={pageIndex<=1||busy||disabled} onclick={()=>turnTo(pageIndex-1)}><Icon name="back" size={18}/></button><label>Seite<input type="number" min="1" max="10000" value={pageIndex} disabled={busy||disabled} onchange={event=>turnTo(Number(event.currentTarget.value))}/></label><button type="button" aria-label="Nächste Seite" disabled={busy||disabled} onclick={()=>turnTo(pageIndex+1)}><Icon name="arrow" size={18}/></button></div>{/if}
  <div class="zoom" role="group" aria-label="Größe des Bildes"><button type="button" aria-label="Kleiner" disabled={zoom<=1} onclick={()=>zoom=Math.max(1,zoom/1.5)}>−</button><button type="button" aria-label="Größer" disabled={zoom>=8} onclick={()=>zoom=Math.min(8,zoom*1.5)}>+</button></div>
{/snippet}

<StageDialog id="source-title" title="Skizze oder Foto unterlegen" locked={false} {onclose}>
  {#snippet lead()}<ol class="steps">{#each ['picture','scale','take'] as const as key,index}<li class:now={step===key}><button type="button" aria-current={step===key?'step':undefined} disabled={key==='picture'?!!existing:key==='scale'?!shown:!existing} onclick={()=>{if(key==='picture'){step=key;}else{step=key;select(key==='scale'?'x':scaled&&snapshot.kind==='room_plan'?'wall':'text');}}}><i>{index+1}</i><span>{stepName[key]}</span></button></li>{/each}</ol>{/snippet}
  {#snippet stage()}
    {#if shown}
      <div class="board"><div class="fit" style:--ratio={imageWidth/imageHeight} style:--zoom={zoom}>
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <svg class="sheet" class:drawable bind:this={sheet} viewBox={`0 0 ${imageWidth} ${imageHeight}`} role="group" aria-label={drawable?'Vorlage. '+guide:'Vorlage'} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} {@attach (node:Element)=>{const watch=new ResizeObserver(()=>sheetWidth=node.getBoundingClientRect().width);watch.observe(node);return()=>watch.disconnect();}}>
          <image href={previewUrl} width={imageWidth} height={imageHeight}/>
          {#if step==='take'&&tool==='text'}{#each (preview?.textPositions??[]).slice(0,400) as text}<rect class="word" class:chosen={selectedText===text.text} x={text.x-u*4} y={text.y-u*4} width={(text.width||u*40)+u*8} height={(text.height||u*16)+u*8} rx={u*3} role="presentation" onclick={()=>chooseText(text)}/>{/each}{/if}
          {#each drawn as item (item.key)}{@const current=item.key===tool}
            <g class={['line',item.key,{current}]}>
              <line class="halo" x1={item.a.xPx} y1={item.a.yPx} x2={item.b.xPx} y2={item.b.yPx} stroke-width={u*7}/><line x1={item.a.xPx} y1={item.a.yPx} x2={item.b.xPx} y2={item.b.yPx} stroke-width={u*(current?3:2.25)}/>
              {#each [['a',item.a],['b',item.b]] as const as [end,p]}{#if current&&drawable}<!-- svelte-ignore a11y_no_noninteractive_tabindex --><g class="end" data-end={end} role="button" tabindex="0" aria-label={(end==='a'?'Anfang':'Ende')+' der Linie, mit Pfeiltasten verschieben'} onkeydown={event=>nudge(event,end)}><circle class="reach" cx={p.xPx} cy={p.yPx} r={u*22}/><circle class="ring" cx={p.xPx} cy={p.yPx} r={u*8} stroke-width={u*3}/><circle cx={p.xPx} cy={p.yPx} r={u*1.6}/></g>{:else}<circle class="dot" cx={p.xPx} cy={p.yPx} r={u*5} stroke-width={u*2}/>{/if}{/each}
              {#if plates[item.key]}{@const at=plates[item.key]!}<g class="plate"><rect x={at.x-at.w/2} y={at.y-at.h/2} width={at.w} height={at.h} rx={u*6}/><text x={at.x} y={at.y+u*5.4} font-size={u*15} text-anchor="middle">{item.text}</text></g>{/if}
            </g>{/each}
        </svg></div></div>
      {#if spot&&grip}<svg class="loupe" class:left={spotLeft} viewBox={`${Number(spot.xPx)-u*26} ${Number(spot.yPx)-u*26} ${u*52} ${u*52}`} aria-hidden="true"><rect x={Number(spot.xPx)-u*26} y={Number(spot.yPx)-u*26} width={u*52} height={u*52} fill="#fff"/><image href={previewUrl} width={imageWidth} height={imageHeight}/><path d={`M${Number(spot.xPx)-u*26} ${spot.yPx}h${u*21}m${u*10} 0h${u*21}M${spot.xPx} ${Number(spot.yPx)-u*26}v${u*21}m0 ${u*10}v${u*21}`} stroke-width={u*.9}/></svg>{/if}
      <div class="bar over">{@render tools()}</div>
    {:else if sourceVersion&&(busy||preparing)}<div class="wait" role="status"><div class="ghost"></div><p>Das Bild wird vorbereitet …</p>{#if attempts>=15}<button type="button" class="btn" onclick={()=>{attempts=0;void loadPreview();}}>Erneut nachsehen</button>{/if}</div>
    {:else if sourceVersion&&pdf&&originalUrl&&!error}<iframe src={`${originalUrl}#page=${pageIndex}`} title="Original als PDF"></iframe>
    {:else if sourceVersion}<div class="wait"><Icon name="alert" size={30}/><p>{preview?.message??preview?.last_error??'Von dieser Datei gibt es gerade kein Bild zum Unterlegen.'}</p><div class="acts"><button type="button" class="btn" onclick={()=>void loadPreview()} disabled={busy||disabled}>Noch einmal versuchen</button><button type="button" class="btn ghost" onclick={another}>Andere Datei</button></div></div>
    {:else if waiting}<div class="wait" role="status"><div class="ghost"></div><p><strong>{waiting.name}</strong> ist gespeichert und wird geprüft. Danach geht es hier weiter.</p>{#if looks>=5}<button type="button" class="btn" onclick={()=>{looks=0;void lookAgain();}}>Jetzt nachsehen</button>{/if}</div>
    {:else}<div class="start"><FileDrop big label="Skizze, Plan oder Foto auswählen" title="Skizze, Plan oder Foto hier ablegen" hint="Oder antippen und auswählen. PDF, JPG, PNG, WebP oder TIFF bis 40 MB." accept="application/pdf,image/png,image/jpeg,image/webp,image/tiff" {busy} {disabled} onfile={file=>void upload(file)}/></div>{/if}
  {/snippet}

  <div id="source-controls" class="controls" data-source-version={sourceVersion}>
    {#if shown}<div class="bar under">{@render tools()}</div>{/if}
    {#if error}<p class="message stop" role="alert"><Icon name="alert" size={18}/>{error}</p>{/if}{#if notice}<p class="message" role="status"><Icon name="check" size={18}/>{notice}</p>{/if}
    {#if step==='picture'}
      <h3>{sources.length?'Oder eine vorhandene Datei':'Noch keine Datei da'}</h3>
      {#if !sources.length}<p class="quiet">Legen Sie zuerst ein Bild ab. Es bleibt bei dieser Planung gespeichert.</p>{/if}
      {#if sources.length>7}<label class="find"><Icon name="search" size={18}/><input type="search" bind:value={search} placeholder="Datei suchen" aria-label="Datei suchen"/></label>{/if}
      {#if own.length}<div class="files" role="group" aria-label="Dateien dieser Planung">{#each own as item (item.version_id??item.id)}{@render file(item)}{/each}</div>{/if}
      {#if others.length}{#if own.length}<h4>Aus anderen Akten</h4>{/if}<div class="files" role="group" aria-label="Weitere Dateien">{#each others as item (item.version_id??item.id)}{@render file(item)}{/each}</div>{/if}
      {#if sources.length&&!found.length}<p class="quiet">Keine Datei mit diesem Namen.</p>{/if}
      <a class="text-link" href="/documents" target="_blank" rel="noreferrer">Alle Dokumente öffnen</a>
    {:else if step==='scale'}
      <fieldset class="picks" disabled={!!existing||disabled}><legend>Was für ein Bild ist das?</legend><div>{#each kinds as kind}<label><input type="radio" name="source-kind" value={kind.key} bind:group={sourceKind}/><span>{kind.name}</span></label>{/each}</div></fieldset>
      {#if !photo}
        <div class="strips">
          {@render strip('x','1','Strecke, deren Länge Sie kennen','Zum Beispiel eine Wand oder die Breite des Steins')}
          {@render strip('control','2','Zweite Strecke zur Kontrolle','Eine andere bekannte Länge')}
          {#if has('y')||tool==='y'}{@render strip('y','3','Strecke quer zur ersten','Gleicht ein verzerrtes Bild aus')}{/if}
        </div>
        <div class="allow"><span id="source-allow">Wie viel darf die Kontrolle abweichen?</span><div role="group" aria-labelledby="source-allow">{#each ['5','10','20'] as value}<button type="button" aria-pressed={!!tolerance&&Number(tolerance)===Number(value)} onclick={()=>tolerance=value} {disabled}>{lengthInput(value,units.unit)} {units.unit}</button>{/each}<LengthInput bind:value={tolerance} placeholder={units.unit} aria-label={`Erlaubte Abweichung (${units.unit})`} {disabled}/></div></div>
      {/if}
      {#if verdict.ok}<p class="message" role="status"><Icon name="check" size={18}/>{verdict.text}{skew?'\n'+skew:''}</p>{/if}
      <details class="more"><summary>Genauer einstellen</summary><div>
        <div class="field"><label for="source-name">Name der Vorlage</label><input id="source-name" bind:value={title} disabled={!!existing||disabled}/></div>
        <div class="field"><label for="source-opacity">Deckkraft unter dem Plan: {Math.round(opacity*100)} %</label><input id="source-opacity" class="range" type="range" min="0" max="1" step=".05" bind:value={opacity} {disabled}/></div>
        {#if !photo}
          {#if !has('y')&&tool!=='y'}<div><button type="button" class="btn" onclick={()=>select('y')} {disabled}>Verzerrtes Bild ausgleichen</button><p class="quiet mt-s">Mit einer dritten Strecke quer zur ersten.</p></div>{/if}
          <label class="tick"><input type="checkbox" bind:checked={orthogonal} {disabled}/><span>Länge und Breite stehen im Original im rechten Winkel</span></label>
          {#if line}<fieldset class="numbers"><legend>Enden der Linie in Bildpunkten</legend>{#each [['a','Anfang'],['b','Ende']] as const as [end,name]}<label><span>{name}, waagerecht</span><input value={line[end].xPx} inputmode="decimal" onchange={event=>typed(end,'xPx',event.currentTarget.value)} {disabled}/></label><label><span>{name}, senkrecht</span><input value={line[end].yPx} inputmode="decimal" onchange={event=>typed(end,'yPx',event.currentTarget.value)} {disabled}/></label>{/each}</fieldset>{:else}<button type="button" class="btn" onclick={byNumbers} disabled={disabled||!shown}>Linie ohne Zeigen setzen</button>{/if}
        {/if}
        {#if originalUrl}<a class="text-link" data-sveltekit-reload href={originalUrl} target="_blank" rel="noreferrer">Original in voller Größe öffnen</a>{/if}
      </div></details>
      {#if !existing&&!disabled}<button type="button" class="text-link" onclick={another}>Anderes Bild wählen</button>{/if}
    {:else}
      <fieldset class="picks" {disabled}><legend>Was möchten Sie aus dem Bild übernehmen?</legend><div>{#each [['wall','Wand'],['opening','Tür oder Fenster'],['text','Maßzahl']] as const as [key,name]}<label><input type="radio" name="source-take" value={key} checked={tool===key} onchange={()=>select(key)}/><span>{name}</span></label>{/each}</div></fieldset>
      {#if tool!=='text'&&!scaled}<p class="message warn"><Icon name="alert" size={18}/>Dafür braucht das Bild erst einen Maßstab.</p><button type="button" class="btn" onclick={()=>{step='scale';select('x');}}>Maßstab festlegen</button>
      {:else if tool==='wall'}
        <div class="two"><div class="field"><label for="source-wall-height">Höhe ({units.unit})</label><LengthInput id="source-wall-height" bind:value={height} placeholder="Noch offen" {disabled}/></div><div class="field"><label for="source-wall-core">Stärke ({units.unit})</label><LengthInput id="source-wall-core" bind:value={thickness} placeholder="Noch offen" {disabled}/></div></div>
        <button type="button" class="btn" onclick={adoptWall} disabled={disabled||!existing||!trace}><Icon name="plus" size={18}/>Wand übernehmen</button><p class="quiet">{trace?'Das Maß aus dem Bild ist ein Anhalt. Bitte vor Ort nachmessen.':'Ziehen Sie im Bild eine Linie von Ecke zu Ecke.'}</p>
      {:else if tool==='opening'}
        <div class="field"><label for="source-wall">In welcher Wand?</label><select id="source-wall" use:searchableSelect={wallId} bind:value={wallId} {disabled}><option value="">Wand auswählen</option>{#each walls as wall}<option value={wall.id}>{wall.label}</option>{/each}</select>{#if !walls.length}<span class="field-help">Im Plan gibt es noch keine Wand. Übernehmen Sie zuerst eine.</span>{/if}</div>
        <div class="two"><div class="field"><label for="source-open-width">Lichte Breite ({units.unit})</label><LengthInput id="source-open-width" bind:value={openingWidth} placeholder="Aus der Linie" {disabled}/></div><div class="field"><label for="source-open-height">Lichte Höhe ({units.unit})</label><LengthInput id="source-open-height" bind:value={openingHeight} placeholder="Noch offen" {disabled}/></div></div>
        <button type="button" class="btn" onclick={adoptOpening} disabled={disabled||!existing||!trace}><Icon name="plus" size={18}/>Öffnung übernehmen</button>{#if !trace}<p class="quiet">Ziehen Sie im Bild eine Linie über die ganze Öffnung.</p>{/if}
      {:else}
        {#if preview?.textPositions?.length}<div class="words" role="group" aria-label="Im Bild erkannte Zahlen und Texte">{#each preview.textPositions as text}<button type="button" aria-pressed={selectedText===text.text} onclick={()=>chooseText(text)}>{text.text}{#if typeof text.confidence==='number'&&text.confidence<.8}<small>unsicher gelesen</small>{/if}</button>{/each}</div>{/if}
        <div class="field"><label for="source-text">Das steht im Bild</label><input id="source-text" bind:value={selectedText} placeholder="Zum Beispiel: Breite 90" {disabled}/></div>
        <div class="two"><div class="field"><label for="source-value">Maß</label><input id="source-value" bind:value={importedValue} inputmode="decimal" {disabled}/></div><fieldset class="picks units" {disabled}><legend>Einheit im Bild</legend><div>{#each ['mm','cm','m'] as unit}<label><input type="radio" name="source-unit" value={unit} bind:group={importUnit}/><span>{unit}</span></label>{/each}</div></fieldset></div>
        <button type="button" class="btn" onclick={adoptText} disabled={disabled||!existing}><Icon name="plus" size={18}/>Maß übernehmen</button><p class="quiet">Bitte Zahl und Einheit mit dem Original vergleichen.</p>
      {/if}
      <button type="button" class="text-link" onclick={()=>{step='scale';select('x');}}>Maßstab ändern</button>
    {/if}
  </div>

  {#snippet foot()}
    {#if step==='scale'}<p>{disabled?'Dieser Stand ist nur zum Ansehen.':verdict.ok?'Das Original bleibt unverändert.':verdict.text}</p>{#if !verdict.ok&&!photo&&!disabled&&shown}<button type="button" class="btn" onclick={saveReference} disabled={busy} title="Das Bild bleibt bei der Planung; den Maßstab können Sie später festlegen.">Ohne Maßstab</button>{/if}<button type="button" class="btn primary" onclick={saveReference} disabled={disabled||busy||!previewUrl||!verdict.ok&&!photo}>{photo?'Foto ablegen':existing?'Maßstab übernehmen':'Unter den Plan legen'}</button>
    {:else if step==='take'}<p>Alles Übernommene steht sofort im Plan.</p><button type="button" class="btn primary" onclick={onclose}>Fertig</button>
    {:else}<p>Das Bild liegt danach im richtigen Maßstab unter Ihrem Plan.</p><button type="button" class="btn wide-only" onclick={onclose}>Abbrechen</button>{/if}
  {/snippet}
</StageDialog>

<style>
  .steps { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .steps button { display: flex; align-items: center; gap: 9px; min-height: 44px; padding: 4px 12px 4px 6px; border-radius: var(--radius-control); color: var(--muted); font-size: 1rem; }
  .steps i { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--field-edge); font-style: normal; font-size: var(--type-note); font-weight: 600; font-variant-numeric: tabular-nums; }
  .steps .now button { color: var(--ink); font-weight: 600; } .steps .now i { background: var(--forest); box-shadow: none; color: var(--on-accent); }
  .steps button:disabled:not([aria-current]) { opacity: .7; cursor: default; }
  .controls { display: flex; flex-direction: column; align-items: stretch; gap: 20px; } .controls > .btn, .controls > .text-link { align-self: flex-start; }
  h4 { margin: 0 0 -10px; font-size: 1rem; font-weight: 550; }
  .start { flex: 1; min-height: 0; padding: 28px; }
  .wait { display: grid; flex: 1; place-content: center; justify-items: center; gap: 16px; padding: 28px; text-align: center; } .wait p { max-width: 44ch; margin: 0; font-size: 1.0625rem; line-height: 1.5; overflow-wrap: anywhere; } .acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  .ghost { width: 132px; aspect-ratio: 1 / 1.3; border-radius: 3px; background: linear-gradient(100deg, transparent 38%, rgb(255 255 255 / .75) 50%, transparent 62%) 0 0 / 260% 100% no-repeat, #ddd9d1; box-shadow: var(--contact); animation: read-page 1.6s linear infinite; }
  @keyframes read-page { from { background-position: 130% 0, 0 0; } to { background-position: -60% 0, 0 0; } }
  iframe { flex: 1; width: 100%; border: 0; background: #fff; }
  .board { flex: 1; min-height: 0; container-type: size; overflow: auto; overscroll-behavior: contain; }
  .fit { display: grid; min-width: 100%; min-height: 100%; width: max-content; place-items: center; box-sizing: border-box; padding: 20px 20px 76px; }
  /* The picture stays light in dark mode, like the sheet of the plan. */
  .sheet { display: block; width: calc(min(100cqw - 40px, (100cqh - 96px) * var(--ratio)) * var(--zoom)); height: auto; aspect-ratio: var(--ratio); background: #fff; color-scheme: light; box-shadow: 0 1px 2px #1d1f1e2e, 3px 10px 26px #1d1f1e26; user-select: none; -webkit-user-select: none; }
  .sheet.drawable { cursor: crosshair; touch-action: none; }
  .line { --tone: #24594a; } .line.control { --tone: #8a4b00; } .line.y { --tone: #1d5288; } .line.wall, .line.opening { --tone: #a02c20; }
  .line line { stroke: var(--tone); stroke-linecap: round; } .line .halo { stroke: #fff; opacity: .82; }
  .ring, .dot { fill: #fff; stroke: var(--tone); } .end circle:last-child { fill: var(--tone); } .reach { fill: transparent; } .end { cursor: grab; outline: none; } .end:focus-visible .reach { fill: rgb(36 89 74 / .22); }
  .plate { pointer-events: none; } .plate rect { fill: var(--tone); stroke: #fff; stroke-width: 1.5px; vector-effect: non-scaling-stroke; } .plate text { fill: #fff; font-family: var(--font-display); font-weight: 620; font-variant-numeric: tabular-nums; }
  .word { fill: rgb(36 89 74 / .1); stroke: rgb(36 89 74 / .55); stroke-width: 1px; vector-effect: non-scaling-stroke; cursor: pointer; } .word.chosen { fill: rgb(36 89 74 / .3); stroke-width: 2.5px; }
  .loupe { position: absolute; top: 14px; right: 14px; z-index: 2; width: 148px; height: 148px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px #fff, 0 0 0 4px #1d1f1e33, var(--cast); pointer-events: none; } .loupe.left { right: auto; left: 14px; } .loupe path { fill: none; stroke: #a02c20; }
  .bar { position: absolute; inset: auto 14px 14px; z-index: 1; display: flex; align-items: center; gap: 8px; pointer-events: none; } .bar > * { pointer-events: auto; } .under { display: none; }
  /* Not possible yet: the words stay readable, the sentence below says what is missing. */
  .controls :global(.btn:disabled) { background: transparent; box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); opacity: 1; }
  .guide { margin: 0 auto 0 0; padding: 11px 16px; border-radius: var(--radius-control); background: var(--rail); color: var(--rail-ink); font-size: 1rem; line-height: 1.35; box-shadow: var(--contact); pointer-events: none; } .bar > :not(.guide):first-child { margin-left: auto; }
  .zoom, .pages { display: flex; align-items: center; flex: none; padding: 2px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); }
  .zoom button, .pages button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 6px; font-size: 1.375rem; } .bar button:disabled { opacity: .4; cursor: default; }
  .pages label { display: flex; align-items: center; gap: 8px; font-size: 1rem; } .pages input { width: 52px; min-height: 38px; padding: 4px; border: 0; background: transparent; color: var(--ink); font: 600 1rem/1 inherit; text-align: center; appearance: textfield; }
  .files { display: grid; gap: 2px; margin: 0 -10px; }
  .file { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 7px 10px; border-radius: var(--radius-control); text-align: left; font-size: 1rem; line-height: 1.35; } .file .name { min-width: 0; overflow-wrap: anywhere; } .file small { display: block; color: var(--muted); font-size: var(--type-note); }
  .thumb { position: relative; display: grid; place-items: center; flex: none; width: 58px; height: 46px; overflow: hidden; border-radius: 5px; background: var(--well); color: var(--muted); } .thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  @media (hover: hover) { .file:hover:not(:disabled), .zoom button:hover:not(:disabled), .pages button:hover:not(:disabled) { background: var(--wash); } }
  .find { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 0 13px; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); box-shadow: var(--pressed); color: var(--muted); } .find input { flex: 1; min-width: 0; min-height: 44px; padding: 0; border: 0; outline: 0; background: none; color: var(--ink); font: inherit; } .find:focus-within { border-color: var(--forest); outline: 2px solid var(--forest); outline-offset: 1px; }
  .strips { display: grid; gap: 10px; }
  .strip { --tone: light-dark(#24594a, #8fc0ae); border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); } .strip.control { --tone: light-dark(#8a4b00, #e0a765); } .strip.y { --tone: light-dark(#1d5288, #8db8e6); } .strip.active { box-shadow: inset 0 0 0 2px var(--tone); }
  .aim { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; padding: 9px 14px; border-radius: var(--radius-control); text-align: left; } .aim i { display: grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--tone); box-sizing: border-box; color: var(--tone); font-style: normal; font-weight: 650; } .aim strong { display: block; font-size: 1rem; font-weight: 600; line-height: 1.35; } .aim small { display: block; color: var(--muted); font-size: var(--type-note); line-height: 1.4; }
  .long { display: grid; grid-template-columns: auto minmax(0, 1fr) 44px; align-items: center; gap: 10px; padding: 0 8px 10px 56px; } .long label { font-size: 1rem; }
  .drop { display: grid; place-items: center; width: 44px; height: 44px; border-radius: var(--radius-control); color: var(--muted); }
  .allow { display: grid; gap: 8px; } .allow > span { font-weight: 550; } .allow > div { display: grid; grid-template-columns: repeat(3, auto) minmax(88px, 1fr); gap: 8px; } .allow button { min-height: 48px; padding: 6px 12px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); font-size: 1rem; white-space: nowrap; } .allow button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); color: var(--forest); font-weight: 600; }
  .range { min-height: 44px !important; padding: 0 !important; border: 0 !important; background: none !important; box-shadow: none !important; accent-color: var(--forest); }
  .mt-s { margin-top: 6px !important; }
  .numbers { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 0; padding: 0; border: 0; } .numbers legend { margin-bottom: 8px; padding: 0; font-weight: 550; } .numbers label { display: grid; gap: 5px; font-size: var(--type-note); color: var(--muted); } .numbers input { width: 100%; min-height: 44px; padding: 8px 12px; box-sizing: border-box; border: 1px solid var(--field-edge); border-radius: var(--radius-control); background: var(--input-surface); color: var(--ink); font: 1rem/1.4 inherit; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: end; } .units > div { flex-wrap: nowrap !important; } .units label { flex: 1; } .units span { min-height: 48px !important; padding-inline: 6px !important; }
  .words { display: flex; flex-wrap: wrap; gap: 8px; max-height: 176px; overflow-y: auto; padding: 2px; } .words button { min-height: 44px; padding: 6px 12px; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); font-size: 1rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; } .words button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); color: var(--forest); font-weight: 600; } .words small { display: block; color: var(--warning); font-size: var(--type-note); font-weight: 400; }
  .text-link { min-height: 44px; }
  button:focus-visible { outline: 2px solid var(--forest); outline-offset: -2px; }
  @media (max-width: 1080px) { .steps span { display: none; } .steps button { padding: 4px 8px; } }
  @media (max-width: 860px) { .steps { order: 3; flex: 1 0 100%; padding-right: 10px; } .steps li { flex: 1; } .steps span { display: inline; } .steps button { width: 100%; min-height: 44px; padding: 2px 4px; gap: 7px; font-size: var(--type-note); } .steps i { width: 24px; height: 24px; }
    .start { padding: 16px; } /* The picture keeps the whole stage; what to do and the buttons stand right below it. */
    .fit { padding: 8px 10px; } .sheet { width: calc(min(100cqw - 20px, (100cqh - 16px) * var(--ratio)) * var(--zoom)); } .over { display: none; } .under { position: static; display: flex; flex-wrap: wrap; margin-top: -4px; } .under:has(.pages) .guide { flex-basis: 100%; } .under .guide { flex: 1 1 150px; padding: 0; background: none; box-shadow: none; color: var(--ink); font-weight: 600; } .under :is(.zoom, .pages) { box-shadow: inset 0 0 0 1px var(--line); } .wide-only { display: none; } .loupe { width: 124px; height: 124px; } .allow > div { grid-template-columns: repeat(3, 1fr); } .allow > div > :global(input) { grid-column: 1 / -1; } }
  @media (prefers-reduced-motion: reduce) { .ghost { animation: none; } }
</style>
