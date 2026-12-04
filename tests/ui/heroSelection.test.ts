import { afterEach, expect, it, vi } from 'vitest';
import { getHero, heroes as contentHeroes, starterDecks } from '../../src/content/index';
import type { PlayerId } from '../../src/engine/index';
import { botPlayer, goToMenu, heroes, match, mode, newMatch, restartMatch, viewer } from '../../src/ui/game/store';

afterEach(goToMenu);

function expectSide(side: PlayerId, heroId: string) {
  const hero = getHero(heroId)!;
  const deck = starterDecks.find(entry => entry.hero === heroId)!;
  const player = match.value.players[side];
  expect(heroes[side]).toBe(hero);
  expect(player.heroPower?.cardId).toBe(hero.powerCardId);
  expect([...player.deck, ...player.hand].map(card => card.cardId).sort()).toEqual([...deck.cards].sort());
}

it('puts the chosen human and bot heroes, starter decks and powers on their own sides', () => {
  newMatch('bot', { player: 'kael', opponent: 'soladris' });

  expect(botPlayer.value).toBe(0);
  expect(viewer.value).toBe(1);
  expectSide(0, 'soladris');
  expectSide(1, 'kael');
});

it.each(['bot', 'hot-seat'] as const)('starts Serafina on both sides in %s with her complete starter deck', nextMode => {
  newMatch(nextMode, { player: 'serafina', opponent: 'serafina' });
  expectSide(0, 'serafina');
  expectSide(1, 'serafina');
  expect(match.value.pendingChoices.every(choice => choice.kind === 'mulligan')).toBe(true);
});

it('picks a random bot from the full roster, including the human hero', () => {
  const kaelIndex = contentHeroes.findIndex(hero => hero.id === 'kael');
  const random = vi.fn(() => (kaelIndex + 0.5) / contentHeroes.length);
  newMatch('bot', { player: 'kael', opponent: null }, random);

  expect(random).toHaveBeenCalledTimes(1);
  expectSide(0, 'kael');
  expectSide(1, 'kael');
});

it.each(['virgil', 'kael'])('assigns hot-seat picks in order with %s as player 2', opponent => {
  newMatch('hot-seat', { player: 'kael', opponent });

  expect(botPlayer.value).toBeNull();
  expectSide(0, 'kael');
  expectSide(1, opponent);
});

it('restarts in the same mode with the resolved random opponent and the same human hero', () => {
  const random = vi.fn(() => 0);
  newMatch('bot', { player: 'kael', opponent: null }, random);
  const before = match.value;
  const opponentId = heroes[0].id;
  restartMatch();

  expect(match.value).not.toBe(before);
  expect(mode.value).toBe('bot');
  expect(random).toHaveBeenCalledTimes(1);
  expectSide(0, opponentId);
  expectSide(1, 'kael');
});

it.each(['hot-seat', 'bot'] as const)('restores the legacy lineup when %s starts without picks', nextMode => {
  newMatch(nextMode, { player: 'kael', opponent: 'kael' });
  newMatch(nextMode);

  expectSide(0, 'virgil');
  expectSide(1, 'soladris');
});
