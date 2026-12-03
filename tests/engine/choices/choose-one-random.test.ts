import { expect, test } from 'vitest';
import { runEffects } from '../../../src/effects/index';
import type { Effect } from '../../../src/effects/index';
import { createEffectApi, dispatch } from '../../../src/engine/index';
import { createRng, nextRandom } from '../../../src/shared/index';
import { fixture, wrath } from './choose-one-fixture';

for (const seed of [1, 7, 42, 12345]) test(`off-turn choice uses state RNG uniformly by branch, then target (seed ${seed})`, () => {
  const f = fixture(); f.state.activePlayer = 1; f.state.rng = createRng(seed);
  f.summon(); f.summon();
  const rng = structuredClone(f.state.rng);
  const index = Math.floor(nextRandom(rng) * 2); const targetIndex = Math.floor(nextRandom(rng) * 2);
  const events: Parameters<typeof createEffectApi>[2] = [];
  const api = createEffectApi(f.state, f.catalog, events, true);
  runEffects([wrath, { type: 'gainArmor', amount: 2 }], {
    api, player: 0, sourceType: 'spell', source: { kind: 'hero', player: 0 },
  });
  expect(f.state.pendingChoices).toEqual([]); expect(f.state.rng).toEqual(rng);
  expect(f.state.players[1].board.map(m => m.damage)).toEqual([0, 1].map(i => i === targetIndex ? index ? 1 : 3 : 0));
  expect(f.state.players[0].hand).toHaveLength(index); expect(f.state.players[0].hero.armor).toBe(2);
});

test('off-turn turnStart trigger resolves one branch and continues before the normal draw', () => {
  const f = fixture(); f.state.rng = createRng(42);
  const rng = structuredClone(f.state.rng); const index = Math.floor(nextRandom(rng) * 2);
  const choice: Effect = { type: 'chooseOne', options: [
    { label: 'A', effects: [{ type: 'gainArmor', amount: 1 }] },
    { label: 'Б', effects: [{ type: 'gainArmor', amount: 10 }] },
  ] };
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'turnStart', whose: 'enemy' },
    effects: [choice, { type: 'draw', count: 1 }] }, true, { kind: 'hero', player: 0 });
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.state.pendingChoices).toEqual([]); expect(result.state.rng).toEqual(rng);
  expect(result.state.players[0].hero.armor).toBe(index ? 10 : 1);
  expect(result.state.players[0].hand).toHaveLength(1);
});
