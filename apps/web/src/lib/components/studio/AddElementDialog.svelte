<script lang="ts">
  import './part-forms.css';
  import Icon from '../Icon.svelte';
  import StageDialog from './StageDialog.svelte';
  import LengthInput from './LengthInput.svelte';
  import DraftElementPreview from './DraftElementPreview.svelte';
  import PartStage from './PartStage.svelte';
  import OpeningWallPreview from './OpeningWallPreview.svelte';
  import {usePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  const units=usePlanningUnits();
  const unitNames={mm:'Millimetern',cm:'Zentimetern',m:'Metern'};
  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import {onMount,tick} from 'svelte';
  import {memorialContour,memorialShapes,sampleRing,type MemorialShape}from'@schubert/geometry';
  import {planningFonts}from'./planning-fonts.ts';
  import {inscriptionPlacement,inscriptionPresets,type InscriptionPreset}from'./lettering-layout.ts';
  import {elementTargets,initialElementTarget}from'./element-targets.ts';
  import'./planning-fonts.css';
  import {restingPosition,underneathPosition,seatOperations,stackConstraint,stackCandidates,isBaseStone,surroundPosition} from './memorial-stack.ts';
  /** The basic form is chosen on the stage; sizes entered first simply use the straight stone. */
  let formPicked=$state(false);
  let shape:MemorialShape=$state('rectangle'),radius=$state(''),archRise=$state(''),previewFontKey=$state<'cinzel'|'notoserif'|'lora'|'cormorantgaramond'|'greatvibes'|'montserrat'>('cinzel'),previewColor=$state('#c6a56d');
  import MaterialPicker from './MaterialPicker.svelte';
  import {useStoneLibrary} from '#lib/client/stone-library.svelte.ts';
  import ReferencePicker from '../ReferencePicker.svelte';
  import ProductPicker from './ProductPicker.svelte';
  import ShapeIcon from './ShapeIcon.svelte';
  import RoomWalls from './RoomWalls.svelte';
  import{usualHeight}from'#lib/studio3d/usual-height.ts';
  import{brandNote,frozenProductVersion,productShape}from'./catalog-reference.ts';
  import type{StartValues}from'./start-draft.ts';
  import{usualCornerRooms,usualMemorials,usualPieces,usualRooms,type UsualSize}from'./usual-sizes.ts';
  let resolvedProducts:any[]=$state([]),productBusy=$state(false);let productRequest=0;
  let suggestedLabel='Ausstattung';
  /** Neutral shape for equipment without a chosen product; usual size and height above the floor are only a start. */
  let objectChoice=$state<string|null>(null),objectSpot=$state('');
  const equipment=$derived.by(()=>(snapshot.kind==='memorial'?[['Grabschmuck',['lantern','vase','bowl','cross','portrait','bench']]]:[['Waschplatz',['washbasin','washbasin_slab','washbasin_double','washbasin_round','washbasin_box','washbasin_column','faucet','faucet_wall','mirror','mirror_round','wall_light','ceiling_light','cabinet']],['Wanne und Dusche',['bathtub_oval','bathtub_rect','bathtub_classic','shower_tray','shower_screen','rain_shower','shower_head']],['WC und Wärme',['wc','wc_floor','bidet','bidet_floor','urinal','radiator','radiator_panel','towel_rail','sauna']],['Küche und Sitzen',['sink','cooktop','bench']]]) as [string,string[]][]);
  let equipmentOpen=$state(true),matching=$state(false),finding=$state(false);
  /** Middle of the first room below its ceiling; further lights follow beside the ones already planned. */
  const ceiling=$derived.by(()=>{for(const room of snapshot.elements){if(room.kind!=='room'||room.phase==='demolition')continue;const contour=roomContour(snapshot,room.id),heights=room.boundary.map(part=>snapshot.elements.find(wall=>wall.id===part.wallId)).map(wall=>wall?.kind==='wall'?Number(measureValue(snapshot,wall.heightMeasureId)??0):0).filter(value=>value>0);if(!contour||!heights.length)continue;const heightAt=ceilingHeightAt(snapshot,room.id);
    if(room.ceilingSlopes?.length&&heightAt){
      // Under a roof the lamp hangs below the level part, or at the ridge where there is none.
      const flat=ceilingFaces(snapshot,room.id).find(face=>!face.plane),points=(flat?.polygons.flat()??roomClearPoints(snapshot,room.id)?.map(p=>[Number(p.xMm),Number(p.yMm)]) ??[]) as number[][];
      if(points.length){const xs=points.map(p=>p[0]!),ys=points.map(p=>p[1]!),x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;return{x,y,reach:flat?(Math.max(...xs)-Math.min(...xs))/2:0,top:Math.min(...[[0,0],[150,150],[-150,150],[150,-150],[-150,-150]].map(([a,c])=>heightAt(x+a!,y+c!)))};}
    }
    const b=contourBounds(contour);return{x:(Number(b.minX)+Number(b.maxX))/2,y:(Number(b.minY)+Number(b.maxY))/2,reach:Number(b.width)/2,top:Math.min(...heights)};}return null;});
  const elevationOf=(key:string|null,tall:number,item:{installation?:string|null;name?:string|null}={})=>key==='ceiling_light'&&ceiling?mm(ceiling.top-tall):mm(usualHeight(key,tall,item));
  function chooseShape(key:string){equipmentOpen=false;const item=objectShape(key)!;objectChoice=key;[width,depth,height]=item.sizeMm.map(String) as [string,string,string];z=snapshot.kind==='memorial'?'0':elevationOf(key,item.sizeMm[2]);if(!label.trim()||label===suggestedLabel){suggestedLabel=item.label.replace(/,.*/,'');label=suggestedLabel;}error='';}
  /** Basin, tap and hob belong onto the chosen (or only) countertop, everything else to a free wall. */
  function equipmentPlace(size:{width:number;depth:number;height:number},shape:string|null,elevation:string){
    const onTop=['faucet','washbasin','washbasin_round','washbasin_box','sink','cooktop'].includes(shape??''),tops=snapshot.elements.filter(e=>e.kind==='stone_piece'&&e.phase!=='demolition'&&e.purpose==='countertop'),top=tops.find(e=>e.id===selectedId||e.parentId===selectedId)??(tops.length===1?tops[0]:null);
    if(onTop&&top?.kind==='stone_piece'){
      const b=contourBounds(top.finishedContour),basin=snapshot.elements.find(e=>e.kind==='machining'&&e.hostElementId===top.id&&e.machiningType==='cutout'),area=basin?.kind==='machining'?contourBounds(basin.contour):b;
      const cx=(Number(area.minX)+Number(area.maxX))/2,cy=(Number(area.minY)+Number(area.maxY))/2,at=(u:string,v:string,w='0')=>worldPoint(snapshot,top.id,{xMm:u,yMm:v,zMm:w});
      const hole=snapshot.elements.find(e=>e.kind==='machining'&&e.hostElementId===top.id&&e.machiningType==='borehole'),drill=shape==='faucet'&&hole?.kind==='machining'?contourBounds(hole.contour):null;
      const left=(drill?(Number(drill.minX)+Number(drill.maxX))/2:cx)-size.width/2,front=drill?(Number(drill.minY)+Number(drill.maxY))/2+size.width/2-size.depth:shape==='faucet'?Number(b.maxY)-size.depth-40:cy-size.depth/2,sunk=shape==='sink'?size.height:shape==='cooktop'?size.height-6:0;
      // The piece may sit in a turned assembly: read the turn from the plan, not from the piece alone.
      const o=at('0','0'),r=at('1000','0');
      return{position:at(mm(left),mm(Math.max(Number(b.minY),front)),mm(-sunk)),rotationDeg:mm(Math.atan2(Number(r.yMm)-Number(o.yMm),Number(r.xMm)-Number(o.xMm))*180/Math.PI)};
    }
    if(shape==='ceiling_light'&&ceiling){
      const planned=snapshot.elements.filter(e=>e.kind==='catalog_object'&&e.phase!=='demolition'&&e.displayShape==='ceiling_light').length,step=Math.ceil(planned/2)*(planned%2?1:-1)*Math.max(600,size.width+200),aside=Math.abs(step)+size.width/2<ceiling.reach?step:0;
      return{position:{xMm:mm(ceiling.x+aside-size.width/2),yMm:mm(ceiling.y-size.depth/2),zMm:elevation},rotationDeg:'0'};
    }
    const place=assemblyPlace(snapshot,size,true);return{position:{...place.position,zMm:mm(Number(place.position.zMm)+Number(elevation))},rotationDeg:place.rotationDeg};
  }
  async function chooseProduct(id:string){product=id;const sequence=++productRequest;error='';if(!id){productBusy=false;return;}productBusy=true;try{const p=await frozenProductVersion(id);if(sequence===productRequest){resolvedProducts=[...resolvedProducts.filter(row=>row.id!==p.id),p];if(!label.trim()||label===suggestedLabel){suggestedLabel=[p.manufacturer_name,[...new Set(String(p.name??'').split(' · '))].filter((part:string)=>!part.startsWith('Kataloggrundmodell')&&part!==p.manufacturer_sku).join(' ')].filter((part,i,all)=>part&&!(i===0&&all[1]?.startsWith(part))).join(' ').slice(0,120);label=suggestedLabel;}if(snapshot.kind!=='memorial'&&Number(z)===0)z=elevationOf(productShape(p),Number(p.height_mm??0),{installation:p.installation_type,name:p.name});}}catch(problem){if(sequence===productRequest){error=(problem as Error).message;product='';}}finally{if(sequence===productRequest)productBusy=false;}}
  import type{DesignSnapshot,DesignElement,DesignOperation,Measure,Contour}from'@schubert/contracts';
  import{objectShape,objectShapes}from'@schubert/contracts';
  import{ceilingFaces,ceilingHeightAt,roomClearPoints,applyOperations,parseMillimetres,rectangularRoomAxisPoints,lShapedRoomAxisPoints,type RoomNotchCorner,rectangleContour,rectangularBorderParts,targetMeasure,IDENTITY_TRANSFORM,mm,miterCut,machiningNames,worldPoint,worldMatrix,inverseRigidMatrix,applyMatrix,innerCornerAllowance,edgeSide,assemblyPlace,contourBounds,measureValue,roomContour}from'@schubert/geometry';
  let{kind,snapshot,data,selectedId,onadd,onclose,onprerequisite,initialPurpose=null,initialPhase='planned',initial=null}:{kind:string;snapshot:DesignSnapshot;/** Shape and measures from the start page. */initial?:StartValues|null;initialPurpose?:string|null;initialPhase?:'existing'|'planned';data:any;selectedId:string|null;onadd:(ops:DesignOperation[],id:string)=>void;onclose:()=>void;onprerequisite?:(kind:'stone_piece'|'wall',oncreated:(id:string)=>void)=>void}=$props();
  const dialogId=$props.id();
  let form=$state<HTMLFormElement>(),shown=$state(false);let label=$state(''),width=$state(''),height=$state(''),depth=$state(''),thickness=$state(''),x=$state('0'),y=$state('0'),z=$state('0'),text=$state(''),gap=$state(''),maxWidth=$state(''),material=$state(''),font=$state(''),parent=$state(''),host=$state(''),wall=$state(''),product=$state(''),supply=$state('individual_letters'),purpose=$state('countertop'),phase=$state<'existing'|'demolition'|'planned'>('planned'),error=$state(''),openingType=$state('door'),hinge=$state('left'),direction=$state('inward'),connectionType=$state('water'),category=$state('information'),article=$state('');
  const stoneLibrary=useStoneLibrary(),stoneMaterials=$derived(stoneLibrary.merged(data.related?.materials??[]));
  const fonts=$derived(data.related?.fonts??[]),materials=$derived(data.lookups?.material_spec_versions??data.lookups?.['material-versions']??data.lookups?.material_specs??data.lookups?.materials??[]),products=$derived([...new Map([...(data.related?.product_variants??data.related?.products??[]),...resolvedProducts].map((p:any)=>[p.product_variant_version_id??p.version_id??p.id,p])).values()]);
  let machiningType=$state<'cutout'|'borehole'|'groove'|'drip_edge'|'miter'>('cutout'),machiningFace=$state<'front'|'back'>('front'),cutDepth=$state(''),through=$state(false),miterAngle=$state(''),miterEdge=$state('0');
  const machiningHost=$derived(snapshot.elements.find(e=>e.id===host));
  const targets=$derived(elementTargets(snapshot.elements,kind));
  const requiresTarget=$derived(['inscription','machining','slope','opening'].includes(kind));
  const targetMissing=$derived(requiresTarget&&!targets.length);
  function requestPrerequisite(){const prerequisite=kind==='opening'?'wall':'stone_piece';onprerequisite?.(prerequisite,id=>{if(kind==='opening')wall=id;else host=id;error='';void tick().then(()=>form?.querySelector<HTMLSelectElement>('[data-dependent-target]')?.focus());});}
  let roomMeasureBasis=$state<'clear'|'axis'>('clear');
  /** Openings may be measured from the inner room corner; the stored offset stays on the wall axis from A. */
  let openingOffsetFrom=$state<'axis'|'corner'>('corner');
  const cornerAllowance=$derived(kind==='opening'&&wall?innerCornerAllowance(snapshot,wall):null);
  /** An L-shaped room is entered as a rectangle without one corner. */
  const notchCorners:[RoomNotchCorner,string,string][]=[['top_left','oben links','M10 4h10v16H4V12h6z'],['top_right','oben rechts','M4 4h10v8h6v8H4z'],['bottom_left','unten links','M4 4h16v16H10v-8H4z'],['bottom_right','unten rechts','M4 4h16v8h-6v8H4z']];
  let roomShape=$state<'rectangle'|'l'>('rectangle'),notchWidth=$state(''),notchDepth=$state(''),notchCorner=$state<RoomNotchCorner>('top_right');
  let roomMode=$state<'rectangle'|'walls'>('rectangle'),roomBoundary:Extract<DesignElement,{kind:'room'}>['boundary']=$state([]),startNode=$state(''),endNode=$state('');
  let joinStyle=$state<'miter'|'legacy_overlap'>('miter'),recessSide=$state<'left'|'right'>('left');
  /** While somebody searches or enters an own product, only that is on screen. */
  const undecided=$derived(kind==='catalog_object'&&!product&&finding&&(equipmentOpen||!objectChoice));
  const snapshotKind=$derived(snapshot.kind);const titles:Record<string,string>=$derived({room:'Raum anlegen',stone_piece:'Steinteil ergänzen',inscription:'Inschrift ergänzen',opening:'Tür oder Fenster ergänzen',wall:'Wand ergänzen',group:'Gruppe anlegen',surface:'Belagsfläche ergänzen',catalog_object:snapshotKind==='memorial'?'Zubehör ergänzen':'Ausstattung ergänzen',connection:'Anschluss ergänzen',clearance:'Freifläche ergänzen',machining:'Ausschnitt oder Bohrung ergänzen',technical_note:'Hinweis ergänzen',grave_border:'Grabeinfassung ergänzen',slope:'Gefälle ergänzen',node:'Punkt ergänzen'});
  /** A Sockel is an upright memorial stone piece; the UI names it on its own. */
  const upright=$derived(purpose==='memorial'||purpose==='base');
  const memorialPiece=$derived(kind==='stone_piece'&&snapshot.kind==='memorial'&&upright);
  // The preview shows the chosen stone, or for an inscription the stone it is placed on.
  const previewMaterial=$derived.by(()=>{const hostElement=snapshot.elements.find(e=>e.id===host),id=kind==='inscription'?(hostElement?.kind==='stone_piece'?hostElement.materialSpecVersionId:null):material;return id?[...(stoneMaterials),...materials].find((m:any)=>m.id===id)??null:null;});
  /** Named inscription placement; manual distances switch it to „custom“. */
  let placement=$state<InscriptionPreset|'custom'>('center');
  const presetUV=$derived.by(()=>{
    if(kind!=='inscription'||placement==='custom'||!host)return null;
    try{
      const draft={...snapshot,measurements:{...snapshot.measurements,'draft:height':targetMeasure(parseMillimetres(height)),'draft:gap':targetMeasure(parseMillimetres(gap)),'draft:width':targetMeasure(parseMillimetres(maxWidth))}};
      return inscriptionPlacement(draft,{id:'draft',label:'Vorschau',parentId:snapshot.frames[0].id,phase:'planned',locked:false,sourceEvidenceVersionIds:[],kind:'inscription',surfaceElementId:host,originUV:{uMm:'0',vMm:'0'},rotationDeg:'0',exactText:text||' ',fontVariantVersionId:'unassigned:font',previewFontKey,previewColor,referenceAssetVersionIds:[],renderingBasis:'shop_image_reference',requestedHeightMeasureId:'draft:height',requestedLowercaseHeightMeasureId:null,requestedMaxWidthMeasureId:'draft:width',lineGapMeasureId:'draft:gap',supplyForm:'engraved',materialSpecVersionId:null,materialArticleReference:null,finishSpecVersionId:null,alignment:'center',glyphPlacements:[]},placement);
    }catch{return null;}
  });
  // The shown distances always match where the text will actually be placed.
  $effect(()=>{if(presetUV){x=presetUV.uMm;z=presetUV.vMm;}});
  /** Stone and room start with their measures; naming and special cases follow below. */
  const essentialsFirst=$derived(kind==='stone_piece'||kind==='room'||kind==='opening');
  type SizePreset=UsualSize;
  const cm=(value:number)=>String(value/10).replace('.',',');
  /** Common starting sizes. They only fill the fields; every value stays editable and unconfirmed. */
  const sizePresets=$derived.by(():SizePreset[]=>{
    if(kind==='room'&&roomMode==='rectangle')return roomShape==='l'?usualCornerRooms:usualRooms;
    if(kind==='opening'&&openingType==='door')return [{name:'Tür 88,5 × 200,5 cm',width:'885',height:'2005',sill:'0'},{name:'Tür 101 × 200,5 cm',width:'1010',height:'2005',sill:'0'},{name:'Tür 76 × 200,5 cm',width:'760',height:'2005',sill:'0'}];
    if(kind==='opening'&&openingType==='window')return [{name:'Fenster 101 × 126 cm',detail:'Brüstung 90 cm',width:'1010',height:'1260',sill:'900'},{name:'Fenster 76 × 63,5 cm',detail:'Brüstung 150 cm',width:'760',height:'635',sill:'1500'}];
    if(kind==='stone_piece'&&!memorialPiece)return usualPieces[purpose]??[];
    if(!memorialPiece)return [];
    if(purpose==='base'){
      const stone=snapshot.elements.find(e=>e.id===stackPartner);
      if(stone?.kind!=='stone_piece')return [{name:'75 × 15 × 30 cm',width:'750',height:'150',thickness:'300'}];
      const xs=stone.finishedContour.outer.flatMap(edge=>[Number(edge.from.xMm),Number(edge.to.xMm)]),stoneWidth=Math.max(...xs)-Math.min(...xs),stoneDepth=Number(snapshot.measurements[stone.thicknessMeasureId]?.valueMm??160);
      const width=Math.ceil((stoneWidth+150)/10)*10,depth=Math.ceil((stoneDepth+140)/10)*10;
      return [{name:`${cm(width)} × 15 × ${cm(depth)} cm`,detail:`Passend zu „${stone.label}“`,width:String(width),height:'150',thickness:String(depth)}];
    }
    return usualMemorials;
  });
  function applyPreset(preset:SizePreset){width=preset.width;height=preset.height;if(preset.depth!==undefined)depth=preset.depth;if(preset.thickness!==undefined)thickness=preset.thickness;if(preset.sill!==undefined){z=preset.sill;presetHeight=preset.sill;}if(preset.notch)[notchWidth,notchDepth]=preset.notch;error='';}
  /** The height of a preset belongs to its type: a door does not keep the sill of the window chosen before. */
  let presetHeight='';
  function dropPresetHeight(){if(presetHeight&&z===presetHeight)z='0';presetHeight='';}
  function presetActive(preset:SizePreset){return width===preset.width&&height===preset.height&&(preset.depth===undefined||depth===preset.depth)&&(preset.thickness===undefined||thickness===preset.thickness)&&(preset.sill===undefined||z===preset.sill)&&(!preset.notch||notchWidth===preset.notch[0]&&notchDepth===preset.notch[1]);}
  /** A new opening starts centred in its wall until someone types a distance; its name follows the chosen type. */
  const openingNames:Record<string,string>={door:'Tür',window:'Fenster',recess:'Nische',passage:'Durchgang'};
  let offsetTyped=$state(false);
  const wallAxisLength=$derived.by(()=>{const e=snapshot.elements.find(item=>item.id===wall);if(e?.kind!=='wall')return null;const a=worldPoint(snapshot,e.startNodeId),b=worldPoint(snapshot,e.endNodeId);return Math.hypot(Number(b.xMm)-Number(a.xMm),Number(b.yMm)-Number(a.yMm));});
  $effect(()=>{
    if(kind!=='opening'||offsetTyped||wallAxisLength===null)return;
    const w=parseMillimetres(width);if(w===null||Number(w)<=0||Number(w)>=wallAxisLength)return;
    x=mm(Math.round((wallAxisLength-Number(w))/2)-(openingOffsetFrom==='corner'?cornerAllowance??0:0));
  });
  /** A surround starts centred in front of the stone until someone types a place of their own. */
  const inFront=$derived(kind==='grave_border'?surroundPosition(snapshot,{width:Number(parseMillimetres(width)),depth:Number(parseMillimetres(depth))}):null);
  $effect(()=>{if(inFront&&!offsetTyped){x=inFront.xMm;y=inFront.yMm;z=inFront.zMm;}});
  function openingTypeChanged(){dropPresetHeight();if(!label.trim()||label==='Tür oder Fenster'||Object.values(openingNames).includes(label.trim()))label=openingNames[openingType]??'Öffnung';}
  const axisOffset=$derived.by(()=>{const v=parseMillimetres(x);return openingOffsetFrom==='corner'&&cornerAllowance!==null&&v!==null?mm(Number(v)+cornerAllowance):x;});
  const dialogTitle=$derived(kind==='stone_piece'&&snapshot.kind==='memorial'&&purpose==='base'?'Sockel ergänzen':kind==='stone_piece'&&snapshot.kind==='memorial'&&purpose==='memorial'?'Grabstein anlegen':titles[kind]??'Element ergänzen');
  /** A part is named after what it is; that name also appears on the customer PDF. */
  const pieceNames:Record<string,string>={memorial:'Grabstein',base:'Sockel',countertop:'Arbeitsplatte',floor:'Bodenplatte',wall:'Wandplatte',sill:'Fensterbank',step:'Stufe'};
  const defaultLabels=['Steinteil','Natursteinbauteil',...Object.values(pieceNames)];
  let stackEnabled=$state(false),stackPartner=$state('');
  // A new Sockel may carry any free stone; a new stone is only offered Sockel-like bases.
  const stackOptions=$derived(memorialPiece?stackCandidates(snapshot,purpose==='base'?'stone':'base').filter(e=>purpose==='base'||isBaseStone(snapshot,e)):[]);
  function purposeChanged(){
    dropPresetHeight();
    if(defaultLabels.includes(label.trim())||!label.trim())label=pieceNames[purpose]??'Steinteil';
    const options=snapshot.kind==='memorial'&&(purpose==='memorial'||purpose==='base')?stackCandidates(snapshot,purpose==='base'?'stone':'base').filter(e=>purpose==='base'||isBaseStone(snapshot,e)):[];
    // A new Sockel goes under the chosen stone; a new stone stands on an existing Sockel.
    const preferred=purpose==='base'?options.find(e=>e.id===selectedId)??options[0]:options.find(e=>e.id===selectedId&&isBaseStone(snapshot,e))??options.find(e=>isBaseStone(snapshot,e));
    stackPartner=preferred?.id??options[0]?.id??'';stackEnabled=!!preferred;
  }
  onMount(()=>{if(kind==='catalog_object')suggestedLabel=snapshot.kind==='memorial'?'Zubehör':'Ausstattung';purpose=kind==='surface'?'floor':initialPurpose??(snapshot.kind==='memorial'?'memorial':'countertop');phase=kind==='stone_piece'?initialPhase:'planned';label=titles[kind]?.replace(/ ergänzen| anlegen| platzieren/g,'')??'Element';if(kind==='stone_piece')purposeChanged();if(kind==='opening')openingTypeChanged();const selected=snapshot.elements.find(e=>e.id===selectedId);parent=selected?.kind==='group'&&kind!=='catalog_object'?selected.id:'';host=initialElementTarget(snapshot.elements,kind,selectedId);if(kind==='inscription'){height='40';gap='12';}if(kind==='connection'||kind==='clearance')host=selected&&['stone_piece','surface','catalog_object','wall'].includes(selected.kind)?selected.id:'';wall=kind==='opening'?initialElementTarget(snapshot.elements,kind,selectedId):'';if(!placeFromStart())shown=true;});
  /** What was entered on the start page is not asked again: a complete part goes straight into the plan. */
  function placeFromStart(){
    if(!initial)return false;
    if(initial.shape){shape=initial.shape;formPicked=true;}if(initial.roomShape)roomShape=initial.roomShape;if(initial.label)label=initial.label;
    width=initial.width??'';height=initial.height??'';depth=initial.depth??'';thickness=initial.thickness??'';notchWidth=initial.notchWidth??'';notchDepth=initial.notchDepth??'';if(initial.sill)z=initial.sill;
    if(!initial.complete)return false;
    add();return !error;
  }
  function value(raw:string,required=false){const v=raw.trim()?parseMillimetres(raw):null;if((required&&v===null)||(raw.trim()&&v===null))throw new Error(`Maße bitte eindeutig in ${unitNames[units.unit]} (${units.unit}) angeben. Sie können die Einheit auch direkt ergänzen.`);return v;}
  function positive(raw:string){const v=value(raw,true)!;if(Number(v)<=0)throw new Error('Breite und Länge müssen positiv sein.');return v;}
  function add(event?:SubmitEvent){event?.preventDefault();error='';try{
    if(requiresTarget&&!targets.some(target=>target.id===(kind==='opening'?wall:host)))throw new Error(kind==='opening'?'Wählen Sie die Wand, in der die Öffnung liegen soll.':'Wählen Sie das Bauteil, auf das sich dieses Element bezieht.');
    const id=crypto.randomUUID(),measurements:Record<string,Measure>={},ops:DesignOperation[]=[];
    const measure=(key:string,raw:string)=>{const measureId=`${id}:${key}`;measurements[measureId]=targetMeasure(value(raw));return measureId;};
    const pos={xMm:value(x,true)!,yMm:value(y,true)!,zMm:value(z,true)!},transform={position:pos,rotationDeg:{x:'0',y:'0',z:'0'}};
    const base={id,label:label.trim()||titles[kind],parentId:parent||snapshot.frames[0].id,phase,locked:false,sourceEvidenceVersionIds:[]};let element:DesignElement;
    if(kind==='room'){
      const levelId=measure('floor-level',z);let boundary:Extract<DesignElement,{kind:'room'}>['boundary'];
      if(roomMode==='walls')boundary=roomBoundary.map(b=>({...b}));
      else{
        const w=positive(width),d=positive(depth),heightId=measure('wall-height',height),coreId=measure('wall-core',thickness);
        const points=roomShape==='l'?lShapedRoomAxisPoints(w,d,{widthMm:positive(notchWidth),depthMm:positive(notchDepth),corner:notchCorner},value(thickness),pos,roomMeasureBasis):rectangularRoomAxisPoints(w,d,value(thickness),pos,roomMeasureBasis);
        const nodes=points.map((point,i)=>({...base,id:`${id}:n${i}`,label:`${label} · Knoten ${i+1}`,kind:'node' as const,point}));
        nodes.forEach(node=>ops.push({type:'add_element',element:node}));
        for(let i=0;i<points.length;i++)ops.push({type:'add_element',element:{...base,id:`${id}:w${i}`,label:`${label} · Wand ${i+1}`,kind:'wall',startNodeId:nodes[i].id,endNodeId:nodes[(i+1)%nodes.length].id,heightMeasureId:heightId,coreThicknessMeasureId:coreId,layers:[],joinStyle},measurements});
        boundary=nodes.map((_,i)=>({wallId:`${id}:w${i}`,side:'left'}));
      }
      element={...base,kind:'room',roomId:data.detail?.room_id??`unassigned:room:${id}`,floorId:data.detail?.floor_id??`unassigned:floor:${id}`,boundary,floorLayers:material?[{id:`${id}:floor-layer`,materialSpecVersionId:material,productVariantVersionId:null,thicknessMeasureId:measure('floor-layer',''),side:'bottom'}]:[],finishedFloorLevelMeasureId:levelId};
    }else if(kind==='wall'){
      const a=startNode||`${id}:start`,b=endNode||`${id}:end`,start=startNode?applyMatrix(worldPoint(snapshot,startNode),inverseRigidMatrix(worldMatrix(snapshot,base.parentId))):pos;
      if(!startNode)ops.push({type:'add_element',element:{...base,id:a,label:`${label} · Anfang`,kind:'node',point:pos}});
      if(!endNode){const dx=value(width,true)!,dy=value(depth,true)!;if(Math.hypot(Number(dx),Number(dy))<.01)throw Error('Die Wand braucht eine Länge: Bitte rechts oder oben mehr als 0 eingeben.');ops.push({type:'add_element',element:{...base,id:b,label:`${label} · Ende`,kind:'node',point:{xMm:mm(Number(start.xMm)+Number(dx)),yMm:mm(Number(start.yMm)+Number(dy)),zMm:start.zMm}}});}
      element={...base,kind:'wall',startNodeId:a,endNodeId:b,heightMeasureId:measure('height',height),coreThicknessMeasureId:measure('core',thickness),layers:[],joinStyle};
    }else if(kind==='stone_piece'){
      const w=positive(width),h=positive(height);if(snapshot.kind==='memorial'&&upright)transform.rotationDeg.x='90';
      element={...base,kind:'stone_piece',transform,purpose:purpose as any,finishedContour:memorialContour(purpose==='base'?'rectangle':shape,w,h,{...(radius?{radiusMm:positive(radius)}:{}),...(archRise?{archRiseMm:positive(archRise)}:{})}),thicknessMeasureId:measure('thickness',thickness),materialSpecVersionId:material||'unassigned:material',stockItemId:null,grainDirectionDeg:null,edgeTreatments:[],machiningFeatureIds:[]};
      for(const[key,v]of[['width',w],['height',h]]){const measureId=measure(key,v);ops.push({type:'add_element',element:{...base,id:`${id}:dimension:${key}`,label:`${label} · ${key==='width'?(upright?'Breite':'Länge'):(upright||purpose==='wall'?'Höhe':'Tiefe')}`,kind:'dimension',refs:[{elementId:id,feature:key}],measureId,mode:'driving',offsetMm:'30'},measurements});}
    }else if(kind==='inscription'){
      if(!host||!text.trim())throw new Error('Bitte den Stein wählen und den Text eingeben.');const selected=fonts.find((f:any)=>(f.version_id??f.id)===font);
      element={...base,locked:phase==='existing',kind:'inscription',surfaceElementId:host,originUV:{uMm:pos.xMm,vMm:pos.zMm},rotationDeg:'0',exactText:text,fontVariantVersionId:font||'unassigned:font',previewFontKey,previewColor,referenceAssetVersionIds:[],renderingBasis:'shop_image_reference',requestedHeightMeasureId:measure('letter-height',height),requestedLowercaseHeightMeasureId:null,requestedMaxWidthMeasureId:measure('max-width',maxWidth),lineGapMeasureId:measure('line-gap',gap),supplyForm:(selected?.supply_form??supply) as any,materialSpecVersionId:material||null,materialArticleReference:article||null,finishSpecVersionId:null,alignment:'center',glyphPlacements:[]};
      if(placement!=='custom')element.originUV=inscriptionPlacement({...snapshot,measurements:{...snapshot.measurements,...measurements}},element,placement);
    }else if(kind==='opening'){
      if(!wall)throw new Error('Zuerst eine Wand anlegen.');element={...base,kind:'opening',wallId:wall,openingType:openingType as any,offsetAlongWallMeasureId:measure('offset',openingOffsetFrom==='corner'&&cornerAllowance!==null&&value(x)!==null?mm(Number(value(x))+cornerAllowance):x),widthMeasureId:measure('width',width),heightMeasureId:measure('height',height),sillHeightMeasureId:measure('sill',z),hingeSide:openingType==='door'?hinge as any:null,openingDirection:openingType==='door'?direction as any:'none',...(openingType==='recess'?{recessDepthMeasureId:measure('recess-depth',cutDepth),recessSide}:{})};
    }else if(kind==='group')element={...base,kind:'group',transform};
    else if(kind==='surface')element={...base,kind:'surface',transform,surfaceType:purpose as any,contour:rectangleContour(positive(width),positive(depth)),layers:material||thickness.trim()?[{id:`${id}:layer`,materialSpecVersionId:material||'unassigned:material',productVariantVersionId:null,thicknessMeasureId:measure('layer',thickness),side:'top'}]:[],substrateVersionId:null,layingDirectionDeg:null,jointWidthMeasureId:measure('joint',gap),movementJointElementIds:[]};
    else if(kind==='catalog_object'){
      const p=products.find((p:any)=>(p.version_id??p.product_variant_version_id??p.id)===product);let footprint:Contour;let variantId='unassigned:envelope';
      if(p){const raw=p.footprint??p.technical_snapshot?.footprint;const w=p.width_mm??p.dimensions?.width_mm,d=p.depth_mm??p.dimensions?.depth_mm;if(raw)footprint=typeof raw==='string'?JSON.parse(raw):raw;else if(w&&d)footprint=rectangleContour(String(w),String(d));else throw new Error('Für dieses Produkt fehlen Breite und Tiefe. Bitte ein anderes wählen oder als eigenes Produkt anlegen.');variantId=p.product_variant_version_id??p.version_id??p.id;}
      else footprint=rectangleContour(positive(width),positive(depth));
      const heightId=measure('envelope-height',p?String(p.height_mm??''):height);if(p)measurements[heightId]={...measurements[heightId],semantic:'catalog_nominal',origin:'catalog'};
      if(!parent&&Number(x)===0&&Number(y)===0){const b=contourBounds(footprint),tall=Number(p?p.height_mm??0:value(height)??0),spot=equipmentPlace({width:Number(b.maxX)-Number(b.minX),depth:Number(b.maxY)-Number(b.minY),height:tall},p?productShape(p):objectChoice,pos.zMm);transform.position=spot.position;transform.rotationDeg={...transform.rotationDeg,z:spot.rotationDeg};}
      element={...base,kind:'catalog_object',transform,productVariantVersionId:variantId,assetVersionId:null,accuracy:p?'verified_envelope':'approximate',...((p?productShape(p):objectChoice)?{displayShape:p?productShape(p):objectChoice}:{}),footprint,heightMeasureId:heightId,connectionElementIds:[],clearanceElementIds:[]};
    }else if(kind==='clearance')element={...base,kind:'clearance',transform,contour:rectangleContour(positive(width),positive(depth)),heightMeasureId:measure('height',height),hostElementId:host||null,ruleVersionId:null};
    else if(kind==='connection')element={...base,kind:'connection',transform,connectionType:connectionType as any,specificationVersionId:null,diameterMeasureId:measure('diameter',width),hostElementId:host||null};
    else if(kind==='machining'){
      const piece=snapshot.elements.find(e=>e.id===host);if(piece?.kind!=='stone_piece')throw new Error('Bitte das Steinteil wählen, das bearbeitet wird.');
      let contour:Contour;if(machiningType==='miter')contour=miterCut(snapshot,piece,Number(miterEdge),value(miterAngle,true)!,machiningFace).contour;
      else if(machiningType==='borehole'){const diameter=positive(width),radius=mm(Number(diameter)/2);if(Number(radius)*2!==Number(diameter))throw Error('Bitte den Durchmesser auf 0,02 mm genau eingeben, zum Beispiel 35 oder 35,02.');const point={xMm:mm(Number(pos.xMm)+Number(radius)),yMm:pos.yMm};contour={outer:[{kind:'circular_arc',from:{...point},to:{...point},center:{xMm:pos.xMm,yMm:pos.yMm},clockwise:false}],holes:[]};}
      else{contour=rectangleContour(positive(width),positive(depth));for(const e of contour.outer){e.from={xMm:mm(Number(e.from.xMm)+Number(pos.xMm)),yMm:mm(Number(e.from.yMm)+Number(pos.yMm))};e.to={xMm:mm(Number(e.to.xMm)+Number(pos.xMm)),yMm:mm(Number(e.to.yMm)+Number(pos.yMm))};}}
      element={...base,label:label.trim()||machiningNames[machiningType],kind:'machining',hostElementId:host,machiningType,face:machiningFace,contour,depthMeasureId:['cutout','miter'].includes(machiningType)?null:through?piece.thicknessMeasureId:measure('machining-depth',cutDepth),minimumWebMeasureId:measure('minimum-web',thickness),confirmedFasteningAssetVersionId:null,...(machiningType==='miter'?{miter:{edgeIndex:Number(miterEdge),angleDeg:value(miterAngle,true)!}}:{})};
    }else if(kind==='grave_border'){
      const joint=value(gap,true)!,parts=rectangularBorderParts(positive(width),positive(depth),positive(thickness),positive(height),joint);
      element={...base,kind:'group',transform};
      for(const part of parts){const partId=`${id}:${part.key}`,heightId=measure(part.key+':thickness',part.heightMm);
        ops.push({type:'add_element',element:{...base,id:partId,parentId:id,label:`${label} · ${part.label}`,kind:'stone_piece',transform:{position:part.position,rotationDeg:{x:'0',y:'0',z:'0'}},purpose:'memorial',finishedContour:part.contour,thicknessMeasureId:heightId,materialSpecVersionId:material||'unassigned:material',stockItemId:null,grainDirectionDeg:null,edgeTreatments:[],machiningFeatureIds:[]},measurements});
        for(const[key,size,name]of[['width',part.widthMm,'Breite'],['height',part.lengthMm,'Länge']])ops.push({type:'add_element',element:{...base,id:`${partId}:dimension:${key}`,parentId:id,label:`${part.label} · ${name}`,kind:'dimension',refs:[{elementId:partId,feature:key}],measureId:measure(part.key+':'+key,size),mode:'driving',offsetMm:'30'},measurements});
      }
      ops.push({type:'add_element',element:{...base,id:`${id}:assembly-review`,parentId:id,label:`${label} · Montageprüfung`,kind:'technical_note',point:{xMm:'0',yMm:'0',zMm:'0'},category:'approval_required',ruleVersionId:null,text:`Rechteckige Einfassung aus vier getrennten Steinen mit Stumpfstößen; ausdrücklich gewählte Stoßfuge ${joint} mm. Fundament, Befestigung, Setzfolge und örtliche Friedhofsvorgaben fachlich prüfen und mit dem passenden Regelstand dokumentieren.`}});
    }
    else if(kind==='slope'){if(!host)throw new Error('Bitte das Bauteil mit dem Gefälle wählen.');element={...base,kind:'slope',hostElementId:host,start:pos,end:{xMm:mm(Number(pos.xMm)+Number(positive(width))),yMm:pos.yMm,zMm:mm(Number(pos.zMm)+Number(value(height,true)!))},riseMeasureId:measure('rise',height),runMeasureId:measure('run',width),ruleVersionId:null};}
    else if(kind==='node')element={...base,kind:'node',point:pos};
    else element={...base,kind:'technical_note',point:pos,text,category:category as any,ruleVersionId:null};
    // Atomic batches may include references to elements later in the same batch.
    ops.push({type:kind==='opening'?'add_opening':'add_element',element,measurements} as DesignOperation);
    if(element.kind==='stone_piece'&&memorialPiece&&stackEnabled&&stackOptions.some(e=>e.id===stackPartner)){
      // Explicit, visible placement: stone centred on its Sockel, bottom on the Sockel top.
      if(purpose==='base'){
        const position=underneathPosition(applyOperations(snapshot,ops,{validate:false}),id,stackPartner);if(position)element.transform.position=position;
        ops.push(...seatOperations(applyOperations(snapshot,ops,{validate:false}),stackPartner,id),stackConstraint(stackPartner,id));
      }else{
        const position=restingPosition(applyOperations(snapshot,ops,{validate:false}),id,stackPartner);if(position)element.transform.position=position;
        ops.push(stackConstraint(id,stackPartner));
      }
    }
    onadd(ops,id);
  }catch(e){error=(e as Error).message;}}
  /** The drawing is the stage wherever there is one; everything else is a plain form. */
  const pictured=$derived(['stone_piece','room','inscription','opening','surface','grave_border'].includes(kind));
  const outlinePath=(form:MemorialShape,w:string,h:string)=>sampleRing(memorialContour(form,w,h).outer).map((point,index)=>`${index?'L':'M'}${point.xMm} ${Number(h)-Number(point.yMm)}`).join('')+'Z';
  const formChoice=$derived(kind==='stone_piece'&&purpose==='memorial'),picking=$derived(formChoice&&!formPicked&&![width,height,thickness].some(raw=>raw.trim()));
  function pickForm(form:MemorialShape){shape=form;formPicked=true;if(!width.trim())void tick().then(()=>focusMeasure('width'));}
  /** From a line of the drawing into its field. */
  function focusMeasure(key:string){const field=form?.querySelector<HTMLInputElement>(`[data-measure="${key}"]`);field?.focus();field?.select();}
  /** The stones an inscription can stand on, drawn to be tapped. */
  const surfaces=$derived(kind==='inscription'&&!host?targets.flatMap(target=>{const contour=target.kind==='stone_piece'?target.finishedContour:target.kind==='surface'?target.contour:null;if(!contour)return [];const b=contourBounds(contour),top=Number(b.minY)+Number(b.height),pad=Math.max(Number(b.width),Number(b.height))*.04;return[{id:target.id,label:target.label,view:`${-pad} ${-pad} ${Number(b.width)+pad*2} ${Number(b.height)+pad*2}`,d:sampleRing(contour.outer).map((point,index)=>`${index?'L':'M'}${Number(point.xMm)-Number(b.minX)} ${top-Number(point.yMm)}`).join('')+'Z'}];}):[]);
  /** What the stage shows for this part: names, fields and the usual proportions of measures that are still open. */
  const stage=$derived.by(()=>{
    if(kind==='room')return{mode:'room' as const,across:{key:'width',name:'Breite',value:width},up:{key:'depth',name:'Tiefe',value:depth},tall:{key:'height',name:'Höhe',value:height},thick:{key:'thickness',name:'Wand',value:thickness},typical:roomShape==='l'?[4000,3000,115,2500]:[3000,2400,115,2500]};
    if(kind==='grave_border')return{mode:'frame' as const,across:{key:'width',name:'Breite',value:width},up:{key:'depth',name:'Tiefe',value:depth},tall:{key:'height',name:'Höhe',value:height},thick:{key:'thickness',name:'Rand',value:thickness},typical:[900,1900,80,200]};
    if(kind==='surface')return{mode:'slab' as const,across:{key:'width',name:'Breite',value:width},up:{key:'depth',name:'Tiefe',value:depth},tall:null,thick:{key:'thickness',name:'Stärke',value:thickness},typical:[3000,2400,20]};
    const typical:Record<string,number[]>={memorial:shape==='circle'?[800,800,160]:[600,900,160],base:[750,150,300],countertop:[2400,600,30],floor:[600,600,20],wall:[600,900,20],sill:[1010,200,20],step:[1000,300,30]};
    return{mode:'slab' as const,across:{key:'width',name:upright?'Breite':'Länge',value:width},up:{key:'height',name:upright||purpose==='wall'?'Höhe':'Tiefe',value:height},tall:null,thick:{key:'thickness',name:purpose==='base'?'Tiefe':'Stärke',value:thickness},typical:typical[purpose]??[800,600,30]};
  });
  /** Short on the chip: the unit stands once in the heading, a word or a detail only where the sizes differ in it. */
  const sizeChips=$derived.by(()=>{
    const rows=sizePresets.map(preset=>{const unit=/ (cm|m)$/.exec(preset.name)?.[1]??'',plain=unit?preset.name.slice(0,-unit.length-1):preset.name,at=plain.search(/\d/);return{preset,unit,word:at>0?plain.slice(0,at).trim():'',size:at>0?plain.slice(at):plain};});
    const differs=(pick:(row:typeof rows[number])=>string)=>new Set(rows.map(pick)).size>1,words=differs(row=>row.word),details=differs(row=>row.preset.detail??'');
    return{unit:rows[0]?.unit??'',note:details?'':rows[0]?.preset.detail??'',rows:rows.map(row=>({...row,word:words?row.word:'',detail:details?row.preset.detail??'':''}))};
  });
  /** What the green button still needs, in words beside it. */
  const missing=$derived.by(()=>{
    if(productBusy)return 'Produktmaße werden geladen …';
    if(targetMissing)return kind==='opening'?'Zuerst braucht es eine Wand.':'Zuerst braucht es einen Stein.';
    if(undecided)return 'Bitte noch ein Produkt oder eine Form wählen.';
    const open:string[]=[],need=(raw:string,name:string)=>{if(!raw.trim())open.push(name);};
    if(requiresTarget&&!(kind==='opening'?wall:host))open.push(kind==='opening'?'die Wand':kind==='inscription'?'der Stein':'das Bauteil');
    if(kind==='room'&&roomMode==='rectangle'){need(width,'Breite');need(depth,'Tiefe');need(height,'Höhe');if(roomMeasureBasis==='clear')need(thickness,'Wandstärke');}
    if(kind==='stone_piece'){need(width,upright?'Breite':'Länge');need(height,upright||purpose==='wall'?'Höhe':'Tiefe');}
    if(kind==='inscription')need(text,'der Text');
    if(kind==='grave_border'){need(width,'Breite');need(depth,'Tiefe');need(height,'Höhe');need(thickness,'Randbreite');need(gap,'Stoßfuge');}
    return open.length?`Es fehlt noch: ${open.join(', ')}.`:'';
  });
</script>
{#snippet picture()}<div class="draft-stage">
  {#if targetMissing}<div class="stage-start"><Icon name={kind==='opening'?'box':'pen'} size={34}/>{@render prerequisite()}</div>
  {:else if picking}<div class="starters forms draft-preview"><h3>Welche Form soll der Stein haben?</h3><div role="group" aria-label="Grundform auswählen">{#each memorialShapes as entry}<button type="button" aria-pressed={formPicked&&shape===entry.id} onclick={()=>pickForm(entry.id)}><svg viewBox="-4 -4 108 148" aria-hidden="true"><path d={outlinePath(entry.id,'100',entry.id==='circle'?'100':'140')} transform={entry.id==='circle'?'translate(0 40)':undefined}/></svg><span>{entry.label}</span></button>{/each}</div></div>
  {:else if surfaces.length}<div class="starters"><h3>Auf welchen Stein kommt die Schrift?</h3><div>{#each surfaces as item (item.id)}<button type="button" onclick={()=>host=item.id}><svg viewBox={item.view} aria-hidden="true"><path d={item.d}/></svg><strong>{item.label}</strong></button>{/each}</div></div>
  {:else if kind==='opening'}<OpeningWallPreview {snapshot} wallId={wall} offsetMm={axisOffset} widthMm={width} onselect={id=>wall=id}/>
  {:else if kind!=='inscription'}{#if kind==='room'&&roomMode==='walls'}<div class="stage-start"><Icon name="box" size={34}/><strong>Raum aus vorhandenen Wänden</strong><p>Wählen Sie rechts die Wände, die den Raum umschließen.</p></div>{:else}<PartStage {...stage} shape={kind==='stone_piece'&&purpose!=='base'?shape:'rectangle'} {radius} {archRise} {upright} material={previewMaterial} axis={roomMeasureBasis==='axis'} notch={kind==='room'&&roomShape==='l'?{width:notchWidth,depth:notchDepth,corner:notchCorner}:null} shapes={formChoice} onshape={pickForm} onpick={focusMeasure}/>{/if}
  {:else}<DraftElementPreview {kind} notch={null} {width} {height} {depth} {thickness} shape={purpose==='base'?'rectangle':shape} {radius} {archRise} {text} {gap} {maxWidth} u={x} v={z} fontKey={previewFontKey} color={previewColor} hostId={host} {snapshot} purpose="" material={previewMaterial}/>{/if}
</div>{/snippet}
{#snippet prerequisite()}<strong>{kind==='opening'?'Eine Öffnung braucht eine Wand.':kind==='inscription'?'Ihre Inschrift braucht einen Stein.':'Diese Bearbeitung braucht ein Bauteil.'}</strong><p>{kind==='opening'?'Legen Sie zuerst die Wand an. Danach geht es hier weiter.':'Legen Sie zuerst den Stein an. Ihre Eingaben hier bleiben stehen.'}</p>{#if onprerequisite}<button type="button" class="btn primary" onclick={requestPrerequisite}>{kind==='opening'?'Zuerst Wand anlegen':'Zuerst Stein anlegen'}</button>{/if}{/snippet}
{#snippet foot()}{#if missing}<p role="status">{missing}</p>{/if}<button type="button" class="btn" onclick={onclose}>Abbrechen</button><button type="submit" form={`${dialogId}-form`} class="btn primary" disabled={productBusy||targetMissing||undecided}>In den Plan übernehmen</button>{/snippet}
{#if shown}<StageDialog id={`${dialogId}-title`} title={dialogTitle} size={pictured?'wide':'narrow'} steady={kind==='catalog_object'} stage={pictured?picture:undefined} {foot} {onclose}>
  <form id={`${dialogId}-form`} class="part-form" bind:this={form} onsubmit={add}>
    {#if error}<p class="message stop" role="alert">{error}</p>{/if}
    {#if kind==='catalog_object'}
      {#if equipmentOpen||product||!objectChoice}<ProductPicker id="add-product-version" initial={products} value={product} shapeKeys={equipment.flatMap(([,keys])=>keys)} shape={matching?objectChoice:null} onshape={chooseShape} bind:engaged={finding} onchange={chooseProduct}/>{/if}
      {#if productBusy}<p class="quiet" role="status">Produktmaße werden geladen …</p>{/if}
      {#if !product}{#if (equipmentOpen||!objectChoice)&&finding}{:else if equipmentOpen||!objectChoice}<section class="shapes"><h3>Oder ohne Hersteller: eine Form setzen</h3>{#each equipment as [title,keys]}<div class="equipment" role="group" aria-label={title}><span>{title}</span><div>{#each keys as key}<button type="button" aria-pressed={objectChoice===key} onclick={()=>chooseShape(key)}><ShapeIcon shape={key} size={36}/>{objectShape(key)!.label}</button>{/each}</div></div>{/each}</section>
        {:else}<div class="chosen-shape"><ShapeIcon shape={objectChoice} size={40}/><div><strong>{objectShape(objectChoice)!.label}</strong><span class="quiet">Neutrale Form in üblicher Größe. Ein Herstellerprodukt können Sie auch später zuordnen.</span></div><div class="row"><button type="button" class="btn small" onclick={()=>{matching=true;equipmentOpen=true;}}>Passendes Produkt</button><button type="button" class="btn small" onclick={()=>{matching=false;equipmentOpen=true;}}>Andere Form</button></div></div>{/if}
      {:else}<p class="quiet">Im Plan steht eine vereinfachte Form in den Außenmaßen. {brandNote}</p>{/if}
    {/if}
    {#if !undecided}
      {#if targetMissing&&!pictured}<div class="message first">{@render prerequisite()}</div>{/if}
      {#if kind==='inscription'||kind==='machining'||kind==='slope'}<div class="field"><label>{kind==='inscription'?'Beschriftungsfläche':'Bezugsbauteil'}<select use:searchableSelect={host} data-dependent-target bind:value={host} required disabled={targetMissing} aria-describedby={targets.length>1?'add-target-hint':undefined}><option value="">{targets.length>1?'Passendes Bauteil wählen':'Bitte wählen'}</option>{#each targets as item}<option value={item.id}>{item.label}</option>{/each}</select></label>{#if targets.length>1}<small id="add-target-hint">{host?'Alles hier gehört zu diesem Bauteil.':'Mehrere Bauteile passen. Bitte eines wählen.'}</small>{/if}</div>{/if}
      {#if kind==='stone_piece'||kind==='surface'}<label>{kind==='surface'?'Flächenart':'Bauteilart'}<select use:searchableSelect={purpose} bind:value={purpose} onchange={()=>{if(kind==='stone_piece')purposeChanged();}} onfocus={()=>{if(kind==='surface'&&!['floor','wall','ceiling','shower','inscription'].includes(purpose))purpose='floor';if(kind==='stone_piece'&&snapshot.kind==='memorial'&&purpose==='countertop')purpose='memorial';}}>{#each kind==='surface'?[['floor','Boden'],['wall','Wand'],['ceiling','Decke'],['shower','Dusche'],['inscription','Beschriftungsfläche']]:[['memorial','Grabmal / Stele'],...(snapshot.kind==='memorial'?[['base','Sockel']]:[]),['countertop','Waschtisch- / Arbeitsplatte'],['floor','Bodenplatte'],['wall','Wandplatte'],['sill','Fensterbank'],['step','Stufe / Podest'],['other','Anderes Bauteil']] as option}<option value={option[0]}>{option[1]}</option>{/each}</select></label>{/if}
      {#if kind==='machining'}
        <fieldset><legend>Was wird bearbeitet?</legend><div class="choices">{#each Object.entries(machiningNames) as [key,name]}<label><input type="radio" name={`${dialogId}-machining`} value={key} bind:group={machiningType} onchange={()=>{label=machiningNames[machiningType];if(machiningType==='drip_edge')machiningFace='back';}}/><span>{name}</span></label>{/each}</div></fieldset>
        {#if machiningType!=='cutout'}<fieldset><legend>Auf welcher Seite?</legend><div class="choices"><label><input type="radio" name={`${dialogId}-face`} value="front" bind:group={machiningFace}/><span>Vorderseite / Oberseite</span></label><label><input type="radio" name={`${dialogId}-face`} value="back" bind:group={machiningFace}/><span>Rückseite / Unterseite</span></label></div></fieldset>{/if}
        {#if machiningType==='miter'}<div class="pair"><label>Kante<select use:searchableSelect={miterEdge} bind:value={miterEdge}>{#if machiningHost?.kind==='stone_piece'}{#each machiningHost.finishedContour.outer as _,index}<option value={String(index)}>Kante {index+1}, {edgeSide(machiningHost.finishedContour,index)}</option>{/each}{/if}</select></label><label>Gehrungswinkel (Grad)<input bind:value={miterAngle} inputmode="decimal" placeholder="z. B. 45" required/></label></div><p class="quiet">Die Breite ergibt sich aus Steinstärke und Winkel. Geht an geraden Kanten rechteckiger Steine.</p>
        {:else if machiningType!=='cutout'}<div><label class="tick"><input type="checkbox" bind:checked={through}/><span>Durch die ganze Stärke</span></label>{#if !through}<label>Tiefe der Bearbeitung ({units.unit})<LengthInput bind:value={cutDepth} inputmode="decimal" placeholder="Noch offen"/></label>{/if}</div>{/if}
      {/if}
      {#if kind==='opening'}<fieldset><legend>Was kommt in die Wand?</legend><div class="choices tight">{#each Object.entries(openingNames) as [key,name]}<label><input type="radio" name={`${dialogId}-opening`} value={key} bind:group={openingType} onchange={openingTypeChanged}/><span>{name}</span></label>{/each}</div></fieldset>
        <div class="field"><label>Bezugswand<select use:searchableSelect={wall} data-dependent-target bind:value={wall} required disabled={targetMissing} aria-describedby={targets.length>1?'add-wall-hint':undefined}><option value="">Wand wählen</option>{#each targets as e}<option value={e.id}>{e.label}</option>{/each}</select></label>{#if targets.length>1}<small id="add-wall-hint">{wall?'Die Öffnung liegt in der ausgewählten Wand.':'Hier wählen oder im Grundriss antippen.'}</small>{/if}</div>{/if}
      {#if kind==='inscription'}<div class="field"><label>Text der Inschrift<textarea bind:value={text} rows="4" required placeholder={'Anna Seidel\n1948 – 2025'} aria-describedby={`${dialogId}-text-help`}></textarea></label><small id={`${dialogId}-text-help`}>Schreibweise und Zeilen bleiben genau so, auch * und †.</small></div>
        <fieldset><legend>Lage auf dem Stein</legend><div class="choices tight">{#each inscriptionPresets as [key,name]}<button type="button" aria-pressed={placement===key} onclick={()=>placement=key}>{name}</button>{/each}</div><p class="quiet under">{placement==='custom'?'Eigene Abstände, siehe unten.':presetUV?`Mitte ${Math.round(Number(presetUV.uMm))} mm von links, letzte Zeile ${Math.round(Number(presetUV.vMm))} mm von unten.`:''} Danach lässt sich die Schrift auf dem Stein ziehen.</p></fieldset>
        <div class="font-row"><label class="grow">Entwurfsschrift<select use:searchableSelect={previewFontKey} id="add-design-font" bind:value={previewFontKey}>{#each planningFonts as entry}<option value={entry.key}>{entry.label}</option>{/each}</select></label><label>Schriftfarbe<input type="color" bind:value={previewColor}/></label></div>{/if}
      {#if kind==='grave_border'}<p class="quiet">Es entstehen vier Steine: zwei durchgehende quer, zwei längs dazwischen. Fundament und Befestigung bleiben als Prüfpunkt offen.</p>{/if}
      {#if kind==='wall'}<div class="pair"><label>Beginnt an<select use:searchableSelect={startNode} bind:value={startNode}><option value="">Neuer Punkt</option>{#each snapshot.elements.filter(e=>e.kind==='node') as node}<option value={node.id}>{node.label}</option>{/each}</select></label><label>Endet an<select use:searchableSelect={endNode} bind:value={endNode}><option value="">Neuer Punkt</option>{#each snapshot.elements.filter(e=>e.kind==='node') as node}<option value={node.id}>{node.label}</option>{/each}</select></label></div>{/if}
      {#if kind==='room'&&roomMode==='rectangle'}<fieldset><legend>Raumform</legend><div class="choices even"><button type="button" aria-pressed={roomShape==='rectangle'} onclick={()=>roomShape='rectangle'}><svg class="corner" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/></svg>Rechteck</button><button type="button" aria-pressed={roomShape==='l'} onclick={()=>roomShape='l'}><svg class="corner" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h10v8h6v8H4z"/></svg>L-Form</button></div></fieldset>{/if}
      {#if sizePresets.length}<div role="group" aria-label={kind==='room'?'Übliche Raumgrößen':'Übliche Größen'}><span class="group-title">{purpose==='base'&&kind==='stone_piece'?'Vorschlag':'Übliche Größen'}{sizeChips.unit?` in ${sizeChips.unit}`:''}</span><div class="choices sizes">{#each sizeChips.rows as {preset,word,size,detail}}<button type="button" aria-pressed={presetActive(preset)} aria-label={[preset.name,detail].filter(Boolean).join(', ')} onclick={()=>applyPreset(preset)}><span>{#if word}<small>{word}</small> {/if}<strong>{size}</strong>{#if detail} <small>{detail}</small>{/if}</span></button>{/each}</div>{#if sizeChips.note}<p class="quiet note">{sizeChips.note}</p>{/if}</div>{/if}
      <div class="measures"><div class="pair">
        {#if ['room','stone_piece','wall','opening','surface','catalog_object','clearance','machining','grave_border','slope','connection'].includes(kind)&&!product&&!(kind==='machining'&&machiningType==='miter')&&!(kind==='room'&&roomMode==='walls')&&!(kind==='wall'&&endNode)}<label>{kind==='connection'||kind==='machining'&&machiningType==='borehole'?'Durchmesser':kind==='slope'?'Länge des Gefälles':kind==='wall'?'Länge nach rechts':kind==='room'?(roomMeasureBasis==='clear'?'Lichte Raumbreite':'Achsbreite'):kind==='opening'?'Öffnungsbreite':kind==='stone_piece'&&!upright?'Länge':'Breite'} ({units.unit})<LengthInput data-width-input data-measure="width" bind:value={width} inputmode="decimal" required={['room','stone_piece','wall','surface','catalog_object','clearance','machining','grave_border','slope'].includes(kind)}/></label>{/if}
        {#if ['room','wall','surface','catalog_object','clearance','machining','grave_border'].includes(kind)&&!product&&!(kind==='machining'&&['borehole','miter'].includes(machiningType))&&!(kind==='room'&&roomMode==='walls')&&!(kind==='wall'&&endNode)}<label>{kind==='wall'?'Länge nach oben':kind==='room'?(roomMeasureBasis==='clear'?'Lichte Raumtiefe':'Achstiefe'):'Tiefe'} ({units.unit})<LengthInput data-measure="depth" bind:value={depth} inputmode="decimal" required/></label>{/if}
        {#if ['room','stone_piece','inscription','opening','wall','catalog_object','clearance','grave_border','slope'].includes(kind)&&!product&&!(kind==='room'&&roomMode==='walls')}<label>{kind==='inscription'?'Gewünschte Zeichenhöhe':kind==='slope'?'Höhenunterschied':kind==='room'?'Raumhöhe':kind==='wall'?'Wandhöhe':kind==='opening'?'Öffnungshöhe':kind==='stone_piece'&&!upright?(purpose==='wall'?'Höhe':'Tiefe'):'Höhe'} ({units.unit})<LengthInput data-measure="height" bind:value={height} inputmode="decimal" required={kind==='stone_piece'||kind==='room'&&roomMode==='rectangle'}/></label>{/if}
        {#if ['room','stone_piece','wall','surface','machining','grave_border'].includes(kind)&&!(kind==='room'&&roomMode==='walls')}<label>{kind==='room'||kind==='wall'?'Wandstärke ohne Belag':kind==='machining'?'Steg, der stehen bleibt':kind==='grave_border'?'Randbreite':kind==='stone_piece'&&purpose==='base'?'Tiefe':'Materialstärke'} ({units.unit})<LengthInput data-measure="thickness" bind:value={thickness} inputmode="decimal" placeholder={kind==='room'&&roomMeasureBasis==='clear'?'z. B. 11,5 cm':'Noch offen'} required={kind==='room'&&roomMode==='rectangle'&&roomMeasureBasis==='clear'}/></label>{/if}
        {#if kind==='inscription'}<label>Zeilenabstand ({units.unit})<LengthInput bind:value={gap} inputmode="decimal" placeholder="Offen"/></label><label class="wide">Maximale Schriftbreite ({units.unit})<LengthInput bind:value={maxWidth} inputmode="decimal" placeholder="Ohne Grenze"/></label>{/if}
        {#if formChoice&&shape==='rounded'}<label>Eckenradius ({units.unit})<LengthInput bind:value={radius} inputmode="decimal" placeholder="12 % der Seite"/></label>{/if}{#if formChoice&&shape==='segment_arch'}<label>Bogenhöhe ({units.unit})<LengthInput bind:value={archRise} inputmode="decimal" placeholder="18 % der Breite"/></label>{/if}
        {#if kind==='surface'}<label>Fugenbreite ({units.unit})<LengthInput bind:value={gap} inputmode="decimal" placeholder="Offen"/></label>{/if}
        {#if kind==='grave_border'}<label>Stoßfuge ({units.unit})<LengthInput bind:value={gap} inputmode="decimal" placeholder="z. B. 3, auch 0" required/></label>{/if}
      </div>
      {#if kind==='wall'&&!endNode}<p class="quiet">Auch 0 oder ein Minuswert ist möglich, solange die Wand eine Länge hat.</p>{:else if kind!=='inscription'&&!product&&!['group','node','technical_note'].includes(kind)}<p class="quiet">Maße in {units.unit}. „80 cm“ oder „0,8 m“ geht auch.</p>{/if}</div>
      {#if kind==='opening'&&openingType==='recess'}<div class="field"><label>Tiefe der Nische ({units.unit})<LengthInput bind:value={cutDepth} inputmode="decimal" placeholder="Noch offen" aria-describedby={`${dialogId}-niche-help`}/></label><small id={`${dialogId}-niche-help`}>Gemessen ab der rohen Wand, ohne Belag.</small></div><fieldset><legend>Auf welcher Seite, von A nach B gesehen?</legend><div class="choices even"><label><input type="radio" name={`${dialogId}-recess`} value="left" bind:group={recessSide}/><span>Links</span></label><label><input type="radio" name={`${dialogId}-recess`} value="right" bind:group={recessSide}/><span>Rechts</span></label></div></fieldset>{/if}
      {#if kind==='room'&&roomMode==='rectangle'&&roomShape==='l'}<fieldset><legend>Welche Ecke fehlt?</legend><div class="choices corners">{#each notchCorners as [key,name,path]}<button type="button" aria-pressed={notchCorner===key} onclick={()=>notchCorner=key}><svg class="corner" viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg>{name}</button>{/each}</div><div class="pair under"><label>Breite der Ecke ({units.unit})<LengthInput data-measure="notchWidth" bind:value={notchWidth} inputmode="decimal" required/></label><label>Tiefe der Ecke ({units.unit})<LengthInput data-measure="notchDepth" bind:value={notchDepth} inputmode="decimal" required/></label></div></fieldset>{/if}
      {#if kind==='room'&&roomMode==='rectangle'}<fieldset><legend>Wie wurde gemessen?</legend><div class="choices even"><label><input type="radio" name={`${dialogId}-measure-basis`} value="clear" bind:group={roomMeasureBasis}/><span>Innen, von Wand zu Wand</span></label><label><input type="radio" name={`${dialogId}-measure-basis`} value="axis" bind:group={roomMeasureBasis}/><span>Bis zur Wandmitte (Bauplan)</span></label></div></fieldset>{/if}
      {#if memorialPiece&&stackOptions.length}{@const partner=stackOptions.find(e=>e.id===stackPartner)}<fieldset class="stack-option"><legend class="sr-only">Lage auf dem Sockel</legend><label class="tick"><input type="checkbox" bind:checked={stackEnabled}/><span>Stein mittig auf Sockel stellen<small>{purpose==='base'?`Der Sockel kommt unter „${partner?.label??'den Stein'}“.`:`Der Stein steht auf „${partner?.label??'dem Sockel'}“.`} Ändert sich der Sockel, geht der Stein mit.</small></span></label>{#if stackEnabled&&stackOptions.length>1}<label>{purpose==='base'?'Stein auf diesem Sockel':'Sockel'}<select bind:value={stackPartner}>{#each stackOptions as option}<option value={option.id}>{option.label}</option>{/each}</select></label>{/if}</fieldset>{/if}
      {#if kind==='opening'&&openingType==='door'}<div class="pair door"><fieldset><legend>Wo sitzen die Bänder?</legend><div class="choices tight"><label><input type="radio" name={`${dialogId}-hinge`} value="left" bind:group={hinge}/><span>Links</span></label><label><input type="radio" name={`${dialogId}-hinge`} value="right" bind:group={hinge}/><span>Rechts</span></label></div></fieldset><label>Wohin geht die Tür auf?<select use:searchableSelect={direction} bind:value={direction}><option value="inward">Nach innen</option><option value="outward">Nach außen</option><option value="sliding">Schiebetür</option><option value="none">Ohne Türblatt</option></select></label></div>{/if}
      {#if kind==='connection'}<fieldset><legend>Welcher Anschluss?</legend><div class="choices">{#each [['water','Wasser'],['waste','Abfluss'],['electric','Elektro'],['fastening','Befestigung'],['joint','Fuge'],['other','Andere']] as [key,name]}<label><input type="radio" name={`${dialogId}-connection`} value={key} bind:group={connectionType}/><span>{name}</span></label>{/each}</div></fieldset>{/if}
      {#if kind==='connection'||kind==='clearance'}<label>Gehört zu<select use:searchableSelect={host} bind:value={host}><option value="">Keinem Bauteil</option>{#each snapshot.elements.filter(e=>['stone_piece','surface','catalog_object','wall'].includes(e.kind)) as item}<option value={item.id}>{item.label}</option>{/each}</select></label>{/if}
      {#if kind==='technical_note'}<label>Hinweistext<textarea bind:value={text} rows="4" required></textarea></label><fieldset><legend>Wofür ist der Hinweis?</legend><div class="choices">{#each [['information','Information'],['installation','Für die Montage'],['approval_required','Muss freigegeben werden'],['source','Quelle oder Regel']] as [key,name]}<label><input type="radio" name={`${dialogId}-category`} value={key} bind:group={category}/><span>{name}</span></label>{/each}</div></fieldset>{/if}
      {#if ['stone_piece','surface','grave_border','room'].includes(kind)}<div class="stone-choice"><label for={`${dialogId}-material-version`}>{kind==='room'?'Bodenbelag':'Naturstein'} <span class="quiet">freiwillig</span></label><MaterialPicker id={`${dialogId}-material-version`} materials={stoneMaterials} value={material} onchange={value=>material=value}/></div>{/if}
      <label>Bezeichnung<input bind:value={label} required/></label>
      {#if kind==='inscription'}<details class="more"><summary>Herstellerschrift und Bestellangaben</summary><div><div class="field"><label>Herstellerschrift<select use:searchableSelect={font} bind:value={font} aria-describedby={`${dialogId}-font-help`}><option value="">Später festlegen ({fonts.length} zur Auswahl)</option>{#each fonts as entry}<option value={entry.version_id??entry.id}>{entry.name} · {entry.selection_ref} · {entry.supply_form==='wording'?'Schriftzug':'Einzelbuchstaben'}</option>{/each}</select></label><small id={`${dialogId}-font-help`}>Zeigt das Bild des Herstellers. Umriss und Befestigung der Zeichen sind damit noch nicht geprüft.</small></div><label>Artikelnummer der Schrift<input bind:value={article} placeholder="freiwillig"/></label><div><label for={`${dialogId}-inscription-material`}>Material der Schrift</label><ReferencePicker id={`${dialogId}-inscription-material`} reference="material-versions" initial={materials} value={material} onchange={value=>material=value}/><p class="quiet">Den Stein selbst ändern Sie am Stein{host?` „${targets.find(target=>target.id===host)?.label??''}“`:''}.</p></div></div></details>{/if}
      <details class="more" open={['opening','machining','wall','node','connection'].includes(kind)}><summary>{kind==='opening'?'Lage in der Wand':kind==='machining'?'Lage auf dem Stein':kind==='inscription'?'Abstände auf dem Stein':'Lage im Plan'}</summary><div><p class="quiet" id={`${dialogId}-placement-help`}>{kind==='opening'?'Der Abstand läuft von A in Pfeilrichtung nach B. Neue Öffnungen sitzen zunächst mittig.':kind==='room'&&roomMeasureBasis==='clear'?'Gezählt wird ab der inneren Ecke links unten.':kind==='inscription'?'Von links bis zur Mitte der Schrift, von unten bis zur letzten Zeile.':kind==='machining'?`Gezählt wird ab dem Nullpunkt des Steins, meist links unten.${machiningType==='borehole'?' Eine Bohrung ist noch keine geprüfte Befestigung.':''}`:inFront?'Die Einfassung liegt mittig vor dem Stein. Danach lässt sie sich im Plan ziehen.':'Ohne Angabe liegt das Teil bei 0 / 0. Danach lässt es sich im Plan ziehen.'}</p>
        {#if kind==='opening'&&cornerAllowance!==null}<fieldset><legend>Abstand gemessen ab</legend><div class="choices even"><label><input type="radio" name="opening-offset-basis" value="corner" bind:group={openingOffsetFrom}/><span>Innenecke</span></label><label><input type="radio" name="opening-offset-basis" value="axis" bind:group={openingOffsetFrom}/><span>Achspunkt A</span></label></div><p class="quiet under">{openingOffsetFrom==='corner'?`Im Plan steht der Abstand ab Achspunkt A, also ${String(cornerAllowance).replace('.',',')} mm mehr (halbe Wandstärke).`:'Achspunkt A liegt in der Mitte der Wand, nicht in der inneren Ecke.'}</p></fieldset>{/if}
        {#if !(kind==='machining'&&machiningType==='miter')}<div class="pair">{#if !(kind==='room'&&roomMode==='walls')&&!(kind==='wall'&&startNode)}<label>{kind==='inscription'?'Abstand von links':kind==='opening'?'Abstand längs der Wand':kind==='machining'&&machiningType==='borehole'?'Bohrmitte von links':'Von links (X)'} ({units.unit})<LengthInput bind:value={x} roundMm={kind==='inscription'} oninput={()=>{if(kind==='inscription')placement='custom';offsetTyped=true;}} inputmode="decimal" aria-describedby={kind==='opening'||kind==='inscription'?`${dialogId}-placement-help`:undefined} required/></label>{/if}{#if !['inscription','opening'].includes(kind)&&!(kind==='room'&&roomMode==='walls')&&!(kind==='wall'&&startNode)}<label>{kind==='machining'&&machiningType==='borehole'?'Bohrmitte von unten':'Von unten (Y)'} ({units.unit})<LengthInput bind:value={y} oninput={()=>offsetTyped=true} inputmode="decimal" required/></label>{/if}{#if kind!=='machining'&&!(kind==='wall'&&startNode)}<label>{kind==='room'&&roomMode==='walls'?'Oberkante Fertigfußboden':kind==='inscription'?'Abstand von unten':kind==='opening'?'Brüstungshöhe':kind==='stone_piece'&&!upright&&purpose!=='wall'?'Oberkante über Boden':'Höhe über Boden (Z)'} ({units.unit})<LengthInput bind:value={z} roundMm={kind==='inscription'} oninput={()=>{if(kind==='inscription')placement='custom';else if(kind==='grave_border')offsetTyped=true;}} aria-describedby={kind==='inscription'?`${dialogId}-placement-help`:undefined} inputmode="decimal" required/></label>{/if}</div>{/if}
      </div></details>
      {#if kind==='room'}<details class="more" open={roomMode==='walls'}><summary>Vorhandene Wände nutzen · Wandecken</summary><div><fieldset><legend>Woraus entsteht der Raum?</legend><div class="choices even"><label><input type="radio" name={`${dialogId}-room-mode`} value="rectangle" bind:group={roomMode}/><span>Neue Wände</span></label><label><input type="radio" name={`${dialogId}-room-mode`} value="walls" bind:group={roomMode}/><span>Vorhandene Wände</span></label></div></fieldset>{#if roomMode==='walls'}<RoomWalls {snapshot} bind:boundary={roomBoundary}/>{:else}{@render corners()}{/if}</div></details>{/if}
      {#if kind==='wall'}<details class="more"><summary>Wandecken</summary><div>{@render corners()}</div></details>{/if}
      <details class="more"><summary>Bestand, Rückbau & Gruppierung</summary><div class="pair"><label>Planungsphase<select use:searchableSelect={phase} bind:value={phase}><option value="planned">Geplant</option><option value="existing">Bestand</option><option value="demolition">Rückbau</option></select></label><label>Gruppe<select use:searchableSelect={parent} bind:value={parent}><option value="">Keine Gruppe</option>{#each snapshot.elements.filter(e=>e.kind==='group') as g}<option value={g.id}>{g.label}</option>{/each}</select></label></div></details>
    {/if}
  </form>
</StageDialog>{/if}
{#snippet corners()}<fieldset><legend>Wie treffen Wände in der Ecke zusammen?</legend><div class="choices even"><label><input type="radio" name={`${dialogId}-join`} value="miter" bind:group={joinStyle}/><span>Auf Gehrung</span></label><label><input type="radio" name={`${dialogId}-join`} value="legacy_overlap" bind:group={joinStyle}/><span>Überlappend</span></label></div><p class="quiet under">Das bestimmt nur die Zeichnung, nicht Statik oder Abdichtung.</p></fieldset>{/snippet}
<style>
  .group-title { display: block; margin-bottom: 8px; font-weight: 550; } .note { margin-top: 8px !important; }
  .under { padding-top: 10px; }
  .measures { display: grid; gap: 10px; }
  .font-row { display: flex; gap: 14px; align-items: end; } .grow { flex: 1; }
  .corner { width: 24px; height: 24px; flex: none; } .corner path { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
  .corners { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); } .door { align-items: start; }
  .stone-choice label { display: flex; align-items: baseline; gap: 8px; }
  .stack-option { padding: 5px 16px; border-radius: var(--radius-control); background: var(--accent-wash); } .stack-option > label:not(.tick) { margin-bottom: 12px; }
  .shapes { display: grid; gap: 18px; padding-top: 18px; border-top: 1px solid var(--line-soft); }
  .equipment > span { display: block; margin-bottom: 8px; color: var(--muted); font-weight: 500; }
  .equipment > div { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
  .equipment button { display: grid; align-content: center; justify-items: center; gap: 7px; min-height: 92px; padding: 10px 8px; border: 0; border-radius: var(--radius-control); background: var(--surface-raised); box-shadow: inset 0 0 0 1px var(--line); color: var(--ink); font: inherit; font-size: var(--type-note); line-height: 1.25; text-align: center; overflow-wrap: anywhere; hyphens: auto; cursor: pointer; transition: background var(--move-fast) var(--ease), box-shadow var(--move-fast) var(--ease); }
  .equipment button :global(svg) { color: var(--forest); } .equipment button[aria-pressed=true] { background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); font-weight: 600; } .equipment button:focus-visible { outline: 2px solid var(--forest); outline-offset: 2px; }
  @media (hover: hover) { .equipment button:hover { background: var(--wash); } }
  .chosen-shape { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 14px 16px; border-radius: var(--radius-control); background: var(--accent-wash); box-shadow: inset 0 0 0 2px var(--forest); } .chosen-shape > :global(svg) { flex: none; color: var(--forest); } .chosen-shape > div:not(.row) { flex: 1; min-width: 200px; } .chosen-shape strong { display: block; }
  .first { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 18px; align-items: center; } .first :global(p) { grid-column: 1; } .first :global(.btn) { grid-area: 1 / 2 / 3 / 3; white-space: nowrap; }
  /* The drawing fills the bench; the measures stand below it like on a template. */
  .starters { display: grid; flex: 1; align-content: center; justify-items: center; gap: 6px; padding: 24px 28px; overflow-y: auto; text-align: center; } .starters h3 { margin: 0; font: 620 1.375rem/1.3 var(--font-display); font-stretch: 108%; }
  .starters > div { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; width: 100%; margin-top: 18px; }
  .starters button { display: grid; flex: 1 1 158px; align-content: end; justify-items: center; gap: 1px; max-width: 220px; padding: 18px 14px 14px; border: 0; border-radius: var(--radius-panel); background: var(--surface-raised); box-shadow: var(--bevel), var(--contact); color: var(--ink); font: inherit; line-height: 1.4; cursor: pointer; transition: transform var(--move-fast) var(--ease), box-shadow var(--move-fast) var(--ease); }
  @media (prefers-reduced-motion: reduce) { .starters button { transition: none; } .starters button:hover { transform: none !important; } }
  .starters button svg { width: 100%; height: clamp(96px, 20vh, 168px); margin-bottom: 12px; } .starters button path { fill: var(--wash); stroke: var(--ink); stroke-width: 1.6; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
  .starters strong { font-weight: 600; overflow-wrap: anywhere; }
  .forms > div { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; } .forms button { max-width: none; padding: 12px 8px 10px; font-size: var(--type-note); line-height: 1.25; } .forms button svg { height: clamp(70px, 12.5vh, 118px); margin-bottom: 8px; } .forms button span { min-height: 2.5em; }
  .starters button:focus-visible { outline: 2px solid var(--forest); outline-offset: 3px; } @media (hover: hover) { .starters button:hover { transform: translateY(-2px); box-shadow: var(--bevel), var(--cast); } }
  .draft-stage { display: flex; flex: 1; flex-direction: column; min-height: 0; }
  .stage-start { display: grid; flex: 1; align-content: center; justify-items: center; gap: 10px; padding: 24px; text-align: center; } .stage-start > :global(svg) { color: var(--muted); } .stage-start :global(strong) { font: 620 1.375rem/1.3 var(--font-display); } .stage-start :global(p) { max-width: 36ch; color: var(--muted); font-size: 1rem; } .stage-start :global(.btn) { margin-top: 8px; }
  .draft-stage :global(.draft-preview) { --preview-stroke: color-mix(in srgb, var(--ink) 62%, transparent); --preview-fill: var(--paper); flex: 1; min-height: 0; padding: 28px 28px 20px; box-sizing: border-box; }
  .draft-stage :global(.draft-preview.part-stage) { padding: 0; }
  .draft-stage :global(.draft-preview > header) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .draft-stage :global(.draft-preview > svg) { flex: 1; height: auto; min-height: 0; margin: 0 0 18px; filter: drop-shadow(0 10px 12px rgb(29 31 30 / .22)); }
  .draft-stage :global(.draft-preview > dl) { display: flex; flex: none; flex-wrap: wrap; justify-content: center; gap: 6px 30px; }
  .draft-stage :global(.draft-preview > dl > div) { display: grid; justify-items: center; gap: 0; padding: 0; border: 0; } .draft-stage :global(.draft-preview dt) { font-size: var(--type-note); } .draft-stage :global(.draft-preview dd) { font: 620 1.125rem/1.3 var(--font-display); }
  .draft-stage :global(.draft-preview > p) { flex: none; margin: 10px auto 0; max-width: 62ch; font-size: var(--type-note); line-height: 1.45; text-align: center; }
  .draft-stage :global(.draft-preview .preview-empty) { flex: 1; min-height: 0; } .draft-stage :global(.draft-preview .preview-empty p) { max-width: 30ch; font-size: 1.0625rem; line-height: 1.45; }
  .draft-stage :global(.wall-preview) { display: flex; flex: 1; flex-direction: column; min-height: 0; margin: 0; padding: 18px 20px; border: 0; border-radius: 0; background: none; box-sizing: border-box; }
  .draft-stage :global(.wall-preview > svg) { flex: 1; min-height: 0; max-height: none; height: auto; } .draft-stage :global(.wall-preview > figcaption) { flex: none; justify-content: center; text-align: center; font-size: 1.0625rem; } .draft-stage :global(.wall-preview > p) { flex: none; padding: 0 0 4px; font-size: var(--type-note); text-align: center; }
  @media (max-width: 860px) { .starters { align-content: start; padding: 14px 16px; } .starters h3 { font-size: 1.1875rem; } .starters > div { flex-wrap: nowrap; justify-content: flex-start; margin-inline: -16px; padding: 2px 16px 10px; width: calc(100% + 32px); box-sizing: border-box; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; margin-top: 10px; } .starters button { flex: 0 0 156px; scroll-snap-align: center; padding: 14px 10px 12px; } .starters button svg { height: 116px; } .forms > div { display: flex; } .forms button { flex: 0 0 132px; padding: 14px 10px 6px; } .forms button svg { height: clamp(84px, calc(33dvh - 138px), 200px); } .forms button span { min-height: 0; padding-bottom: 6px; }
    .draft-stage :global(.draft-preview) { padding: 14px 16px 10px; } .draft-stage :global(.draft-preview > p) { display: none; } .draft-stage :global(.draft-preview > svg) { margin-bottom: 8px; } .draft-stage :global(.wall-preview) { padding: 10px 12px; } .draft-stage :global(.wall-preview figcaption) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .equipment > div { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); } }
</style>
