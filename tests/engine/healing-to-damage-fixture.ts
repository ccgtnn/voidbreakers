import { expect } from 'vitest';
import type { CardDef, Effect, EntityRef, PlayerId } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../src/engine/index';
import type { MatchState } from '../../src/engine/index';
import { definition } from './catalog';
import { refreshAuras } from '../../src/engine/auras/index';

export const hero = (player: PlayerId): EntityRef => ({ kind: 'hero', player });
export const conversion = { scope: { kind: 'player', side: 'friendly' }, stat: 'healingToDamage', op: 'add', value: 1 } as const;
export function fixture() {
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const catalog = new Map([
    definition('converter', { attack: 1, health: 4, auras: [conversion] }),
    definition('unit', { attack: 2, health: 8 }),
    definition('bonus', { keywords: [{ type: 'spellDamage', amount: 2 }] }),
    definition('leech', { attack: 3, health: 6, keywords: ['lifesteal'] }),
  ].map(card => [card.id, card]));
  const api = createEffectApi(state, catalog, []);
  const summon = (id: string, player: PlayerId = 0): EntityRef => {
    api.summon(player, id);
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 1;
    refreshAuras(state, catalog);
    return { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' };
  };
  const act = (effects: Effect[], type: CardDef['type'] = 'spell', player: PlayerId = 0, target?: EntityRef,
    current: MatchState = state) => {
    const trigger = type === 'minion' ? 'battlecry' : 'spell';
    catalog.set('healing-action', definition('healing-action', { type, cost: 0,
      abilities: [{ trigger: { on: trigger }, effects }] }));
    current.activePlayer = player;
    const action = type === 'heroPower' ? { type: 'heroPower' as const, player } : (() => {
      const card = createCardInstance(current.nextInstanceId++, 'healing-action');
      current.players[player].hand.push(card);
      return { type: 'playCard' as const, player, instanceId: card.instanceId };
    })();
    if (type === 'heroPower') current.players[player].heroPower = { cardId: 'healing-action', usedThisTurn: false };
    const before = structuredClone(current);
    const result = dispatch(current, { ...action, ...(target ? { target } : {}) }, catalog);
    expect(result.error).toBeUndefined();
    expect(current).toEqual(before);
    expect(dispatch(current, { ...action, ...(target ? { target } : {}) }, catalog)).toEqual(result);
    return result;
  };
  return { state, api, catalog, summon, act };
}
