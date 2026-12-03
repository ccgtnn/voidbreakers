import { describe, expect, test } from 'vitest';
import { createCatalog, getDeck, getHero, starterDecks } from '../../src/content/index';
import { BALANCE } from '../../src/shared/index';

describe('starter decks', () => {
  test('getDeck finds a starter deck by id and rejects an unknown id', () => {
    expect(getDeck('starter-virgil')).toBe(starterDecks[0]);
    expect(getDeck('starter-soladris')).toBe(starterDecks[1]);
    expect(getDeck('starter-kael')).toBe(starterDecks[2]);
    expect(getDeck('unknown')).toBeUndefined();
  });

  describe.each(starterDecks)('$name ($id)', (deck) => {
    const catalog = createCatalog();

    test('contains exactly the configured deck size', () => {
      expect(deck.cards).toHaveLength(BALANCE.deckSize);
    });

    test('respects regular and legendary copy limits', () => {
      const counts = new Map<string, number>();
      for (const id of deck.cards) counts.set(id, (counts.get(id) ?? 0) + 1);

      for (const [id, count] of counts) {
        expect(count, id).toBeLessThanOrEqual(BALANCE.maxCopies);
        if (catalog.get(id)?.rarity === 'legendary') {
          expect(count, id).toBeLessThanOrEqual(BALANCE.maxLegendaryCopies);
        }
      }
    });

    test('contains only cards from the catalog', () => {
      for (const id of deck.cards) expect(catalog.has(id), id).toBe(true);
    });

    test('contains neither tokens nor coin', () => {
      for (const id of deck.cards) {
        expect(id).not.toBe('coin');
        expect(catalog.get(id)?.token, id).not.toBe(true);
      }
    });

    test('contains only hero-class and neutral cards', () => {
      const hero = getHero(deck.hero);
      expect(hero).toBeDefined();
      const allowedClasses = [hero!.class, 'neutral'];
      for (const id of deck.cards) {
        expect(allowedClasses, id).toContain(catalog.get(id)?.class);
      }
    });
  });
});
