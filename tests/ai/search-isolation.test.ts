import { isDeepStrictEqual } from 'node:util';
import { expect, test, vi } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import * as engine from '../../src/engine/index';
import { catalog, hand, ready, unit } from './fixture';

test('search preserves parents and sibling results while expanding several continuations', () => {
  const state = ready();
  state.players[0].manaCrystals = 3;
  hand(state, 0, [1, 2]);
  unit(state, 0, 3, 4); unit(state, 0, 2, 3); unit(state, 1, 1, 5);
  const before = structuredClone(state);
  const dispatch = engine.dispatch;
  const transitions: { parent: engine.MatchState; input: engine.MatchState;
    child: engine.MatchState; output: engine.MatchState }[] = [];
  const spy = vi.spyOn(engine, 'dispatch').mockImplementation((parent, action, cards) => {
    const input = structuredClone(parent);
    const result = dispatch(parent, action, cards);
    expect(result.error).toBeUndefined();
    transitions.push({ parent, input, child: result.state, output: structuredClone(result.state) });
    return result;
  });
  try {
    const action = chooseAction(state, catalog, 0, { seed: 17, budget: 80, depth: 3, width: 3 });
    expect(engine.legalActions(state, catalog, 0)).toContainEqual(action);
    expect(state).toEqual(before);
    const root = transitions[0]!.parent;
    const roots = transitions.filter(t => isDeepStrictEqual(t.input, root));
    expect(roots.length).toBeGreaterThan(1);
    const expanded = roots.filter(t => transitions.some(next => isDeepStrictEqual(next.input, t.output)));
    expect(expanded.length).toBeGreaterThanOrEqual(2);
    expect(new Set(roots.map(t => t.child)).size).toBe(roots.length);
    for (const { parent, input, child, output } of transitions) {
      expect(parent).toEqual(input);
      expect(child).toEqual(output);
      expect(child.players[0]).not.toBe(parent.players[0]);
      expect(child.players[1].hero).not.toBe(parent.players[1].hero);
      expect(child.rng).not.toBe(parent.rng);
    }
  } finally { spy.mockRestore(); }
});
