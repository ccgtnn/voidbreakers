import { expect, test } from 'vitest';
import { hasProperty } from '../../../src/engine/index';
import { fixture, play } from './immunity-fixture';

test.each(['kill', 'silence'])('%s removes aura before the next effect in the same list', id => {
  const { state, source } = fixture();
  const result = play(state, `${id}-hit`, source);
  expect(result.state.players[0].hero.damage).toBe(3);
  expect(hasProperty(result.state.players[0].hero, 'immune')).toBe(false);
  expect(result.events.filter(e => e.type === 'heroDamaged')).toEqual([
    expect.objectContaining({ player: 0, amount: 3 }),
  ]);
  expect(hasProperty(state.players[0].hero, 'immune')).toBe(true);
});

test.each(['kill', 'silence'])('%s leaves a second active source protecting the next effect', id => {
  const { state, source } = fixture();
  const both = play(state, 'guardian').state;
  const result = play(both, `${id}-hit`, source);
  expect(result.state.players[0].hero.damage).toBe(0);
  expect(result.state.players[0].hero.auraStatuses).toHaveLength(1);
  expect(hasProperty(result.state.players[0].hero, 'immune')).toBe(true);
  expect(result.events.some(e => e.type === 'heroDamaged')).toBe(false);
});

test.each(['kill', 'silence'])('%s preserves immunity granted by an independent effect', id => {
  const { state, source } = fixture();
  const granted = play(state, 'immune').state;
  const result = play(granted, `${id}-hit`, source);
  expect(result.state.players[0].hero.damage).toBe(0);
  expect(result.state.players[0].hero.auraStatuses).toEqual([]);
  expect(result.state.players[0].hero.statuses).toHaveLength(1);
});

test('destroy-hit preserves deferred death and deathrattle order', () => {
  const { state, source } = fixture('doomed');
  const result = play(state, 'kill-hit', source);
  const damages = result.events.filter(e => e.type === 'heroDamaged');
  expect(damages.map(e => e.amount)).toEqual([3, 4]);
  expect(result.state.players[0].hero.damage).toBe(7);
  expect(result.state.players[0].board).toEqual([]);
  const spell = result.events.findIndex(e => e.type === 'spellResolved');
  const death = result.events.findIndex(e => e.type === 'minionDied');
  expect(result.events.indexOf(damages[0]!)).toBeLessThan(spell);
  expect(spell).toBeLessThan(death);
  expect(death).toBeLessThan(result.events.indexOf(damages[1]!));
});

test('silence-hit prevents deathrattle without removing the living source', () => {
  const { state, source } = fixture('doomed');
  const result = play(state, 'silence-hit', source);
  expect(result.state.players[0].hero.damage).toBe(3);
  expect(result.state.players[0].board).toHaveLength(1);
  expect(result.events.some(e => e.type === 'minionDied')).toBe(false);
});
