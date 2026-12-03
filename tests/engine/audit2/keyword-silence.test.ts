import { expect, test } from 'vitest';
import { hasProperty, legalActions } from '../../../src/engine/index';
import { cards, cast, fixture, hero } from '../tribes-fixture';

test('silencing the recipient preserves a consumed aura shield and emits no aura losses', () => {
  const f = fixture(); f.summon('shield-aura'); const beast = f.summon();
  f.api.damage(hero(), beast.ref, 3);
  const before = structuredClone(beast.unit.auraKeywords);
  const result = cast(f.state, 'silence', beast.ref);
  const target = result.state.players[0].board[1]!;
  expect(target.auraKeywords).toEqual(before);
  expect(hasProperty(target, 'divineShield')).toBe(false);
  expect(result.events.filter(event => event.type === 'statusLost')).toEqual([]);
});

test('silencing the recipient preserves active shield and charge from other sources', () => {
  const f = fixture(); f.summon('shield-aura'); f.summon('charger'); const beast = f.summon();
  const result = cast(f.state, 'silence', beast.ref);
  const target = result.state.players[0].board[2]!;
  expect(hasProperty(target, 'divineShield')).toBe(true);
  expect(hasProperty(target, 'charge')).toBe(true);
  expect(result.events.filter(event => event.type === 'statusLost')).toEqual([]);
  expect(legalActions(result.state, cards, 0)).toContainEqual({
    type: 'attack', player: 0, attacker: beast.ref, defender: hero(),
  });
});
