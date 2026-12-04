import { expect, test } from 'vitest';
import { createStat, dispatch } from '../../src/engine/index';
import { fixture, hero } from './healing-to-damage-fixture';
import { definition } from './catalog';

test.each([false, true])('combat Lifesteal conversion=%s resolves after both hits without recursion', (convert) => {
  const f = fixture(); if (convert) f.summon('converter');
  const attacker = f.summon('leech'), defender = f.summon('unit', 1);
  f.state.players[0].hero.damage = 5;
  const before = structuredClone(f.state);
  const action = { type: 'attack', player: 0, attacker, defender } as const;
  const result = dispatch(f.state, action, f.catalog);
  expect(result.error).toBeUndefined();
  expect(f.state).toEqual(before);
  expect(dispatch(f.state, action, f.catalog)).toEqual(result);
  expect(result.state.players[0].hero.damage).toBe(convert ? 8 : 2);
  const damageEvents = result.events.filter(event => event.type === 'minionDamaged' || event.type === 'heroDamaged');
  expect(damageEvents).toHaveLength(convert ? 3 : 2);
  if (convert) expect(damageEvents[2]).toMatchObject({ type: 'heroDamaged', source: attacker, sourceType: 'minion', amount: 3 });
  expect(result.events.filter(event => event.type === 'healed')).toHaveLength(convert ? 0 : 1);
  expect(result.events.some(event => event.type === 'triggerLimitReached')).toBe(false);
});

test.each([false, true])('weapon Lifesteal with pending lethal hero damage: conversion=%s', (convert) => {
  const f = fixture(); if (convert) f.summon('converter');
  const defender = f.summon('unit', 1);
  f.state.players[0].hero.damage = 29;
  f.catalog.set('blade', definition('blade', { type: 'weapon', attack: 3, durability: 2, keywords: ['lifesteal'] }));
  f.state.players[0].weapon = { cardId: 'blade', instanceId: f.state.nextInstanceId++,
    stats: { attack: createStat(3), durability: createStat(2) } };
  const result = dispatch(f.state, { type: 'attack', player: 0, attacker: hero(0), defender }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(convert ? 34 : 28);
  expect(result.state.winner).toBe(convert ? 1 : null);
  const hits = result.events.filter(event => event.type === 'heroDamaged');
  expect(hits).toHaveLength(convert ? 2 : 1);
  if (convert) expect(hits[1]).toMatchObject({ player: 0, source: hero(0), sourceType: 'weapon', amount: 3 });
});

test('immediate Lifesteal from converted minion healing creates one secondary hit', () => {
  const f = fixture(); f.summon('converter');
  f.catalog.set('leech', { ...f.catalog.get('leech')!, abilities: [
    { trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [{ type: 'heal', target: 'enemyHero', amount: 3 }] },
  ] });
  const source = f.summon('leech');
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.events.filter(event => event.type === 'heroDamaged').map(event => [event.player, event.amount, event.source])).toEqual([
    [1, 3, source], [0, 3, source],
  ]);
  expect(result.events.some(event => event.type === 'healed' || event.type === 'triggerLimitReached')).toBe(false);
});

test('Lifesteal still belongs to its damage source when only the opponent has conversion', () => {
  const f = fixture(); f.summon('converter', 1);
  const attacker = f.summon('leech'), defender = f.summon('unit', 1);
  f.state.players[0].hero.damage = 5;
  const result = dispatch(f.state, { type: 'attack', player: 0, attacker, defender }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(2);
  expect(result.events.filter(event => event.type === 'healed')).toHaveLength(1);
});

test.each([false, true])('queued Lifesteal reads current mode after lethal retaliation; second source=%s', (second) => {
  const f = fixture();
  f.catalog.set('converter', { ...f.catalog.get('converter')!, attack: 3, health: 1, keywords: ['lifesteal'] });
  const attacker = f.summon('converter'); if (second) f.summon('converter');
  const defender = f.summon('unit', 1); f.state.players[0].hero.damage = 5;
  const result = dispatch(f.state, { type: 'attack', player: 0, attacker, defender }, f.catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(second ? 8 : 2);
  expect(result.events.filter(event => event.type === 'heroDamaged')).toHaveLength(second ? 1 : 0);
  expect(result.events.filter(event => event.type === 'healed')).toHaveLength(second ? 0 : 1);
});

test('hero power conversion cannot borrow weapon Lifesteal and secondary damage respects armor', () => {
  const f = fixture(); f.summon('converter');
  f.catalog.set('blade', definition('blade', { type: 'weapon', attack: 3, durability: 2, keywords: ['lifesteal'] }));
  f.state.players[0].weapon = { cardId: 'blade', instanceId: f.state.nextInstanceId++,
    stats: { attack: createStat(3), durability: createStat(2) } };
  const result = f.act([{ type: 'heal', target: 'enemyHero', amount: 3 }], 'heroPower');
  expect(result.events.filter(event => event.type === 'heroDamaged')).toHaveLength(1);
  const other = fixture(); other.summon('converter'); const attacker = other.summon('leech');
  const defender = other.summon('unit', 1); other.state.players[0].hero.armor = 2;
  const combat = dispatch(other.state, { type: 'attack', player: 0, attacker, defender }, other.catalog);
  expect(combat.events.find(event => event.type === 'heroDamaged')).toMatchObject({ amount: 3, armorAbsorbed: 2, healthDamage: 1 });
});
