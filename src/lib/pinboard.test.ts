import { describe, expect, it } from 'vitest';
import { createInitialState, injectWeird, moveResident, replay, runScenario, sanitizeText } from './pinboard';

describe('pinboard engine', () => {
  it('is deterministic by seed', () => {
    expect(createInitialState('morning-ryo')).toEqual(createInitialState('morning-ryo'));
  });

  it('moves a resident and changes thread records', () => {
    const state = moveResident(createInitialState('a'), 'mika', 80, 80);
    expect(state.residents.find((r) => r.id === 'mika')?.x).toBe(80);
    expect(state.memories.at(-1)?.kind).toBe('drag');
  });

  it('sanitizes hostile input into folklore', () => {
    expect(sanitizeText('<img src=x onerror=alert(1)> javascript:')).not.toContain('<');
    const state = injectWeird(createInitialState('x'), '<svg onload=alert(1)>DROP');
    expect(state.quarantine[0]).toContain('svg');
    expect(state.quarantine[0]).not.toContain('onload=');
  });

  it('replay creates a new loop memory', () => {
    const state = replay(createInitialState('loop'), 2);
    expect(state.loop).toBe(2);
    expect(state.memories.some((m) => m.text.includes('2周目'))).toBe(true);
  });

  it('scenario supports repeated identical actions without duplicate ids', () => {
    const state = runScenario('dup', ['weird', 'weird', 'drag:mika:20:20', 'drag:mika:20:20'], '<b>same</b>');
    const ids = state.memories.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
