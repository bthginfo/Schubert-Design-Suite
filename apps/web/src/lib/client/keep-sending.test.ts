import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {keepSending} from './keep-sending.ts';

describe('sending from the field', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  /** Each answer says whether something still waits afterwards; an error stands for a send without an answer. */
  function setup(answers: (boolean | Error)[]) {
    const place = new EventTarget(), page = Object.assign(new EventTarget(), {hidden: false}); let calls = 0;
    const sender = keepSending(async () => { const answer = answers[Math.min(calls++, answers.length - 1)]!; if (answer instanceof Error) throw answer; return answer; }, {place, page, first: 1000, longest: 4000});
    return {place, page, sender, calls: () => calls};
  }
  const pass = (time: number) => vi.advanceTimersByTimeAsync(time);
  it('sends at once, when the network is back and when somebody returns to the page', async () => {
    const run = setup([false]); await pass(0); expect(run.calls()).toBe(1);
    run.place.dispatchEvent(new Event('online')); await pass(0); expect(run.calls()).toBe(2);
    run.place.dispatchEvent(new Event('focus')); await pass(0); expect(run.calls()).toBe(3);
    run.page.hidden = true; run.page.dispatchEvent(new Event('visibilitychange')); await pass(0); expect(run.calls()).toBe(3);
    run.page.hidden = false; run.page.dispatchEvent(new Event('visibilitychange')); await pass(0); expect(run.calls()).toBe(4);
    await pass(3_600_000); expect(run.calls()).toBe(4); run.sender.stop();
  });
  it('tries again by itself while something waits, less and less often', async () => {
    const run = setup([new Error('Kein Netz'), true, true, true, false]); await pass(0); expect(run.calls()).toBe(1);
    await pass(999); expect(run.calls()).toBe(1); await pass(1); expect(run.calls()).toBe(2);
    await pass(2000); expect(run.calls()).toBe(3); await pass(4000); expect(run.calls()).toBe(4); await pass(4000); expect(run.calls()).toBe(5);
    await pass(3_600_000); expect(run.calls()).toBe(5); run.sender.stop();
  });
  it('never sends twice at the same time, but once more if something happened meanwhile', async () => {
    let calls = 0, answer: (waits: boolean) => void = () => {}; const place = new EventTarget(), page = Object.assign(new EventTarget(), {hidden: false});
    const sender = keepSending(() => { calls++; return new Promise(resolve => { answer = resolve; }); }, {place, page});
    place.dispatchEvent(new Event('online')); place.dispatchEvent(new Event('focus')); await pass(0); expect(calls).toBe(1);
    answer(false); await pass(0); expect(calls).toBe(2); answer(false); await pass(0); expect(calls).toBe(2); sender.stop();
  });
  it('plans one more try when something new waits, and only one', async () => {
    const run = setup([false]); await pass(0); run.sender.later(); run.sender.later(); await pass(999); expect(run.calls()).toBe(1);
    await pass(1); expect(run.calls()).toBe(2); await pass(3_600_000); expect(run.calls()).toBe(2); run.sender.stop();
  });
  it('stops with the page', async () => {
    const run = setup([true]); await pass(0); run.sender.stop();
    run.place.dispatchEvent(new Event('online')); run.sender.later(); await pass(3_600_000); expect(run.calls()).toBe(1);
  });
});
