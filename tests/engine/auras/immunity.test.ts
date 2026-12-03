import { expect, test } from 'vitest';
import { activeKeywords, createEffectApi, dispatch, hasProperty } from '../../../src/engine/index';
import { cloneState } from '../../../src/engine/clone';
import { refreshAuras } from '../../../src/engine/auras/index';
import { cards, end, fixture, hero, play } from './immunity-fixture';

const immune = (state: ReturnType<typeof fixture>['state']) => hasProperty(state.players[0].hero, 'immune');

test('hero aura prevents spell damage and fatigue, preserving armor and the fatigue counter', () => {
  const f = fixture();
  f.state.players[0].hero.armor = 5;
  expect(immune(f.state)).toBe(true);
  expect(hasProperty(f.state.players[1].hero, 'immune')).toBe(false);
  expect(activeKeywords(f.state.players[0].hero).get('immune')).toBe(1);
  const hit = play(f.state, 'hit');
  const fatigue = play(hit.state, 'draw');
  expect(fatigue.state.players[0].hero).toMatchObject({ armor: 5, damage: 0 });
  expect(fatigue.state.players[0].fatigue).toBe(1);
  expect(hit.events.some(e => e.type === 'heroDamaged')).toBe(false);
  expect(fatigue.events.some(e => e.type === 'heroDamaged')).toBe(false);
  expect(fatigue.events).toContainEqual({ type: 'fatigueDamage', player: 0, amount: 1 });
});

test('hero aura also prevents combat damage', () => {
  const { state } = fixture();
  const enemyTurn = end(state).state;
  const ready = play(enemyTurn, 'unit').state;
  const attacker = { kind: 'minion' as const, player: 1 as const, instanceId: ready.players[1].board[0]!.instanceId };
  const result = dispatch(ready, { type: 'attack', player: 1, attacker, defender: hero() }, cards);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.damage).toBe(0);
  expect(result.events.some(e => e.type === 'heroDamaged')).toBe(false);
});

test.each(['kill', 'silence', 'transform'])('%s source removes protection before the next damage and fatigue', id => {
  const { state, source } = fixture();
  const removed = play(state, id, source);
  expect(immune(removed.state)).toBe(false);
  const hit = play(removed.state, 'hit');
  const fatigue = play(hit.state, 'draw');
  expect(fatigue.state.players[0].hero.damage).toBe(4);
  expect(fatigue.events).toContainEqual(expect.objectContaining({ type: 'heroDamaged', player: 0, amount: 1 }));
  expect(immune(state)).toBe(true);
});

test('dead source loses its aura before its deathrattle damages its hero', () => {
  const { state, source } = fixture('doomed');
  const result = play(state, 'kill', source);
  expect(immune(result.state)).toBe(false);
  expect(result.state.players[0].hero.damage).toBe(4);
});

test('two sources protect independently; removing one leaves the other active', () => {
  const { state, source } = fixture();
  const both = play(state, 'guardian').state;
  expect(both.players[0].hero.auraStatuses).toHaveLength(2);
  const one = play(both, 'kill', source).state;
  expect(one.players[0].hero.auraStatuses).toHaveLength(1);
  expect(play(one, 'hit').state.players[0].hero.damage).toBe(0);
  const last = { ...source, instanceId: one.players[0].board[0]!.instanceId };
  const none = play(one, 'kill', last).state;
  expect(play(none, 'hit').state.players[0].hero.damage).toBe(3);
});

test('independent effect immunity survives removal of the aura; removing it while aura is active leaves protection', () => {
  const { state, source } = fixture();
  const granted = play(state, 'immune').state;
  const removed = play(granted, 'remove').state;
  expect(immune(removed)).toBe(true);
  expect(removed.players[0].hero.statuses).toEqual([]);
  const noAura = play(granted, 'kill', source).state;
  expect(noAura.players[0].hero.statuses).toHaveLength(1);
  expect(play(noAura, 'hit').state.players[0].hero.damage).toBe(0);
  const vulnerable = play(noAura, 'remove').state;
  expect(play(vulnerable, 'hit').state.players[0].hero.damage).toBe(3);
});

test('aura condition is reevaluated at each turn boundary', () => {
  const { state } = fixture('conditional');
  expect(immune(state)).toBe(false);
  expect(immune(end(state).state)).toBe(true);
  expect(immune(end(end(state).state).state)).toBe(false);
});

test('cloneState and dispatch deeply copy aura entries; refresh never accumulates them', () => {
  const { state } = fixture();
  const before = structuredClone(state);
  const copy = cloneState(state);
  expect(copy).toEqual(state);
  copy.players[0].hero.auraStatuses![0]!.id = 'changed';
  expect(state).toEqual(before);
  const next = play(copy, 'hit').state;
  expect(next.players[0].hero.auraStatuses![0]!.id).not.toBe('changed');
  expect(copy.players[0].hero.auraStatuses![0]!.id).toBe('changed');
  const stable = structuredClone(next);
  for (let i = 0; i < 5; i++) refreshAuras(next, cards);
  expect(next).toEqual(stable);
  expect(next.players[0].hero.auraStatuses).toHaveLength(1);
});

test('status aura can also target minions through the shared property and damage path', () => {
  const { state } = fixture();
  const minionCards = new Map(cards);
  minionCards.set('guardian', { ...cards.get('guardian')!, auras: [{ status: 'immune', scope: 'source' }] });
  refreshAuras(state, minionCards);
  const minion = state.players[0].board[0]!;
  expect(hasProperty(minion, 'immune')).toBe(true);
  const api = createEffectApi(state, minionCards, []);
  api.damage(hero(1), { kind: 'minion', player: 0, instanceId: minion.instanceId }, 3);
  expect(minion.damage).toBe(0);
});
