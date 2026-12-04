import { describe, expect, it } from 'vitest';
import { getHero, heroes, powerCards } from '../../src/content/index';
import { artUrl, classColor, statColor } from '../../src/ui/cards/presentation';

const base = import.meta.env.BASE_URL;
describe('art URLs respect the deployment base', () => {
  it.each(['warrior-01', 'mage-06', 'neutral-18', 'paladin-02', 'rogue-t01'])('maps card %s', (id) => {
    const [faction, number] = id.split('-');
    expect(artUrl(id)).toBe(`${base}art/cards/${faction}/${number}.webp`);
  });
  it('maps coin to its public art path', () => {
    expect(artUrl('coin')).toBe(`${base}art/coin/coin.webp`);
  });
  it.each(heroes)('maps hero $id to its public art path', ({ id, art }) => {
    expect(artUrl(id)).toBe(`${base}art/heroes/${art}.webp`);
  });
  it.each(['power-virgil', 'power-soladris', 'power-unknown', 'power-future-hero'])('maps hero power %s', (id) => {
    expect(artUrl(id)).toBe(`${base}art/powers/${id}.webp`);
  });
  it.each(['unknown', 'power-', 'power-../virgil', 'power-virgil/extra', 'coin-extra', 'Coin', 'coin/extra', '', 'warrior-1', '../mage-06', 'mage-06/extra'])('%s uses a fallback', (id) => {
    expect(artUrl(id)).toBeUndefined();
  });
});

describe('stat colors compare displayed values with the base', () => {
  it.each([
    [5, 4, 'increased'], [3, 4, 'decreased'], [4, 4, 'base'],
    [0, 0, 'base'], [0, 1, 'decreased'], [1, 0, 'increased'],
  ] as const)('%i compared with %i is %s', (value, baseValue, color) => {
    expect(statColor(value, baseValue)).toBe(color);
  });
});

it.each([
  ['warrior', 'protectorate'], ['paladin', 'protectorate'],
  ['mage', 'choir'], ['priest', 'choir'],
  ['hunter', 'flawless'], ['engineer', 'flawless'],
  ['rogue', 'free-captains'], ['demonhunter', 'free-captains'],
  ['shaman', 'overgrowth'], ['druid', 'overgrowth'],
  ['warlock', 'void'], ['deathknight', 'void'],
  ['neutral', 'protectorate'],
])('uses the %s color with faction %s', (cardClass, faction) => {
  expect(classColor({ class: cardClass, faction })).toBe(cardClass);
});

it.each([
  ['protectorate', 'warrior'], ['choir', 'mage'], ['flawless', 'hunter'],
  ['free-captains', 'rogue'], ['overgrowth', 'shaman'], ['void', 'warlock'],
  ['unknown', 'neutral'],
])('uses %s as the fallback faction for an unknown class', (faction, color) => {
  expect(classColor({ class: 'unknown', faction })).toBe(color);
});

it('uses the neutral color for an unknown class without a faction', () => {
  expect(classColor({ class: 'unknown' })).toBe('neutral');
});

it('uses the paladin color for Kael and his hero power', () => {
  const kael = getHero('kael')!;
  expect(classColor(kael)).toBe('paladin');
  expect(classColor(powerCards.find(card => card.id === kael.powerCardId)!)).toBe('paladin');
});
