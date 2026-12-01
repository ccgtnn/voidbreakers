import type { Aura, CardDef, EntityRef } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import type { Action, MatchState } from '../../../src/engine/index';
import { definition } from '../catalog';

const self = (condition: Aura['condition'], value: number): Aura => ({ scope: 'source', stat: 'attack', op: 'add', value, ...(condition ? { condition } : {}) });
const card = (id: string, auras: Aura[], extra: Partial<CardDef> = {}) => definition(id, { cost: 0, auras, ...extra });
const spells = { kind: 'card', side: 'friendly', zone: 'hand', cardType: 'spell' } as const;
const cards = [definition('unit', { cost: 0 }), card('hurt', [self('whileDamaged', 3)]),
  card('enemyTurn', [self('opponentTurn', 2)]),
  card('discount', [{ scope: spells, stat: 'cost', op: 'add', value: -2 }, { scope: spells, stat: 'cost', op: 'max', value: 1 }]),
  card('mage', [{ scope: { kind: 'player', side: 'friendly' }, stat: 'spellDamage', op: 'add', value: 1 }]),
  card('banner', [{ scope: { kind: 'minion', side: 'friendly' }, stat: 'attack', op: 'add', value: 2 }]),
  card('blade', [self(undefined, 2)], { type: 'weapon', attack: 1, durability: 2 }),
  card('counter', [{ scope: 'source', stat: 'attack', op: 'add', value: { type: 'count', filter: { kind: 'minion', side: 'friendly' } } }]),
  ...[1, 2].map((cost) => definition(`spell${cost}`, { type: 'spell', cost, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: 'enemyHero', amount: 2 },
  ] }] })),
  card('zero', [self(undefined, 2)], { attack: 0 }),
  card('observer', [], { abilities: [{ trigger: { on: 'afterSpell', whose: 'friendly' }, effects: [
    { type: 'gainArmor', amount: { type: 'count', filter: { kind: 'minion', side: 'friendly', attackAtLeast: 6 } } },
  ] }] }),
  definition('ping', { type: 'spell', cost: 0, abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'friendly' } }, amount: 1 },
  ] }] }),
];
export const catalog = new Map(cards.map((entry) => [entry.id, entry]));
export const hero = (player: 0 | 1 = 0): EntityRef => ({ kind: 'hero', player });
export function fixture() {
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const api = createEffectApi(state, catalog, []);
  const summon = (id = 'unit', player: 0 | 1 = 0): EntityRef => {
    api.summon(player, id);
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 0;
    return { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' };
  };
  const put = (id: string, zone: 'hand' | 'deck' = 'hand', player: 0 | 1 = 0) => {
    const entry = createCardInstance(state.nextInstanceId++, id);
    state.players[player][zone].push(entry);
    return entry.instanceId;
  };
  const run = (action: Action) => dispatch(state, action, catalog);
  const play = (id: string) => run({ type: 'playCard', player: 0, instanceId: put(id) });
  return { state, api, summon, put, run, play };
}
export const end = (state: MatchState) => dispatch(state, { type: 'endTurn', player: state.activePlayer }, catalog).state;
