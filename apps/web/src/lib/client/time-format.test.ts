import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {sessionState} from './time-format.ts';

const source = (path: string) => readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');
/** Every state the commands write to a session, plus the default of the table. */
const written = ['packages/application/src/workforce.ts', 'packages/application/src/time-review.ts'].flatMap(path => source(path).split(/(?=r\.(?:insert|update|db)\b)/).filter(part => /^r\.(insert|update)\('time_sessions'|UPDATE time_sessions/.test(part)).flatMap(part => [...part.matchAll(/status(?::|=)\s*(?:nextKind==='break'\?)?'(\w+)'(?::'(\w+)')?/g)].flatMap(match => [match[1], match[2]]))).filter((status): status is string => !!status);

describe('state of a session', () => {
  it('finds the states in the commands', () => { expect(new Set(written)).toEqual(new Set(['working', 'paused', 'finished', 'submitted', 'approved'])); });
  it('has plain words for every state the server writes, and for rows without one', () => {
    for (const status of new Set([...written, 'draft', '', undefined])) for (const ended_at of [null, '2026-12-24T09:00:00Z']) expect(['Läuft', 'Pause', 'Beendet', 'Abgegeben', 'Genehmigt']).toContain(sessionState({status, ended_at}).text);
    expect(sessionState({status: 'draft', ended_at: '2026-12-24T09:00:00Z'}).text).toBe('Beendet'); expect(sessionState({status: 'working', ended_at: null}).text).toBe('Läuft');
    expect(sessionState({status: 'submitted', ended_at: '2026-12-24T09:00:00Z'}).text).toBe('Abgegeben');
  });
});
