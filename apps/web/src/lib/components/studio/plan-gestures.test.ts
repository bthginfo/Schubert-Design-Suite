import { describe, expect, it, vi } from 'vitest';
import { planGestures, span, wheelZoom } from './plan-gestures.ts';

/** A surface without a browser: only listeners and a place on the page. */
function surface() {
  const listeners = new Map<string, (event: any) => void>();
  const node = { getBoundingClientRect: () => ({ left: 10, top: 20 }), addEventListener: (name: string, run: any) => listeners.set(name, run), removeEventListener: (name: string) => listeners.delete(name) };
  const send = (name: string, event: object) => { const full = { pointerType: 'touch', isPrimary: false, preventDefault: vi.fn(), stopPropagation: vi.fn(), ...event }; listeners.get(name)!(full); return full; };
  return { node: node as unknown as Element, send, listeners };
}
describe('two fingers and wheel on the plan', () => {
  it('leaves one finger to the plan and takes over with the second', () => {
    const plan = { zoom: () => 1, begin: vi.fn(), zoomTo: vi.fn(), panBy: vi.fn() }, { node, send, listeners } = surface(), leave = planGestures(plan)(node);
    expect(send('pointerdown', { pointerId: 1, isPrimary: true, clientX: 100, clientY: 100 }).stopPropagation).not.toHaveBeenCalled();
    send('pointermove', { pointerId: 1, clientX: 110, clientY: 100 }); expect(plan.panBy).not.toHaveBeenCalled();
    expect(send('pointerdown', { pointerId: 2, clientX: 210, clientY: 100 }).stopPropagation).toHaveBeenCalled(); expect(plan.begin).toHaveBeenCalledOnce();
    // Twice the distance is twice the size, around the point between the fingers.
    send('pointermove', { pointerId: 2, clientX: 310, clientY: 100 });
    expect(plan.zoomTo).toHaveBeenLastCalledWith(2, { x: 200, y: 80 }); expect(plan.panBy).toHaveBeenLastCalledWith(50, 0);
    send('pointerup', { pointerId: 2 }); plan.panBy.mockClear(); send('pointermove', { pointerId: 1, clientX: 0, clientY: 0 }); expect(plan.panBy).not.toHaveBeenCalled();
    leave?.(); expect(listeners.size).toBe(0);
  });
  it('zooms with the wheel where the pointer is and moves sideways with shift', () => {
    const plan = { zoom: () => 1, begin: vi.fn(), zoomTo: vi.fn(), panBy: vi.fn() }, { node, send } = surface(); planGestures(plan)(node);
    send('wheel', { deltaX: 0, deltaY: -100, deltaMode: 0, clientX: 60, clientY: 70, ctrlKey: false, metaKey: false, shiftKey: false });
    expect(plan.zoomTo.mock.calls[0]![0]).toBeCloseTo(1.15, 2); expect(plan.zoomTo.mock.calls[0]![1]).toEqual({ x: 50, y: 50 });
    send('wheel', { deltaX: 0, deltaY: 40, deltaMode: 0, clientX: 60, clientY: 70, ctrlKey: false, metaKey: false, shiftKey: true }); expect(plan.panBy).toHaveBeenCalledWith(-40, 0);
  });
  it('never jumps with a very fast wheel', () => { expect(wheelZoom(1, 5000, 0, false)).toBeGreaterThan(.75); expect(wheelZoom(1, 3, 1, false)).toBeLessThan(1); expect(span({ x: 0, y: 0 }, { x: 0, y: 0 }).width).toBe(1); });
});
