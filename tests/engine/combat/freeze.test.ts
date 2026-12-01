import { expect, test } from 'vitest';
import { createEffectApi } from '../../../src/engine/index';
import { catalog, end, fixture, hero } from './fixture';

test.each(['minion', 'hero'] as const)('freeze on own turn persists until end of next own turn: %s', (kind) => {
  const { state, api, attacker, fight } = fixture();
  const target = kind === 'hero' ? hero(0) : attacker;
  state.players[0].hero.stats.attack.base = 3;
  api.addStatus(target, 'frozen', 'thisTurn', hero(1));
  const entity = (s: typeof state) => kind === 'hero' ? s.players[0].hero : s.players[0].board[0]!;
  expect(entity(state).statuses[0]!.appliedOnTurn).toBe(3);
  expect(fight({ attacker: target }).error).toBeTruthy();
  const ownEnd = end(state);
  expect(entity(ownEnd.state).statuses).toHaveLength(1);
  expect(ownEnd.events.some((e) => e.type === 'unfrozen')).toBe(false);
  const enemyEnd = end(ownEnd.state);
  expect(entity(enemyEnd.state).statuses).toHaveLength(1);
  expect(fight({ attacker: target }, enemyEnd.state).error).toBeTruthy();
  const thaw = end(enemyEnd.state);
  expect(entity(thaw.state).statuses).toEqual([]);
  expect(thaw.events.filter((e) => e.type === 'unfrozen')).toEqual([{ type: 'unfrozen', target }]);
});

test('freeze on enemy turn thaws at the end of next own turn; newest freeze wins', () => {
  const { state, attacker, fight } = fixture();
  const enemyTurn = end(state).state;
  createEffectApi(enemyTurn, catalog, []).addStatus(attacker, 'frozen', 'permanent', hero(1));
  const ownTurn = end(enemyTurn).state;
  expect(fight({}, ownTurn).error).toBeTruthy();
  const thaw = end(ownTurn);
  expect(thaw.state.players[0].board[0]!.statuses).toEqual([]);
  expect(thaw.events.filter((e) => e.type === 'unfrozen')).toHaveLength(1);
  createEffectApi(ownTurn, catalog, []).addStatus(attacker, 'frozen', 'permanent', hero(1));
  const refrozen = end(ownTurn);
  expect(refrozen.state.players[0].board[0]!.statuses).toHaveLength(1);
  expect(refrozen.events.some((e) => e.type === 'unfrozen')).toBe(false);
});
