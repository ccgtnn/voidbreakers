import { describe, expect, test } from 'vitest';
import { cards, createCatalog, warriorCards } from '../../src/content/index';
import { describeCard } from '../../src/effects/index';

const expectedIds = Array.from({ length: 15 }, (_, index) => `warrior-${String(index + 1).padStart(2, '0')}`);

describe('warrior content', () => {
  test('contains 15 uniquely identified cards in artwork order', () => {
    expect(warriorCards).toHaveLength(15);
    expect(warriorCards.map((card) => card.id)).toEqual(expectedIds);
    expect(new Set(warriorCards.map((card) => card.id)).size).toBe(15);
  });

  test('has stats appropriate to each card type', () => {
    for (const card of warriorCards) {
      if (card.type === 'minion') {
        expect(card.attack).toEqual(expect.any(Number));
        expect(card.health).toEqual(expect.any(Number));
        expect(card.durability).toBeUndefined();
      } else if (card.type === 'weapon') {
        expect(card.attack).toEqual(expect.any(Number));
        expect(card.durability).toEqual(expect.any(Number));
        expect(card.health).toBeUndefined();
      } else {
        expect(card.type).toBe('spell');
        expect(card.attack).toBeUndefined();
        expect(card.health).toBeUndefined();
        expect(card.durability).toBeUndefined();
      }
    }
  });

  test('describes every card without errors', () => {
    for (const card of warriorCards) {
      expect(() => describeCard(card)).not.toThrow();
    }
  });

  test('catalog contains every exported card', () => {
    const catalog = createCatalog();
    expect(cards).toEqual(warriorCards);
    expect(catalog.size).toBe(15);
    for (const card of cards) expect(catalog.get(card.id)).toBe(card);
  });

  test('card descriptions match the reviewed snapshot', () => {
    const descriptions = Object.fromEntries(warriorCards.map((card) => [card.id, describeCard(card)]));
    expect(descriptions).toMatchSnapshot();
  });
});
