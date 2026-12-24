<script lang="ts">
  import PlanningPdfReview from "./studio/PlanningPdfReview.svelte";
  import {surfaceFinishLabel,letteringFinishes,objectShapes,objectShape,detectObjectShape,planningPresets,planningPreset,sourceLinkLabel,type PlanningPreset} from '@schubert/contracts';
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
  import StudioHeader from './studio/StudioHeader.svelte';
  import StudioTools from './studio/StudioTools.svelte';
  import StudioWorkflow from './studio/StudioWorkflow.svelte';
  import {stepQuestion} from './studio/step-guidance.ts';
  import {endGlide,freeArea,glide,onSurface,panForZoom,placeFrame,type Placement} from './studio/plan-frame.ts';
  import './studio/frame.css';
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
  import {planningProgress,planningStepSchema,type PlanningStep} from '@schubert/contracts';
  import {studioAssistantContext,studioAssistantReply,registerStudioAssistant,type StudioAssistantContext} from '#lib/client/studio-assistant.ts';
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
    if(candidate){selectedIds=[candidate.id];openInspector('properties');return;}
    // Nothing there yet: the step begins with the part that is missing. Without a stone or room that is always the first piece.
    selectedIds=[];tab='properties';
    if(!canEdit||isHistoric)return;
    const hasBase=planningProgress(current,data.detail?.workflow_preset).hasBase;
    chooseAdd(!hasBase?selectedPreset.firstElement:current.kind==='memorial'?'inscription':'stone_piece');
  }
  function readStepPreference(id:string){try{return sessionStorage.getItem('schubert:studio-step:'+id);}catch{return null;}}
  function askForStep(){if(!snapshot)return;studioAssistantReply.set(null);window.dispatchEvent(new CustomEvent('schubert:assistant:open',{detail:{prompt:stepQuestion(snapshot,data.detail?.workflow_preset??null,planningStep)}}));}
  $effect(()=>{if(!mounted||!snapshot)return;if(stepVariant!==snapshot.variantId){stepVariant=snapshot.variantId;
    // The step survives reloads, new tabs and shared links (?step=), with the tab's last choice as fallback.
    const linked=planningStepSchema.safeParse(untrack(()=>page.url.searchParams.get('step'))),saved=planningStepSchema.safeParse(readStepPreference(stepVariant));planningStep=linked.success?linked.data:saved.success?saved.data:'geometry';
    if(!compactWorkbench&&!snapshot.elements.length){leftPanel=false;rightPanel=false;}else if((planningStep==='review'||planningStep==='output')&&(!compactWorkbench||sheetPanels))openInspector(planningStep==='review'?'checks':'images');}});
  $effect(()=>{if(!mounted||!snapshot)return;studioAssistantContext.set(studioContext());try{sessionStorage.setItem('schubert:studio-step:'+snapshot.variantId,planningStep);}catch{/* Optional navigation preference only. */}const step=planningStep;untrack(()=>{try{const url=new URL(page.url.href);if((url.searchParams.get('step')??'geometry')!==step){if(step==='geometry')url.searchParams.delete('step');else url.searchParams.set('step',step);replaceState(url,page.state);}}catch{/* The router may not be ready yet; the session fallback still applies. */}});});

  import {searchableSelect} from '#lib/client/searchable-select.ts';
  import WorkbenchPanel from './studio/WorkbenchPanel.svelte';
  import {workbenchViewport,workbenchPopover} from './studio/workbench.ts';
  import {displayGridStep} from './studio/viewport.ts';
  import {hiddenWallIds} from './studio/wall-visibility.ts';
  let showWalls=$state(true),showDimensions=$state(true),axisDimensions=$state(false),pdfAxes=$state(false);
  let canvasWidth=$state(800),canvasHeight=$state(600);
  import MaterialPicker from './studio/MaterialPicker.svelte';
  import {provideStoneLibrary} from '#lib/client/stone-library.svelte.ts';
  import ReferencePicker from './ReferencePicker.svelte';
  import PlanUnderlay from './studio/PlanUnderlay.svelte';
  import StoneCompare from './studio/StoneCompare.svelte';
  import PlanMeasures from './studio/PlanMeasures.svelte';
  import MeasureEntry from './studio/MeasureEntry.svelte';
  import InscriptionEntry from './studio/InscriptionEntry.svelte';
  import Presentation from './studio/Presentation.svelte';
  import {planGestures} from './studio/plan-gestures.ts';
  import {distanceLabel,measureChange,measureName,measureTarget} from './studio/plan-measures.ts';
  import type {FlatPose} from '#lib/studio3d/flight.ts';
  import type {SceneHandle} from '#lib/studio3d/photo.ts';
  import PlanBody from './studio/PlanBody.svelte';
  import {shownStone,stoneLook,type StoneLook} from './studio/plan-look.ts';
  import ProductPicker from './studio/ProductPicker.svelte';
  import{brandNote,frozenProductVersion,productShape}from'./studio/catalog-reference.ts';
  let resolvedProducts:any[]=$state([]);
  import AddElementDialog from './studio/AddElementDialog.svelte';
  import StudioStart from './studio/StudioStart.svelte';
  import PlanGallery from './studio/PlanGallery.svelte';
  import type {StartValues} from './studio/start-draft.ts';
  import MeasurementField from './studio/MeasurementField.svelte';
  import LetteringPreview from './studio/LetteringPreview.svelte';
  import {planningFonts}from'./studio/planning-fonts.ts';
  import {inscriptionPlacement,inscriptionPresets,letteringProjection,type InscriptionPreset}from'./studio/lettering-layout.ts';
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
  let multiSelect=$state(false),snapMarker:{point:Point2;radius:number;guides:{from:{x:number;y:number};to:{x:number;y:number};distance:number}[]}|null=$state.raw(null);
  let selectedIds:string[]=$state([]),view:DesignView|'3d'=$state('front'),mode:'select'|'move'|'pan'=$state('move'),zoom=$state(1),panX=$state(0),panY=$state(0),grid=$state(true),snap=$state(true),gridSize=$state('10');
  let saving=$state(false),error=$state(''),notice=$state(''),conflict:any=$state(null),localAvailable=$state(true),mounted=$state(false),lastSaved=$state(''),addKind=$state(''),leftPanel=$state(false),rightPanel=$state(false),tab=$state('properties'),treeFilter=$state(''),selectedPhase=$state('all'),historicalId=$state(''),compareId=$state(''),variantName=$state(''),approvalKind=$state('design'),statement=$state(''),releaseReason=$state(''),approvalOpen=$state(false),releaseOpen=$state(false),revisionName=$state('');
  let compactWorkbench=$state(false);
  /** Width of the studio itself, without rail and assistant. */
  let rootWidth=$state(1280);const crowded=$derived(rootWidth<1200);
  /** Tablet widths: panels open as non-modal side sheets so the drawing stays visible and usable. */
  let sheetPanels=$state(false);
  // Phone: no room for a floating card next to the selection; its actions move into the toolbar row.
  const phoneLayout=$derived(compactWorkbench&&!sheetPanels);
  const sheetWidth=340,elementsWidth=288;
  let moreOpen=$state(false);
  let projectMenu=$state<HTMLDivElement>(),moreMenu=$state<HTMLDivElement>(),helpMenu=$state<HTMLDivElement>(),addMenu=$state<HTMLDivElement>();
  function moreAction(action:()=>void){moreMenu?.hidePopover();action();}
  function openInspector(next='properties'){sheetWanted=true;barAsked=false;if(next==='checks')planningStep='review';else if(next==='images')planningStep='output';else if(next==='properties'&&['review','output'].includes(planningStep))planningStep='geometry';tab=next;rightPanel=true;if(compactWorkbench||crowded)leftPanel=false;}
  function toggleElementPanel(){leftPanel=!leftPanel;if((compactWorkbench||crowded)&&leftPanel)rightPanel=false;}
  function projectAction(action:()=>void){projectMenu?.hidePopover();action();}
  let addPurpose=$state<string|null>(null);
  function chooseAdd(kind:string){addMenu?.hidePopover();/* On a phone the form replaces an open sheet instead of stacking on it. */if(compactWorkbench&&!sheetPanels){leftPanel=false;rightPanel=false;}const[base,purpose]=kind.split(':');addPurpose=purpose??null;addKind=base;}
  function selectFromTree(id:string,event:MouseEvent){select(id,event);if(!crowded){tab='properties';rightPanel=true;}if(compactWorkbench&&!multiSelect&&!event.shiftKey){leftPanel=false;void tick().then(()=>canvas?.focus({preventScroll:true}));}}
  let projectPresetId:PlanningPreset=$state('memorial_new');
  let projectName=$state(''),projectKind:'memorial'|'room_plan'=$state('memorial'),orderId=$state(''),customerId=$state(''),siteId=$state(''),gravePlotId=$state(''),creating=$state(false);
  let startMethod=$state<'dimensions'|'source'>('dimensions');
  /** Measures typed on the start page wait here until the new plan is open. */
  let startWith=$state.raw<{projectId:string;values:StartValues}|null>(null),openingPlan=$state<string|null>(null);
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
  /** Coming from a customer, order or inquiry a new plan is the reason for being here; otherwise the last plans are. */
  const createFirst=$derived(!!projectCustomer||!!projectOrder||!data.records?.length&&!data.summary?.projectSearch);
  const canQuote=$derived(['sales','planning'].every(needed=>data.context?.permissions?.some(permission=>permission==='*'||permission===needed)));
  const canViewCustomers=$derived(!!data.context?.permissions?.some(permission=>['*','crm','crm.read'].includes(permission)));
  const canViewOrders=$derived(!!data.context?.permissions?.some(permission=>permission==='*'||permission==='orders'||permission.startsWith('orders.')));
  $effect(()=>{const scope=(projectCustomer?.id??'')+':'+(projectOrder?.id??'')+':'+(projectInquiry?.id??'');if(!data.detail&&appliedOrderContext!==scope){appliedOrderContext=scope;if(projectInquiry){projectName=projectInquiry.title;projectKind=projectInquiry.business_unit==='memorial'?'memorial':'room_plan';}orderId=projectOrder?.id??(projectCustomer&&data.lookups.orders?.length===1?data.lookups.orders[0].id:'');siteId='';gravePlotId='';}});
  let prerequisiteKind=$state('');let prerequisiteDone:(id:string)=>void=()=>{};
  let renderProfile=$state<'preview'|'final'>('preview');
  let ThreePreview:Component<any>|null=$state(null),threeLoading=$state(false),threeReset=$state(0);
  /** Where the drawing stood before the room opened, and the last flat view to return to. */
  let threeEntry=$state.raw<FlatPose|null>(null),flatView=$state<DesignView>('front'),threeHandle:SceneHandle|null=null,leaving=false;
  const flatPose=():FlatPose=>({view:flatView,u:vb.x+vb.width/2,v:-(vb.y+vb.height/2),heightMm:vb.height});
  /** The drawing stays as a picture until the same view stands behind it in 3D. */
  let ghost:SVGSVGElement|null=null;
  function holdDrawing(){ghost?.remove();ghost=null;if(!canvas||!drawingArea)return;const copy=canvas.cloneNode(true) as SVGSVGElement;copy.removeAttribute('tabindex');copy.removeAttribute('role');copy.removeAttribute('aria-label');copy.setAttribute('aria-hidden','true');for(const node of copy.querySelectorAll('[tabindex]'))node.removeAttribute('tabindex');copy.classList.add('drawing-ghost');ghost=copy;drawingArea.append(copy);const own=copy;setTimeout(()=>{if(ghost===own)releaseDrawing();},4000);}
  function releaseDrawing(){const own=ghost;if(!own)return;ghost=null;const fade=own.animate([{opacity:1},{opacity:0}],{duration:90,easing:'linear',fill:'forwards'});fade.onfinish=()=>own.remove();fade.oncancel=()=>own.remove();}
  /** The 3D code arrives while nobody waits for it. */
  async function loadThree(){if(!ThreePreview)ThreePreview=(await import('./studio/ThreePreview.svelte')).default;}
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
  let canvas:SVGSVGElement=$state() as SVGSVGElement,drag:{id:string|null;startX:number;startY:number;dx:number;dy:number;originalPanX:number;originalPanY:number;ids:string[];origin:Point2|null;again?:boolean}|null=$state(null),snapLabel=$state('');
  const variants=$derived(data.related?.variants??[]),revisions=$derived(data.related?.revisions??[]),fonts=$derived(data.related?.fonts??[]),products=$derived([...new Map([...(data.related?.product_variants??data.related?.products??[]),...resolvedProducts].map((p:any)=>[p.product_variant_version_id??p.version_id??p.id,p])).values()]);
  const stoneLibrary=provideStoneLibrary(),stoneMaterials=$derived(stoneLibrary.merged(data.related?.materials??[]));
  const materials=$derived(data.lookups?.material_spec_versions??data.lookups?.['material-versions']??data.lookups?.material_specs??[]),stockItems=$derived(data.lookups?.stock_items??data.lookups?.stock??[]),edgeTreatments=$derived(data.lookups?.edge_treatment_versions??data.lookups?.['edge-treatments']??[]),finishes=$derived(data.lookups?.finish_spec_versions??data.lookups?.finishes??[]);
  const variant=$derived(variants.find((v:any)=>v.id===page.url.searchParams.get('variant'))??variants.find((v:any)=>v.id===snapshot?.variantId)??variants[0]);
  const sourceRevision=$derived(revisions.find((r:any)=>r.id===variant?.head_revision_id)??revisions.find((r:any)=>r.variant_id===variant?.id)??revisions[0]);
  const historical=$derived(historicalId?revisions.find((r:any)=>r.id===historicalId):null);
  const activeSnapshot=$derived(historical?parseSnapshot(historical.snapshot):snapshot);
  const hiddenWalls=$derived(activeSnapshot?hiddenWallIds(activeSnapshot,showWalls):new Set<string>());
  const selected=$derived(activeSnapshot?.elements.find(e=>e.id===selectedIds[0])??null),isHistoric=$derived(!!historical&&historical.id!==baseRevisionId);
  /** The sheet speaks about the selected part, or about what a step or the project menu opened. Nothing selected: the whole surface is the plan's. */
  const sheetOpen=$derived(rightPanel&&(tab!=='properties'||!!selected));
  /** What the assistant's last answer offers for this step; stated over the drawing until it is dismissed. */
  const assistantReply=$derived.by(()=>$studioAssistantReply&&snapshot&&$studioAssistantReply.variantId===snapshot.variantId&&$studioAssistantReply.step===planningStep?$studioAssistantReply:null);
  /** A stone shown on the piece while the pointer rests on its slab. Nothing is changed until it is chosen. */
  let stonePreview=$state.raw<{elementId:string;material:any}|null>(null),stoneCompare=$state.raw<{elementId:string;pair:[any,any]}|null>(null);
  /** Which stone every part shows: the chosen one, or a neutral natural stone while it is still open. */
  const looks=$derived.by(()=>{const known=new Map((stoneMaterials as any[]).map(m=>[m.id,m])),result=new Map<string,StoneLook>();for(const element of activeSnapshot?.elements??[]){const stone=shownStone(element);if(stone)result.set(element.id,stoneLook(element.id,stonePreview?.elementId===element.id?stonePreview.material:known.get(stone.materialId),stone.finish,stone.purpose));}return result;});
  const stoneTitle=(material:any)=>String(material?.name??'').replace(/\s*·\s*Katalogreferenz$/,'');
  /** Stone and finish of a part in words; an open choice is said plainly. */
  function stoneWords(element:DesignElement|null|undefined){const stone=shownStone(element??undefined);if(!stone)return null;const material=(stoneMaterials as any[]).find(m=>m.id===stone.materialId),finish=surfaceFinishLabel(stone.finish);return{name:stoneTitle(material)||'Naturstein, noch offen',open:!material,finish:material?finish??null:null};}
  const pieceWords=$derived.by(()=>{if(selected?.kind!=='stone_piece')return null;const words=stoneWords(selected);return words?[words.name,words.finish].filter(Boolean).join(', '):null;});
  /** The stone named at the edge of the table: that of the selection, otherwise of the main piece. */
  const namedStone=$derived.by(()=>{const carries=(e:DesignElement|null|undefined)=>!!e&&(e.kind==='stone_piece'||e.kind==='surface'&&!!e.layers.length),part=carries(selected)?selected:activeSnapshot?.elements.find(e=>e.kind==='stone_piece'&&e.phase!=='demolition')??activeSnapshot?.elements.find(e=>carries(e)&&e.phase!=='demolition'),words=stoneWords(part);return part&&words?{id:part.id,...words,look:looks.get(part.id)??null}:null;});
  const elementById=$derived(new Map((activeSnapshot?.elements??[]).map(element=>[element.id,element])));
  /** The sheet comes back with the next selection unless it was closed on purpose; then the tools stand at the part. */
  let sheetWanted=$state(true),barAsked=$state(false);
  function showSheet(){barAsked=false;if(!compactWorkbench&&sheetWanted)rightPanel=true;}
  function closeSheet(){rightPanel=false;if(!compactWorkbench&&tab==='properties')sheetWanted=false;}
  const layerCount=$derived(selected?.kind==='room'?selected.floorLayers.length:selected?.kind==='wall'||selected?.kind==='surface'?selected.layers.length:0);
  const inspectorTitle=$derived(tab==='properties'?(selected?.label??'Eigenschaften'):tab==='checks'?'Prüfstand':tab==='images'?'Bilder & Exporte':tab==='compare'?'Variantenvergleich':tab==='text'?'Wörtliche Textprüfung':tab==='bom'?'Stückliste':'Varianten & Revisionen');
  const validation=$derived(activeSnapshot?validateDesign(activeSnapshot):{blocking:[],warnings:[]}),releaseValidation=$derived(activeSnapshot?validateDesign(activeSnapshot,{forRelease:true}):{blocking:[],warnings:[]});
  const projection=$derived.by(()=>{if(!activeSnapshot)return null;const projected=projectDesign(activeSnapshot,view==='3d'?flatView:view);return {...projected,shapes:projected.shapes.filter(shape=>!hiddenWalls.has(shape.elementId)),texts:projected.texts.filter(text=>!hiddenWalls.has(text.elementId))};}),bom=$derived(activeSnapshot?calculateBOM(activeSnapshot):null);
  async function importStoneLibrary(){try{const result=await command('catalog.stones.import',undefined,{});notice=result.added?`${result.added} reale Materialreferenzen ergänzt.`:'Die Steinbibliothek ist bereits vollständig geladen.';await invalidateAll();}catch(problem){error=(problem as Error).message;}}
  const font=$derived(selected?.kind==='inscription'?fonts.find((f:any)=>(f.version_id??f.id)===selected.fontVariantVersionId):null);
  const fontArticles=$derived(font?.material_references?Object.entries(font.material_references).flatMap(([key,values])=>(Array.isArray(values)?values:[]).map((value:any)=>({value:String(value),label:`${key==='B'?'Bronze':key==='A'?'Aluminium':key==='E'?'Edelstahl':key} · ${value}`}))):[]);
  let showTechnicalElements=$state(false);
  const technicalElementCount=$derived((activeSnapshot?.elements??[]).filter(e=>e.kind==='node'||e.kind==='dimension').length);
  const elements=$derived((activeSnapshot?.elements??[]).filter(e=>(showTechnicalElements||!!treeFilter||selectedIds.includes(e.id)||!['node','dimension'].includes(e.kind))&&(!treeFilter||e.label.toLocaleLowerCase('de').includes(treeFilter.toLocaleLowerCase('de')))&&(selectedPhase==='all'||e.phase===selectedPhase)));
  const bounds=$derived(projection?.bounds??{minX:0,minY:0,maxX:1000,maxY:1000,width:1000,height:1000});
  const compactDimensions=$derived(canvasWidth<440);
  // The drawing fills the whole surface; sheets and tools lie on top. These are the strips they take.
  let dockHeight=$state(84);
  const insets=$derived({left:leftPanel&&!phoneLayout?elementsWidth+24:0,top:0,right:sheetOpen&&!phoneLayout?sheetWidth+24:0,bottom:phoneLayout?0:dockHeight});
  const free=$derived(freeArea({width:canvasWidth,height:canvasHeight},insets));
  /** Room for measures around the plan. A sheet only counts once the plan no longer fits beside it at its size. */
  const padding=$derived.by(()=>{
    const open=planningPadding(bounds,canvasWidth,free.height,showDimensions,compactDimensions);
    const scale=Math.max((bounds.width+open.x*2)/Math.max(1,canvasWidth),(bounds.height+open.y*2)/free.height);
    return (bounds.width+open.x*2)/scale<=free.width?open:planningPadding(bounds,free.width,free.height,showDimensions,compactDimensions);
  });
  const extent=$derived({width:bounds.width+padding.x*2,height:bounds.height+padding.y*2});
  const vb=$derived<Placement>(placeFrame({x:bounds.minX-padding.x+panX,y:-bounds.maxY-padding.y+panY,width:extent.width/zoom,height:extent.height/zoom},{width:canvasWidth,height:canvasHeight},insets));
  const pixelScale=$derived(vb.scale);
  /** Jumps of the view (fit, a sheet, another size) travel; what a hand moves follows it at once. */
  let shownView:{placement:Placement;view:string;size:string}|null=null,byHand=false;
  $effect(()=>{const next={placement:vb,view,size:canvasWidth+'x'+canvasHeight},before=shownView;shownView=next;const direct=byHand||!!untrack(()=>drag);byHand=false;if(canvas&&view!=='3d'&&before&&!direct&&before.view===next.view&&before.size===next.size)glide(canvas,before.placement,next.placement);});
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
  /** Typed measures are 15 px high; their room on the line is judged at that size. */
  const drawnDimensions=$derived(showDimensions&&dimensions.length?stackDimensions(readableDimensions(dimensions,pixelScale*15/13,dimensionName,new Set(selectedIds),24*pixelScale),32*pixelScale,item=>(dimensionTextAnchor(item)==='middle'||labelAlongLine(item)?24:dimensionLabelWidth(dimensionName(item))*15/13+16)*pixelScale):[]);
  let measureEdit=$state.raw<{dimension:PlanDimension;x:number;y:number}|null>(null);
  const measureReason=(dimension:PlanDimension)=>{const target=activeSnapshot?measureTarget(activeSnapshot,dimension):null;return !canEdit?'Sie sehen diesen Plan nur an.':isHistoric?'Ein früherer Stand lässt sich nicht ändern.':target?.kind==='fixed'?target.reason:'';};
  function pickMeasure(dimension:PlanDimension,at:{x:number;y:number}){measureEdit={dimension,x:at.x,y:at.y};}
  /** Takes a typed number; the answer says what speaks against it. */
  function typeMeasure(valueMm:string):string|null{if(!snapshot||!measureEdit)return null;const change=measureChange(snapshot,measureTarget(snapshot,measureEdit.dimension),valueMm);if('problem'in change)return change.problem;if(change.operations.length)edit(change.operations);return null;}
  function nextMeasure(step:1|-1){if(!measureEdit)return;const open=drawnDimensions.filter(item=>!measureReason(item)),at=open.findIndex(item=>item.elementId===measureEdit!.dimension.elementId&&item.label===measureEdit!.dimension.label),next=open[(at+step+open.length)%Math.max(1,open.length)];if(!next){closeMeasure(true);return;}const middle=layoutDimension(next,32*pixelScale).label;measureEdit={dimension:next,x:middle.x,y:-middle.y};}
  function closeMeasure(restore:boolean){const last=measureEdit;measureEdit=null;if(restore&&last)void tick().then(()=>[...(canvas?.querySelectorAll<SVGGElement>('.dimension-annotation')??[])].find(node=>node.getAttribute('aria-label')?.startsWith(last.dimension.label+':'))?.focus({preventScroll:true}));}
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
      const within=(node:SVGGraphicsElement):Box=>{const b=node.getBBox(),m=node.getCTM();if(!m)return{left:0,top:0,right:0,bottom:0};const points=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m));return{left:Math.round(Math.min(...points.map(p=>p.x)))-insets.left,top:Math.round(Math.min(...points.map(p=>p.y)))-insets.top,right:Math.round(Math.max(...points.map(p=>p.x)))-insets.left,bottom:Math.round(Math.max(...points.map(p=>p.y)))-insets.top};};
      const boxes=nodes.map(within),measures=[...canvas.querySelectorAll<SVGGraphicsElement>('.dimension-annotation text')].map(node=>{const box=within(node);return{left:box.left-5,top:box.top-5,right:box.right+5,bottom:box.bottom+5};});
      const next={left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom)),hostWidth:Math.round(free.width),hostHeight:Math.round(free.height),measures};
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
    const phone=window.matchMedia('(max-width:760px)');
    let desktopPanels={left:leftPanel,right:rightPanel},previousCompact=false,availableWidth=studioRoot?.getBoundingClientRect().width??window.innerWidth;
    const adapt=()=>{
      // Below this width a sheet beside the plan would leave too little of it; sheets then open only when asked for.
      const compact=phone.matches||availableWidth<900;rootWidth=availableWidth;
      if(compact&&!previousCompact){desktopPanels={left:leftPanel,right:rightPanel};leftPanel=false;rightPanel=false;}
      else if(!compact&&previousCompact){leftPanel=desktopPanels.left;rightPanel=desktopPanels.right;}
      compactWorkbench=compact;previousCompact=compact;sheetPanels=compact&&!phone.matches;
    };
    const studioSize=new ResizeObserver(entries=>{const entry=entries[0];if(entry){availableWidth=entry.contentRect.width;adapt();}});if(studioRoot)studioSize.observe(studioRoot);adapt();phone.addEventListener('change',adapt);restoreLocal();
    const companionAction=(event:Event)=>{const detail=(event as CustomEvent).detail,action=detail?.action;if(!snapshot)return;if(action==='image'||action==='photo')void openVisualization(action==='photo'?'photo':'plan',detail.prompt,detail.sources);else if(action==='exports')openInspector('images');};

    window.addEventListener('schubert:studio:action',companionAction);
    return()=>{unregisterAssistant();mounted=false;studioSize.disconnect();phone.removeEventListener('change',adapt);window.removeEventListener('schubert:studio:action',companionAction);};
  });
  $effect(()=>{const id=data.detail?.id;if(mounted&&id&&snapshot?.planningProjectId===id)untrack(()=>{const handoff=takeVisualization(id);if(handoff)void openVisualization(handoff.intent,handoff.prompt,handoff.sources);});});
  function restoreLocal(){if(!mounted||!snapshot)return;try{const stored=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(stored?.baseRevisionId===baseRevisionId&&stored.operations?.length&&!pending.length){snapshot=applyOperations(snapshot,stored.operations);pending=stored.operations;notice='Nicht synchronisierte Änderungen aus dieser Sitzung wiederhergestellt.';}else if(stored?.operations?.length&&stored.baseRevisionId!==baseRevisionId){conflict={message:'Lokaler Entwurf basiert auf einer älteren Revision.',stored};}}catch{localAvailable=false;}}
  function storeLocal(){if(!mounted||!snapshot)return;const payload={baseRevisionId,operations:pending,savedAt:new Date().toISOString()};try{if(pending.length)sessionStorage.setItem(storageKey,JSON.stringify(payload));else sessionStorage.removeItem(storageKey);}catch{localAvailable=false;}}
  $effect(()=>{storeLocal();});
  $effect(()=>{if(mounted&&pending.length&&!saving&&!conflict&&!error&&!leaveOpen&&!navigationBusy&&data.connected){const timeout=setTimeout(()=>void save(),1600);return()=>clearTimeout(timeout);}});
  async function createProject(values:StartValues|null){creating=true;error='';try{const result=await command('planning.project.create',undefined,{name:projectName,kind:projectKind,workflow_preset:selectedPreset.id,...(projectCustomer?.id||customerId?{customer_id:projectCustomer?.id??customerId}:{}),...(projectInquiry?{inquiry_id:projectInquiry.id}:{}),...(orderId?{order_id:orderId}:{}),...(projectKind==='room_plan'&&siteId?{site_id:siteId}:{}),...(projectKind==='memorial'&&gravePlotId?{grave_plot_id:gravePlotId}:{})});startWith=values?{projectId:result.project.id,values}:null;openingPlan=`/studio/${result.project.id}`;await tick();await goto(`/studio/${result.project.id}?variant=${result.variant.id}${startMethod==='source'?'&source=1':'&start=1'}`);await invalidateAll();}catch(e){error=(e as Error).message;}finally{creating=false;openingPlan=null;}}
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
  /** `least` keeps a small plan from shrinking when somebody only wants to be led to a part. */
  function fitSelection(least=.15){
    if(!canvas||view==='3d')return;
    const nodes=[...canvas.querySelectorAll<SVGGraphicsElement>('.plan-shape[aria-pressed="true"],.lettering-preview[aria-pressed="true"]')];
    const points=nodes.flatMap(node=>{const b=node.getBBox(),m=node.getCTM();return m?[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>{const p=new DOMPoint(x,y).matrixTransform(m);return{x:vb.x+p.x*vb.scale,y:vb.y+p.y*vb.scale};}):[];});
    if(!points.length)return;
    const minX=Math.min(...points.map(point=>point.x)),maxX=Math.max(...points.map(point=>point.x));
    const minY=Math.min(...points.map(point=>point.y)),maxY=Math.max(...points.map(point=>point.y));
    const next=Math.max(least,Math.min(12,extent.width/Math.max(1,(maxX-minX)*1.5),extent.height/Math.max(1,(maxY-minY)*1.5)));
    panX=(minX+maxX)/2-(bounds.minX-padding.x)-extent.width/next/2;
    panY=(minY+maxY)/2-(-bounds.maxY-padding.y)-extent.height/next/2;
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
  function changeZoom(larger:boolean){if(view==='3d')navigateCamera(larger?'zoom_in':'zoom_out');else zoomTo(larger?zoom*1.25:zoom/1.25,{x:vb.middleX,y:vb.middleY});}
  /** Changes the zoom around a pixel of the surface; the plan under it stays where it is. */
  function zoomTo(wanted:number,at:{x:number;y:number}){const next=Math.max(.15,Math.min(12,wanted)),pan=panForZoom({x:panX,y:panY},extent,vb,zoom,next,at);panX=pan.x;panY=pan.y;zoom=next;}
  async function setView(next:DesignView|'3d'){
    if(view===next||leaving)return;
    if(next==='3d'){
      if(view!=='3d')flatView=view;threeCameraCommand=null;threeZoom=1;
      threeEntry=activeSnapshot?.elements.length&&canvas?flatPose():null;if(threeEntry)holdDrawing();
      threeLoading=!ThreePreview;try{await loadThree();}catch{releaseDrawing();error='Die 3D-Ansicht konnte nicht geladen werden.';}finally{threeLoading=false;}
      zoom=1;panX=0;panY=0;view='3d';return;
    }
    if(view==='3d'){
      zoom=1;panX=0;panY=0;flatView=next;
      if(threeHandle?.leaveTo&&activeSnapshot?.elements.length){leaving=true;await tick();try{await Promise.race([threeHandle.leaveTo(flatPose()),new Promise(resolve=>setTimeout(resolve,700))]);}catch{/* The drawing appears without the way back. */}leaving=false;}
    }
    zoom=1;panX=0;panY=0;flatView=next;view=next;
  }
  function parentDelta(e:DesignElement,dx:number,dy:number):Point3{const world=view==='top'?[dx,dy,0]:view==='side'?[0,dx,dy]:[dx,0,dy];const matrix=worldMatrix(snapshot!,e.kind==='inscription'?e.surfaceElementId:e.kind==='machining'||e.kind==='slope'?e.hostElementId:e.parentId);const local=[0,1,2].map(col=>matrix[col]*world[0]+matrix[4+col]*world[1]+matrix[8+col]*world[2]);return e.kind==='inscription'?{xMm:mm(local[0]),yMm:'0',zMm:mm(local[1])}:{xMm:mm(local[0]),yMm:mm(local[1]),zMm:mm(local[2])};}
  function worldDelta(dx:number,dy:number):Point3{return view==='top'?{xMm:mm(dx),yMm:mm(dy),zMm:'0'}:view==='side'?{xMm:'0',yMm:mm(dx),zMm:mm(dy)}:{xMm:mm(dx),yMm:'0',zMm:mm(dy)};}
  function moveSelection(dx:number,dy:number,ids=selectedIds,coalesceKey=''){if(!snapshot||!ids.length)return;try{const deltaWorld=worldDelta(dx,dy);if(!selectionMoveOperations(snapshot,ids,deltaWorld).length){notice='In dieser Richtung ist keine unabhängige Lageänderung möglich. Die zugehörigen Bezugselemente im Formular bearbeiten.';return;}edit([{type:'move_selection',elementIds:[...ids],deltaWorld}],coalesceKey);}catch(problem){error=(problem as Error).message;}}
  function reflectCanvasSelection(showDetails:boolean){if(selected?.kind==='inscription')planningStep='design';else if(['review','output'].includes(planningStep))planningStep='geometry';tab='properties';if(showDetails)showSheet();}
  /** True while the last press began beside every element. After a drag the browser reports the click on the plan itself. */
  let pressedBeside=false;
  function startPointer(event:PointerEvent,id:string|null=null){if(event.button!==0)return;const again=!!id&&selectedIds.length===1&&selectedIds[0]===id;endGlide(canvas);if(mode==='move'&&id){if(event.shiftKey)select(id,event as unknown as MouseEvent);else if(!selectedIds.includes(id))selectedIds=multiSelect?[...selectedIds,id]:[id];tab='properties';if(isHistoric||!canEdit||activeSnapshot?.elements.find(e=>e.id===id)?.locked){reflectCanvasSelection(true);return;}}if(mode==='pan'||(mode==='move'&&id&&selectedIds.includes(id)&&!isHistoric&&canEdit&&!activeSnapshot?.elements.find(e=>e.id===id)?.locked)){canvas.setPointerCapture(event.pointerId);const matrix=canvas.getScreenCTM(),at=matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):null,origin=id&&at?designSnapOrigin(snapTargets,id,{xMm:mm(at.x),yMm:mm(-at.y)})??projection?.shapes.find(shape=>shape.elementId===id)?.points[0]??null:null;snapMarker=null;snapLabel='';drag={id:mode==='pan'?null:id,ids:mode==='pan'?[]:[...selectedIds],origin,startX:event.clientX,startY:event.clientY,dx:0,dy:0,originalPanX:panX,originalPanY:panY,again};event.preventDefault();event.stopPropagation();}}
  /** Lines to the points the dragged part is level with, each with its real distance. */
  function snapGuides(point:Point2,excluded:ReadonlySet<string>){
    const x=Number(point.xMm),y=Number(point.yMm);let upright:{x:number;y:number}|null=null,level:{x:number;y:number}|null=null;
    for(const target of snapTargets){if(excluded.has(target.elementId)||!('point'in target))continue;const px=Number(target.point.xMm),py=Number(target.point.yMm);
      if(Math.abs(px-x)<.02&&Math.abs(py-y)>.5&&(!upright||Math.abs(py-y)<Math.abs(upright.y-y)))upright={x:px,y:py};
      if(Math.abs(py-y)<.02&&Math.abs(px-x)>.5&&(!level||Math.abs(px-x)<Math.abs(level.x-x)))level={x:px,y:py};}
    return [upright,level].filter(item=>item!==null).map(item=>({from:item,to:{x,y},distance:Math.hypot(item.x-x,item.y-y)}));
  }
  function movePointer(event:PointerEvent){if(!drag||!canvas)return;const scale=vb.scale;let dx=(event.clientX-drag.startX)*scale,dy=-(event.clientY-drag.startY)*scale;if(!drag.id){byHand=true;panX=drag.originalPanX-dx;panY=drag.originalPanY+dy;return;}snapLabel='';snapMarker=null;if((snap||gridSnap)&&!event.altKey&&activeSnapshot&&drag.origin){const excluded=new Set(drag.ids.flatMap(id=>[...movingSnapElementIds(activeSnapshot!,id)])),result=findDesignSnap(snap?snapTargets:[],{xMm:mm(Number(drag.origin.xMm)+dx),yMm:mm(Number(drag.origin.yMm)+dy)},8*scale,excluded,gridSnap?Number(parseMillimetres(gridSize)??'10'):null);if(result){dx=Number(result.point.xMm)-Number(drag.origin.xMm);dy=Number(result.point.yMm)-Number(drag.origin.yMm);snapLabel=result.label;snapMarker={point:result.point,radius:6*scale,guides:result.kind==='grid'?[]:snapGuides(result.point,excluded)};}}drag={...drag,dx,dy};}
  function endPointer(event:PointerEvent){if(!drag)return;const current=drag;drag=null;snapLabel='';snapMarker=null;if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);if(event.type==='pointercancel')return;if(current.id){const clicked=Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<=4;reflectCanvasSelection(clicked);if(clicked&&current.again&&selected?.kind==='inscription'){writeText(selected.id);return;}if(!clicked&&(current.dx||current.dy))moveSelection(current.dx,current.dy,current.ids);}}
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
      const key=event.key.toLowerCase();
      if(key==='v'){event.preventDefault();mode='move';}
      if(key==='h'){event.preventDefault();mode='pan';}
      if(key==='t'){event.preventDefault();if(snapshot?.kind==='memorial')openLettering();else openMaterial();}
      if(key==='m'){event.preventDefault();openMeasures();}
      if(key==='a'&&canEdit&&!isHistoric){event.preventDefault();document.getElementById('studio-add-element')?.click();}
      if(key==='+'||key==='='){event.preventDefault();changeZoom(true);}
      if(key==='-'){event.preventDefault();changeZoom(false);}
      const nextView=({'1':'front','2':'side','3':'top','4':'3d'} as const)[key as '1'];if(nextView){event.preventDefault();void setView(nextView);}
    }
    if(event.key==='Escape'&&(selectedIds.length||addKind)){event.preventDefault();selectedIds=[];addKind='';}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&view!=='3d'&&!target?.closest('button,a,summary')&&selected&&!selected.locked&&!isHistoric){event.preventDefault();const amount=event.shiftKey?10:1;moveSelection(event.key==='ArrowLeft'?-amount:event.key==='ArrowRight'?amount:0,event.key==='ArrowDown'?-amount:event.key==='ArrowUp'?amount:0,selectedIds,`nudge:${view}:${selectedIds.join(',')}`);}
  }
  function changePosition(axis:'xMm'|'yMm'|'zMm',value:string){if(!selected)return;const n=parseMillimetres(value);if(n===null){error='Position bitte eindeutig in mm eingeben.';return;}const position='transform'in selected?selected.transform.position:'point'in selected?selected.point:null;if(position)edit([{type:'set_element_position',elementId:selected.id,position:{...position,[axis]:n}}]);}
  /** „Inschrift“ goes to the lettering on the stone, or begins one. */
  function openLettering(){
    const found=snapshot?.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition')??[];
    if(!found.length){if(canEdit&&!isHistoric)chooseAdd('inscription');return;}
    if(view==='side'||view==='top')void setView('front');
    // A second press goes on to the next text of the stone.
    const at=found.findIndex(e=>e.id===selectedIds[0]);selectedIds=[found[(at+1)%found.length]!.id];planningStep='design';void editSelection();
  }
  /** „Material“ opens the stones for the selected part, or for the first one that has a stone. */
  function openMaterial(){
    const fits=(e:DesignElement)=>e.kind==='stone_piece'||e.kind==='surface'||e.kind==='grave_border';
    const part=selectedElements.find(fits)??activeSnapshot?.elements.find(e=>fits(e)&&e.phase!=='demolition');
    if(!part){if(canEdit&&!isHistoric)chooseAdd(selectedPreset.firstElement==='room'&&!activeSnapshot?.elements.some(e=>e.kind==='room')?'room':'stone_piece');return;}
    selectedIds=[part.id];planningStep='design';void editMaterial();
  }
  /** „Maß“ opens the measures of the selected part, otherwise those of the stone or room itself. */
  function openMeasures(){
    if(!selected||selected.kind==='inscription'){const main=activeSnapshot?.elements.find(e=>activeSnapshot!.kind==='memorial'||selectedPreset.firstElement==='stone_piece'?e.kind==='stone_piece':e.kind==='room');if(!main){if(canEdit&&!isHistoric)chooseAdd(selectedPreset.firstElement);return;}selectedIds=[main.id];}
    void editSelection();
  }
  /** Writes on the stone itself. Protected or older texts open in the properties, where the reason stands. */
  let writingId=$state('');
  function writeText(id=selected?.id??''){const text=activeSnapshot?.elements.find(e=>e.id===id);if(text?.kind!=='inscription')return;if(!canEdit||isHistoric||text.locked||view==='3d'||!letteringProjection(activeSnapshot!,text,view)){void editSelection();return;}selectedIds=[id];planningStep='design';tab='properties';barAsked=false;if(phoneLayout)rightPanel=false;writingId=id;}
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
  async function repairIssue(raw:string,override?:{elementId:string|null;measureId:string|null}){const described=describeStudioIssue(activeSnapshot,raw),issue=override?.elementId?{...described,...override}:described;if(!issue.elementId)return;selectedIds=[issue.elementId];openInspector('properties');await tick();if(view!=='3d')fitSelection(1);const binding=activeSnapshot?.constraints.find(c=>raw.includes(c.id)||!!issue.measureId&&c.measureId===issue.measureId);if(binding)constraintOpen=true;await tick();const target=issue.measureId?document.querySelector<HTMLElement>(`[data-measure-id="${CSS.escape(issue.measureId)}"]`):binding?document.querySelector<HTMLElement>(`[data-constraint-id="${CSS.escape(binding.id)}"]`):document.querySelector<HTMLElement>('.inspector-body');if(target){let ancestor=target.parentElement;while(ancestor){if(ancestor instanceof HTMLDetailsElement)ancestor.open=true;ancestor=ancestor.parentElement;}await tick();}target?.scrollIntoView({block:'center',behavior:'smooth'});target?.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled)')?.focus();}
  const checkGroups=$derived(groupStudioIssues(activeSnapshot,validation,releaseValidation)),confirmIds=$derived(confirmableMeasureIds(checkGroups));
  const checkSummary=$derived.by(()=>{const items=checkGroups.flatMap(g=>g.items),presentation=items.filter(i=>i.gate==='presentation').length,production=items.filter(i=>i.gate!=='note').length;return `${presentation?`${presentation} ${presentation===1?'Punkt ist':'Punkte sind'} vor dem Zeigen zu klären.`:'Der Plan kann dem Kunden gezeigt werden.'} ${production?`${production} ${production===1?'Punkt ist':'Punkte sind'} vor der Fertigung zu klären.`:'Für die Fertigung ist nichts offen.'}`;});
  /** What the step „Prüfen“ counts: everything that has to be settled before production, no mere notes. */
  const openPoints=$derived(checkGroups.flatMap(g=>g.items).filter(i=>i.gate!=='note').length);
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
  let shareOpen=$state(false),assignOpen=$state(false),presenting=$state(false);
  async function presentationRoom(){await loadThree();return ThreePreview!;}
  function endPresentation(){presenting=false;void tick().then(()=>{if(document.activeElement===document.body)(document.getElementById('studio-start-presentation')??studioRoot?.querySelector<HTMLElement>('.studio-workflow [aria-current]'))?.focus({preventScroll:true});});}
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
<div class="studio-root" class:workbench={!!snapshot&&!!data.detail} class:studio-frame={!!snapshot&&!!data.detail} class:is-fullscreen={fullscreen} data-compact={compactWorkbench} data-sheet={sheetPanels} data-fullscreen-mode={fullscreenMode} bind:this={studioRoot} use:workbenchViewport={!!snapshot&&!!data.detail}>
{#if !data.detail}
  <div class="page-heading"><h1>Planungsstudio</h1></div>
  {#if projectCustomer}<div class="order-context"><span>{#if projectInquiry}Zur Anfrage <strong>{projectInquiry.title}</strong> von <strong>{projectCustomer.name}</strong>{:else}Planungen für <strong>{projectCustomer.name}</strong>{/if}</span>{#if projectInquiry}<a class="text-link" href={`/inquiries/${projectInquiry.id}`}>Zur Anfrage<Icon name="arrow" size={14}/></a>{/if}<a class="text-link" href={`/customers/${projectCustomer.id}`}>Zur Kundenübersicht<Icon name="arrow" size={14}/></a><a class="text-link" href="/studio">Alle Planungen</a></div>{/if}{#if projectOrder}<div class="order-context"><span>Planungen zu <strong>{projectOrder.name}</strong></span>{#if canViewOrders}<a class="text-link" href={`/orders/${projectOrder.id}`}>Zum Auftrag<Icon name="arrow" size={14}/></a>{/if}<a class="text-link" href="/studio">Alle Planungen</a></div>{/if}
  {#if error}<div class="notice danger" role="alert">{error}</div>{/if}
  {#snippet start()}<StudioStart bind:name={projectName} bind:kind={projectKind} bind:presetId={projectPresetId} bind:method={startMethod} bind:orderId bind:customerId bind:siteId bind:gravePlotId customer={projectCustomer} order={projectOrder} lookups={data.lookups} {canViewCustomers} {canEdit} {creating} morph={openingPlan} onstart={createProject}/>{/snippet}
  {#snippet plans()}<PlanGallery whole={createFirst||!!page.url.searchParams.get('after')} records={data.records} pictures={data.pictures} title={projectOrder?'Planungen zu diesem Auftrag':'Ihre Planungen'} search={data.summary?.projectSearch??''} hidden={{customer_id:projectCustomer?.id,order:projectOrder?.id}} reset={projectListHref} more={data.summary?.projectNext??null} empty={data.summary?.projectSearch?'Keine Planung zu diesem Namen gefunden. Ändern Sie den Suchbegriff.':projectOrder?'Zu diesem Auftrag gibt es noch keine Planung. Beginnen Sie oben mit dem ersten Entwurf.':'Hier erscheinen Ihre ersten Planungen. Legen Sie oben ein Projekt an.'}/>{/snippet}
  {#if createFirst}{@render start()}{@render plans()}{:else}{@render plans()}{@render start()}{/if}
  <section class="library-section"><h2>Objekte & Planungsbibliotheken</h2>{#if data.context?.permissions?.some(p=>p==='*'||p==='catalog'||p==='catalog.*')}<button class="btn" onclick={importStoneLibrary}>Steinbibliothek ergänzen</button>{/if}<p>Eigene Quellen, geprüfte Materialien und reale Herstellerfassungen vorbereiten.</p><div>{#each [['buildings','Gebäude'],['floors','Geschosse'],['rooms','Räume'],['materials','Materialien'],['material-versions','Materialstände'],['product-variants','Produktausführungen'],['product-versions','Produktstände'],['product-availability','Verfügbarkeitsauskünfte'],['product-assets','Herstellerdateien'],['fonts','80 Schriftreferenzen'],['glyph-library','Originalzeichen'],['edge-treatments','Kantenprofile'],['material-boards','Materialboards']] as [href,label]}<a href={`/${href}`}>{label}<Icon name="arrow" size={13}/></a>{/each}</div></section>
{:else if !snapshot}
  <div class="studio-loading"><Icon name="pen" size={32}/><h2>Planstand wird geladen</h2><p>{error||'Eine gültige, kanonische Planrevision ist Voraussetzung für die Bearbeitung.'}</p><a class="btn" href={projectListHref}>Zur Projektübersicht</a></div>
{:else}
  <StudioHeader name={data.detail.name??data.detail.title??'Planung'} listHref={projectListHref} {saveState} {lastSaved} revision={sourceRevision?.revision_number??sourceRevision?.version??baseVersion} variantName={variant?.name??'Variante'} manyVariants={variants.length>1} {fullscreen} readonly={isHistoric} busy={saving||!!outgoing} canUndo={!!history.length} canRedo={!!redo.length} canSave={!saving&&!!pending.length&&!conflict&&!isHistoric} onundo={undo} onredo={redoAction} onshare={()=>shareOpen=true} onsave={()=>{saveFailed=false;void save();}} onretry={()=>{saveFailed=false;error='';void save();}}>
    {#snippet steps()}<StudioWorkflow snapshot={snapshot!} presetId={data.detail?.workflow_preset} step={planningStep} openPoints={openPoints} onstep={choosePlanningStep}/>{/snippet}
  </StudioHeader>
  <div id="studio-project-menu" class="workbench-popover project-menu" popover="auto" data-workbench-popover bind:this={projectMenu} use:workbenchPopover={'studio-project-actions'}><div class="mobile-history"><button onclick={undo} disabled={!history.length||saving||!!outgoing||isHistoric}><Icon name="rotate-ccw" size={15}/>Rückgängig</button><button onclick={redoAction} disabled={!redo.length||saving||!!outgoing||isHistoric}><Icon name="refresh" size={15}/>Wiederholen</button>{#if pending.length&&!isHistoric}<button onclick={()=>projectAction(()=>void save())} disabled={saving||!!outgoing}>Jetzt speichern</button>{/if}</div>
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
  <div id="studio-add-menu" class="workbench-popover add-menu" popover="auto" data-workbench-popover bind:this={addMenu} use:workbenchPopover={'studio-add-element'}><h2>Was möchten Sie hinzufügen?</h2><div>{#each snapshot.kind==='memorial'?[['stone_piece','Stein / Sockel','Stele oder Sockel: Form, Außenmaße und Material'],['inscription','Inschrift','Wortlaut, Schrift und Platz auf dem Stein'],['grave_border','Einfassung','Die Begrenzung der Grabfläche'],['assembly','Baugruppe','Grababdeckung, Treppe oder Mauerabdeckung aus wenigen Maßen'],['catalog_object','Zubehör','Laterne, Vase, Kreuz oder ein Herstellerprodukt']]:[['room','Raum','Mit Innenmaßen oder vorhandenen Wänden'],['opening','Tür / Fenster','An eine vorhandene Wand setzen'],['bath_set','Bad einrichten','Gäste-WC, Duschbad oder Wannenbad mit einem Klick'],['assembly','Baugruppe','Treppe, Fensterbank, Arbeitsplatte oder Sockelleisten aus wenigen Maßen'],['stone_piece','Steinbauteil','Eine einzelne Platte frei anlegen'],['catalog_object','Ausstattung','Wanne, Becken, Armatur oder ein Herstellerprodukt'],['surface','Belagsfläche','Boden- oder Wandfläche mit Aufbau']] as [kind,name,hint]}<button aria-label={name+' '+hint} onclick={()=>chooseAdd(kind)} disabled={!canEdit||isHistoric}><Icon name="plus" size={17}/><span><strong>{name}</strong>{' '}<small>{hint}</small></span><Icon name="chevron" size={14}/></button>{/each}</div><details class="advanced-tools"><summary>Weitere Werkzeuge</summary><div>{#each snapshot.kind==='memorial'?[['group','Gruppe','Mehrere Bauteile gemeinsam ordnen'],['technical_note','Hinweis','Einen Ausführungshinweis ergänzen']]:[['wall','Wand','Eine zusätzliche Wand mit ihren Maßen'],['connection','Anschluss','Fuge, Anschluss oder technischer Bezug'],['machining','Bearbeitung','Bohrung, Ausschnitt, Nut oder Gehrung'],['clearance','Freifläche','Einen benötigten Abstand freihalten'],['slope','Gefälle','Höhenunterschied und Richtung festlegen'],['group','Gruppe','Mehrere Bauteile gemeinsam ordnen'],['technical_note','Hinweis','Einen Ausführungshinweis ergänzen']] as [kind,name,hint]}<button aria-label={name+' '+hint} onclick={()=>chooseAdd(kind)} disabled={!canEdit||isHistoric}><Icon name="plus" size={16}/><span><strong>{name}</strong>{' '}<small>{hint}</small></span></button>{/each}</div></details><button type="button" class="from-manufacturer" onclick={()=>{addMenu?.hidePopover();manufacturerOpen=true;}}><Icon name="file" size={17}/><span><strong>Aus Herstellerbibliothek</strong></span><Icon name="chevron" size={14}/></button></div>
  <div id="studio-variants-menu" class="workbench-popover variants-menu" popover="auto" data-workbench-popover use:workbenchPopover={'studio-variant-switch'} aria-label="Planvarianten"><h2>Varianten</h2><nav aria-label="Planvarianten">{#each variants as v}<a aria-current={v.id===snapshot.variantId?'page':undefined} href={'/studio/'+snapshot.planningProjectId+'?variant='+v.id}><span>{v.name??'Variante'}</span><small>{statuses[v.status]??'Entwurf'}</small></a>{/each}</nav><div class="popover-divider"></div><button type="button" onclick={()=>{document.getElementById('studio-variants-menu')?.hidePopover();openInspector('compare');}}>Varianten vergleichen</button>{#if canEdit}<button type="button" onclick={()=>{document.getElementById('studio-variants-menu')?.hidePopover();variantName='Variante '+(variants.length+1);openInspector('versions');}}>Neue Variante anlegen</button>{/if}</div>
  <div id="studio-help-menu" class="workbench-popover studio-help-menu" popover="auto" data-workbench-popover bind:this={helpMenu} use:workbenchPopover={'studio-more'} aria-label="Bedienhilfe"><h2>So geht’s</h2><ol><li><strong>Etwas hinzufügen</strong><p>„Hinzufügen“ in der Leiste unten zeigt die passenden Bauteile. Geben Sie bekannte Maße ein; offene Angaben lassen sich später ergänzen.</p></li><li><strong>Ein Teil antippen</strong><p>Seine Angaben öffnen sich rechts, am Handy über „Maße“, „Text“ oder „Angaben“. Ein Tipp daneben schließt sie wieder. „Bauteile“ unter „Mehr“ zeigt alles als Liste.</p></li><li><strong>Ändern und ansehen</strong><p>Maße eintippen oder das Teil ziehen. Neben dem Teil ziehen verschiebt nur Ihren Blick, das Mausrad oder zwei Finger vergrößern. „Rückgängig“ nimmt die letzte Änderung zurück.</p></li></ol><div class="keyboard-only"><h3>Tasten</h3><dl class="key-list">{#each [['V','Auswählen'],['H','Plan bewegen'],['A','Hinzufügen'],['T',snapshot.kind==='memorial'?'Inschrift':'Material'],['M','Maß'],['1 bis 4','Ansicht wechseln'],['+ und −','Vergrößern, verkleinern'],['0','Ganzen Plan zeigen'],['F','Auswahl groß zeigen'],['Eingabe','Angaben der Auswahl'],['Pfeile','1 mm verschieben, mit Umschalt 10 mm'],['Alt beim Ziehen','Ohne Einrasten'],['Strg Z','Rückgängig'],['Strg D','Auswahl duplizieren'],['Entf','Auswahl löschen'],['Strg S','Speichern'],['Strg K','Suite durchsuchen']] as [key,meaning]}<div><dt>{key}</dt><dd>{meaning}</dd></div>{/each}</dl></div></div>
  <div id="studio-more-menu" class="workbench-popover more-menu" popover="auto" data-workbench-popover bind:this={moreMenu} ontoggle={(event)=>moreOpen=event.newState==='open'} use:workbenchPopover={'studio-more'} aria-label="Mehr">
    <button id="studio-elements-toggle" type="button" aria-expanded={leftPanel} aria-controls="studio-elements-panel" onclick={()=>moreAction(toggleElementPanel)}><Icon name="list" size={20}/><span>Bauteile<small>Alles im Plan als Liste</small></span></button>
    <button type="button" aria-pressed={mode==='pan'} disabled={view==='3d'} onclick={()=>moreAction(()=>mode=mode==='pan'?'move':'pan')}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-2 6-6 6h-1c-2 0-3-1-4-2l-5-6a1.5 1.5 0 0 1 2-2l3 2"/></svg><span>Plan bewegen<small>Bauteile bleiben stehen, nur der Blick wandert</small></span></button>
    <button type="button" aria-pressed={mode==='select'} disabled={view==='3d'} onclick={()=>moreAction(()=>mode=mode==='select'?'move':'select')}><Icon name="lock" size={20}/><span>Nur auswählen<small>Schutz vor versehentlichem Verschieben</small></span></button>
    <button type="button" onclick={()=>moreAction(askForStep)}><Icon name="spark" size={20}/><span>KI für diesen Schritt<small>Schlägt nur vor, Sie entscheiden</small></span></button>
    <button type="button" aria-label={fullscreen?'Vollbild beenden':'Vollbild'} aria-pressed={fullscreen} onclick={()=>moreAction(()=>void toggleFullscreen())}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d={fullscreen?"M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5":"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"}/></svg><span>{fullscreen?'Vollbild beenden':'Vollbild'}</span></button>
    <button id="studio-help-toggle" type="button" aria-label="So geht's: Bedienhilfe öffnen" onclick={()=>moreAction(()=>helpMenu?.showPopover())}><Icon name="help" size={20}/><span>So geht’s<small>Bedienung und Tasten</small></span></button>
    <div class="popover-divider"></div>
    <label class="unit-choice"><span>Maßeinheit</span><select aria-label="Maßeinheit" value={units.unit} onchange={switchUnit}>{#each units.choices as unit}<option value={unit}>{unit}</option>{/each}</select></label>
    <h2 id="studio-display-title">Darstellung</h2><div role="group" aria-labelledby="studio-display-title">
      <label class="compact-check"><input type="checkbox" bind:checked={showDimensions} disabled={view==='3d'}/><span>Maße</span></label>
      {#if activeSnapshot?.kind==='room_plan'}<label class="compact-check"><input type="checkbox" bind:checked={axisDimensions} disabled={view==='3d'||!showDimensions}/><span>Achsmaße der Wände<small>Zusätzlich von Wandmitte zu Wandmitte, wie im Bauplan</small></span></label><label class="compact-check"><input type="checkbox" bind:checked={showWalls}/><span>Wände anzeigen</span></label>{/if}
      <label class="compact-check"><input type="checkbox" bind:checked={snap} disabled={view==='3d'}/><span>An Objekten fangen<small>Kanten und Bezugspunkte beim Ziehen treffen</small></span></label>
      <label class="compact-check"><input type="checkbox" bind:checked={gridSnap} disabled={view==='3d'}/><span>Am Raster einrasten<small>Unabhängig vom sichtbaren Raster</small></span></label>
      <label class="compact-check"><input type="checkbox" bind:checked={grid} disabled={view==='3d'}/><span>Raster anzeigen</span></label>
      <label class="inspector-label grid-width">Rasterweite ({units.unit})<LengthInput bind:value={gridSize} inputmode="decimal" disabled={view==='3d'}/></label>
    </div>
    <p class="popover-hint">Die Anzeige ändert keine Maße.{#if activeSnapshot?.kind==='room_plan'}{' '}Planmaße und Aufmaß werden getrennt geführt, Objekte ohne Originaldaten vereinfacht gezeigt.{/if}</p>
  </div>
  {#snippet selectionBar(inline:boolean)}{#if selected}<SelectionBar {inline} label={selected.label} count={selectedIds.length} kind={selected.kind} locked={selected.locked} editable={canEdit&&!isHistoric&&!selected.locked} canFit={view!=='3d'} canMove={view!=='3d'&&canEdit&&!isHistoric&&!selected.locked} hasMaterial={selectedIds.length===1&&selected.kind==='stone_piece'} canInscribe={selectedIds.length===1&&selected.kind==='stone_piece'&&activeSnapshot?.kind==='memorial'} oninscribe={openLettering} anchor={view==='3d'?null:selectionAnchor} dragging={!!drag?.id} onedit={()=>{if(selectedIds.length===1&&selected?.kind==='inscription')writeText();else void editSelection();}} onmaterial={()=>void editMaterial()} onnudge={(dx,dy)=>moveSelection(dx,dy,selectedIds,`nudge:${view}:${selectedIds.join(',')}`)} onremove={removeFromBar} onfit={fitSelection} onduplicate={duplicate} onclear={()=>selectedIds=[]}/>{/if}{/snippet}
  <div class="studio-workspace" style={`--dock:${dockHeight}px;--free-left:${insets.left}px;--free-right:${insets.right}px`}>
    {#if leftPanel}<WorkbenchPanel id="studio-elements-panel" side="left" title="Bauteile" overlay={phoneLayout} width={elementsWidth} closeLabel="Bauteile schließen" returnFocusId="studio-more" onclose={()=>leftPanel=false}><div class="element-panel"><div class="tree-tools"><input aria-label="Elemente suchen" bind:value={treeFilter} placeholder="Im Plan suchen …"/><select use:searchableSelect={selectedPhase} aria-label="Phase filtern" bind:value={selectedPhase}><option value="all">Alle Phasen</option><option value="existing">Bestand</option><option value="planned">Geplant</option><option value="demolition">Rückbau</option></select></div><div class="selection-tools"><label><input type="checkbox" bind:checked={multiSelect}/>Mehrfachauswahl</label><button type="button" onclick={()=>selectedIds=[]} disabled={!selectedIds.length}>Auswahl aufheben</button></div>{#if technicalElementCount}<label class="technical-elements-toggle"><input type="checkbox" bind:checked={showTechnicalElements}/>Technische Hilfselemente ({technicalElementCount})</label>{/if}<!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable plan elements must be reachable with the keyboard in Safari.) --><div class="element-tree" role="list" tabindex="0" aria-label="Elemente der Planung">{#each elements as element}<div role="listitem"><button class:selected={selectedIds.includes(element.id)} class:child={element.parentId!==snapshot.frames[0].id} class:subtle={element.kind==='dimension'||element.kind==='node'} onclick={(event)=>selectFromTree(element.id,event)}><Icon name={element.kind==='inscription'?'pen':element.kind==='group'?'box':element.kind==='technical_note'?'file':element.kind==='node'?'plus':'box'} size={15}/><span>{element.label}<small>{kindLabels[element.kind]}{element.phase==='existing'?' · Bestand':element.phase==='demolition'?' · Rückbau':''}</small></span>{#if element.locked}<Icon name="lock" size={12}/>{/if}</button></div>{:else}<div class="tree-empty" role="listitem"><p>{treeFilter?'Keine passenden Elemente.':'Dieser Plan ist noch offen.'}</p><span>Beginnen Sie mit einem Stein oder einem bemaßten Raum.</span></div>{/each}</div></div></WorkbenchPanel>{/if}
    <section class="canvas-panel" aria-label="Planansicht">
      <div class="drawing-area" bind:this={drawingArea}>{#if view==='3d'}{#if ThreePreview}<ThreePreview {slabPhoto} name={data.detail?.name??data.detail?.title??'Planung'} onkeepphoto={canEdit?keepPhoto:null} assistant={{available:!!data.integrations?.ai?.available}} materials={stoneMaterials} {showWalls} snapshot={activeSnapshot!} {selectedIds} resetKey={threeReset} insets={{left:insets.left,right:insets.right,bottom:insets.bottom}} entry={threeEntry} onentered={releaseDrawing} onhandle={(value:SceneHandle|null)=>threeHandle=value} assets={data.related?.assets??[]} glyphs={data.related?.glyphs??[]} navigationCommand={threeCameraCommand} onzoomchange={(value:number)=>threeZoom=value} onselect={(id:string)=>{select(id);showSheet();}}>{#snippet children()}{#if snapshot?.kind==='room_plan'}<button class="wall-visibility-tool" role="switch" aria-checked={showWalls} aria-label="Wände in 3D anzeigen" title={showWalls?'Wände ausblenden und in den Raum sehen':'Wände wieder einblenden'} onclick={()=>showWalls=!showWalls}><Icon name="box" size={17}/><span>Wände</span><span class="wall-visibility-state" aria-hidden="true">{showWalls?'Ein':'Aus'}</span></button>{/if}{/snippet}</ThreePreview>{:else}<div class="canvas-empty"><div class="canvas-empty-content"><Icon name="box" size={30}/><h3>{threeLoading?'3D wird geladen …':'3D-Ansicht nicht verfügbar'}</h3><p>Die übrigen Ansichten bleiben bearbeitbar.</p></div></div>{/if}

      {:else}<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (The focusable planning application implements canvas keyboard commands through onKeys; every element also has equivalent list and form access.) --><svg bind:this={canvas} {@attach planGestures({zoom:()=>zoom,begin:()=>{drag=null;snapLabel='';snapMarker=null;measureEdit=null;endGlide(canvas);},zoomTo:(wanted,at)=>{byHand=true;zoomTo(wanted,at);},panBy:(dx,dy)=>{byHand=true;panX-=dx*vb.scale;panY-=dy*vb.scale;}})} bind:clientWidth={canvasWidth} bind:clientHeight={canvasHeight} class:move-mode={mode==='move'} class:pan-mode={mode==='pan'} tabindex="0" viewBox={`${vb.x} ${vb.y} ${vb.width} ${vb.height}`} role="application" aria-label="Maßhaltiger Plan. Elemente auch in der Liste auswählen und im Formular bearbeiten." onkeydown={onKeys} onclick={event=>{if(pressedBeside&&event.target===event.currentTarget&&mode!=='pan'&&!multiSelect&&!event.shiftKey)selectedIds=[];}} onpointerdown={(event)=>{pressedBeside=event.target===event.currentTarget;startPointer(event);}} onpointermove={movePointer} onpointerup={endPointer} onpointercancel={()=>{drag=null;snapLabel='';snapMarker=null;}} onlostpointercapture={()=>{drag=null;snapLabel='';snapMarker=null;}}>
        <defs><pattern id="studio-grid" patternUnits="userSpaceOnUse" width={visibleGridStep} height={visibleGridStep}><circle cx="0" cy="0" r={pixelScale*.75} fill="#8d8473" fill-opacity=".34"/></pattern></defs>
        <PlanUnderlay snapshot={activeSnapshot!} {view} shapes={drawnShapes} {looks} {pixelScale} size={Math.max(bounds.width,bounds.height)} moving={drag?.ids.length?drag:null} paper={{x:bounds.minX-padding.x,y:-bounds.maxY-padding.y,width:extent.width,height:extent.height}}/>
        {#if view==='top'}{#each activeSnapshot?.elements??[] as reference}{#if reference.kind==='plan_reference'&&reference.previewDocumentId}{@const sourceMatrix=sourceSvgMatrix(activeSnapshot!,reference)}{#if sourceMatrix}<image href={`/api/v1/documents/${reference.previewDocumentId}/download?version=${reference.previewDocumentVersionId}&inline=1`} width={reference.widthPx} height={reference.heightPx} opacity={reference.opacity} transform={`matrix(${sourceMatrix.join(' ')})`} pointer-events="none"><title>{reference.label} · ungeprüfte Quellenreferenz</title></image>{/if}{/if}{/each}{/if}{#if grid}<rect x={vb.x} y={vb.y} width={vb.width} height={vb.height} fill="url(#studio-grid)" pointer-events="none"/>{/if}
        {#each drawnShapes as shape}{@const isSelected=selectedIds.includes(shape.elementId)}{@const dragging=drag?.ids.includes(shape.elementId)}
          <g transform={dragging?`translate(${drag!.dx} ${-drag!.dy})`:undefined} class:chosen-shape={isSelected} class:secondary-shape={shape.secondary} class={`plan-shape kind-${shape.kind}`} role="button" tabindex={shape.secondary?-1:0} aria-hidden={shape.secondary?true:undefined} aria-label={`${shape.label}, ${kindLabels[shape.kind]}`} aria-pressed={isSelected} onclick={(event)=>{if(mode==='select'){select(shape.elementId,event);showSheet();}}} oncontextmenu={(event)=>{if(phoneLayout)return;event.preventDefault();select(shape.elementId);barAsked=true;}} onkeydown={(event)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select(shape.elementId,event);showSheet();}}} onpointerdown={(event)=>startPointer(event,shape.elementId)}>
            {#if shape.kind==='wall'&&shape.points.length>2}<path class="wall-hit" d={path(shape)} fill="none" stroke="none" stroke-width={pixelScale*(compactWorkbench?26:10)} pointer-events="stroke" aria-hidden="true"/>{/if}
            {#if shape.points.length===1}<circle cx={shape.points[0].xMm} cy={-Number(shape.points[0].yMm)} r={pixelScale*4} fill={isSelected?'#24594a':'#fbfaf8'} stroke="#24594a" stroke-width={pixelScale*1.25}/>{:else}<PlanBody snapshot={activeSnapshot!} element={elementById.get(shape.elementId)} {shape} {view} d={path(shape)} look={looks.get(shape.elementId)??null} selected={isSelected&&shape.kind!=='room'} {pixelScale} joints={!shape.secondary&&tileJoints.has(shape.elementId)?tileJoints.get(shape.elementId)!.map(([x1,y1,x2,y2])=>`M${x1} ${-y1}L${x2} ${-y2}`).join(''):null}/>{/if}
          </g>
        {/each}
        {#each drawnShapes.filter(shape=>shape.kind==='room'&&!shape.secondary&&selectedIds.includes(shape.elementId)) as shape}<path d={path(shape)} fill="none" stroke="#315c4c" stroke-width={pixelScale*1.8} pointer-events="none" aria-hidden="true" transform={drag?.ids.includes(shape.elementId)?`translate(${drag.dx} ${-drag.dy})`:undefined}/>{/each}
        {#each heightLines as line (line.wallId+line.heightMm)}<g class="height-line" pointer-events="none"><path d={line.segments.map(([a,b])=>`M${a[0]} ${-a[1]}L${b[0]} ${-b[1]}`).join('')} fill="none" stroke="#6f7a72" stroke-width={pixelScale*1.1} stroke-dasharray={`${pixelScale*9} ${pixelScale*5}`}/>{#each line.segments.slice(0,1) as [a,b]}{@const flip=b[0]<a[0]-.5||Math.abs(b[0]-a[0])<=.5&&b[1]<a[1]}{@const from=flip?b:a}{@const to=flip?a:b}<text transform={`translate(${from[0]} ${-from[1]}) rotate(${-Math.atan2(to[1]-from[1],to[0]-from[0])*180/Math.PI})`} x={pixelScale*10} y={-pixelScale*5} font-size={pixelScale*11.5} fill="#56605a" paint-order="stroke" stroke="#f0f0e9" stroke-width={pixelScale*3} stroke-linejoin="round">{ceilingGuideLabel(line)}</text>{/each}</g>{/each}
        {#if showDimensions}<PlanMeasures dimensions={drawnDimensions} {pixelScale} text={dimensionName} spoken={dimension=>dimension.label+': '+lengthLabel(dimension.valueMm,units.unit)+' '+units.unit} along={labelAlongLine} fixed={measureReason} editing={measureEdit?measureEdit.dimension.elementId+measureEdit.dimension.label:null} coarse={compactWorkbench} onpick={pickMeasure}/>{/if}
        {#each activeSnapshot!.elements.filter(e=>e.kind==='inscription'&&e.phase!=='demolition') as element}{#if element.kind==='inscription'}<g transform={drag?.ids.includes(element.id)?`translate(${drag.dx} ${-drag.dy})`:undefined}><LetteringPreview snapshot={activeSnapshot!} {element} {view} selected={selectedIds.includes(element.id)} {pixelScale} writing={writingId===element.id} onwrite={()=>writeText(element.id)} onselect={event=>{if(mode==='select'){select(element.id,event);showSheet();}}} onpointerdown={event=>startPointer(event,element.id)}/></g>{/if}{/each}
        {#each (projection?.texts??[]).filter(item=>activeSnapshot?.elements.find(e=>e.id===item.elementId)?.kind!=='inscription') as item,index}<g transform={drag?.ids.includes(item.elementId)?`translate(${drag.dx} ${-drag.dy})`:undefined} role="button" tabindex="0" aria-label={`Inschrift / Hinweis ${index+1}: ${item.text}`} onclick={(event)=>{if(mode==='select'){select(item.elementId,event);showSheet();}}} onkeydown={(event)=>{if(event.key==='Enter'){select(item.elementId,event);showSheet();}}} onpointerdown={(event)=>startPointer(event,item.elementId)} class="text-anchor"><circle cx={item.point.xMm} cy={-Number(item.point.yMm)} r={vb.width/100} fill={selectedIds.includes(item.elementId)?'#315c4c':'#fff'} stroke="#315c4c" stroke-width={vb.width/900}/><text x={item.point.xMm} y={-Number(item.point.yMm)+vb.width/320} text-anchor="middle" font-size={vb.width/110} fill={selectedIds.includes(item.elementId)?'#fff':'#315c4c'}>{index+1}</text></g>{/each}
        {#if snapMarker}<g class="snap-marker" pointer-events="none" aria-hidden="true">{#each snapMarker.guides as guide}{@const words=distanceLabel(guide.distance,units.unit)}{@const wide=dimensionLabelWidth(words)*15/13+12}<path d={`M${guide.from.x} ${-guide.from.y}L${guide.to.x} ${-guide.to.y}`} fill="none" stroke="#24594a" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/><g transform={`translate(${(guide.from.x+guide.to.x)/2} ${-(guide.from.y+guide.to.y)/2})`}><rect x={-wide/2*pixelScale} y={-12*pixelScale} width={wide*pixelScale} height={24*pixelScale} rx={4*pixelScale} fill="#24594a"/><text y={5.3*pixelScale} text-anchor="middle" font-size={15*pixelScale} font-weight="600" fill="#fff">{words}</text></g>{/each}<circle cx={snapMarker.point.xMm} cy={-Number(snapMarker.point.yMm)} r={snapMarker.radius} fill="#fff" stroke="#315c4c" stroke-width="2" vector-effect="non-scaling-stroke"/><path d={`M${Number(snapMarker.point.xMm)-snapMarker.radius*1.5} ${-Number(snapMarker.point.yMm)}h${snapMarker.radius*3}M${snapMarker.point.xMm} ${-Number(snapMarker.point.yMm)-snapMarker.radius*1.5}v${snapMarker.radius*3}`} fill="none" stroke="#315c4c" stroke-width="1.5" vector-effect="non-scaling-stroke"/></g>{/if}
      </svg>
      {#if !snapshot.elements.length}<div class="canvas-empty"><div class="canvas-empty-content"><h2>{selectedPreset.id==='memorial_existing'?'Den vorhandenen Stein erfassen':snapshot.kind==='memorial'?'Welche Maße hat der Stein?':selectedPreset.firstElement==='room'?'Welche Maße hat der Raum?':'Welche Maße hat das Bauteil?'}</h2><p>{selectedPreset.id==='memorial_existing'?'Beginnen Sie mit den bekannten Maßen. Neue Inschrift und bestehende Schrift bleiben getrennt.':snapshot.kind==='memorial'?'Breite, Höhe und Stärke genügen für den Anfang. Alles lässt sich später ändern.':selectedPreset.firstElement==='room'?'Die Innenmaße genügen für den Anfang. Alles lässt sich später ändern.':selectedPreset.hint+'. Unbekannte Maße bleiben offen.'}</p><button class="btn primary" onclick={()=>addKind=selectedPreset.firstElement} disabled={!canEdit}><Icon name="plus" size={16}/>{selectedPreset.id==='memorial_existing'?'Bestand erfassen':snapshot.kind==='memorial'?'Ersten Stein anlegen':selectedPreset.firstElement==='room'?'Raum anlegen':'Steinbauteil anlegen'}</button></div></div>{/if}
      {/if}
      {#if measureEdit&&view!=='3d'&&activeSnapshot}{#key measureEdit}{@const place=onSurface(vb,measureEdit.x,measureEdit.y)}<MeasureEntry name={measureName(activeSnapshot,measureEdit.dimension)} valueMm={measureEdit.dimension.valueMm} unit={units.unit} reason={measureReason(measureEdit.dimension)} x={place.x} y={place.y} width={canvasWidth-insets.right} height={canvasHeight-insets.bottom} oncommit={typeMeasure} onnext={nextMeasure} onclose={closeMeasure}/>{/key}{/if}
      {#if writingId&&view!=='3d'&&activeSnapshot}{@const text=activeSnapshot.elements.find(e=>e.id===writingId)}{#if text?.kind==='inscription'}<InscriptionEntry snapshot={activeSnapshot} element={text} {view} placed={vb} ontext={exactText=>edit([{type:'set_inscription_text',elementId:text.id,exactText}])} onclose={()=>{const id=writingId;writingId='';if(document.activeElement===document.body||document.activeElement instanceof HTMLTextAreaElement)void tick().then(()=>[...(canvas?.querySelectorAll<SVGGElement>('.lettering-preview')??[]).values()].find(node=>node.getAttribute('aria-pressed')==='true'&&id)?.focus({preventScroll:true}));}}/>{/if}{/if}
      {#if stoneCompare&&activeSnapshot?.elements.some(e=>e.id===stoneCompare!.elementId)}{@const compared=stoneCompare}<StoneCompare snapshot={activeSnapshot!} elementId={compared.elementId} pair={compared.pair} materials={stoneMaterials} current={(()=>{const part=activeSnapshot!.elements.find(e=>e.id===compared.elementId);return part?.kind==='stone_piece'?part.materialSpecVersionId:'';})()} editable={canEdit&&!isHistoric} onclose={()=>stoneCompare=null} onchoose={id=>{edit([{type:'set_stone_spec',elementId:compared.elementId,materialSpecVersionId:id}]);stoneCompare=null;}}/>{/if}
      {#if namedStone&&snapshot.elements.length}<button type="button" class="stone-name" class:open={namedStone.open} onclick={()=>{selectedIds=[namedStone.id];openMaterial();}} title={namedStone.open?'Stein auswählen':'Stein wechseln'}><span class="stone-chip" style={namedStone.look?`background-color:${namedStone.look.tile.color};${namedStone.look.tile.path?`background-image:url('${namedStone.look.tile.path}')`:''}`:''} aria-hidden="true"></span><span><strong>{namedStone.open?'Stein noch offen':namedStone.name}</strong>{#if namedStone.finish}<small>{namedStone.finish}</small>{/if}</span></button>{/if}
      {#if selected&&!phoneLayout&&(!sheetOpen||barAsked)}<div class="beside-part">{@render selectionBar(false)}</div>{/if}
      </div>
      <div class="stage-messages">
        {#if isHistoric}<div class="stage-message history" role="status"><Icon name="clock" size={20}/><p><strong>Früherer Stand.</strong> Diese Ansicht lässt sich nicht verändern.</p><div class="message-actions"><button type="button" onclick={()=>{variantName='Fortschreibung';void createVariant(historicalId);}}>Als neue Variante bearbeiten</button><button type="button" onclick={()=>historicalId=''}>Zum aktuellen Stand</button></div></div>{/if}
        {#if conflict}<div class="stage-message danger" role="alert"><Icon name="alert" size={20}/><p><strong>Es gibt einen neueren Stand.</strong> {conflict.message??'Ihr Entwurf wurde nicht überschrieben.'}</p><div class="message-actions"><button type="button" onclick={()=>{variantName='Konfliktkopie';void createVariant(baseRevisionId);}}>Getrennte Variante anlegen</button><button type="button" onclick={downloadLocal}>Lokalen Entwurf herunterladen</button><button type="button" onclick={()=>location.reload()}>Aktuellen Serverstand öffnen</button></div></div>{/if}
        {#if error}<div class="stage-message danger" role="alert"><Icon name="alert" size={20}/><p>{describeStudioIssue(activeSnapshot,error).message}</p><button type="button" class="dismiss" aria-label="Fehlermeldung schließen" onclick={()=>error=''}><Icon name="close" size={18}/></button></div>{/if}
        {#if notice}<div class="stage-message" role="status"><Icon name="check" size={20}/><p>{notice}</p><button type="button" class="dismiss" aria-label="Hinweis schließen" onclick={()=>notice=''}><Icon name="close" size={18}/></button></div>{/if}
        {#if !localAvailable}<div class="stage-message warning" role="status"><Icon name="alert" size={20}/><p>Dieser Browser sichert keine Zwischenstände. Bitte vor dem Schließen speichern.</p></div>{/if}
        {#if assistantReply}<div class="stage-message" role="status"><Icon name="spark" size={20}/><p><strong>{assistantReply.kind==='proposal'?'Änderungsvorschlag liegt vor':'Kein Änderungsvorschlag – nur Hinweise'}</strong> {assistantReply.kind==='proposal'?'Im Assistenten ansehen und dann übernehmen oder verwerfen. Bis dahin bleibt der Plan unverändert.':'Die Antwort ändert nichts am Plan.'}</p><button type="button" class="dismiss" aria-label="Hinweis zur KI-Antwort ausblenden" onclick={()=>studioAssistantReply.set(null)}><Icon name="close" size={18}/></button></div>{/if}
      </div>
    </section>
    {#if selected&&phoneLayout}<div class="phone-selection">{@render selectionBar(true)}</div>{/if}
    <StudioTools memorial={snapshot.kind==='memorial'} {view} tool={mode==='pan'?'pan':'select'} zoom={view==='3d'?threeZoom:zoom} editable={canEdit&&!isHistoric} {moreOpen} bind:height={dockHeight} letteringActive={false} waiting={threeLoading} canUndo={!!history.length&&!saving&&!outgoing&&!isHistoric} onview={next=>void setView(next)} onpreview={()=>void loadThree().catch(()=>{})} onselect={()=>mode=mode==='select'?'select':'move'} onlettering={snapshot.kind==='memorial'?openLettering:openMaterial} onmeasure={openMeasures} onzoom={changeZoom} onfit={fit} onundo={undo}/>
    {#if sheetOpen}<WorkbenchPanel id="studio-properties-panel" side="right" title={inspectorTitle} overlay={phoneLayout} width={sheetWidth} closeLabel="Eigenschaften schließen" returnFocusId="studio-more" onclose={closeSheet}><div class="inspector">
      {#if tab==='properties'}{#if selected}{#key selected.id}<div class="inspector-body"><p class="inspector-kind">{pieceWords??kindLabels[selected.kind]}{selected.phase==='existing'?', Bestand':''}</p>{#if selectedIds.length>1}<p class="field-hint">{selectedIds.length} Elemente ausgewählt. Gemeinsame Aktionen betreffen die gesamte Auswahl; Einzelangaben unten gelten für {selected.label}.</p>{/if}{#if selectedIds.length>1}<SelectionMoveEditor snapshot={activeSnapshot!} {selectedIds} disabled={!canEdit||isHistoric||selectedElements.some(e=>e.locked)} onchange={edit}/>{/if}{#if selected.kind==='room'}<RoomSizeEditor snapshot={activeSnapshot!} room={selected} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric||selected.locked}/><CeilingSlopeEditor snapshot={activeSnapshot!} room={selected} disabled={!canEdit||isHistoric||selected.locked} onchange={edit} onselect={id=>{selectedIds=[id];}}/>{#if selectedIds.length===1}<details class="placement-details"><summary>Raum versetzen</summary><SelectionMoveEditor snapshot={activeSnapshot!} {selectedIds} disabled={!canEdit||isHistoric||selected.locked} onchange={edit}/></details>{/if}{/if}{#if selected.locked}<div class="inspector-info"><Icon name="lock" size={15}/>Dieses Element ist gesperrt.{selected.kind==='inscription'?' Bestehende Schrift bleibt geschützt.':''}</div>{/if}
        <fieldset disabled={!canEdit||isHistoric||selected.locked}>{#if selected.kind==='dimension'}<div class="inspector-section"><h3>Bauteilmaß und Quellenbezug</h3><MeasurementField snapshot={activeSnapshot!} measureId={selected.measureId} label={selected.label} elementId={selected.id} field="measureId" evidence={data.related?.documents??[]} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/><p class="field-hint">{selected.mode==='reference'?'Dieses Referenzmaß stammt aus der Geometrie.':'Ein treibendes Maß bindet die zugeordneten Bauteilbezüge.'}</p></div>{/if}{#if selected.kind==='plan_reference'}<div class="inspector-section"><h3>Versionierter Quellplan</h3><p class="field-hint">Seite {selected.pageIndex+1} · {selected.sourceKind} · {selected.sourceHash.slice(0,16)}…</p><button class="btn small" onclick={()=>{sourceReferenceId=selected.id;sourcePlanOpen=true;}}>Quelle und Kalibrierung öffnen</button></div>{/if}{#if selected.kind==='stone_piece'}<div class="inspector-section"><h3>Außenmaße & Material</h3>{#each activeSnapshot!.elements.filter(e=>e.kind==='dimension'&&e.mode==='driving'&&e.refs.some(r=>r.elementId===selected!.id)) as dim}{#if dim.kind==='dimension'}<MeasurementField snapshot={activeSnapshot!} measureId={dim.measureId} label={dim.refs[0]?.feature==='width'?(selected.purpose==='memorial'||selected.purpose==='base'?'Breite':'Länge'):(selected.purpose==='memorial'||selected.purpose==='base'||selected.purpose==='wall'?'Höhe':'Tiefe')} elementId={dim.id} field="measureId" evidence={data.related?.documents??[]} onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} disabled={!canEdit||isHistoric}/>{/if}{/each}<MeasurementField snapshot={activeSnapshot!} measureId={selected.thicknessMeasureId} label={isBaseStone(activeSnapshot!,selected)?'Tiefe':'Materialstärke'} elementId={selected.id} field="thicknessMeasureId" onchange={edit} actorId={data.user?.id??''} canConfirm={canRelease} evidence={data.related?.documents??[]} disabled={!canEdit||isHistoric}/>{#if activeSnapshot!.kind==='memorial'&&(selected.purpose==='memorial'||selected.purpose==='base')}<StackOption snapshot={activeSnapshot!} elementId={selected.id} disabled={!canEdit||isHistoric} onchange={edit}/>{/if}<label class="inspector-label" for="stone-material">Naturstein / Material</label><MaterialPicker id="stone-material" materials={stoneMaterials} value={selected.materialSpecVersionId.startsWith('unassigned')?'':selected.materialSpecVersionId} onpreview={material=>stonePreview=material?{elementId:selected!.id,material}:null} oncompare={pair=>{stoneCompare={elementId:selected!.id,pair};if(phoneLayout)rightPanel=false;}} onchange={value=>edit([{type:'set_stone_spec',elementId:selected!.id,materialSpecVersionId:value||'unassigned:material'}])}/></div><div class="inspector-section">{#key selected.id}<StoneWorkEditor stone={selected} material={(stoneMaterials).find((m:any)=>m.id===(selected?.kind==='stone_piece'?selected.materialSpecVersionId:null))} disabled={!canEdit||isHistoric||selected.locked} onchange={edit}/>{/key}</div><div class="inspector-section"><details class="placement-details"><summary>Fertigung: Maserung, Rohplatte & Freigabeprofile</summary><label class="inspector-label">Maserungsrichtung (Grad)<input inputmode="decimal" value={selected.grainDirectionDeg??''} onchange={(event)=>edit([{type:'set_stone_spec',elementId:selected!.id,grainDirectionDeg:event.currentTarget.value?event.currentTarget.value.replace(',','.'):null}])}/></label><label class="inspector-label">Rohplatte / Charge<select use:searchableSelect={selected.stockItemId??''} value={selected.stockItemId??''} onchange={(event)=>edit([{type:'set_stone_spec',elementId:selected!.id,stockItemId:event.currentTarget.value||null}])}><option value="">Nicht zugeordnet</option>{#each stockItems as stock}<option value={stock.id}>{stock.name}</option>{/each}</select></label><h3>Freigegebene Kantenprofile</h3>{#key selected.id}<EdgeTreatmentEditor stone={selected} treatments={edgeTreatments} onchange={edit}/>{/key}</details><div class="inspector-actions"><button class="btn small" onclick={()=>addKind='machining'}>Ausschnitt / Bearbeitung ergänzen</button>{#if snapshot.kind==='memorial'}<button class="btn small" onclick={()=>addKind='inscription'}>Inschrift ergänzen</button>{/if}</div></div>{/if}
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
      {:else if tab==='images'}<div id="studio-presentations" class="inspector-body presentation-inspector"><section class="presentation-start"><p>Der ganze Bildschirm für das Stück: Ansichten, Inschrift, Stein und Maße nacheinander. Prüfpunkte bleiben hier.</p><button id="studio-start-presentation" type="button" class="btn primary" disabled={!activeSnapshot?.elements.length} onclick={()=>presenting=true}>Präsentation starten</button></section><section><h3>Kunden zeigen</h3><p class="field-hint">Ein Link öffnet diese Planung in 3D, nur zum Ansehen und ohne Anmeldung.</p><button class="btn small" onclick={()=>shareOpen=true}><Icon name="link" size={15}/>Link erstellen</button></section>
        {#if canQuote}<section><h3>Angebot</h3><p class="field-hint">Steine, Beläge, Inschriften und Produkte dieses Plans werden zu bearbeitbaren Positionen.</p><button class="btn small" onclick={()=>void startQuote()} disabled={saving||!!conflict}><Icon name="file" size={15}/>Angebot erstellen</button></section>{/if}
        <section><h3>Bilder</h3>{#if planImages.length}<div class="plan-images">{#each planImages as image}<a href={`/api/v1/documents/${image.id}/download?inline=1`} target="_blank" rel="noreferrer"><img src={`/api/v1/documents/${image.id}/download?inline=1`} alt={image.name} loading="lazy"/></a>{/each}</div>{/if}{#if waitingImages}<p class="field-hint" role="status">{waitingImages===1?'Ein Bild wird':waitingImages+' Bilder werden'} noch geprüft.</p>{/if}<p class="field-hint">Fotos aus der 3D-Ansicht zeigen genau diesen Planstand. Eine KI-Ausarbeitung ist freier und kostet je Bild.</p><button class="btn small" onclick={()=>{void setView('3d');if(compactWorkbench)rightPanel=false;notice='In der 3D-Ansicht den Blick wählen und „Foto erstellen“ antippen.';}}><Icon name="camera" size={15}/>Foto aus 3D</button><button class="btn small" onclick={()=>openVisualization()} disabled={!canEdit||isHistoric}>Fotorealistisches Bild erstellen</button><button class="btn small" onclick={()=>openVisualization('photo')} disabled={!canEdit||isHistoric}><Icon name="image" size={15}/>Foto bearbeiten</button><details class="presentation-advanced"><summary>Bestandsinschrift schützen</summary><p class="field-hint">Für die verbindliche Kundenfassung bestehende Schrift über geprüfte Originalpixel erhalten.</p><button class="btn small" onclick={openComposite} disabled={!canEdit||isHistoric}>Konzeptbild mit geschütztem Bestand</button></details></section>
        <section><h3>Planungsunterlagen</h3><p class="field-hint">PDF aus dem gespeicherten Stand mit Ansichten, Maßen, Material und der Inschrift in der gewählten Schrift.</p><fieldset class="pdf-audience"><legend>Fassung</legend><label><input type="radio" name="studio-pdf-audience" value="customer" bind:group={pdfAudience}/><span>Kundenansicht<small>„Entwurf zur Abstimmung“ ohne interne Prüfliste und Stückliste</small></span></label><label><input type="radio" name="studio-pdf-audience" value="internal" bind:group={pdfAudience}/><span>Intern<small>Mit Stückliste, Inschriftenspezifikation und Prüfstand</small></span></label></fieldset>{#if pdfAudience==='internal'&&activeSnapshot?.elements.some(e=>e.kind==='wall')}<label class="compact-check"><input type="checkbox" bind:checked={pdfAxes}/><span>Achsmaße mitdrucken<small>Zusätzlich zu den Innenmaßen, von Wandmitte zu Wandmitte</small></span></label>{/if}<button class="btn small primary" onclick={()=>exportPlan('pdf',pdfAudience)} disabled={saving||exporting||!!conflict}><Icon name="download" size={15}/>{pdfAudience==='customer'?'Kunden-PDF herunterladen':'Internes PDF herunterladen'}</button></section>
        <section><h3>Dateien für Werkstatt und CAD</h3><ul class="file-list">{#each [['cutlist','Werkliste','Maße, Kanten, Gewichte für Excel (CSV)'],['dxf','Bauteile 1:1','Umrisse und Ausschnitte in mm für Säge und CAD (DXF)'],['svg','Ansicht als Vektor','Aktuelle Ansicht zum Weiterzeichnen (SVG)'],['bom','Stückliste exportieren','Vollständige Daten für andere Programme (JSON)']] as [kind,name,hint]}<li><button type="button" onclick={()=>exportPlan(kind)} disabled={saving||exporting||!!conflict}><Icon name="download" size={16}/><span><strong>{name}</strong><small>{hint}</small></span></button></li>{/each}<li><button type="button" onclick={()=>{void setView('3d');if(compactWorkbench)rightPanel=false;notice='Unter der 3D-Ansicht „3D-Datei“ öffnen und das Format wählen.';}}><Icon name="box" size={16}/><span><strong>3D-Modell</strong><small>GLB, USDZ für iPhone, OBJ und STL</small></span></button></li></ul></section>
        <details class="presentation-advanced"><summary>Ansichten vom Renderdienst</summary><p class="field-hint">Benötigt einen eingerichteten Renderdienst. Die Modelldarstellung gibt die gespeicherte Geometrie wieder.</p><label class="inspector-label">Auflösung<select use:searchableSelect={renderProfile} bind:value={renderProfile}><option value="preview">Kundenansicht · 1440 × 1080</option><option value="final">Finale Ansicht · 3840 × 2880</option></select></label><button class="btn small" onclick={requestRender} disabled={isHistoric||renderRequestBusy}>{renderRequestBusy?'Wird angefordert …':'Renderauftrag anfordern'}</button><button class="btn small" onclick={refreshRenderStatus} disabled={renderStatusBusy}>{renderStatusBusy?'Wird aktualisiert …':'Renderstatus aktualisieren'}</button>{#each renderJobs as job}<div class="render-record"><strong>{job.profile==='concept'?'Geschütztes Konzeptbild':job.profile==='final'?'Finale Ansicht':'Kundenansicht'}</strong><span>{job.status==='completed'?'Fertig':job.status==='running'?'Wird berechnet':job.status==='pending'?'Wartet':job.status==='unavailable'?'Dienst fehlt':job.status==='failed'?'Prüfung erforderlich':job.status}</span><small>{job.revision_id===baseRevisionId?'Aktueller Planstand':'Früherer Planstand'}</small>{#if job.last_error}<p>{job.last_error}</p>{/if}</div>{/each}{#each renderArtifacts as artifact}<a data-sveltekit-reload class="render-record" href={`/api/v1/documents/${artifact.document_id}/download${artifact.document_version_id?'?version='+artifact.document_version_id:''}`} target="_blank" rel="noreferrer"><strong>Gespeicherte Ansicht · {artifact.width_px} × {artifact.height_px} px</strong><small>{artifact.revision_id===baseRevisionId?'Aktueller Planstand':'Früherer Planstand'} · {artifact.kind==='protected_composite'?'Konzept · Originalpixel geschützt':artifact.accuracy==='verified_geometry'?'Geprüfte Plangeometrie':'Modelldarstellung'}</small></a>{/each}</details></div>{:else if tab==='checks'}<div class="inspector-body"><p class="field-hint">{checkSummary} Der Entwurf bleibt bearbeitbar.</p>{#if confirmIds.length&&canRelease&&canEdit&&!isHistoric}<div class="bulk-confirm">{#if bulkConfirmOpen}<p>{confirmIds.length} bekannte Wunschmaße als fachlich bestätigt markieren? Die Bestätigung wird mit Ihrem Namen auf dem Server an diesen Planstand gebunden.</p><div class="inspector-actions"><button class="btn small primary" onclick={confirmAllMeasures} disabled={saving||!!conflict}><Icon name="check" size={15}/>Jetzt bestätigen</button><button class="btn small" onclick={()=>bulkConfirmOpen=false}>Abbrechen</button></div>{:else}<button class="btn small" onclick={()=>bulkConfirmOpen=true} disabled={saving||!!conflict}><Icon name="check" size={15}/>Alle Wunschmaße als bestätigt markieren ({confirmIds.length})</button>{/if}</div>{/if}{#each checkGroups as group (group.key)}<section class="check-group" aria-label={`${group.label}: ${gateLabels[group.gate]}`}><header><h3>{group.label}</h3><span class="gate-chip" data-gate={group.gate}>{gateLabels[group.gate]}</span></header>{#each group.items as item,index (index)}<div class="check-item" class:neutral={item.gate==='note'}><Icon name={item.gate==='note'?'help':'alert'} size={15}/><div><p>{item.text}</p>{#if item.elementId}<button class="text-button" onclick={()=>repairIssue(item.raw,{elementId:item.elementId,measureId:item.measureId})}>{item.measureId?`${item.fieldLabel??'Maß'} bearbeiten`:'Bauteil öffnen'}</button>{/if}</div></div>{/each}</section>{:else}<p class="field-hint">Keine offenen Punkte.</p>{/each}<div class="inspector-section"><h3>Freigaben sind getrennt</h3><p class="field-hint">Kundenbestätigung von Text oder Gestaltung ersetzt keine technische Fachprüfung oder Genehmigung.</p><button class="btn small" onclick={()=>approvalOpen=!approvalOpen} disabled={isHistoric}>Zustimmung dokumentieren</button>{#if approvalOpen}<form class="approval-form" onsubmit={approve}><label class="inspector-label">Art<select use:searchableSelect={approvalKind} bind:value={approvalKind}><option value="design">Gestaltung</option><option value="inscription">Wörtliche Inschrift</option><option value="technical">Technische Prüfung</option></select></label><label class="inspector-label">Konkrete Erklärung<textarea bind:value={statement} required rows="4" placeholder="Prüfumfang und Nachweis für genau diese Revision"></textarea></label><button class="btn small primary" type="submit">An diese Revision binden</button></form>{/if}</div><div class="inspector-section"><button class="btn small" onclick={()=>releaseOpen=!releaseOpen} disabled={!canRelease||releaseValidation.blocking.length>0||isHistoric}>Fertigungsfreigabe vorbereiten</button>{#if releaseOpen}<form onsubmit={release}><label class="inspector-label">Fachlicher Freigabegrund<textarea bind:value={releaseReason} required rows="3"></textarea></label><p class="font-warning">Fertigung erst mit vollständig geprüftem Paket. Diese Aktion ist verbindlich und wird serverseitig autorisiert.</p><button class="btn small primary" type="submit">Diese Revision zur Fertigung freigeben</button></form>{/if}</div><div class="inspector-section"><ReleasePackages packages={data.related?.release_packages??[]} revisionId={baseRevisionId}/><button class="btn small" onclick={()=>openInspector('images')}><Icon name="image" size={15}/>Bilder & Exporte öffnen</button></div></div>
      {:else if tab==='compare'}{@const other=comparison()}<div class="inspector-body"><label class="inspector-label">Vergleichsstand<select use:searchableSelect={compareId} bind:value={compareId}><option value="">Variante auswählen</option>{#each variants.filter((v:any)=>v.id!==snapshot!.variantId) as v}<option value={v.id}>{v.name}</option>{/each}</select></label>{#if other&&bom}<table class="compare-table"><thead><tr><th>Merkmal</th><th>Aktuell</th><th>Vergleich</th></tr></thead><tbody><tr><td>Bauteile</td><td>{bom.totals.pieces}</td><td>{other.totals.pieces}</td></tr><tr><td>Netto Stein (m²)</td><td>{bom.totals.stoneNetAreaM2}</td><td>{other.totals.stoneNetAreaM2}</td></tr><tr><td>Bearb. Kante (m)</td><td>{bom.totals.treatedEdgeLengthM}</td><td>{other.totals.treatedEdgeLengthM}</td></tr><tr><td>Produktpositionen</td><td>{bom.lines.filter(l=>l.category==='Katalogartikel').length}</td><td>{other.lines.filter(l=>l.category==='Katalogartikel').length}</td></tr><tr><td>Prüfpunkte</td><td>{bom.validation.warnings.length}</td><td>{other.validation.warnings.length}</td></tr></tbody></table>{#if comparedSnapshot}<ComparisonDetails current={activeSnapshot!} other={comparedSnapshot} currentName={historical?.name??sourceRevision?.name??variant?.name??'Aktueller Stand'} otherName={variants.find((v:any)=>v.id===compareId)?.name??'Vergleichsstand'} approvals={data.related?.approvals??[]} library={[...products,...materials,...fonts,...finishes]} onselect={id=>{selectedIds=[id];tab='properties';}}/>{/if}<p class="field-hint">Kosten entstehen aus freigegebenen Preisständen der Kalkulation. Für fehlende Preise wird keine Summe erfunden.</p>{:else}<p class="field-hint">Wählen Sie eine weitere Variante mit geladenem Revisionsstand.</p>{/if}</div>
      {:else}<div class="inspector-body"><label class="inspector-label">Neue Variante<input bind:value={variantName} placeholder="Zum Beispiel Heller Naturstein"/></label><button class="btn small primary" onclick={()=>createVariant(historicalId||baseRevisionId)} disabled={!canEdit}>Aus diesem Stand anlegen</button><form class="inspector-section" onsubmit={nameRevision}><h3>Aktuellen Stand benennen</h3><label class="inspector-label">Revisionsbezeichnung<input bind:value={revisionName} maxlength="150" required placeholder="Zum Beispiel Abstimmung vom 17. Oktober" disabled={!canEdit||isHistoric||saving}/></label><button class="btn small" type="submit" disabled={!canEdit||isHistoric||saving||!revisionName.trim()}>Als benannte Revision speichern</button><p class="field-hint">Speichert einen neuen unveränderlichen Planstand. Freigaben bleiben an der jeweils geprüften ursprünglichen Revision.</p></form><div class="inspector-section"><h3>Gespeicherte Revisionen</h3>{#each revisions.filter((r:any)=>r.variant_id===snapshot!.variantId) as revision}<button class="revision-row" class:active={(historicalId||baseRevisionId)===revision.id} onclick={()=>historicalId=revision.id===baseRevisionId?'':revision.id}><strong>{revision.name??revision.label??`Revision ${revision.revision_number??revision.version??revision.id.slice(0,8)}`}</strong><small>{revision.created_at?new Date(revision.created_at).toLocaleString('de-DE'):'Unveränderlicher Planstand'}</small></button>{/each}</div></div>{/if}
    </div></WorkbenchPanel>{/if}
  </div>
  {#if presenting&&activeSnapshot}<Presentation name={data.detail?.name??data.detail?.title??'Planung'} snapshot={activeSnapshot} materials={stoneMaterials} assets={data.related?.assets??[]} glyphs={data.related?.glyphs??[]} {slabPhoto} unit={units.unit} {canShare} canQuote={canQuote&&!saving&&!conflict} load={presentationRoom} onshare={()=>shareOpen=true} onquote={()=>void startQuote()} onclose={endPresentation}/>{/if}
  {#if addKind==='bath_set'}<BathDialog snapshot={activeSnapshot!} selectedId={selectedIds[0]??null} onclose={()=>addKind=''} onadd={(ops,id)=>{applyBatch(ops,id);addKind='';}}/>{:else if addKind==='assembly'}<AssemblyDialog snapshot={activeSnapshot!} materials={stoneMaterials} selectedId={selectedIds[0]??null} onclose={()=>{addKind='';addPurpose=null;}} onadd={(ops,id)=>{applyBatch(ops,id);addKind='';addPurpose=null;}}/>{:else if addKind}<AddElementDialog initial={startWith?.projectId===snapshot.planningProjectId?startWith.values:null} initialPurpose={addPurpose??selectedPreset.purpose} initialPhase={selectedPreset.id==='memorial_existing'&&addKind==='stone_piece'&&!snapshot.elements.some(e=>e.kind==='stone_piece'&&e.phase!=='demolition')?'existing':'planned'} kind={addKind} {snapshot} {data} selectedId={selectedIds[0]??null} onprerequisite={(kind,done)=>{prerequisiteKind=kind;prerequisiteDone=done;}} onclose={()=>{addKind='';addPurpose=null;prerequisiteKind='';startWith=null;}} onadd={(ops,id)=>{applyBatch(ops,id);addKind='';addPurpose=null;startWith=null;}}/>{/if}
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
/*
 * The work surface: one line above, one bar of tools below, the bench in between belongs to the stone.
 * Sheets and messages lie on top of the bench and never change its size.
 */
.studio-root { container-type:inline-size; min-width:0; color:var(--ink); --bench:radial-gradient(120% 90% at 22% 0%,light-dark(#f1efeb,#282b29),light-dark(#eceae6,#1f2220) 45%,light-dark(#e6e3dd,#181a19)) }
.studio-root.workbench { position:relative; display:flex; flex-direction:column; box-sizing:border-box; height:var(--workbench-height,100dvh); min-height:320px; overflow:hidden; overflow:clip; background:var(--canvas) }
.studio-root.workbench.is-fullscreen, .studio-root.workbench:fullscreen { position:fixed; inset:0; z-index:180; width:100%; height:100dvh; min-height:0; max-height:100dvh; max-width:none; margin:0; padding:0; overscroll-behavior:contain }
.studio-workspace { position:relative; flex:1; min-width:0; min-height:0; overflow:hidden; overflow:clip }
.canvas-panel { container:drawing / inline-size; position:absolute; inset:0; min-width:0; overflow:hidden; overflow:clip }
.drawing-area { position:absolute; inset:0; display:flex; flex-direction:column; min-width:0; min-height:0; overflow:hidden; overflow:clip }
/* What stands beside a part keeps to the free strip between open sheets and above the tools. */
.beside-part { position:absolute; inset:0 var(--free-right,0px) var(--dock,84px) var(--free-left,0px); pointer-events:none }
/* The stone in use, named at the edge of the table. */
.stone-name { position:absolute; z-index:3; bottom:calc(var(--dock,84px) + 6px); left:calc(var(--free-left,0px) + 14px); display:flex; align-items:center; gap:10px; max-width:min(260px,40%); min-height:48px; padding:5px 14px 5px 6px; border-radius:var(--radius-control); color:var(--ink); font-size:var(--type-note); line-height:1.3; text-align:left; transition:background var(--move-fast) var(--ease) }
.stone-chip { flex:none; width:38px; height:38px; border-radius:var(--radius-mark); background-size:220px; box-shadow:inset 1px 1px 0 rgb(255 255 255/.6),inset -1px -1px 0 rgb(0 0 0/.22),0 1px 2px rgb(20 18 14/.3) }
.stone-name strong { display:block; font-weight:600; overflow-wrap:anywhere } .stone-name small { display:block; color:var(--muted); font-size:inherit }
.stone-name.open strong { font-weight:500 }
.stone-name:focus-visible { outline:2px solid var(--forest); outline-offset:1px }
@media (hover:hover) { .stone-name:hover { background:light-dark(rgb(255 255 255/.55),rgb(255 255 255/.08)) } }
.phone-selection { flex:none; padding:4px 6px; background:var(--surface-raised); box-shadow:0 -1px 0 var(--line) }

/* Messages: over the plan, in the middle of the free strip. The drawing below stays where it is. */
.stage-messages { position:absolute; top:6px; left:calc(var(--free-left,0px) + 12px); right:calc(var(--free-right,0px) + 12px); z-index:5; display:grid; justify-items:center; gap:8px; pointer-events:none }
.stage-message { display:flex; flex-wrap:wrap; align-items:center; gap:2px 12px; box-sizing:border-box; max-width:min(680px,100%); padding:6px 8px 6px 14px; border-radius:var(--radius-panel); background:var(--surface-raised); color:var(--ink); box-shadow:var(--bevel),var(--cast); font-size:1rem; line-height:1.45; pointer-events:auto; animation:message-in var(--move) var(--ease) }
@keyframes message-in { from { opacity:0; transform:translateY(-10px) } }
.stage-message>:global(svg) { flex:none; color:var(--muted) }
.stage-message p { flex:1 1 0; min-width:min(210px,60%); margin:0; padding:6px 0; color:inherit; white-space:pre-line; overflow-wrap:anywhere }
.stage-message.danger { box-shadow:inset 4px 0 0 var(--danger),var(--bevel),var(--cast) } .stage-message.danger>:global(svg) { color:var(--danger) }
.stage-message.warning, .stage-message.history { box-shadow:inset 4px 0 0 var(--warning),var(--bevel),var(--cast) } .stage-message:is(.warning,.history)>:global(svg) { color:var(--warning) }
.message-actions { display:flex; flex-wrap:wrap; gap:0 4px }
.message-actions button { min-height:44px; padding:6px 10px; border-radius:var(--radius-control); color:var(--forest); font-weight:600; text-align:left }
.dismiss { display:grid; place-items:center; flex:none; width:40px; height:40px; border-radius:var(--radius-control); color:var(--muted) }
@media(hover:hover) { .message-actions button:hover, .dismiss:hover { background:var(--wash) } }

@media(max-width:760px) {
  .studio-workspace { display:flex; flex-direction:column }
  .canvas-panel { position:relative; inset:auto; flex:1; min-height:0 }
  .beside-part { display:none }
  .canvas-empty { inset:0 }
}
.wall-visibility-tool { position:absolute; top:6px; right:12px; z-index:2; display:inline-flex; align-items:center; gap:8px; min-height:44px; padding:7px 13px; border-radius:var(--radius-control); background:var(--surface-raised); box-shadow:var(--bevel),var(--contact); color:var(--ink); font-size:1rem; font-weight:500 }
.wall-visibility-state { color:var(--muted) }
.wall-visibility-tool[aria-checked="true"] .wall-visibility-state { color:var(--forest); font-weight:600 }

.canvas-panel :global(.three-stage) { flex:1; min-height:0; height:0 }

/* Menus: a plate laid on the bench, opened from the word or tool it belongs to. */
.workbench-popover { position:fixed; inset:auto; box-sizing:border-box; width:min(340px,calc(100% - 24px)); max-width:calc(100% - 24px); max-height:calc(100dvh - 24px); margin:0; padding:8px; overflow:auto; border:0; border-radius:var(--radius-panel); background:var(--surface-raised); color:var(--ink); box-shadow:var(--bevel),var(--overlay-shadow); overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:var(--line) transparent }
.workbench-popover:popover-open { animation:menu-in var(--move-fast) var(--ease) }
@keyframes menu-in { from { opacity:0; transform:translateY(4px) } }
.workbench-popover h2 { margin:10px 12px 6px; font-size:var(--type-card); line-height:1.35 }
.workbench-popover h3 { margin:14px 12px 4px; font-size:1rem; font-weight:600; line-height:1.4 }
.workbench-popover :is(button,a):not(.text-button) { display:flex; align-items:center; gap:12px; box-sizing:border-box; width:100%; min-height:48px; padding:7px 12px; border-radius:var(--radius-control); color:var(--ink); font-size:1rem; font-weight:500; line-height:1.35; text-align:left }
.workbench-popover :is(button,a)>:global(svg) { flex:none; color:var(--muted) }
.workbench-popover :is(button,a)>span { flex:1; min-width:0 }
.workbench-popover small { display:block; color:var(--muted); font-size:var(--type-note); font-weight:400; line-height:1.4 }
.workbench-popover button[aria-pressed=true], .workbench-popover a[aria-current=page] { background:var(--well); box-shadow:var(--pressed); font-weight:600 }
.workbench-popover button:focus-visible, .workbench-popover a:focus-visible { outline:2px solid var(--forest); outline-offset:-2px }
@media(hover:hover) { .workbench-popover :is(button,a):hover:not(:disabled):not([aria-pressed=true]):not([aria-current=page]) { background:var(--wash) } }
.unit-choice { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:48px; padding:2px 12px; font-weight:500 }
.unit-choice select { min-width:88px; min-height:44px; padding:6px 10px; border:1px solid var(--field-edge); border-radius:var(--radius-control); background:var(--input-surface); color:var(--ink) }
.studio-help-menu ol { display:grid; gap:12px; margin:8px 12px 12px; padding:0; list-style:none }
.studio-help-menu li p { margin-top:2px; font-size:1rem; line-height:1.5 }
.key-list { display:grid; gap:0; margin:4px 12px 8px }
.key-list div { display:grid; grid-template-columns:118px 1fr; gap:10px; padding:5px 0; border-top:1px solid var(--line-soft); font-size:var(--type-note); line-height:1.45 }
.key-list dt { font-weight:600 } .key-list dd { margin:0; color:var(--muted) }

/* Panels and dialogs */
.text-button { display:inline-flex; align-items:center; gap:6px; min-height:36px; padding:0 3px; border:0; background:transparent; color:var(--forest); font:inherit; font-size:14px; line-height:1.5; cursor:pointer; text-align:left }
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
.drawing-area { background:var(--bench) }
/* The picture of the plan may travel beyond its box for a moment; the bench below it stays. */
.drawing-area>svg { display:block; flex:1; width:100%; height:0; min-height:0; overflow:visible; transform-origin:0 0; touch-action:none; color:#202522; --forest:#315c4c; --muted:#58625b; --ink:#202522 }
.drawing-area>:global(svg.drawing-ghost) { position:absolute; inset:0; z-index:2; height:100%; background:var(--bench); pointer-events:none }
.drawing-area>svg:focus:not(:focus-visible) { outline:none }
.drawing-area>svg:focus-visible { outline:2px solid #315c4c; outline-offset:-3px }
.plan-shape { cursor:pointer }
.plan-shape:focus { outline:none } .plan-shape:focus-visible :global(path:first-of-type:not(.wall-hit)) { stroke:#24594a; stroke-opacity:1; stroke-width:4px; vector-effect:non-scaling-stroke }
@media (hover:hover) { .plan-shape:hover :global(path:first-of-type:not(.wall-hit)) { stroke:#24594a; stroke-opacity:1 } }
.secondary-shape { pointer-events:none; opacity:.65 }
.move-mode .plan-shape { cursor:move }
.pan-mode { cursor:grab }
.pan-mode:active { cursor:grabbing }
.text-anchor { cursor:pointer }
.snap-marker { filter:drop-shadow(0 1px 2px #fff) }
.canvas-empty { position:absolute; inset:0 0 var(--dock,84px); display:grid; place-items:center; padding:16px; overflow:auto; text-align:center; pointer-events:none }
.canvas-empty-content { display:grid; justify-items:center; gap:10px; max-width:400px }
.canvas-empty :is(h2,h3) { font-size:var(--type-list); line-height:1.2 }
.canvas-empty p { max-width:36ch; font-size:1rem; line-height:1.5 }
.canvas-empty button { margin-top:10px; pointer-events:auto }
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
.presentation-start p { margin:0 0 14px; color:var(--muted); line-height:1.5 } .presentation-inspector .presentation-start .btn { width:100%; min-height:52px; margin:0; font-size:1.0625rem }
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
.gate-chip { flex:none; color:var(--muted); font-size:var(--type-note); font-weight:500; line-height:1.4 }
.gate-chip[data-gate=production] { color:var(--warning) }
.gate-chip[data-gate=presentation] { color:var(--danger) }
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
.project-menu-title { margin:0 12px 2px; color:var(--ink); font-size:1rem; font-weight:600; line-height:1.4; overflow-wrap:anywhere }
.project-menu-state { margin:0 12px 8px; color:var(--muted); font-size:var(--type-note); line-height:1.5; overflow-wrap:anywhere }
.project-variants { margin-top:4px; border-top:1px solid var(--line-soft) }
.project-variants summary { min-height:48px; padding:11px 12px; font-size:1rem; font-weight:500; line-height:1.6 }
.project-variants a { justify-content:space-between; overflow-wrap:anywhere }
.project-variants a.active { background:var(--well); box-shadow:var(--pressed) }
.popover-divider { height:1px; margin:8px 12px; background:var(--line-soft,var(--line)) }
.popover-hint { margin:4px 12px 10px; color:var(--muted); font-size:var(--type-note); line-height:1.5 }
.compact-check { display:flex; align-items:center; gap:12px; min-height:48px; padding:6px 12px; border-radius:var(--radius-control); color:var(--ink); font-size:1rem; line-height:1.4; cursor:pointer }
.compact-check :global(input) { flex:none; width:17px; height:17px; accent-color:var(--forest) }
.grid-width { margin:5px 12px 10px }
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
  .inspector-body { position:relative; padding:20px 17px 25px }
  .inspector-empty { padding:27px 19px }
  .inspector-empty p { font-size:14px }
  .compact-check :global(input) { width:19px; height:19px }
  .order-context a { min-height:44px }
  .leave-actions { display:grid; grid-template-columns:1fr }
  .leave-actions button { min-height:48px; justify-content:center }
  .studio-leave-dialog { padding:22px }
}
@media(prefers-reduced-motion:reduce) {
  .studio-root :global(*) { scroll-behavior:auto!important }
}
.technical-elements-toggle { display:flex; align-items:center; gap:8px; padding:8px 14px; min-height:44px; font-size:14px; line-height:1.5; color:var(--muted) }
.technical-elements-toggle :global(input) { accent-color:var(--forest); width:16px; height:16px; flex:none }
.mobile-history { display:none }
@media(max-width:760px) {
  .mobile-history { display:flex; flex-wrap:wrap; gap:6px; padding-bottom:9px; margin-bottom:9px; border-bottom:1px solid var(--line) }
  .mobile-history button { display:flex; align-items:center; justify-content:center; gap:7px; flex:1 }
}
@media(pointer:coarse),(hover:none) {
  .keyboard-only { display:none!important }
}
.add-menu>div, .advanced-tools>div { display:grid; grid-template-columns:minmax(0,1fr) }
.add-menu button strong { font-weight:600 }
.add-menu button>:global(svg:first-child) { color:var(--forest) }
.advanced-tools { margin-top:4px; border-top:1px solid var(--line-soft) }
.advanced-tools summary { min-height:48px; padding:11px 12px; font-size:1rem; font-weight:500; line-height:1.6 }
.inspector-body fieldset>.inspector-section:first-child { margin-top:4px; padding-top:0; border-top:0 }
.inspector-body fieldset>details>summary { font-size:14px }
.inspector-body .inspector-section h3 { font-size:14px }
.inspector-body .inspector-kind { font-size:14px }
.inspector-body { position:relative; padding:20px 18px 26px }
</style>
