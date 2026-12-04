import { uniformSpeeds } from './speedFixture';
import { afterEach, expect, it, vi } from 'vitest';
import { createMatchState, dispatch, createEffectApi, type PlayerId, type MatchEvent } from '../../src/engine/index';
import { getDeck } from '../../src/content/index';
import { buildAnimationQueue, ANIMATION_MS } from '../../src/ui/game/animationQueue';
import { choiceEntrance, resultPresentation, isHumanTurnStart, canPresentTurnBanner } from '../../src/ui/game/structureSteps';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { structureHand, hideStructureHand } from '../../src/ui/game/structureHand';
import { catalog } from '../../src/ui/game/catalog';
import { heroes } from '../../src/ui/game/store';
import { ready, play } from './animationFixture';

afterEach(() => vi.useRealTimers());
function start(seed = 123) {
  return dispatch(createMatchState(), { type: 'startMatch', seed,
    decks: [getDeck('starter-virgil')!.cards, getDeck('starter-soladris')!.cards],
    heroPowers: [heroes[0]!.powerCardId, heroes[1]!.powerCardId] }, catalog);
}
it('deals the first mulligan to a central fan, with 100ms staggering instead of ordinary draws', () => {
  const result = start(), player = result.state.pendingChoices[0]!.player;
  const steps = buildAnimationQueue(result.events, false, { after: result.state, viewer: player });
  expect(steps.map(s => s.kind)).toEqual(['mulliganDeal']);
  expect(steps[0]!.structure?.cards).toEqual(result.state.players[player].hand);
  expect(steps[0]!.duration).toBe(300 + (result.state.players[player].hand.length - 1) * 100);
  expect(choiceEntrance(result.state, player)[0]!.kind).toBe('mulliganDeal');
});
it.each([false, true])('returns replacements to the deck, replaces in place and settles once; replace=%s', replace => {
  const before = start().state, player = before.pendingChoices[0]!.player, hand = before.players[player].hand;
  const ids = replace ? [hand[0]!.instanceId, hand[2]!.instanceId] : [];
  const result = dispatch(before, { type: 'mulligan', player, replace: ids }, catalog);
  const steps = buildAnimationQueue(result.events, false, { before, after: result.state, viewer: player });
  expect(steps.map(s => s.kind)).toEqual(replace ? ['mulliganReturn', 'mulliganReplace', 'mulliganSettle'] : ['mulliganSettle']);
  expect(steps.map(s => s.duration)).toEqual(replace ? [300, 300, 300] : [300]);
  expect(steps.at(-1)!.structure?.cards.map(c => c.instanceId).sort()).toEqual(result.state.players[player].hand.map(c => c.instanceId).sort());
  if (replace) {
    expect(steps[0]!.structure?.selected).toEqual([0, 2]);
    expect(steps[1]!.structure?.cards[1]).toEqual(hand[1]);
    expect(steps[1]!.structure?.cards[0]?.instanceId).not.toBe(hand[0]!.instanceId);
  }
  expect(before.players[player].hand).toEqual(hand);
});
it.each([false, true])('shows the second player coin after both mulligans, including bot=%s', bot => {
  const opening = start().state, first = opening.activePlayer, second = (1 - first) as PlayerId;
  const one = dispatch(opening, { type: 'mulligan', player: first, replace: [] }, catalog).state;
  const result = dispatch(one, { type: 'mulligan', player: second, replace: [] }, catalog);
  const steps = buildAnimationQueue(result.events, false, { before: one, after: result.state,
    viewer: bot ? first : second, bot: bot ? second : null });
  expect(steps.map(s => s.kind)).toEqual([...(bot ? [] : ['mulliganSettle']), 'coinToss', 'coinFly', 'draw']);
  const coin = steps.find(s => s.kind === 'coinToss')!;
  expect(coin).toMatchObject({ duration: 900, structure: { player: second, faceUp: true } });
  expect(coin.structure?.cards[0]?.cardId).toBe('coin');
  expect(steps.find(s => s.kind === 'coinFly')!.duration).toBe(300);
  expect(hideStructureHand(one, second, [])).toBe(true);
  const settled = steps.filter(s => s.kind === 'mulliganSettle');
  expect(hideStructureHand(one, second, settled)).toBe(bot);
  expect(structureHand(one, result.state, second, settled)).toEqual(one.players[second].hand);
  const landed = structureHand(one, result.state, second, steps.filter(s => s.kind !== 'draw'));
  expect(landed).toEqual(result.state.players[second].hand);
  expect(landed.at(-1)!.cardId).toBe('coin');
  expect(one.players[second].hand.some(c => c.cardId === 'coin')).toBe(false);
  const playback = createAnimationPlayback(one);
  vi.useFakeTimers();
  playback.start(one, result.state, result.events, false, { viewer: first });
  vi.advanceTimersByTime(300 + 900 + 300 - 1);
  expect(playback.shown.value.turn).toBe(0);
  expect(playback.busy.value).toBe(true);
  expect(isHumanTurnStart(playback.shown.value, one, null)).toBe(false);
  expect(canPresentTurnBanner(true, false, playback.busy.value)).toBe(false);
  vi.runAllTimers();
  expect(playback.shown.value.turn).toBe(1);
  expect(playback.shown.value.pendingChoices).toEqual([]);
  expect(isHumanTurnStart(playback.shown.value, one, null)).toBe(true);
  expect(canPresentTurnBanner(true, true, playback.busy.value)).toBe(false);
  expect(canPresentTurnBanner(true, false, playback.busy.value)).toBe(true);
  expect(isHumanTurnStart(playback.shown.value, one, first)).toBe(false);
});
it('enters a manual discover, flies the selection and fades the others without ordinary draw flights', () => {
  const before = ready();
  const offered: MatchEvent[] = [];
  const api = createEffectApi(before, catalog, offered);
  api.discover!(0, { class: 'warrior' }, [], { api, player: 0, sourceType: 'spell', source: { kind: 'hero', player: 0 } });
  const result = { state: before };
  const pending = result.state.pendingChoices[0];
  expect(pending?.kind).toBe('discover');
  expect(buildAnimationQueue(offered, false, { after: before, viewer: 0 }).at(-1)?.kind).toBe('discoverEnter');
  expect(buildAnimationQueue(offered, false, { after: before, viewer: 1, bot: 0 })).toEqual([]);
  const entrance = choiceEntrance(result.state, 0);
  expect(entrance[0]).toMatchObject({ kind: 'discoverEnter', duration: 250 });
  const chosen = dispatch(result.state, { type: 'choose', player: 0, index: 1 }, catalog);
  const steps = buildAnimationQueue(chosen.events, false, { before: result.state, after: chosen.state, viewer: 0 });
  expect(steps.map(s => s.kind)).toEqual(['discoverPick']);
  expect(steps[0]).toMatchObject({ duration: 300, structure: { selected: [1], choice: 'discover', faceUp: true } });
  expect(ANIMATION_MS.discoverDismiss).toBe(150);
  expect(structureHand(result.state, chosen.state, 0, steps)).toEqual(chosen.state.players[0].hand);
});
it('shows an off-turn auto discover as hero flash then hand flight, with no choice window', () => {
  const state = ready(), events: MatchEvent[] = [];
  const api = createEffectApi(state, catalog, events);
  api.discover!(1, { class: 'warrior' }, [], { api, player: 1, sourceType: 'spell', source: { kind: 'hero', player: 1 } });
  expect(events).toContainEqual(expect.objectContaining({ type: 'discoverChosen', auto: true }));
  const steps = buildAnimationQueue(events, false, { before: ready(), after: state, viewer: 0 });
  expect(steps.map(s => s.kind)).toEqual(['discoverAuto', 'discoverFly']);
  expect(steps.map(s => s.duration)).toEqual([250, 300]);
  expect(steps.every(s => !s.structure?.choice)).toBe(true);
});
it('plays lethal impact, cracks, shards, result, then buttons; reduced motion scales the whole sequence', () => {
  const before = ready(); before.players[1].hero.damage = 29;
  const result = play(before, 'mage-06', { target: { kind: 'hero', player: 1 } });
  const steps = buildAnimationQueue(result.events, false, { before, after: result.state });
  expect(steps.slice(-4).map(s => [s.kind, s.duration])).toEqual([
    ['heroCrack', 400], ['heroShatter', 800], ['resultBanner', 800], ['resultButtons', 250],
  ]);
  const reduced = buildAnimationQueue(result.events, true, { before, after: result.state });
  expect(reduced.map(s => s.duration)).toEqual(steps.map(s => s.duration * .2));
  vi.useFakeTimers();
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, result.state, result.events);
  vi.advanceTimersByTime(350 + 500);
  expect(playback.step.value?.kind).toBe('heroCrack');
  vi.advanceTimersByTime(1200);
  expect(playback.step.value?.kind).toBe('resultBanner');
  expect(playback.shown.value.winner).toBeNull();
  vi.advanceTimersByTime(800);
  expect(playback.step.value?.kind).toBe('resultButtons');
  vi.advanceTimersByTime(250);
  expect(playback.shown.value.winner).toBe(0);
});
it('labels wins, losses, hot-seat wins and draws from the viewing player', () => {
  expect(resultPresentation(0, 0, false, ['A', 'B'])).toEqual({ title: 'Победа', style: 'victory' });
  expect(resultPresentation(0, 1, false, ['A', 'B'])).toEqual({ title: 'Поражение', style: 'defeat' });
  expect(resultPresentation(1, 0, true, ['A', 'B'])).toEqual({ title: 'Победа: B', style: 'victory' });
  expect(resultPresentation('draw', 1, false, ['A', 'B'])).toEqual({ title: 'Ничья', style: 'draw' });
});
