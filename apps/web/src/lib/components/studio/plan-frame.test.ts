import { describe, expect, it } from 'vitest';
import { onSurface, panForZoom, placeFrame, roomyMargins, snugMargins } from './plan-frame.ts';

const none = { left: 0, top: 0, right: 0, bottom: 0 }, surface = { width: 1368, height: 840 };

describe('Plan on the drawing surface', () => {
  it('centres the plan above the tool bar and keeps the aspect of the surface', () => {
    const placed = placeFrame({ x: 0, y: 0, width: 1200, height: 1600 }, surface, { ...none, bottom: 80 });
    expect(placed.scale).toBeCloseTo(1600 / 760, 6);
    expect(placed.width / placed.height).toBeCloseTo(1368 / 840, 6);
    expect(onSurface(placed, 600, 800)).toEqual({ x: expect.closeTo(684, 6), y: expect.closeTo(380, 6) });
  });
  it('does not move a stone that a sheet does not reach', () => {
    const frame = { x: -100, y: -1400, width: 1000, height: 1600 }, open = placeFrame(frame, surface, none), beside = placeFrame(frame, surface, { ...none, right: 360 });
    expect(beside).toEqual(open);
  });
  it('moves aside only as far as the sheet covers, then gets smaller', () => {
    const frame = { x: 0, y: 0, width: 5000, height: 4000 }, open = placeFrame(frame, surface, none), beside = placeFrame(frame, surface, { ...none, right: 360 });
    const width = 5000 / open.scale;
    expect(width).toBeCloseTo(1050, 6);
    expect(beside.scale).toBeCloseTo(5000 / 1008, 6);
    expect(onSurface(beside, 5000, 0).x).toBeCloseTo(1008, 6);
    const slight = placeFrame(frame, surface, { ...none, right: 200 });
    expect(slight.scale).toBe(open.scale);
    expect(onSurface(slight, 5000, 0).x).toBeCloseTo(1168, 6);
  });
  it('fills nine tenths of a phone with the stone and its measures', () => {
    const stone = { width: 800, height: 1200 }, phone = { width: 390, height: 582 }, body = { right: 48, top: 27 }, sides = snugMargins(stone, phone, { left: 44, right: 0, top: 0, bottom: 44 }, body);
    const placed = placeFrame({ x: -sides.left, y: -1200 - sides.top, width: 800 + sides.left + sides.right, height: 1200 + sides.top + sides.bottom }, phone, none);
    const left = onSurface(placed, 0, 0).x - 44, right = onSurface(placed, 800 + body.right, 0).x;
    expect((right - left) / phone.width).toBeGreaterThan(.9); expect(left).toBeGreaterThan(8); expect(right).toBeLessThan(phone.width - 8);
    expect(onSurface(placed, 0, 0).y + 44).toBeLessThan(phone.height); expect(onSurface(placed, 0, -1200 - body.top).y).toBeGreaterThan(8);
  });
  it('keeps three rows of measures above the tools and leaves a plan with one row as it was', () => {
    const stone = { width: 900, height: 1150 }, area = { width: 1368, height: 756 }, even = { left: 240, right: 240, top: 120, bottom: 120 };
    expect(roomyMargins(stone, area, even, { left: 44, right: 0, top: 0, bottom: 44 })).toEqual(even);
    const sides = roomyMargins(stone, area, even, { left: 44, right: 0, top: 0, bottom: 92 });
    const placed = placeFrame({ x: -sides.left, y: -1150 - sides.top, width: 900 + sides.left + sides.right, height: 1150 + sides.top + sides.bottom }, { width: 1368, height: 840 }, { ...none, bottom: 84 });
    expect(sides.top).toBe(even.top); expect(onSurface(placed, 0, 0).y + 92).toBeLessThan(756 - 12);
  });
  it('keeps the point under the pointer in place while zooming', () => {
    const extent = { width: 4400, height: 3600 }, at = { x: 300, y: 610 }, insets = { left: 0, top: 0, right: 360, bottom: 84 };
    const frame = (pan: { x: number; y: number }, zoom: number) => ({ x: -200 + pan.x, y: -3300 + pan.y, width: extent.width / zoom, height: extent.height / zoom });
    const pan = { x: 120, y: -45 }, before = placeFrame(frame(pan, 1.4), surface, insets), point = { x: before.x + at.x * before.scale, y: before.y + at.y * before.scale };
    const next = panForZoom(pan, extent, before, 1.4, 3.1, at), after = placeFrame(frame(next, 3.1), surface, insets);
    expect(onSurface(after, point.x, point.y)).toEqual({ x: expect.closeTo(at.x, 6), y: expect.closeTo(at.y, 6) });
  });
});
