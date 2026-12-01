import type { CardDef, EntityRef } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import type { CardCatalog, PlayCardAction } from '../../../src/engine/index';
import { definition } from '../catalog';

const chosen = { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } } as const;
const targeted: CardDef['abilities'] = [{ trigger: { on: 'spell' }, effects: [
  { type: 'damage', target: chosen, amount: 5 },
] }];
export const catalog: CardCatalog = new Map([
  definition('unit'), definition('blade', { type: 'weapon', attack: 4, durability: 3 }),
  definition('bolt', { type: 'spell', abilities: targeted }),
  definition('cry', { abilities: [{ ...targeted[0]!, trigger: { on: 'battlecry' } }] }),
  definition('bladeCry', { type: 'weapon', durability: 3, abilities: [{ trigger: { on: 'battlecry' },
    effects: [{ type: 'gainArmor', amount: 2 }] }] }),
  definition('armor', { type: 'spell', abilities: [{ trigger: { on: 'spell' },
    effects: [{ type: 'gainArmor', amount: 3 }] }] }),
  definition('wave', { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion' } }, amount: 5 },
  ] }] }),
  definition('lethal', { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { kind: 'character' } }, amount: 30 },
  ] }] }),
  definition('fatigueWave', { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'draw', count: 1 },
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion' } }, amount: 5 },
  ] }] }),
  definition('inspect', { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'gainArmor', amount: { type: 'count', filter: { kind: 'card', zone: 'graveyard' } } },
  ] }] }),
].map((card) => [card.id, card]));
export function fixture(cardId = 'unit') {
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  for (const owner of state.players) owner.stats.drawsPerTurn.base = 0;
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[0].hand.push(card);
  const api = createEffectApi(state, catalog, []);
  const summon = (player: 0 | 1 = 0): EntityRef => {
    api.summon(player, 'unit');
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId, zone: 'board' };
  };
  const play = (extra: Partial<PlayCardAction> = {}) => dispatch(state,
    { type: 'playCard', player: 0, instanceId: card.instanceId, ...extra }, catalog);
  return { state, card, play, summon, api };
}
