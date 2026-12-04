import { expect, test } from 'vitest';
import { dispatch } from '../../../src/engine/index';
import type { Effect, Trigger } from '../../../src/effects/index';
import { definition } from '../catalog';
import { ability, armor, hero } from './fixture';
import { chosenHeal, draw, healed, healingFixture, wave } from './healed-fixture';

test('silence disables intrinsic and registered healing reactions on a bearer', () => {
  const f = healingFixture(healed, armor(1));
  const source = f.summon();
  f.api.addTrigger(source, ability(healed, armor(5)), false, source);
  f.api.addStatus(source, 'silenced', 'permanent', source);
  const target = f.summon('unit'); f.damage(target, 1);
  const result = f.play([chosenHeal()], target);
  expect(result.events.some(e => e.type === 'healed')).toBe(true);
  expect(result.events.some(e => e.type === 'armorGained')).toBe(false);
});

test.each([
  ['board', undefined, 1], ['hand', undefined, 0], ['deck', undefined, 0],
  ['hand', ['hand'], 1], ['deck', ['deck'], 1], ['board', ['hand'], 0],
  ['hand', ['board'], 0], ['board', [], 0],
] satisfies ['board' | 'hand' | 'deck', Trigger['activeIn'], number][])(
  'healed listener in %s with activeIn=%j reacts %i times', (zone, activeIn, count) => {
    const f = healingFixture({ ...healed, ...(activeIn ? { activeIn } : {}) }, armor(1));
    if (zone === 'board') f.summon(); else f.put('heal-watch', zone);
    const target = f.summon('unit'); f.damage(target, 1);
    expect(f.play([chosenHeal()], target).state.players[0].hero.armor).toBe(count);
  },
);

test.each(['source', 'player'] as const)('registered once on %s waits for a match and fires once in a multi-heal queue', owner => {
  const f = healingFixture(healed, []);
  const source = f.summon();
  const trigger = { ...healed, whose: 'enemy' as const };
  f.api.addTrigger(owner === 'source' ? source : { kind: 'player', player: 0 }, ability(trigger, draw), true, source);
  const own = f.summon('unit'), enemy = f.summon('unit', 1);
  f.damage(own, 2); f.damage(enemy, 2); f.stock();
  const result = f.play([chosenHeal(), wave, wave], own);
  expect(result.events.filter(e => e.type === 'healed')).toHaveLength(3);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(1);
  expect(owner === 'source' ? result.state.players[0].board[0]!.triggers : result.state.players[0].triggers).toEqual([]);
});

test('a registered once survives nonmatching friendly healing across dispatches', () => {
  const f = healingFixture(healed, []);
  const source = f.summon(); f.damage(source, 1); f.stock();
  f.api.addTrigger(source, ability({ ...healed, whose: 'enemy' }, draw), true, source);
  const result = f.play([chosenHeal()], source);
  expect(result.events.some(e => e.type === 'cardDrawn')).toBe(false);
  expect(result.state.players[0].board[0]!.triggers).toHaveLength(1);
});

test('healing draw burns at full hand through the ordinary draw path', () => {
  const f = healingFixture();
  const source = f.summon(); f.damage(source, 1); f.stock(1);
  f.state.players[0].stats.handLimit.base = 1; f.put('unit');
  const result = f.play([chosenHeal()], source);
  expect(result.state.players[0].hand).toHaveLength(1);
  expect(result.events.filter(e => e.type === 'cardBurned')).toHaveLength(1);
  expect(result.events.some(e => e.type === 'cardDrawn')).toBe(false);
  expect(result.state.players[0].deck).toHaveLength(0);
});

test.each([0, 29])('healing draw on an empty deck uses fatigue and deferred victory (hero damage %i)', damage => {
  const f = healingFixture();
  const source = f.summon(); f.damage(source, 1);
  f.state.players[0].hero.damage = damage;
  const result = f.play([chosenHeal()], source);
  expect(result.events.filter(e => e.type === 'fatigueDamage')).toEqual([{ type: 'fatigueDamage', player: 0, amount: 1 }]);
  expect(result.state.players[0].hero.damage).toBe(damage + 1);
  expect(result.state.winner).toBe(damage ? 1 : null);
  expect(result.events.filter(e => e.type === 'matchEnded')).toHaveLength(damage ? 1 : 0);
  if (damage) {
    const after = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
    expect(after.error).toBeDefined(); expect(after.state).toBe(result.state); expect(after.events).toEqual([]);
  }
});

test.each([false, true])('healing reactions precede deaths; deathrattle can save a fatigue-lethal hero: %s', saves => {
  const f = healingFixture();
  const last: Effect[] = saves ? [{ type: 'heal', target: 'friendlyHero', amount: 2 }] : armor(1);
  f.catalog.set('unit', definition('unit', { abilities: [ability({ on: 'deathrattle' }, last)] }));
  f.summon();
  const target = f.summon('unit'); f.damage(target, 2); f.state.players[0].hero.damage = 29;
  const result = f.play([chosenHeal(), { type: 'damage', amount: 20,
    target: { type: 'chosen', filter: { kind: 'minion' } } }], target);
  const types = result.events.map(e => e.type);
  expect(types.indexOf('fatigueDamage')).toBeLessThan(types.indexOf('minionDied'));
  expect(result.state.winner).toBe(saves ? null : 1);
  expect(result.events.filter(e => e.type === 'matchEnded')).toHaveLength(saves ? 0 : 1);
  if (!saves) expect(types.indexOf('armorGained')).toBeLessThan(types.indexOf('matchEnded'));
});

test('hero-power healing uses the same event and queue without intermediate reactions', () => {
  const f = healingFixture();
  const source = f.summon(); f.damage(source, 3); f.stock();
  f.catalog.set('heal-power', definition('heal-power', { type: 'heroPower', cost: 2,
    abilities: [ability({ on: 'spell' }, [chosenHeal(2)])] }));
  f.state.players[0].heroPower = { cardId: 'heal-power', usedThisTurn: false };
  const action = { type: 'heroPower' as const, player: 0 as const, target: source };
  const before = structuredClone(f.state);
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeUndefined(); expect(f.state).toEqual(before);
  expect(dispatch(f.state, action, f.catalog)).toEqual(result);
  expect(result.events.map(e => e.type)).toEqual(['healed', 'heroPowerUsed', 'cardDrawn']);
  expect(result.state.players[0].heroPower?.usedThisTurn).toBe(true);
});

test.each(['minion', 'hero', 'character'] as const)('lifesteal healing passes through the %s healed filter', targetKind => {
  const f = healingFixture({ ...healed, targetKind });
  const attacker = f.summon(); f.stock();
  f.state.players[0].board[0]!.keywords.push('lifesteal');
  f.state.players[0].hero.damage = 2;
  const action = { type: 'attack' as const, player: 0 as const, attacker, defender: hero(1) };
  const before = structuredClone(f.state);
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeUndefined(); expect(f.state).toEqual(before);
  expect(dispatch(f.state, action, f.catalog)).toEqual(result);
  expect(result.events.filter(e => e.type === 'healed')).toEqual([{ type: 'healed', target: hero(0), amount: 1 }]);
  expect(result.events.filter(e => e.type === 'cardDrawn')).toHaveLength(targetKind === 'minion' ? 0 : 1);
  if (targetKind !== 'minion') expect(result.events.findIndex(e => e.type === 'attackCompleted'))
    .toBeLessThan(result.events.findIndex(e => e.type === 'cardDrawn'));
});
