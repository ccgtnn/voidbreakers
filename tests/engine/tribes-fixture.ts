import { expect } from 'vitest';
import type { CardDef, Effect, EntityRef } from '../../src/effects/index';
import { createEffectApi, createMatchState, dispatch, legalActions } from '../../src/engine/index';
import type { MatchState } from '../../src/engine/index';
import { refreshAuras } from '../../src/engine/auras/index';
import { definition } from './catalog';

export const beasts = { kind: 'minion', side: 'friendly', tribe: 'beast' } as const;
export const chosen = { type: 'chosen', filter: { kind: 'character' } } as const;
export const spell = (id: string, effects: Effect[]): CardDef => definition(id, {
  type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects }],
});
export const conditional = spell('shot', [{ type: 'if',
  condition: { type: 'countAtLeast', filter: beasts, value: 1 },
  then: [{ type: 'damage', target: chosen, amount: 5 }],
  else: [{ type: 'damage', target: chosen, amount: 3 }],
}]);
export const cards = new Map([
  definition('beast', { cost: 0, tribes: ['beast'], health: 20 }),
  definition('mech', { cost: 0, tribes: ['mech'], health: 20 }),
  definition('banner', { cost: 0, tribes: ['beast'], auras: [
    { stat: 'attack', op: 'add', value: 1, scope: { ...beasts, excludeSource: true } },
  ] }),
  definition('charger', { cost: 0, auras: [{ keyword: 'charge', scope: beasts }] }),
  definition('shield-aura', { cost: 0, auras: [{ keyword: 'divineShield', scope: beasts }] }),
  definition('scavenger', { cost: 0, abilities: [{
    trigger: { on: 'minionDied', whose: 'friendly', who: 'friendly', tribe: 'beast' },
    effects: [
      { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 2, duration: 'permanent' },
      { type: 'modifyStat', target: 'source', stat: 'health', op: 'add', value: 1, duration: 'permanent' },
    ],
  }] }), conditional,
  spell('taunt', [{ type: 'addKeyword', target: chosen, keyword: 'taunt', duration: 'permanent' }]),
  spell('shield', [{ type: 'addKeyword', target: chosen, keyword: 'divineShield', duration: 'permanent' }]),
  spell('charge', [{ type: 'addKeyword', target: chosen, keyword: 'charge', duration: 'thisTurn' }]),
  spell('silence', [{ type: 'addStatus', target: chosen, status: 'silenced', duration: 'permanent' }]),
  spell('kill', [{ type: 'destroy', target: chosen }]),
].map(card => [card.id, card]));
export const hero = (player: 0 | 1 = 1): EntityRef => ({ kind: 'hero', player });
export function fixture() {
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const api = createEffectApi(state, cards, []);
  const summon = (id = 'beast', player: 0 | 1 = 0) => {
    api.summon(player, id);
    const unit = state.players[player].board.at(-1)!;
    refreshAuras(state, cards);
    return { ref: { kind: 'minion' as const, player, instanceId: unit.instanceId, zone: 'board' as const }, unit };
  };
  return { state, api, summon };
}
export function cast(state: MatchState, id: string, target: EntityRef) {
  createEffectApi(state, cards, []).createCard(0, id, 'hand');
  const action = { type: 'playCard' as const, player: 0 as const,
    instanceId: state.players[0].hand.at(-1)!.instanceId, target };
  expect(legalActions(state, cards, 0)).toContainEqual(action);
  const result = dispatch(state, action, cards);
  expect(result.error).toBeUndefined();
  return result;
}
