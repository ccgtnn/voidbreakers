import { expect, test } from 'vitest';
import type { CardDef, EntityRef, PlayerId } from '../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch,
  getHeroHealth, getMinionHealth, getStat } from '../../src/engine/index';
import { definition } from './catalog';

const hero: EntityRef = { kind: 'hero', player: 0 };
const allMinions = { type: 'all', filter: { kind: 'minion' } } as const;
const spell = (id: string, effects: CardDef['abilities'][number]['effects']) =>
  definition(id, { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects }] });
const cards = [
  definition('unit'),
  definition('banner', { auras: [{ stat: 'health', op: 'add', value: 1,
    scope: { kind: 'minion', side: 'friendly', excludeSource: true } }] }),
  spell('equality', [{ type: 'modifyStat', target: allMinions, stat: 'health', op: 'set',
    value: 1, duration: 'permanent' }]),
  spell('wave', [{ type: 'damage', target: allMinions, amount: 2 }]),
];
const catalog = new Map(cards.map((card) => [card.id, card]));

function fixture() {
  const state = createMatchState();
  state.turn = 1;
  state.players[0].manaCrystals = 10;
  const api = createEffectApi(state, catalog, []);
  const summon = (player: PlayerId = 0): EntityRef => {
    api.summon(player, 'unit');
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId };
  };
  const play = (cardId: string, from = state) => {
    const card = createCardInstance(from.nextInstanceId++, cardId);
    from.players[0].hand.push(card);
    const result = dispatch(from, { type: 'playCard', player: 0, instanceId: card.instanceId }, catalog);
    expect(result.error).toBeUndefined();
    return result;
  };
  return { state, api, summon, play };
}

test('health set leaves a damaged 3/5 alive at 3/1 and clears its damage', () => {
  const f = fixture();
  const target = f.summon();
  f.api.damage(hero, target, 2);

  const { state } = f.play('equality');
  expect(state.players[0].board).toHaveLength(1);
  const unit = state.players[0].board[0]!;
  expect(getStat(unit.stats.attack)).toBe(3);
  expect(getStat(unit.stats.health)).toBe(1);
  expect(getMinionHealth(unit)).toBe(1);
  expect(unit.damage).toBe(0);
});

test('health and attack sets overwrite an earlier +2/+2 and accept a later +4/+4', () => {
  const f = fixture();
  const target = f.summon();
  for (const stat of ['attack', 'health'] as const) {
    f.api.addModifier(target, stat, 'add', 2, 'permanent', hero);
    f.api.addModifier(target, stat, 'set', 1, 'permanent', hero);
  }
  const unit = f.state.players[0].board[0]!;
  expect(getStat(unit.stats.attack)).toBe(1);
  expect(getMinionHealth(unit)).toBe(1);

  for (const stat of ['attack', 'health'] as const) {
    f.api.addModifier(target, stat, 'add', 4, 'permanent', hero);
  }
  expect(getStat(unit.stats.attack)).toBe(5);
  expect(getStat(unit.stats.health)).toBe(5);
  expect(getMinionHealth(unit)).toBe(5);
});

test('the health aura from a friendly minion applies before and after an aura refresh', () => {
  const f = fixture();
  const target = f.summon();
  const { state } = f.play('banner');
  const unit = state.players[0].board[0]!;
  expect(getMinionHealth(unit)).toBe(6);

  createEffectApi(state, catalog, []).addModifier(target, 'health', 'set', 1, 'permanent', hero);
  expect(getMinionHealth(unit)).toBe(2);

  const refreshed = f.play('equality', state).state.players[0].board[0]!;
  expect(getStat(refreshed.stats.health)).toBe(2);
  expect(getMinionHealth(refreshed)).toBe(2);
});

test('setting all minions to 1 health then dealing 2 damage clears both boards', () => {
  const f = fixture();
  const friendly = f.summon();
  const enemy = f.summon(1);
  f.api.addModifier(friendly, 'health', 'add', 4, 'permanent', hero);
  f.api.damage(hero, enemy, 2);

  const equalized = f.play('equality');
  expect(equalized.state.players.map((owner) => owner.board.map(getMinionHealth))).toEqual([[1], [1]]);
  const result = f.play('wave', equalized.state);
  expect(result.state.players.map((owner) => owner.board)).toEqual([[], []]);
  expect(result.events.filter((event) => event.type === 'minionDied')).toHaveLength(2);
});

test('an earlier modifier applies again after a temporary set expires', () => {
  const f = fixture();
  const target = f.summon();
  f.api.addModifier(target, 'health', 'add', 2, 'permanent', hero);
  f.api.damage(hero, target, 2);
  f.api.addModifier(target, 'health', 'set', 1, 'thisTurn', hero);
  expect(getMinionHealth(f.state.players[0].board[0]!)).toBe(1);

  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, catalog);
  expect(result.error).toBeUndefined();
  expect(getMinionHealth(result.state.players[0].board[0]!)).toBe(7);
});

test('a hero health set preserves existing damage', () => {
  const f = fixture();
  f.api.damage(hero, hero, 2);
  f.api.addModifier(hero, 'health', 'set', 10, 'permanent', hero);

  expect(f.state.players[0].hero.damage).toBe(2);
  expect(getHeroHealth(f.state.players[0].hero)).toBe(8);
});
