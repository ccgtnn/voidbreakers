import { expect, test } from 'vitest';
import type { Ability, EntityRef } from '../../../src/effects/index';
import { createEffectApi, dispatch } from '../../../src/engine/index';
import { catalog, fixture, hero } from '../auras/fixture';

const delayed: Ability = { trigger: { on: 'turnStart', whose: 'friendly' }, effects: [
  { type: 'damage', target: 'enemyHero', amount: 2 },
] };

test.each(['player', 'hero', 'minion'] as const)('delayed minion trigger on %s retains original source/type and ignores spellDamage', (kind) => {
  const f = fixture();
  const source = f.summon(); f.summon('mage');
  const holder: EntityRef = kind === 'minion' ? f.summon() : { kind, player: 0 };
  f.api.addTrigger(holder, delayed, true, source);
  f.api.destroy(source);
  const other = f.run({ type: 'endTurn', player: 0 });
  const result = dispatch(other.state, { type: 'endTurn', player: 1 }, catalog);
  const damage = result.events.find((event) => event.type === 'heroDamaged');
  expect(damage).toMatchObject({ amount: 2, source });
  expect(result.state.players[1].hero.damage).toBe(2);
});

test('spell source retains spell type and receives spellDamage even when stored on a minion', () => {
  const f = fixture();
  const holder = f.summon(); f.summon('mage');
  const id = f.put('spell1');
  const source: EntityRef = { kind: 'card', player: 0, instanceId: id, zone: 'hand' };
  f.api.addTrigger(holder, delayed, true, source);
  f.state.players[0].graveyard.push(f.state.players[0].hand.pop()!);
  const other = f.run({ type: 'endTurn', player: 0 });
  const result = dispatch(other.state, { type: 'endTurn', player: 1 }, catalog);
  expect(result.state.players[1].hero.damage).toBe(3);
  expect(result.events.find((event) => event.type === 'heroDamaged')).toMatchObject({ source });
});

test('registered deathrattle also preserves its original source/type', () => {
  const f = fixture();
  const source = f.summon(), holder = f.summon(); f.summon('mage');
  f.api.addTrigger(holder, { ...delayed, trigger: { on: 'deathrattle' } }, true, source);
  f.api.destroy(holder);
  const result = f.play('unit');
  expect(result.state.players[1].hero.damage).toBe(2);
  expect(result.events.find((event) => event.type === 'heroDamaged')).toMatchObject({ source });
  expect(createEffectApi(result.state, catalog, []).spellDamage(0)).toBe(1);
});
