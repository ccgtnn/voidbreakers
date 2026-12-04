import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { createCatalog, getDeck, getHero, priestCards } from '../../src/content/index';
import { describeCard, validateCard } from '../../src/effects/index';

test('priest includes all fifteen approved cards with existing artwork and rarities', () => {
  expect(priestCards.map(card => card.id)).toEqual(
    Array.from({ length: 15 }, (_, i) => `priest-${String(i + 1).padStart(2, '0')}`));
  for (const card of priestCards) {
    expect(card.class).toBe('priest');
    expect(card.faction).toBe('choir');
    expect(card.token).not.toBe(true);
    expect(card.rarity).toBe(['priest-14', 'priest-15'].includes(card.id) ? 'legendary'
      : ['priest-10', 'priest-13'].includes(card.id) ? 'rare' : 'common');
    expect(existsSync(`public/art/cards/priest/${card.id.slice(-2)}.webp`)).toBe(true);
  }
  expect(getHero('serafina')).toEqual({ id: 'serafina', name: 'Сестра Серафина Вейл',
    class: 'priest', faction: 'choir', powerCardId: 'power-serafina', art: 'serafina' });
  expect(existsSync('public/art/heroes/serafina.webp')).toBe(true);
  expect(existsSync('public/art/powers/power-serafina.webp')).toBe(true);
});

test('approved starter variant includes all class cards and exactly the ten selected neutrals', () => {
  const deck = getDeck('starter-serafina')!;
  expect(deck.hero).toBe('serafina');
  expect(deck.cards).toHaveLength(30);
  for (const card of priestCards) {
    expect(deck.cards.filter(id => id === card.id)).toHaveLength(
      ['priest-01', 'priest-02', 'priest-03', 'priest-05', 'priest-07'].includes(card.id) ? 2 : 1);
  }
  expect(deck.cards.filter(id => id.startsWith('neutral-'))).toEqual(
    ['05', '08', '10', '13', '15'].flatMap(n => [`neutral-${n}`, `neutral-${n}`]));
});

test('priest cards and power validate and match reviewed generated descriptions', () => {
  const catalog = createCatalog();
  const lookup = catalog.get.bind(catalog);
  const cards = [...priestCards, catalog.get('power-serafina')!];
  for (const card of cards) expect(validateCard(card, lookup), card.id).toEqual([]);
  expect(Object.fromEntries(cards.map(card => [card.id, describeCard(card, lookup)]))).toMatchSnapshot();
});
