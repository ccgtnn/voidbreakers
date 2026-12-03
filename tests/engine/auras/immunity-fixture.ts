import { expect } from 'vitest';
import type { Effect, EntityRef } from '../../../src/effects/index';
import { createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import type { MatchState } from '../../../src/engine/index';
import { definition } from '../catalog';

const chosen = { type: 'chosen', filter: { kind: 'minion' } } as const;
const spell = (id: string, effects: Effect[]) => definition(id, {
  type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects }],
});
const guardian = definition('guardian', { cost: 0, auras: [
  { status: 'immune', scope: { kind: 'hero', side: 'friendly' } },
] });
export const cards = new Map([
  guardian,
  { ...guardian, id: 'fragile', health: 1 },
  { ...guardian, id: 'conditional', auras: guardian.auras.map(aura => ({ ...aura, condition: 'opponentTurn' as const })) },
  { ...guardian, id: 'doomed', abilities: [{ trigger: { on: 'deathrattle' as const },
    effects: [{ type: 'damage' as const, target: 'friendlyHero' as const, amount: 4 }] }] },
  definition('unit', { cost: 0, keywords: ['charge'] }),
  spell('hit', [{ type: 'damage', target: 'friendlyHero', amount: 3 }]),
  spell('draw', [{ type: 'draw', count: 1 }]),
  spell('immune', [{ type: 'addStatus', target: 'friendlyHero', status: 'immune', duration: 'permanent' }]),
  spell('remove', [{ type: 'removeStatus', target: 'friendlyHero', status: 'immune' }]),
  spell('kill', [{ type: 'destroy', target: chosen }]),
  spell('silence', [{ type: 'addStatus', target: chosen, status: 'silenced', duration: 'permanent' }]),
  spell('transform', [{ type: 'transform', target: chosen, cardId: 'unit' }]),
  ...(['kill', 'silence'] as const).map(id => spell(`${id}-hit`, [
    id === 'kill' ? { type: 'destroy', target: { type: 'chosen', filter: { kind: 'minion', side: 'friendly' } } }
      : { type: 'addStatus', target: { type: 'chosen', filter: { kind: 'minion', side: 'friendly' } }, status: 'silenced', duration: 'permanent' },
    { type: 'damage', target: 'friendlyHero', amount: 3 },
  ])),
  spell('mass-hit', [
    { type: 'damage', target: { type: 'all', filter: { kind: 'character' } }, amount: 1 },
    { type: 'damage', target: 'friendlyHero', amount: 3 },
  ]),
  spell('damage-hit', [
    { type: 'damage', target: chosen, amount: 1 },
    { type: 'damage', target: 'friendlyHero', amount: 3 },
  ]),
  definition('poison-hit', { cost: 0, keywords: ['poisonous'], abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'damage', target: chosen, amount: 1 },
    { type: 'damage', target: 'friendlyHero', amount: 3 },
  ] }] }),
  ...(['add', 'set'] as const).map(op => spell(`health-${op}-hit`, [
    { type: 'modifyStat', target: chosen, stat: 'health', op, value: op === 'add' ? -5 : 0, duration: 'permanent' },
    { type: 'damage', target: 'friendlyHero', amount: 3 },
  ])),
].map(card => [card.id, card]));
export const hero = (player: 0 | 1 = 0): EntityRef => ({ kind: 'hero', player });
export function play(state: MatchState, id: string, target?: EntityRef) {
  const player = state.activePlayer;
  createEffectApi(state, cards, []).createCard(player, id, 'hand');
  const instanceId = state.players[player].hand.at(-1)!.instanceId;
  const result = dispatch(state, { type: 'playCard', player, instanceId, ...(target ? { target } : {}) }, cards);
  expect(result.error).toBeUndefined();
  return result;
}
export function end(state: MatchState) {
  const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, cards);
  expect(result.error).toBeUndefined();
  return result;
}
export function fixture(id = 'guardian') {
  const initial = createMatchState();
  initial.turn = 3;
  for (const owner of initial.players) owner.stats.drawsPerTurn.base = 0;
  const state = play(initial, id).state;
  const source: EntityRef = { kind: 'minion', player: 0, instanceId: state.players[0].board[0]!.instanceId };
  return { state, source };
}
