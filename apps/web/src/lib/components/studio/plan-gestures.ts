/**
 * Wheel and two fingers on the plan. One finger works on the plan, two fingers only move and enlarge it, so
 * nobody shifts a stone while looking around.
 */
export type PlanGestures = {
  zoom: () => number;
  /** A second finger came down: whatever the first one began is dropped. */ begin: () => void;
  zoomTo: (zoom: number, at: { x: number; y: number }) => void;
  /** Pixels on the surface. */ panBy: (dx: number, dy: number) => void;
};
type Spot = { x: number; y: number };
/** Middle and distance of two fingers. */
export const span = (a: Spot, b: Spot) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, width: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) });
/** One notch of a mouse wheel is a step of about 15 %; a touchpad sends many small ones. */
export const wheelZoom = (zoom: number, deltaY: number, deltaMode: number, pinch: boolean) => zoom * Math.exp(-Math.max(-160, Math.min(160, deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 400 : 1))) * (pinch ? .01 : .0014));

export function planGestures(plan: PlanGestures) {
  return (node: Element) => {
    const fingers = new Map<number, Spot>(); let from: { zoom: number; width: number } | null = null, last: Spot = { x: 0, y: 0 };
    const local = (x: number, y: number) => { const box = node.getBoundingClientRect(); return { x: x - box.left, y: y - box.top }; };
    const pair = () => { const [a, b] = [...fingers.values()]; return span(a!, b!); };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      if (event.isPrimary) fingers.clear();
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.size < 2) return;
      event.stopPropagation(); event.preventDefault();
      if (fingers.size === 2) { const now = pair(); plan.begin(); from = { zoom: plan.zoom(), width: now.width }; last = now; }
    };
    const move = (event: PointerEvent) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (!from || fingers.size < 2) return;
      event.stopPropagation(); event.preventDefault();
      const now = pair(); plan.panBy(now.x - last.x, now.y - last.y); last = now; plan.zoomTo(from.zoom * now.width / from.width, local(now.x, now.y));
    };
    const up = (event: PointerEvent) => { if (!fingers.delete(event.pointerId) || !from) return; event.stopPropagation(); if (!fingers.size) from = null; };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.ctrlKey && !event.metaKey && (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))) { plan.panBy(-(event.deltaX || event.deltaY), 0); return; }
      plan.zoomTo(wheelZoom(plan.zoom(), event.deltaY, event.deltaMode, event.ctrlKey || event.metaKey), local(event.clientX, event.clientY));
    };
    const early = { capture: true };
    node.addEventListener('pointerdown', down as EventListener, early); node.addEventListener('pointermove', move as EventListener, early);
    node.addEventListener('pointerup', up as EventListener, early); node.addEventListener('pointercancel', up as EventListener, early);
    node.addEventListener('wheel', wheel as EventListener, { passive: false });
    return () => {
      node.removeEventListener('pointerdown', down as EventListener, early); node.removeEventListener('pointermove', move as EventListener, early);
      node.removeEventListener('pointerup', up as EventListener, early); node.removeEventListener('pointercancel', up as EventListener, early);
      node.removeEventListener('wheel', wheel as EventListener);
    };
  };
}
