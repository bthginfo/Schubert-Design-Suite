import {describe, expect, it} from 'vitest';
import {fetchSource, pauses} from '../scripts/fetch-source.mjs';

const url = 'https://raw.githubusercontent.com/google/fonts/abc/ofl/lora/Lora[wght].ttf';
/** Answers in order: a status, or an error thrown by the network. */
function server(...answers: (number | Error)[]) {
  const waited: number[] = [], lines: string[] = [];
  let calls = 0;
  const request = async () => {
    const answer = answers[Math.min(calls++, answers.length - 1)]!;
    if (answer instanceof Error) throw answer;
    return new Response(answer === 200 ? new Uint8Array([1, 2, 3]) : 'Unavailable', {status: answer});
  };
  return {waited, lines, calls: () => calls, options: {request, wait: async (ms: number) => { waited.push(ms); }, log: (line: string) => { lines.push(line); }}};
}

describe('Downloads for the build', () => {
  it('takes the first good answer without a pause', async () => {
    const source = server(200);
    expect([...await fetchSource(url, source.options)]).toEqual([1, 2, 3]);
    expect(source.waited).toEqual([]);
  });
  it('tries again after an outage and names file and reason', async () => {
    const source = server(503, new TypeError('fetch failed'), 429, 200);
    expect([...await fetchSource(url, source.options)]).toEqual([1, 2, 3]);
    expect(source.waited).toEqual(pauses.slice(0, 3));
    expect(source.lines[0]).toContain('Lora[wght].ttf: 503');
  });
  it('gives up after the last pause and still fails the build', async () => {
    const source = server(503);
    await expect(fetchSource(url, source.options)).rejects.toThrow('Planning asset download failed: Lora[wght].ttf: 503');
    expect(source.calls()).toBe(pauses.length + 1);
  });
  it('does not repeat a definite answer', async () => {
    const source = server(404, 200);
    await expect(fetchSource(url, source.options)).rejects.toThrow('404');
    expect(source.calls()).toBe(1);
  });
  it('refuses every other origin before asking it', async () => {
    const source = server(200);
    await expect(fetchSource('https://example.com/Lora.ttf', source.options)).rejects.toThrow('Unapproved');
    await expect(fetchSource('http://raw.githubusercontent.com/Lora.ttf', source.options)).rejects.toThrow('Unapproved');
    expect(source.calls()).toBe(0);
  });
});
