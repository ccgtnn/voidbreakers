import { describe, expect, test } from 'vitest';
import { cards, createCatalog, hunterCards, mageCards, neutralCards, paladinCards, powerCards, priestCards, warriorCards } from '../../src/content/index';
import { describeCard, validateCard } from '../../src/effects/index';

const expectedIds = Array.from({ length: 18 }, (_, index) => `neutral-${String(index + 1).padStart(2, '0')}`);
const numberedCards = neutralCards.filter((card) => /^neutral-\d{2}$/.test(card.id));

function collectReferencedCardIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(collectReferencedCardIds);
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  const reference = (record.type === 'summon' || record.type === 'createCard')
    && typeof record.cardId === 'string' ? [record.cardId] : [];
  return [...reference, ...Object.values(record).flatMap(collectReferencedCardIds)];
}

describe('neutral content', () => {
  test('contains 19 uniquely identified cards with numbered cards in artwork order', () => {
    expect(neutralCards).toHaveLength(19);
    expect(numberedCards.map((card) => card.id)).toEqual(expectedIds);
    expect(new Set(neutralCards.map((card) => card.id)).size).toBe(19);
  });

  test('has stats appropriate to each card type', () => {
    for (const card of numberedCards) {
      expect(card.type).toBe('minion');
      expect(card.attack).toEqual(expect.any(Number));
      expect(card.health).toEqual(expect.any(Number));
      expect(card.durability).toBeUndefined();
    }
  });

  test('uses the neutral class and marks only the three tokens', () => {
    for (const card of neutralCards) {
      expect(card.class).toBe('neutral');
      expect(card.faction).toBeUndefined();
    }
    expect(neutralCards.filter((card) => card.token).map((card) => card.id))
      .toEqual(['neutral-09', 'neutral-17', 'coin']);
  });

  test('describes every card without errors', () => {
    for (const card of neutralCards) {
      expect(() => describeCard(card)).not.toThrow();
    }
  });

  test('catalog contains all 101 cards with globally unique ids', () => {
    const catalog = createCatalog();
    expect(cards).toEqual([...warriorCards, ...mageCards, ...neutralCards, ...powerCards, ...paladinCards, ...hunterCards, ...priestCards]);
    expect(cards).toHaveLength(101);
    expect(new Set(cards.map((card) => card.id)).size).toBe(101);
    expect(catalog.size).toBe(101);
    for (const card of cards) expect(catalog.get(card.id)).toBe(card);
  });

  test('all cards pass validation and summon and createCard references exist in the catalog', () => {
    const catalog = createCatalog();
    const lookup = catalog.get.bind(catalog);
    for (const card of cards) expect(validateCard(card, lookup), card.id).toEqual([]);

    const referencedIds = cards.flatMap((card) => collectReferencedCardIds(card.abilities));
    expect(referencedIds).toEqual(expect.arrayContaining(['mage-04', 'neutral-09', 'neutral-17', 'paladin-15']));
    for (const cardId of referencedIds) expect(catalog.has(cardId)).toBe(true);
  });

  test('card descriptions match the reviewed snapshot', () => {
    const catalog = createCatalog();
    const descriptions = Object.fromEntries(neutralCards.map((card) => [card.id, describeCard(card, catalog.get.bind(catalog))]));
    expect(descriptions).toMatchSnapshot();
  });
});
