import { uniformSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEffectApi, type MatchEvent, type PlayerId } from '../../src/engine/index';
import { ANIMATION_MS, animationTarget, buildAnimationQueue, characterKey } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { projectBoardTokens } from '../../src/ui/game/boardTokens';
import { boardMinion } from '../../src/ui/game/selectors';
import { catalog } from '../../src/ui/game/catalog';
import { ready, run, summon } from './animationFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
function fixture(player: PlayerId = 1, chain = false) {
  const before = ready();
  summon(before, player);
  const old = summon(before, player, 'neutral-18');
  summon(before, player);
  const after = structuredClone(before), events: MatchEvent[] = [];
  const api = createEffectApi(after, catalog, events);
  api.transform(old, 'neutral-01');
  const first = events.find(e => e.type === 'minionTransformed')!;
  if (first.type !== 'minionTransformed') throw new Error('Missing transform');
  if (chain) api.transform(first.target, 'neutral-09');
  const target = { ...old, instanceId: after.players[player].board[1]!.instanceId };
  api.damage({ kind: 'hero', player: (1 - player) as PlayerId }, target, 1);
  return { before, after, events, old, target, first };
}
it.each([0, 1] as const)('maps the old slot to the new character on side %i, without death/summon', player => {
  const { before, after, events, old, target, first } = fixture(player);
  const immutable = structuredClone(before), queue = buildAnimationQueue(events);
  expect(first).toMatchObject({ fromInstanceId: old.instanceId, fromCardId: 'neutral-18', toCardId: 'neutral-01', target });
  expect(queue.map(s => s.kind)).toEqual(['transform', 'impact']);
  expect(queue[0]!.duration).toBe(ANIMATION_MS.transform);
  expect(characterKey(animationTarget(queue[0]!.items[0]!))).toBe(`minion-${player}-${target.instanceId}`);
  const rows = projectBoardTokens(before.players[player].board.map(m => boardMinion(m, [])), player, after, [], queue[0]!.items);
  expect(rows.map(r => r.entry.instanceId)).toEqual(before.players[player].board.map((m, i) => i === 1 ? target.instanceId : m.instanceId));
  expect(rows[1]).toMatchObject({ position: 1, dying: false, entry: { card: { id: 'neutral-01' }, damaged: false } });
  expect(before).toEqual(immutable);
});
it('plays repeated transforms, then impact, retaining intermediate identities absent from after', () => {
  const { before, after, events, first, target } = fixture(1, true);
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, after, events);
  const rows = () => projectBoardTokens(playback.shown.value.players[1].board.map(m => boardMinion(m, [])),
    1, after, playback.completed.value, playback.step.value?.items ?? []);
  expect(rows()[1]!.entry.instanceId).toBe(first.target.instanceId);
  expect(rows()[1]!.entry.card.id).toBe('neutral-01');
  vi.advanceTimersByTime(ANIMATION_MS.transform);
  expect(playback.step.value?.kind).toBe('transform');
  expect(rows()[1]!.entry.instanceId).toBe(target.instanceId);
  vi.advanceTimersByTime(ANIMATION_MS.transform);
  expect(playback.step.value?.kind).toBe('impact');
  expect(animationTarget(playback.step.value!.items[0]!)).toEqual(target);
  expect(playback.shown.value).toBe(before);
  vi.advanceTimersByTime(ANIMATION_MS.impact);
  expect(playback.shown.value).toBe(after);
  expect(playback.busy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
it.each([0, ANIMATION_MS.transform])('skip at %i ms commits after and clears every timer', elapsed => {
  const { before, after, events } = fixture();
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, after, events);
  vi.advanceTimersByTime(elapsed);
  playback.skip();
  expect(playback.shown.value).toBe(after);
  expect(playback.busy.value).toBe(false);
  expect(playback.completed.value).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
  vi.runAllTimers();
  expect(playback.shown.value).toBe(after);
});
it('finishes with reduced motion and without a mounted animation renderer', () => {
  const { before, after, events } = fixture();
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, after, events, true);
  expect(playback.step.value?.duration).toBe(60);
  vi.advanceTimersByTime((ANIMATION_MS.transform + ANIMATION_MS.impact) * .2);
  expect(playback.busy.value).toBe(false);
  expect(playback.shown.value).toBe(after);
  expect(vi.getTimerCount()).toBe(0);
});
it('keeps the transformed token for a later death and removes it only after death completes', () => {
  const { before, after: transformed, events, target } = fixture();
  createEffectApi(transformed, catalog, events).destroy(target);
  const result = run(transformed, { type: 'endTurn', player: 0 });
  const after = result.state;
  events.push(...result.events);
  const queue = buildAnimationQueue(events), completed = queue.slice(0, 2).flatMap(s => s.items);
  expect(queue.map(s => s.kind)).toEqual(['transform', 'impact', 'death', 'move']);
  const tokens = before.players[1].board.map(m => boardMinion(m, []));
  const dying = projectBoardTokens(tokens, 1, after, completed, queue[2]!.items);
  expect(dying[1]).toMatchObject({ dying: true, entry: { instanceId: target.instanceId } });
  expect(projectBoardTokens(tokens, 1, after, [...completed, ...queue[2]!.items], [])).toHaveLength(2);
});
