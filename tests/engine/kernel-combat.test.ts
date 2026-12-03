import { expect, test } from 'vitest';
import { getHeroHealth, getMinionHealth } from '../../src/engine/index';
import { hero, setup } from './kernel-fixture';

test('divine shield absorbs positive damage once; lethal minions stay on board but leave queries', () => {
  const { api, state, summon, events, context } = setup();
  const target = summon(1, 'shield');
  const minion = state.players[1].board[0]!;
  events.length = 0;
  api.damage(hero, target, 0);
  expect(minion.keywords).toContain('divineShield');
  api.damage(hero, target, 2);
  expect(minion.damage).toBe(0);
  expect(minion.keywords).toEqual(['taunt']);
  api.damage(hero, target, 5);
  expect(getMinionHealth(minion)).toBe(0);
  expect(state.players[1].board).toHaveLength(1);
  expect(api.query({ kind: 'minion' }, context)).toEqual([]);
  api.damage(hero, target, 2);
  api.heal(target, 5);
  expect(events).toEqual([{ type: 'statusLost', target, status: 'divineShield', reason: 'consumed' },
    { type: 'shieldPopped', source: hero, target },
    { type: 'minionDamaged', source: hero, target, amount: 5 }]);
});

test('hero damage uses existing armor absorption and ends match after lethal damage', () => {
  const { api, state, events } = setup();
  state.players[0].hero.armor = 2;
  api.damage(hero, hero, 4);
  expect(state.players[0].hero.armor).toBe(0);
  expect(getHeroHealth(state.players[0].hero)).toBe(28);
  api.damage(hero, hero, 28);
  expect(state.winner).toBe(1);
  expect(events.at(-1)).toEqual({ type: 'matchEnded', winner: 1 });
});

test('healing reports actual health restored and never exceeds maximum', () => {
  const { api, state, summon, events } = setup();
  const target = summon(0);
  api.damage(hero, target, 3);
  api.damage(hero, hero, 2);
  events.length = 0;
  api.heal(target, 99);
  api.heal(hero, 1);
  api.heal(hero, 99);
  api.heal(target, 5);
  expect(events).toEqual([{ type: 'healed', target, amount: 3 },
    { type: 'healed', target: hero, amount: 1 }, { type: 'healed', target: hero, amount: 1 }]);
  expect(getMinionHealth(state.players[0].board[0]!)).toBe(5);
  expect(getHeroHealth(state.players[0].hero)).toBe(30);
});

test('destroy marks minions, immediately removes weapons and stale targets are no-ops', () => {
  const { api, state, summon, events } = setup();
  const target = summon(0);
  events.length = 0;
  api.destroy(target);
  expect(state.players[0].board[0]!.destroyed).toBe(true);
  api.damage(hero, target, 3);
  api.addStatus(target, 'frozen', 'permanent', hero);
  expect(events).toEqual([]);
  state.players[0].weapon = { instanceId: 99, cardId: 'blade', stats: {
    attack: { base: 4, modifiers: [] }, durability: { base: 3, modifiers: [] },
  } };
  const weapon = { kind: 'weapon', player: 0, instanceId: 99 } as const;
  api.destroy(weapon);
  api.destroy(weapon);
  api.damage(hero, { ...target, instanceId: 999 }, 3);
  expect(state.players[0].weapon).toBeNull();
  expect(events).toEqual([{ type: 'weaponDestroyed', player: 0, instanceId: 99, cardId: 'blade' }]);
});
