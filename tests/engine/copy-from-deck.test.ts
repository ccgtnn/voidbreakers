import { expect, test } from 'vitest';
import { createEffectApi, dispatch } from '../../src/engine/index';
import type { PlayerId } from '../../src/engine/index';
import type { Side } from '../../src/effects/index';
import { nextRandom } from '../../src/shared/index';
import { addCard, setup } from './copy-from-deck-fixture';

test.each([
  [0, 'enemy', 1], [1, 'enemy', 0], [0, 'friendly', 0], [1, 'friendly', 1],
] satisfies [PlayerId, Side, PlayerId][])('player %i copies %s deck of %i through dispatch', (player, side, from) => {
  const { state, run } = setup(2, side, player);
  const a = addCard(state, from, 'deck'), b = addCard(state, from, 'deck');
  const other = from === 0 ? 1 : 0;
  addCard(state, other, 'deck', 'other');
  const before = structuredClone(state);
  const result = run();
  expect(result.error).toBeUndefined();
  const copies = result.state.players[player].hand;
  expect(copies.map(card => card.cardId)).toEqual(['unit', 'unit']);
  expect(new Set([...copies, a, b].map(card => card.instanceId)).size).toBe(4);
  expect(result.events.filter(event => event.type === 'cardCreated')).toEqual(
    copies.map(card => ({ type: 'cardCreated', player, zone: 'hand', card })));
  expect(result.state.players[player === 0 ? 1 : 0].hand).toEqual([]);
  expect(result.state.players.map(owner => owner.deck)).toEqual(before.players.map(owner => owner.deck));
  expect(state).toEqual(before);
});

test.each([0, 1, 4])('selects without replacement among %i uniquely marked instances', (size) => {
  const { state, run } = setup(20);
  for (let i = 0; i < size; i++) addCard(state, 1, 'deck').stats.attack = { base: i + 1, modifiers: [] };
  const result = run();
  expect(result.error).toBeUndefined();
  const copies = result.state.players[0].hand;
  expect(copies).toHaveLength(size);
  expect(copies.map(card => card.stats.attack!.base).sort()).toEqual(Array.from({ length: size }, (_, i) => i + 1));
  expect(result.state.nextInstanceId - state.nextInstanceId).toBe(size);
  const rng = structuredClone(state.rng);
  for (let i = 0; i < size; i++) nextRandom(rng);
  expect(result.state.rng).toEqual(rng);
});

test('seeded sampling is deterministic, varies across seeds and does not mutate branches', () => {
  const selections = new Set<string>();
  for (let seed = 0; seed < 12; seed++) {
    const { state, catalog, action, run } = setup(2, 'enemy', 0, seed);
    for (let i = 0; i < 8; i++) addCard(state, 1, 'deck').stats.cost = { base: i, modifiers: [] };
    const before = structuredClone(state);
    const first = run(), second = dispatch(state, action, catalog);
    expect(first).toEqual(second);
    selections.add(first.state.players[0].hand.map(card => card.stats.cost!.base).join(','));
    first.state.players[0].hand[0]!.stats.cost!.base = 99;
    expect(second.state.players[0].hand.every(card => card.stats.cost!.base < 8)).toBe(true);
    expect(state).toEqual(before);
  }
  expect(selections.size).toBeGreaterThan(1);
});

test.each([0, 1, 3, 10])('respects %i free hand slots and current modified handLimit', (free) => {
  const { state, catalog, run } = setup(20);
  for (let i = 0; i < 12; i++) addCard(state, 1, 'deck');
  for (let i = 0; i < 2; i++) addCard(state, 0, 'hand');
  createEffectApi(state, catalog, []).addModifier({ kind: 'player', player: 0 }, 'handLimit', 'set',
    2 + free, 'permanent', { kind: 'hero', player: 1 });
  const result = run();
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hand).toHaveLength(2 + free);
  expect(result.state.nextInstanceId - state.nextInstanceId).toBe(free);
  expect(result.events.filter(event => event.type === 'cardCreated')).toHaveLength(free);
  expect(result.events.some(event => ['cardBurned', 'cardDrawn', 'fatigueDamage'].includes(event.type))).toBe(false);
});

