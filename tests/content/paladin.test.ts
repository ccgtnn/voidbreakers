import { expect, test } from 'vitest';
import { createCatalog, paladinCards } from '../../src/content/index';
import { describeCard } from '../../src/effects/index';

test('paladin cards follow artwork order and reserve paladin-01', () => {
  const specialRarities = new Map([
    ['paladin-05', 'rare'],
    ['paladin-07', 'rare'],
    ['paladin-08', 'rare'],
    ['paladin-14', 'legendary'],
  ]);
  const expectedIds = Array.from({ length: 15 }, (_, index) => `paladin-${String(index + 2).padStart(2, '0')}`);
  expect(paladinCards.map((card) => card.id)).toEqual(expectedIds);
  expect(paladinCards.filter((card) => card.token).map((card) => card.id)).toEqual(['paladin-15', 'paladin-16']);
  for (const card of paladinCards) {
    expect(card.class).toBe('paladin');
    expect(card.faction).toBe('protectorate');
    expect(card.rarity, card.id).toBe(specialRarities.get(card.id) ?? 'common');
  }
});

test('paladin card descriptions match the reviewed snapshot', () => {
  const catalog = createCatalog();
  const lookup = catalog.get.bind(catalog);
  const descriptions = Object.fromEntries(paladinCards.map((card) => [card.id, describeCard(card, lookup)]));
  expect(descriptions).toMatchSnapshot();
});
