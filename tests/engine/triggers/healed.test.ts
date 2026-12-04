import { expect, test } from 'vitest';
import { dispatch } from '../../../src/engine/index';
import { ability, armor, hero } from './fixture';
import { chosenHeal, draw, healed, healingFixture, wave } from './healed-fixture';

test.each(['friendly', 'enemy', 'self'] as const)('any minion healing draws once for %s', who => {
  const f = healingFixture();
  const source = f.summon();
  const target = who === 'self' ? source : f.summon('unit', who === 'enemy' ? 1 : 0);
  f.damage(target, 3); f.stock();
  const result = f.play([chosenHeal(2)], target);
  expect(result.events.filter(e => e.type === 'healed')).toEqual([{ type: 'healed', target, amount: 2 }]);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(1);
});

test.each([
  ['minion', 'hero', 0], ['hero', 'hero', 1], ['character', 'hero', 1],
  ['hero', 'minion', 0], ['character', 'minion', 1],
] as const)('%s filter on healed %s produces %i draws', (targetKind, kind, count) => {
  const f = healingFixture({ ...healed, targetKind });
  f.summon(); f.stock();
  const target = kind === 'hero' ? hero(1) : f.summon('unit', 1);
  f.damage(target, 2);
  const result = f.play([chosenHeal()], target);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(count);
});

test.each([
  [0, 3, 0], [3, 0, 0], [2, 20, 2], [3, 2, 2],
])('missing health %i, heal %i emits actual %i and at most one reaction', (damage, amount, actual) => {
  const f = healingFixture();
  const target = f.summon(); f.stock(); f.damage(target, damage);
  const result = f.play([chosenHeal(amount)], target);
  expect(result.events.filter(e => e.type === 'healed').map(e => e.amount)).toEqual(actual ? [actual] : []);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(actual ? 1 : 0);
  expect(result.state.players[0].board[0]!.damage).toBe(damage - actual);
});

test('mass healing finishes effects then reacts once per healed character and per bearer in FIFO order', () => {
  const f = healingFixture();
  f.summon(); f.summon();
  const own = f.summon('unit'), enemy = f.summon('unit', 1);
  f.damage(own, 3); f.damage(enemy, 1); f.stock();
  const result = f.play([wave, { type: 'gainArmor', amount: 7 }]);
  expect(result.events.filter(e => ['healed', 'armorGained', 'spellResolved', 'cardDrawn'].includes(e.type))
    .map(e => e.type)).toEqual(['healed', 'healed', 'armorGained', 'spellResolved',
      'cardDrawn', 'cardDrawn', 'cardDrawn', 'cardDrawn']);
  expect(result.events.filter(e => e.type === 'healed').map(e => e.target))
    .toEqual([{ ...own, zone: 'board' }, { ...enemy, zone: 'board' }]);
  const next = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(next.error).toBeUndefined();
  expect(next.events.some(e => e.type === 'cardDrawn')).toBe(false);
  expect(next.state.players[0].hand).toEqual(result.state.players[0].hand);
});

test('two separate heals react twice, not per health point or per drain', () => {
  const f = healingFixture();
  const target = f.summon(); f.damage(target, 4); f.stock();
  const result = f.play([chosenHeal(2), chosenHeal(2), chosenHeal(2)], target);
  expect(result.events.filter(e => e.type === 'healed').map(e => e.amount)).toEqual([2, 2]);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(2);
});

test.each([
  ['source', 'self', 1], ['source', 'friendly', 0], ['source', 'enemy', 0],
  ['friendly', 'self', 1], ['friendly', 'friendly', 1], ['friendly', 'enemy', 0],
  ['enemy', 'self', 0], ['enemy', 'friendly', 0], ['enemy', 'enemy', 1],
  ['any', 'self', 1], ['any', 'friendly', 1], ['any', 'enemy', 1],
] as const)('who=%s for %s target gives %i reaction', (who, side, count) => {
  const f = healingFixture({ ...healed, who });
  const source = f.summon(); f.stock();
  const target = side === 'self' ? source : f.summon('unit', side === 'enemy' ? 1 : 0);
  f.damage(target, 2);
  expect(f.play([chosenHeal()], target).events.filter(e => e.type === 'cardDrawn')).toHaveLength(count);
});

test.each(['friendly', 'enemy'] as const)('whose=%s is relative to each ability owner, not the healer', whose => {
  const f = healingFixture({ ...healed, whose });
  f.summon(); f.summon('heal-watch', 1);
  const target = f.summon('unit', 1); f.damage(target, 2);
  f.put('unit', 'deck'); f.put('unit', 'deck', 1);
  const result = f.play([chosenHeal()], target);
  expect(result.events.filter(e => e.type === 'cardDrawn').map(e => e.player))
    .toEqual([whose === 'friendly' ? 1 : 0]);
});

test('eventTarget effects modify the healed character rather than the bearer or healer', () => {
  const f = healingFixture(healed, [{ type: 'addStatus', target: 'eventTarget', status: 'frozen', duration: 'permanent' }]);
  f.summon();
  const target = f.summon('unit', 1); f.damage(target, 1);
  const result = f.play([chosenHeal()], target);
  expect(result.state.players[1].board[0]!.statuses.map(s => s.status)).toContain('frozen');
  expect(result.state.players[0].board[0]!.statuses).toEqual([]);
  expect(result.state.players[0].hero.statuses).toEqual([]);
});

test('FIFO orders bearers by instanceId and registrations after intrinsic abilities on that owner', () => {
  const f = healingFixture(healed, armor(2));
  const first = f.summon('heal-watch', 1), second = f.summon();
  f.api.addTrigger(first, ability(healed, armor(9)), false, first);
  const target = f.summon('unit'); f.damage(target, 2);
  const result = f.play([chosenHeal(), chosenHeal()], target);
  expect(result.events.flatMap(e => e.type === 'armorGained' ? [[e.player, e.amount]] : []))
    .toEqual([[1, 2], [1, 9], [0, 2], [1, 2], [1, 9], [0, 2]]);
  expect(second.instanceId).toBeGreaterThan(first.instanceId!);
});

test('healing caused by a reaction is queued after the current event abilities', () => {
  const f = healingFixture(healed, [{ type: 'heal', target: 'eventTarget', amount: 1 }, ...draw]);
  f.summon(); f.summon(); f.stock();
  const target = f.summon('unit'); f.damage(target, 3);
  const result = f.play([chosenHeal()], target);
  expect(result.events.filter(e => e.type === 'healed').map(e => e.amount)).toEqual([1, 1, 1]);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(6);
  expect(result.events.filter(e => e.type === 'healed' || e.type === 'cardDrawn').map(e => e.type))
    .toEqual(['healed', 'healed', 'cardDrawn', 'healed', 'cardDrawn',
      'cardDrawn', 'cardDrawn', 'cardDrawn', 'cardDrawn']);
});
