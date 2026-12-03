import { expect } from 'vitest';
import type { CardDef, Effect, EntityRef, PlayerId } from '../../src/effects/index';
import { createEffectApi, createMatchState, dispatch } from '../../src/engine/index';
import type { Action, MatchState } from '../../src/engine/index';
import { refreshAuras } from '../../src/engine/auras/index';
import { createRng } from '../../src/shared/index';
import { definition } from './catalog';

export const chosen = { type: 'chosen', filter: { kind: 'minion' } } as const;
const neighbors = { adjacentToSource: true } as const;
export const pool = ['a', 'b', 'c', 'd'];
const spell = (id: string, effects: Effect[] = [], overrides: Partial<CardDef> = {}) =>
  definition(id, { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects }], ...overrides });

export const cards = new Map([
  ...pool.map((id, index) => definition(id, { name: ['А', 'Б', 'В', 'Г'][index]! })),
  definition('slime', { name: 'Слизень', attack: 0, health: 1, keywords: ['taunt'] }),
  definition('haunted', {
    cost: 0, keywords: ['divineShield'],
    abilities: [{ trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 9 }] }],
  }),
  definition('banner', { cost: 0, auras: [{ scope: neighbors, stat: 'attack', op: 'add', value: 2 }] }),
  definition('adjacent-buff', {
    cost: 0,
    abilities: [{ trigger: { on: 'battlecry' }, effects: [
      { type: 'modifyStat', target: { type: 'all', filter: neighbors },
        stat: 'health', op: 'add', value: 1, duration: 'permanent' },
    ] }],
  }),
  spell('overload', [{ type: 'gainArmor', amount: 1 }], { overload: 2, cost: 1 }),
  spell('nine', [], { cost: 9 }),
  spell('two', [], { cost: 2 }),
  spell('free'),
  spell('slime-transform', [{ type: 'transform', target: chosen, cardId: 'slime' }]),
  spell('minion-transform', [{ type: 'transform', target: chosen, cardId: 'a' }]),
  spell('summon-pool', [{ type: 'summon', pool, distinct: true }]),
  spell('summon-twice', [{ type: 'summon', pool, distinct: true, count: 2 }]),
  spell('kill', [{ type: 'destroy', target: chosen }]),
  spell('power', [], { type: 'heroPower', cost: 2 }),
].map(card => [card.id, card]));

export const hero = (player: PlayerId = 0): EntityRef => ({ kind: 'hero', player });
export function fixture(mana = 10, seed = 1) {
  const state = createMatchState();
  state.turn = 3;
  state.rng = createRng(seed);
  for (const owner of state.players) {
    owner.manaCrystals = mana;
    owner.stats.drawsPerTurn.base = 0;
    owner.stats.heroPowerCost.base = 2;
    owner.heroPower = { cardId: 'power', usedThisTurn: false };
  }
  return state;
}

export function summon(state: MatchState, cardId: string, player: PlayerId = 0): EntityRef {
  createEffectApi(state, cards, []).summon(player, cardId);
  refreshAuras(state, cards);
  return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId, zone: 'board' };
}

export function put(state: MatchState, id: string, player = state.activePlayer) {
  createEffectApi(state, cards, []).createCard(player, id, 'hand');
  return { type: 'playCard' as const, player, instanceId: state.players[player].hand.at(-1)!.instanceId };
}

export function act(state: MatchState, action: Action) {
  const result = dispatch(state, action, cards);
  expect(result.error).toBeUndefined();
  return result;
}

export function end(state: MatchState) {
  return act(state, { type: 'endTurn', player: state.activePlayer });
}
