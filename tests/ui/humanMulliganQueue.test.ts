import { afterEach, expect, it, vi } from 'vitest';
import { getDeck } from '../../src/content/index';
import { createMatchState, dispatch, type PlayerId } from '../../src/engine/index';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { canPresentTurnBanner, isHumanTurnStart } from '../../src/ui/game/structureSteps';
import { catalog } from '../../src/ui/game/catalog';

function start(seed = 123) {
  return dispatch(createMatchState(), { type: 'startMatch', seed,
    decks: [getDeck('starter-virgil')!.cards, getDeck('starter-soladris')!.cards] }, catalog);
}
afterEach(() => vi.useRealTimers());
it.each([0, 1] as const)('opening fan contains only the human when bot is side %i', bot => {
  const opening = start(), human = (1 - bot) as PlayerId;
  const queue = buildAnimationQueue(opening.events, false, { after: opening.state, bot, viewer: human });
  expect(queue).toHaveLength(1);
  expect(queue[0]).toMatchObject({ kind: 'mulliganDeal', structure: { player: human, faceUp: true } });
  expect(queue[0]!.structure!.cards).toEqual(opening.state.players[human].hand);
  expect(queue.flatMap(s => s.items)).toEqual([]);
});

const cases = [false, true].flatMap(botFirst => [0, 1, 3].flatMap(replace =>
  [false, true].map(reduced => ({ botFirst, replace, reduced }))));
it.each(cases)('botFirst=$botFirst replacements=$replace reduced=$reduced preserves engine and final opening', ({ botFirst, replace, reduced }) => {
  vi.useFakeTimers();
  const opening = start().state, first = opening.pendingChoices[0]!.player;
  const bot = (botFirst ? first : 1 - first) as PlayerId, human = (1 - bot) as PlayerId;
  const context = { bot, viewer: human };
  let before = opening;
  for (const player of [first, (1 - first) as PlayerId]) {
    const original = structuredClone(before);
    const ids = before.players[player].hand.slice(0, replace).map(c => c.instanceId);
    const action = { type: 'mulligan' as const, player, replace: ids };
    const expected = dispatch(before, action, catalog);
    expect(expected.error).toBeUndefined();
    const events = structuredClone(expected.events);
    const queue = buildAnimationQueue(expected.events, reduced, { ...context, before, after: expected.state });
    expect(before).toEqual(original);
    expect(expected.events).toEqual(events);
    expect(expected.events).toContainEqual({ type: 'mulliganDone', player, replace: ids });
    expect(ids.every(id => !expected.state.players[player].hand.some(c => c.instanceId === id))).toBe(true);
    const mulligan = queue.filter(s => s.kind.startsWith('mulligan'));
    expect(mulligan.map(s => s.kind)).toEqual(player === bot ? [] : replace
      ? ['mulliganReturn', 'mulliganReplace', 'mulliganSettle'] : ['mulliganSettle']);
    expect(mulligan.every(s => s.structure?.player === human && s.structure.faceUp)).toBe(true);
    const replacementIds = expected.events.flatMap(e => e.type === 'cardDrawn' && ids.length && e.player === player
      ? [e.card.instanceId] : []).slice(0, ids.length);
    expect(queue.flatMap(s => s.items).filter(i => i.kind === 'draw' && replacementIds.includes(i.event.card.instanceId))).toEqual([]);
    const playback = createAnimationPlayback(before, () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
    playback.startSteps(before, expected.state, queue);
    if (player !== first) {
      expect(queue.filter(s => s.kind === 'coinToss' || s.kind === 'coinFly').map(s => s.kind)).toEqual(['coinToss', 'coinFly']);
      expect(queue.find(s => s.kind === 'coinFly')?.structure).toMatchObject({ player: (1 - opening.activePlayer), faceUp: true });
      expect(queue.at(-1)?.kind).toBe('draw');
      expect(canPresentTurnBanner(true, false, playback.busy.value)).toBe(false);
    }
    vi.runAllTimers();
    expect(playback.shown.value).toBe(expected.state);
    expect(playback.busy.value).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    before = expected.state;
  }
  expect(before.pendingChoices).toEqual([]);
  expect(before.turn).toBe(1);
  expect(before.players[(1 - before.activePlayer) as PlayerId].hand.filter(c => c.cardId === 'coin')).toHaveLength(1);
  expect(isHumanTurnStart(before, opening, bot)).toBe(before.activePlayer === human);
  expect(canPresentTurnBanner(true, false, false)).toBe(true);
});
