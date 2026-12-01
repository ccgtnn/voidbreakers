import type { Ability, CardDef, EntityRef } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../../src/engine/index';
import type { Action } from '../../../src/engine/index';
import { definition } from '../catalog';

export const armor = (amount: number): Ability['effects'] => [{ type: 'gainArmor', amount }];
export const ability = (trigger: Ability['trigger'], effects: Ability['effects']): Ability => ({ trigger, effects });
const draw = [{ type: 'draw', count: 1 }] satisfies Ability['effects'];
const card = (id: string, abilities: Ability[], extra: Partial<CardDef> = {}) => definition(id, { cost: 0, abilities, ...extra });
const cards = [definition('unit', { cost: 0 }), definition('token', { attack: 2, health: 1 }),
  card('watch', [ability({ on: 'damaged', who: 'friendly', targetKind: 'minion' }, armor(1))]),
  card('draw', [ability({ on: 'damaged' }, draw)]),
  card('ice', [ability({ on: 'dealtDamage' }, [{ type: 'addStatus', target: 'eventTarget', status: 'frozen', duration: 'permanent' }])]),
  card('blade', [ability({ on: 'afterAttack' }, armor(1)),
    ability({ on: 'afterAttack', targetKind: 'minion' }, armor(2))], { type: 'weapon', attack: 2, durability: 1 }),
  card('mage', [ability({ on: 'afterSpell', whose: 'friendly' }, [
    { type: 'modifyStat', target: 'source', stat: 'attack', op: 'add', value: 1, duration: 'permanent' },
  ])]),
  card('spell', [ability({ on: 'spell' }, armor(1))], { type: 'spell' }),
  card('end', [ability({ on: 'turnEnd', whose: 'friendly' }, armor(4))]),
  card('start', [ability({ on: 'turnStart', whose: 'friendly' }, [
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } },
  ])]),
  card('lastDraw', [ability({ on: 'deathrattle' }, draw)]),
  card('lastSummon', [ability({ on: 'deathrattle' }, [{ type: 'summon', cardId: 'token', count: 1 }])]),
  card('lastHit', [ability({ on: 'deathrattle' }, [
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion' } }, amount: 5 },
  ])]),
  card('lastLoop', [ability({ on: 'deathrattle' }, [
    { type: 'summon', cardId: 'lastLoop', count: 1 },
    { type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } },
  ])]),
  card('loop', [ability({ on: 'cardDrawn', who: 'any' }, draw)]),
  card('hand', [ability({ on: 'turnEnd', whose: 'friendly', activeIn: ['hand'] }, armor(2))]),
  card('deck', [ability({ on: 'turnEnd', whose: 'friendly', activeIn: ['deck'] }, armor(3))]),
];
export const catalog = new Map(cards.map((entry) => [entry.id, entry]));
export const hero = (player: 0 | 1): EntityRef => ({ kind: 'hero', player });
export function fixture() {
  const state = createMatchState();
  state.turn = 3;
  for (const owner of state.players) { owner.manaCrystals = 10; owner.stats.drawsPerTurn.base = 0; }
  const api = createEffectApi(state, catalog, []);
  const summon = (id: string, player: 0 | 1 = 0): EntityRef => {
    api.summon(player, id);
    const minion = state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 0;
    return { kind: 'minion', player, instanceId: minion.instanceId };
  };
  const put = (id: string, zone: 'hand' | 'deck' = 'hand', player: 0 | 1 = 0) => {
    const entry = createCardInstance(state.nextInstanceId++, id);
    state.players[player][zone].push(entry);
    return entry.instanceId;
  };
  const run = (action: Action) => dispatch(state, action, catalog);
  const play = (id = 'spell') => run({ type: 'playCard', player: 0, instanceId: put(id) });
  const end = () => run({ type: 'endTurn', player: 0 });
  return { state, api, summon, put, run, play, end };
}
