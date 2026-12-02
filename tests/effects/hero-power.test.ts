import { expect, test } from 'vitest';
import { describeCard, requiresTarget, runEffects, validTargets } from '../../src/effects/index';
import type { Effect, EntityRef } from '../../src/effects/index';
import { card, context, enemy, FakeApi, friend, source } from './fake';

const armor: Effect = { type: 'gainArmor', amount: 2 };
const damage: Effect = {
  type: 'damage', amount: 1,
  target: { type: 'chosen', filter: { side: 'any', kind: 'character' } },
};

test.each([
  [armor, 'Получите 2 ед. брони.'],
  [damage, 'Нанесите 1 ед. урона персонажу.'],
] as const)('heroPower describes %j like a spell without a prefix', (effect, text) => {
  for (const type of ['spell', 'heroPower'] as const) {
    expect(describeCard(card({ type, abilities: [{ trigger: { on: 'spell' }, effects: [effect] }] })))
      .toBe(text);
  }
});

test.each(['spell', 'heroPower'] as const)('%s uses spell abilities for target selection and execution', (type) => {
  const api = new FakeApi();
  const hero: EntityRef = { kind: 'hero', player: 0 };
  api.entities.push({ ref: hero }, { ref: { kind: 'weapon', player: 1, instanceId: 4 } });
  const ctx = context(api, { source: hero, sourceType: type });
  const definition = card({ type, abilities: [{ trigger: { on: 'spell' }, effects: [damage] }] });
  expect(requiresTarget(definition)).toBe(true);
  expect(validTargets(definition, ctx)).toEqual([source, enemy, friend, hero]);
  runEffects(definition.abilities[0]!.effects, { ...ctx, chosenTarget: enemy });
  expect(api.writes()).toEqual([['damage', hero, enemy, type === 'spell' ? 3 : 1]]);
  api.calls = [];
  api.entities = [];
  expect(requiresTarget(definition)).toBe(true);
  expect(validTargets(definition, ctx)).toEqual([]);
  runEffects(definition.abilities[0]!.effects, { ...ctx, chosenTarget: enemy });
  expect(api.writes()).toEqual([]);

  definition.abilities[0]!.effects = [armor];
  expect(requiresTarget(definition)).toBe(false);
  expect(validTargets(definition, ctx)).toEqual([]);
  runEffects(definition.abilities[0]!.effects, ctx);
  expect(api.writes()).toEqual([['gainArmor', 0, 2]]);
});

test('heroPower card filters have inflected text', () => {
  expect(describeCard(card({ type: 'heroPower', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'discover', pool: { cardType: 'heroPower' } },
  ] }] }))).toBe('Раскопайте силу героя.');
});
