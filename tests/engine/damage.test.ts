import { catalog } from './catalog';
import { expect, test } from 'vitest';
import { createMatchState, dispatch, getHeroHealth } from '../../src/engine/index';
import type { MatchEvent } from '../../src/engine/index';
import { damageHero } from '../../src/engine/damage';

test('hero damage consumes armor, then health, and emits damage before match end', () => {
  const deck = Array.from({ length: 30 }, (_, index) => `card-${index}`);
  const { state } = dispatch(createMatchState(), { type: 'startMatch', seed: 42, decks: [deck, deck] }, catalog);
  const hero = state.players[0].hero;
  hero.armor = 5;
  hero.damage = 27;
  const events: MatchEvent[] = [];

  damageHero(state, 0, 2, events);
  expect(hero.armor).toBe(3);
  expect(hero.damage).toBe(27);
  expect(state.winner).toBeNull();

  damageHero(state, 0, 4, events);
  expect(hero.armor).toBe(0);
  expect(hero.damage).toBe(28);
  expect(getHeroHealth(hero)).toBe(2);
  expect(state.winner).toBeNull();

  damageHero(state, 0, 2, events);
  expect(hero.damage).toBe(30);
  expect(getHeroHealth(hero)).toBe(0);
  expect(state.winner).toBe(1);
  expect(events).toEqual([
    { type: 'heroDamaged', player: 0, amount: 2, armorAbsorbed: 2, healthDamage: 0 },
    { type: 'heroDamaged', player: 0, amount: 4, armorAbsorbed: 3, healthDamage: 1 },
    { type: 'heroDamaged', player: 0, amount: 2, armorAbsorbed: 0, healthDamage: 2 },
    { type: 'matchEnded', winner: 1 },
  ]);
});
