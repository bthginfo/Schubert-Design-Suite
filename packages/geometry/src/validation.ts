import {ceilingPlanes,flatCeilingHeight,roomFloorLevel,slopeClearance,wallTopLine} from './ceiling.js';
import {roomClearEdges} from './room-dimensions.js';
import { designSnapshotSchema, type DesignSnapshot, type DesignOperation, type DesignElement, type Point2, type Point3, type Contour } from '@schubert/contracts';
import { D, GEOMETRY_ENGINE_VERSION, distance, mm } from './precision.js';
import { worldPoint, worldMatrix, surfaceMatrix, applyMatrix } from './transforms.js';
import { contourAreaMm2,contourBounds,contourParts,contourEdges,contourRings, edgeIntersections,edgeDistanceMm,edgeSetDistanceMm,edgeSetsIntersect, pointInContour, polygonContour, sampleRing, validateContour } from './contours.js';
import { measurementIds, referencedElementIds, measureValue } from './model.js';
import {validateConstraints} from './constraints.js';
import{machiningDepth,miterCut}from'./machining.js';
import{wallJoinIssues,wallJoinConsistencyIssues}from'./walls.js';
import{doorSwingContour,adjoiningWallDepth}from'./openings.js';

export type DesignValidation = { blocking: string[]; warnings: string[] };
export function roomContour(snapshot: DesignSnapshot, roomId: string): Contour | null {
  const room = snapshot.elements.find(e => e.id === roomId);
  if (room?.kind !== 'room' || room.boundary.length < 3) return null;
  const points: Point2[] = [];
  for (const boundary of room.boundary) {
    const wall = snapshot.elements.find(e => e.id === boundary.wallId);
    if (wall?.kind !== 'wall') return null;
    const id = boundary.side === 'left' ? wall.startNodeId : wall.endNodeId;
    const node = snapshot.elements.find(e => e.id === id);
    if (node?.kind !== 'node') return null;
    const p = worldPoint(snapshot, id); points.push({ xMm: p.xMm, yMm: p.yMm });
  }
  return polygonContour(points);
}
function worldFootprint(snapshot: DesignSnapshot, element: DesignElement): Contour | null {
  const contour = element.kind === 'catalog_object' ? element.footprint : 'contour' in element ? element.contour : element.kind === 'stone_piece' ? element.finishedContour : null;
  if (!contour || !('transform' in element)) return null;
  const matrix=element.kind==='stone_piece'?surfaceMatrix(snapshot,element.id):worldMatrix(snapshot,element.id),horizontal=Math.abs(matrix[8])<1e-8&&Math.abs(matrix[9])<1e-8,det=matrix[0]*matrix[5]-matrix[1]*matrix[4];
  const ring=(edges:Contour['outer']):Contour['outer']=>horizontal?edges.map(edge=>{const transform=(p:Point2)=>{const q=applyMatrix({...p,zMm:'0'},matrix);return{xMm:q.xMm,yMm:q.yMm};};return edge.kind==='line'?{kind:'line',from:transform(edge.from),to:transform(edge.to)}:{kind:'circular_arc',from:transform(edge.from),to:transform(edge.to),center:transform(edge.center),clockwise:det<0?!edge.clockwise:edge.clockwise};}):polygonContour(sampleRing(edges).map(p=>{const world=applyMatrix({...p,zMm:'0'},matrix);return{xMm:world.xMm,yMm:world.yMm};})).outer;
  const parts=contourParts(contour).map(p=>({outer:ring(p.outer),holes:p.holes.map(ring)}));return{...parts[0],...(parts.length>1?{islands:parts.slice(1)}:{})};
}
const millimetres=(value:number)=>value.toLocaleString('de-DE',{maximumFractionDigits:2});
/** World height range; unknown sizes stay open upwards instead of being guessed. */
function verticalExtent(snapshot:DesignSnapshot,element:DesignElement):{low:number;high:number}|null{
  const contour=element.kind==='stone_piece'?element.finishedContour:element.kind==='catalog_object'?element.footprint:element.kind==='clearance'?element.contour:null;if(!contour)return null;
  const height=element.kind==='stone_piece'?measureValue(snapshot,element.thicknessMeasureId):element.kind==='catalog_object'||element.kind==='clearance'?measureValue(snapshot,element.heightMeasureId??null):null;
  const matrix=element.kind==='stone_piece'?surfaceMatrix(snapshot,element.id):worldMatrix(snapshot,element.id),depth=height===null?0:element.kind==='stone_piece'?-Number(height):Number(height);
  const levels=contourParts(contour).flatMap(part=>sampleRing(part.outer).flatMap(point=>[0,depth].map(z=>Number(applyMatrix({...point,zMm:mm(z)},matrix).zMm))));
  // An upright stone of unknown thickness still has a known height range.
  return{low:levels.reduce((a,b)=>Math.min(a,b),Infinity),high:height===null&&Math.abs(matrix[10])>1e-8?Infinity:levels.reduce((a,b)=>Math.max(a,b),-Infinity)};
}
/** Plan outline of an upright stone. Its face alone projects to a line and has no plan area. */
function uprightFootprint(snapshot:DesignSnapshot,element:DesignElement):Point2[]|null{
  if(element.kind!=='stone_piece')return null;const thickness=measureValue(snapshot,element.thicknessMeasureId);if(thickness===null)return null;
  const matrix=surfaceMatrix(snapshot,element.id),points=contourParts(element.finishedContour).flatMap(part=>sampleRing(part.outer)).flatMap(point=>[0,-Number(thickness)].map(z=>applyMatrix({...point,zMm:mm(z)},matrix)));
  const sorted=points.map(p=>[Number(p.xMm),Number(p.yMm)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),half=(list:number[][])=>{const hull:number[][]=[];for(const p of list){while(hull.length>1){const a=hull.at(-2)!,b=hull.at(-1)!;if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>0)break;hull.pop();}hull.push(p);}return hull.slice(0,-1);};
  return[...half(sorted),...half([...sorted].reverse())].map(([x,y])=>({xMm:mm(x),yMm:mm(y)}));
}
/** True when a convex outline reaches into a plan region. Bodies that merely touch it do not collide. */
function entersRegion(outline:Point2[],region:Contour,toleranceMm=.5):boolean{
  if(outline.length<3)return false;const hull=outline.map(p=>[Number(p.xMm),Number(p.yMm)]);
  // Clip the region with the slightly reduced outline; what remains is real overlap.
  const area=(ring:Contour['outer'])=>{
    let polygon=sampleRing(ring).map(p=>[Number(p.xMm),Number(p.yMm)]);
    for(let i=0;i<hull.length;i++){
      const a=hull[i],b=hull[(i+1)%hull.length],x=b[0]-a[0],y=b[1]-a[1],length=Math.hypot(x,y);if(length<.01)continue;
      const inside=(p:number[])=>((p[1]-a[1])*x-(p[0]-a[0])*y)/length-toleranceMm,next:number[][]=[];
      polygon.forEach((p,k)=>{const q=polygon[(k+1)%polygon.length],from=inside(p),to=inside(q);if(from>=0)next.push(p);if(from>=0!==to>=0){const t=from/(from-to);next.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}});
      polygon=next;
    }
    return Math.abs(polygon.reduce((sum,p,k)=>{const q=polygon[(k+1)%polygon.length];return sum+p[0]*q[1]-q[0]*p[1];},0))/2;
  };
  return contourParts(region).reduce((sum,part)=>sum+area(part.outer)-part.holes.reduce((holes,ring)=>holes+area(ring),0),0)>.01;
}
export type SpatialConflict={key:string;message:string};
/**
 * Conflicts older kernels accepted. Plans stored with one must stay readable and editable:
 * validation reports it and holds back the manufacturing release, while applyOperations
 * refuses an edit only when that edit introduces it.
 */
