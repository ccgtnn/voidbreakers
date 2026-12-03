import type { CardDef, Effect, EntityRef } from '../../src/effects/index';
import { createCatalog } from '../../src/content/index';
import { createEffectApi, createMatchState, dispatch, legalActions } from '../../src/engine/index';
import type { MatchEvent, MatchState } from '../../src/engine/index';
import { definition } from './catalog';
import { expect } from 'vitest';

const chosen = { type: 'chosen', filter: { kind: 'character' } } as const;
const spell = (id: string, effects: Effect[]) => definition(id, {
  type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects }],
});
export const realCatalog = createCatalog();
export const realFrost = [...realCatalog.values()].find(card => card.type === 'spell'
  && card.abilities.some(ability => ability.effects.some(effect => effect.type === 'addStatus' && effect.status === 'frozen')))!;
export const syntheticFrost = spell('status-frost', [{ type: 'addStatus', target: chosen, status: 'frozen', duration: 'permanent' }]);
export const cards = new Map([...realCatalog, ...[
  syntheticFrost,
  spell('status-remove', [{ type: 'removeStatus', target: chosen, status: 'frozen' }]),
  definition('status-unit', { cost: 0, attack: 1, health: 100 }),
  definition('status-hidden', { cost: 0, attack: 1, health: 100, keywords: ['stealth'] }),
  definition('status-shield', { cost: 0, attack: 1, health: 100, keywords: ['divineShield'] }),
].map(card => [card.id, card] as const)]);
export const hero = (player: 0 | 1 = 0): EntityRef => ({ kind: 'hero', player });
export const statusEvents = (events: MatchEvent[]) => events.filter(event => event.type === 'statusGained' || event.type === 'statusLost');
export function fixture() {
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const events: MatchEvent[] = [];
  const api = createEffectApi(state, cards, events);
  const summon = (id = 'status-unit', player: 0 | 1 = 1) => {
    api.summon(player, id);
    const unit = state.players[player].board.at(-1)!;
    unit.summonedOnTurn = 0;
    return { kind: 'minion' as const, player, instanceId: unit.instanceId, zone: 'board' as const };
  };
  const cast = (current: MatchState, card: CardDef, target: EntityRef) => {
    current.players[0].manaSpent = 0;
    createEffectApi(current, cards, []).createCard(0, card.id, 'hand');
    const action = { type: 'playCard' as const, player: 0 as const, instanceId: current.players[0].hand.at(-1)!.instanceId, target };
    expect(legalActions(current, cards, 0)).toContainEqual(action);
    const result = dispatch(current, action, cards);
    expect(result.error).toBeUndefined();
    return result;
  };
  return { state, api, events, summon, cast };
}
export function end(state: MatchState) {
  const action = { type: 'endTurn' as const, player: state.activePlayer };
  expect(legalActions(state, cards, state.activePlayer)).toContainEqual(action);
  const result = dispatch(state, action, cards);
  expect(result.error).toBeUndefined();
  return result;
}
