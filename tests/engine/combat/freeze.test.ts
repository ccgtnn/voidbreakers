import { expect, test } from 'vitest';
import type { EntityRef, KeywordName } from '../../../src/effects/index';
import { dispatch } from '../../../src/engine/index';
import type { MatchState } from '../../../src/engine/index';
import { cards, end, fixture, hero, realFrost } from '../status-fixture';

function freezeOwn(kind: 'minion' | 'hero' = 'minion') {
  const f = fixture();
  const target = kind === 'hero' ? hero() : f.summon('status-unit', 0);
  const entity = (state: MatchState) => kind === 'hero' ? state.players[0].hero : state.players[0].board[0]!;
  const cast = (state = f.state) => f.cast(state, realFrost, target);
  const attack = (state: MatchState, defender = hero(1)) =>
    dispatch(state, { type: 'attack', player: 0, attacker: target, defender }, cards);
  return { ...f, target, entity, cast, attack };
}
function expectThaw(result: ReturnType<typeof end>, target: EntityRef) {
  const canonical = target.kind === 'minion'
    ? { kind: 'minion', player: target.player, instanceId: target.instanceId } : target;
  expect(result.events.filter(e => e.type === 'statusLost' || e.type === 'unfrozen')).toEqual([
    { type: 'statusLost', target: canonical, status: 'frozen', reason: 'expired' },
    { type: 'unfrozen', target: canonical },
  ]);
}

test.each(['minion', 'hero'] as const)('own available attack is skipped this turn: %s', kind => {
  const f = freezeOwn(kind);
  f.entity(f.state).stats.attack.base = 3;
  const frozen = f.cast();
  expect(f.entity(frozen.state).statuses[0]!.appliedOnTurn).toBe(3);
  expect(f.attack(frozen.state).error).toBeTruthy();
  const thaw = end(frozen.state);
  expect(f.entity(thaw.state).statuses).toEqual([]);
  expectThaw(thaw, f.target);
  expect(f.attack(end(thaw.state).state).error).toBeUndefined();
});

test.each(['spent', 'sick', 'hero-spent'] as const)('%s waits through next own attack opportunity', mode => {
  const f = freezeOwn(mode === 'hero-spent' ? 'hero' : 'minion');
  f.entity(f.state).stats.attack.base = 3;
  if (mode === 'sick') f.state.players[0].board[0]!.summonedOnTurn = f.state.turn;
  else f.state = f.attack(f.state).state;
  const frozen = f.cast(f.state);
  const ownEnd = end(frozen.state);
  expect(f.entity(ownEnd.state).statuses).toHaveLength(1);
  expect(ownEnd.events.some(e => e.type === 'unfrozen' || e.type === 'statusLost')).toBe(false);
  const nextOwn = end(ownEnd.state);
  expect(f.attack(nextOwn.state).error).toBeTruthy();
  const thaw = end(nextOwn.state);
  expect(f.entity(thaw.state).statuses).toEqual([]);
  expectThaw(thaw, f.target);
});

test('enemy freeze skips the nearest own turn; refreeze still thaws once', () => {
  const f = fixture(), target = f.summon();
  const frozen = f.cast(f.state, realFrost, target);
  const refrozen = f.cast(frozen.state, realFrost, target);
  const ownTurn = end(refrozen.state);
  expect(ownTurn.state.players[1].board[0]!.statuses).toHaveLength(2);
  expect(ownTurn.events.some(e => e.type === 'unfrozen')).toBe(false);
  expect(dispatch(ownTurn.state, { type: 'attack', player: 1, attacker: target, defender: hero() }, cards).error).toBeTruthy();
  const thaw = end(ownTurn.state);
  expect(thaw.state.players[1].board[0]!.statuses).toEqual([]);
  expectThaw(thaw, target);
});

test.each([0, 1, 2])('windfury with %i attacks spent uses the remaining attack count', spent => {
  const f = freezeOwn();
  f.api.addKeyword(f.target, 'windfury', 'permanent', hero());
  let state = f.state;
  for (let i = 0; i < spent; i++) {
    const result = f.attack(state);
    expect(result.error).toBeUndefined();
    state = result.state;
  }
  const ownEnd = end(f.cast(state).state);
  expect(f.entity(ownEnd.state).statuses).toHaveLength(spent < 2 ? 0 : 1);
  if (spent < 2) expectThaw(ownEnd, f.target);
  else expectThaw(end(end(ownEnd.state).state), f.target);
});

test.each([
  ['charge', false, false, true], ['rush', true, false, true],
  ['rush', false, false, false], ['rush', true, true, false],
] as const)('new %s: enemy minion=%s hidden=%s thaws=%s', (keyword, enemy, hidden, thaws) => {
  const f = freezeOwn();
  f.state.players[0].board[0]!.summonedOnTurn = f.state.turn;
  f.api.addKeyword(f.target, keyword, 'permanent', hero());
  if (enemy) f.summon(hidden ? 'status-hidden' : 'status-unit');
  const ownEnd = end(f.cast().state);
  expect(f.entity(ownEnd.state).statuses).toHaveLength(thaws ? 0 : 1);
  if (thaws) expectThaw(ownEnd, f.target);
  else expectThaw(end(end(ownEnd.state).state), f.target);
});

test('new rush with windfury needs a target for its remaining attack at turn end', () => {
  const f = freezeOwn();
  f.state.players[0].board[0]!.summonedOnTurn = f.state.turn;
  for (const keyword of ['rush', 'windfury'] satisfies KeywordName[]) {
    f.api.addKeyword(f.target, keyword, 'permanent', hero());
  }
  const defender = f.summon();
  f.state.players[1].board[0]!.damage = 99;
  const attack = f.attack(f.state, defender);
  expect(attack.error).toBeUndefined();
  expect(attack.state.players[1].board).toEqual([]);
  const ownEnd = end(f.cast(attack.state).state);
  expect(f.entity(ownEnd.state).statuses).toHaveLength(1);
  expectThaw(end(end(ownEnd.state).state), f.target);
});

test('zero attack does not delay thawing', () => {
  const f = freezeOwn();
  f.entity(f.state).stats.attack.base = 0;
  expectThaw(end(f.cast().state), f.target);
});