export function spatialConflicts(snapshot:DesignSnapshot):SpatialConflict[]{
  const conflicts:SpatialConflict[]=[],value=(id:string)=>{const v=measureValue(snapshot,id);return v===null?null:Number(v);};
  const openings=snapshot.elements.flatMap(e=>{if(e.kind!=='opening'||e.phase==='demolition')return[];const from=value(e.offsetAlongWallMeasureId),width=value(e.widthMeasureId),bottom=value(e.sillHeightMeasureId),height=value(e.heightMeasureId);return from===null||width===null||bottom===null||height===null?[]:[{e,from,to:from+width,bottom,top:bottom+height}];});
  openings.forEach((a,i)=>openings.slice(i+1).forEach(b=>{
    if(a.e.wallId!==b.e.wallId||Math.min(a.to,b.to)-Math.max(a.from,b.from)<=.005||Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom)<=.005)return;
    // Two niches may lie back to back.
    if(a.e.openingType==='recess'&&b.e.openingType==='recess'&&(a.e.recessSide??'left')!==(b.e.recessSide??'left'))return;
    conflicts.push({key:'opening:'+[a.e.id,b.e.id].sort().join(':'),message:`„${a.e.label}“ und „${b.e.label}“ überschneiden sich in derselben Wand. Abstand oder Breite anpassen.`});
  }));
  // The checks in validateDesign compare plan areas; an upright stone needs its outline including the thickness.
  const uprights=snapshot.elements.flatMap(stone=>{
    if(stone.kind!=='stone_piece'||stone.phase==='demolition')return[];const face=worldFootprint(snapshot,stone);if(!face||new D(contourAreaMm2(face)).abs().gt('0.01'))return[];
    const outline=uprightFootprint(snapshot,stone),extent=verticalExtent(snapshot,stone);return outline&&extent?[{stone,outline,extent}]:[];
  });if(!uprights.length)return conflicts;
  const meets=(extent:{low:number;high:number},low:number,high:number)=>extent.high>low+.005&&extent.low<high-.005;
  for(const zone of snapshot.elements){
    if(zone.kind!=='clearance'||zone.phase==='demolition')continue;const region=worldFootprint(snapshot,zone),space=verticalExtent(snapshot,zone);if(!region||!space)continue;
    for(const{stone,outline,extent}of uprights)if(stone.id!==zone.hostElementId&&stone.purpose!=='floor'&&meets(extent,space.low,space.high)&&entersRegion(outline,region))
      conflicts.push({key:'clearance:'+zone.id+':'+stone.id,message:`Freizuhaltende Zone „${zone.label}“ kollidiert mit „${stone.label}“.`});
  }
  for(const door of snapshot.elements){
    if(door.kind!=='opening'||door.phase==='demolition')continue;const swing=doorSwingContour(snapshot,door),sill=value(door.sillHeightMeasureId),height=value(door.heightMeasureId),wall=snapshot.elements.find(e=>e.id===door.wallId);if(!swing||wall?.kind!=='wall'||sill===null||height===null)continue;
    const base=Number(worldPoint(snapshot,wall.startNodeId).zMm)+sill;
    for(const{stone,outline,extent}of uprights)if(meets(extent,base,base+height)&&entersRegion(outline,swing))
      conflicts.push({key:'swing:'+door.id+':'+stone.id,message:`Türschwenkbereich „${door.label}“ kollidiert mit „${stone.label}“.`});
  }
  return conflicts;
}
/** Conflicts of the edited plan that the plan before the edit did not have. */
export function introducedConflicts(before:DesignSnapshot,after:DesignSnapshot):SpatialConflict[]{
  const conflicts=spatialConflicts(designSnapshotSchema.parse(after));if(!conflicts.length)return[];
  const known=new Set(spatialConflicts(designSnapshotSchema.parse(before)).map(conflict=>conflict.key));return conflicts.filter(conflict=>!known.has(conflict.key));
}
const RESTORED_CONFLICT='restored-conflict:';
/**
 * Undoing a repaired conflict brings back a state the plan really had. The inverse names exactly that
 * conflict in a step without any other effect, so browser and server accept it again. It stays visible
 * as a warning and keeps blocking the manufacturing release, like every stored conflict.
 */
