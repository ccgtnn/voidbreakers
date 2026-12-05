import { expect, test } from 'vitest';
import { createCatalog, getDeck, getHero, hunterCards } from '../../src/content/index';
import { describeCard, validateCard } from '../../src/effects/index';

test('hunter cards include secrets, identify beasts and keep tokens out of the deck', () => {
  const specialRarities = new Map([
    ['hunter-08', 'rare'],
    ['hunter-13', 'rare'],
    ['hunter-14', 'legendary'],
  ]);
  expect(hunterCards.map(card => card.id)).toEqual(
    Array.from({ length: 16 }, (_, i) => `hunter-${String(i + 1).padStart(2, '0')}`));
  expect(hunterCards.filter(card => card.token).map(card => card.id)).toEqual(['hunter-15', 'hunter-16']);
  for (const card of hunterCards) {
    expect(card.class).toBe('hunter');
    expect(card.faction).toBe('flawless');
    expect(card.rarity, card.id).toBe(specialRarities.get(card.id) ?? 'common');
    expect(card.tribes ?? []).toEqual(card.type === 'minion' && card.id !== 'hunter-10' ? ['beast'] : []);
  }
  expect(getHero('irga')).toEqual({ id: 'irga', name: 'Ирга Хартра', class: 'hunter', faction: 'flawless',
    powerCardId: 'power-irga', art: 'irga' });
  expect(getDeck('starter-irga')!.cards.filter(id => id.startsWith('hunter-'))).toHaveLength(25);
  expect(getDeck('starter-irga')!.cards.filter(id => id.startsWith('neutral-'))).toEqual([
    'neutral-02',
    'neutral-14', 'neutral-14', 'neutral-04', 'neutral-04',
  ]);
});

test('approved Irga deck changes exactly four slots and keeps all other copies', () => {
  const expected = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13].flatMap(n =>
    Array(2).fill(`hunter-${String(n).padStart(2, '0')}`));
  expected.push('hunter-14', 'neutral-02', 'neutral-14', 'neutral-14', 'neutral-04', 'neutral-04');
  expect(getDeck('starter-irga')!.cards).toHaveLength(30);
  expect([...getDeck('starter-irga')!.cards].sort()).toEqual(expected.sort());
});

test('hunter cards and power validate with catalog lookup and match reviewed descriptions', () => {
  const catalog = createCatalog();
  const lookup = catalog.get.bind(catalog);
  const cards = [...hunterCards, catalog.get('power-irga')!];
  for (const card of cards) expect(validateCard(card, lookup), card.id).toEqual([]);
  expect(Object.fromEntries(cards.map(card => [card.id, describeCard(card, lookup)]))).toMatchSnapshot();
});
