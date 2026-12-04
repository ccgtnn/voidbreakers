import { afterEach, expect, it, vi } from 'vitest';
import { createSSRApp, defineComponent, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createCardInstance } from '../../src/engine/index';
import HandRow from '../../src/ui/components/HandRow.vue';
import { provideControls } from '../../src/ui/game/controls';
import { handCard } from '../../src/ui/game/selectors';
import { act, goToMenu, lastEvents, match, newMatch, shown, skipAnimations, viewer } from '../../src/ui/game/store';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { playedHandIds } from '../../src/ui/game/handPresentation';
import { play, ready } from './animationFixture';

const cards = [
  { id: 'mage-06', kinds: ['projectile', 'impact', 'freeze'] },
  { id: 'neutral-01', kinds: ['summon'] },
  { id: 'warrior-07', kinds: [] },
  { id: 'warrior-08', kinds: ['armor'] },
];
afterEach(() => { goToMenu(); vi.useRealTimers(); });
it.each(cards)('human $id skips reveal in bot mode and hot-seat for either side', ({ id, kinds }) => {
  for (const player of [0, 1] as const) for (const reduced of [false, true]) {
    const before = ready(); before.activePlayer = player;
    const result = play(before, id, id === 'mage-06' ? { target: { kind: 'hero', player: (1 - player) as 0 | 1 } } : {});
    const immutableEvents = structuredClone(result.events);
    const card = before.players[player].hand[0]!;
    const origin = { instanceId: card.instanceId, x: 620, y: 570 };
    const contexts = [
      { viewer: player, bot: (1 - player) as 0 | 1 },
      { viewer: player, bot: null },
      { viewer: (1 - player) as 0 | 1 },
      {},
    ];
    for (const context of contexts) {
      const queue = buildAnimationQueue(result.events, reduced, { ...context, origin });
      expect(queue.map(step => step.kind)).toEqual(kinds);
      expect(playedHandIds(player, queue.flatMap(step => step.items), result.events)).toEqual(new Set([card.instanceId]));
      expect(playedHandIds((1 - player) as 0 | 1, [], result.events)).toEqual(new Set());
      if (id === 'neutral-01') {
        expect(queue[0]).toMatchObject({ duration: reduced ? 90 : 450,
          items: [{ kind: 'summon', played: true, origin, entrance: 'default' }] });
      }
    }
    const botQueue = buildAnimationQueue(result.events, reduced, { viewer: (1 - player) as 0 | 1, bot: player, origin });
    expect(botQueue[0]).toMatchObject({ kind: 'castShow', duration: reduced ? 1064 : 1320 });
    expect(botQueue.slice(1)).toEqual(buildAnimationQueue(result.events, reduced, { viewer: player, origin }));
    expect(result.events).toEqual(immutableEvents);
  }
});

it('keeps consecutive human spells in separate phases and commits the final state without a reveal delay', () => {
  vi.useFakeTimers();
  const before = ready(), first = play(before, 'warrior-08'), second = play(first.state, 'warrior-08');
  const events = [...first.events, ...second.events];
  const queue = buildAnimationQueue(events);
  expect(queue.map(step => [step.kind, step.duration])).toEqual([['armor', 250], ['armor', 250]]);
  const playback = createAnimationPlayback(before, () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
  playback.start(before, second.state, events);
  vi.advanceTimersByTime(249);
  expect(playback.completed.value).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(playback.completed.value).toHaveLength(1);
  expect(playback.step.value?.items[0]?.event).toEqual(queue[1]?.items[0]?.event);
  vi.advanceTimersByTime(249);
  expect(playback.busy.value).toBe(true);
  vi.advanceTimersByTime(1);
  expect(playback.busy.value).toBe(false);
  expect(playback.shown.value).toBe(second.state);
  expect(vi.getTimerCount()).toBe(0);
});

it('human weapons finish immediately when their events have no visual phase', () => {
  vi.useFakeTimers();
  const before = ready(), result = play(before, 'warrior-07');
  const playback = createAnimationPlayback(before);
  playback.start(before, result.state, result.events, false, { viewer: 0, bot: 1 });
  expect(playback.busy.value).toBe(false);
  expect(playback.shown.value).toBe(result.state);
  expect(vi.getTimerCount()).toBe(0);
});

it('removes a human spell from the rendered hand while its armor effect runs', async () => {
  vi.useFakeTimers();
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  const player = viewer.value, owner = match.value.players[player];
  owner.manaCrystals = 10; owner.manaSpent = 0;
  const card = createCardInstance(match.value.nextInstanceId++, 'warrior-08');
  owner.hand.push(card);
  const before = shown.value;
  expect(act({ type: 'playCard', player, instanceId: card.instanceId })).toBe(true);
  expect(shown.value).toBe(before);
  expect(lastEvents.value.some(e => e.type === 'cardPlayed')).toBe(true);
  const html = await renderToString(createSSRApp(defineComponent({ setup() {
    provideControls(ref(false));
    return () => h(HandRow, { side: 'player', playerId: player,
      cards: match.value.players[player].hand.map(c => handCard(c, [])), count: match.value.players[player].hand.length });
  } })));
  expect(html).not.toContain(`data-hand-card="${card.instanceId}"`);
  expect(html).toContain(`data-hand-card="${owner.hand[0]!.instanceId}"`);
  skipAnimations();
  expect(shown.value).toBe(match.value);
  expect(vi.getTimerCount()).toBe(0);
});
