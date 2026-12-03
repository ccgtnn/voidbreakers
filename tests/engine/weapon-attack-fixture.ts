import type { Ability, CardDef, EntityRef } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../src/engine/index';
import type { Action } from '../../src/engine/index';
import { definition } from './catalog';

export const hero = (player: 0 | 1): EntityRef => ({ kind: 'hero', player });
export const ability = (on: Ability['trigger']['on'], effects: Ability['effects']): Ability => ({ trigger: { on }, effects });
export const weapon = (id: string, abilities: Ability[] = [], extra: Partial<CardDef> = {}) =>
  definition(id, { type: 'weapon', attack: 1, durability: 4, abilities, ...extra });
export function fixture(extra: CardDef[] = []) {
  const cards = [definition('token', { attack: 1, health: 1 }),
    definition('guard', { attack: 4, health: 4 }), weapon('blade'), ...extra];
  const catalog = new Map(cards.map((card) => [card.id, card]));
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) owner.manaCrystals = 10;
  const api = createEffectApi(state, catalog, []);
  const summon = (id: string, player: 0 | 1 = 0): EntityRef => {
    api.summon(player, id);
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 0;
    return { kind: 'minion', player, instanceId: minion.instanceId };
  };
  const run = (action: Action) => dispatch(state, action, catalog);
  const play = (id: string) => {
    const card = createCardInstance(state.nextInstanceId++, id);
    state.players[0].hand.push(card);
    return run({ type: 'playCard', player: 0, instanceId: card.instanceId });
  };
  return { state, api, catalog, summon, run, play };
}
