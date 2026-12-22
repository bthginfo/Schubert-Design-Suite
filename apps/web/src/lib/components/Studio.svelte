<script lang="ts">
  import PlanningPdfReview from "./studio/PlanningPdfReview.svelte";
  import {letteringFinishes,objectShapes,objectShape,detectObjectShape,planningPresets,planningPreset,sourceLinkLabel,type PlanningPreset} from '@schubert/contracts';
  import LengthInput from './studio/LengthInput.svelte';
  import {planDimensions,readableDimensions,stackDimensions,dimensionLabelWidth,type PlanDimension,followingCoverings,roomClearPoints} from '@schubert/geometry';
  import {providePlanningUnits} from '#lib/client/planning-units.svelte.ts';
  import {lengthLabel,type LengthUnit} from '@schubert/geometry';
  const units=providePlanningUnits();
  onMount(()=>{try{const saved=localStorage.getItem('schubert:planning-unit:'+data.user?.id);if(units.choices.includes(saved as LengthUnit))units.unit=saved as LengthUnit;}catch{}});
  function switchUnit(event:Event){const control=event.currentTarget as HTMLSelectElement;const invalid=studioRoot?.querySelector<HTMLInputElement>('input[data-length-input][aria-invalid="true"]:not(:disabled)');if(invalid){control.value=units.unit;invalid.focus();invalid.reportValidity();return;}units.unit=control.value as LengthUnit;try{localStorage.setItem('schubert:planning-unit:'+data.user?.id,units.unit);}catch{}}
  import {planningPadding} from '#lib/client/studio-viewport.ts';
  import {feedbackFetch} from "#lib/client/feedback-context.ts";
  import {onMount,onDestroy,tick,untrack,type Component} from 'svelte';
  import {goto,invalidateAll,beforeNavigate,replaceState} from '$app/navigation';
  import {page} from '$app/state';
  import {designSnapshotSchema,type DesignSnapshot,type DesignElement,type DesignOperation,type Point3,type Point2} from '@schubert/contracts';
  import{wallTopLine,ceilingGuideLabel,ceilingGuides,createDesign,applyOperations,inverseOperations,validateDesign,calculateBOM,projectDesign,projectTileJoints,dimensionTextAnchor,layoutDimension,measureValue,parseMillimetres,rectangleContour,hasAssetUsage,mm,D,worldMatrix,sourceSvgMatrix,buildDesignSnapTargets,designSnapOrigin,findDesignSnap,movingSnapElementIds,selectionMoveOperations,type DesignView,type ViewShape}from'@schubert/geometry';
  import type{AppData}from'#lib/client/types.ts';
  import{command,recordName,statuses}from'#lib/client/api.ts';
  import{describeStudioIssue,groupStudioIssues,confirmableMeasureIds,gateLabels}from'./studio/issues.ts';
  import{isStackConstraint,stackFollowUps,stackLinks,isBaseStone}from'./studio/memorial-stack.ts';
  import StackOption from './studio/StackOption.svelte';
  import Icon from './Icon.svelte';
  import StudioWorkflow from './studio/StudioWorkflow.svelte';
  import SelectionBar from './studio/SelectionBar.svelte';
  import type {Box} from '#lib/client/card-place.ts';
  import StoneWorkEditor from './studio/StoneWorkEditor.svelte';
  import CoveringEditor from './studio/CoveringEditor.svelte';
  import WorkshopPanel from './studio/WorkshopPanel.svelte';
  import AssemblyDialog from './studio/AssemblyDialog.svelte';
  import BathDialog from './studio/BathDialog.svelte';
  import SlabDialog from './studio/SlabDialog.svelte';
  import {slabPhotoUrl} from '#lib/client/slab-photo.ts';
  import GroupEditor from './studio/GroupEditor.svelte';
  import ShareDialog from './studio/ShareDialog.svelte';
  import AssignDialog from './studio/AssignDialog.svelte';
  import {uploadOriginal} from '#lib/client/uploads.ts';
  import ManufacturerPicker from './studio/ManufacturerPicker.svelte';
  import OutlineImportDialog from './studio/OutlineImportDialog.svelte';
  let manufacturerOpen=$state(false),libraryOutlineOpen=$state(false),librarySourceVersion=$state(''),librarySourceUnit=$state(''),libraryTargetId=$state('');
  let librarySources:any[]=$state([]);
  async function useManufacturer(asset:any,action:'plan'|'outline'|'ai'){
    if(action==='ai'){await tick();window.dispatchEvent(new CustomEvent('schubert:assistant:open',{detail:{source:{documentId:asset.document_id,name:asset.name,pageNumber:1,includeImage:true}}}));return;}
    librarySources=[...librarySources.filter(row=>row.version_id!==asset.document_version_id),{...asset,version_id:asset.document_version_id,status:'available',content_hash:asset.source_hash}];
    librarySourceVersion=asset.document_version_id;librarySourceUnit=asset.source_unit??'';
    if(action==='outline'){libraryTargetId=selected?.id??'';libraryOutlineOpen=true;}else{sourceReferenceId='';sourcePlanOpen=true;}
  }
  import {planningStepSchema,type PlanningStep} from '@schubert/contracts';
  import {studioAssistantContext,registerStudioAssistant,type StudioAssistantContext} from '#lib/client/studio-assistant.ts';
  let planningStep=$state<PlanningStep>('geometry');
  let stepVariant='';
  function studioContext():StudioAssistantContext{
    if(!snapshot)throw new Error('Bitte zuerst eine Planvariante öffnen.');
    return {presetId:data.detail?.workflow_preset??null,displayUnit:units.unit,projectId:snapshot.planningProjectId,variantId:snapshot.variantId,revisionId:baseRevisionId,baseVersion,kind:snapshot.kind,step:planningStep,view,selectedElementIds:selectedIds.slice(0,20),selectedLabels:selectedElements.slice(0,20).map(e=>e.label),dirty:hasUnsentChanges,historic:isHistoric};
  }
  function choosePlanningStep(next:PlanningStep){
    planningStep=next;
    if(next==='review'){openInspector('checks');return;}
    if(next==='output'){openInspector('images');return;}
    const current=snapshot;if(!current)return;
    const candidate=current.elements.find(e=>next==='geometry'?(current.kind==='memorial'||selectedPreset.firstElement==='stone_piece'?e.kind==='stone_piece':e.kind==='wall'):(current.kind==='memorial'?e.kind==='inscription':e.kind==='stone_piece'||e.kind==='surface'));
    if(candidate)selectedIds=[candidate.id];
    openInspector('properties');
  }
  function readStepPreference(id:string){try{return sessionStorage.getItem('schubert:studio-step:'+id);}catch{return null;}}
  function askForStep(prompt:string){window.dispatchEvent(new CustomEvent('schubert:assistant:open',{detail:{prompt}}));}
  $effect(()=>{if(!mounted||!snapshot)return;if(stepVariant!==snapshot.variantId){stepVariant=snapshot.variantId;
    // The step survives reloads, new tabs and shared links (?step=), with the tab's last choice as fallback.
    const linked=planningStepSchema.safeParse(untrack(()=>page.url.searchParams.get('step'))),saved=planningStepSchema.safeParse(readStepPreference(stepVariant));planningStep=linked.success?linked.data:saved.success?saved.data:'geometry';
    if(!compactWorkbench&&!snapshot.elements.length){leftPanel=false;rightPanel=false;}else if((planningStep==='review'||planningStep==='output')&&(!compactWorkbench||sheetPanels))openInspector(planningStep==='review'?'checks':'images');}});
  $effect(()=>{if(!mounted||!snapshot)return;studioAssistantContext.set(studioContext());try{sessionStorage.setItem('schubert:studio-step:'+snapshot.variantId,planningStep);}catch{/* Optional navigation preference only. */}const step=planningStep;untrack(()=>{try{const url=new URL(page.url.href);if((url.searchParams.get('step')??'geometry')!==step){if(step==='geometry')url.searchParams.delete('step');else url.searchParams.set('step',step);replaceState(url,page.state);}}catch{/* The router may not be ready yet; the session fallback still applies. */}});});

  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import WorkbenchPanel from './studio/WorkbenchPanel.svelte';
  import {workbenchViewport,workbenchPopover} from './studio/workbench.ts';
  import {displayGridStep,centeredZoom} from './studio/viewport.ts';
  import {hiddenWallIds} from './studio/wall-visibility.ts';
  let showWalls=$state(true),showDimensions=$state(true),axisDimensions=$state(false),pdfAxes=$state(false);
  let canvasWidth=$state(800),canvasHeight=$state(600);
  import MaterialPicker from './studio/MaterialPicker.svelte';
  import {provideStoneLibrary} from '#lib/client/stone-library.svelte.ts';
  import ReferencePicker from './ReferencePicker.svelte';
  import {stoneAppearance}from'./studio/stone-appearance.ts';
  import ProductPicker from './studio/ProductPicker.svelte';
  import{brandNote,frozenProductVersion,productShape}from'./studio/catalog-reference.ts';
  let resolvedProducts:any[]=$state([]);
  import AddElementDialog from './studio/AddElementDialog.svelte';
  import MeasurementField from './studio/MeasurementField.svelte';
  import LetteringPreview from './studio/LetteringPreview.svelte';
  import {planningFonts}from'./studio/planning-fonts.ts';
  import {inscriptionPlacement,inscriptionPresets,type InscriptionPreset}from'./studio/lettering-layout.ts';
  import'./studio/planning-fonts.css';
  let studioRoot:HTMLDivElement,fullscreen=$state(false),gridSnap=$state(true);
  let fullscreenMode=$state<'none'|'native'|'fallback'>('none');
  let fullscreenOpener:HTMLElement|null=null,fullscreenScroll={x:0,y:0};
  let savedPageOverflow:{body:string;root:string}|null=null;
  function announceFallbackFullscreen(element:HTMLElement|null){window.dispatchEvent(new CustomEvent('schubert:studio:fullscreen',{detail:{element}}));}
  function lockPageScroll(){if(savedPageOverflow)return;savedPageOverflow={body:document.body.style.overflow,root:document.documentElement.style.overflow};document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';}
  function unlockPageScroll(){if(!savedPageOverflow)return;document.body.style.overflow=savedPageOverflow.body;document.documentElement.style.overflow=savedPageOverflow.root;savedPageOverflow=null;}
  function finishFullscreen(restore=true){
    if(!fullscreen&&fullscreenMode==='none')return;
    fullscreen=false;fullscreenMode='none';unlockPageScroll();announceFallbackFullscreen(null);
    if(restore)void tick().then(()=>{window.scrollTo(fullscreenScroll.x,fullscreenScroll.y);if(fullscreenOpener?.isConnected)fullscreenOpener.focus({preventScroll:true});});
  }
  async function toggleFullscreen(){
    if(fullscreen){
      try{if(document.fullscreenElement===studioRoot)await document.exitFullscreen();}
      catch{notice='Der Browser hat das Beenden des Vollbilds verhindert. Beenden Sie es mit Escape.';return;}
      finishFullscreen();return;
    }
    fullscreenOpener=document.activeElement instanceof HTMLElement?document.activeElement:null;
    fullscreenScroll={x:window.scrollX,y:window.scrollY};
    studioRoot.querySelectorAll<HTMLElement>('[data-workbench-popover]:popover-open').forEach(node=>node.hidePopover());
    fullscreen=true;fullscreenMode='fallback';lockPageScroll();
    try{
      if(studioRoot.requestFullscreen){await studioRoot.requestFullscreen();fullscreenMode='native';announceFallbackFullscreen(null);}
      else {announceFallbackFullscreen(studioRoot);notice='Der Planer füllt das Browserfenster. Ihr Browser unterstützt keinen Geräte-Vollbildmodus.';}
    }catch{announceFallbackFullscreen(studioRoot);notice='Der Planer füllt das Browserfenster. Ihr Browser erlaubt hier keinen Geräte-Vollbildmodus.';}
  }
  function syncFullscreen(){
    if(document.fullscreenElement===studioRoot){fullscreen=true;fullscreenMode='native';lockPageScroll();announceFallbackFullscreen(null);}
    else if(fullscreenMode==='native')finishFullscreen();
  }
  import ContourEditor from './studio/ContourEditor.svelte';
  import EdgeTreatmentEditor from './studio/EdgeTreatmentEditor.svelte';
  import GlyphLayoutDialog from './studio/GlyphLayoutDialog.svelte';
  import SourcePlanDialog from './studio/SourcePlanDialog.svelte';
  import ReleasePackages from './studio/ReleasePackages.svelte';
  import CompositeDialog from './studio/CompositeDialog.svelte';
  import {takeVisualization} from '#lib/client/visualization-handoff.ts';
  import type {AssistantSource} from '#lib/client/assistant.ts';
  import VisualizationDialog from './studio/VisualizationDialog.svelte';
  import ConstraintDialog from './studio/ConstraintDialog.svelte';
  import MachiningEditor from './studio/MachiningEditor.svelte';
  import LayerEditor from './studio/LayerEditor.svelte';
  import WallGeometryEditor from './studio/WallGeometryEditor.svelte';
  import OpeningEditor from './studio/OpeningEditor.svelte';
  import RoomBoundaryEditor from './studio/RoomBoundaryEditor.svelte';
  import TechnicalReferencesEditor from './studio/TechnicalReferencesEditor.svelte';
  import SelectionMoveEditor from './studio/SelectionMoveEditor.svelte';
  import RoomSizeEditor from './studio/RoomSizeEditor.svelte';
  import CeilingSlopeEditor from './studio/CeilingSlopeEditor.svelte';
  import ComparisonDetails from './studio/ComparisonDetails.svelte';
  import type{CameraAction,CameraCommand}from'./studio/camera-navigation.ts';
  let constraintOpen=$state(false);
  let compositeOpen=$state(false),visualizationOpen=$state(false),visualizationMode=$state<'plan'|'photo'>('plan'),visualizationPrompt=$state(''),visualizationSources:AssistantSource[]=$state([]);
  let sourcePlanOpen=$state(false),sourceReferenceId=$state('');
  let glyphLayoutOpen=$state(false);
  let{data}:{data:AppData}=$props();
  const planningDocuments=$derived([...new Map([...(data.related?.documents??[]),...librarySources].map(row=>[row.version_id??row.id,row])).values()]);

  type History={operations:DesignOperation[];inverse:DesignOperation[]|null;before:DesignSnapshot;after:DesignSnapshot};
  let snapshot:DesignSnapshot|null=$state(null),baseRevisionId=$state(''),baseVersion=$state(0),loadedSource=$state(''),pending:DesignOperation[]=$state([]),history:History[]=$state([]),redo:History[]=$state([]);
  let multiSelect=$state(false),snapMarker:{point:Point2;radius:number}|null=$state(null);
  let selectedIds:string[]=$state([]),view:DesignView|'3d'=$state('front'),mode:'select'|'move'|'pan'=$state('move'),zoom=$state(1),panX=$state(0),panY=$state(0),grid=$state(true),snap=$state(true),gridSize=$state('10');
  let saving=$state(false),error=$state(''),notice=$state(''),conflict:any=$state(null),localAvailable=$state(true),mounted=$state(false),lastSaved=$state(''),addKind=$state(''),leftPanel=$state(false),rightPanel=$state(false),tab=$state('properties'),treeFilter=$state(''),selectedPhase=$state('all'),historicalId=$state(''),compareId=$state(''),variantName=$state(''),approvalKind=$state('design'),statement=$state(''),releaseReason=$state(''),approvalOpen=$state(false),releaseOpen=$state(false),revisionName=$state('');
  let compactWorkbench=$state(false);
  /** Tablet widths: panels open as non-modal side sheets so the drawing stays visible and usable. */
  let sheetPanels=$state(false);
  // Phone: no room for a floating card next to the selection; its actions move into the toolbar row.
  const phoneLayout=$derived(compactWorkbench&&!sheetPanels);
  let displayOptionsOpen=$state(false);
  let projectMenu=$state<HTMLDivElement>(),displayMenu=$state<HTMLDivElement>(),addMenu=$state<HTMLDivElement>();
  function openInspector(next='properties'){if(next==='checks')planningStep='review';else if(next==='images')planningStep='output';else if(next==='properties'&&['review','output'].includes(planningStep))planningStep='geometry';tab=next;rightPanel=true;if(compactWorkbench)leftPanel=false;}
  function toggleElementPanel(){leftPanel=!leftPanel;if(compactWorkbench&&leftPanel)rightPanel=false;}
  function togglePropertiesPanel(){rightPanel=!rightPanel;if(rightPanel){tab='properties';if(compactWorkbench)leftPanel=false;}}
  function projectAction(action:()=>void){projectMenu?.hidePopover();action();}
  let addPurpose=$state<string|null>(null);
  function chooseAdd(kind:string){addMenu?.hidePopover();/* On a phone the form replaces an open sheet instead of stacking on it. */if(compactWorkbench&&!sheetPanels){leftPanel=false;rightPanel=false;}const[base,purpose]=kind.split(':');addPurpose=purpose??null;addKind=base;}
  /** Handles only where the outline really bends; a sampled arc would otherwise become a row of squares. */
  function cornerPoints<P extends{xMm:string|number;yMm:string|number}>(points:P[]):P[]{
    const ring=points.length>2&&Number(points[0].xMm)===Number(points.at(-1)!.xMm)&&Number(points[0].yMm)===Number(points.at(-1)!.yMm)?points.slice(0,-1):points;
    return ring.filter((point,index)=>{
      const before=ring[(index-1+ring.length)%ring.length],after=ring[(index+1)%ring.length];
      const a=Math.atan2(Number(point.yMm)-Number(before.yMm),Number(point.xMm)-Number(before.xMm)),b=Math.atan2(Number(after.yMm)-Number(point.yMm),Number(after.xMm)-Number(point.xMm));
      const turn=Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)));return turn>.35;
    }).slice(0,32);
  }
  function selectFromTree(id:string,event:MouseEvent){select(id,event);if(!compactWorkbench)rightPanel=true;if(compactWorkbench&&!multiSelect&&!event.shiftKey){leftPanel=false;void tick().then(()=>canvas?.focus({preventScroll:true}));}}
  let projectPresetId:PlanningPreset=$state('memorial_new');
  let projectName=$state(''),projectKind:'memorial'|'room_plan'=$state('memorial'),orderId=$state(''),customerId=$state(''),siteId=$state(''),gravePlotId=$state(''),creating=$state(false);
  let startMethod=$state<'dimensions'|'source'>('dimensions');
  let sourceOpenedFor='';
  $effect(()=>{
    if(!mounted||!snapshot||!data.detail||sourceOpenedFor===snapshot.planningProjectId)return;
    if(page.url.searchParams.get('source')==='1'){
      sourceOpenedFor=snapshot.planningProjectId;sourceReferenceId='';sourcePlanOpen=true;
    }else if(page.url.searchParams.get('start')==='1'&&!snapshot.elements.length){
      sourceOpenedFor=snapshot.planningProjectId;addKind=selectedPreset.firstElement;
    }
  });
  const selectedPreset=$derived(planningPreset(data.detail?.workflow_preset??projectPresetId,data.detail?.kind??projectKind));
  let appliedOrderContext:string|null=null;
  const projectCustomer=$derived(data.summary?.projectCustomerId?{id:data.summary.projectCustomerId,name:data.summary.projectCustomerName}:null);
  const projectInquiry=$derived(data.summary?.projectInquiry as {id:string;title:string;number?:string;business_unit?:string}|null|undefined);
  const projectOrder=$derived((data.lookups?.orders??[]).find(order=>order.id===data.summary?.projectOrderId)??null);
  const projectListHref=$derived(data.detail?.order_id?`/studio?order=${encodeURIComponent(data.detail.order_id)}`:projectOrder?`/studio?order=${encodeURIComponent(projectOrder.id)}`:projectCustomer?`/studio?customer_id=${encodeURIComponent(projectCustomer.id)}`:'/studio');
  const canQuote=$derived(['sales','planning'].every(needed=>data.context?.permissions?.some(permission=>permission==='*'||permission===needed)));
  const canViewCustomers=$derived(!!data.context?.permissions?.some(permission=>['*','crm','crm.read'].includes(permission)));
  const canViewOrders=$derived(!!data.context?.permissions?.some(permission=>permission==='*'||permission==='orders'||permission.startsWith('orders.')));
  $effect(()=>{const scope=(projectCustomer?.id??'')+':'+(projectOrder?.id??'')+':'+(projectInquiry?.id??'');if(!data.detail&&appliedOrderContext!==scope){appliedOrderContext=scope;if(projectInquiry){projectName=projectInquiry.title;projectKind=projectInquiry.business_unit==='memorial'?'memorial':'room_plan';}orderId=projectOrder?.id??(projectCustomer&&data.lookups.orders?.length===1?data.lookups.orders[0].id:'');siteId='';gravePlotId='';}});
  let prerequisiteKind=$state('');let prerequisiteDone:(id:string)=>void=()=>{};
  let renderProfile=$state<'preview'|'final'>('preview');
  let ThreePreview:Component<any>|null=$state(null),threeLoading=$state(false),threeReset=$state(0);
  let threeCameraCommand:CameraCommand|null=$state(null),threeZoom=$state(1),cameraCommandNumber=0,renderRequestBusy=$state(false),renderStatusBusy=$state(false);
  let outgoing:{base_revision_id:string;expected_version:number;operations:DesignOperation[];idempotency_key:string;count:number}|null=$state(null);
  let leaveDialog:HTMLDialogElement,leaveOpen=$state(false),navigationBusy=$state(false),navigationError=$state(''),pendingNavigation=$state('');
  let permittedNavigation:string|null=null;
  const hasUnsentChanges=$derived(pending.length>0||saving||!!outgoing);
  function viewOnlyNavigation(url:URL|null){if(!url||url.pathname!==page.url.pathname||!snapshot)return false;return (url.searchParams.get('variant')??variants[0]?.id)===snapshot.variantId;}
  beforeNavigate(navigation=>{
    if(permittedNavigation&&navigation.to?.url.href===permittedNavigation){permittedNavigation=null;return;}
    if(!snapshot||!hasUnsentChanges||viewOnlyNavigation(navigation.to?.url??null))return;
    navigation.cancel();
    // SvelteKit invokes the browser's own close/reload confirmation for unloads.
    if(navigation.willUnload)return;
    pendingNavigation=navigation.to?.url.href??'';navigationError='';leaveOpen=true;
    void tick().then(()=>{if(leaveOpen&&!leaveDialog.open)leaveDialog.showModal();});
  });
  function beforeUnload(event:BeforeUnloadEvent){if(hasUnsentChanges&&!permittedNavigation){event.preventDefault();event.returnValue='';}}
  function continueEditing(){if(navigationBusy)return;leaveOpen=false;pendingNavigation='';navigationError='';leaveDialog?.close();}
  async function continueNavigation(saveFirst:boolean){
    if(navigationBusy||saving||!pendingNavigation)return;
    navigationBusy=true;navigationError='';
    try{
      if(saveFirst){while(pending.length){if(!(await save())||conflict||error){navigationError=error||'Der Plan konnte nicht gespeichert werden. Bleiben Sie hier und prüfen Sie die Hinweise.';return;}}if(saving||outgoing){navigationError='Bitte warten Sie, bis der laufende Speichervorgang abgeschlossen ist.';return;}}
      // Session backup is best effort; it is never represented as a server save.
      storeLocal();const href=pendingNavigation;permittedNavigation=href;leaveOpen=false;leaveDialog.close();
      await goto(href);pendingNavigation='';
    }catch(problem){navigationError=problem instanceof Error?problem.message:'Die nächste Seite konnte nicht geöffnet werden.';leaveOpen=true;await tick();if(!leaveDialog.open)leaveDialog.showModal();}
    finally{permittedNavigation=null;navigationBusy=false;}
  }
  let canvas:SVGSVGElement=$state() as SVGSVGElement,drag:{id:string|null;startX:number;startY:number;dx:number;dy:number;originalPanX:number;originalPanY:number;ids:string[];origin:Point2|null}|null=$state(null),snapLabel=$state('');
  const variants=$derived(data.related?.variants??[]),revisions=$derived(data.related?.revisions??[]),fonts=$derived(data.related?.fonts??[]),products=$derived([...new Map([...(data.related?.product_variants??data.related?.products??[]),...resolvedProducts].map((p:any)=>[p.product_variant_version_id??p.version_id??p.id,p])).values()]);
  const stoneLibrary=provideStoneLibrary(),stoneMaterials=$derived(stoneLibrary.merged(data.related?.materials??[]));
  const materials=$derived(data.lookups?.material_spec_versions??data.lookups?.['material-versions']??data.lookups?.material_specs??[]),stockItems=$derived(data.lookups?.stock_items??data.lookups?.stock??[]),edgeTreatments=$derived(data.lookups?.edge_treatment_versions??data.lookups?.['edge-treatments']??[]),finishes=$derived(data.lookups?.finish_spec_versions??data.lookups?.finishes??[]);
  const variant=$derived(variants.find((v:any)=>v.id===page.url.searchParams.get('variant'))??variants.find((v:any)=>v.id===snapshot?.variantId)??variants[0]);
  const sourceRevision=$derived(revisions.find((r:any)=>r.id===variant?.head_revision_id)??revisions.find((r:any)=>r.variant_id===variant?.id)??revisions[0]);
  const historical=$derived(historicalId?revisions.find((r:any)=>r.id===historicalId):null);
  const activeSnapshot=$derived(historical?parseSnapshot(historical.snapshot):snapshot);
  const hiddenWalls=$derived(activeSnapshot?hiddenWallIds(activeSnapshot,showWalls):new Set<string>());
  const selected=$derived(activeSnapshot?.elements.find(e=>e.id===selectedIds[0])??null),isHistoric=$derived(!!historical&&historical.id!==baseRevisionId);
  const layerCount=$derived(selected?.kind==='room'?selected.floorLayers.length:selected?.kind==='wall'||selected?.kind==='surface'?selected.layers.length:0);
  const inspectorTitle=$derived(tab==='properties'?(selected?.label??'Eigenschaften'):tab==='checks'?'Prüfstand':tab==='images'?'Bilder & Exporte':tab==='compare'?'Variantenvergleich':tab==='text'?'Wörtliche Textprüfung':tab==='bom'?'Stückliste':'Varianten & Revisionen');
  const validation=$derived(activeSnapshot?validateDesign(activeSnapshot):{blocking:[],warnings:[]}),releaseValidation=$derived(activeSnapshot?validateDesign(activeSnapshot,{forRelease:true}):{blocking:[],warnings:[]});
  const projection=$derived.by(()=>{if(!activeSnapshot)return null;const projected=projectDesign(activeSnapshot,view==='3d'?'front':view);return {...projected,shapes:projected.shapes.filter(shape=>!hiddenWalls.has(shape.elementId)),texts:projected.texts.filter(text=>!hiddenWalls.has(text.elementId))};}),bom=$derived(activeSnapshot?calculateBOM(activeSnapshot):null);
  function shapeMaterial(elementId:string){const element=activeSnapshot?.elements.find(e=>e.id===elementId),id=element?.kind==='stone_piece'?element.materialSpecVersionId:element?.kind==='surface'?element.layers.at(-1)?.materialSpecVersionId:element?.kind==='room'?element.floorLayers[0]?.materialSpecVersionId:null;return (stoneMaterials).find((m:any)=>m.id===id);}
  async function importStoneLibrary(){try{const result=await command('catalog.stones.import',undefined,{});notice=result.added?`${result.added} reale Materialreferenzen ergänzt.`:'Die Steinbibliothek ist bereits vollständig geladen.';await invalidateAll();}catch(problem){error=(problem as Error).message;}}
  const font=$derived(selected?.kind==='inscription'?fonts.find((f:any)=>(f.version_id??f.id)===selected.fontVariantVersionId):null);
  const fontArticles=$derived(font?.material_references?Object.entries(font.material_references).flatMap(([key,values])=>(Array.isArray(values)?values:[]).map((value:any)=>({value:String(value),label:`${key==='B'?'Bronze':key==='A'?'Aluminium':key==='E'?'Edelstahl':key} · ${value}`}))):[]);
  let showTechnicalElements=$state(false);
  const technicalElementCount=$derived((activeSnapshot?.elements??[]).filter(e=>e.kind==='node'||e.kind==='dimension').length);
  const elements=$derived((activeSnapshot?.elements??[]).filter(e=>(showTechnicalElements||!!treeFilter||selectedIds.includes(e.id)||!['node','dimension'].includes(e.kind))&&(!treeFilter||e.label.toLocaleLowerCase('de').includes(treeFilter.toLocaleLowerCase('de')))&&(selectedPhase==='all'||e.phase===selectedPhase)));
  const bounds=$derived(projection?.bounds??{minX:0,minY:0,maxX:1000,maxY:1000,width:1000,height:1000});
  const compactDimensions=$derived(canvasWidth<440);
  const padding=$derived(planningPadding(bounds,canvasWidth,canvasHeight,showDimensions,compactDimensions));
  const vb=$derived({x:bounds.minX-padding.x+panX,y:-bounds.maxY-padding.y+panY,width:(bounds.width+padding.x*2)/zoom,height:(bounds.height+padding.y*2)/zoom});
  const pixelScale=$derived(Math.max(vb.width/Math.max(1,canvasWidth),vb.height/Math.max(1,canvasHeight)));
  const visibleGridStep=$derived(displayGridStep(Number(parseMillimetres(gridSize)??'10'),pixelScale));
  // The room floor lies under its walls, so a wall shows its full thickness up to the inner face and can always be
  // clicked. A selected room gets its outline back on top.
  const tileJoints=$derived.by(()=>activeSnapshot&&view!=='3d'?projectTileJoints(activeSnapshot,view):new Map<string,[number,number,number,number][]>());
  /** Height lines under a sloped ceiling: 2,00 m and where the full height begins. */
  const heightLines=$derived.by(()=>activeSnapshot&&view==='top'?ceilingGuides(activeSnapshot):[]);
  const drawnShapes=$derived.by(()=>{const shapes=projection?.shapes??[],below=(shape:ViewShape)=>shape.kind==='room';return [...shapes.filter(below),...shapes.filter(shape=>!below(shape))];});
  // A rectangular room shows its clear inner measures; wall-axis measures are an optional display setting.
  const dimensionName=(d:{valueMm:string;note:string})=>lengthLabel(d.valueMm,units.unit)+(d.note?' '+d.note:'');
  /** Vertical measures read along their line, as on a drawing; only short ones keep a level label beside it. */
  const labelAlongLine=(d:PlanDimension)=>compactDimensions||Math.hypot(Number(d.b.xMm)-Number(d.a.xMm),Number(d.b.yMm)-Number(d.a.yMm))/pixelScale>=dimensionLabelWidth(dimensionName(d));
  const dimensions=$derived.by(()=>{if(!activeSnapshot||view==='3d')return[];return planDimensions(activeSnapshot,view,{axes:axisDimensions,hidden:hiddenWalls});});
  const snapTargets=$derived.by(()=>activeSnapshot&&view!=='3d'?buildDesignSnapTargets(activeSnapshot,view,projection??undefined):[]);
  // Where the selection sits inside the drawing area, so its action bar can appear next to it.
  let drawingArea:HTMLDivElement|undefined=$state(),selectionAnchor:(Box&{hostWidth:number;hostHeight:number;measures:Box[]})|null=$state.raw(null);
  $effect(()=>{
    void selectedIds;void vb;void canvasWidth;void canvasHeight;void activeSnapshot;void drag;void dimensions;void showDimensions;void rightPanel;void leftPanel;
    if(view==='3d'||!selectedIds.length){selectionAnchor=null;return;}
    let cancelled=false;
    void tick().then(()=>{
      if(cancelled||!canvas||!drawingArea)return;
      const nodes=[...canvas.querySelectorAll<SVGGraphicsElement>('.plan-shape[aria-pressed="true"],.lettering-preview[aria-pressed="true"]')];
      if(!nodes.length){selectionAnchor=null;return;}
      const host=drawingArea.getBoundingClientRect(),boxes=nodes.map(node=>node.getBoundingClientRect());
      const within=(b:DOMRect):Box=>({left:Math.round(b.left-host.left),top:Math.round(b.top-host.top),right:Math.round(b.right-host.left),bottom:Math.round(b.bottom-host.top)});
      const measures=[...canvas.querySelectorAll<SVGGraphicsElement>('.dimension-annotation text')].map(node=>{const box=within(node.getBoundingClientRect());return{left:box.left-5,top:box.top-5,right:box.right+5,bottom:box.bottom+5};});
      const next={left:Math.round(Math.min(...boxes.map(b=>b.left))-host.left),right:Math.round(Math.max(...boxes.map(b=>b.right))-host.left),top:Math.round(Math.min(...boxes.map(b=>b.top))-host.top),bottom:Math.round(Math.max(...boxes.map(b=>b.bottom))-host.top),hostWidth:Math.round(host.width),hostHeight:Math.round(host.height),measures};
      if(JSON.stringify(next)!==JSON.stringify(selectionAnchor))selectionAnchor=next;
    });
    return()=>{cancelled=true;};
  });
  const selectedElements=$derived((activeSnapshot?.elements??[]).filter(e=>selectedIds.includes(e.id))),allSelectionLocked=$derived(selectedElements.length>0&&selectedElements.every(e=>e.locked));
  let saveFailed=$state(false);
  /** One visible save state: saved, pending, saving, failed (retry) or conflict. */
  const saveState=$derived(conflict?'conflict':saveFailed&&pending.length?'failed':saving||outgoing?'saving':pending.length?'pending':'saved');
  const syncLabel=$derived(conflict?'Konflikt prüfen':saving?'Wird gespeichert …':pending.length?'Änderungen ausstehend':lastSaved?'Synchronisiert':'Revision geladen');
  const canRelease=$derived(!!data.context?.permissions?.some(p=>p==='*'||p==='planning.release'||p==='planning.*'));
  const renderJobs=$derived(data.related?.render_jobs??[]),renderArtifacts=$derived(data.related?.render_artifacts??[]);
  const canEdit=$derived(!!data.context?.permissions?.some(p=>p==='*'||p==='planning'||p==='planning.*'||p==='planning.write'||p==='planning.manage'||p==='planning.project.create'));
  const storageKey=$derived.by(()=>`schubert-studio:${data.user?.id??'anonymous'}:${snapshot?.planningProjectId??''}:${snapshot?.variantId??''}`);
  const kindLabels:Record<string,string>={node:'Bezugsknoten',wall:'Wand',opening:'Öffnung',room:'Raum',stone_piece:'Naturstein',catalog_object:'Produkt',inscription:'Inschrift',group:'Gruppe',surface:'Fläche',machining:'Bearbeitung',connection:'Anschluss',clearance:'Freizone',slope:'Gefälle',technical_note:'Hinweis',grave_border:'Einfassung',dimension:'Bemaßung',plan_reference:'Quellplan / Foto'};
  $effect(()=>{if(!mounted)return;window.dispatchEvent(new CustomEvent('schubert:studio:selection',{detail:{variantId:snapshot?.variantId??null,selectedElementIds:selectedIds.filter(id=>snapshot?.elements.some(e=>e.id===id)).slice(0,20)}}));});
  onDestroy(()=>{if(typeof window!=='undefined'){window.dispatchEvent(new CustomEvent('schubert:studio:selection',{detail:{variantId:null,selectedElementIds:[]}}));if(document.fullscreenElement===studioRoot)void document.exitFullscreen().catch(()=>{});unlockPageScroll();announceFallbackFullscreen(null);}});
  function parseSnapshot(raw:any):DesignSnapshot|null{if(!raw)return null;try{return designSnapshotSchema.parse(typeof raw==='string'?JSON.parse(raw):raw);}catch{return null;}}
  $effect(()=>{const incoming=sourceRevision;const token=incoming?.id??'';if(token!==loadedSource){loadedSource=token;if(incoming){const parsed=parseSnapshot(incoming.snapshot);if(parsed){if(snapshot?.revisionId!==parsed.revisionId){if(snapshot?.variantId===parsed.variantId&&(pending.length||saving||outgoing)){conflict={message:'Der Server enthält inzwischen einen anderen Planstand. Ihre ungesendeten Änderungen bleiben erhalten. Prüfen Sie den Konflikt oder legen Sie eine getrennte Variante an.'};return;}snapshot=parsed;baseRevisionId=incoming.id;baseVersion=Number(variant?.version??0);pending=[];history=[];redo=[];outgoing=null;conflict=null;view=parsed.kind==='memorial'?'front':'top';selectedIds=[];restoreLocal();}}else error='Diese historische Schemaversion kann nicht sicher bearbeitet werden. Der Originalstand bleibt erhalten; technische Migration erforderlich.';}else if(!data.detail){snapshot=null;}}});
  onMount(()=>{
    mounted=true;
    const unregisterAssistant=registerStudioAssistant(async()=>{
      await tick();
      if(isHistoric)throw new Error('Öffnen Sie den aktuellen Planstand, um ihn mit der KI zu bearbeiten.');
      if(conflict)throw new Error('Bitte zuerst den Versionskonflikt im Plan klären.');
      if(saveInFlight&&!(await saveInFlight))throw new Error(error||'Der Plan konnte nicht gespeichert werden.');
      if(saving)throw new Error('Eine fachliche Bestätigung wird gerade gespeichert. Bitte kurz warten.');
      while(pending.length){if(!(await save()))throw new Error(error||'Den Plan zuerst speichern.');}
      if(isHistoric||conflict||hasUnsentChanges)throw new Error('Der Planstand hat sich geändert. Bitte die Anfrage erneut senden.');
      return studioContext();
    },(base,operations,result)=>{
      if(!snapshot||baseRevisionId!==base||pending.length||saving||outgoing||isHistoric||conflict)return false;
      const next=parseSnapshot(result.revision?.snapshot);if(!next||next.variantId!==snapshot.variantId)return false;
      const before=snapshot;let inverse:DesignOperation[]|null=null;try{inverse=inverseOperations(before,operations);}catch{}
      if(!operations.length){const last=history.at(-1);if(last?.after.revisionId===base){history=history.slice(0,-1);redo=[...redo,last];}}else{history=[...history,{operations,inverse,before,after:next}];redo=[];}adoptResult(result);pending=[];
      if(!before.elements.length&&next.elements.length){const primary=next.elements.find(e=>next.kind==='memorial'?e.kind==='stone_piece':e.kind==='room');if(primary)selectedIds=[primary.id];if(!compactWorkbench){leftPanel=false;rightPanel=true;}tab='properties';}
      selectedIds=selectedIds.filter(id=>next.elements.some(e=>e.id===id));notice='Änderung übernommen. Rückgängig bleibt verfügbar.';return true;
    });
    const narrow=window.matchMedia('(max-width:1280px)'),phone=window.matchMedia('(max-width:760px)');
    let desktopPanels={left:leftPanel,right:rightPanel},previousCompact=false,availableWidth=studioRoot?.getBoundingClientRect().width??window.innerWidth;
    const adapt=()=>{
      const compact=narrow.matches||availableWidth<1000;
      if(compact&&!previousCompact){desktopPanels={left:leftPanel,right:rightPanel};leftPanel=false;rightPanel=false;}
      else if(!compact&&previousCompact){leftPanel=desktopPanels.left;rightPanel=desktopPanels.right;}
      compactWorkbench=compact;previousCompact=compact;sheetPanels=compact&&!phone.matches;
    };
    const studioSize=new ResizeObserver(entries=>{const entry=entries[0];if(entry){availableWidth=entry.contentRect.width;adapt();}});if(studioRoot)studioSize.observe(studioRoot);adapt();narrow.addEventListener('change',adapt);restoreLocal();
    const companionAction=(event:Event)=>{const detail=(event as CustomEvent).detail,action=detail?.action;if(!snapshot)return;if(action==='image'||action==='photo')void openVisualization(action==='photo'?'photo':'plan',detail.prompt,detail.sources);else if(action==='exports')openInspector('images');};

    window.addEventListener('schubert:studio:action',companionAction);
    return()=>{unregisterAssistant();mounted=false;studioSize.disconnect();narrow.removeEventListener('change',adapt);window.removeEventListener('schubert:studio:action',companionAction);};
  });
  $effect(()=>{const id=data.detail?.id;if(mounted&&id&&snapshot?.planningProjectId===id)untrack(()=>{const handoff=takeVisualization(id);if(handoff)void openVisualization(handoff.intent,handoff.prompt,handoff.sources);});});
  function restoreLocal(){if(!mounted||!snapshot)return;try{const stored=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(stored?.baseRevisionId===baseRevisionId&&stored.operations?.length&&!pending.length){snapshot=applyOperations(snapshot,stored.operations);pending=stored.operations;notice='Nicht synchronisierte Änderungen aus dieser Sitzung wiederhergestellt.';}else if(stored?.operations?.length&&stored.baseRevisionId!==baseRevisionId){conflict={message:'Lokaler Entwurf basiert auf einer älteren Revision.',stored};}}catch{localAvailable=false;}}
  function storeLocal(){if(!mounted||!snapshot)return;const payload={baseRevisionId,operations:pending,savedAt:new Date().toISOString()};try{if(pending.length)sessionStorage.setItem(storageKey,JSON.stringify(payload));else sessionStorage.removeItem(storageKey);}catch{localAvailable=false;}}
  $effect(()=>{storeLocal();});
  $effect(()=>{if(mounted&&pending.length&&!saving&&!conflict&&!error&&!leaveOpen&&!navigationBusy&&data.connected){const timeout=setTimeout(()=>void save(),1600);return()=>clearTimeout(timeout);}});
  async function createProject(event:SubmitEvent){event.preventDefault();creating=true;error='';try{const result=await command('planning.project.create',undefined,{name:projectName,kind:projectKind,workflow_preset:selectedPreset.id,...(projectCustomer?.id||customerId?{customer_id:projectCustomer?.id??customerId}:{}),...(projectInquiry?{inquiry_id:projectInquiry.id}:{}),...(orderId?{order_id:orderId}:{}),...(projectKind==='room_plan'&&siteId?{site_id:siteId}:{}),...(projectKind==='memorial'&&gravePlotId?{grave_plot_id:gravePlotId}:{})});await goto(`/studio/${result.project.id}?variant=${result.variant.id}${startMethod==='source'?'&source=1':'&start=1'}`);await invalidateAll();}catch(e){error=(e as Error).message;}finally{creating=false;}}
  /** Consecutive keyboard nudges of one selection form a single undo step. */
  let lastCoalesce:{key:string;at:number;length:number}|null=null;
  /** What follows from a change by itself: stones on their base, and coverings that fill a wall side or a slope. */
  function withFollowUps(before:DesignSnapshot,operations:DesignOperation[]){
    if(before.kind!=='memorial'){const extra=followingCoverings(before,operations);return extra.length?[...operations,...extra]:operations;}
    if(!before.constraints.some(isStackConstraint)&&!operations.some(o=>o.type==='add_constraint'&&isStackConstraint(o.constraint)))return operations;
    try{const extra=stackFollowUps(applyOperations(before,operations,{validate:false}),operations);return extra.length?[...operations,...extra]:operations;}catch{return operations;}
  }
  function applyBatch(operations:DesignOperation[],id?:string,track=true,coalesceKey=''){if(!snapshot||isHistoric)throw new Error('Diesen historischen Stand zuerst als neue Variante öffnen.');if(!canEdit)throw new Error('Zum Bearbeiten fehlt die Planungsberechtigung.');const before=snapshot;operations=withFollowUps(before,operations);const after=applyOperations(before,operations);
    const last=history.at(-1),now=Date.now();
    const merge=track&&!!coalesceKey&&!!last&&lastCoalesce?.key===coalesceKey&&now-lastCoalesce.at<800&&lastCoalesce.length===history.length&&!saving&&!outgoing&&pending.length>=last.operations.length&&JSON.stringify(pending.slice(-last.operations.length))===JSON.stringify(last.operations);
    snapshot=after;pending=[...pending,...operations];error='';notice='';
    if(track){
      if(merge&&last){const merged=[...last.operations,...operations];let inverse:DesignOperation[]|null=null;try{inverse=inverseOperations(last.before,merged);}catch{/* Undo then restores the stored snapshot. */}history=[...history.slice(0,-1),{operations:merged,inverse,before:last.before,after}];}
      else{let inverse:DesignOperation[]|null=null;try{inverse=inverseOperations(before,operations);}catch{/* Atomic batches can have temporary forward references. */}history=[...history,{operations,inverse,before,after}];}
      redo=[];lastCoalesce=coalesceKey?{key:coalesceKey,at:now,length:history.length}:null;
    }if(id){selectedIds=[id];if(!compactWorkbench){leftPanel=false;rightPanel=true;}tab='properties';const added=after.elements.find(e=>e.id===id)?.kind;if(added==='inscription'||added&&['stone_piece','surface','catalog_object'].includes(added)&&before.kind==='room_plan'&&before.elements.some(e=>e.kind==='room'))planningStep='design';}}
  function edit(operations:DesignOperation[],coalesceKey=''){try{if(operations.some(o=>['confirm_design_target','confirm_survey_measurement','set_inscription_originals','confirm_contour_import'].includes(o.type)))void reviewMeasures(operations);else applyBatch(operations,undefined,true,coalesceKey);}catch(e){error=stackError(e as Error)??(e as Error).message;}}
  /** A violated „Stein mittig auf Sockel“ binding explains how to release it. */
  function stackError(problem:Error){if(!snapshot)return null;const link=stackLinks(snapshot).find(l=>problem.message.includes(l.constraintId));if(!link)return null;const label=(id:string)=>snapshot!.elements.find(e=>e.id===id)?.label??'Bauteil';return `„${label(link.stoneId)}“ steht mittig auf „${label(link.baseId)}“. Zum seitlichen Verschieben in den Eigenschaften „Stein mittig auf Sockel stellen“ ausschalten.`;}
  async function reviewMeasures(operations:DesignOperation[]){if(!snapshot||!canEdit||isHistoric)return;try{if(pending.length&&!(await save()))return;await sendDirect(operations);notice='Fachliche Bestätigung auf dem Server gespeichert.';}catch(e){error=(e as Error).message;}}
  async function sendDirect(operations:DesignOperation[]){if(!snapshot||saving)throw new Error('Bitte den laufenden Speichervorgang abwarten.');saving=true;try{const response=await feedbackFetch(`/api/v1/designs/${snapshot.variantId}/commands`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_revision_id:baseRevisionId,expected_version:baseVersion,operations,idempotency_key:crypto.randomUUID()})});const payload=await response.json();if(!response.ok){if(response.status===409)conflict=payload;throw new Error(payload.error?.message??payload.message??'Fachliche Bestätigung konnte nicht gespeichert werden.');}const remaining=$state.snapshot(pending);adoptResult(payload.result??payload);pending=remaining;if(remaining.length)snapshot=applyOperations(snapshot!,remaining);await invalidateAll();}finally{saving=false;}}
  function adoptResult(result:any){const next=parseSnapshot(result.revision?.snapshot);if(!next)throw new Error('Serverantwort enthält keinen gültigen Planstand.');snapshot=next;baseRevisionId=result.revision.id;baseVersion=Number(result.variant.version);lastSaved=new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});}
  let saveInFlight:Promise<boolean>|null=null;
  function save():Promise<boolean>{if(saveInFlight)return saveInFlight;saveInFlight=saveNow().finally(()=>{saveInFlight=null;});return saveInFlight;}
  async function saveNow():Promise<boolean>{if(!snapshot||saving||conflict||isHistoric)return false;if(!pending.length)return true;saving=true;error='';try{
    outgoing??={base_revision_id:baseRevisionId,expected_version:baseVersion,operations:$state.snapshot(pending),idempotency_key:crypto.randomUUID(),count:pending.length};const batch=outgoing;
    const {count:_count,...body}=batch;const response=await feedbackFetch(`/api/v1/designs/${snapshot.variantId}/commands`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const payload=await response.json();
    if(!response.ok){if(response.status===409){conflict=payload;throw new Error('Eine andere Änderung hat diesen Variantenstand fortgeschrieben. Ihr lokaler Entwurf bleibt erhalten.');}outgoing=null;throw new Error(payload.error?.message??payload.message??'Plan konnte nicht gespeichert werden.');}
    const remaining=pending.slice(batch.count);saveFailed=false;adoptResult(payload.result??payload);const last=history.at(-1);if(last&&last.before.revisionId===batch.base_revision_id&&JSON.stringify(last.operations)===JSON.stringify(batch.operations))history=[...history.slice(0,-1),{...last,after:snapshot!}];pending=remaining;if(remaining.length)snapshot=applyOperations(snapshot!,remaining);outgoing=null;try{await invalidateAll();}catch{notice='Änderungen sind gespeichert. Die Ansicht bei wiederhergestellter Verbindung neu laden.';}return true;
  }catch(e){saveFailed=!conflict;error=e instanceof TypeError?'Der Server ist derzeit nicht erreichbar. Ihre Änderungen bleiben in dieser Sitzung erhalten. Speichern Sie erneut, sobald die Verbindung wieder besteht.':(e as Error).message;return false;}finally{saving=false;}}
  async function undo(){lastCoalesce=null;if(saveInFlight&&!(await saveInFlight))return;if(!snapshot||!history.length||saving||outgoing)return;const step=history[history.length-1];try{
    if(pending.length>=step.operations.length&&JSON.stringify(pending.slice(-step.operations.length))===JSON.stringify(step.operations)){snapshot=step.before;pending=pending.slice(0,-step.operations.length);}
    else if(step.inverse){applyBatch(step.inverse,undefined,false);}else if(!pending.length&&step.after.revisionId===baseRevisionId){saving=true;try{const result=await command('planning.design.restore_previous',snapshot.variantId,{base_revision_id:baseRevisionId,source_revision_id:step.before.revisionId},baseVersion);adoptResult(result);try{await invalidateAll();}catch{notice='Die Änderung ist zurückgenommen. Die Ansicht kann bei wiederhergestellter Verbindung neu geladen werden.';}}finally{saving=false;}}else{notice='Speichern Sie die aktuelle Änderung, bevor Sie diesen früheren Schritt zurücknehmen.';return;}
    history=history.slice(0,-1);redo=[...redo,step];error='';
  }catch(e){error=(e as Error).message;}}
  async function redoAction(){lastCoalesce=null;if(saveInFlight&&!(await saveInFlight))return;if(!redo.length||saving||outgoing)return;const step=redo[redo.length-1];try{const before=snapshot!;applyBatch(step.operations,undefined,false);history=[...history,{...step,before,after:snapshot!}];redo=redo.slice(0,-1);}catch(e){error=(e as Error).message;}}
  function select(id:string,event?:MouseEvent|KeyboardEvent){if(event?.shiftKey||multiSelect)selectedIds=selectedIds.includes(id)?selectedIds.filter(v=>v!==id):[...selectedIds,id];else selectedIds=[id];const item=snapshot?.elements.find(e=>e.id===id);if(item?.kind==='inscription')planningStep='design';else if(['review','output'].includes(planningStep))planningStep='geometry';tab='properties';}
  function path(shape:ViewShape){return shape.points.map((p,i)=>`${i?'L':'M'} ${p.xMm} ${-Number(p.yMm)}`).join(' ')+(shape.closed?' Z':'')+' '+shape.holes.map(h=>h.map((p,i)=>`${i?'L':'M'} ${p.xMm} ${-Number(p.yMm)}`).join(' ')+' Z').join(' ');}
  function fit(){zoom=1;panX=0;panY=0;threeReset++;}
  function fitSelection(){
    if(!canvas||view==='3d')return;
    const inverse=canvas.getScreenCTM()?.inverse();
    if(!inverse)return;
    const selectedNodes=canvas.querySelectorAll<SVGGraphicsElement>('.plan-shape[aria-pressed="true"],.lettering-preview[aria-pressed="true"]');
    const points=[...selectedNodes].flatMap(node=>{
      const box=node.getBoundingClientRect();
      return [new DOMPoint(box.left,box.top).matrixTransform(inverse),new DOMPoint(box.right,box.bottom).matrixTransform(inverse)];
    });
    if(!points.length)return;
    const minX=Math.min(...points.map(point=>point.x)),maxX=Math.max(...points.map(point=>point.x));
    const minY=Math.min(...points.map(point=>point.y)),maxY=Math.max(...points.map(point=>point.y));
    const width=bounds.width+padding.x*2,height=bounds.height+padding.y*2;
    const next=Math.max(.15,Math.min(12,width/Math.max(1,(maxX-minX)*1.5),height/Math.max(1,(maxY-minY)*1.5)));
    panX=(minX+maxX)/2-(bounds.minX-padding.x)-width/next/2;
    panY=(minY+maxY)/2-(-bounds.maxY-padding.y)-height/next/2;
    zoom=next;
  }
  async function editSelection(){
    openInspector('properties');
    await tick();
    const body=studioRoot?.querySelector<HTMLElement>('.inspector-body');
    const control=body?.querySelector<HTMLElement>(selected?.kind==='inscription'?'textarea':'.inspector-section input:not(:disabled),.inspector-section textarea');
    control?.focus({preventScroll:true});
    control?.scrollIntoView({block:'nearest'});
  }
  function navigateCamera(action:CameraAction){threeCameraCommand={id:++cameraCommandNumber,action};}
  function changeZoom(larger:boolean){if(view==='3d')navigateCamera(larger?'zoom_in':'zoom_out');else {const next=larger?Math.min(12,zoom*1.25):Math.max(.15,zoom/1.25);panX=centeredZoom(panX,bounds.width+padding.x*2,zoom,next);panY=centeredZoom(panY,bounds.height+padding.y*2,zoom,next);zoom=next;}}
  async function setView(next:DesignView|'3d'){if(view!==next){zoom=1;panX=0;panY=0;}if(view!==next&&next==='3d'){threeCameraCommand=null;threeZoom=1;}view=next;if(next==='3d'&&!ThreePreview){threeLoading=true;try{ThreePreview=(await import('./studio/ThreePreview.svelte')).default;}catch(e){error='Die 3D-Ansicht konnte nicht geladen werden.';}finally{threeLoading=false;}}}
  function parentDelta(e:DesignElement,dx:number,dy:number):Point3{const world=view==='top'?[dx,dy,0]:view==='side'?[0,dx,dy]:[dx,0,dy];const matrix=worldMatrix(snapshot!,e.kind==='inscription'?e.surfaceElementId:e.kind==='machining'||e.kind==='slope'?e.hostElementId:e.parentId);const local=[0,1,2].map(col=>matrix[col]*world[0]+matrix[4+col]*world[1]+matrix[8+col]*world[2]);return e.kind==='inscription'?{xMm:mm(local[0]),yMm:'0',zMm:mm(local[1])}:{xMm:mm(local[0]),yMm:mm(local[1]),zMm:mm(local[2])};}
  function worldDelta(dx:number,dy:number):Point3{return view==='top'?{xMm:mm(dx),yMm:mm(dy),zMm:'0'}:view==='side'?{xMm:'0',yMm:mm(dx),zMm:mm(dy)}:{xMm:mm(dx),yMm:'0',zMm:mm(dy)};}
  function moveSelection(dx:number,dy:number,ids=selectedIds,coalesceKey=''){if(!snapshot||!ids.length)return;try{const deltaWorld=worldDelta(dx,dy);if(!selectionMoveOperations(snapshot,ids,deltaWorld).length){notice='In dieser Richtung ist keine unabhängige Lageänderung möglich. Die zugehörigen Bezugselemente im Formular bearbeiten.';return;}edit([{type:'move_selection',elementIds:[...ids],deltaWorld}],coalesceKey);}catch(problem){error=(problem as Error).message;}}
  function reflectCanvasSelection(showDetails:boolean){if(selected?.kind==='inscription')planningStep='design';else if(['review','output'].includes(planningStep))planningStep='geometry';tab='properties';if(showDetails&&!compactWorkbench)rightPanel=true;}
  /** True while the last press began beside every element. After a drag the browser reports the click on the plan itself. */
  let pressedBeside=false;
  function startPointer(event:PointerEvent,id:string|null=null){if(event.button!==0)return;if(mode==='move'&&id){if(event.shiftKey)select(id,event as unknown as MouseEvent);else if(!selectedIds.includes(id))selectedIds=multiSelect?[...selectedIds,id]:[id];tab='properties';if(isHistoric||!canEdit||activeSnapshot?.elements.find(e=>e.id===id)?.locked){reflectCanvasSelection(true);return;}}if(mode==='pan'||(mode==='move'&&id&&selectedIds.includes(id)&&!isHistoric&&canEdit&&!activeSnapshot?.elements.find(e=>e.id===id)?.locked)){canvas.setPointerCapture(event.pointerId);const matrix=canvas.getScreenCTM(),at=matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):null,origin=id&&at?designSnapOrigin(snapTargets,id,{xMm:mm(at.x),yMm:mm(-at.y)})??projection?.shapes.find(shape=>shape.elementId===id)?.points[0]??null:null;snapMarker=null;snapLabel='';drag={id:mode==='pan'?null:id,ids:mode==='pan'?[]:[...selectedIds],origin,startX:event.clientX,startY:event.clientY,dx:0,dy:0,originalPanX:panX,originalPanY:panY};event.preventDefault();event.stopPropagation();}}
  function movePointer(event:PointerEvent){if(!drag||!canvas)return;const rect=canvas.getBoundingClientRect(),scale=Math.max(vb.width/rect.width,vb.height/rect.height);let dx=(event.clientX-drag.startX)*scale,dy=-(event.clientY-drag.startY)*scale;if(!drag.id){panX=drag.originalPanX-dx;panY=drag.originalPanY+dy;return;}snapLabel='';snapMarker=null;if((snap||gridSnap)&&!event.altKey&&activeSnapshot&&drag.origin){const excluded=new Set(drag.ids.flatMap(id=>[...movingSnapElementIds(activeSnapshot!,id)])),result=findDesignSnap(snap?snapTargets:[],{xMm:mm(Number(drag.origin.xMm)+dx),yMm:mm(Number(drag.origin.yMm)+dy)},8*scale,excluded,gridSnap?Number(parseMillimetres(gridSize)??'10'):null);if(result){dx=Number(result.point.xMm)-Number(drag.origin.xMm);dy=Number(result.point.yMm)-Number(drag.origin.yMm);snapLabel=result.label;snapMarker={point:result.point,radius:6*scale};}}drag={...drag,dx,dy};}
  function endPointer(event:PointerEvent){if(!drag)return;const current=drag;drag=null;snapLabel='';snapMarker=null;if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);if(event.type==='pointercancel')return;if(current.id){const clicked=Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<=4;reflectCanvasSelection(clicked);if(!clicked&&(current.dx||current.dy))moveSelection(current.dx,current.dy,current.ids);}}
  function onKeys(event:KeyboardEvent){
    const target=event.target instanceof Element?event.target:null;
    if(event.defaultPrevented||document.querySelector('dialog[open]')||studioRoot?.querySelector('[popover]:popover-open'))return;
    if(event.key==='Escape'&&fullscreen){if(fullscreenMode==='fallback'){event.preventDefault();finishFullscreen();}return;}
    if(target?.closest('input,textarea,select,[contenteditable="true"],[role="combobox"]'))return;
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?redoAction():undo();}
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();void save();}
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='d'&&selected&&canEdit&&!isHistoric&&!selected.locked){event.preventDefault();duplicate();}
    if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!target?.closest('button,a,summary')){
      if(event.key==='Enter'&&selected){event.preventDefault();void editSelection();}
      if(event.key.toLowerCase()==='f'&&selected&&view!=='3d'){event.preventDefault();fitSelection();}
      if(event.key==='0'){event.preventDefault();fit();}
      if(event.key.toLowerCase()==='v'){event.preventDefault();mode='move';}
      if(event.key.toLowerCase()==='h'){event.preventDefault();mode='pan';}
    }
    if(event.key==='Escape'&&(selectedIds.length||addKind)){event.preventDefault();selectedIds=[];addKind='';}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&view!=='3d'&&!target?.closest('button,a,summary')&&selected&&!selected.locked&&!isHistoric){event.preventDefault();const amount=event.shiftKey?10:1;moveSelection(event.key==='ArrowLeft'?-amount:event.key==='ArrowRight'?amount:0,event.key==='ArrowDown'?-amount:event.key==='ArrowUp'?amount:0,selectedIds,`nudge:${view}:${selectedIds.join(',')}`);}
  }
  function changePosition(axis:'xMm'|'yMm'|'zMm',value:string){if(!selected)return;const n=parseMillimetres(value);if(n===null){error='Position bitte eindeutig in mm eingeben.';return;}const position='transform'in selected?selected.transform.position:'point'in selected?selected.point:null;if(position)edit([{type:'set_element_position',elementId:selected.id,position:{...position,[axis]:n}}]);}
  /** Opens the properties at the stone's material choice. */
  async function editMaterial(){
    openInspector('properties');
    await tick();
    const field=studioRoot?.querySelector<HTMLElement>('.inspector-body label[for="stone-material"]'),control=studioRoot?.querySelector<HTMLElement>('.inspector-body [data-searchable-native="stone-material"],.inspector-body #stone-material');
    field?.scrollIntoView({block:'start'});
    (control??field?.nextElementSibling?.querySelector<HTMLElement>('input,select,button'))?.focus({preventScroll:true});
  }
  function removeFromBar(){const count=selectedIds.length,name=selected?.label??'';removeSelection();if(!selectedIds.length&&!error)notice=count>1?`${count} Elemente gelöscht. „Rückgängig“ holt sie zurück.`:`„${name}“ gelöscht. „Rückgängig“ holt es zurück.`;}
  /** A copied room stands beside the original; everything else is set off a little. */
  function copyOffset(id:string){const points=snapshot!.elements.find(e=>e.id===id)?.kind==='room'?roomClearPoints(snapshot!,id):null;if(!points)return 20;const xs=points.map(p=>Number(p.xMm));return Math.ceil(Math.max(...xs)-Math.min(...xs))+1000;}
  function duplicate(){if(!snapshot)return;try{const operations:DesignOperation[]=selectedIds.map(id=>({type:'duplicate_element',elementId:id,newId:crypto.randomUUID(),offset:{xMm:String(copyOffset(id)),yMm:'0',zMm:'0'}}));applyBatch(operations);selectedIds=operations.map(op=>'newId'in op?op.newId:'').filter(Boolean);}catch(problem){error=(problem as Error).message;}}
  function removeSelection(){if(!snapshot)return;try{let candidate=snapshot;const operations:DesignOperation[]=[];for(const id of selectedIds){if(!candidate.elements.some(e=>e.id===id))continue;const operation:DesignOperation={type:'remove_element',elementId:id,cascade:true};candidate=applyOperations(candidate,[operation]);operations.push(operation);}const removed=snapshot.elements.filter(e=>!candidate.elements.some(n=>n.id===e.id)),groups=new Set(removed.filter(e=>e.kind==='group').map(e=>e.id)),stones=new Set(removed.filter(e=>e.parentId&&groups.has(e.parentId)).map(e=>e.id)),dependent=removed.filter(e=>!selectedIds.includes(e.id)&&!stones.has(e.id)&&!('hostElementId'in e&&e.hostElementId&&stones.has(e.hostElementId))&&!(e.kind==='dimension'&&e.refs.every(ref=>stones.has(ref.elementId))));if(dependent.length&&!window.confirm(`Mit der Auswahl werden ${dependent.length} abhängige Elemente entfernt: ${dependent.slice(0,6).map(e=>e.label).join(', ')}${dependent.length>6?' …':''}. Entfernen?`))return;applyBatch(operations);selectedIds=[];}catch(e){error=(e as Error).message;}}
  async function createVariant(baseId=baseRevisionId){if(!snapshot)return;error='';try{const preserving=!!conflict,localOps=$state.snapshot(pending);if(pending.length&&!preserving&&!(await save()))return;const result=await command('planning.variant.create',undefined,{planning_project_id:snapshot.planningProjectId,name:variantName.trim()||`Variante ${variants.length+1}`,base_revision_id:baseId});const nextVariant=result.variant??result;
    if(preserving&&localOps.length){const response=await feedbackFetch(`/api/v1/designs/${nextVariant.id}/commands`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base_revision_id:result.revision?.id??nextVariant.head_revision_id,expected_version:Number(nextVariant.version),operations:localOps,idempotency_key:crypto.randomUUID()})});const payload=await response.json();if(!response.ok)throw new Error(payload.error?.message??'Getrennte Variante wurde angelegt; lokale Änderungen bleiben für die manuelle Übernahme erhalten.');if(JSON.stringify(pending)!==JSON.stringify(localOps)){notice='Die getrennte Variante enthält den angeforderten Entwurf. Währenddessen hinzugefügte Änderungen bleiben hier erhalten; prüfen und speichern Sie diese vor dem Wechsel.';await invalidateAll();return;}pending=[];outgoing=null;conflict=null;}
    await goto(`/studio/${snapshot.planningProjectId}?variant=${nextVariant.id}`);variantName='';historicalId='';await invalidateAll();}catch(e){error=(e as Error).message;}}
  let checkpointRequest:{fingerprint:string;key:string}|null=$state(null);
  async function nameRevision(event:SubmitEvent){event.preventDefault();if(!snapshot||isHistoric||saving||!revisionName.trim())return;error='';try{if(pending.length&&!(await save()))return;const name=revisionName.trim(),fingerprint=JSON.stringify({base:baseRevisionId,name});if(checkpointRequest?.fingerprint!==fingerprint)checkpointRequest={fingerprint,key:crypto.randomUUID()};saving=true;const result=await command('planning.revision.checkpoint',snapshot.variantId,{base_revision_id:baseRevisionId,name},baseVersion,checkpointRequest.key),remaining=$state.snapshot(pending);adoptResult(result);pending=remaining;if(remaining.length)snapshot=applyOperations(snapshot!,remaining);checkpointRequest=null;revisionName='';notice='Der benannte Stand ist als eigene unveränderliche Revision gespeichert.';try{await invalidateAll();}catch{notice+=' Die Ansicht bei wiederhergestellter Verbindung neu laden.';}}catch(problem){error=(problem as Error).message;}finally{saving=false;}}
  async function approve(event:SubmitEvent){event.preventDefault();if(!snapshot)return;try{if(pending.length&&!(await save()))return;await command('planning.approval.create',undefined,{variant_id:snapshot.variantId,revision_id:baseRevisionId,kind:approvalKind,statement});notice='Die Zustimmung wurde an genau diese Revision gebunden.';approvalOpen=false;statement='';await invalidateAll();}catch(e){error=(e as Error).message;}}
  async function release(event:SubmitEvent){event.preventDefault();if(!snapshot)return;try{if(pending.length&&!(await save()))return;await command('planning.manufacturing.release',undefined,{variant_id:snapshot.variantId,revision_id:baseRevisionId,reason:releaseReason});notice='Fertigungsfreigabe angefordert. Das Paket ist erst nach vollständiger Artefaktprüfung verwendbar.';releaseOpen=false;await invalidateAll();}catch(e){error=(e as Error).message;}}
  async function requestRender(){if(!snapshot||renderRequestBusy)return;renderRequestBusy=true;try{if(pending.length&&!(await save()))return;const result=await command('planning.render.request',undefined,{variant_id:snapshot.variantId,revision_id:baseRevisionId,profile:renderProfile});notice=result.status==='unavailable'?'Renderdienst ist noch nicht betriebsbereit. Der Auftrag zeigt diesen Zustand in der Verarbeitung.':result.message??'Renderauftrag gespeichert. Den Stand der Verarbeitung mit „Renderstatus aktualisieren“ abrufen.';await invalidateAll();}catch(e){error=(e as Error).message;}finally{renderRequestBusy=false;}}
  async function refreshRenderStatus(){if(renderStatusBusy)return;renderStatusBusy=true;try{await invalidateAll();}catch{error='Der Renderstatus konnte gerade nicht abgerufen werden. Bitte später erneut versuchen.';}finally{renderStatusBusy=false;}}
  async function openVisualization(intent:'plan'|'photo'='plan',initialPrompt='',initialSources:AssistantSource[]=[]){planningStep='output';visualizationMode=intent;visualizationPrompt=initialPrompt;visualizationSources=initialSources;if(pending.length&&!(await save()))return;visualizationOpen=true;}
  async function openComposite(){if(pending.length&&!(await save()))return;compositeOpen=true;}
  async function replaceCatalog(versionId:string,assetId:string|null=null){if(selected?.kind!=='catalog_object'||!versionId)return;const elementId=selected.id,variantId=snapshot?.variantId;try{const product=await frozenProductVersion(versionId);if(snapshot?.variantId!==variantId||selected?.id!==elementId)return;resolvedProducts=[...resolvedProducts.filter(p=>p.id!==product.id),product];edit([{type:'replace_product_variant',elementId,productVariantVersionId:versionId,assetVersionId:assetId,accuracy:'verified_envelope',footprint:rectangleContour(String(product.width_mm),String(product.depth_mm))},{type:'set_object_display',elementId,displayShape:productShape(product) as any}]);if(!error)notice=`Produktstand als Entwurf gewählt: ${product.width_mm} × ${product.depth_mm} × ${product.height_mm??'Höhe offen'} mm. ${selected.connectionElementIds.length} Anschlussbezug / ${selected.clearanceElementIds.length} Freiraumbezug: Lage, Montage, benachbarte Ausschnitte und zugehörige Preisfassung prüfen. Der Produktwechsel bestätigt keine Ausführung.`;}catch(problem){error=(problem as Error).message;}}
  async function repairIssue(raw:string,override?:{elementId:string|null;measureId:string|null}){const described=describeStudioIssue(activeSnapshot,raw),issue=override?.elementId?{...described,...override}:described;if(!issue.elementId)return;selectedIds=[issue.elementId];openInspector('properties');const binding=activeSnapshot?.constraints.find(c=>raw.includes(c.id)||!!issue.measureId&&c.measureId===issue.measureId);if(binding)constraintOpen=true;await tick();const target=issue.measureId?document.querySelector<HTMLElement>(`[data-measure-id="${CSS.escape(issue.measureId)}"]`):binding?document.querySelector<HTMLElement>(`[data-constraint-id="${CSS.escape(binding.id)}"]`):document.querySelector<HTMLElement>('.inspector-body');if(target){let ancestor=target.parentElement;while(ancestor){if(ancestor instanceof HTMLDetailsElement)ancestor.open=true;ancestor=ancestor.parentElement;}await tick();}target?.scrollIntoView({block:'center',behavior:'smooth'});target?.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled)')?.focus();}
  const checkGroups=$derived(groupStudioIssues(activeSnapshot,validation,releaseValidation)),confirmIds=$derived(confirmableMeasureIds(checkGroups));
  const checkSummary=$derived.by(()=>{const items=checkGroups.flatMap(g=>g.items),presentation=items.filter(i=>i.gate==='presentation').length,production=items.filter(i=>i.gate!=='note').length;return `${presentation?`${presentation} ${presentation===1?'Punkt blockiert':'Punkte blockieren'} die Kundenpräsentation.`:'Die Kundenpräsentation ist möglich.'} ${production?`${production} ${production===1?'Punkt verhindert':'Punkte verhindern'} die Fertigungsfreigabe.`:'Keine Punkte verhindern die Fertigungsfreigabe.'}`;});
  let bulkConfirmOpen=$state(false);
  /** Uses the existing server-authorised confirm_design_target command for each listed Wunschmaß. */
  function confirmAllMeasures(){const actor=data.user?.id;if(!actor||!confirmIds.length)return;bulkConfirmOpen=false;const at=new Date().toISOString();edit(confirmIds.map(measureId=>({type:'confirm_design_target' as const,measureId,confirmedBy:actor,confirmedAt:at})));}
  let exporting=$state(false);
  let pdfReview=$state<{variantId:string;revisionId:string}|null>(null);
  async function openPdfReview(){
    if(!snapshot||pdfReview||saving||conflict)return;
    if(pending.length&&!(await save()))return;
    const revisionId=activeSnapshot?.revisionId??baseRevisionId;
    if(revisionId)pdfReview={variantId:snapshot.variantId,revisionId};
  }
  function closePdfReview(){
    pdfReview=null;
    void tick().then(()=>{if(document.activeElement===document.body)document.getElementById('studio-project-actions')?.focus();});
  }
  /** Präsentieren: the customer variant („Kundenansicht“) leaves out the internal check list and parts list. */
  let pdfAudience=$state<'customer'|'internal'>('customer');
  let shareOpen=$state(false),assignOpen=$state(false);
  let slabMaterial=$state('');
  const slabPhoto=(material:any)=>{const photo=activeSnapshot?.slabPhotos?.find(item=>item.materialSpecVersionId===material?.id);return photo?{url:slabPhotoUrl(photo.sourceDocumentVersionId),widthMm:Number(photo.widthMm),heightMm:Number(photo.heightMm)}:null;};
  /** The one stone of the selection that can carry a photo of the real slab. */
  const manufacturerLink=$derived.by(()=>{if(selected?.kind!=='catalog_object')return'';const id=selected.productVariantVersionId,url=products.find((p:any)=>(p.version_id??p.product_variant_version_id??p.id)===id)?.source_url;return typeof url==='string'&&url.startsWith('https://')?url:'';});
  const selectedStone=$derived.by(()=>{if(!selected||!activeSnapshot)return'';const id=selected.kind==='stone_piece'||selected.kind==='grave_border'?selected.materialSpecVersionId:selected.kind==='group'?activeSnapshot.elements.flatMap(e=>e.kind==='stone_piece'&&e.parentId===selected!.id?[e.materialSpecVersionId]:[])[0]:selected.kind==='room'?selected.floorLayers[0]?.materialSpecVersionId:selected.kind==='surface'||selected.kind==='wall'?selected.layers[0]?.materialSpecVersionId:'';return id&&!id.startsWith('unassigned')&&stoneMaterials?.some((m:any)=>m.id===id)?id:'';});
  const planImages=$derived((data.related?.plan_images??[]).filter((image:any)=>image.status==='available')),waitingImages=$derived((data.related?.plan_images??[]).filter((image:any)=>['quarantine','scanning','pending'].includes(image.status)).length);
  const canShare=$derived(data.context?.permissions?.some(permission=>['*','portal.publish'].includes(permission))??false);
  /** The link always shows a saved revision, so open changes are stored first. */
  async function createShare(input:Record<string,unknown>){
    if(!snapshot)throw new Error('Der Planstand ist noch nicht geladen.');if(!isHistoric&&pending.length&&!(await save()))throw new Error('Die Änderungen konnten nicht gespeichert werden. Der Link wurde nicht erstellt.');
    const result=await command('planning.share.create',undefined,{...input,variant_id:snapshot.variantId,revision_id:historicalId||baseRevisionId});await invalidateAll().catch(()=>{});return result.url as string;
  }
  async function revokeShare(share:any){await command('planning.share.revoke',share.id,{},share.version);await invalidateAll().catch(()=>{});}
  async function keepPhoto(image:Blob){
    const stamp=new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'medium',timeZone:'Europe/Berlin'}).format(new Date()).replace(/[.:]/g,'-').replace(', ',' ');
    await uploadOriginal(new File([image],`Foto ${stamp}.jpg`,{type:'image/jpeg'}),'studio',snapshot!.planningProjectId);await invalidateAll().catch(()=>{});
  }
  /** Opens an editable quote with the positions of the saved plan; nothing is stored until the person saves it. */
  async function startQuote(){if(!snapshot||saving)return;if(pending.length&&!(await save()))return;await goto('/quotes?'+new URLSearchParams({create:'1',planning_revision_id:activeSnapshot?.revisionId??baseRevisionId}));}
  async function exportPlan(kind:string,audience:'customer'|'internal'='internal'){
    if(!snapshot||exporting)return;if(pending.length&&!(await save()))return;
    exporting=true;error='';
    try{
      const response=await fetch(`/api/v1/designs/${snapshot.variantId}/export?kind=${encodeURIComponent(kind)}&view=${view==='3d'?'front':view}&revision_id=${activeSnapshot?.revisionId??baseRevisionId}${kind==='pdf'&&audience==='customer'?'&audience=customer':''}${kind==='pdf'&&audience==='internal'&&pdfAxes?'&axes=1':''}`);
      if(!response.ok){const detail=await response.json().catch(()=>null);throw new Error(detail?.error?.message||'Die Unterlage konnte nicht erstellt werden. Der gespeicherte Plan bleibt erhalten. Bitte erneut versuchen.');}
      const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download=decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(response.headers.get('content-disposition')??'')?.[1]??'')||(kind==='svg'?'Plan.svg':kind==='bom'?'Stueckliste.json':audience==='customer'?'Entwurf_zur_Abstimmung.pdf':'Planung.pdf');document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(cause){error=cause instanceof TypeError?'Die Unterlage konnte ohne Serververbindung nicht geladen werden. Ihr Plan bleibt erhalten. Verbindung prüfen und erneut herunterladen.':cause instanceof Error?cause.message:'Download fehlgeschlagen. Bitte erneut versuchen.';}
    finally{exporting=false;}
  }
  function imageUrl(entry:any):string|null{try{const url=new URL(entry?.thumbnail_url??entry?.image_url??'');return url.protocol==='https:'&&url.hostname==='shop.strassacker.com'&&url.pathname.startsWith('/fonts/')?url.href:null;}catch{return null;}}
  function changeFont(id:string){if(selected?.kind!=='inscription')return;const ref=fonts.find((f:any)=>(f.version_id??f.id)===id);edit([{type:'set_inscription_layout',elementId:selected.id,fontVariantVersionId:id,referenceAssetVersionIds:[],renderingBasis:'shop_image_reference',glyphPlacements:[],supplyForm:ref?.supply_form??selected.supplyForm,materialArticleReference:null}]);}
  /** Named placement: horizontally centred, vertically at the chosen preset. */
  function placeInscription(preset:InscriptionPreset){if(selected?.kind!=='inscription'||!activeSnapshot)return;const centred={...selected,alignment:'center' as const,rotationDeg:'0'};try{edit([{type:'set_inscription_layout',elementId:selected.id,alignment:'center',rotationDeg:'0',originUV:inscriptionPlacement(activeSnapshot,centred,preset)}]);}catch(e){error=(e as Error).message;}}
  function changeUV(axis:'uMm'|'vMm',value:string){if(selected?.kind!=='inscription')return;const n=parseMillimetres(value);if(n===null){error='Position bitte in mm eingeben.';return;}edit([{type:'set_inscription_layout',elementId:selected.id,originUV:{...selected.originUV,[axis]:n}}]);}
  const comparedSnapshot=$derived.by(()=>{const v=variants.find((v:any)=>v.id===compareId),r=revisions.find((r:any)=>r.id===v?.head_revision_id);return parseSnapshot(r?.snapshot);});
  function comparison(){return comparedSnapshot?calculateBOM(comparedSnapshot):null;}
  function downloadLocal(){if(!snapshot)return;const blob=new Blob([JSON.stringify({base_revision_id:baseRevisionId,expected_version:baseVersion,operations:pending,snapshot},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='schubert-plan-lokaler-entwurf.json';a.click();URL.revokeObjectURL(url);}
</script>

<svelte:window onkeydown={onKeys} onbeforeunload={beforeUnload}/><svelte:document onfullscreenchange={syncFullscreen}/>
<div class="studio-root" class:workbench={!!snapshot&&!!data.detail} class:is-fullscreen={fullscreen} data-compact={compactWorkbench} data-sheet={sheetPanels} data-fullscreen-mode={fullscreenMode} bind:this={studioRoot} use:workbenchViewport={!!snapshot&&!!data.detail}>
{#if !data.detail}
  <div class="page-heading"><div><h1>Planungsstudio</h1><p>Grabmale und Räume. Eine Planung verbindet Maße, Gestaltung, Stückliste und Freigaben.</p></div></div>
  {#if projectCustomer}<div class="order-context"><span>{#if projectInquiry}Zur Anfrage <strong>{projectInquiry.title}</strong> von <strong>{projectCustomer.name}</strong>{:else}Planungen für <strong>{projectCustomer.name}</strong>{/if}</span>{#if projectInquiry}<a class="text-link" href={`/inquiries/${projectInquiry.id}`}>Zur Anfrage<Icon name="arrow" size={14}/></a>{/if}<a class="text-link" href={`/customers/${projectCustomer.id}`}>Zur Kundenübersicht<Icon name="arrow" size={14}/></a><a class="text-link" href="/studio">Alle Planungen</a></div>{/if}{#if projectOrder}<div class="order-context"><span>Planungen zu <strong>{projectOrder.name}</strong></span>{#if canViewOrders}<a class="text-link" href={`/orders/${projectOrder.id}`}>Zum Auftrag<Icon name="arrow" size={14}/></a>{/if}<a class="text-link" href="/studio">Alle Planungen</a></div>{/if}
  {#if error}<div class="notice danger" role="alert">{error}</div>{/if}
  <div class="studio-start"><section class="studio-entry"><div class="entry-intro"><h2>Was möchten Sie planen?</h2><div class="entry-types" data-tour="studio-types"><button type="button" aria-pressed={projectKind==='memorial'} class:chosen={projectKind==='memorial'} onclick={()=>projectKind='memorial'}><Icon name="pen" size={23}/><span>Grabmalstudio<small>Stein, Inschrift & Erinnerung</small></span></button><button type="button" aria-pressed={projectKind==='room_plan'} class:chosen={projectKind==='room_plan'} onclick={()=>projectKind='room_plan'}><Icon name="box" size={23}/><span>Raum & Naturstein<small>Aufmaß, Bauteile & Material</small></span></button></div></div><form class="project-form" onsubmit={createProject}><label>Projektname<input bind:value={projectName} required placeholder={projectKind==='memorial'?'Zum Beispiel Grabmal Familie Weber':'Zum Beispiel Bad Erdgeschoss'}/></label><label>Vorhaben<select use:searchableSelect={selectedPreset.id} value={selectedPreset.id} onchange={event=>projectPresetId=event.currentTarget.value as PlanningPreset}>{#each planningPresets.filter(preset=>preset.kind===projectKind) as preset}<option value={preset.id}>{preset.label}</option>{/each}</select><small>{selectedPreset.hint}. Maße werden nicht vorgegeben.</small></label><details class="project-associations" open={!!projectCustomer||!!projectOrder}><summary>{projectCustomer?'Auftrag oder Objekt zuordnen':'Kunde & Auftrag zuordnen'}<span>{orderId||siteId||gravePlotId?'Zugeordnet':projectCustomer?projectCustomer.name:'Optional'}</span></summary>{#if !projectCustomer&&canViewCustomers}<label>Kunde<ReferencePicker id="planning-project-customer" reference="customers" bind:value={customerId}/></label>{/if}<label>Auftragsbezug<ReferencePicker id="planning-project-order" reference="orders" bind:value={orderId} initial={data.lookups?.orders??[]} parentId={projectCustomer?.id??(customerId||undefined)}/></label><label>{projectKind==='memorial'?'Grabstätte':'Objekt / Baustelle'}<ReferencePicker id="planning-project-object" reference={projectKind==='memorial'?'graves':'sites'} value={projectKind==='memorial'?gravePlotId:siteId} initial={projectKind==='memorial'?(data.lookups?.grave_plots??[]):(data.lookups?.sites??[])} parentId={projectCustomer?.id??(customerId||undefined)} onchange={id=>{if(projectKind==='memorial')gravePlotId=id;else siteId=id;}}/></label></details><fieldset class="start-method"><legend>Wie möchten Sie beginnen?</legend><button type="button" aria-pressed={startMethod==='dimensions'} onclick={()=>startMethod='dimensions'}><Icon name="pen" size={17}/>Mit Maßen</button><button type="button" aria-pressed={startMethod==='source'} onclick={()=>startMethod='source'}><Icon name="upload" size={17}/>Mit Plan / Foto</button></fieldset><button class="btn primary" type="submit" disabled={creating||!canEdit}><Icon name="plus" size={17}/>{creating?'Wird angelegt …':'Planung beginnen'}</button><p class="start-hint">{startMethod==='source'?'Nach dem Anlegen wählen Sie Ihren Plan oder Ihr Foto aus und legen den Maßstab fest.':'Im nächsten Schritt geben Sie Form und Grundmaße ein.'}</p></form></section>
  <section class="project-list"><header><h2>{projectOrder?'Planungen zu diesem Auftrag':'Ihre Planungen'}</h2><span>{data.records.length} angezeigt</span></header><form class="project-search" action="/studio" method="GET">{#if projectCustomer}<input type="hidden" name="customer_id" value={projectCustomer.id}/>{/if}{#if projectOrder}<input type="hidden" name="order" value={projectOrder.id}/>{/if}<label class="sr-only" for="studio-project-search">Planung suchen</label><input id="studio-project-search" type="search" name="q" maxlength="120" value={data.summary?.projectSearch??''} placeholder="Projektname suchen …"/><button class="btn" type="submit"><Icon name="search" size={16}/>Suchen</button>{#if data.summary?.projectSearch}<a class="btn" href={projectListHref}>Zurücksetzen</a>{/if}</form>{#each data.records as project}<a href={`/studio/${project.id}`}><span class="project-icon"><Icon name={project.kind==='memorial'?'pen':'box'} size={20}/></span><span><strong>{recordName(project)}</strong><small>{project.kind==='memorial'?'Grabmalstudio':'Raum & Naturstein'} · {statuses[project.status]??'Entwurf'}</small></span><Icon name="arrow" size={18}/></a>{:else}<p class="empty-projects">{data.summary?.projectSearch?'Keine Planung zu diesem Namen gefunden. Ändern Sie den Suchbegriff.':projectOrder?'Zu diesem Auftrag gibt es noch keine Planung. Beginnen Sie oben mit dem ersten Entwurf.':'Hier erscheinen Ihre ersten Planungen. Legen Sie oben ein Projekt an.'}</p>{/each}{#if data.summary?.projectNext}<footer><a class="btn" href={data.summary.projectNext}>Weitere Planungen<Icon name="arrow" size={15}/></a></footer>{/if}</section></div>
  <section class="library-section"><h2>Objekte & Planungsbibliotheken</h2>{#if data.context?.permissions?.some(p=>p==='*'||p==='catalog'||p==='catalog.*')}<button class="btn" onclick={importStoneLibrary}>Steinbibliothek ergänzen</button>{/if}<p>Eigene Quellen, geprüfte Materialien und reale Herstellerfassungen vorbereiten.</p><div>{#each [['buildings','Gebäude'],['floors','Geschosse'],['rooms','Räume'],['materials','Materialien'],['material-versions','Materialstände'],['product-variants','Produktausführungen'],['product-versions','Produktstände'],['product-availability','Verfügbarkeitsauskünfte'],['product-assets','Herstellerdateien'],['fonts','80 Schriftreferenzen'],['glyph-library','Originalzeichen'],['edge-treatments','Kantenprofile'],['material-boards','Materialboards']] as [href,label]}<a href={`/${href}`}>{label}<Icon name="arrow" size={13}/></a>{/each}</div></section>
{:else if !snapshot}
  <div class="studio-loading"><Icon name="pen" size={32}/><h2>Planstand wird geladen</h2><p>{error||'Eine gültige, kanonische Planrevision ist Voraussetzung für die Bearbeitung.'}</p><a class="btn" href={projectListHref}>Zur Projektübersicht</a></div>
{:else}
  <header class="studio-heading">
    <div class="studio-title-row">
      <a class="studio-back" href={projectListHref} aria-label="Alle Planungen" title="Alle Planungen"><Icon name="back" size={18}/></a>
      <div class="studio-project-title"><h1 title={data.detail.name??data.detail.title??'Planung'}>{data.detail.name??data.detail.title??'Planung'}</h1><p aria-live="polite"><span class="save-chip" data-state={saveState}>{#if saveState==='failed'}<button type="button" onclick={()=>{saveFailed=false;error='';void save();}}><Icon name="refresh" size={13}/><span class="chip-full">Speichern fehlgeschlagen – erneut versuchen</span><span class="chip-short" aria-hidden="true">Erneut speichern</span></button>{:else}<span class="sync-dot" class:unsaved={saveState==='pending'||saveState==='saving'} class:has-conflict={saveState==='conflict'}></span><span class="sync-label"><span class="chip-full">{saveState==='conflict'?'Konflikt prüfen':saveState==='saving'?'Wird gespeichert …':saveState==='pending'?'Ungespeichert':'Gespeichert'}{saveState==='saved'&&lastSaved?' · '+lastSaved:''}</span><span class="chip-short" aria-hidden="true">{saveState==='conflict'?'Konflikt':saveState==='saving'?'Speichert …':saveState==='pending'?'Ungespeichert':'Gespeichert'}</span></span>{/if}</span><span class="compact-variant-name">{variant?.name??'Variante'}</span><span class="revision-chip" title="Gespeicherter Stand (Revision)">Stand {sourceRevision?.revision_number??sourceRevision?.version??baseVersion}</span></p></div>
      <StudioWorkflow {snapshot} presetId={data.detail?.workflow_preset} step={planningStep} onstep={choosePlanningStep} onadd={chooseAdd} oninspect={openInspector} onai={askForStep} readonly={!canEdit||isHistoric}/>
      <div class="heading-actions"><div class="header-history"><button aria-label="Rückgängig" title="Rückgängig · Strg/⌘ Z" onclick={undo} disabled={!history.length||saving||!!outgoing||isHistoric}><Icon name="rotate-ccw" size={17}/></button><button aria-label="Wiederholen" title="Wiederholen · Strg/⌘ Umschalt Z" onclick={redoAction} disabled={!redo.length||saving||!!outgoing||isHistoric}><Icon name="refresh" size={17}/></button></div>
        <button id="studio-project-actions" class="btn" popovertarget="studio-project-menu" aria-label="Projekt: Aktionen öffnen"><Icon name="file" size={15}/><span>Projekt</span><Icon name="down" size={12}/></button>
        <button id="studio-share" class="btn share-plan" aria-label="Planung zeigen: Link für Kunden" title="Link zum Ansehen erstellen" onclick={()=>shareOpen=true}><Icon name="link" size={16}/><span>Teilen</span></button>
        <button class="btn fullscreen-button" aria-label={fullscreen?'Vollbild beenden':'Vollbild'} aria-pressed={fullscreen} onclick={toggleFullscreen}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d={fullscreen?"M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5":"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"}/></svg><span>{fullscreen?'Vollbild beenden':'Vollbild'}</span></button>
        <button class="btn primary save-plan" onclick={()=>{saveFailed=false;void save();}} disabled={saving||!pending.length||!!conflict||isHistoric}><Icon name="check" size={16}/><span class="save-label">{saving?'Speichert …':'Speichern'}</span></button>
      </div>
    </div>
  </header>
  <div id="studio-project-menu" class="workbench-popover project-menu" popover="auto" data-workbench-popover bind:this={projectMenu} use:workbenchPopover={'studio-project-actions'}><div class="mobile-history"><button onclick={undo} disabled={!history.length||saving||!!outgoing||isHistoric}><Icon name="rotate-ccw" size={15}/>Rückgängig</button><button onclick={redoAction} disabled={!redo.length||saving||!!outgoing||isHistoric}><Icon name="refresh" size={15}/>Wiederholen</button></div>
    <h2>Projekt & Unterlagen</h2>
    <p class="project-menu-title">{data.detail.name??data.detail.title??'Planung'}</p>
    {#if data.detail.customer_name}<p class="project-menu-state">Kunde: {data.detail.customer_name}</p>{/if}<p class="project-menu-state">{syncLabel}{lastSaved&&!pending.length?' · '+lastSaved:''}</p>
    <a href={projectListHref}><Icon name="back" size={17}/><span>Zur Projektübersicht</span></a>
    {#if data.detail.order_id&&canViewOrders}<a href={'/orders/'+data.detail.order_id}><Icon name="briefcase" size={17}/><span>Zum Auftrag</span></a>{/if}
    {#if canEdit}<button onclick={()=>projectAction(()=>assignOpen=true)}><Icon name="edit" size={17}/><span>Name & Zuordnung<small>Kunde und Auftrag dieser Planung</small></span></button>{/if}
    <div class="popover-divider"></div>
    <button onclick={()=>projectAction(()=>shareOpen=true)}><Icon name="link" size={17}/><span>Planung zeigen<small>Link zum Ansehen für Kunden erstellen</small></span></button>
    {#if canQuote}<button onclick={()=>projectAction(()=>void startQuote())} disabled={saving||!!conflict}><Icon name="file" size={17}/><span>Angebot erstellen<small>Steine, Beläge und Produkte als Positionen übernehmen</small></span></button>{/if}
    <button onclick={()=>projectAction(()=>openInspector('images'))}><Icon name="image" size={17}/><span>Bilder & Exporte<small>Fotorealistische Ansichten und gespeicherte Bilder</small></span></button>
    <button onclick={()=>projectAction(()=>{sourceReferenceId='';sourcePlanOpen=true;})}><Icon name="upload" size={17}/><span>Quellplan / Foto<small>Vorlage importieren und kalibrieren</small></span></button>
    <button type="button" onclick={()=>projectAction(()=>manufacturerOpen=true)}><Icon name="file" size={17}/><span>Herstellerdaten<small>Maßzeichnungen und Referenzbilder</small></span></button>
    <button onclick={()=>projectAction(()=>openInspector('text'))}><Icon name="pen" size={17}/><span>Inschriften prüfen<small>Namen und Daten im Wortlaut lesen</small></span></button>
    <button onclick={()=>projectAction(()=>openInspector('bom'))}><Icon name="file" size={17}/><span>Stückliste<small>Maße, Kanten, Gewichte und Mengen</small></span></button>
    <button onclick={()=>projectAction(()=>void openPdfReview())} disabled={saving||!!conflict}><Icon name="search" size={17}/><span>PDF-Vorschau prüfen<small>Maßtexte im gespeicherten Plan ansehen</small></span></button>
    <button onclick={()=>projectAction(()=>void exportPlan('pdf'))} disabled={saving||exporting||!!conflict}><Icon name="download" size={17}/><span>Planungs-PDF<small>Ansichten, Maße in mm und Stückliste</small></span></button>
    <div class="popover-divider"></div>
    <button onclick={()=>projectAction(()=>openInspector('compare'))}><Icon name="box" size={17}/><span>Varianten vergleichen</span></button>
    <button onclick={()=>projectAction(()=>constraintOpen=true)} disabled={!canEdit||isHistoric}><Icon name="link" size={17}/><span>Bindungen bearbeiten</span></button>
    <button onclick={()=>projectAction(()=>openInspector('checks'))}><Icon name="check" size={17}/><span>Prüfung & Freigaben</span></button>
    <details class="project-variants"><summary>Varianten & Revisionen</summary><nav aria-label="Projektvarianten">{#each variants as v}<a class:active={v.id===snapshot.variantId} href={'/studio/'+snapshot.planningProjectId+'?variant='+v.id}>{v.name??'Variante'}<small>{statuses[v.status]??'Entwurf'}</small></a>{/each}</nav><button onclick={()=>projectAction(()=>{variantName='Variante '+(variants.length+1);openInspector('versions');})} disabled={!canEdit}><Icon name="plus" size={16}/>Neue Variante anlegen</button><button onclick={()=>projectAction(()=>openInspector('versions'))}><Icon name="clock" size={16}/>Revisionen anzeigen</button></details>
  </div>
  {#if error}<div class="studio-notice danger" role="alert"><Icon name="alert" size={18}/><span>{describeStudioIssue(activeSnapshot,error).message}</span><button aria-label="Fehlermeldung schließen" onclick={()=>error=''}>×</button></div>{/if}
  {#if notice}<div class="studio-notice info" role="status"><Icon name="check" size={18}/><span>{notice}</span><button aria-label="Hinweis schließen" onclick={()=>notice=''}>×</button></div>{/if}
  {#if !localAvailable}<div class="studio-notice warning">Dieser Browser erlaubt keine Sitzungssicherung. Änderungen vor dem Schließen manuell synchronisieren.</div>{/if}
  {#if conflict}<div class="conflict-panel"><h3>Änderungen sicher erhalten</h3><p>{conflict.message??'Der Server enthält eine neuere Revision. Ihr Entwurf wurde nicht überschrieben.'}</p><div><button class="btn" onclick={downloadLocal}>Lokalen Entwurf herunterladen</button><button class="btn" onclick={()=>{variantName='Konfliktkopie';void createVariant(baseRevisionId);}}>Getrennte Variante anlegen</button><button class="btn" onclick={()=>location.reload()}>Aktuellen Serverstand öffnen</button></div></div>{/if}
  {#if variants.length>1}<nav class="variant-bar" aria-label="Planvarianten"><div class="variant-tabs">{#each variants as v}<a class:active={v.id===snapshot.variantId} href={'/studio/'+snapshot.planningProjectId+'?variant='+v.id}>{v.name??'Variante'}<small>{statuses[v.status]??'Entwurf'}</small></a>{/each}</div><button class="text-button" onclick={()=>{variantName='Variante '+(variants.length+1);openInspector('versions');}}><Icon name="plus" size={14}/>Variante</button><span class="variant-divider"></span><button class="text-button check-count" onclick={()=>openInspector('checks')}><Icon name="alert" size={14}/>{validation.blocking.length+validation.warnings.length} Prüfpunkte</button></nav>{/if}
  <div id="studio-add-menu" class="workbench-popover add-menu" popover="auto" data-workbench-popover bind:this={addMenu} use:workbenchPopover={'studio-add-element'}><h2>Was möchten Sie hinzufügen?</h2><div>{#each snapshot.kind==='memorial'?[['stone_piece','Stein / Sockel','Stele oder Sockel: Form, Außenmaße und Material'],['inscription','Inschrift','Wortlaut, Schrift und Platz auf dem Stein'],['grave_border','Einfassung','Die Begrenzung der Grabfläche'],['assembly','Baugruppe','Grababdeckung, Treppe oder Mauerabdeckung aus wenigen Maßen'],['catalog_object','Zubehör','Laterne, Vase, Kreuz oder ein Herstellerprodukt']]:[['room','Raum','Mit Innenmaßen oder vorhandenen Wänden'],['opening','Tür / Fenster','An eine vorhandene Wand setzen'],['bath_set','Bad einrichten','Gäste-WC, Duschbad oder Wannenbad mit einem Klick'],['assembly','Baugruppe','Treppe, Fensterbank, Arbeitsplatte oder Sockelleisten aus wenigen Maßen'],['stone_piece','Steinbauteil','Eine einzelne Platte frei anlegen'],['catalog_object','Ausstattung','Wanne, Becken, Armatur oder ein Herstellerprodukt'],['surface','Belagsfläche','Boden- oder Wandfläche mit Aufbau']] as [kind,name,hint]}<button aria-label={name+' '+hint} onclick={()=>chooseAdd(kind)} disabled={!canEdit||isHistoric}><Icon name="plus" size={17}/><span><strong>{name}</strong>{' '}<small>{hint}</small></span><Icon name="chevron" size={14}/></button>{/each}</div><details class="advanced-tools"><summary>Weitere Werkzeuge</summary><div>{#each snapshot.kind==='memorial'?[['group','Gruppe','Mehrere Bauteile gemeinsam ordnen'],['technical_note','Hinweis','Einen Ausführungshinweis ergänzen']]:[['wall','Wand','Eine zusätzliche Wand mit ihren Maßen'],['connection','Anschluss','Fuge, Anschluss oder technischer Bezug'],['machining','Bearbeitung','Bohrung, Ausschnitt, Nut oder Gehrung'],['clearance','Freifläche','Einen benötigten Abstand freihalten'],['slope','Gefälle','Höhenunterschied und Richtung festlegen'],['group','Gruppe','Mehrere Bauteile gemeinsam ordnen'],['technical_note','Hinweis','Einen Ausführungshinweis ergänzen']] as [kind,name,hint]}<button aria-label={name+' '+hint} onclick={()=>chooseAdd(kind)} disabled={!canEdit||isHistoric}><Icon name="plus" size={16}/><span><strong>{name}</strong>{' '}<small>{hint}</small></span></button>{/each}</div></details><button type="button" class="from-manufacturer" onclick={()=>{addMenu?.hidePopover();manufacturerOpen=true;}}><Icon name="file" size={17}/><span><strong>Aus Herstellerbibliothek</strong></span><Icon name="chevron" size={14}/></button></div>
  <div id="studio-help-menu" class="workbench-popover studio-help-menu" popover="auto" data-workbench-popover use:workbenchPopover={'studio-help-toggle'} aria-label="Bedienhilfe"><h2>In drei Schritten zum Entwurf</h2><ol><li><strong>Etwas hinzufügen</strong><p>„Hinzufügen“ öffnet passende Bauteile. Geben Sie bekannte Maße ein; offene Angaben können später ergänzt werden.</p></li><li><strong>Im Plan auswählen</strong><p>Ein Bauteil anklicken. „Eigenschaften“ (mobil „Details“) öffnet seine Angaben. Unter „Bauteile“ gibt es dieselbe Auswahl als Liste.</p></li><li><strong>Maße und Gestaltung ändern</strong><p>Maße in den Eigenschaften eingeben oder das Bauteil ziehen. „Plan bewegen“ verschiebt nur Ihren Blick. „Rückgängig“ nimmt die letzte Änderung zurück.</p></li></ol><p class="popover-hint">Oben führen vier Schritte von den Maßen bis zur Präsentation. Die KI-Hilfe bezieht sich immer auf den gewählten Schritt.</p><button class="text-button" onclick={()=>{mode='select';document.getElementById('studio-help-menu')?.hidePopover();}}>Nur auswählen, ohne zu verschieben</button></div>
  <div id="studio-display-menu" class="workbench-popover display-menu" popover="auto" data-workbench-popover bind:this={displayMenu} ontoggle={(event)=>displayOptionsOpen=event.newState==='open'} use:workbenchPopover={'studio-display-options'} aria-label="Darstellung"><h2>Darstellung</h2><p class="popover-hint">Die Anzeige verändert keine Maße oder Bauteile.</p><label class="compact-check"><input type="checkbox" bind:checked={snap} disabled={view==='3d'}/><span>An Objekten fangen<small>Kanten und Bezugspunkte beim Ziehen treffen</small></span></label><label class="compact-check"><input type="checkbox" bind:checked={gridSnap} disabled={view==='3d'}/><span>Am Raster einrasten<small>Unabhängig vom sichtbaren Raster</small></span></label><label class="compact-check"><input type="checkbox" bind:checked={grid} disabled={view==='3d'}/><span>Raster anzeigen</span></label><label class="inspector-label grid-width">Rasterweite ({units.unit})<LengthInput bind:value={gridSize} inputmode="decimal" disabled={view==='3d'}/></label><label class="compact-check"><input type="checkbox" bind:checked={showDimensions} disabled={view==='3d'}/><span>Maße</span></label>{#if activeSnapshot?.kind==='room_plan'}<label class="compact-check"><input type="checkbox" bind:checked={axisDimensions} disabled={view==='3d'||!showDimensions}/><span>Achsmaße der Wände<small>Zusätzlich von Wandmitte zu Wandmitte, wie im Bauplan</small></span></label><label class="compact-check"><input type="checkbox" bind:checked={showWalls}/><span>Wände anzeigen</span></label>{/if}<div class="popover-divider"></div><h3>Bedienung</h3><p class="popover-hint">„Bearbeiten“ wählt ein Bauteil aus und verschiebt es beim Ziehen. „Plan bewegen“ verschiebt nur die Ansicht.</p><div class="canvas-disclaimer">{snapshot.kind==='memorial'?'Entwurfsansicht · Text und Bauteile im Plan auswählen und bearbeiten.':'Planmaße und Aufmaß werden getrennt geführt. Katalogobjekte ohne Originaldaten sind vereinfacht.'}<span class="editing-hint keyboard-only">Ziehen oder Pfeiltasten: 1 mm · Umschalt: 10 mm · Alt beim Ziehen: ohne Einrasten.</span></div><p class="popover-hint">Fangradius: 8 Bildschirmpixel. Zoom ändert keine realen Maße.</p></div>
  {#if isHistoric}<div class="historic-bar">Historische Revision · unveränderliche Ansicht<button onclick={()=>{variantName='Fortschreibung';void createVariant(historicalId);}}>Als neue Variante bearbeiten</button><button onclick={()=>historicalId=''}>Zum aktuellen Stand</button></div>{/if}
  {#snippet selectionBar(inline:boolean)}{#if selected}<SelectionBar {inline} label={selected.label} count={selectedIds.length} kind={selected.kind} locked={selected.locked} editable={canEdit&&!isHistoric&&!selected.locked} canFit={view!=='3d'} canMove={view!=='3d'&&canEdit&&!isHistoric&&!selected.locked} hasMaterial={selectedIds.length===1&&selected.kind==='stone_piece'} anchor={view==='3d'?null:selectionAnchor} dragging={!!drag?.id} onedit={()=>void editSelection()} onmaterial={()=>void editMaterial()} onnudge={(dx,dy)=>moveSelection(dx,dy,selectedIds,`nudge:${view}:${selectedIds.join(',')}`)} onremove={removeFromBar} onfit={fitSelection} onduplicate={duplicate} onclear={()=>selectedIds=[]}/>{/if}{/snippet}
  <div class="studio-workspace" class:left-hidden={!leftPanel} class:right-hidden={!rightPanel}>
    {#if leftPanel}<WorkbenchPanel id="studio-elements-panel" side="left" title="Elemente" overlay={compactWorkbench&&!sheetPanels} closeLabel="Elementliste schließen" returnFocusId="studio-elements-toggle" onclose={()=>leftPanel=false}><div class="element-panel"><div class="tree-tools"><input aria-label="Elemente suchen" bind:value={treeFilter} placeholder="Im Plan suchen …"/><select use:searchableSelect={selectedPhase} aria-label="Phase filtern" bind:value={selectedPhase}><option value="all">Alle Phasen</option><option value="existing">Bestand</option><option value="planned">Geplant</option><option value="demolition">Rückbau</option></select></div><div class="selection-tools"><label><input type="checkbox" bind:checked={multiSelect}/>Mehrfachauswahl</label><button type="button" onclick={()=>selectedIds=[]} disabled={!selectedIds.length}>Auswahl aufheben</button></div>{#if technicalElementCount}<label class="technical-elements-toggle"><input type="checkbox" bind:checked={showTechnicalElements}/>Technische Hilfselemente ({technicalElementCount})</label>{/if}<!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable plan elements must be reachable with the keyboard in Safari.) --><div class="element-tree" role="list" tabindex="0" aria-label="Elemente der Planung">{#each elements as element}<div role="listitem"><button class:selected={selectedIds.includes(element.id)} class:child={element.parentId!==snapshot.frames[0].id} class:subtle={element.kind==='dimension'||element.kind==='node'} onclick={(event)=>selectFromTree(element.id,event)}><Icon name={element.kind==='inscription'?'pen':element.kind==='group'?'box':element.kind==='technical_note'?'file':element.kind==='node'?'plus':'box'} size={15}/><span>{element.label}<small>{kindLabels[element.kind]}{element.phase==='existing'?' · Bestand':element.phase==='demolition'?' · Rückbau':''}</small></span>{#if element.locked}<Icon name="lock" size={12}/>{/if}</button></div>{:else}<div class="tree-empty" role="listitem"><p>{treeFilter?'Keine passenden Elemente.':'Dieser Plan ist noch offen.'}</p><span>Beginnen Sie mit einem Stein oder einem bemaßten Raum.</span></div>{/each}</div></div></WorkbenchPanel>{/if}
    <section class="canvas-panel" aria-label="Planansicht"><div class="canvas-grid">
  <div class="editor-toolbar" role="group" aria-label="Planungswerkzeuge">
    <div class="main-tools">
      <button id="studio-add-element" class="add-tool" aria-label="Hinzufügen" popovertarget="studio-add-menu" disabled={!canEdit||isHistoric}><Icon name="plus" size={19}/><span>Hinzufügen</span></button>
      {#if view!=='3d'}<div class="tool-group tool-modes" role="group" aria-label="Bearbeitung wählen">
          <button aria-label="Bearbeiten" aria-pressed={mode!=='pan'} class:active={mode!=='pan'} title="Bauteil anklicken und bei Bedarf direkt ziehen" onclick={()=>mode='move'}><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2 16 10 10 11 7 17Z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><span>Bearbeiten</span></button>
          <button aria-label="Plan bewegen" aria-pressed={mode==='pan'} class:active={mode==='pan'} title="Nur den Blick auf den Plan verschieben; Bauteile bleiben stehen" onclick={()=>mode='pan'}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-2 6-6 6h-1c-2 0-3-1-4-2l-5-6a1.5 1.5 0 0 1 2-2l3 2"/></svg><span>Bewegen</span></button>
        
      </div>{/if}
      <div class="panel-tools">
        <button id="studio-elements-toggle" aria-expanded={leftPanel} aria-controls="studio-elements-panel" class:active={leftPanel} onclick={toggleElementPanel}><Icon name="menu" size={17}/><span>Bauteile</span></button>
        <button id="studio-properties-toggle" aria-expanded={rightPanel} aria-controls="studio-properties-panel" class:active={rightPanel} onclick={togglePropertiesPanel}><Icon name="settings" size={17}/><span class="desktop-panel-label">Eigenschaften</span><span class="mobile-panel-label">Details</span></button>
      </div>

    </div>
    <div class="tool-hint" class:with-actions={!!selected&&phoneLayout} class:in-3d={view==='3d'}>{#if selected&&phoneLayout}{@render selectionBar(true)}{/if}<button id="studio-help-toggle" class="studio-help-tool" popovertarget="studio-help-menu" aria-label="So geht's: Bedienhilfe öffnen"><Icon name="help" size={18}/><span>So geht’s</span></button></div>
  </div>
      <div class="canvas-bottom view-dock">    <div class="view-tools">
      <div class="view-toggle" aria-label="Ansicht wählen">{#each [['front','Front'],['side','Seite'],['top',snapshot.kind==='memorial'?'Draufsicht':'Grundriss'],['3d','3D']] as [key,name]}<button class:active={view===key} aria-pressed={view===key} onclick={()=>setView(key as any)}>{name}</button>{/each}</div>
      <label class="studio-unit-control"><span>Einheit</span><select aria-label="Maßeinheit" value={units.unit} onchange={switchUnit}>{#each units.choices as unit}<option value={unit}>{unit}</option>{/each}</select></label><span class="view-caption">{view==='3d'?'Modellvorschau':'Maßhaltige Ansicht'}</span>
      <button id="studio-display-options" class="display-tool" aria-label="Darstellung" title="Darstellung und Raster" popovertarget="studio-display-menu" aria-expanded={displayOptionsOpen} aria-controls="studio-display-menu"><Icon name="settings" size={16}/><span>Darstellung</span><Icon name="down" size={12}/></button><button class="fit-button" aria-label="Einpassen" title="Gesamten Plan in die Ansicht einpassen" onclick={fit}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 8h8v8H8z"/></svg><span>Einpassen</span></button>
    </div><div class="zoom-control"><button aria-label="Verkleinern" onclick={()=>changeZoom(false)}>−</button><span>{Math.round((view==='3d'?threeZoom:zoom)*100)} %</span><button aria-label="Vergrößern" onclick={()=>changeZoom(true)}>+</button></div></div>
      <div class="drawing-area" bind:this={drawingArea}>{#if selected&&!phoneLayout}{@render selectionBar(false)}{/if}{#if view==='3d'}{#if ThreePreview}<ThreePreview {slabPhoto} name={data.detail?.name??data.detail?.title??'Planung'} onkeepphoto={canEdit?keepPhoto:null} assistant={{available:!!data.integrations?.ai?.available}} materials={stoneMaterials} {showWalls} snapshot={activeSnapshot!} {selectedIds} resetKey={threeReset} assets={data.related?.assets??[]} glyphs={data.related?.glyphs??[]} navigationCommand={threeCameraCommand} onzoomchange={(value:number)=>threeZoom=value} onselect={(id:string)=>{select(id);if(!compactWorkbench)rightPanel=true;}}>{#snippet children()}{#if snapshot?.kind==='room_plan'}<button class="wall-visibility-tool" role="switch" aria-checked={showWalls} aria-label="Wände in 3D anzeigen" title={showWalls?'Wände ausblenden und in den Raum sehen':'Wände wieder einblenden'} onclick={()=>showWalls=!showWalls}><Icon name="box" size={17}/><span>Wände</span><span class="wall-visibility-state" aria-hidden="true">{showWalls?'Ein':'Aus'}</span></button>{/if}{/snippet}</ThreePreview>{:else}<div class="canvas-empty"><div class="canvas-empty-content"><Icon name="box" size={30}/><h3>{threeLoading?'3D wird geladen …':'3D-Ansicht nicht verfügbar'}</h3><p>Die übrigen Ansichten bleiben bearbeitbar.</p></div></div>{/if}

      {:else}<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (The focusable planning application implements canvas keyboard commands through onKeys; every element also has equivalent list and form access.) --><svg bind:this={canvas} bind:clientWidth={canvasWidth} bind:clientHeight={canvasHeight} class:move-mode={mode==='move'} class:pan-mode={mode==='pan'} tabindex="0" viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`} role="application" aria-label="Maßhaltiger Plan. Elemente auch in der Liste auswählen und im Formular bearbeiten." onkeydown={onKeys} onclick={event=>{if(pressedBeside&&event.target===event.currentTarget&&mode!=='pan'&&!multiSelect&&!event.shiftKey)selectedIds=[];}} onpointerdown={(event)=>{pressedBeside=event.target===event.currentTarget;startPointer(event);}} onpointermove={movePointer} onpointerup={endPointer} onpointercancel={()=>{drag=null;snapLabel='';snapMarker=null;}} onlostpointercapture={()=>{drag=null;snapLabel='';snapMarker=null;}}>
        <defs>{#each activeSnapshot!.elements.filter(e=>e.kind==='stone_piece'||e.kind==='surface'||e.kind==='room') as element}{@const material=shapeMaterial(element.id)}{#if material}{@const appearance=stoneAppearance(material)}<pattern id={`material-${element.id}`} patternUnits="userSpaceOnUse" width={appearance.tileMm} height={appearance.tileMm}><rect width={appearance.tileMm} height={appearance.tileMm} fill={appearance.color}/>{#if appearance.path}<image href={appearance.path} width={appearance.tileMm} height={appearance.tileMm} preserveAspectRatio="none"/>{/if}</pattern>{/if}{/each}<pattern id="studio-grid" patternUnits="userSpaceOnUse" width={visibleGridStep} height={visibleGridStep}><circle cx="0" cy="0" r={pixelScale*.8} fill="#a5b1a8"/></pattern><pattern id="stone-hatch" patternUnits="userSpaceOnUse" width="16" height="16" patternTransform="rotate(28)"><line x1="0" x2="0" y1="0" y2="16" stroke="#c4c7bf" stroke-width=".6"/></pattern></defs>
        {#if view==='top'}{#each activeSnapshot?.elements??[] as reference}{#if reference.kind==='plan_reference'&&reference.previewDocumentId}{@const sourceMatrix=sourceSvgMatrix(activeSnapshot!,reference)}{#if sourceMatrix}<image href={`/api/v1/documents/${reference.previewDocumentId}/download?version=${reference.previewDocumentVersionId}&inline=1`} width={reference.widthPx} height={reference.heightPx} opacity={reference.opacity} transform={`matrix(${sourceMatrix.join(' ')})`} pointer-events="none"><title>{reference.label} · ungeprüfte Quellenreferenz</title></image>{/if}{/if}{/each}{/if}{#if grid}<rect x={vb.x} y={vb.y} width={vb.width} height={vb.height} fill="url(#studio-grid)" pointer-events="none"/>{/if}
        {#each drawnShapes as shape}{@const isSelected=selectedIds.includes(shape.elementId)}{@const dragging=drag?.ids.includes(shape.elementId)}
          <g transform={dragging?`translate(${drag!.dx} ${-drag!.dy})`:undefined} class:chosen-shape={isSelected} class:secondary-shape={shape.secondary} class={`plan-shape kind-${shape.kind}`} role="button" tabindex={shape.secondary?-1:0} aria-hidden={shape.secondary?true:undefined} aria-label={`${shape.label}, ${kindLabels[shape.kind]}`} aria-pressed={isSelected} onclick={(event)=>{if(mode==='select'){select(shape.elementId,event);if(!compactWorkbench)rightPanel=true;}}} onkeydown={(event)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select(shape.elementId,event);if(!compactWorkbench)rightPanel=true;}}} onpointerdown={(event)=>startPointer(event,shape.elementId)}>
            {#if shape.kind==='wall'&&shape.points.length>2}<path class="wall-hit" d={path(shape)} fill="none" stroke="none" stroke-width={pixelScale*(compactWorkbench?26:10)} pointer-events="stroke" aria-hidden="true"/>{/if}
            {#if shape.points.length===1}<circle cx={shape.points[0].xMm} cy={-Number(shape.points[0].yMm)} r={pixelScale*4} fill={isSelected?'#315c4c':'#fafbf8'} stroke="#315c4c" stroke-width={pixelScale*1.25}/>{:else}<path d={path(shape)} fill={shape.erase?'#f6f7f2':!shape.closed?'none':shape.kind==='room'?(shapeMaterial(shape.elementId)?`url(#material-${shape.elementId})`:'#f0f0e9'):shape.kind==='clearance'||shape.kind==='machining'||shape.secondary?'none':shape.kind==='catalog_object'?'#dbe4dc':shape.kind==='wall'?'#d6dcd3':shapeMaterial(shape.elementId)?`url(#material-${shape.elementId})`:'#e3e3d9'} fill-rule="evenodd" stroke={shape.erase?'#f6f7f2':isSelected?'#315c4c':shape.kind==='opening'?'#567b65':'#7a857b'} stroke-width={pixelScale*(shape.erase?2:isSelected||shape.kind==='opening'?1.8:1.25)} stroke-dasharray={!shape.erase&&(shape.secondary||shape.estimated||shape.kind==='clearance')?`${pixelScale*5} ${pixelScale*4}`:undefined}/>{#if !shape.secondary&&tileJoints.has(shape.elementId)}<path class="tile-joints" d={tileJoints.get(shape.elementId)!.map(([x1,y1,x2,y2])=>`M${x1} ${-y1}L${x2} ${-y2}`).join('')} fill="none" stroke="#5d625e" stroke-opacity=".6" stroke-width={pixelScale*.7} pointer-events="none"/>{/if}{/if}
            {#if isSelected&&!shape.secondary&&shape.points.length>2}{#each cornerPoints(shape.points) as point}<rect x={Number(point.xMm)-vb.width/350} y={-Number(point.yMm)-vb.width/350} width={vb.width/175} height={vb.width/175} fill="#fff" stroke="#315c4c" stroke-width={vb.width/1000}/>{/each}{/if}
          </g>
        {/each}
        {#each drawnShapes.filter(shape=>shape.kind==='room'&&!shape.secondary&&selectedIds.includes(shape.elementId)) as shape}<path d={path(shape)} fill="none" stroke="#315c4c" stroke-width={pixelScale*1.8} pointer-events="none" aria-hidden="true" transform={drag?.ids.includes(shape.elementId)?`translate(${drag.dx} ${-drag.dy})`:undefined}/>{/each}
        {#each heightLines as line (line.wallId+line.heightMm)}<g class="height-line" pointer-events="none"><path d={line.segments.map(([a,b])=>`M${a[0]} ${-a[1]}L${b[0]} ${-b[1]}`).join('')} fill="none" stroke="#6f7a72" stroke-width={pixelScale*1.1} stroke-dasharray={`${pixelScale*9} ${pixelScale*5}`}/>{#each line.segments.slice(0,1) as [a,b]}{@const flip=b[0]<a[0]-.5||Math.abs(b[0]-a[0])<=.5&&b[1]<a[1]}{@const from=flip?b:a}{@const to=flip?a:b}<text transform={`translate(${from[0]} ${-from[1]}) rotate(${-Math.atan2(to[1]-from[1],to[0]-from[0])*180/Math.PI})`} x={pixelScale*10} y={-pixelScale*5} font-size={pixelScale*11.5} fill="#56605a" paint-order="stroke" stroke="#f0f0e9" stroke-width={pixelScale*3} stroke-linejoin="round">{ceilingGuideLabel(line)}</text>{/each}</g>{/each}
        {#if showDimensions}{#each stackDimensions(readableDimensions(dimensions,pixelScale,dimensionName,new Set(selectedIds),22*pixelScale),32*pixelScale,item=>(dimensionTextAnchor(item)==='middle'||labelAlongLine(item)?22:dimensionLabelWidth(dimensionName(item))+14)*pixelScale) as dimension}
          {@const d=layoutDimension(dimension,32*pixelScale)}
          {@const anchor=dimensionTextAnchor(dimension)}
          {@const dimensionText=dimensionName(dimension)}
            {@const rotateLabel=anchor!=='middle'&&labelAlongLine(dimension)}
            {@const labelX=d.label.x+(anchor==='start'?7:anchor==='end'?-7:0)*pixelScale}
            {@const labelY=-d.label.y-(rotateLabel?0:anchor==='middle'?5:-4)*pixelScale}
            <g class="dimension-annotation" pointer-events="none" aria-label={dimension.label+': '+lengthLabel(dimension.valueMm,units.unit)+' '+units.unit}>
              <title>{dimension.label}: {lengthLabel(dimension.valueMm,units.unit)} {units.unit} · {dimension.basis==='reference'?'geometrisches Bezugsmaß':'Planmaß'}</title>
              <path d={'M'+dimension.a.xMm+' '+(-Number(dimension.a.yMm))+'L'+d.a.x+' '+(-d.a.y)+'L'+d.b.x+' '+(-d.b.y)+'L'+dimension.b.xMm+' '+(-Number(dimension.b.yMm))} fill="none" stroke="#65776c" stroke-width="1" vector-effect="non-scaling-stroke"/>
              {#each [d.a,d.b] as p}<path d={'M'+(p.x-3*pixelScale)+' '+(-p.y+3*pixelScale)+'l'+(6*pixelScale)+' '+(-6*pixelScale)} stroke="#315c4c" stroke-width="1.4" vector-effect="non-scaling-stroke"/>{/each}
              <text x={labelX} y={labelY} transform={rotateLabel?`rotate(${anchor==='start'?90:-90} ${labelX} ${labelY})`:undefined} text-anchor={rotateLabel?'middle':anchor} font-size={13*pixelScale} font-weight="600" fill="#1f4435" stroke="#f6f7f2" stroke-width={4*pixelScale} paint-order="stroke">{dimensionText}</text>
            </g>
        {/each}{/if}
        {#each activeSnapshot!.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition') as element}{#if element.kind==='inscription'}<g transform={drag?.ids.includes(element.id)?`translate(${drag.dx} ${-drag.dy})`:undefined}><LetteringPreview snapshot={activeSnapshot!} {element} {view} selected={selectedIds.includes(element.id)} {pixelScale} onselect={event=>{if(mode==='select'){select(element.id,event);if(!compactWorkbench)rightPanel=true;}}} onpointerdown={event=>startPointer(event,element.id)}/></g>{/if}{/each}
        {#each (projection?.texts??[]).filter(item=>activeSnapshot?.elements.find(e=>e.id===item.elementId)?.kind!=='inscription') as item,index}<g transform={drag?.ids.includes(item.elementId)?`translate(${drag.dx} ${-drag.dy})`:undefined} role="button" tabindex="0" aria-label={`Inschrift / Hinweis ${index+1}: ${item.text}`} onclick={(event)=>{if(mode==='select'){select(item.elementId,event);if(!compactWorkbench)rightPanel=true;}}} onkeydown={(event)=>{if(event.key==='Enter'){select(item.elementId,event);if(!compactWorkbench)rightPanel=true;}}} onpointerdown={(event)=>startPointer(event,item.elementId)} class="text-anchor"><circle cx={item.point.xMm} cy={-Number(item.point.yMm)} r={vb.width/100} fill={selectedIds.includes(item.elementId)?'#315c4c':'#fff'} stroke="#315c4c" stroke-width={vb.width/900}/><text x={item.point.xMm} y={-Number(item.point.yMm)+vb.width/320} text-anchor="middle" font-size={vb.width/110} fill={selectedIds.includes(item.elementId)?'#fff':'#315c4c'}>{index+1}</text></g>{/each}
        {#if snapMarker}<g class="snap-marker" pointer-events="none" aria-hidden="true"><circle cx={snapMarker.point.xMm} cy={-Number(snapMarker.point.yMm)} r={snapMarker.radius} fill="#fff" stroke="#315c4c" stroke-width="2" vector-effect="non-scaling-stroke"/><path d={`M${Number(snapMarker.point.xMm)-snapMarker.radius*1.5} ${-Number(snapMarker.point.yMm)}h${snapMarker.radius*3}M${snapMarker.point.xMm} ${-Number(snapMarker.point.yMm)-snapMarker.radius*1.5}v${snapMarker.radius*3}`} fill="none" stroke="#315c4c" stroke-width="1.5" vector-effect="non-scaling-stroke"/></g>{/if}
      </svg>
      {#if !snapshot.elements.length}<div class="canvas-empty"><div class="canvas-empty-content"><div class="plan-mark"><Icon name={snapshot.kind==='memorial'?'pen':'box'} size={30}/></div><h3>{selectedPreset.id==='memorial_existing'?'Den vorhandenen Stein erfassen':snapshot.kind==='memorial'?'In drei Schritten zum Grabmal':selectedPreset.firstElement==='room'?'In drei Schritten zum Raumplan':'In drei Schritten zum Bauteil'}</h3><p>{selectedPreset.id==='memorial_existing'?'Erfassen Sie den vorhandenen Stein mit seinen bekannten Maßen und hinterlegen Sie Bestandsunterlagen. Neue Inschrift und bestehende Schrift bleiben getrennt.':snapshot.kind==='memorial'?'Beginnen Sie mit Breite, Höhe und Stärke des Steins. Alles lässt sich später ändern.':selectedPreset.firstElement==='room'?'Beginnen Sie mit den Innenmaßen des Raums. Alles lässt sich später ändern.':selectedPreset.hint+'. Unbekannte Maße bleiben offen.'}</p><ol class="start-steps" aria-label="So gehen Sie vor">{#each selectedPreset.id==='memorial_existing'?['Bestand erfassen','Neue Inschrift','Prüfen']:snapshot.kind==='memorial'?['Maße eingeben','Inschrift','Prüfen']:selectedPreset.firstElement==='room'?['Raummaße eingeben','Türen & Naturstein','Prüfen']:['Maße eingeben','Material & Kanten','Prüfen'] as name,index}<li class:current={index===0}><span aria-hidden="true">{index+1}</span>{name}</li>{/each}</ol><button class="btn primary" onclick={()=>addKind=selectedPreset.firstElement} disabled={!canEdit}><Icon name="plus" size={16}/>{selectedPreset.id==='memorial_existing'?'Bestand erfassen':snapshot.kind==='memorial'?'Ersten Stein anlegen':selectedPreset.firstElement==='room'?'Raum anlegen':'Steinbauteil anlegen'}</button></div></div>{/if}
      {/if}
      </div></div>
    </section>
    {#if rightPanel}<WorkbenchPanel id="studio-properties-panel" side="right" title={inspectorTitle} overlay={compactWorkbench&&!sheetPanels} closeLabel="Eigenschaften schließen" returnFocusId="studio-properties-toggle" onclose={()=>rightPanel=false}><div class="inspector"><nav aria-label="Eigenschaftenbereiche"><button class:active={tab==='properties'} onclick={()=>tab='properties'}>Eigenschaften</button><button class:active={tab==='checks'} onclick={()=>openInspector('checks')}>Prüfen</button><button id="studio-inspector-more" class:active={!['properties','checks'].includes(tab)} aria-label="Mehr Eigenschaftenbereiche" popovertarget="studio-inspector-menu"><Icon name="more" size={18}/><span>Mehr</span></button></nav><div id="studio-inspector-menu" class="workbench-popover inspector-menu" popover="auto" use:workbenchPopover={'studio-inspector-more'} aria-label="Mehr Eigenschaftenbereiche">{#each [['versions','Stände','Varianten und gespeicherte Revisionen'],['images','Bilder','Präsentation, Visualisierung und Exporte'],...(snapshot.kind==='memorial'?[['text','Text','Alle Namen und Inschriften im Überblick']]:[]),['bom','Stückliste','Werkliste mit Maßen, Kanten und Gewicht']] as [key,name,hint]}<button onclick={()=>{document.getElementById('studio-inspector-menu')?.hidePopover();if(key==='images')openInspector('images');else tab=key;}}><span><strong>{name}</strong>{' '}<small>{hint}</small></span><Icon name="chevron" size={14}/></button>{/each}</div>
      {#if tab==='properties'}{#if selected}{#key selected.id}<div class="inspector-body"><h2>{selected.label}</h2>{#if kindLabels[selected.kind]!==selected.label||selected.phase==='existing'}<p class="inspector-kind">{kindLabels[selected.kind]}{selected.phase==='existing'?' · Bestand':''}</p>{/if}{#if selectedIds.length>1}<p class="field-hint">{selectedIds.length} Elemente ausgewählt. Gemeinsame Aktionen betreffen die gesamte Auswahl; Einzelangaben unten gelten für {selected.label}.</p>{/if}{#if selectedIds.length>1}<SelectionMoveEditor snapshot={activeSnapshot!} {selectedIds} disabled={!canEdit||isHistoric||selectedElements.some(e=>e.locked)} onchange={edit}/>{/if}{#if selected.kind==='room'}<RoomSizeEditor snapshot={activeSnapshot!} room={selected} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric||selected.locked}/><CeilingSlopeEditor snapshot={activeSnapshot!} room={selected} disabled={!canEdit||isHistoric||selected.locked} onchange={edit} onselect={id=>{selectedIds=[id];}}/>{#if selectedIds.length===1}<details class="placement-details"><summary>Raum versetzen</summary><SelectionMoveEditor snapshot={activeSnapshot!} {selectedIds} disabled={!canEdit||isHistoric||selected.locked} onchange={edit}/></details>{/if}{/if}{#if selected.locked}<div class="inspector-info"><Icon name="lock" size={15}/>Dieses Element ist gesperrt.{selected.kind==='inscription'?' Bestehende Schrift bleibt geschützt.':''}</div>{/if}
        <fieldset disabled={!canEdit||isHistoric||selected.locked}>{#if selected.kind==='dimension'}<div class="inspector-section"><h3>Bauteilmaß und Quellenbezug</h3><MeasurementField snapshot={activeSnapshot!} measureId={selected.measureId} label={selected.label} elementId={selected.id} field="measureId" evidence={data.related?.documents??[]} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><p class="field-hint">{selected.mode==='reference'?'Dieses Referenzmaß stammt aus der Geometrie.':'Ein treibendes Maß bindet die zugeordneten Bauteilbezüge.'}</p></div>{/if}{#if selected.kind==='plan_reference'}<div class="inspector-section"><h3>Versionierter Quellplan</h3><p class="field-hint">Seite {selected.pageIndex+1} · {selected.sourceKind} · {selected.sourceHash.slice(0,16)}…</p><button class="btn small" onclick={()=>{sourceReferenceId=selected.id;sourcePlanOpen=true;}}>Quelle und Kalibrierung öffnen</button></div>{/if}{#if selected.kind==='stone_piece'}<div class="inspector-section"><h3>Außenmaße & Material</h3>{#each activeSnapshot!.elements.filter(e=>e.kind==='dimension'&&e.mode==='driving'&&e.refs.some(r=>r.elementId===selected!.id)) as dim}{#if dim.kind==='dimension'}<MeasurementField snapshot={activeSnapshot!} measureId={dim.measureId} label={dim.refs[0]?.feature==='width'?(selected.purpose==='memorial'||selected.purpose==='base'?'Breite':'Länge'):(selected.purpose==='memorial'||selected.purpose==='base'||selected.purpose==='wall'?'Höhe':'Tiefe')} elementId={dim.id} field="measureId" evidence={data.related?.documents??[]} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/>{/if}{/each}<MeasurementField snapshot={activeSnapshot!} measureId={selected.thicknessMeasureId} label={isBaseStone(activeSnapshot!,selected)?'Tiefe':'Materialstärke'} elementId={selected.id} field="thicknessMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric}/>{#if activeSnapshot!.kind==='memorial'&&(selected.purpose==='memorial'||selected.purpose==='base')}<StackOption snapshot={activeSnapshot!} elementId={selected.id} disabled={!canEdit||isHistoric} onchange={edit}/>{/if}<label class="inspector-label" for="stone-material">Naturstein / Material</label><MaterialPicker id="stone-material" materials={stoneMaterials} value={selected.materialSpecVersionId.startsWith('unassigned')?'':selected.materialSpecVersionId} onchange={value=>edit([{type:'set_stone_spec',elementId:selected!.id,materialSpecVersionId:value||'unassigned:material'}])}/></div><div class="inspector-section">{#key selected.id}<StoneWorkEditor stone={selected} material={(stoneMaterials).find((m:any)=>m.id===(selected?.kind==='stone_piece'?selected.materialSpecVersionId:null))} disabled={!canEdit||isHistoric||selected.locked} onchange={edit}/>{/key}</div><div class="inspector-section"><details class="placement-details"><summary>Fertigung: Maserung, Rohplatte & Freigabeprofile</summary><label class="inspector-label">Maserungsrichtung (Grad)<input inputmode="decimal" value={selected.grainDirectionDeg??''} onchange={(event)=>edit([{type:'set_stone_spec',elementId:selected!.id,grainDirectionDeg:event.currentTarget.value?event.currentTarget.value.replace(',','.'):null}])}/></label><label class="inspector-label">Rohplatte / Charge<select use:searchableSelect={selected.stockItemId??''} value={selected.stockItemId??''} onchange={(event)=>edit([{type:'set_stone_spec',elementId:selected!.id,stockItemId:event.currentTarget.value||null}])}><option value="">Nicht zugeordnet</option>{#each stockItems as stock}<option value={stock.id}>{stock.name}</option>{/each}</select></label><h3>Freigegebene Kantenprofile</h3>{#key selected.id}<EdgeTreatmentEditor stone={selected} treatments={edgeTreatments} onchange={edit}/>{/key}</details><div class="inspector-actions"><button class="btn small" onclick={()=>addKind='machining'}>Ausschnitt / Bearbeitung ergänzen</button>{#if snapshot.kind==='memorial'}<button class="btn small" onclick={()=>addKind='inscription'}>Inschrift ergänzen</button>{/if}</div></div>{/if}
          {#if selected.kind==='inscription'}<div class="inspector-section"><h3>Namen &amp; Daten</h3><label class="inspector-label">Originaltext<textarea rows="5" value={selected.exactText} onchange={(event)=>edit([{type:'set_inscription_text',elementId:selected!.id,exactText:event.currentTarget.value}])}></textarea></label><p class="field-hint">Namen, Daten und Sonderzeichen werden unverändert gespeichert. Keine automatische Großschreibung.</p><h3>Inschrift gestalten</h3><p class="field-hint">Ziehen Sie den Text auf dem Stein an die gewünschte Stelle.<span class="keyboard-only">{' '}Mit den Pfeiltasten verschieben Sie um 1 mm, mit Umschalt um 10 mm. Alt hält das Einrasten kurz aus.</span></p><label class="inspector-label" for="inscription-design-font">Entwurfsschrift</label><select use:searchableSelect={selected.previewFontKey??'notoserif'} class="inscription-font-select" id="inscription-design-font" value={selected.previewFontKey??'notoserif'} onchange={event=>edit([{type:'set_inscription_layout',elementId:selected!.id,previewFontKey:event.currentTarget.value as any}])}>{#each planningFonts as entry}<option value={entry.key}>{entry.label}</option>{/each}</select><label class="inspector-label">Schriftfarbe<input type="color" value={selected.previewColor??'#c6a56d'} onchange={event=>edit([{type:'set_inscription_layout',elementId:selected!.id,previewColor:event.currentTarget.value}])}/></label><label class="inspector-label">Ausführung der Schrift<select value={selected.previewFinish??(selected.supplyForm==='engraved'?'paint':'metal')} onchange={event=>edit([{type:'set_inscription_layout',elementId:selected!.id,previewFinish:event.currentTarget.value as any}])}>{#each letteringFinishes as item}<option value={item.key}>{item.label}</option>{/each}</select></label><p class="field-hint">{letteringFinishes.find(item=>item.key===(selected?.kind==='inscription'?selected.previewFinish??(selected.supplyForm==='engraved'?'paint':'metal'):''))?.hint}</p><div class="inspector-actions" role="group" aria-label="Lage auf dem Stein">{#each inscriptionPresets as [key,name]}<button class="btn small" onclick={()=>placeInscription(key)}>{name}</button>{/each}</div><label class="inspector-label">Drehung (Grad)<input inputmode="decimal" value={selected.rotationDeg} onchange={event=>edit([{type:'set_inscription_layout',elementId:selected!.id,rotationDeg:event.currentTarget.value.replace(',','.') }])}/></label><details class="supplier-details"><summary>Hersteller, Ausführung und Originaldaten</summary><p class="field-hint">Die sichtbare Entwurfsschrift ist eine lizenzierte Gestaltungsvorschau. Eine gewählte Herstellerschrift wird über die Originalreferenz bestellt und gesondert geprüft.</p><label class="inspector-label">Herstellerschrift<select use:searchableSelect={selected.fontVariantVersionId} value={selected.fontVariantVersionId} onchange={(event)=>changeFont(event.currentTarget.value)}><option value="unassigned:font">Noch nicht zugeordnet</option>{#each fonts as entry}<option value={entry.version_id??entry.id}>{entry.name} · {entry.selection_ref} · {entry.supply_form==='wording'?'Schriftzug':'Einzelbuchstaben'}</option>{/each}</select></label>{#if font&&imageUrl(font)}<figure class="font-reference"><img src={imageUrl(font)!} alt={`Originale Strassacker-Bildreferenz ${font.name} ${font.selection_ref}`} loading="lazy" referrerpolicy="no-referrer"/><figcaption>{font.name} · Auswahl {font.selection_ref}<br/>Originalbild · {font.thumbnail_material==='bronze'?'Bronze':font.thumbnail_material==='aluminium'?'Aluminium':font.thumbnail_material??'Quellmaterial'} · Bildreferenz</figcaption></figure>{/if}<p class="font-warning">Keine belegten Zeichenbreiten oder Bohrpunkte. Benötigte Glyphen und der Satz werden vom Lieferanten bestätigt.</p></details><MeasurementField snapshot={activeSnapshot!} measureId={selected.requestedHeightMeasureId} label="Gewünschte Zeichenhöhe" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><MeasurementField snapshot={activeSnapshot!} measureId={selected.requestedMaxWidthMeasureId} label="Maximale Schriftbreite" elementId={selected.id} field="requestedMaxWidthMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><MeasurementField snapshot={activeSnapshot!} measureId={selected.requestedLowercaseHeightMeasureId} label="Gewünschte Kleinbuchstabenhöhe" elementId={selected.id} field="requestedLowercaseHeightMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><MeasurementField snapshot={activeSnapshot!} measureId={selected.lineGapMeasureId} label="Zeilenabstand" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><div class="xyz-fields two"><label>Abstand von links ({units.unit})<LengthInput inputmode="decimal" roundMm value={selected.originUV.uMm} aria-describedby="inscription-distance-hint" onchange={(e)=>changeUV('uMm',e.currentTarget.value)}/></label><label>Abstand von unten ({units.unit})<LengthInput inputmode="decimal" roundMm value={selected.originUV.vMm} aria-describedby="inscription-distance-hint" onchange={(e)=>changeUV('vMm',e.currentTarget.value)}/></label></div><p class="field-hint" id="inscription-distance-hint">Von der linken Steinkante bis zum Textbezug ({selected.alignment==='center'?'Textmitte':selected.alignment==='right'?'rechter Textrand':'linker Textrand'}) und von der Unterkante bis zur Grundlinie der letzten Zeile. Auf 1 mm gerundet angezeigt.</p><label class="inspector-label">Ausrichtung<select use:searchableSelect={selected.alignment} value={selected.alignment} onchange={(event)=>edit([{type:'set_inscription_layout',elementId:selected!.id,alignment:event.currentTarget.value as any}])}><option value="left">Links</option><option value="center">Zentriert</option><option value="right">Rechts</option></select></label><label class="inspector-label">Belegte Materialausführung<select use:searchableSelect={selected.materialArticleReference??''} value={selected.materialArticleReference??''} onchange={(event)=>edit([{type:'set_inscription_layout',elementId:selected!.id,materialArticleReference:event.currentTarget.value||null}])}><option value="">Ausführung noch offen</option>{#each fontArticles as article}<option value={article.value}>{article.label}</option>{/each}</select></label><label class="inspector-label" for="inscription-material">Konkreter Materialstand</label><ReferencePicker id="inscription-material" reference="material-versions" initial={materials} value={selected.materialSpecVersionId??''} onchange={value=>edit([{type:'set_inscription_layout',elementId:selected!.id,materialSpecVersionId:value||null}])}/><label class="inspector-label">Bestätigtes Finish<select use:searchableSelect={selected.finishSpecVersionId??''} value={selected.finishSpecVersionId??''} onchange={(event)=>edit([{type:'set_inscription_layout',elementId:selected!.id,finishSpecVersionId:event.currentTarget.value||null}])}><option value="">Noch nicht festgelegt</option>{#each finishes as finish}<option value={finish.id}>{finish.name}</option>{/each}</select></label><p class="field-hint">Nutzungsrechte und Variantenverträglichkeit müssen aus den zugehörigen Herstellerunterlagen hervorgehen.</p><a class="text-button" href="/glyph-library">Originaldaten & Befestigung verwalten</a><button class="btn small" disabled={isHistoric||selected.phase==='existing'&&!canRelease} onclick={()=>glyphLayoutOpen=true}>Geprüfte Originalzeichen zuordnen</button>{#if font?.material_references}<p class="field-hint">Belegte Quellreferenzen: {Object.entries(font.material_references).map(([key,value])=>`${key}: ${Array.isArray(value)?value.join(', '):value}`).join(' · ')}</p>{/if}</div>{/if}
          {#if selected.kind==='wall'}<div class="inspector-section"><h3>Wandaufbau</h3><MeasurementField snapshot={activeSnapshot!} measureId={selected.heightMeasureId} label="Wandhöhe" elementId={selected.id} field="heightMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric}/><MeasurementField snapshot={activeSnapshot!} measureId={selected.coreThicknessMeasureId} label="Kernstärke" elementId={selected.id} field="coreThicknessMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric}/><button class="btn small" onclick={()=>addKind='opening'}>Tür / Fenster ergänzen</button><p class="field-hint">Die Lage entsteht aus Anfangs- und Endknoten. Gemeinsame Wände werden einmal geführt.</p>{#if wallTopLine(activeSnapshot!,selected.id)}<p class="field-hint">Unter der Dachschräge endet die Wand an der Schräge. Kniestock und Neigung stehen beim Raum.</p>{/if}</div>{/if}
          {#if selected.kind==='opening'}<div class="inspector-section"><OpeningEditor snapshot={activeSnapshot!} opening={selected} documents={planningDocuments} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/></div>{/if}
          {#if selected.kind==='catalog_object'}<div class="inspector-section"><h3>Darstellung</h3><label class="inspector-label">Form<select value={selected.displayShape??''} onchange={event=>edit([{type:'set_object_display',elementId:selected!.id,displayShape:(event.currentTarget.value||null) as any}])}><option value="">Aus dem Namen: {detectObjectShape(selected.label).label}</option>{#each objectShapes as item}<option value={item.key}>{item.label}</option>{/each}</select></label><label class="inspector-label">Farbe<input type="color" value={selected.displayColor??(objectShape(selected.displayShape)??detectObjectShape(selected.label)).color} onchange={event=>edit([{type:'set_object_display',elementId:selected!.id,displayColor:event.currentTarget.value}])}/></label>{#if selected.displayColor}<button class="btn small" onclick={()=>edit([{type:'set_object_display',elementId:selected!.id,displayColor:null}])}>Übliche Farbe</button>{/if}<p class="field-hint">Neutrale Form in den Außenmaßen des Produkts. Darstellung vereinfacht, kein Herstellermodell. {brandNote}</p>{#if manufacturerLink}<p class="field-hint"><a href={manufacturerLink} target="_blank" rel="noreferrer">{sourceLinkLabel(manufacturerLink)}</a></p>{/if}</div><div class="inspector-section"><h3>Produktvariante</h3><p class="field-hint">{selected.productVariantVersionId.startsWith('unassigned')?'Neutrale Form · noch kein bestellbarer Artikel':(products.find((p:any)=>(p.version_id??p.product_variant_version_id??p.id)===selected.productVariantVersionId)?.name??'Eingefrorener Herstellerartikel')}</p><p class="inspector-info">2D-Darstellung: {selected.accuracy==='verified_original'?'verifizierte Originalkontur':selected.accuracy==='verified_envelope'?'verifizierte Nennmaßhülle':'vereinfachte Hülle'}. Ein reales Produkt wird durch Variantenwahl geändert.</p><label class="inspector-label" for="catalog-version">Verfügbare Variante</label><ProductPicker id="catalog-version" initial={products} allowEmpty={false} value={selected.productVariantVersionId.startsWith('unassigned')?'':selected.productVariantVersionId} onchange={value=>replaceCatalog(value)}/><label class="inspector-label" for="catalog-original">Geprüfte Originalversion</label><ReferencePicker id="catalog-original" reference="product-model-assets" parentId={selected.productVariantVersionId.startsWith('unassigned')?'':selected.productVariantVersionId} initial={(data.related?.assets??[]).filter((a:any)=>a.product_variant_version_id===(selected?.kind==='catalog_object'?selected.productVariantVersionId:null)&&a.geometry_verified&&['mesh','outline'].includes(a.kind)&&hasAssetUsage(a,'internal_consultation')).map((a:any)=>({id:a.id,name:a.name??(a.kind==='mesh'?'Originales 3D-Modell':'Originale 2D-Kontur')}))} value={selected.assetVersionId??''} onchange={value=>{if(selected?.kind==='catalog_object')replaceCatalog(selected.productVariantVersionId,value||null);}}/><p class="field-hint">Die 2D-Hülle und ein verifiziertes 3D-Original werden getrennt ausgewiesen. Modelle werden mit belegten Einheiten und Achsen geladen; Größenänderungen erfordern eine andere Produktvariante.</p><a class="text-button" href="/product-assets">Produktdateien und Nutzungsnachweise verwalten</a><div class="inspector-actions"><button class="btn small" onclick={()=>addKind='connection'}>Anschluss</button><button class="btn small" onclick={()=>addKind='clearance'}>Freizone</button></div></div>{/if}
          {#if selected.kind==='surface'}<div class="inspector-section"><h3>Belagsfläche</h3><p class="field-hint">{{floor:'Boden',wall:'Wand',ceiling:'Decke',shower:'Dusche',inscription:'Beschriftungsfl\u00e4che'}[selected.surfaceType]} · {selected.layers.length} {selected.layers.length===1?'Schicht':'Schichten'}</p><MeasurementField snapshot={activeSnapshot!} measureId={selected.jointWidthMeasureId} label="Fugenbreite" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><label class="inspector-label">Verlegerichtung (Grad)<input value={selected.layingDirectionDeg??''} onchange={(event)=>edit([{type:'set_surface_spec',elementId:selected!.id,layingDirectionDeg:event.currentTarget.value?event.currentTarget.value.replace(',','.'):null}])}/></label></div>{/if}
          {#if selectedStone}{@const own=slabPhoto({id:selectedStone})}<div class="inspector-section slab-entry"><h3>Echte Platte</h3>{#if own}<button type="button" class="slab-thumb" aria-label="Zuschnitt aus der Platte öffnen" onclick={()=>slabMaterial=selectedStone}><img src={own.url} alt=""/></button>{/if}<p class="field-hint">{own?'3D, Fotos und Kundenlink zeigen die Aderung dieser Platte.':'Mit einem Foto der Platte zeigen 3D, Fotos und Kundenlink ihre wirkliche Aderung.'}</p><button type="button" class="btn small" disabled={!own&&(!canEdit||isHistoric)} onclick={()=>slabMaterial=selectedStone}><Icon name="camera" size={15}/>{own?'Zuschnitt festlegen':'Plattenfoto hinzufügen'}</button></div>{/if}
          {#if selected.kind==='group'}<div class="inspector-section">{#key selected.id}<GroupEditor snapshot={activeSnapshot!} group={selected} materials={stoneMaterials} evidence={data.related?.documents??[]} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric||selected.locked} onchange={edit} onselect={id=>selectedIds=[id]}/>{/key}</div>{/if}
          {#if selected.kind==='wall'||selected.kind==='surface'||selected.kind==='room'}<div class="inspector-section"><h3>{selected.kind==='room'?'Bodenbelag':selected.kind==='wall'?'Wandbelag':'Sichtbarer Belag'}</h3>{#key selected.id}<CoveringEditor snapshot={activeSnapshot!} element={selected} materials={stoneMaterials} disabled={!canEdit||isHistoric||selected.locked} onchange={edit} onselect={id=>{selectedIds=[id];}}/>{/key}</div>{/if}
          {#if selected.kind==='wall'}<details class="placement-details wall-actions"><summary>Wand versetzen, teilen & verbinden</summary><WallGeometryEditor snapshot={activeSnapshot!} wall={selected} onchange={edit} disabled={!canEdit||isHistoric}/></details>{/if}{#if ['wall','surface','room'].includes(selected.kind)}<details class="placement-details"><summary>{selected.kind==='room'?'Bodenaufbau':'Schichtaufbau'}{layerCount?` · ${layerCount} ${layerCount===1?'Schicht':'Schichten'}`:''}</summary><LayerEditor snapshot={activeSnapshot!} element={selected} materials={materials} products={products} documents={planningDocuments} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric} onchange={edit}/></details>{/if}
          {#if selected.kind==='machining'}<div class="inspector-section"><MachiningEditor snapshot={activeSnapshot!} feature={selected} assets={data.related?.assets??[]} documents={planningDocuments} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/></div>{/if}
          {#if selected.kind==='room'}<details class="placement-details"><summary>Raumgrenze · {selected.boundary.length} Wände</summary><RoomBoundaryEditor snapshot={activeSnapshot!} room={selected} onchange={edit} disabled={!canEdit||isHistoric}/></details><details class="placement-details"><summary>Zuordnung & Höhenbezug</summary><label class="inspector-label">Bestehender Raum<select use:searchableSelect={selected.roomId} value={selected.roomId} onchange={(event)=>edit([{type:'set_room_spec',elementId:selected!.id,roomId:event.currentTarget.value}])}><option value={selected.roomId}>Aktueller Bezug</option>{#each data.lookups?.rooms??[] as room}<option value={room.id}>{room.name}</option>{/each}</select></label><label class="inspector-label">Geschoss<select use:searchableSelect={selected.floorId} value={selected.floorId} onchange={(event)=>edit([{type:'set_room_spec',elementId:selected!.id,floorId:event.currentTarget.value}])}><option value={selected.floorId}>Aktueller Bezug</option>{#each data.lookups?.floors??[] as floor}<option value={floor.id}>{floor.name}</option>{/each}</select></label><MeasurementField snapshot={activeSnapshot!} measureId={selected.finishedFloorLevelMeasureId} label="Oberkante Fertigfußboden" elementId={selected.id} field="finishedFloorLevelMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric}/></details>{/if}
          {#if selected.kind==='technical_note'}<div class="inspector-section"><h3>Ausführungshinweis</h3><label class="inspector-label">Wörtlicher Hinweis<textarea rows="5" value={selected.text} onchange={(event)=>{if(selected?.kind==='technical_note')edit([{type:'set_technical_note',elementId:selected.id,text:event.currentTarget.value,category:selected.category,ruleVersionId:selected.ruleVersionId}]);}}></textarea></label><label class="inspector-label">Prüfart<select use:searchableSelect={selected.category} value={selected.category} onchange={(event)=>{if(selected?.kind==='technical_note')edit([{type:'set_technical_note',elementId:selected.id,text:selected.text,category:event.currentTarget.value as any,ruleVersionId:selected.ruleVersionId}]);}}><option value="information">Information</option><option value="approval_required">Fachfreigabe erforderlich</option><option value="installation">Montagehinweis</option><option value="source">Quelle</option></select></label></div>{/if}
          {#if selected.kind==='grave_border'||selected.kind==='slope'||selected.kind==='connection'||selected.kind==='clearance'}<div class="inspector-section"><h3>Fachmaße</h3>{#each (selected.kind==='grave_border'?[['widthMeasureId','Randbreite'],['heightMeasureId','Randhöhe']]:selected.kind==='slope'?[['riseMeasureId','Höhenunterschied'],['runMeasureId','Lauflänge']]:selected.kind==='connection'?[['diameterMeasureId','Anschlussdurchmesser']]:[['heightMeasureId','Freizuhaltende Höhe']]) as [field,label]}<MeasurementField snapshot={activeSnapshot!} measureId={(selected as any)[field]} {label} elementId={selected.id} {field} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric}/>{/each}{#if selected.kind==='connection'}<label class="inspector-label">Anschlussart<select use:searchableSelect={selected.connectionType} value={selected.connectionType} onchange={(event)=>{if(selected?.kind==='connection')edit([{type:'set_connection_spec',elementId:selected.id,connectionType:event.currentTarget.value as any,specificationVersionId:selected.specificationVersionId,hostElementId:selected.hostElementId}]);}}><option value="water">Wasser</option><option value="waste">Abfluss</option><option value="electric">Elektro</option><option value="fastening">Befestigung</option><option value="joint">Fuge</option><option value="other">Andere</option></select></label>{/if}</div>{/if}
          {#if !['group','node','dimension','plan_reference','machining','inscription'].includes(selected.kind)}<TechnicalReferencesEditor snapshot={activeSnapshot!} element={selected} documents={planningDocuments} materials={materials} finishes={finishes} rules={data.related?.rules??[]} actorId={data.user?.id??''} canConfirm={canRelease} onchange={edit}/>{/if}
          {#if selected.kind==='stone_piece'||selected.kind==='surface'||selected.kind==='machining'&&selected.machiningType!=='miter'||selected.kind==='clearance'||selected.kind==='grave_border'}<details class="placement-details geometry-details"><summary>Form & Ausschnitte bearbeiten</summary>{#key selected.id}<ContourEditor snapshot={activeSnapshot!} documents={planningDocuments} planningProjectId={snapshot!.planningProjectId} canReview={canRelease} elementId={selected.id} contour={selected.kind==='stone_piece'?selected.finishedContour:selected.contour} onchange={edit}/>{/key}</details>{/if}
          <details class="placement-details element-metadata"><summary>Bezeichnung & Planungsphase</summary>{#if selected.kind!=='inscription'}<label class="inspector-label">Planungsphase<select use:searchableSelect={selected.phase} value={selected.phase} onchange={event=>edit([{type:'set_element_phase',elementId:selected!.id,phase:event.currentTarget.value as DesignElement['phase']}])}><option value="planned">Geplant</option><option value="existing">Bestand</option><option value="demolition">Rückbau</option></select></label>{/if}<label class="inspector-label">Bezeichnung<input value={selected.label} onchange={(event)=>edit([{type:'rename_element',elementId:selected!.id,label:event.currentTarget.value}])}/></label>
          </details>{#if 'transform'in selected||'point'in selected}<details class="placement-details"><summary>Position & Ausrichtung</summary>
          {#if 'transform'in selected||'point'in selected}{@const position='transform'in selected?selected.transform.position:'point'in selected?selected.point:null}{#if position}<div class="inspector-section"><h3>Position</h3><div class="xyz-fields">{#each [['xMm','X'],['yMm','Y'],['zMm','Z']] as [axis,name]}<label>{name} ({units.unit})<LengthInput inputmode="decimal" value={position[axis as keyof Point3]} onchange={(event)=>changePosition(axis as keyof Point3,event.currentTarget.value)}/></label>{/each}</div><p class="field-hint">Lokaler Bezug: {activeSnapshot!.elements.find(e=>e.id===selected!.parentId)?.label??activeSnapshot!.frames.find(f=>f.id===selected!.parentId)?.datumLabel??'Planursprung'} · {units.unit}</p></div>{/if}{/if}
          {#if 'transform'in selected}<label class="inspector-label">Drehung um Z (Grad)<input inputmode="decimal" value={selected.transform.rotationDeg.z} onchange={(event)=>{const n=event.currentTarget.value.replace(',','.');if(/^-?\d+(?:\.\d+)?$/.test(n)&&selected&&'transform'in selected)edit([{type:'rotate_element',elementId:selected.id,rotationDeg:{...selected.transform.rotationDeg,z:n}}]);}}/></label>{/if}
          </details>{/if}
          <details class="placement-details"><summary>Gruppe zuordnen</summary><label class="inspector-label">Gruppe<select use:searchableSelect={selected.parentId??''} value={selected.parentId??''} onchange={(event)=>edit([{type:'reparent_element',elementId:selected!.id,parentId:event.currentTarget.value||null}])}><option value={snapshot.frames[0].id}>Planwurzel</option>{#each snapshot.elements.filter(e=>e.kind==='group'&&e.id!==selected!.id) as g}<option value={g.id}>{g.label}</option>{/each}</select></label>
        </details></fieldset><div class="inspector-footer"><button class="btn small" onclick={duplicate} disabled={!canEdit||isHistoric}>Duplizieren</button><button class="btn small" onclick={()=>edit(selectedIds.map(elementId=>({type:'set_element_lock',elementId,locked:!allSelectionLocked})))} disabled={!canEdit||isHistoric||(allSelectionLocked&&selectedElements.some(e=>e.kind==='inscription'&&e.phase==='existing'))}>{selectedIds.length>1?(allSelectionLocked?'Alle entsperren':'Alle sperren'):(selected.locked?'Entsperren':'Sperren')}</button><button class="delete-element" onclick={removeSelection} disabled={!canEdit||isHistoric||selected.locked}><Icon name="trash" size={15}/>Entfernen</button></div></div>
        {/key}{:else}<div class="inspector-empty"><Icon name="pen" size={28}/><h3>Im Detail gestalten.</h3><p>Wählen Sie ein Element im Plan oder in der Liste. Hier bearbeiten Sie Maße, Material und Ausführung.</p><p class="small">Statt zu ziehen, können Sie jedes Maß auch als Zahl eingeben.</p></div>{/if}
      {:else if tab==='text'}<div class="inspector-body secondary-inspector">{#if activeSnapshot!.elements.some(e=>e.kind==='inscription')}<section class="literal-preview"><header><div><h2>Namen. Daten. Jedes Zeichen.</h2></div><span>Leseschrift zur Prüfung · keine Herstellerkontur</span></header><div class="literal-groups">{#each activeSnapshot!.elements.filter(e=>e.kind==='inscription') as inscription,index}{#if inscription.kind==='inscription'}<article class:selected={selectedIds.includes(inscription.id)}><button aria-label={`${inscription.label} im Plan auswählen`} onclick={()=>{selectedIds=[inscription.id];openInspector('properties');}}><span>{index+1}</span>{inscription.label}{#if inscription.locked}<Icon name="lock" size={13}/>{/if}</button><p>{inscription.exactText}</p><small>Höhe {measureValue(activeSnapshot!,inscription.requestedHeightMeasureId)??'offen'} mm · Max. Breite {measureValue(activeSnapshot!,inscription.requestedMaxWidthMeasureId)??'offen'} mm</small></article>{/if}{/each}</div></section>{:else}<div class="inspector-empty"><Icon name="pen" size={26}/><h3>Noch keine Inschrift</h3><p>Legen Sie eine Inschrift an. Hier lesen Sie anschließend alle Namen, Daten und Sonderzeichen im Wortlaut.</p><button class="btn" onclick={()=>addKind='inscription'} disabled={!canEdit||isHistoric}>Inschrift hinzufügen</button></div>{/if}</div>
      {:else if tab==='bom'}<div class="inspector-body secondary-inspector"><WorkshopPanel snapshot={activeSnapshot!} materials={stoneMaterials} busy={saving||exporting} onselect={id=>{selectedIds=[id];openInspector('properties');}} onexport={kind=>void exportPlan(kind)}/>{#if bom}<section class="bom-panel"><header><div><h2>Stück- und Bearbeitungsliste</h2></div><button class="btn small" onclick={()=>exportPlan('bom')}><Icon name="download" size={15}/>Exportieren</button></header><div class="bom-scroll"><table><thead><tr><th>Bauteil</th><th>Ausführung</th><th>Menge</th><th>Nettofläche</th><th>Stärke</th><th>Kante</th></tr></thead><tbody>{#each bom.lines as line}<tr><td><button onclick={()=>{selectedIds=[line.elementId];openInspector('properties');}}>{line.label}</button></td><td>{line.category}{#if activeSnapshot!.elements.some(element=>element.id===line.elementId&&element.kind==='room')} · Wandachsen{/if}</td><td>{line.quantity} {line.unit}</td><td>{line.netAreaM2===null?'—':`${line.netAreaM2} m²`}</td><td>{line.thicknessMm===null?'Offen':`${line.thicknessMm} mm`}</td><td>{line.edgeLengthM===null?'—':`${line.edgeLengthM} m`}</td></tr>{/each}</tbody></table></div><footer>{#if snapshot.kind==='room_plan'}Raumflächen und Bodenschichten beziehen sich auf die Wandachsen. Für Belagsmengen eine eigene Belagsfläche mit bestätigten Innenmaßen anlegen. {/if}Kein pauschaler Verschnitt oder Gewicht ohne bestätigte Regel. {bom.totals.unresolvedVolumeCount} Bauteile mit ungeklärtem Volumen.</footer></section>{/if}</div>
      {:else if tab==='images'}<div id="studio-presentations" class="inspector-body presentation-inspector"><section><h3>Kunden zeigen</h3><p class="field-hint">Ein Link öffnet diese Planung in 3D, nur zum Ansehen und ohne Anmeldung.</p><button class="btn small primary" onclick={()=>shareOpen=true}><Icon name="link" size={15}/>Link erstellen</button></section>
        {#if canQuote}<section><h3>Angebot</h3><p class="field-hint">Steine, Beläge, Inschriften und Produkte dieses Plans werden zu bearbeitbaren Positionen.</p><button class="btn small" onclick={()=>void startQuote()} disabled={saving||!!conflict}><Icon name="file" size={15}/>Angebot erstellen</button></section>{/if}
        <section><h3>Bilder</h3>{#if planImages.length}<div class="plan-images">{#each planImages as image}<a href={`/api/v1/documents/${image.id}/download?inline=1`} target="_blank" rel="noreferrer"><img src={`/api/v1/documents/${image.id}/download?inline=1`} alt={image.name} loading="lazy"/></a>{/each}</div>{/if}{#if waitingImages}<p class="field-hint" role="status">{waitingImages===1?'Ein Bild wird':waitingImages+' Bilder werden'} noch geprüft.</p>{/if}<p class="field-hint">Fotos aus der 3D-Ansicht zeigen genau diesen Planstand. Eine KI-Ausarbeitung ist freier und kostet je Bild.</p><button class="btn small" onclick={()=>{void setView('3d');if(compactWorkbench)rightPanel=false;notice='In der 3D-Ansicht den Blick wählen und „Foto erstellen“ antippen.';}}><Icon name="camera" size={15}/>Foto aus 3D</button><button class="btn small" onclick={()=>openVisualization()} disabled={!canEdit||isHistoric}>Fotorealistisches Bild erstellen</button><button class="btn small" onclick={()=>openVisualization('photo')} disabled={!canEdit||isHistoric}><Icon name="image" size={15}/>Foto bearbeiten</button><details class="presentation-advanced"><summary>Bestandsinschrift schützen</summary><p class="field-hint">Für die verbindliche Kundenfassung bestehende Schrift über geprüfte Originalpixel erhalten.</p><button class="btn small" onclick={openComposite} disabled={!canEdit||isHistoric}>Konzeptbild mit geschütztem Bestand</button></details></section>
        <section><h3>Planungsunterlagen</h3><p class="field-hint">PDF aus dem gespeicherten Stand mit Ansichten, Maßen, Material und der Inschrift in der gewählten Schrift.</p><fieldset class="pdf-audience"><legend>Fassung</legend><label><input type="radio" name="studio-pdf-audience" value="customer" bind:group={pdfAudience}/><span>Kundenansicht<small>„Entwurf zur Abstimmung“ ohne interne Prüfliste und Stückliste</small></span></label><label><input type="radio" name="studio-pdf-audience" value="internal" bind:group={pdfAudience}/><span>Intern<small>Mit Stückliste, Inschriftenspezifikation und Prüfstand</small></span></label></fieldset>{#if pdfAudience==='internal'&&activeSnapshot?.elements.some(e=>e.kind==='wall')}<label class="compact-check"><input type="checkbox" bind:checked={pdfAxes}/><span>Achsmaße mitdrucken<small>Zusätzlich zu den Innenmaßen, von Wandmitte zu Wandmitte</small></span></label>{/if}<button class="btn small primary" onclick={()=>exportPlan('pdf',pdfAudience)} disabled={saving||exporting||!!conflict}><Icon name="download" size={15}/>{pdfAudience==='customer'?'Kunden-PDF herunterladen':'Internes PDF herunterladen'}</button></section>
        <section><h3>Dateien für Werkstatt und CAD</h3><ul class="file-list">{#each [['cutlist','Werkliste','Maße, Kanten, Gewichte für Excel (CSV)'],['dxf','Bauteile 1:1','Umrisse und Ausschnitte in mm für Säge und CAD (DXF)'],['svg','Ansicht als Vektor','Aktuelle Ansicht zum Weiterzeichnen (SVG)'],['bom','Stückliste exportieren','Vollständige Daten für andere Programme (JSON)']] as [kind,name,hint]}<li><button type="button" onclick={()=>exportPlan(kind)} disabled={saving||exporting||!!conflict}><Icon name="download" size={16}/><span><strong>{name}</strong><small>{hint}</small></span></button></li>{/each}<li><button type="button" onclick={()=>{void setView('3d');if(compactWorkbench)rightPanel=false;notice='Unter der 3D-Ansicht „3D-Datei“ öffnen und das Format wählen.';}}><Icon name="box" size={16}/><span><strong>3D-Modell</strong><small>GLB, USDZ für iPhone, OBJ und STL</small></span></button></li></ul></section>
        <details class="presentation-advanced"><summary>Ansichten vom Renderdienst</summary><p class="field-hint">Benötigt einen eingerichteten Renderdienst. Die Modelldarstellung gibt die gespeicherte Geometrie wieder.</p><label class="inspector-label">Auflösung<select use:searchableSelect={renderProfile} bind:value={renderProfile}><option value="preview">Kundenansicht · 1440 × 1080</option><option value="final">Finale Ansicht · 3840 × 2880</option></select></label><button class="btn small" onclick={requestRender} disabled={isHistoric||renderRequestBusy}>{renderRequestBusy?'Wird angefordert …':'Renderauftrag anfordern'}</button><button class="btn small" onclick={refreshRenderStatus} disabled={renderStatusBusy}>{renderStatusBusy?'Wird aktualisiert …':'Renderstatus aktualisieren'}</button>{#each renderJobs as job}<div class="render-record"><strong>{job.profile==='concept'?'Geschütztes Konzeptbild':job.profile==='final'?'Finale Ansicht':'Kundenansicht'}</strong><span>{job.status==='completed'?'Fertig':job.status==='running'?'Wird berechnet':job.status==='pending'?'Wartet':job.status==='unavailable'?'Dienst fehlt':job.status==='failed'?'Prüfung erforderlich':job.status}</span><small>{job.revision_id===baseRevisionId?'Aktueller Planstand':'Früherer Planstand'}</small>{#if job.last_error}<p>{job.last_error}</p>{/if}</div>{/each}{#each renderArtifacts as artifact}<a data-sveltekit-reload class="render-record" href={`/api/v1/documents/${artifact.document_id}/download${artifact.document_version_id?'?version='+artifact.document_version_id:''}`} target="_blank" rel="noreferrer"><strong>Gespeicherte Ansicht · {artifact.width_px} × {artifact.height_px} px</strong><small>{artifact.revision_id===baseRevisionId?'Aktueller Planstand':'Früherer Planstand'} · {artifact.kind==='protected_composite'?'Konzept · Originalpixel geschützt':artifact.accuracy==='verified_geometry'?'Geprüfte Plangeometrie':'Modelldarstellung'}</small></a>{/each}</details></div>{:else if tab==='checks'}<div class="inspector-body"><h2>Prüfstand</h2><p class="field-hint">{checkSummary} Der Entwurf bleibt bearbeitbar.</p>{#if confirmIds.length&&canRelease&&canEdit&&!isHistoric}<div class="bulk-confirm">{#if bulkConfirmOpen}<p>{confirmIds.length} bekannte Wunschmaße als fachlich bestätigt markieren? Die Bestätigung wird mit Ihrem Namen auf dem Server an diesen Planstand gebunden.</p><div class="inspector-actions"><button class="btn small primary" onclick={confirmAllMeasures} disabled={saving||!!conflict}><Icon name="check" size={15}/>Jetzt bestätigen</button><button class="btn small" onclick={()=>bulkConfirmOpen=false}>Abbrechen</button></div>{:else}<button class="btn small" onclick={()=>bulkConfirmOpen=true} disabled={saving||!!conflict}><Icon name="check" size={15}/>Alle Wunschmaße als bestätigt markieren ({confirmIds.length})</button>{/if}</div>{/if}{#each checkGroups as group (group.key)}<section class="check-group" aria-label={`${group.label}: ${gateLabels[group.gate]}`}><header><h3>{group.label}</h3><span class="gate-chip" data-gate={group.gate}>{gateLabels[group.gate]}</span></header>{#each group.items as item,index (index)}<div class="check-item" class:neutral={item.gate==='note'}><Icon name={item.gate==='note'?'help':'alert'} size={15}/><div><p>{item.text}</p>{#if item.elementId}<button class="text-button" onclick={()=>repairIssue(item.raw,{elementId:item.elementId,measureId:item.measureId})}>{item.measureId?`${item.fieldLabel??'Maß'} bearbeiten`:'Bauteil öffnen'}</button>{/if}</div></div>{/each}</section>{:else}<p class="field-hint">Keine offenen Punkte.</p>{/each}<div class="inspector-section"><h3>Freigaben sind getrennt</h3><p class="field-hint">Kundenbestätigung von Text oder Gestaltung ersetzt keine technische Fachprüfung oder Genehmigung.</p><button class="btn small" onclick={()=>approvalOpen=!approvalOpen} disabled={isHistoric}>Zustimmung dokumentieren</button>{#if approvalOpen}<form class="approval-form" onsubmit={approve}><label class="inspector-label">Art<select use:searchableSelect={approvalKind} bind:value={approvalKind}><option value="design">Gestaltung</option><option value="inscription">Wörtliche Inschrift</option><option value="technical">Technische Prüfung</option></select></label><label class="inspector-label">Konkrete Erklärung<textarea bind:value={statement} required rows="4" placeholder="Prüfumfang und Nachweis für genau diese Revision"></textarea></label><button class="btn small primary" type="submit">An diese Revision binden</button></form>{/if}</div><div class="inspector-section"><button class="btn small" onclick={()=>releaseOpen=!releaseOpen} disabled={!canRelease||releaseValidation.blocking.length>0||isHistoric}>Fertigungsfreigabe vorbereiten</button>{#if releaseOpen}<form onsubmit={release}><label class="inspector-label">Fachlicher Freigabegrund<textarea bind:value={releaseReason} required rows="3"></textarea></label><p class="font-warning">Fertigung erst mit vollständig geprüftem Paket. Diese Aktion ist verbindlich und wird serverseitig autorisiert.</p><button class="btn small primary" type="submit">Diese Revision zur Fertigung freigeben</button></form>{/if}</div><div class="inspector-section"><ReleasePackages packages={data.related?.release_packages??[]} revisionId={baseRevisionId}/><button class="btn small" onclick={()=>openInspector('images')}><Icon name="image" size={15}/>Bilder & Exporte öffnen</button></div></div>
      {:else if tab==='compare'}{@const other=comparison()}<div class="inspector-body"><h2>Variantenvergleich</h2><label class="inspector-label">Vergleichsstand<select use:searchableSelect={compareId} bind:value={compareId}><option value="">Variante auswählen</option>{#each variants.filter((v:any)=>v.id!==snapshot!.variantId) as v}<option value={v.id}>{v.name}</option>{/each}</select></label>{#if other&&bom}<table class="compare-table"><thead><tr><th>Merkmal</th><th>Aktuell</th><th>Vergleich</th></tr></thead><tbody><tr><td>Bauteile</td><td>{bom.totals.pieces}</td><td>{other.totals.pieces}</td></tr><tr><td>Netto Stein (m²)</td><td>{bom.totals.stoneNetAreaM2}</td><td>{other.totals.stoneNetAreaM2}</td></tr><tr><td>Bearb. Kante (m)</td><td>{bom.totals.treatedEdgeLengthM}</td><td>{other.totals.treatedEdgeLengthM}</td></tr><tr><td>Produktpositionen</td><td>{bom.lines.filter(l=>l.category==='Katalogartikel').length}</td><td>{other.lines.filter(l=>l.category==='Katalogartikel').length}</td></tr><tr><td>Prüfpunkte</td><td>{bom.validation.warnings.length}</td><td>{other.validation.warnings.length}</td></tr></tbody></table>{#if comparedSnapshot}<ComparisonDetails current={activeSnapshot!} other={comparedSnapshot} currentName={historical?.name??sourceRevision?.name??variant?.name??'Aktueller Stand'} otherName={variants.find((v:any)=>v.id===compareId)?.name??'Vergleichsstand'} approvals={data.related?.approvals??[]} library={[...products,...materials,...fonts,...finishes]} onselect={id=>{selectedIds=[id];tab='properties';}}/>{/if}<p class="field-hint">Kosten entstehen aus freigegebenen Preisständen der Kalkulation. Für fehlende Preise wird keine Summe erfunden.</p>{:else}<p class="field-hint">Wählen Sie eine weitere Variante mit geladenem Revisionsstand.</p>{/if}</div>
      {:else}<div class="inspector-body"><h2>Varianten & Revisionen</h2><label class="inspector-label">Neue Variante<input bind:value={variantName} placeholder="Zum Beispiel Heller Naturstein"/></label><button class="btn small primary" onclick={()=>createVariant(historicalId||baseRevisionId)} disabled={!canEdit}>Aus diesem Stand anlegen</button><form class="inspector-section" onsubmit={nameRevision}><h3>Aktuellen Stand benennen</h3><label class="inspector-label">Revisionsbezeichnung<input bind:value={revisionName} maxlength="150" required placeholder="Zum Beispiel Abstimmung vom 17. Oktober" disabled={!canEdit||isHistoric||saving}/></label><button class="btn small" type="submit" disabled={!canEdit||isHistoric||saving||!revisionName.trim()}>Als benannte Revision speichern</button><p class="field-hint">Speichert einen neuen unveränderlichen Planstand. Freigaben bleiben an der jeweils geprüften ursprünglichen Revision.</p></form><div class="inspector-section"><h3>Gespeicherte Revisionen</h3>{#each revisions.filter((r:any)=>r.variant_id===snapshot!.variantId) as revision}<button class="revision-row" class:active={(historicalId||baseRevisionId)===revision.id} onclick={()=>historicalId=revision.id===baseRevisionId?'':revision.id}><strong>{revision.name??revision.label??`Revision ${revision.revision_number??revision.version??revision.id.slice(0,8)}`}</strong><small>{revision.created_at?new Date(revision.created_at).toLocaleString('de-DE'):'Unveränderlicher Planstand'}</small></button>{/each}</div></div>{/if}
    </div></WorkbenchPanel>{/if}
  </div>
  <footer class="workbench-status"><span>{#if selected}{#if selected.locked}<Icon name="lock" size={13}/>{/if}Ausgewählt: <strong>{selectedIds.length>1?selectedIds.length+' Elemente':selected.label}</strong>{:else}{view==='3d'?'Ziehen dreht das Modell. Anklicken wählt ein Bauteil.':mode==='pan'?'Ziehen bewegt die Ansicht.':'Anklicken zum Auswählen · Ziehen zum Verschieben'}{#if !selected&&mode==='pan'&&view!=='3d'}<span class="keyboard-only"> Mit V wieder bearbeiten.</span>{/if}{/if}</span><span class="keyboard-hint">{isHistoric?'Historischer Stand · ':''}Pfeiltasten: 1 mm · Umschalt: 10 mm · Strg/⌘ S: speichern</span></footer>

  {#if addKind==='bath_set'}<BathDialog snapshot={activeSnapshot!} selectedId={selectedIds[0]??null} onclose={()=>addKind=''} onadd={(ops,id)=>{applyBatch(ops,id);addKind='';}}/>{:else if addKind==='assembly'}<AssemblyDialog snapshot={activeSnapshot!} materials={stoneMaterials} selectedId={selectedIds[0]??null} onclose={()=>{addKind='';addPurpose=null;}} onadd={(ops,id)=>{applyBatch(ops,id);addKind='';addPurpose=null;}}/>{:else if addKind}<AddElementDialog initialPurpose={addPurpose??selectedPreset.purpose} initialPhase={selectedPreset.id==='memorial_existing'&&addKind==='stone_piece'&&!snapshot.elements.some(e=>e.kind==='stone_piece'&&e.phase!=='demolition')?'existing':'planned'} kind={addKind} {snapshot} {data} selectedId={selectedIds[0]??null} onprerequisite={(kind,done)=>{prerequisiteKind=kind;prerequisiteDone=done;}} onclose={()=>{addKind='';addPurpose=null;prerequisiteKind='';}} onadd={(ops,id)=>{applyBatch(ops,id);addKind='';addPurpose=null;}}/>{/if}
  {#if prerequisiteKind}<AddElementDialog kind={prerequisiteKind} {snapshot} {data} selectedId={null} onclose={()=>prerequisiteKind=''} onadd={(ops,id)=>{applyBatch(ops,id);prerequisiteDone(id);prerequisiteKind='';}}/>{/if}
{/if}

{#if glyphLayoutOpen&&selected?.kind==='inscription'&&activeSnapshot}<GlyphLayoutDialog inscription={selected} snapshot={activeSnapshot} glyphs={data.related?.glyphs??[]} evidence={data.related?.documents??[]} onsubmit={edit} onclose={()=>glyphLayoutOpen=false}/>{/if}
{#if sourcePlanOpen&&activeSnapshot}<SourcePlanDialog initialSourceVersion={librarySourceVersion} snapshot={activeSnapshot} documents={planningDocuments} referenceId={sourceReferenceId} disabled={!canEdit||isHistoric} onapply={(ops,id)=>{try{applyBatch(ops,id);}catch(problem){error=(problem as Error).message;throw problem;}}} onclose={()=>sourcePlanOpen=false}/>{/if}
{#if constraintOpen&&activeSnapshot}<ConstraintDialog snapshot={activeSnapshot} selectedId={selectedIds[0]??''} rules={data.related?.rules??[]} disabled={!canEdit||isHistoric} onapply={ops=>applyBatch(ops)} onclose={()=>constraintOpen=false}/>{/if}
{#if slabMaterial&&activeSnapshot}<SlabDialog snapshot={activeSnapshot} materialId={slabMaterial} materialName={stoneMaterials?.find((m:any)=>m.id===slabMaterial)?.name??'Naturstein'} images={data.related?.plan_images??[]} disabled={!canEdit||isHistoric} onchange={edit} onrefresh={async()=>{await invalidateAll().catch(()=>{});}} onclose={()=>slabMaterial=''}/>{/if}
{#if assignOpen&&data.detail}<AssignDialog project={data.detail} orders={data.lookups?.orders??[]} {canViewCustomers} {canViewOrders} onsaved={async()=>{assignOpen=false;await invalidateAll();notice='Name und Zuordnung gespeichert.';}} onclose={()=>assignOpen=false}/>{/if}
{#if shareOpen&&snapshot}<ShareDialog shares={data.related?.shares??[]} images={data.related?.plan_images??[]} {canShare} variantName={data.detail?.name??data.detail?.title??'Planung'} revisionLabel={isHistoric?'der geöffnete frühere Stand':'der aktuelle Stand'} pending={!!pending.length&&!isHistoric} oncreate={createShare} onrevoke={revokeShare} onclose={()=>shareOpen=false}/>{/if}
{#if manufacturerOpen}<ManufacturerPicker studio={snapshot?.kind??'both'} canImportContour={!!selected&&['stone_piece','surface','clearance','grave_border'].includes(selected.kind)&&!selected.locked&&canEdit&&!isHistoric} canManageAssets={data.context?.permissions?.some(permission=>['*','manufacturer_assets','manufacturer_assets.*'].includes(permission))??false} canSaveCatalog={data.context?.permissions?.some(permission=>['*','catalog','catalog.*'].includes(permission))??false} onchoose={useManufacturer} onclose={()=>manufacturerOpen=false}/>{/if}
{#if libraryOutlineOpen&&activeSnapshot}<OutlineImportDialog documents={planningDocuments} planningProjectId={activeSnapshot.planningProjectId} initialSourceVersion={librarySourceVersion} initialUnit={librarySourceUnit} onapply={contour=>{applyBatch([{type:'set_contour',elementId:libraryTargetId,contour}]);}} onclose={()=>libraryOutlineOpen=false}/>{/if}
{#if pdfReview}<PlanningPdfReview variantId={pdfReview.variantId} revisionId={pdfReview.revisionId} onclose={closePdfReview}/>{/if}
{#if visualizationOpen}<VisualizationDialog {data} revisionId={baseRevisionId} intent={visualizationMode} initialPrompt={visualizationPrompt} initialSources={visualizationSources} designKind={snapshot?.kind??'memorial'} jobs={data.related?.ai_visualizations??[]} onclose={()=>visualizationOpen=false}/>{/if}
{#if compositeOpen}<CompositeDialog revisionId={baseRevisionId} jobs={renderJobs} documents={planningDocuments} onclose={()=>compositeOpen=false}/>{/if}
<dialog class="studio-leave-dialog" bind:this={leaveDialog!} aria-labelledby="studio-leave-title" aria-describedby="studio-leave-description" oncancel={(event)=>{event.preventDefault();continueEditing();}} onclose={()=>{if(leaveOpen&&!navigationBusy)continueEditing();}}>
  <h2 id="studio-leave-title">Änderungen noch nicht gespeichert</h2>
  <p id="studio-leave-description">{saving?'Der aktuelle Speichervorgang läuft noch. Bitte warten Sie, bevor Sie die Planung verlassen.':hasUnsentChanges?'Die letzten Änderungen sind noch nicht auf dem Server gespeichert. Möchten Sie zuerst speichern oder hier weiterarbeiten?':'Alle Änderungen sind inzwischen gespeichert. Sie können jetzt zur nächsten Seite wechseln.'}</p>
  {#if hasUnsentChanges&&!saving}<p class="leave-backup">{localAvailable?'Ohne Speichern wechseln: Die ungesendeten Änderungen bleiben als Wiederherstellung in dieser Browser-Sitzung. Sie sind für andere Personen noch nicht verfügbar.':'Dieser Browser erlaubt keine Sitzungssicherung. Ohne Speichern gehen die ungesendeten Änderungen beim Verlassen verloren.'}</p>{/if}
  {#if navigationError}<p class="leave-error" role="alert">{describeStudioIssue(activeSnapshot,navigationError).message}</p>{:else if conflict}<p class="leave-error" role="alert">Ein Versionskonflikt verhindert das Speichern. Bearbeiten Sie den Konflikt oder erhalten Sie den lokalen Entwurf als getrennte Variante.</p>{/if}
  <div class="leave-actions"><button type="button" class="btn" disabled={navigationBusy} onclick={continueEditing}>Weiter bearbeiten</button><button type="button" class="btn" disabled={navigationBusy||saving} onclick={()=>continueNavigation(false)}>Ohne Speichern wechseln</button><button type="button" class="btn primary" disabled={navigationBusy||saving||!!conflict} onclick={()=>continueNavigation(true)}>{navigationBusy?'Wird gespeichert …':'Speichern und wechseln'}</button></div>
</dialog>
</div>
<style>
/* Frame: one header, one tool row, the drawing, one status line. The drawing gets the rest. */
.studio-root { container-type:inline-size; min-width:0; color:var(--ink); --studio-ink:var(--ink); --studio-green:var(--forest); --studio-muted:var(--muted); --studio-border:var(--line) }
.studio-root.workbench { display:flex; flex-direction:column; box-sizing:border-box; height:var(--workbench-height,calc(100dvh - 60px)); min-height:320px; overflow:hidden; overflow:clip; background:var(--paper) }
.studio-root.workbench.is-fullscreen, .studio-root.workbench:fullscreen { position:fixed; inset:0; z-index:180; width:100%; height:100dvh; min-height:0; max-height:100dvh; max-width:none; margin:0; padding:0; overscroll-behavior:contain }
.studio-heading { flex:none; min-width:0; border-bottom:1px solid var(--line); background:var(--paper) }
.studio-title-row { display:flex; flex-wrap:wrap; align-items:center; gap:0 6px; min-width:0; padding:5px 14px 5px 8px }
.studio-back { display:grid; place-items:center; flex:none; width:38px; height:42px; border-radius:var(--radius-control); color:var(--muted) }
.studio-back:hover { background:var(--wash); color:var(--ink) }
.studio-project-title { flex:1 1 150px; min-width:0 }
.studio-project-title h1 { margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:16px; font-weight:650; line-height:1.35; letter-spacing:0 }
/* The version moves to a hidden second line where it would be cut off. */
.studio-project-title p { display:flex; flex-wrap:wrap; align-items:center; gap:0 9px; min-width:0; height:20px; margin:0; overflow:hidden; color:var(--muted); font-size:14px; line-height:1.4; white-space:nowrap }
.save-chip { display:inline-flex; align-items:center; gap:6px; flex:none; color:var(--muted) }
.save-chip[data-state=conflict], .save-chip[data-state=failed] { color:var(--danger); font-weight:600 }
.save-chip button { display:inline-flex; align-items:center; gap:5px; min-height:24px; padding:0; border:0; background:transparent; color:inherit; font:inherit; text-decoration:underline; text-underline-offset:2px; cursor:pointer }
.save-chip .chip-short { display:none }
.sync-dot { flex:none; width:8px; height:8px; border-radius:50%; background:var(--success) }
.sync-dot.unsaved { background:var(--warning) }
.sync-dot.has-conflict { background:var(--danger) }
.compact-variant-name { min-width:0; overflow:hidden; text-overflow:ellipsis }
.revision-chip { flex:none; font-variant-numeric:tabular-nums }
.heading-actions { display:flex; flex:none; align-items:center; gap:6px }
.heading-actions .btn { min-height:40px; padding:7px 12px; font-size:14px; white-space:nowrap }
.heading-actions .fullscreen-button { padding-inline:11px }
@container (max-width:1330px) { .heading-actions .share-plan { padding-inline:11px } .heading-actions .share-plan span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap } }
.heading-actions .fullscreen-button:not([aria-pressed=true]) span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
.header-history { display:flex }
.header-history button { display:grid; place-items:center; width:36px; height:40px; padding:0; border:0; border-radius:var(--radius-control); background:transparent; color:var(--ink); cursor:pointer }
.header-history button:hover:not(:disabled) { background:var(--wash) }
.header-history button:disabled { opacity:.35; cursor:default }
/* Steps sit in the header when it is wide enough, otherwise on their own row below. */
.studio-title-row > :global(.planning-flow) { order:3; flex:1 0 100% }
/* The title gives way first, so the header stays one line; only an AI reply opens a second one. */
@container (min-width:1090px) { .studio-project-title { flex-basis:0 } .studio-title-row > :global(.planning-flow) { order:0; flex:none } }
@container (min-width:1090px) and (max-width:1330px) { .heading-actions .save-plan>:global(svg), .heading-actions #studio-project-actions>:global(svg:first-child) { display:none } }

.variant-bar { display:flex; flex:none; align-items:center; gap:16px; min-height:40px; padding:0 16px; overflow:auto; border-bottom:1px solid var(--line); background:var(--input-surface,var(--paper)) }
.variant-bar>.text-button { flex:none; white-space:nowrap }
.variant-tabs { display:flex; flex:none; align-self:stretch; gap:18px; white-space:nowrap }
.variant-tabs a { display:flex; flex:none; align-items:center; gap:7px; min-height:40px; border-bottom:2px solid transparent; color:var(--muted); font-size:14px; font-weight:500; text-decoration:none }
.variant-tabs a.active { border-bottom-color:var(--forest); color:var(--forest) }
.variant-tabs small { color:var(--muted); font-size:14px; font-weight:400 }
.variant-divider { flex:none; width:1px; height:17px; background:var(--line) }

.studio-workspace { position:relative; display:grid; flex:1; grid-template-columns:248px minmax(0,1fr) 324px; min-width:0; min-height:0; overflow:hidden; overflow:clip }
.studio-workspace.left-hidden { grid-template-columns:minmax(0,1fr) 324px }
.studio-workspace.right-hidden { grid-template-columns:248px minmax(0,1fr) }
.studio-workspace.left-hidden.right-hidden, .studio-root[data-compact=true] .studio-workspace { grid-template-columns:minmax(0,1fr) }
.studio-root[data-compact=true][data-sheet=true] .studio-workspace.left-hidden:not(.right-hidden) { grid-template-columns:minmax(0,1fr) minmax(260px,min(340px,42%)) }
.studio-root[data-compact=true][data-sheet=true] .studio-workspace.right-hidden:not(.left-hidden) { grid-template-columns:minmax(220px,min(280px,36%)) minmax(0,1fr) }

.canvas-panel { container:drawing / inline-size; position:relative; min-width:0; min-height:0; height:100%; overflow:hidden; overflow:clip; background:var(--paper) }
.canvas-grid { display:grid; grid-template:"tools" auto "paper" minmax(0,1fr) "views" auto / minmax(0,1fr); height:100% }
.drawing-area { grid-area:paper; position:relative; display:flex; flex-direction:column; min-width:0; min-height:0; overflow:hidden; overflow:clip }
.editor-toolbar { grid-area:tools; display:flex; align-items:center; gap:4px; min-width:0; padding:5px 10px; border-bottom:1px solid var(--line) }
.main-tools { display:flex; align-items:center; gap:4px; min-width:0 }
.editor-toolbar button, .view-dock button { display:inline-flex; align-items:center; justify-content:center; flex:none; gap:7px; min-width:38px; min-height:38px; padding:6px 10px; border:0; border-radius:var(--radius-control); background:transparent; color:var(--ink); font:inherit; font-size:14px; font-weight:500; line-height:1.3; white-space:nowrap; cursor:pointer }
.editor-toolbar button :global(svg), .view-dock button :global(svg) { flex:none }
.editor-toolbar button:hover:not(:disabled), .view-dock button:hover:not(:disabled) { background:var(--wash) }
.editor-toolbar button:disabled, .view-dock button:disabled { opacity:.5; cursor:default }
.editor-toolbar button:focus-visible, .view-dock button:focus-visible { outline:2px solid var(--forest); outline-offset:-2px }
.editor-toolbar .add-tool { background:var(--forest); color:var(--on-accent); font-weight:600 }
.editor-toolbar .add-tool:hover:not(:disabled) { background:var(--forest-dark) }
.tool-modes, .panel-tools { display:flex; align-items:center; gap:2px }
.tool-modes, .panel-tools { margin-left:6px; padding-left:9px; border-left:1px solid var(--line) }
.editor-toolbar .tool-modes button.active, .editor-toolbar .panel-tools button.active { background:var(--accent-wash); color:var(--forest) }
.mobile-panel-label { display:none }
.tool-hint { display:flex; align-items:center; min-width:0; margin-left:auto }
.tool-hint.with-actions { flex:1 }
.editor-toolbar .studio-help-tool { color:var(--forest) }
.studio-help-tool>span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }

.view-dock { grid-area:views; display:flex; flex-wrap:wrap; align-items:center; gap:4px; min-width:0; padding:5px 10px; border-top:1px solid var(--line); color:var(--ink); font-size:14px }
.view-tools { display:flex; flex:none; align-items:center; gap:4px }
.view-toggle { display:flex; flex:none; gap:2px; margin-right:4px; padding:2px; border-radius:var(--radius-control); background:var(--wash) }
.view-dock .view-toggle button { min-height:34px; padding:5px 10px; border-radius:6px; color:color-mix(in srgb,var(--ink) 78%,var(--muted)) }
.view-dock .view-toggle button.active { background:var(--paper); color:var(--forest); font-weight:650; box-shadow:var(--surface-shadow) }
.studio-unit-control select { min-height:36px; min-width:60px; padding:5px 8px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); font:inherit; font-size:14px }
.studio-unit-control>span, .view-caption { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
.view-dock .display-tool>span, .view-dock .fit-button>span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
.zoom-control { display:flex; flex:none; align-items:center; gap:0; font-variant-numeric:tabular-nums }
.zoom-control span { min-width:46px; text-align:center }
.zoom-control button { font-size:18px }

/* Wide drawing: tools on the left and views on the right share one row. */
@container drawing (min-width:1000px) {
  .canvas-grid { grid-template:"tools views" auto "paper paper" minmax(0,1fr) / minmax(0,1fr) auto }
  .view-dock { padding-left:0; border-top:0; border-bottom:1px solid var(--line) }
}
@container drawing (min-width:1000px) and (max-width:1270px) {
  .editor-toolbar button, .view-dock button { padding-inline:8px }
  .tool-modes, .panel-tools { margin-left:2px; padding-left:5px }
  .view-dock .display-tool>:global(svg:last-child) { display:none }
}
@container drawing (min-width:1000px) and (max-width:1130px) {
  .tool-modes button>span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
}
/* Below that the views keep their own row. Tool names give way to symbols with accessible names. */
@container drawing (max-width:700px) {
  .tool-modes button>span, .panel-tools button>span:not(.mobile-panel-label) { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
}
.wall-visibility-tool { position:absolute; top:12px; right:12px; z-index:2; display:inline-flex; align-items:center; gap:8px; min-height:40px; padding:7px 11px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); font:inherit; font-size:14px; cursor:pointer }
.wall-visibility-tool:hover { border-color:var(--forest) }
.wall-visibility-state { color:var(--muted) }
.wall-visibility-tool[aria-checked="true"] .wall-visibility-state { color:var(--forest); font-weight:650 }

.workbench-status { display:flex; flex:none; align-items:center; justify-content:space-between; gap:20px; box-sizing:border-box; min-height:30px; padding:3px 16px; border-top:1px solid var(--line); color:var(--muted); font-size:14px; line-height:1.4 }
.workbench-status>span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.workbench-status strong { color:var(--ink); font-weight:600 }
.workbench-status :global(svg) { margin-right:5px; vertical-align:-2px }
.workbench.is-fullscreen .workbench-status { min-height:44px; padding-right:150px }
.workbench.is-fullscreen :global(.assistant-trigger) { top:auto; right:12px; bottom:3px }
.workbench.is-fullscreen :global(.assistant-drawer) { right:12px; bottom:12px; max-height:calc(100dvh - 24px) }
@container (max-width:1000px) { .keyboard-hint { display:none } }
@media(pointer:coarse),(hover:none) { .keyboard-hint { display:none!important } }

/* 3D: the model, and one row of camera tools below it that never covers it. */
.canvas-panel :global(.three-stage) { flex:1; min-height:0; height:0 }

.inspector>nav { display:flex; flex:none; gap:2px; padding:6px 10px; border-bottom:1px solid var(--line) }
.inspector>nav button { display:flex; align-items:center; justify-content:center; gap:5px; min-height:38px; padding:6px 11px; border:0; border-radius:var(--radius-control); background:transparent; color:var(--muted); font:inherit; font-size:14px; font-weight:500; white-space:nowrap; cursor:pointer }
.inspector>nav button:last-of-type { margin-left:auto }
.inspector>nav button:hover { background:var(--wash) }
.inspector>nav button.active { background:var(--accent-wash); color:var(--forest); font-weight:600 }
.inspector>nav button:focus-visible { outline:2px solid var(--forest); outline-offset:-2px }

.workbench-popover { position:fixed; inset:auto; box-sizing:border-box; width:min(340px,calc(100% - 24px)); max-width:calc(100% - 24px); max-height:calc(100dvh - 24px); margin:0; padding:12px; overflow:auto; border:1px solid var(--line); border-radius:var(--radius-panel); background:var(--paper); color:var(--ink); box-shadow:var(--overlay-shadow); overscroll-behavior:contain }
.workbench-popover h2 { margin:3px 4px 10px; font-size:16px; font-weight:650; line-height:1.4 }
.workbench-popover h3 { margin:13px 4px 7px; font-size:14px; font-weight:600; line-height:1.5 }
.studio-help-menu ol { display:grid; gap:16px; margin:14px 0; padding-left:24px }
.studio-help-menu li { padding-left:4px; color:var(--ink); font-size:14px }
.studio-help-menu li p { margin:4px 0 0; color:var(--muted); font-size:14px; line-height:1.6 }
.studio-help-menu>button { margin-top:6px }

/* Overview: existing plans first, starting a new one beside them. */
.studio-start { display:grid; gap:20px; min-width:0 }
.studio-entry { min-width:0; padding:20px; border:1px solid var(--line); border-radius:var(--radius-panel); background:var(--paper) }
.start-hint { margin-top:10px; color:var(--muted); font-size:14px; line-height:1.5 }
.entry-intro h2 { margin:0 0 14px; font-size:19px; font-weight:650; line-height:1.3 }
.entry-types { display:grid; grid-template-columns:1fr 1fr; gap:8px }
.entry-types>button { display:grid; justify-items:start; align-content:start; gap:8px; min-width:0; padding:13px; border:1px solid color-mix(in srgb,var(--muted) 34%,var(--line)); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); text-align:left; cursor:pointer }
.entry-types>button:hover { background:var(--wash) }
.entry-types>button.chosen { border-color:var(--forest); background:var(--accent-wash); box-shadow:inset 0 0 0 1px var(--forest) }
.entry-types button>span { min-width:0; font-size:15px; font-weight:600; line-height:1.35 }
.entry-types button small { display:block; margin-top:3px; color:var(--muted); font-size:14px; font-weight:400; line-height:1.45 }
.entry-types button :global(svg) { color:var(--forest) }
.project-form { margin-top:20px }
.project-form label { display:block; margin-bottom:16px; color:var(--ink); font-size:14px; font-weight:500 }
.project-form label small { display:block; margin-top:6px; color:var(--muted); font-size:14px; font-weight:400; line-height:1.5 }
.project-form :global(input), .project-form :global(select) { display:block; box-sizing:border-box; width:100%; min-height:44px; margin-top:6px; padding:9px 12px; border:1px solid color-mix(in srgb,var(--muted) 42%,var(--line)); border-radius:var(--radius-control); background:var(--input-surface,var(--paper)); color:var(--ink); font:inherit; font-size:15px; font-weight:400 }
.project-form>.btn { width:100%; justify-content:center }
.project-associations { margin:0 0 16px }
.project-associations>summary { min-height:44px; padding:9px 12px }
.project-associations>summary span { margin-left:auto; color:var(--muted); font-size:14px; font-weight:400 }
.project-associations>label { margin-top:14px }
.project-associations>label:last-child { margin-bottom:4px }
.start-method { display:flex; gap:2px; min-width:0; margin:0 0 16px; padding:3px; border:0; border-radius:var(--radius-control); background:var(--wash) }
.start-method legend { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
.start-method button { display:flex; align-items:center; justify-content:center; flex:1; gap:7px; min-width:0; min-height:40px; padding:7px 8px; border-radius:6px; color:color-mix(in srgb,var(--ink) 78%,var(--muted)); font:inherit; font-size:14px }
.start-method button[aria-pressed=true] { background:var(--paper); color:var(--forest); font-weight:600; box-shadow:var(--surface-shadow) }
.project-list { min-width:0; overflow:hidden; border:1px solid var(--line); border-radius:var(--radius-panel); background:var(--paper) }
.project-list>header { display:flex; align-items:baseline; justify-content:space-between; gap:15px; padding:16px 20px 0 }
.project-list h2 { margin:0; font-size:17px; font-weight:650 }
.project-list>header>span { color:var(--muted); font-size:14px }
.project-search { display:flex; flex-wrap:wrap; gap:8px; padding:12px 20px 16px; border-bottom:1px solid var(--line) }
.project-search :global(input) { flex:1; box-sizing:border-box; min-width:160px; min-height:42px; padding:8px 12px; border:1px solid color-mix(in srgb,var(--muted) 42%,var(--line)); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); font:inherit; font-size:15px }
.project-list>a { display:flex; align-items:center; gap:14px; padding:11px 20px; border-bottom:1px solid var(--line-soft,var(--line)); color:var(--muted); text-decoration:none }
.project-list>a:last-of-type { border-bottom:0 }
.project-list>a:hover { background:var(--wash) }
.project-icon { display:grid; place-items:center; flex:none; width:38px; height:38px; border-radius:var(--radius-control); background:var(--accent-wash); color:var(--forest) }
.project-list a>span:nth-child(2) { flex:1; min-width:0 }
.project-list strong { color:var(--ink); font-size:15px; font-weight:600; overflow-wrap:anywhere }
.project-list small { display:block; margin-top:1px; color:var(--muted); font-size:14px; line-height:1.5 }
.empty-projects { margin:0; padding:22px 20px; color:var(--muted); font-size:14px; line-height:1.6 }
.project-list>footer { padding:14px 20px; border-top:1px solid var(--line); text-align:right }
@container (min-width:980px) {
  .studio-start { grid-template-columns:minmax(0,1fr) 400px; align-items:start }
  .studio-start>.studio-entry { grid-column:2; grid-row:1 }
  .studio-start>.project-list { grid-column:1; grid-row:1 }
}

@media(max-width:760px) {
  .studio-title-row { padding:4px 8px }
  .studio-back, .header-history { display:none }
  .studio-project-title { flex-basis:96px; padding-left:4px }
  /* Nothing to save: the state beside the name says so, and the name gets the room. */
  .heading-actions .save-plan:disabled .save-label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
  .studio-project-title p { gap:7px }
  .save-chip .chip-full { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
  .save-chip .chip-short { display:inline }
  .revision-chip { display:none }
  .heading-actions { gap:4px }
  .heading-actions .btn { min-height:44px; min-width:44px; padding:7px 10px; gap:5px }
  .heading-actions #studio-project-actions>span, .heading-actions #studio-project-actions>:global(svg:last-child) { display:none }
  .heading-actions .fullscreen-button span { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap }
  .variant-bar { display:none }
  .workbench:not(.is-fullscreen) .workbench-status { display:none }
  .workbench-status>span:first-child { display:none }
  .editor-toolbar { flex-wrap:wrap; padding:4px 6px; gap:2px }
  .main-tools { gap:2px }
  .editor-toolbar .add-tool { gap:4px; padding-inline:8px 10px }
  .tool-hint.with-actions { flex:1 0 100% }
  .tool-hint.in-3d { margin-left:auto }
  /* No room in the row: help floats in the free corner of the drawing. */
  .tool-hint:not(.with-actions,.in-3d) .studio-help-tool { position:absolute; right:8px; bottom:114px; z-index:3; border:1px solid var(--line); background:var(--paper) }
  .editor-toolbar button { min-height:44px; min-width:44px; padding:6px 9px }
  .tool-modes, .panel-tools { gap:0; margin-left:2px; padding-left:2px }
  .editor-toolbar .panel-tools button { flex-direction:column; gap:1px; padding:3px 4px; line-height:1.2 }
  .panel-tools button>span:not(.desktop-panel-label) { position:static!important; display:block; width:auto!important; height:auto!important; clip-path:none!important }
  .panel-tools .desktop-panel-label { display:none }
  .view-dock { flex-wrap:wrap; padding:4px 8px 6px; gap:4px }
  .view-dock .view-tools { display:contents }
  .view-dock .view-toggle { display:grid; flex:1 0 100%; grid-template-columns:repeat(4,minmax(0,1fr)); margin:0 }
  .view-dock .view-toggle button { min-width:0; min-height:40px; padding-inline:4px }
  .view-dock button, .studio-unit-control select { min-height:44px; min-width:44px }
  .studio-unit-control select { font-size:16px }
  .view-dock .display-tool>:global(svg:last-child) { display:none }
  .inspector>nav button { min-height:44px }
  .workbench-popover :global(input):not([type=checkbox]) { min-height:48px; font-size:16px }
  .workbench-popover button { min-height:48px }
  .studio-entry { padding:16px }
  .project-form :global(input), .project-form :global(select), .project-search :global(input) { min-height:48px; font-size:16px }
  .project-list>header { padding:16px 16px 0 }
  .project-search { padding:12px 16px 14px }
  .project-list>a { min-height:60px; padding:10px 16px }
}
@media(max-width:360px) { .heading-actions .save-plan .save-label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap } }
@media(pointer:coarse) {
  .heading-actions .btn, .header-history button { min-height:44px; min-width:44px }
  .view-dock button, .view-dock .view-toggle button, .studio-unit-control select, .editor-toolbar button, .wall-visibility-tool { min-height:44px; min-width:44px }
  .save-chip button { min-height:44px }
}
@media(max-height:580px) { .studio-root.is-fullscreen .variant-bar, .studio-root.is-fullscreen .variant-tabs a { min-height:32px } }

/* Panels and dialogs */
.studio-notice { display:flex; flex:none; align-items:flex-start; gap:10px; max-height:120px; overflow:auto; padding:10px 14px; color:var(--ink); background:var(--wash); font-size:14px; line-height:1.6; border-bottom:1px solid var(--line) }
.studio-notice span { flex:1; white-space:pre-wrap }
.studio-notice :global(svg) { flex:none; margin-top:2px }
.studio-notice button { display:grid; place-items:center; flex:none; min-width:32px; min-height:32px; padding:0; border:0; border-radius:6px; background:transparent; color:inherit; font-size:20px; cursor:pointer }
.studio-notice.danger, .conflict-panel { background:var(--danger-wash); color:var(--danger) }
.studio-notice.warning { background:var(--warning-wash); color:var(--warning) }
.conflict-panel { flex:none; max-height:180px; overflow:auto; padding:14px; border-bottom:1px solid var(--line) }
.conflict-panel h3 { margin:0 0 7px; font-size:15px }
.conflict-panel p { margin:0 0 10px; font-size:14px; line-height:1.6 }
.conflict-panel>div { display:flex; flex-wrap:wrap; gap:8px }
.text-button { display:inline-flex; align-items:center; gap:6px; min-height:36px; padding:0 3px; border:0; background:transparent; color:var(--forest); font:inherit; font-size:14px; line-height:1.5; cursor:pointer; text-align:left }
.historic-bar { display:flex; flex:none; align-items:center; flex-wrap:wrap; gap:8px 15px; max-height:115px; overflow:auto; padding:9px 15px; border-bottom:1px solid var(--line); background:var(--warning-wash); color:var(--warning); font-size:14px; line-height:1.5 }
.historic-bar button { min-height:32px; padding:0; border:0; background:none; color:inherit; font:inherit; font-size:14px; text-decoration:underline; text-underline-offset:3px; cursor:pointer }
.placement-details { margin:0; padding:0; border:0; border-bottom:1px solid var(--line) }
:global(.app-shell) .inspector-body .placement-details>summary { min-height:46px; padding:8px 0; border:0; border-radius:0; background:none; color:var(--ink); font-size:14px; font-weight:600; cursor:pointer; line-height:1.5 }
.placement-details[open] { padding-bottom:18px }
:global(.app-shell) .inspector-body .placement-details[open]>summary { margin-bottom:6px }
.element-panel { display:flex; flex:1; flex-direction:column; min-height:0; min-width:0; overflow:hidden; background:var(--input-surface,var(--paper)) }
.tree-tools { display:grid; flex:none; gap:7px; padding:12px }
.tree-tools :global(input) { box-sizing:border-box; width:100%; min-width:0; min-height:38px; padding:9px 10px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); font:inherit; font-size:14px }
.tree-tools select { min-height:36px; padding:6px 8px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); font:inherit; font-size:14px }
.selection-tools { display:flex; flex:none; align-items:center; justify-content:space-between; gap:8px; padding:0 12px 9px; font-size:14px; line-height:1.5 }
.selection-tools label { display:flex; align-items:center; gap:6px; min-height:36px }
.selection-tools :global(input) { flex:none; accent-color:var(--forest) }
.selection-tools button { min-height:36px; padding:3px; border:0; background:none; color:var(--forest); font:inherit; font-size:14px; text-align:right; cursor:pointer }
.selection-tools button:disabled { color:var(--muted); opacity:.5; cursor:default }
.element-tree { flex:1; min-height:0; padding:0 6px 8px; overflow:auto; overscroll-behavior:contain }
.element-tree button { display:flex; align-items:center; gap:7px; box-sizing:border-box; width:100%; min-height:47px; padding:9px 8px; border:0; border-radius:var(--radius-control); background:transparent; color:var(--muted); font:inherit; text-align:left; cursor:pointer }
.element-tree button:hover { background:var(--wash) }
.element-tree button>span { flex:1; min-width:0; overflow-wrap:anywhere; color:var(--ink); font-size:14px; font-weight:500; line-height:1.5 }
.element-tree button :global(svg) { flex:none }
.element-tree button small { display:block; margin-top:3px; color:var(--muted); font-size:14px; font-weight:400 }
.element-tree button.selected { background:var(--accent-wash) }
.element-tree button.selected>span { color:var(--forest) }
.element-tree button.child { padding-left:16px }
.element-tree button.subtle { min-height:34px; padding-block:6px }
.tree-empty { padding:15px 10px; color:var(--muted); font-size:14px; line-height:1.55 }
.tree-empty p { margin:0 0 7px }
.drawing-area>svg { display:block; flex:1; width:100%; height:0; min-height:0; touch-action:none; color-scheme:light; background:#f6f7f2; color:#202522; --forest:#315c4c; --muted:#58625b; --ink:#202522 }
.drawing-area>svg:focus:not(:focus-visible) { outline:none }
.drawing-area>svg:focus-visible { outline:2px solid #315c4c; outline-offset:-3px }
.plan-shape { cursor:pointer }
.plan-shape:focus-visible { outline:none; filter:drop-shadow(0 1px 2px #315c4c) }
.plan-shape:hover path { stroke:#315c4c }
.secondary-shape { pointer-events:none; opacity:.65 }
.move-mode .plan-shape { cursor:move }
.pan-mode { cursor:grab }
.pan-mode:active { cursor:grabbing }
.text-anchor { cursor:pointer }
.snap-marker { filter:drop-shadow(0 1px 2px #fff) }
.canvas-empty { position:absolute; inset:0; display:flex; align-items:flex-start; justify-content:center; padding:16px; text-align:center; pointer-events:none; overflow:auto }
.canvas-empty-content { display:flex; flex-direction:column; align-items:center; box-sizing:border-box; width:min(100%,430px); margin-block:auto; padding:23px 20px; border-radius:var(--radius-panel); background:var(--paper); color:var(--ink); box-shadow:0 8px 28px #08111f12 }
.canvas-empty button { pointer-events:auto; margin-top:12px }
.canvas-empty h3 { margin:14px 0 8px; color:var(--ink); font-size:18px; font-weight:600; line-height:1.4 }
.canvas-empty p { max-width:340px; margin:0; color:var(--muted); font-size:14px; line-height:1.55 }
.start-steps { display:flex; flex-wrap:wrap; justify-content:center; gap:6px 14px; margin:14px 0 2px; padding:0; list-style:none; color:var(--muted); font-size:14px; line-height:1.4 }
.start-steps li { display:inline-flex; align-items:center; gap:6px; white-space:nowrap }
.start-steps li span { display:inline-grid; place-items:center; flex:none; width:20px; height:20px; border-radius:50%; background:var(--wash); color:var(--muted); font-size:14px; font-weight:650; font-variant-numeric:tabular-nums }
.start-steps li.current { color:var(--ink); font-weight:600 }
.start-steps li.current span { background:var(--forest); color:var(--on-accent) }
.plan-mark { display:grid; place-items:center; width:46px; height:50px; border-radius:22px 22px 6px 6px; background:var(--wash); color:var(--forest) }
.inspector { display:flex; flex:1; flex-direction:column; min-height:0; min-width:0; overflow:hidden; background:var(--paper) }
.inspector-body { flex:1; min-height:0; min-width:0; padding:19px 16px 26px; overflow:auto; overscroll-behavior:contain }
.inspector-body h2 { margin:0 0 13px; color:var(--ink); font-size:17px; font-weight:600; line-height:1.4; overflow-wrap:anywhere }
.inspector-kind { margin:-5px 0 18px; color:var(--muted); font-size:14px; line-height:1.6 }
.inspector-body fieldset { min-width:0; margin:0; padding:0; border:0 }
.inspector-label { display:block; margin:0 0 17px; color:var(--ink); font-size:14px; font-weight:500; line-height:1.6 }
.inspector-label :global(input), .inspector-label select, .inspector-label textarea, .xyz-fields :global(input) { display:block; box-sizing:border-box; width:100%; min-width:0; min-height:40px; margin-top:7px; padding:9px 10px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--input-surface,var(--paper)); color:var(--ink); font:inherit; font-size:14px; font-weight:400; font-variant-numeric:tabular-nums }
.inspector-label textarea { line-height:1.55; resize:vertical }
.inspector-label :global(input):focus, .inspector-label select:focus, .inspector-label textarea:focus, .xyz-fields :global(input):focus { outline:2px solid var(--forest); outline-offset:2px }
.inspector-label :global(input)[type=color] { max-width:90px; height:44px; padding:5px }
.inspector-section { margin:21px 0 0; padding:21px 0 0; border-top:1px solid var(--line-soft,var(--line)) }
.inspector-section h3 { margin:0 0 13px; color:var(--ink); font-size:14px; font-weight:600; line-height:1.5 }
.xyz-fields { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px }
.xyz-fields.two { grid-template-columns:repeat(2,minmax(0,1fr)) }
.xyz-fields label { color:var(--muted); font-size:14px; line-height:1.5 }
.xyz-fields :global(input) { padding:8px }
.presentation-inspector section { padding-bottom:22px; margin-bottom:22px; border-bottom:1px solid var(--line-soft,var(--line)) }
.presentation-inspector section .btn { margin:0 6px 8px 0 }
.slab-thumb { display:block; width:100%; padding:0; overflow:hidden; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--wash); cursor:pointer } .slab-thumb img { display:block; width:100%; max-height:130px; object-fit:cover }
.plan-images { display:grid; grid-template-columns:repeat(auto-fill,minmax(96px,1fr)); gap:8px; margin-bottom:12px } .plan-images a { overflow:hidden; border:1px solid var(--line); border-radius:var(--radius-control); aspect-ratio:4/3 } .plan-images img { display:block; width:100%; height:100%; object-fit:cover }
.file-list { display:grid; margin:0; padding:0; list-style:none } .file-list button { display:flex; align-items:center; gap:12px; width:100%; min-height:52px; padding:9px 4px; border:0; border-bottom:1px solid var(--line-soft,var(--line)); background:none; color:var(--ink); font:inherit; font-size:14px; text-align:left; cursor:pointer } .file-list button:hover { background:var(--wash) } .file-list button:focus-visible { outline:2px solid var(--forest); outline-offset:-2px } .file-list small { display:block; color:var(--muted); font-size:14px }
.field-hint { margin:10px 0 16px; color:var(--muted); font-size:14px; line-height:1.55; overflow-wrap:anywhere }
.inspector-info { display:flex; align-items:flex-start; gap:7px; margin-bottom:15px; padding:11px; border-radius:var(--radius-control); background:var(--wash); color:var(--muted); font-size:14px; line-height:1.55 }
.inspector-info :global(svg) { flex:none; margin-top:2px }
.font-reference { margin:0 0 12px; padding:10px; border-radius:var(--radius-control); background:var(--wash) }
.font-reference img { display:block; width:100%; height:90px; object-fit:contain; background:#fff; color-scheme:light }
.font-reference figcaption { margin-top:7px; color:var(--muted); font-size:14px; line-height:1.55 }
.font-warning { margin:12px 0 18px; padding:11px; border-radius:var(--radius-control); background:var(--warning-wash); color:var(--warning); font-size:14px; line-height:1.55 }
.supplier-details, .presentation-advanced { margin:20px 0; padding:3px 13px; border:1px solid var(--line); border-radius:var(--radius-control) }
/* One frame per disclosure: the group draws it, not the summary inside. */
.studio-root .inspector-body :global(details:not(.form-disclosure) > summary) { min-height:40px; padding:6px 0; border:0; border-radius:0; background:transparent; font-size:14px; font-weight:600 }
.studio-root .inspector-body :global(details[open] > summary) { margin-bottom:10px }
.supplier-details summary, .presentation-advanced summary { min-height:30px; color:var(--ink); font-size:14px; font-weight:600; line-height:1.6; cursor:pointer }
.inspector-actions { display:flex; flex-wrap:wrap; gap:7px; margin:14px 0 }
.inspector-actions .btn, .inspector-footer .btn { min-height:36px; padding:8px 9px; font-size:14px; line-height:1.5 }
.inspector-footer { display:flex; flex-wrap:wrap; gap:8px; margin-top:20px; padding-top:17px; border-top:1px solid var(--line) }
.delete-element { display:inline-flex; align-items:center; gap:6px; min-height:36px; padding:5px; border:0; background:none; color:var(--danger); font:inherit; font-size:14px; cursor:pointer }
.delete-element:disabled { opacity:.45; cursor:default }
.inspector-empty { flex:1; min-height:0; padding:30px 20px; overflow:auto; color:var(--muted); text-align:center; font-size:14px; line-height:1.55; overscroll-behavior:contain }
.inspector-empty h3 { margin:12px 0 8px; color:var(--ink); font-size:16px; font-weight:600; letter-spacing:0 }
.inspector-empty p { margin:0 0 13px; font-size:14px; line-height:1.6 }
.check-item { display:flex; align-items:flex-start; gap:8px; padding:12px 0; border-bottom:1px solid var(--line-soft,var(--line)); color:var(--muted) }
.check-group { margin-top:16px; padding:4px 12px 2px; border:1px solid var(--line-soft,var(--line)); border-radius:var(--radius-panel); background:var(--paper) }
.check-group>header { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; padding:8px 0 2px }
.check-group h3 { margin:0; flex:1 1 auto; color:var(--ink); font-size:14px; font-weight:600 }
.check-group .check-item:last-child { border-bottom:0 }
.gate-chip { flex:none; padding:2px 8px; border-radius:999px; background:var(--wash); color:var(--muted); font-size:14px; font-weight:600; line-height:1.6 }
.gate-chip[data-gate=production] { background:color-mix(in srgb,var(--warning) 16%,var(--paper)); color:var(--ink) }
.gate-chip[data-gate=presentation] { background:color-mix(in srgb,var(--danger) 14%,var(--paper)); color:var(--danger) }
.bulk-confirm { margin:12px 0 4px }
.bulk-confirm:has(p) { padding:10px 12px; border-radius:var(--radius-panel); background:var(--wash) }
.bulk-confirm p { margin:0 0 6px; font-size:14px; line-height:1.6; color:var(--ink) }
.check-item :global(svg) { flex:none; margin-top:3px }
.check-item p { margin:0; font-size:14px; line-height:1.55 }
.check-item .text-button { margin-top:5px; min-height:36px; font-size:14px; text-decoration:underline; text-underline-offset:3px; white-space:normal }
.revision-row { display:block; width:100%; margin:8px 0; padding:12px 10px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); font:inherit; text-align:left; cursor:pointer }
.revision-row strong { display:block; font-size:14px; font-weight:500; line-height:1.5 }
.revision-row small { display:block; margin-top:6px; color:var(--muted); font-size:14px; line-height:1.6 }
.revision-row.active { border-color:var(--forest); background:var(--accent-wash) }
.compare-table { width:100%; margin:20px 0; border-collapse:collapse; font-size:14px }
.compare-table th, .compare-table td { padding:10px 4px; border-bottom:1px solid var(--line); line-height:1.55; text-align:left; overflow-wrap:anywhere }
.compare-table th { color:var(--muted); font-weight:500 }
.pdf-audience { display:grid; gap:6px; margin:10px 0 8px; padding:0; border:0 }
.pdf-audience legend { margin-bottom:4px; font-size:14px; font-weight:600; color:var(--ink) }
.pdf-audience label { display:flex; align-items:flex-start; gap:9px; min-height:44px; padding:8px 10px; border:1px solid var(--line-soft,var(--line)); border-radius:var(--radius-panel); background:var(--paper); font-size:14px; font-weight:600; color:var(--ink); cursor:pointer }
.pdf-audience label:has(input:checked) { border-color:var(--forest); background:var(--wash) }
.pdf-audience input { flex:none; width:18px; height:18px; margin:2px 0 0; accent-color:var(--forest) }
.pdf-audience span { display:grid; gap:2px }
.pdf-audience small { font-size:14px; font-weight:400; line-height:1.45; color:var(--muted) }
.render-record { display:grid; gap:5px; padding:12px 0; border-bottom:1px solid var(--line-soft,var(--line)); color:inherit; font-size:14px; line-height:1.6; text-decoration:none; overflow-wrap:anywhere }
.render-record small, .render-record p { margin:0; color:var(--muted); font-size:14px }
.secondary-inspector { padding:0 }
.literal-preview, .bom-panel { min-width:0; background:var(--paper) }
.literal-preview>header, .bom-panel>header { display:flex; flex-direction:column; align-items:flex-start; gap:10px; padding:18px 16px; border-bottom:1px solid var(--line-soft,var(--line)) }
.literal-preview>header h2, .bom-panel>header h2 { margin:0; font-size:16px; font-weight:600; line-height:1.5; letter-spacing:0 }
.literal-preview>header>span { color:var(--muted); font-size:14px; line-height:1.6 }
.literal-groups article { padding:18px 16px; border-bottom:1px solid var(--line-soft,var(--line)) }
.literal-groups article.selected { background:var(--accent-wash) }
.literal-groups article>button { display:flex; align-items:center; gap:8px; min-height:36px; padding:0; border:0; background:none; color:var(--forest); font:inherit; font-size:14px; line-height:1.5; text-align:left; cursor:pointer }
.literal-groups article>button span { display:grid; place-items:center; flex:none; min-width:20px; height:20px; border:1px solid var(--line); border-radius:5px; font-size:14px }
.literal-groups article>p { margin:14px 0; color:var(--ink); font-size:19px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere }
.literal-groups small { color:var(--muted); font-size:14px; line-height:1.55 }
.bom-scroll { overflow:auto }
.bom-panel table { width:100%; border-collapse:collapse; font-size:14px; text-align:left; white-space:nowrap }
.bom-panel th, .bom-panel td { padding:12px 16px; border-bottom:1px solid var(--line-soft,var(--line)) }
.bom-panel th { color:var(--muted); font-size:14px; font-weight:500; background:var(--input-surface,var(--paper)) }
.bom-panel td { color:var(--muted) }
.bom-panel td button { min-height:36px; padding:0; border:0; background:none; color:var(--forest); font:inherit; text-align:left; cursor:pointer }
.bom-panel footer { padding:16px; color:var(--muted); font-size:14px; line-height:1.55 }
.inscription-font-select { box-sizing:border-box; width:100%; min-height:40px; margin:0 0 16px; padding:10px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--input-surface,var(--paper)); color:var(--ink); font:inherit; font-size:14px }
.project-menu>button, .project-menu>a { display:flex; align-items:center; gap:10px; box-sizing:border-box; width:100%; min-height:42px; padding:9px 10px; border:0; border-radius:var(--radius-control); background:transparent; color:var(--ink); font:inherit; font-size:14px; line-height:1.5; text-align:left; text-decoration:none; cursor:pointer }
.project-menu>button :global(svg), .project-menu>a :global(svg) { flex:none; color:var(--muted) }
.project-menu>button:hover, .project-menu>a:hover { background:var(--wash) }
.project-menu>button:disabled { opacity:.45; cursor:default }
.project-menu small { display:block; margin-top:3px; color:var(--muted); font-size:14px; line-height:1.5 }
.project-menu-title { margin:0 4px 5px; color:var(--ink); font-size:15px; font-weight:600; line-height:1.5; overflow-wrap:anywhere }
.project-menu-state { margin:0 4px 10px; color:var(--muted); font-size:14px; line-height:1.6; overflow-wrap:anywhere }
.project-variants { margin-top:8px; border-top:1px solid var(--line-soft,var(--line)) }
.project-variants summary { min-height:44px; padding:11px 8px; box-sizing:border-box; font-size:14px; font-weight:500; line-height:1.6; cursor:pointer }
.project-variants nav { display:grid; gap:3px; margin:0 0 8px }
.project-variants a, .project-variants button { display:flex; align-items:center; gap:7px; box-sizing:border-box; width:100%; min-height:42px; padding:9px 10px; border:0; border-radius:var(--radius-control); background:transparent; color:var(--ink); font:inherit; font-size:14px; line-height:1.5; text-align:left; text-decoration:none; cursor:pointer }
.project-variants a { justify-content:space-between; overflow-wrap:anywhere }
.project-variants a.active { background:var(--accent-wash); color:var(--forest) }
.project-variants a:hover, .project-variants button:hover { background:var(--wash) }
.project-variants button:disabled { opacity:.45; cursor:default }
.popover-divider { height:1px; margin:9px 2px; background:var(--line-soft,var(--line)) }
.popover-hint, .canvas-disclaimer { margin:0 4px 12px; color:var(--muted); font-size:14px; line-height:1.55 }
.editing-hint { display:block; margin-top:7px }
.compact-check { display:flex; align-items:center; gap:10px; min-height:44px; padding:6px 4px; color:var(--ink); font-size:14px; line-height:1.6; cursor:pointer }
.compact-check :global(input) { flex:none; width:17px; height:17px; accent-color:var(--forest) }
.compact-check small { display:block; color:var(--muted); font-size:14px; line-height:1.6 }
.grid-width { margin:5px 4px 10px }
.grid-width :global(input) { max-width:140px }
.library-section { margin:28px 0; padding:25px 0; border-top:1px solid var(--line) }
.library-section h2 { margin:0 0 9px; font-size:18px; font-weight:600 }
.library-section p { color:var(--muted); font-size:14px; line-height:1.55 }
.library-section>div { display:flex; flex-wrap:wrap; gap:8px; margin-top:17px }
.library-section a { display:flex; align-items:center; gap:10px; min-height:42px; padding:10px 12px; border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--forest); font-size:14px; text-decoration:none }
.studio-loading { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:400px; color:var(--muted); text-align:center }
.studio-loading h2 { font-weight:500 }
.studio-loading p { max-width:500px; font-size:14px; line-height:1.6 }
.order-context { display:flex; flex-wrap:wrap; align-items:center; gap:12px 20px; margin:0 0 20px; padding:12px 16px; border-radius:var(--radius-panel); background:var(--accent-wash); color:var(--ink); font-size:14px; line-height:1.6 }
.order-context>span { flex:1; min-width:180px }
.order-context a { display:inline-flex; align-items:center; gap:6px; min-height:32px; color:var(--forest); text-underline-offset:3px }
.studio-leave-dialog { box-sizing:border-box; width:calc(100% - 32px); max-width:620px; max-height:calc(100dvh - 32px); padding:28px; overflow:auto; border:0; border-radius:var(--radius-panel); background:var(--paper); color:var(--ink); box-shadow:var(--overlay-shadow) }
.studio-leave-dialog::backdrop { background:#08111fb3 }
.studio-leave-dialog h2 { margin:0 0 12px; font-size:20px; line-height:1.4; letter-spacing:-.025em }
.studio-leave-dialog p { margin:0 0 16px; color:var(--muted); font-size:14px; line-height:1.55 }
.studio-leave-dialog .leave-backup { font-size:14px }
.studio-leave-dialog .leave-error { padding:12px 14px; border-radius:var(--radius-control); background:var(--danger-wash); color:var(--danger) }
.leave-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:10px; margin-top:24px }
.leave-actions button { min-height:44px }
.studio-root :global(button:focus-visible), .studio-root :global(a:focus-visible) { outline:2px solid var(--forest); outline-offset:3px }
.studio-root :global(input::selection), .studio-root :global(textarea::selection) { background:var(--accent-wash); color:var(--ink) }
.studio-root :global(input), .studio-root :global(textarea) { caret-color:var(--forest) }
.studio-root :global(.element-tree), .studio-root :global(.inspector-body) { scrollbar-color:var(--line) transparent; scrollbar-width:thin }
.studio-root[data-compact=true] .element-tree button { min-height:48px }
.studio-root[data-compact=true] .inspector-label :global(input), .studio-root[data-compact=true] .inspector-label select, .studio-root[data-compact=true] .inspector-label textarea, .studio-root[data-compact=true] .xyz-fields :global(input) { min-height:48px; font-size:16px }
.studio-root[data-compact=true] .tree-tools :global(input), .studio-root[data-compact=true] .tree-tools select { min-height:48px; font-size:16px }
.studio-root[data-compact=true] .selection-tools label, .studio-root[data-compact=true] .selection-tools button { min-height:48px; font-size:14px }
.studio-root[data-compact=true] .inspector-actions .btn, .studio-root[data-compact=true] .inspector-footer .btn, .studio-root[data-compact=true] .delete-element, .studio-root[data-compact=true] .check-item .text-button { min-height:48px }
@media(max-width:720px) {
  .canvas-empty { inset:0; padding:12px }
  .canvas-empty-content { padding:15px 14px }
  .canvas-empty h3 { margin-top:8px; font-size:16px }
  .canvas-empty p { font-size:14px; line-height:1.6 }
  .canvas-empty .plan-mark { display:none }
  .canvas-empty .btn { min-height:44px; font-size:14px }
  .inspector-body { position:relative; padding:20px 17px 25px }
  .inspector-empty { padding:27px 19px }
  .inspector-empty p { font-size:14px }
  .project-menu>a, .project-variants a, .compact-check { min-height:48px }
  .compact-check :global(input) { width:19px; height:19px }
  .project-menu small { font-size:14px }
  .order-context a { min-height:44px }
  .leave-actions { display:grid; grid-template-columns:1fr }
  .leave-actions button { min-height:48px; justify-content:center }
  .studio-leave-dialog { padding:22px }
}
@media(max-height:580px) {
  .canvas-empty-content { padding:12px 15px }
  .canvas-empty .plan-mark { display:none }
  .canvas-empty h3 { margin:0 0 6px; font-size:15px }
}
@media(prefers-reduced-motion:reduce) {
  .studio-root :global(*) { scroll-behavior:auto!important }
}
.technical-elements-toggle { display:flex; align-items:center; gap:8px; padding:8px 14px; min-height:44px; font-size:14px; line-height:1.5; color:var(--muted) }
.technical-elements-toggle :global(input) { accent-color:var(--forest); width:16px; height:16px; flex:none }
.mobile-history { display:none }
@media(max-width:760px) {
  .mobile-history { display:flex; gap:6px; padding-bottom:9px; margin-bottom:9px; border-bottom:1px solid var(--line) }
  .mobile-history button { display:flex; align-items:center; justify-content:center; gap:7px; flex:1 }
}
@media(pointer:coarse),(hover:none) {
  .keyboard-only { display:none!important }
}
.add-menu>div, .advanced-tools>div { display:grid; grid-template-columns:minmax(0,1fr); gap:5px }
.add-menu button, .inspector-menu button { display:flex; align-items:center; gap:10px; width:100%; min-height:53px; padding:11px; border:0; border-radius:var(--radius-panel); background:transparent; color:var(--ink); font:inherit; text-align:left; cursor:pointer }
.add-menu button>span, .inspector-menu button>span { display:grid; flex:1; gap:4px }
.add-menu button strong, .inspector-menu button strong { font-size:14px; font-weight:550 }
.add-menu button small, .inspector-menu button small { font-size:14px; color:var(--muted); line-height:1.5 }
.add-menu button:hover, .inspector-menu button:hover { background:var(--wash) }
.add-menu button:disabled { opacity:.45; cursor:default }
.add-menu button:focus-visible, .inspector-menu button:focus-visible { outline:2px solid var(--forest); outline-offset:-2px }
.advanced-tools { margin-top:9px; padding-top:10px; border-top:1px solid var(--line) }
.advanced-tools summary { min-height:36px; cursor:pointer; font-size:14px; color:var(--ink); line-height:1.6 }
.inspector-body fieldset>.inspector-section:first-child { margin-top:4px; padding-top:0; border-top:0 }
.inspector-body fieldset>details>summary { font-size:14px }
.inspector-body .inspector-section h3 { font-size:14px }
.inspector-body .inspector-kind { font-size:14px }
@media(max-width:760px) {
  .add-menu button, .inspector-menu button { min-height:58px }
  .add-menu button strong { font-size:14px }
  .add-menu button small { font-size:14px }
}
.drawing-area>svg { background:#f7f8fa }
.inspector-body { position:relative; padding:20px 18px 26px }
.workbench .add-menu .from-manufacturer { margin-top: 5px; border-top: 1px solid var(--line-soft); }
@media(pointer:coarse) {
  .mobile-history button { min-height:44px; min-width:44px }
}
</style>
