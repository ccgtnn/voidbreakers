import type { CardDef, Effect } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import { definition } from '../catalog';

const discover: Effect = { type: 'discover', pool: { class: 'mage', cardType: 'spell' }, then: [
  { type: 'modifyStat', target: 'eventTarget', stat: 'cost', op: 'add', value: -1, duration: 'permanent' },
] };
const cards: CardDef[] = [definition('unit', { cost: 2 }),
  ...['a', 'b', 'c', 'd'].map((id) => definition(id, { type: 'spell', class: 'mage', cost: 3 })),
  definition('token', { type: 'spell', class: 'mage', token: true }),
  definition('warrior', { type: 'spell', class: 'warrior' }),
  definition('mageMinion', { class: 'mage' }),
  definition('dig', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [discover] }] }),
  definition('double', { type: 'spell', cost: 0, abilities: [
    { trigger: { on: 'spell' }, effects: [discover] }, { trigger: { on: 'spell' }, effects: [discover] },
  ] }),
  definition('lastDig', { cost: 0, abilities: [{ trigger: { on: 'deathrattle' }, effects: [discover] }] }),
  definition('coin', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'modifyStat', target: 'friendlyPlayer', stat: 'tempMana', op: 'add', value: 1, duration: 'thisTurn' },
  ] }] }),
];
export const catalog = new Map(cards.map((card) => [card.id, card]));
export function fixture() {
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  for (const owner of state.players) owner.stats.drawsPerTurn.base = 0;
  const put = (id: string) => {
    const card = createCardInstance(state.nextInstanceId++, id);
    state.players[0].hand.push(card);
    return card.instanceId;
  };
  const play = (id = 'dig') => dispatch(state, { type: 'playCard', player: 0, instanceId: put(id) }, catalog);
  return { state, put, play, api: createEffectApi(state, catalog, []) };
}
export function start(seed = 42) {
  const deck = Array(20).fill('unit') as string[];
  return dispatch(createMatchState(), { type: 'startMatch', seed, decks: [deck, deck] }, catalog);
}
