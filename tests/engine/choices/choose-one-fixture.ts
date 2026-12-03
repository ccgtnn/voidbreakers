import type { CardDef, Effect, EntityRef } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import { definition } from '../catalog';

export const chosen = { type: 'chosen', filter: { kind: 'minion' } } as const;
export const damage = (amount: number): Effect => ({ type: 'damage', target: chosen, amount });
export const wrath: Effect = { type: 'chooseOne', options: [
  { label: '3 урона', effects: [damage(3)] },
  { label: '1 урон и карта', effects: [damage(1), { type: 'draw', count: 1 }] },
] };
export const lore: Effect = { type: 'chooseOne', options: [
  { label: 'Две карты', effects: [{ type: 'draw', count: 2 }] },
  { label: 'Лечение', effects: [{ type: 'heal', target: { type: 'chosen', filter: { kind: 'character' } }, amount: 5 }] },
] };
export const claw: Effect = { type: 'chooseOne', options: [
  { label: 'Рывок', effects: [{ type: 'addKeyword', target: 'source', keyword: 'charge', duration: 'permanent' }] },
  { label: 'Защита', effects: [
    { type: 'modifyStat', target: 'source', stat: 'health', op: 'add', value: 2, duration: 'permanent' },
    { type: 'addKeyword', target: 'source', keyword: 'taunt', duration: 'permanent' },
  ] },
] };
export function choiceCard(id: string, effect: Effect, type: CardDef['type'] = 'spell'): CardDef {
  return definition(id, { type, cost: 0, abilities: [{ trigger: { on: type === 'spell' ? 'spell' : 'battlecry' }, effects: [effect] }] });
}
export function fixture(extra: CardDef[] = []) {
  const catalog = new Map([definition('unit'), choiceCard('wrath', wrath), choiceCard('lore', lore, 'minion'),
    choiceCard('claw', claw, 'minion'), ...extra].map(card => [card.id, card]));
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  for (const owner of state.players) {
    owner.stats.drawsPerTurn.base = 0;
    owner.deck = Array.from({ length: 8 }, () => createCardInstance(state.nextInstanceId++, 'unit'));
  }
  const api = createEffectApi(state, catalog, []);
  const put = (id: string) => {
    const card = createCardInstance(state.nextInstanceId++, id);
    state.players[0].hand.push(card);
    return card.instanceId;
  };
  const summon = (player: 0 | 1 = 1): EntityRef => {
    api.summon(player, 'unit');
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId, zone: 'board' };
  };
  const play = (id = 'wrath', target?: EntityRef) => dispatch(state, {
    type: 'playCard', player: 0, instanceId: put(id), ...(target ? { target } : {}),
  }, catalog);
  return { state, catalog, api, put, summon, play };
}
