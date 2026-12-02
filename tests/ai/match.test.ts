import { expect, test } from 'vitest';
import { chooseAction } from '../../src/ai/index';
import { apply, catalog, opening } from './fixture';

test('one starter-deck bot match, seed 1, finishes within 60 turns', () => {
  const started = performance.now();
  let state = opening();
  let actions = 0;
  while (state.winner === null && state.turn <= 60 && actions < 2000) {
    const player = state.pendingChoices[0]?.player ?? state.activePlayer;
    state = apply(state, chooseAction(state, catalog, player, { seed: 1, budget: 200 }));
    actions++;
  }
  const elapsed = performance.now() - started;
  console.info(`Control match: ${elapsed.toFixed(1)} ms; turns=${state.turn}; actions=${actions}; winner=${state.winner}`);
  expect(state.winner).not.toBeNull();
  expect(state.turn).toBeLessThanOrEqual(60);
  expect(actions).toBeLessThan(2000);
}, 55_000);
