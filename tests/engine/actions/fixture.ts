import type { CardDef, Effect } from '../../../src/effects/index';
import { createMatchState, dispatch } from '../../../src/engine/index';
import { definition } from '../catalog';

const ability = (...effects: Effect[]): CardDef['abilities'] => [{ trigger: { on: 'spell' }, effects }];
export const catalog = new Map([
  definition('armorPower', { type: 'heroPower', cost: 2, abilities: ability({ type: 'gainArmor', amount: 2 }) }),
  definition('damagePower', { type: 'heroPower', cost: 2, abilities: ability({ type: 'damage', amount: 1,
    target: { type: 'chosen', filter: { side: 'any', kind: 'character' } } }) }),
  definition('minionPower', { type: 'heroPower', cost: 1, abilities: ability({ type: 'damage', amount: 1,
    target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy' } } }) }),
  definition('unit', { cost: 1, attack: 2, health: 2 }),
  definition('taunt', { cost: 2, keywords: ['taunt'] }),
  definition('charge', { cost: 1, attack: 1, health: 1, keywords: ['charge', 'windfury'] }),
  definition('rush', { cost: 1, keywords: ['rush', 'stealth'] }),
  definition('bolt', { type: 'spell', cost: 1, abilities: ability({ type: 'damage', amount: 2,
    target: { type: 'chosen', filter: { kind: 'character' } } }) }),
  definition('cry', { cost: 1, abilities: [{ trigger: { on: 'battlecry' }, effects: [
    { type: 'damage', amount: 1, target: { type: 'chosen', filter: { side: 'enemy', kind: 'minion' } } },
  ] }] }),
  definition('blade', { type: 'weapon', cost: 2, attack: 2, durability: 2 }),
  definition('dig', { type: 'spell', cost: 1, abilities: ability({ type: 'discover', pool: { cardType: 'minion' } }) }),
  definition('coin', { type: 'spell', cost: 0, abilities: ability({ type: 'modifyStat', target: 'friendlyPlayer',
    stat: 'tempMana', op: 'add', value: 1, duration: 'thisTurn' }) }),
  definition('discount', { cost: 1, auras: [{ stat: 'cost', op: 'add', value: -1,
    scope: { kind: 'card', cardType: 'spell', side: 'friendly', zone: 'hand' } }] }),
  definition('powerAura', { auras: [{ stat: 'heroPowerCost', op: 'add', value: -1,
    scope: { kind: 'player', side: 'friendly' } }] }),
].map((card) => [card.id, card]));

export function start(seed = 1) {
  const ids = ['unit', 'taunt', 'charge', 'rush', 'bolt', 'cry', 'blade', 'dig', 'discount'];
  const deck = Array.from({ length: 24 }, (_, i) => ids[i % ids.length]!);
  return dispatch(createMatchState(), { type: 'startMatch', seed, decks: [deck, deck],
    heroPowers: ['armorPower', 'damagePower'] }, catalog);
}

export function ready(power = 'armorPower') {
  let result = start();
  for (const player of [0, 1] as const) result = dispatch(result.state, { type: 'mulligan', player, replace: [] }, catalog);
  const state = result.state;
  state.activePlayer = 0;
  state.players[0].heroPower = { cardId: power, usedThisTurn: false };
  state.players[0].manaCrystals = 10;
  state.players[0].manaSpent = 0;
  for (const owner of state.players) owner.stats.drawsPerTurn.base = 0;
  return state;
}
