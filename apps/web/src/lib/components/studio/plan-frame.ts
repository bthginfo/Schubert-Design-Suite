/** Where the plan sits on the drawing surface. Sheets and tools lie on top of the surface; the plan gives way only as far as it must. */
export type Frame = { x: number; y: number; width: number; height: number };
export type Insets = { left: number; top: number; right: number; bottom: number };
export type Size = { width: number; height: number };
/** View box of the whole surface, millimetres per pixel, and the pixel where the middle of the frame lies. */
export type Placement = Frame & { scale: number; middleX: number; middleY: number };

export function freeArea(surface: Size, insets: Insets): Size {
  return { width: Math.max(1, surface.width - insets.left - insets.right), height: Math.max(1, surface.height - insets.top - insets.bottom) };
}

/**
 * Fits the frame between the insets. As long as it fits beside an open sheet it keeps its scale, and it moves
 * sideways only by the part the sheet would cover: opening a sheet never makes a stone jump without need.
 */
export function placeFrame(frame: Frame, surface: Size, insets: Insets): Placement {
  const width = Math.max(1, surface.width), height = Math.max(1, surface.height), free = freeArea({ width, height }, insets);
  const scale = Math.max(frame.width / free.width, frame.height / free.height);
  const half = frame.width / scale / 2;
  const middleX = Math.min(Math.max(width / 2, insets.left + half), width - insets.right - half), middleY = insets.top + free.height / 2;
  return { scale, middleX, middleY, x: frame.x + frame.width / 2 - middleX * scale, y: frame.y + frame.height / 2 - middleY * scale, width: width * scale, height: height * scale };
}

export type Sides = { left: number; right: number; top: number; bottom: number };
/**
 * Little room (a phone, a low window): only sides that carry measures keep room for them, so the plan fills the width.
 * `reach` says in pixels how far the measures stand out, `body` in millimetres what a piece shows beyond its front.
 * The answer is in millimetres.
 */
export function snugMargins(bounds: Size, area: Size, reach: Sides, body = { right: 0, top: 0 }): Sides {
  const px = (value: number) => value > 0 ? value + 12 : 18, left = px(reach.left), right = px(reach.right), top = px(reach.top), bottom = px(reach.bottom);
  const scale = Math.max((bounds.width + body.right) / Math.max(80, area.width - left - right), (bounds.height + body.top) / Math.max(60, area.height - top - bottom), .001);
  return { left: left * scale, right: right * scale + body.right, top: top * scale + body.top, bottom: bottom * scale };
}

/**
 * Even margins on a large surface. A side on which several rows of measures stand gets what its outermost row needs,
 * so that no figure slides under the tools. `reach` in pixels, `even` and the answer in millimetres.
 */
export function roomyMargins(bounds: Size, area: Size, even: Sides, reach: Sides): Sides {
  const need = (value: number) => value > 0 ? value + 14 : 0;
  let sides = even;
  for (let round = 0; round < 6; round++) {
    const scale = Math.max((bounds.width + sides.left + sides.right) / Math.max(1, area.width), (bounds.height + sides.top + sides.bottom) / Math.max(1, area.height));
    sides = { left: Math.max(even.left, need(reach.left) * scale), right: Math.max(even.right, need(reach.right) * scale), top: Math.max(even.top, need(reach.top) * scale), bottom: Math.max(even.bottom, need(reach.bottom) * scale) };
  }
  return sides;
}

/**
 * New pan for a changed zoom, so that the plan under `at` (pixels on the surface) stays where it is.
 * `extent` is the size of the frame at 100 %.
 */
export function panForZoom(pan: { x: number; y: number }, extent: Size, placed: Placement, zoom: number, next: number, at: { x: number; y: number }) {
  const drift = placed.scale - placed.scale * zoom / next;
  return {
    x: pan.x + extent.width / 2 * (1 / zoom - 1 / next) + (at.x - placed.middleX) * drift,
    y: pan.y + extent.height / 2 * (1 / zoom - 1 / next) + (at.y - placed.middleY) * drift,
  };
}

/** Pixel on the surface for a point of the view box. */
export function onSurface(placed: Placement, x: number, y: number) { return { x: (x - placed.x) / placed.scale, y: (y - placed.y) / placed.scale }; }

/**
 * Lets the drawing travel from its old place to the new one. The plan is already drawn at its destination, only
 * the picture of it moves, so measures and hit areas are never in between.
 */
export function glide(canvas: SVGSVGElement, from: Placement, to: Placement, duration = 240) {
  const ratio = to.scale / from.scale, x = (to.x - from.x) / from.scale, y = (to.y - from.y) / from.scale;
  if (!Number.isFinite(ratio) || Math.abs(x) < .5 && Math.abs(y) < .5 && Math.abs(ratio - 1) < .002) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const running = canvas.getAnimations().filter(item => item.id === 'glide');
  const shown = running.length ? getComputedStyle(canvas).transform : 'none';
  for (const item of running) item.cancel();
  const start = `translate(${x}px, ${y}px) scale(${ratio})`;
  canvas.animate([{ transform: shown === 'none' ? start : `${shown} ${start}` }, { transform: 'none' }], { id: 'glide', duration, easing: 'cubic-bezier(.3, .7, 0, 1)' });
}
export function endGlide(canvas: SVGSVGElement) { for (const item of canvas.getAnimations()) if (item.id === 'glide') item.finish(); }
