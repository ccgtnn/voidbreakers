import { expect, test } from 'vitest';
import { createStat, dispatch } from '../../../src/engine/index';
import { catalog, fixture } from './fixture';

test('mass damage removes minions globally by instanceId despite board position', () => {
  const { state, play, summon } = fixture('wave');
  const first = summon(1), second = summon(0), third = summon(1);
  state.players[1].board.reverse();
  const result = play();
  expect(result.events.filter((e) => e.type === 'minionDied').map((e) => e.instanceId))
    .toEqual([first.instanceId, second.instanceId, third.instanceId]);
  expect(result.state.players.map((p) => p.board)).toEqual([[], []]);
  expect(result.state.players[1].graveyard.map((c) => c.instanceId)).toEqual([first.instanceId, third.instanceId]);
  expect(result.state.players[0].graveyard.map((c) => c.cardId)).toEqual(['wave', 'unit']);
  expect(result.state.players[1].counters).toMatchObject({ minionsDiedThisTurn: 2, minionsDiedThisMatch: 2 });
  const next = dispatch(result.state, { type: 'endTurn', player: 0 }, catalog);
  expect(next.state.players[1].counters).toMatchObject({ minionsDiedThisTurn: 0, minionsDiedThisMatch: 2 });
});

test('lethal spell checks winner after deaths, once; simultaneous lethal is a draw', () => {
  const { state, play, summon } = fixture('lethal');
  state.players[0].hero.armor = 30;
  summon(0);
  const result = play();
  expect(result.state.winner).toBe(0);
  expect(result.events.at(-1)).toEqual({ type: 'matchEnded', winner: 0 });
  expect(result.events.filter((e) => e.type === 'matchEnded')).toHaveLength(1);
  expect(result.events.findIndex((e) => e.type === 'minionDied'))
    .toBeLessThan(result.events.findIndex((e) => e.type === 'matchEnded'));
  const draw = fixture('lethal').play();
  expect(draw.state.winner).toBe('draw');
  expect(draw.events.filter((e) => e.type === 'matchEnded')).toHaveLength(1);
});

test('endTurn dispatch removes destroyed/dead minions and exhausted weapons', () => {
  const { state, summon } = fixture();
  summon(0); summon(1);
  state.players[0].board[0]!.destroyed = true;
  state.players[1].board[0]!.damage = 5;
  state.players[0].weapon = { instanceId: 100, cardId: 'blade',
    stats: { attack: createStat(4), durability: createStat(0) } };
  const result = dispatch(state, { type: 'endTurn', player: 0 }, catalog);
  expect(result.state.players.every((p) => p.board.length === 0)).toBe(true);
  expect(result.state.players[0].weapon).toBeNull();
  expect(result.state.players[0].graveyard.map((c) => c.cardId)).toEqual(['unit', 'blade']);
  expect(result.events.filter((e) => e.type === 'weaponDestroyed')).toHaveLength(1);
});

test('direct weapon destruction also moves card to graveyard', () => {
  const { state, api } = fixture();
  state.players[0].weapon = { instanceId: 100, cardId: 'blade',
    stats: { attack: createStat(4), durability: createStat(3) } };
  api.destroy({ kind: 'weapon', player: 0, instanceId: 100 });
  expect(state.players[0].weapon).toBeNull();
  expect(state.players[0].graveyard.map((c) => c.instanceId)).toEqual([100]);
});

test('marked weapon reaches graveyard as a queryable card', () => {
  const { state } = fixture();
  state.players[0].weapon = { instanceId: 100, cardId: 'blade', destroyed: true,
    stats: { attack: createStat(4), durability: createStat(3) } };
  const result = dispatch(state, { type: 'endTurn', player: 0 }, catalog);
  expect(result.state.players[0].graveyard[0]).toMatchObject({ instanceId: 100 });
  expect(result.state.players[0].graveyard[0]!.destroyed).toBeUndefined();
});

test('fatigue during spell resolution also waits for deaths before ending match', () => {
  const { state, play, summon } = fixture('fatigueWave');
  state.players[0].hero.damage = 29;
  summon(1);
  const result = play();
  expect(result.state.winner).toBe(1);
  expect(result.state.players[0].graveyard[0]!.cardId).toBe('fatigueWave');
  expect(result.state.players[1].board).toEqual([]);
  expect(result.events.at(-2)).toMatchObject({ type: 'minionDied' });
  expect(result.events.at(-1)).toEqual({ type: 'matchEnded', winner: 1 });
});
