import { expect, test } from 'vitest';
import { describeCard, runEffects, validateCard } from '../../src/effects/index';
import { card, context, FakeApi } from './fake';

const blade = card({ id: 'blade', name: 'Клинок ополчения', type: 'weapon', attack: 1, durability: 4 });
const lookup = (id: string) => id === blade.id ? blade : id === 'unit' ? card({ id, type: 'minion' }) : undefined;
const equip = card({ abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'equipWeapon', cardId: 'blade' }] }] });

test('equipWeapon uses the effect owner even for an off-turn deathrattle', () => {
  const api = new FakeApi();
  runEffects([{ type: 'equipWeapon', cardId: 'blade' }], context(api, { player: 1 }));
  expect(api.writes()).toEqual([['equipWeapon', 1, 'blade']]);
});

test('equipWeapon text shows weapon name and attack/durability, with id fallback', () => {
  expect(describeCard(equip, lookup)).toBe('Экипируйте Клинок ополчения 1/4.');
  expect(describeCard(equip)).toBe('Экипируйте blade.');
  expect(describeCard(equip, () => undefined)).toBe('Экипируйте blade.');
});

test.each([
  ['beforeAttack', 'Перед атакой вашего героя', 'Перед атакой:'],
  ['afterAttack', 'После атаки вашего героя', 'После атаки этого существа'],
] as const)('%s healing uses a pronoun when the weapon trigger already names its hero', (on, weaponPrefix, minionPrefix) => {
  const effects = [{ type: 'heal' as const, target: 'friendlyHero' as const, amount: 2 }];
  const abilities = [{ trigger: { on }, effects }];
  expect(describeCard(card({ type: 'minion', abilities })))
    .toBe(`${minionPrefix} восстановите 2 ед. здоровья вашему герою.`);
  expect(describeCard(card({ type: 'weapon', abilities })))
    .toBe(`${weaponPrefix} восстановите ему 2 ед. здоровья.`);
});

test.each(['missing', 'unit'])('validateCard rejects equipWeapon reference %s with catalog lookup', (cardId) => {
  const invalid = card({ abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'if',
    condition: { type: 'counterAtLeast', name: 'played', value: 1 },
    then: [{ type: 'equipWeapon', cardId }],
  }] }] });
  expect(validateCard(invalid, lookup)).toEqual([expect.stringContaining('equipWeapon requires an existing weapon')]);
});

test('validateCard accepts valid weapon references and remains usable without a catalog', () => {
  expect(validateCard(equip, lookup)).toEqual([]);
  expect(validateCard(equip)).toEqual([]);
});
