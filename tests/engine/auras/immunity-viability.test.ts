import { expect, test } from 'vitest';
import { hasProperty } from '../../../src/engine/index';
import { fixture, play } from './immunity-fixture';

const paths = ['damage-hit', 'poison-hit', 'health-add-hit', 'health-set-hit'] as const;

for (const protection of ['none', 'second source', 'status'] as const) {
  test.each(paths)('%s checks source viability before next effect; protection: ' + protection, id => {
    const { state: initial, source } = fixture(id === 'damage-hit' ? 'fragile' : 'guardian');
    const state = protection === 'none' ? initial
      : play(initial, protection === 'status' ? 'immune' : 'guardian').state;
    const result = play(state, id, source);
    expect(result.state.players[0].hero.damage).toBe(protection === 'none' ? 3 : 0);
    expect(hasProperty(result.state.players[0].hero, 'immune')).toBe(protection !== 'none');
    expect(result.state.players[0].board.some(unit => unit.instanceId === source.instanceId)).toBe(false);
    expect(result.state.players[0].hero.auraStatuses).toHaveLength(protection === 'second source' ? 1 : 0);
    expect(result.events.filter(e => e.type === 'heroDamaged')).toHaveLength(protection === 'none' ? 1 : 0);
  });
}

test('lethal damage removes protection before spellResolved, with death still deferred', () => {
  const { state, source } = fixture('fragile');
  const result = play(state, 'damage-hit', source);
  expect(result.events.map(e => e.type)).toEqual([
    'cardPlayed', 'minionDamaged', 'heroDamaged', 'spellResolved', 'minionDied',
  ]);
});

test('lethal damage leaves deathrattle after spellResolved and the following hero damage', () => {
  const { state, source } = fixture('doomed');
  state.players[0].board[0]!.damage = 4;
  const result = play(state, 'damage-hit', source);
  expect(result.events.filter(e => e.type === 'heroDamaged').map(e => e.amount)).toEqual([3, 4]);
  const spell = result.events.findIndex(e => e.type === 'spellResolved');
  const death = result.events.findIndex(e => e.type === 'minionDied');
  const damage = result.events.findIndex(e => e.type === 'heroDamaged');
  expect(damage).toBeLessThan(spell);
  expect(spell).toBeLessThan(death);
});

test('nonlethal and shielded damage keep the source active', () => {
  const healthy = fixture();
  expect(play(healthy.state, 'damage-hit', healthy.source).state.players[0].hero.damage).toBe(0);
  const shielded = fixture('fragile');
  shielded.state.players[0].board[0]!.keywords.push('divineShield');
  const result = play(shielded.state, 'poison-hit', shielded.source);
  expect(result.state.players[0].hero.damage).toBe(0);
  expect(result.state.players[0].board.some(unit => unit.instanceId === shielded.source.instanceId)).toBe(true);
});

test('mass damage completes its targets before the next effect, death wave and deathrattle', () => {
  const { state } = fixture('doomed');
  state.players[0].board[0]!.damage = 4;
  const result = play(state, 'mass-hit');
  const hits = result.events.filter(e => e.type === 'heroDamaged');
  expect(hits.map(e => [e.player, e.amount])).toEqual([[1, 1], [0, 3], [0, 4]]);
  const spell = result.events.findIndex(e => e.type === 'spellResolved');
  const death = result.events.findIndex(e => e.type === 'minionDied');
  expect(result.events.indexOf(hits[1]!)).toBeLessThan(spell);
  expect(spell).toBeLessThan(death);
  expect(death).toBeLessThan(result.events.indexOf(hits[2]!));
});
