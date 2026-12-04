import { describe, expect, test } from 'vitest';
import { createCatalog, getHero, heroes, powerCards, starterDecks } from '../../src/content/index';
import { describeCard } from '../../src/effects/index';

describe('heroes and hero powers', () => {
  test('contains all five free token powers', () => {
    expect(powerCards.map((card) => card.id)).toEqual(['power-virgil', 'power-soladris', 'power-kael', 'power-irga', 'power-serafina']);
    for (const card of powerCards) {
      expect(card.type).toBe('heroPower');
      expect(card.cost).toBe(2);
      expect(card.rarity).toBe('free');
      expect(card.token).toBe(true);
    }
  });

  test('getHero finds each hero and rejects an unknown id', () => {
    for (const hero of heroes) expect(getHero(hero.id)).toBe(hero);
    expect(getHero('unknown')).toBeUndefined();
  });

  test.each(heroes)('$name has a same-class hero power in the catalog', (hero) => {
    const power = createCatalog().get(hero.powerCardId);
    expect(power).toBeDefined();
    expect(power?.type).toBe('heroPower');
    expect(power?.class).toBe(hero.class);
  });

  test.each(starterDecks)('$name references an existing hero', (deck) => {
    expect(getHero(deck.hero)).toBeDefined();
  });

  test('hero power descriptions match the reviewed snapshot', () => {
    const catalog = createCatalog();
    const descriptions = Object.fromEntries(powerCards.map((card) => [card.id, describeCard(card, catalog.get.bind(catalog))]));
    expect(descriptions).toMatchSnapshot();
  });
});
