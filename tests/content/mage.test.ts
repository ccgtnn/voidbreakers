import { describe, expect, test } from 'vitest';
import { cards, createCatalog, mageCards } from '../../src/content/index';
import { describeCard } from '../../src/effects/index';

const expectedIds = Array.from({ length: 16 }, (_, index) => `mage-${String(index + 1).padStart(2, '0')}`);

function collectReferencedCardIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(collectReferencedCardIds);
  if (!value || typeof value !== 'object') return [];
  const record = value as Record<string, unknown>;
  const reference = (record.type === 'summon' || record.type === 'createCard')
    && typeof record.cardId === 'string' ? [record.cardId] : [];
  return [...reference, ...Object.values(record).flatMap(collectReferencedCardIds)];
}

describe('mage content', () => {
  test('contains 16 uniquely identified cards in artwork order', () => {
    expect(mageCards).toHaveLength(16);
    expect(mageCards.map((card) => card.id)).toEqual(expectedIds);
    expect(new Set(mageCards.map((card) => card.id)).size).toBe(16);
  });

  test('has stats appropriate to each card type', () => {
    for (const card of mageCards) {
      if (card.type === 'minion') {
        expect(card.attack).toEqual(expect.any(Number));
        expect(card.health).toEqual(expect.any(Number));
        expect(card.durability).toBeUndefined();
      } else {
        expect(card.type).toBe('spell');
        expect(card.attack).toBeUndefined();
        expect(card.health).toBeUndefined();
        expect(card.durability).toBeUndefined();
      }
    }
  });

  test('describes every card without errors', () => {
    for (const card of mageCards) {
      expect(() => describeCard(card)).not.toThrow();
    }
  });

  test('catalog contains every exported mage card', () => {
    const catalog = createCatalog();
    for (const card of mageCards) expect(catalog.get(card.id)).toBe(card);
  });

  test('summon and createCard references exist in the catalog', () => {
    const catalog = createCatalog();
    const referencedIds = cards.flatMap((card) => collectReferencedCardIds(card.abilities));
    expect(referencedIds).toContain('mage-04');
    for (const cardId of referencedIds) expect(catalog.has(cardId)).toBe(true);
  });

  test('card descriptions match the reviewed snapshot', () => {
    const catalog = createCatalog();
    const descriptions = Object.fromEntries(mageCards.map((card) => [card.id, describeCard(card, catalog.get.bind(catalog))]));
    expect(descriptions).toMatchSnapshot();
  });
});
