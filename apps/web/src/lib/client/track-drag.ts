export type Point = {x: number; y: number};
export type DragHandlers = {start: (point: Point) => void; move: (point: Point) => void; drop: (point: Point) => void; cancel: () => void};

let fingerDrag = false;
/** While something is being moved, no text on the page may be selected; what was selected before is let go. */
function textStill(on: boolean) {
  const {style} = document.documentElement;
  style.setProperty('-webkit-user-select', on ? 'none' : ''); style.setProperty('user-select', on ? 'none' : '');
  if (on) getSelection()?.removeAllRanges();
}
const still = (event: Event) => event.preventDefault();
/** On the element that contains everything draggable: once a finger has picked something up, the page no longer scrolls under it. */
export function dragSurface(node: HTMLElement) {
  const hold = (event: TouchEvent) => { if (fingerDrag && event.cancelable) event.preventDefault(); };
  node.addEventListener('touchmove', hold, {passive: false});
  return {destroy() { node.removeEventListener('touchmove', hold); }};
}

/**
 * One drag for mouse, pen and finger. Mouse and pen start after a few pixels; a finger has to rest first, so scrolling keeps working.
 * Escape and a lost pointer end it without a change. Near the top and bottom edge the page scrolls along.
 */
export function trackDrag(event: PointerEvent, handlers: DragHandlers, {rest = 320, slack = 5} = {}) {
  if (event.button !== 0 || !event.isPrimary) return;
  const finger = event.pointerType === 'touch', pointer = event.pointerId, from = {x: event.clientX, y: event.clientY};
  let last = from, active = false, frame = 0;
  const timer = finger ? setTimeout(() => begin(), rest) : undefined;
  // The browser would otherwise start to select text, or carry a link away, from the first pixel on.
  addEventListener('selectstart', still, true); addEventListener('dragstart', still, true);
  function begin() { active = true; fingerDrag = finger; textStill(true); handlers.start(from); frame = requestAnimationFrame(scroll); }
  function scroll() {
    // Something picked up near an edge must not run away; the page follows once the pointer heads for that edge.
    const below = last.y > from.y + 24 ? last.y - (innerHeight - 72) : 0, above = last.y < from.y - 24 ? 116 - last.y : 0, speed = below > 0 ? below : above > 0 ? -above : 0;
    if (speed) { const before = scrollY; window.scrollBy(0, Math.max(-14, Math.min(14, speed / 4))); if (scrollY !== before) handlers.move(last); }
    frame = requestAnimationFrame(scroll);
  }
  function move(next: PointerEvent) {
    if (next.pointerId !== pointer) return;
    last = {x: next.clientX, y: next.clientY};
    const far = Math.hypot(last.x - from.x, last.y - from.y) > slack;
    if (!active && far) { if (finger) return end(); begin(); }
    if (active) { next.preventDefault(); handlers.move(last); }
  }
  function end() {
    clearTimeout(timer); cancelAnimationFrame(frame); fingerDrag = false; if (active) textStill(false);
    removeEventListener('selectstart', still, true); removeEventListener('dragstart', still, true);
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', lost); removeEventListener('keydown', key, true); removeEventListener('blur', lost);
  }
  function up(next: PointerEvent) {
    if (next.pointerId !== pointer) return;
    const dropped = active; end();
    if (!dropped) return;
    // The click that follows a drag must not open the record underneath.
    const swallow = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
    addEventListener('click', swallow, {capture: true, once: true}); setTimeout(() => removeEventListener('click', swallow, true), 0);
    handlers.drop({x: next.clientX, y: next.clientY});
  }
  function lost() { const was = active; end(); if (was) handlers.cancel(); }
  function key(pressed: KeyboardEvent) { if (pressed.key === 'Escape' && active) { pressed.preventDefault(); pressed.stopPropagation(); lost(); } }
  addEventListener('pointermove', move, {passive: false}); addEventListener('pointerup', up); addEventListener('pointercancel', lost); addEventListener('keydown', key, true); addEventListener('blur', lost);
}

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Lets an element travel from where it was to where it is now. */
export function travel(node: HTMLElement | null | undefined, before: DOMRect | undefined, duration = 240) {
  if (!node || !before || calm()) return;
  const now = node.getBoundingClientRect(), x = before.left - now.left, y = before.top - now.top;
  if (Math.abs(x) + Math.abs(y) < 1) return;
  node.animate([{transform: `translate(${x}px, ${y}px)`}, {transform: 'none'}], {duration, easing: 'cubic-bezier(.3, .7, 0, 1)'});
}
