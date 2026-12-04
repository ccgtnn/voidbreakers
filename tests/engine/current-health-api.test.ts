import { expect, test } from 'vitest';
import type { EntityRef } from '../../src/effects/index';
import { hero, setup } from './kernel-fixture';

test.each(['hero', 'minion'] as const)('public readStat distinguishes maximum/current %s health and retains attack', kind => {
  const f = setup();
  const target = kind === 'hero' ? hero : f.summon(0);
  const entity = kind === 'hero' ? f.state.players[0].hero : f.state.players[0].board[0]!;
  f.api.addModifier(target, 'health', 'add', 4, 'permanent', hero);
  f.api.addModifier(target, 'attack', 'add', 2, 'permanent', hero);
  entity.damage = 2;
  const before = structuredClone(f.state), events = structuredClone(f.events);
  expect(f.api.readStat(target, 'health')).toBe(kind === 'hero' ? 34 : 9);
  expect(f.api.readStat(target, 'health', 'current')).toBe(kind === 'hero' ? 32 : 7);
  expect(f.api.readStat(target, 'attack')).toBe(kind === 'hero' ? 2 : 5);
  expect(f.api.readStat(target, 'attack', 'current')).toBe(f.api.readStat(target, 'attack'));
  expect(f.state).toEqual(before); expect(f.events).toEqual(events);
});

test.each(['missing', 'wrongKind', 'wrongZone', 'destroyed', 'lethal', 'removed'] as const)(
  'current health preserves safe unavailable minion resolution: %s', reason => {
    const f = setup();
    const minion = f.summon(0);
    let target: EntityRef = minion;
    if (reason === 'missing') target = { ...minion, instanceId: 999 };
    if (reason === 'wrongKind') target = { ...minion, kind: 'hero' };
    if (reason === 'wrongZone') target = { ...minion, zone: 'graveyard' };
    if (reason === 'destroyed') f.api.destroy(minion);
    if (reason === 'lethal') f.state.players[0].board[0]!.damage = 5;
    if (reason === 'removed') f.state.players[0].board = [];
    const before = structuredClone(f.state);
    expect(f.api.readStat(target, 'health', 'current')).toBe(0);
    expect(f.api.readStat(target, 'health')).toBe(0);
    expect(f.api.readStat(target, 'attack')).toBe(0);
    expect(f.state).toEqual(before);
  },
);

test.each(['wrongZone', 'instanceId', 'destroyed', 'lethal'] as const)('unavailable hero returns zero: %s', reason => {
  const f = setup();
  let target: EntityRef = hero;
  if (reason === 'wrongZone') target = { ...hero, zone: 'hand' };
  if (reason === 'instanceId') target = { ...hero, instanceId: 999 };
  if (reason === 'destroyed') f.state.players[0].hero.destroyed = true;
  if (reason === 'lethal') f.state.players[0].hero.damage = 30;
  expect(f.api.readStat(target, 'health', 'current')).toBe(0);
  expect(f.api.readStat(target, 'health')).toBe(0);
});

test('current mode leaves non-character reads and lazy card stats unchanged', () => {
  const f = setup();
  f.api.createCard(0, 'unit', 'hand');
  const target: EntityRef = { kind: 'card', player: 0, zone: 'hand', instanceId: f.state.players[0].hand[0]!.instanceId };
  const before = structuredClone(f.state);
  expect(f.api.readStat(target, 'health', 'current')).toBe(5);
  expect(f.api.readStat(target, 'health')).toBe(5);
  expect(f.api.readStat(target, 'attack')).toBe(3);
  expect(f.api.readStat({ kind: 'player', player: 0 }, 'maxMana', 'current')).toBe(10);
  expect(f.state).toEqual(before);
});
