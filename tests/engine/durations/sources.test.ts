import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat } from '../../../src/engine/index';
import { catalog, end, fixture, hero } from '../auras/fixture';

test('whileSourceAlive lasts across turns and silence, then expires with source death', () => {
  const f = fixture();
  const source = f.summon();
  f.api.addModifier(hero(), 'attack', 'add', 4, 'whileSourceAlive', source);
  f.api.addStatus(hero(), 'stealth', 'whileSourceAlive', source);
  f.api.addStatus(source, 'silenced', 'permanent', hero());
  const state = end(end(f.state));
  expect(getStat(state.players[0].hero.stats.attack)).toBe(4);
  expect(state.players[0].hero.statuses).toHaveLength(1);
  createEffectApi(state, catalog, []).destroy(source);
  const next = end(state);
  expect(next.players[0].hero.stats.attack.modifiers).toEqual([]);
  expect(next.players[0].hero.statuses).toEqual([]);
});

test('whileSourceAlive expires when a source is removed without dying', () => {
  const f = fixture();
  const source = f.summon();
  f.api.addModifier(hero(), 'attack', 'add', 4, 'whileSourceAlive', source);
  f.api.addStatus(hero(), 'stealth', 'whileSourceAlive', source);
  f.state.players[0].board.pop();
  const state = end(f.state);
  expect(state.players[0].hero.stats.attack.modifiers).toEqual([]);
  expect(state.players[0].hero.statuses).toEqual([]);
});

test('destroying or replacing a weapon expires its whileSourceAlive modifiers/statuses', () => {
  for (const replacing of [false, true]) {
    const f = fixture();
    const state = f.play('blade').state;
    const api = createEffectApi(state, catalog, []);
    const source = { kind: 'weapon' as const, player: 0 as const, instanceId: state.players[0].weapon!.instanceId };
    api.addModifier(hero(), 'attack', 'add', 4, 'whileSourceAlive', source);
    api.addStatus(hero(), 'stealth', 'whileSourceAlive', source);
    api.createCard(0, 'blade', 'hand');
    if (!replacing) api.destroy(source);
    const result = replacing ? dispatch(state, { type: 'playCard', player: 0,
      instanceId: state.players[0].hand[0]!.instanceId }, catalog).state : end(state);
    expect(result.players[0].hero.stats.attack.modifiers).toEqual([]);
    expect(result.players[0].hero.statuses).toEqual([]);
  }
});

test('losing a source-bound health buff produces another wave of deaths in the same action', () => {
  const f = fixture();
  const source = f.summon(), target = f.summon();
  f.api.addModifier(target, 'health', 'add', 2, 'whileSourceAlive', source);
  f.api.damage(hero(1), target, 5);
  f.api.destroy(source);
  const result = f.play('unit');
  expect(result.events.filter((entry) => entry.type === 'minionDied').map((entry) => entry.instanceId))
    .toEqual([source.instanceId, target.instanceId]);
});

test('expired health modifiers cause deaths before switching the active player', () => {
  const f = fixture();
  const source = f.summon();
  f.api.addModifier(source, 'health', 'add', 2, { turns: 1 }, hero());
  f.api.damage(hero(1), source, 5);
  const result = f.run({ type: 'endTurn', player: 0 });
  expect(result.state.players[0].board).toEqual([]);
  expect(result.events.findIndex((event) => event.type === 'minionDied'))
    .toBeLessThan(result.events.findIndex((event) => event.type === 'turnStarted'));
});