test.each([0, -1, NaN, Infinity, -Infinity, 0.9])('invalid or zero dynamic count %s consumes no RNG/IDs', (value) => {
  const { state, run } = setup({ type: 'counter', name: 'copies', of: 'friendly' });
  state.players[0].counters.copies = value;
  addCard(state, 1, 'deck');
  const result = run();
  expect(result.error).toBeUndefined();
  expect(result.state.rng).toEqual(state.rng);
  expect(result.state.nextInstanceId).toBe(state.nextInstanceId);
  expect(result.state.nextModifierId).toBe(state.nextModifierId);
  expect(result.state.players[0].hand).toEqual([]);
  expect(result.events.map(event => event.type)).toEqual(['heroPowerUsed']);
});

test.each([[1.9, 1], [Number.MAX_VALUE, 2], [Number.MAX_SAFE_INTEGER + 1, 2]])(
  'finite dynamic count %s is bounded safely to %i copies', (count, expected) => {
  const { state, run } = setup({ type: 'counter', name: 'copies', of: 'friendly' });
  state.players[0].counters.copies = count!;
  addCard(state, 1, 'deck'); addCard(state, 1, 'deck');
  expect(run().state.players[0].hand).toHaveLength(expected!);
});

test.each(['empty deck', 'full hand', 'overfull hand'] as const)('%s is a no-op without RNG/ID use or draw reactions', (mode) => {
  const { state, run } = setup();
  if (mode !== 'empty deck') {
    addCard(state, 1, 'deck');
    for (let i = 0; i < (mode === 'full hand' ? 10 : 11); i++) addCard(state, 0, 'hand');
  }
  state.players[0].triggers.push({ ability: { trigger: { on: 'cardDrawn', who: 'any' },
    effects: [{ type: 'gainArmor', amount: 5 }] }, once: false,
  source: { kind: 'hero', player: 0 }, sourceType: 'spell' });
  const result = run();
  expect(result.error).toBeUndefined();
  expect(result.events.map(event => event.type)).toEqual(['heroPowerUsed']);
  expect(result.state.rng).toEqual(state.rng);
  expect(result.state.nextInstanceId).toBe(state.nextInstanceId);
  expect(result.state.nextModifierId).toBe(state.nextModifierId);
  expect(result.state.players).toEqual(state.players.map((owner, player) => player === 0
    ? { ...owner, counters: { ...owner.counters, manaSpentThisTurn: 0 },
      heroPower: { ...owner.heroPower, usedThisTurn: true } } : owner));
});

test('successful copy creates snapshots without draw, fatigue, burn or source-instance event fields', () => {
  const { state, run } = setup();
  addCard(state, 1, 'deck');
  state.players[0].triggers.push({ ability: { trigger: { on: 'cardDrawn', who: 'any' },
    effects: [{ type: 'gainArmor', amount: 5 }] }, once: false,
  source: { kind: 'hero', player: 0 }, sourceType: 'spell' });
  const result = run();
  expect(result.events.map(event => event.type)).toEqual(['cardCreated', 'heroPowerUsed']);
  expect(result.state.players[0].hero.armor).toBe(0);
  expect(result.state.players.map(owner => [owner.fatigue, owner.hero.damage, owner.graveyard.length])).toEqual([[0, 0, 0], [0, 0, 0]]);
  const event = result.events.find(event => event.type === 'cardCreated')!;
  expect(Object.keys(event).sort()).toEqual(['card', 'player', 'type', 'zone']);
  expect(event.card.instanceId).not.toBe(state.players[1].deck[0]!.instanceId);
  expect(event.card).not.toBe(result.state.players[0].hand[0]);
  event.card.stats.cost = { base: 99, modifiers: [] };
  expect(result.state.players[0].hand[0]!.stats).toEqual({});
});
