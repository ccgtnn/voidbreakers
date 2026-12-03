import { expect, test } from 'vitest';
import { createEffectApi, dispatch, hasProperty } from '../../src/engine/index';
import { evaluateValue, runEffects } from '../../src/effects/index';
import type { Duration } from '../../src/effects/index';
import { expireSources } from '../../src/engine/entities/expiry';
import { cards, cast, fixture, hero } from './tribes-fixture';

function end(state: ReturnType<typeof fixture>['state']) {
  const result = dispatch(state, { type: 'endTurn', player: state.activePlayer }, cards);
  expect(result.error).toBeUndefined();
  return result.state;
}

test.each<Duration>(['nextTurn', { turns: 2 }])('granted word respects owner-turn duration %j', duration => {
  const f = fixture(), beast = f.summon();
  f.api.addKeyword(beast.ref, 'taunt', duration, hero(0));
  let state = end(f.state);
  expect(hasProperty(state.players[0].board[0]!, 'taunt')).toBe(true);
  state = end(state);
  expect(hasProperty(state.players[0].board[0]!, 'taunt')).toBe(true);
  state = end(state);
  expect(hasProperty(state.players[0].board[0]!, 'taunt')).toBe(false);
});

test('whileSourceAlive persists through source silence, expires after death', () => {
  const f = fixture(), source = f.summon('mech'), target = f.summon();
  f.api.addKeyword(target.ref, 'taunt', 'whileSourceAlive', source.ref);
  let state = cast(f.state, 'silence', source.ref).state;
  expect(hasProperty(state.players[0].board[1]!, 'taunt')).toBe(true);
  state = cast(state, 'kill', source.ref).state;
  expect(hasProperty(state.players[0].board[0]!, 'taunt')).toBe(false);
});

test('opponent keyword thisTurn expires at the same boundary; overlapping permanent word survives', () => {
  const f = fixture(), beast = f.summon('beast', 1);
  f.api.addKeyword(beast.ref, 'taunt', 'thisTurn', hero(0));
  f.api.addKeyword(beast.ref, 'taunt', 'permanent', hero(0));
  f.api.addKeyword(beast.ref, 'charge', 'thisTurn', hero(0));
  const state = end(f.state), unit = state.players[1].board[0]!;
  expect(hasProperty(unit, 'taunt')).toBe(true);
  expect(hasProperty(unit, 'charge')).toBe(false);
});

test('tribe query follows catalog through silence and supports count threshold/NOT', () => {
  const f = fixture(), beast = f.summon(); f.summon('mech');
  f.api.addStatus(beast.ref, 'silenced', 'permanent', hero(0));
  const ctx = { api: f.api, source: hero(0), player: 0 as const, sourceType: 'spell' as const };
  expect(f.api.query({ tribe: 'beast' }, ctx)).toEqual([beast.ref]);
  expect(evaluateValue({ type: 'count', filter: { kind: 'minion', not: { tribe: 'beast' } } }, ctx)).toBe(1);
  const effect = { type: 'if' as const, condition: { type: 'countAtLeast' as const,
    filter: { kind: 'minion' as const, side: 'friendly' as const, tribe: 'beast' as const }, value: 2 },
    then: [{ type: 'damage' as const, target: 'friendlyHero' as const, amount: 7 }],
    else: [{ type: 'damage' as const, target: 'friendlyHero' as const, amount: 1 }] };
  runEffects([effect], ctx);
  expect(f.state.players[0].hero.damage).toBe(1);
  f.summon();
  runEffects([effect], ctx);
  expect(f.state.players[0].hero.damage).toBe(8);
  runEffects([effect], { ...ctx, player: 1, source: hero(1) });
  expect(f.state.players[1].hero.damage).toBe(1);
  // A missing physical source clears the same keyword representation used by dispatch.
  f.api.addKeyword(beast.ref, 'windfury', 'whileSourceAlive', { kind: 'minion', player: 0, instanceId: 999 });
  expireSources(f.state);
  expect(hasProperty(beast.unit, 'windfury')).toBe(false);
  createEffectApi(f.state, cards, []).addKeyword(hero(), 'taunt', 'permanent', hero(0));
  expect(hasProperty(f.state.players[1].hero, 'taunt')).toBe(false);
});
