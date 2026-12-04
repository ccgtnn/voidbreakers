import { expect } from 'vitest';
import type { Effect, EntityRef, PlayerId } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../src/engine/index';
import type { MatchState } from '../../src/engine/index';
import { refreshAuras } from '../../src/engine/auras/index';
import { definition } from './catalog';

export const chosen = { type: 'chosen', filter: { kind: 'minion', side: 'enemy', zone: 'board' } } as const;
export const take: Effect = { type: 'takeControl', target: chosen };
export const hero = (player: PlayerId): EntityRef => ({ kind: 'hero', player });
export function fixture() {
  const state = createMatchState(); state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const catalog = new Map([
    definition('unit', { attack: 2, health: 8 }),
    definition('control', { type: 'spell', cost: 10, abilities: [{ trigger: { on: 'spell' }, effects: [take] }] }),
  ].map(card => [card.id, card]));
  const api = createEffectApi(state, catalog, []);
  const summon = (player: PlayerId, id = 'unit'): EntityRef => {
    api.summon(player, id); const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 1; refreshAuras(state, catalog);
    return { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' };
  };
  const put = (current: MatchState = state, player: PlayerId = 0, id = 'control') => {
    const card = createCardInstance(current.nextInstanceId++, id); current.players[player].hand.push(card); return card.instanceId;
  };
  const play = (target: EntityRef, player: PlayerId = 0, current = state, id = 'control') => {
    current.activePlayer = player;
    const action = { type: 'playCard', player, instanceId: put(current, player, id), target } as const;
    const before = structuredClone(current), result = dispatch(current, action, catalog);
    expect(current).toEqual(before); expect(dispatch(current, action, catalog)).toEqual(result);
    return result;
  };
  return { state, catalog, api, summon, put, play };
}