export function restoredConflictOperation(key:string):Extract<DesignOperation,{type:'remove_constraint'}>{return{type:'remove_constraint',constraintId:RESTORED_CONFLICT+key};}
export function restoredConflictKey(operation:DesignOperation):string|null{return operation.type==='remove_constraint'&&operation.constraintId.startsWith(RESTORED_CONFLICT)?operation.constraintId.slice(RESTORED_CONFLICT.length):null;}
/** Lower estimate of the lettering block; exact widths need the supplier's setting. */
function letteringLeavesSurface(snapshot:DesignSnapshot,element:Extract<DesignElement,{kind:'inscription'}>,contour:Contour):boolean{
  const height=measureValue(snapshot,element.requestedHeightMeasureId);if(height===null||!element.exactText.trim())return false;
  const h=Number(height),gap=Number(measureValue(snapshot,element.lineGapMeasureId)??0),limit=measureValue(snapshot,element.requestedMaxWidthMeasureId),lines=element.exactText.split(/\r?\n/),b=contourBounds(contour);
  const width=Math.min(limit===null?Infinity:Number(limit),Math.max(...lines.map(line=>Array.from(line.trim()).length))*h*.5),left=element.alignment==='center'?-width/2:element.alignment==='right'?-width:0,top=(lines.length-1)*(h+gap)+h;
  const angle=Number(element.rotationDeg)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),minX=Number(b.minX),minY=Number(b.minY),maxX=minX+Number(b.width),maxY=minY+Number(b.height);
  return[[left,0],[left+width,0],[left,top],[left+width,top]].some(([x,y])=>{const u=Number(element.originUV.uMm)+x*c-y*s,v=Number(element.originUV.vMm)+x*s+y*c;return u<minX-.5||u>maxX+.5||v<minY-.5||v>maxY+.5;});
}
export function validateDesign(input: DesignSnapshot, options: { forRelease?: boolean } = {}): DesignValidation {
  const result: DesignValidation = { blocking: [], warnings: [] }, { blocking, warnings } = result;
  const parsed = designSnapshotSchema.safeParse(input);
  if (!parsed.success) return { blocking: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`), warnings: [] };
  const snapshot = parsed.data;
  const issue = (message: string) => (options.forRelease ? blocking : warnings).push(message);
  const elements = new Map(snapshot.elements.map(e => [e.id, e])), frames = new Map(snapshot.frames.map(f => [f.id, f])), measurements = snapshot.measurements;
  if (elements.size !== snapshot.elements.length) blocking.push('Element-IDs sind nicht eindeutig.');
  if (frames.size !== snapshot.frames.length) blocking.push('Frame-IDs sind nicht eindeutig.');
  if (snapshot.frames.filter(f => f.parentFrameId === null).length !== 1) blocking.push('Genau ein eingefrorener Root-Frame ist erforderlich.');
  for (const id of elements.keys()) if (frames.has(id)) blocking.push(`ID ${id} ist zugleich Element und Frame.`);
  for (const frame of snapshot.frames) {
    if (frame.parentFrameId && !frames.has(frame.parentFrameId)) blocking.push(`Frame „${frame.datumLabel}“ hat einen unbekannten Parent.`);
    try { worldMatrix(snapshot, frame.id); } catch (e) { blocking.push((e as Error).message); }
  }
  let placed = true; // Broken parent links are reported once; nothing spatial can be computed from them.
  const visiting = new Set<string>(), visited = new Set<string>();
  function inspectMeasure(id: string) {
    if (visiting.has(id)) { blocking.push(`Zyklische Maßableitung bei ${id}.`); return; }
    if (visited.has(id)) return;
    visiting.add(id);
    const m = measurements[id];
    if (!m) { blocking.push(`Maß ${id} fehlt in der kanonischen Maß-Map.`); visiting.delete(id); return; }
    if (m.valueMm !== null) { try { mm(m.valueMm); } catch { blocking.push(`Maß ${id} überschreitet den sicheren Wertebereich.`); } }
    if (m.valueMm === null && m.reviewStatus === 'confirmed') blocking.push(`Unbekanntes Maß ${id} kann nicht bestätigt sein.`);
    if (m.isEstimated && m.reviewStatus === 'confirmed' && m.semantic === 'as_built') blocking.push(`Geschätztes Maß ${id} ist kein bestätigtes Aufmaß.`);
    if (m.tolerancePlusMm !== null && new D(m.tolerancePlusMm).lt(0) || m.toleranceMinusMm !== null && new D(m.toleranceMinusMm).lt(0)) blocking.push(`Toleranz von ${id} darf nicht negativ sein.`);
    if (m.reviewStatus === 'confirmed' && (!m.confirmedBy || !m.confirmedAt)) blocking.push(`Maß ${id}: Prüfer und Bestätigungszeitpunkt fehlen.`);
    if (m.semantic === 'as_built' && m.reviewStatus === 'confirmed') {
      if (m.origin === 'ai' || m.isEstimated || !m.evidenceVersionId || !m.measurementMethod || !m.measuredBy || !m.measuredAt || m.tolerancePlusMm === null || m.toleranceMinusMm === null) blocking.push(`Aufmaß ${id}: vollständige interne Messevidenz, Methode, Messender, Datum und Toleranz erforderlich.`);
    }
    if (m.semantic === 'derived') {
      if (!m.sourceMeasureIds.length || !m.derivedByKernelVersion) blocking.push(`Abgeleitetes Maß ${id} braucht Quellmaße und Kernelversion.`);
      if (m.reviewStatus === 'confirmed' && m.sourceMeasureIds.some(source => !measurements[source] || measurements[source].reviewStatus !== 'confirmed' || measurements[source].isEstimated || measurements[source].valueMm === null)) blocking.push(`Abgeleitetes Maß ${id} darf ungeklärte Quellen nicht als bestätigt ausgeben.`);
      if (m.derivedByKernelVersion && m.derivedByKernelVersion !== snapshot.geometryEngineVersion) issue(`Abgeleitetes Maß ${id}: abweichende Kernelversion ${m.derivedByKernelVersion}.`);
    } else if (m.sourceMeasureIds.length || m.derivedByKernelVersion) blocking.push(`Nicht abgeleitetes Maß ${id} darf keine Ableitungsmetadaten tragen.`);
    for (const source of m.sourceMeasureIds) inspectMeasure(source);
    visiting.delete(id); visited.add(id);
  }
  Object.keys(measurements).forEach(inspectMeasure);
  const positive = (element: DesignElement, id: string | null, allowZero = false, allowNegative = false) => {
    if (!id) return;
    const measure = measurements[id];
    if (!measure) return;
    const key=id.split(':').at(-1)??'',host=element.kind==='stone_piece'?element:element.kind==='dimension'?elements.get(element.refs[0]?.elementId):null;
    const measureName=host?.kind==='stone_piece'&&!['memorial','base'].includes(host.purpose)&&key==='width'?'Länge':host?.kind==='stone_piece'&&!['memorial','base'].includes(host.purpose)&&key==='height'?(host.purpose==='wall'?'Höhe':'Tiefe'):({width:'Breite',height:'Höhe',depth:'Tiefe',thickness:'Stärke',length:'Länge',offset:'Abstand',radius:'Radius'} as Record<string,string>)[key]||'Dieses Maß';
    if (measure.valueMm === null) issue(`„${element.label}“: ${measureName} ist noch unbekannt.`);
    else if (!allowNegative&&(allowZero ? new D(measure.valueMm).lt(0) : new D(measure.valueMm).lte(0))) blocking.push(`„${element.label}“: ${measureName} muss ${allowZero ? 'mindestens null' : 'positiv'} sein.`);
    if (measure.isEstimated) issue(`„${element.label}“: ${measureName} ist geschätzt.`);
    if (measure.valueMm !== null && measure.reviewStatus !== 'confirmed') issue(`„${element.label}“: ${measureName} (${measure.valueMm.replace('.',',')} mm) ist ${measure.semantic === 'design_target' ? 'als Planmaß eingetragen, aber noch nicht fachlich bestätigt' : 'noch nicht fachlich bestätigt'}.`);
  };
  for (const element of snapshot.elements) {
    for (const id of measurementIds(element)) if (!measurements[id]) blocking.push(`„${element.label}“: Maß ${id} fehlt.`);
    for (const id of referencedElementIds(element)) if (!elements.has(id) && !frames.has(id)) blocking.push(`„${element.label}“: Bezugselement ${id} fehlt.`);
    try { worldMatrix(snapshot, element.id); } catch (e) { placed = false; blocking.push((e as Error).message); }
    const contour = element.kind === 'stone_piece' ? element.finishedContour : element.kind === 'catalog_object' ? element.footprint : 'contour' in element ? element.contour : null;
    if(contour?.importProvenance){const source=contour.importProvenance;if(!source.review)issue(`„${element.label}“: Importkontur mit Fehlergrenze ${source.curveErrorBoundMm} mm ist noch nicht fachlich bestätigt.`);else if(new D(source.review.acceptedErrorMm).lt(source.curveErrorBoundMm))blocking.push(`„${element.label}“: akzeptierte Konturtoleranz ist kleiner als der tatsächliche Importfehler.`);warnings.push(`„${element.label}“: ${source.format.toUpperCase()}-Original ${source.approximated?'mit kontrollierter Kurvennäherung':'mit quantisierten Geraden/Kreisbögen'}; maximal ${source.curveErrorBoundMm} mm Importfehler, keine automatische Herstellerfreigabe.`);}
    if (contour) validateContour(contour).forEach(message => blocking.push(`„${element.label}“: ${message}`));
    if ('materialSpecVersionId' in element && (!element.materialSpecVersionId || element.materialSpecVersionId.startsWith('unassigned'))) issue(`„${element.label}“: konkrete Materialversion fehlt.`);
    if ('layers' in element) for (const layer of element.layers) {
      positive(element, layer.thicknessMeasureId);
      if(element.kind==='surface'&&!['top','bottom'].includes(layer.side))blocking.push(`„${element.label}“: Flächenschichten müssen oberhalb oder unterhalb ihrer Bezugsebene liegen.`);
    }
    if(element.kind==='surface'){if(!element.substrateVersionId)issue(`„${element.label}“: bestätigter Untergrundmaterialstand fehlt.`);if(!element.ruleVersionId)issue(`„${element.label}“: fachliche Aufbau-/Flächenregel noch offen.`);for(const id of element.movementJointElementIds){const joint=elements.get(id);if(joint?.kind!=='connection'||joint.connectionType!=='joint')blocking.push(`„${element.label}“: Bewegungsfugenbezug muss ein konkreter Fugen-/Anschlussdatensatz sein.`);}}
    if (element.kind === 'wall') {
      positive(element, element.heightMeasureId); positive(element, element.coreThicknessMeasureId);
      const start = elements.get(element.startNodeId), end = elements.get(element.endNodeId);
      if (start?.kind !== 'node' || end?.kind !== 'node') blocking.push(`„${element.label}“: Wandachse muss auf zwei Knoten zeigen.`);
      else {
        const a = worldPoint(snapshot, start.id), b = worldPoint(snapshot, end.id);
        if (new D(distance(a, b)).lt('0.01')) blocking.push(`„${element.label}“: Wandachse hat keine Länge.`);
        if (!new D(a.zMm).eq(b.zMm)) blocking.push(`„${element.label}“: Wandachse braucht ein gemeinsames Höhenniveau.`);
        wallJoinIssues(snapshot,element.id).forEach(message=>blocking.push(`„${element.label}“: ${message}`));
      }
    }
    if (element.kind === 'opening') {
      if(element.openingType==='door'&&['inward','outward'].includes(element.openingDirection)&&!element.hingeSide)issue(`„${element.label}“: Bandseite für den tatsächlichen Türschwenkbereich fehlt.`);
      positive(element, element.widthMeasureId); positive(element, element.heightMeasureId);
      positive(element, element.offsetAlongWallMeasureId, true); positive(element, element.sillHeightMeasureId, true);
      if(element.openingType==='recess'){if(!element.recessDepthMeasureId)issue(`„${element.label}“: Nischentiefe ab Wandkernoberfläche fehlt.`);else positive(element,element.recessDepthMeasureId);}
      const wall = elements.get(element.wallId);
      if (wall?.kind !== 'wall') blocking.push(`„${element.label}“: verwaiste Öffnung ohne Wand.`);
      else if (elements.get(wall.startNodeId)?.kind === 'node' && elements.get(wall.endNodeId)?.kind === 'node') {
        const length = distance(worldPoint(snapshot, wall.startNodeId), worldPoint(snapshot, wall.endNodeId));
        const offset = measureValue(snapshot, element.offsetAlongWallMeasureId), width = measureValue(snapshot, element.widthMeasureId), height = measureValue(snapshot, element.heightMeasureId), sill = measureValue(snapshot, element.sillHeightMeasureId), wallHeight = measureValue(snapshot, wall.heightMeasureId);
        if (offset !== null && width !== null && new D(offset).plus(width).gt(length)) blocking.push(`„${element.label}“: Öffnung reicht über das Wandende.`);
        // Usable width is lost inside the adjoining wall; a note, because older plans contain it.
        if (offset !== null && width !== null) for (const [end, gap] of [['start', Number(offset)], ['end', new D(length).minus(offset).minus(width).toNumber()]] as const) {
          const adjoining = adjoiningWallDepth(snapshot, wall.id, end);
          if (adjoining && gap >= 0 && gap < adjoining.core - .005) warnings.push(`„${element.label}“: Öffnung liegt ${millimetres(adjoining.core - gap)} mm in der anschließenden Wand „${adjoining.label}“. Den Abstand ab der Innenecke prüfen.`);
        }
        if (height !== null && sill !== null && wallHeight !== null && new D(height).plus(sill).gt(wallHeight)) blocking.push(`„${element.label}“: Öffnung reicht über die Wandhöhe.`);
        const slope=wallTopLine(snapshot,wall.id);
        if(slope&&element.phase!=='demolition'&&offset!==null&&width!==null&&height!==null&&sill!==null){const from=Number(offset),to=from+Number(width),free=Math.min(...[from,to,...slope.breaks.filter(s=>s>from&&s<to)].map(slope.at)),top=Number(height)+Number(sill);if(top>free+.5)blocking.push(`„${element.label}“ reicht ${millimetres(Math.ceil(top-free))} mm in die Dachschräge. Kniestock erhöhen oder die Öffnung niedriger planen.`);}
        if(element.openingType==='recess'&&element.recessDepthMeasureId){const depth=measureValue(snapshot,element.recessDepthMeasureId),core=measureValue(snapshot,wall.coreThicknessMeasureId);if(depth!==null&&core!==null&&new D(depth).gte(core))blocking.push(`„${element.label}“: Nische durchtrennt den gesamten Wandkern; als Durchgang planen oder die Tiefe korrigieren.`);}
      }
    }
    if (element.kind === 'room') {
      positive(element,element.finishedFloorLevelMeasureId,true,true);
      if(element.floorLayers.some(layer=>!['top','bottom'].includes(layer.side)))blocking.push(`„${element.label}“: Bodenschichten werden ausdrücklich von der Fertigfußbodenoberfläche nach unten aufgebaut.`);
      if(new Set(element.boundary.map(b=>b.wallId)).size!==element.boundary.length)blocking.push(`„${element.label}“: dieselbe Wand darf in einer Raumgrenze nur einmal vorkommen.`);
      if (element.boundary.length < 3) blocking.push(`„${element.label}“: mindestens drei gerichtete Wandbezüge erforderlich.`);
      const endpoints = element.boundary.map(b => {
        const wall = elements.get(b.wallId); return wall?.kind === 'wall' ? b.side === 'left' ? [wall.startNodeId, wall.endNodeId] : [wall.endNodeId, wall.startNodeId] : null;
      });
      endpoints.forEach((p, i) => { if (!p || p[1] !== endpoints[(i + 1) % endpoints.length]?.[0]) blocking.push(`„${element.label}“: Raumgrenze ist nicht geschlossen.`); });
      const slopes=element.ceilingSlopes??[];
      if(slopes.length&&element.phase!=='demolition'){
        if(new Set(slopes.map(s=>s.wallId)).size!==slopes.length)blocking.push(`„${element.label}“: an jeder Wand kann nur eine Dachschräge beginnen.`);
        const edges=roomClearEdges(snapshot,element.id);if(!edges)issue(`„${element.label}“: Die Dachschräge braucht einen geschlossenen Raum mit bekannten Wandstärken und wird bis dahin nicht berechnet.`);
        for(const slope of slopes){
          const wall=elements.get(slope.wallId),height=flatCeilingHeight(snapshot,element);
          if(!element.boundary.some(b=>b.wallId===slope.wallId)){blocking.push(`„${element.label}“: Die Wand der Dachschräge gehört nicht zu diesem Raum.`);continue;}
          if(height!==null&&Number(slope.kneeHeightMm)+roomFloorLevel(snapshot,element)>=Number(height))blocking.push(`„${element.label}“: Der Kniestock an „${wall!.label}“ muss niedriger sein als die Raumhöhe von ${millimetres(Number(height))} mm.`);
          // A roof rises from an outer edge of the room, never from a wall with floor on both sides of its line.
          const plane=ceilingPlanes(snapshot,element.id).find(p=>p.wallId===slope.wallId);if(plane&&edges!.some(e=>[e.from,e.to].some(p=>plane.nx*Number(p.xMm)+plane.ny*Number(p.yMm)-plane.offset<-1)))blocking.push(`„${element.label}“: An „${wall!.label}“ kann keine Dachschräge beginnen, weil der Raum über die Flucht dieser Wand hinausreicht. Eine Außenkante des Raums wählen.`);
        }
        const free=slopeClearance(snapshot,element.id);
        if(free)for(const body of snapshot.elements){
          if(body.phase==='demolition'||!(['catalog_object','stone_piece','surface'].includes(body.kind)))continue;
          const shape=body.kind==='catalog_object'?body.footprint:body.kind==='stone_piece'?body.finishedContour:body.kind==='surface'?body.contour:null;if(!shape)continue;
          const tall=body.kind==='catalog_object'?Number(measureValue(snapshot,body.heightMeasureId??null)??0):body.kind==='stone_piece'?-Number(measureValue(snapshot,body.thicknessMeasureId)??0):0;
          let deepest=0,clear=0;try{const matrix=surfaceMatrix(snapshot,body.id);for(const part of contourParts(shape))for(const p of sampleRing(part.outer))for(const z of tall?[0,tall]:[0]){const q=applyMatrix({...p,zMm:mm(z)},matrix),height=free.at(Number(q.xMm),Number(q.yMm));if(height===null)continue;const over=Number(q.zMm)-free.baseZ-height;if(over>deepest){deepest=over;clear=height-free.floor;}}}catch{continue;}
          if(deepest>5)warnings.push(`„${body.label}“ ragt ${millimetres(Math.round(deepest))} mm in die Dachschräge. An dieser Stelle sind ${millimetres(Math.round(clear))} mm Höhe frei.`);
        }
      }
      const boundary = roomContour(snapshot, element.id);
      if (boundary) validateContour(boundary).forEach(message => blocking.push(`„${element.label}“: ${message}`));
      for (const layer of element.floorLayers) positive(element, layer.thicknessMeasureId);
    }
    if (element.kind === 'stone_piece') {
      positive(element, element.thicknessMeasureId);
      const rawValues=[element.roughWidthMeasureId??null,element.roughHeightMeasureId??null,element.roughThicknessMeasureId??null].map(id=>measureValue(snapshot,id));for(const id of[element.roughWidthMeasureId,element.roughHeightMeasureId,element.roughThicknessMeasureId])if(id)positive(element,id);const bounds=contourBounds(element.finishedContour),required=[bounds.width,bounds.height,measureValue(snapshot,element.thicknessMeasureId)];for(let i=0;i<3;i++)if(rawValues[i]!==null&&required[i]!==null&&new D(rawValues[i]!).lt(required[i]!))blocking.push(`„${element.label}“: Rohmaß ${['X','Y','Stärke'][i]} unterschreitet das Fertigmaß im lokalen Bauteilbezug.`);if(!element.stockItemId&&rawValues.some(value=>value===null))issue(`„${element.label}“: vorgesehenes Rohmaß oder konkrete Rohplatte und Zuschnittbezug sind noch offen.`);
      for (const edge of element.edgeTreatments) if (edge.edgeIndex >= contourEdges(element.finishedContour).length) blocking.push(`„${element.label}“: Kantenbearbeitung verweist auf unbekannte Kante.`);
      for (const id of element.machiningFeatureIds) { const feature = elements.get(id); if (feature?.kind !== 'machining' || feature.hostElementId !== element.id) blocking.push(`„${element.label}“: Bearbeitungsbezug ${id} ist widersprüchlich.`); }
    }
    if (element.kind === 'machining') {
      const host = elements.get(element.hostElementId);
      if (host?.kind !== 'stone_piece') blocking.push(`„${element.label}“: Bearbeitung braucht ein Natursteinbauteil.`);
      else {
        if(element.machiningType==='miter'){try{if(!element.miter)throw Error('Kantenbezug und ausdrücklicher Gehrungswinkel fehlen.');const expected=miterCut(snapshot,host,element.miter.edgeIndex,element.miter.angleDeg,element.face);if(JSON.stringify(expected.contour)!==JSON.stringify(element.contour))throw Error('Gehrungskontur entspricht nicht dem tatsächlichen Kanten-/Winkelbezug.');const required=measureValue(snapshot,element.minimumWebMeasureId);if(required!==null&&new D(expected.remainingWidthMm).lt(required))throw Error('Gehrung unterschreitet den ausdrücklich geforderten verbleibenden Bauteilquerschnitt.');}catch(error){blocking.push(`„${element.label}“: ${(error as Error).message}`);}}
        else if (!contourEdges(element.contour).every(edge => pointInContour(edge.from, host.finishedContour)) || contourEdges(element.contour).some(a => contourEdges(host.finishedContour).some(b => edgeIntersections(a, b).length))) blocking.push(`„${element.label}“: Ausschnitt/Bohrung liegt außerhalb oder auf der Außenkante des Bauteils.`);
        const depth = machiningDepth(snapshot,element), thickness = measureValue(snapshot, host.thicknessMeasureId);
        if(element.machiningType!=='cutout'&&element.machiningType!=='miter'&&(!element.depthMeasureId||depth===null))issue(`„${element.label}“: tatsächliche Bearbeitungstiefe ist noch offen.`);
        if (depth !== null && thickness !== null && element.machiningType !== 'cutout' && new D(depth).gt(thickness)) blocking.push(`„${element.label}“: Bearbeitungstiefe überschreitet die Materialstärke.`);
        const minimumWeb=measureValue(snapshot,element.minimumWebMeasureId),boundaries=contourRings(host.finishedContour);
        const peers=snapshot.elements.filter(e=>e.kind==='machining'&&e.hostElementId===host.id&&e.id!==element.id&&e.phase!=='demolition');
        for(const peer of peers)if(peer.kind==='machining'){
          if(edgeSetsIntersect(contourEdges(peer.contour),contourEdges(element.contour))||contourParts(peer.contour).some(p=>pointInContour(p.outer[0].from,element.contour))||contourParts(element.contour).some(p=>pointInContour(p.outer[0].from,peer.contour)))blocking.push(`„${element.label}“: Bearbeitung überdeckt „${peer.label}“.`);
          boundaries.push(...contourRings(peer.contour));
        }
        if(minimumWeb!==null&&element.machiningType!=='miter'){const boundaryError=D.max(host.finishedContour.importProvenance?.curveErrorBoundMm??0,...peers.flatMap(p=>p.kind==='machining'?[p.contour.importProvenance?.curveErrorBoundMm??0]:[])),gap=D.max(0,new D(edgeSetDistanceMm(contourEdges(element.contour),boundaries.flat())).minus(element.contour.importProvenance?.curveErrorBoundMm??0).minus(boundaryError));if(gap.lt(minimumWeb))blocking.push(`„${element.label}“: Reststeg ${gap.toFixed()} mm unterschreitet das ausdrücklich geforderte Maß ${minimumWeb} mm.`);}
      }
      positive(element, element.depthMeasureId); positive(element, element.minimumWebMeasureId,true);
      if(!element.minimumWebMeasureId)issue(`„${element.label}“: erforderlichen Mindestreststeg ausdrücklich festlegen; ein unbekannter Wert gilt nicht als null.`);
      if (element.machiningType === 'borehole' && !element.confirmedFasteningAssetVersionId) issue(`„${element.label}“: keine bestätigten Befestigungsdaten; keine Bohrschablone freigeben.`);
    }
    if (element.kind === 'catalog_object') {
      if(element.productVariantVersionId.startsWith('unassigned'))issue(`„${element.label}“: neutrale Form, noch kein bestellbares Produkt zugeordnet.`);
      if(element.heightMeasureId)positive(element,element.heightMeasureId);
      if (element.accuracy === 'approximate'&&!(element.footprint.importProvenance?.review&&snapshot.assetManifest.some(a=>a.assetVersionId===element.assetVersionId&&a.geometryVerified&&a.rightsVerified))) issue(`„${element.label}“: Darstellung vereinfacht; Produktgeometrie nicht verifiziert.`);
      if (element.accuracy === 'verified_original') {
        const asset = snapshot.assetManifest.find(a => a.assetVersionId === element.assetVersionId);
        if (!asset?.geometryVerified || !asset.rightsVerified) blocking.push(`„${element.label}“: Originalgenauigkeit benötigt ein geometrisch und rechtlich geprüftes Asset.`);
      }
    }
    if (element.kind === 'inscription') {
      if(snapshot.elements.some(e=>e.kind==='slope'&&e.hostElementId===element.surfaceElementId&&e.phase!=='demolition'))issue('Inschrift auf geneigter Bezugsfläche: eigener vermessener orthogonaler Schriftframe erforderlich.');
      const surface = elements.get(element.surfaceElementId);
      if (!surface || !['stone_piece','surface'].includes(surface.kind)) blocking.push(`„${element.label}“: Beschriftungsfläche fehlt.`);
      if (element.phase === 'existing' && !element.locked) blocking.push(`„${element.label}“: Bestandsinschrift muss gesperrt bleiben.`);
      positive(element, element.requestedHeightMeasureId); positive(element, element.requestedLowercaseHeightMeasureId); positive(element, element.requestedMaxWidthMeasureId); positive(element, element.lineGapMeasureId, true);
      if (!element.exactText.trim()) issue(`„${element.label}“: wörtlicher Inschrifttext fehlt.`);
      if (element.fontVariantVersionId.startsWith('unselected')) issue(`„${element.label}“: konkrete Herstellerschrift auswählen.`);
      if (element.renderingBasis === 'shop_image_reference') warnings.push(`„${element.label}“: Herstellerbildreferenz, keine belegte Einzelzeichenbreite oder Bohrgeometrie. Lieferantensatz anfordern.`);
      else {
        const assets = element.glyphPlacements.map(g => snapshot.assetManifest.find(a => a.assetVersionId === g.glyphAssetVersionId));
        if (!element.glyphPlacements.length || assets.some(a => !a?.geometryVerified || !a.rightsVerified)) blocking.push(`„${element.label}“: verifizierte Glyphen benötigen freigegebene Originalkonturen/-modelle und Nutzungsrechte.`);
        const glyphText = element.glyphPlacements.map(g => g.codepointText).join('').replace(/\s/g, '');
        if (glyphText !== element.exactText.replace(/\s/g, '')) blocking.push(`„${element.label}“: Originalglyphen decken den wörtlichen Text nicht ab.`);
      }
      for (const id of element.referenceAssetVersionIds) if (!snapshot.assetManifest.some(a => a.assetVersionId === id)) blocking.push(`„${element.label}“: Bildreferenz ${id} fehlt im Revisionsmanifest.`);
      const lettered = surface?.kind === 'stone_piece' ? surface.finishedContour : surface?.kind === 'surface' ? surface.contour : null;
      if (lettered && letteringLeavesSurface(snapshot, element, lettered)) warnings.push(`„${element.label}“: Der Schriftblock reicht voraussichtlich über die Beschriftungsfläche hinaus. Lage, Zeichenhöhe oder Zeilen anpassen.`);
      if (surface?.kind === 'stone_piece') {
        const limit = measureValue(snapshot, element.requestedMaxWidthMeasureId);
        const bounds = surface.finishedContour.outer.flatMap(e => [e.from, e.to]);
        const width = D.max(...bounds.map(p => new D(p.xMm))).minus(D.min(...bounds.map(p => new D(p.xMm))));
        if (limit !== null && new D(limit).gt(width)) issue(`„${element.label}“: angefragte maximale Schriftbreite überschreitet die Steinbreite.`);
      }
    }
    if (element.kind === 'dimension'){
      if(element.mode==='reference'&&measurements[element.measureId]?.semantic!=='derived')blocking.push(`„${element.label}“: Referenzmaß muss vom Kernel abgeleitet sein.`);
      positive(element,element.measureId);
      const nodes=element.refs.map(r=>elements.get(r.elementId));if(nodes.length===2&&nodes.every(n=>n?.kind==='node')){const value=measureValue(snapshot,element.measureId);if(value!==null&&new D(distance(worldPoint(snapshot,nodes[0]!.id),worldPoint(snapshot,nodes[1]!.id))).minus(value).abs().gt('0.01'))blocking.push(`„${element.label}“: Maß widerspricht den beiden Bezugsknoten.`);}
      for(const ref of element.refs){const host=elements.get(ref.elementId),value=measureValue(snapshot,element.measureId);if(host?.kind==='stone_piece'&&value!==null&&['width','height'].includes(ref.feature)){const bounds=contourBounds(host.finishedContour),actual=ref.feature==='width'?bounds.width:bounds.height;if(new D(actual).minus(value).abs().gt('0.01'))blocking.push(`„${element.label}“: bemaßtes ${ref.feature==='width'?'Breiten':'Höhen'}maß widerspricht der Fertigkontur.`);}}
    }
    if(element.kind==='connection'&&!element.specificationVersionId)issue(`„${element.label}“: fachliche Anschluss-/Ausführungsreferenz noch offen.`);
    if(element.kind==='clearance'&&!element.ruleVersionId)issue(`„${element.label}“: bestätigte Freiraum-/Einbauregel noch offen.`);
    if (element.kind === 'slope') { positive(element, element.riseMeasureId, true,true); positive(element, element.runMeasureId);const rise=measureValue(snapshot,element.riseMeasureId),run=measureValue(snapshot,element.runMeasureId);if(rise!==null&&new D(rise).minus(new D(element.end.zMm).minus(element.start.zMm)).abs().gt('0.01'))blocking.push('Gefälle '+element.label+': Höhenunterschied widerspricht den Bezugspunkten.');if(run!==null&&new D(run).minus(distance(element.start,element.end)).abs().gt('0.01'))blocking.push('Gefälle '+element.label+': Lauflänge widerspricht den Bezugspunkten.');if(snapshot.elements.filter(e=>e.kind==='slope'&&e.hostElementId===element.hostElementId&&e.phase!=='demolition').length>1)blocking.push('Mehrere Gefälleebenen brauchen getrennte Bezugsflächen.');const host=elements.get(element.hostElementId);if(host&&!['stone_piece','surface'].includes(host.kind))blocking.push('Gefälle benötigt eine konkrete Stein- oder Belagsfläche.'); if (!element.ruleVersionId) issue(`„${element.label}“: Gefälle ohne bestätigte Ausführungsregel.`); }
    if (element.kind === 'grave_border') { positive(element, element.widthMeasureId); positive(element, element.heightMeasureId); }
    if(element.kind==='plan_reference'){
      if(new Set(element.calibration.segments.map(s=>s.axis)).size!==element.calibration.segments.length)blocking.push('Quellplan: doppelte Kalibrierachse.');
      for(const segment of element.calibration.segments)for(const p of[segment.a,segment.b])if(new D(p.xPx).lt(0)||new D(p.yPx).lt(0)||new D(p.xPx).gt(element.widthPx)||new D(p.yPx).gt(element.heightPx))blocking.push('Quellplan: Kalibrierpunkt liegt außerhalb der eingefrorenen Rasterseite.');
      if(new D(element.calibration.toleranceMm).lt(0))blocking.push('Quellplan: Kontrolltoleranz darf nicht negativ sein.');
      warnings.push(`„${element.label}“: versionierte Quellenreferenz; Kalibrierung und erkannte Maße bleiben ungeprüfte Importdaten.`);
    }
    if (element.kind === 'technical_note' && element.category === 'approval_required') issue(`„${element.label}“: ${element.text}`);
  }
  const wallKeys = new Map<string, string>();
  for (const e of snapshot.elements) if (e.kind === 'wall') {
    const key = [e.startNodeId, e.endNodeId].sort().join('|');
    if (wallKeys.has(key)) blocking.push(`Gemeinsame Wand doppelt angelegt: „${wallKeys.get(key)}“ und „${e.label}“.`);
    wallKeys.set(key, e.label);
  }
  const occupiedSides=new Map<string,string>();
  for(const room of snapshot.elements)if(room.kind==='room'&&room.phase!=='demolition')for(const boundary of room.boundary){const key=boundary.wallId+':'+boundary.side,other=occupiedSides.get(key);if(other)blocking.push(`„${room.label}“ und „${other}“ nutzen dieselbe Wandseite. Eine gemeinsame Wand begrenzt benachbarte Räume auf gegenüberliegenden Seiten.`);else occupiedSides.set(key,room.label);}
  wallJoinConsistencyIssues(snapshot).forEach(issue);
  blocking.push(...validateConstraints(snapshot,issue));
  // Explicit clearance regions and door movement areas are part of the real model.
  for (const clearance of snapshot.elements.filter(e => e.kind === 'clearance')) {
    if (clearance.kind !== 'clearance' || clearance.phase === 'demolition') continue;
    const zone = worldFootprint(snapshot, clearance);
    if (!zone) continue;const space=verticalExtent(snapshot,clearance);
    for (const candidate of snapshot.elements.filter(e => ['catalog_object','stone_piece'].includes(e.kind) && e.id !== clearance.hostElementId && e.phase !== 'demolition')) {
      // The free zone stands on the floor, and only bodies at its height can obstruct it.
      if(candidate.kind==='stone_piece'&&candidate.purpose==='floor')continue;
      const extent=verticalExtent(snapshot,candidate);if(space&&extent&&(extent.high<=space.low+.005||extent.low>=space.high-.005))continue;
      const part = worldFootprint(snapshot, candidate);
      if (part && new D(contourAreaMm2(part)).abs().gt('0.01') && (contourEdges(part).some(e => pointInContour(e.from, zone)) || contourEdges(zone).some(e => pointInContour(e.from, part)) || contourEdges(part).some(a => contourEdges(zone).some(b => edgeIntersections(a,b).length)))) blocking.push(`Freizuhaltende Zone „${clearance.label}“ kollidiert mit „${candidate.label}“.`);
    }
  }
  for(const door of snapshot.elements){
    if(door.kind!=='opening'||door.phase==='demolition')continue;const swing=doorSwingContour(snapshot,door);if(!swing)continue;
    const wall=elements.get(door.wallId),sill=measureValue(snapshot,door.sillHeightMeasureId),height=measureValue(snapshot,door.heightMeasureId);if(wall?.kind!=='wall'||sill===null||height===null)continue;
    const base=Number(worldPoint(snapshot,wall.startNodeId).zMm)+Number(sill),top=base+Number(height);
    for(const candidate of snapshot.elements){
      if(!['catalog_object','stone_piece'].includes(candidate.kind)||candidate.phase==='demolition')continue;
      const footprint=worldFootprint(snapshot,candidate);if(!footprint||Number(contourAreaMm2(footprint))<.0001)continue;
      const planOverlap=edgeSetsIntersect(contourEdges(footprint),contourEdges(swing))||contourParts(footprint).some(part=>pointInContour(part.outer[0].from,swing))||swing.outer.some(edge=>pointInContour(edge.from,footprint));if(!planOverlap)continue;
      const t=candidate.kind==='stone_piece'?measureValue(snapshot,candidate.thicknessMeasureId):candidate.kind==='catalog_object'?measureValue(snapshot,candidate.heightMeasureId??null):null;
      if(t===null){issue(`Türschwenkbereich „${door.label}“: Höhenhülle von „${candidate.label}“ ist noch ungeklärt.`);continue;}
      const matrix=candidate.kind==='stone_piece'?surfaceMatrix(snapshot,candidate.id):worldMatrix(snapshot,candidate.id),localZ=candidate.kind==='stone_piece'?-Number(t):Number(t),source=candidate.kind==='stone_piece'?candidate.finishedContour:candidate.kind==='catalog_object'?candidate.footprint:null;if(!source)continue;
      const levels=contourParts(source).flatMap(part=>sampleRing(part.outer).flatMap(point=>[0,localZ].map(z=>Number(applyMatrix({...point,zMm:mm(z)},matrix).zMm)))),low=levels.reduce((a,b)=>Math.min(a,b),Infinity),high=levels.reduce((a,b)=>Math.max(a,b),-Infinity);if(high<=base+.005||low>=top-.005)continue;
      if(planOverlap)blocking.push(`Türschwenkbereich „${door.label}“ kollidiert mit „${candidate.label}“.`);
    }
  }
  if (placed) spatialConflicts(snapshot).forEach(conflict => issue(conflict.message));
  if (snapshot.geometryEngineVersion !== GEOMETRY_ENGINE_VERSION) issue(`Plan verwendet ${snapshot.geometryEngineVersion}; technische Migration vor Freigabe prüfen.`);
  if (!snapshot.elements.some(e => ['stone_piece','room','surface','catalog_object'].includes(e.kind))) issue('Plan enthält noch kein Bauteil oder keinen Raum.');
  return { blocking: [...new Set(blocking)], warnings: [...new Set(warnings)] };
}
