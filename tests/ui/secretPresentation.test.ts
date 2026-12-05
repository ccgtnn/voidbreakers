import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, shallowRef } from 'vue';
import { getStat, type MatchEvent, type PlayerId } from '../../src/engine/index';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { secretTokens } from '../../src/ui/game/secretPresentation';
import { buildHistory } from '../../src/ui/game/history';
import { useHistory } from '../../src/ui/game/useHistory';
import { eventLabel } from '../../src/ui/game/log';
import { catalog } from '../../src/ui/game/catalog';
import { heroes } from '../../src/ui/game/store';
import { play, ready, run, summon } from './animationFixture';
import { uniformSpeeds } from './speedFixture';
import type { CardDef } from '../../src/effects/index';

const testCatalog = catalog as Map<string, CardDef>;
beforeEach(() => vi.useFakeTimers());
afterEach(() => { testCatalog.delete('test-secret'); vi.useRealTimers(); });
function fixture(player: PlayerId) {
  const before = ready(); before.activePlayer = player;
  const enemy = (1 - player) as PlayerId;
  const attacker = summon(before, enemy, 'hunter-14');
  const friendly = summon(before, player, 'hunter-14');
  let armed = play(before, 'hunter-08').state;
  armed = play(armed, 'hunter-05').state;
  const end = run(armed, { type: 'endTurn', player });
  const attack = run(end.state, { type: 'attack', player: enemy, attacker,
    defender: { kind: 'hero', player } });
  return { before, armed, end, attack, enemy, friendly };
}
it.each([0, 1] as const)('player %i: real mine, carbine and reveal precede every damage phase', player => {
  const f = fixture(player), context = { before: f.end.state, after: f.attack.state, viewer: f.enemy, bot: player };
  const queue = buildAnimationQueue(f.attack.events, false, context);
  const reveal = queue.findIndex(s => s.items.some(i => i.event.type === 'secretRevealed'));
  const damage = queue.findIndex(s => s.kind === 'impact');
  expect(reveal).toBeGreaterThanOrEqual(0); expect(damage).toBeGreaterThan(reveal);
  expect(queue[reveal]).toMatchObject({ kind: 'castShow', duration: 1320,
    items: [{ event: { type: 'secretRevealed', card: { cardId: 'hunter-05' } } }] });
  expect(f.attack.state.players[player].secrets).toEqual([]);
  expect(getStat(f.attack.state.players[player].weapon!.stats.durability)).toBe(3);
  expect(f.attack.events.filter(e => e.type === 'heroDamaged' && e.player === f.enemy)).toMatchObject([{ amount: 2 }]);
  expect(f.attack.state.players[player].board.find(m => m.instanceId === f.friendly.instanceId)!.damage).toBe(0);
  expect(f.attack.state.players[f.enemy].board[0]!.damage).toBe(2);
  expect(f.attack.events.findIndex(e => e.type === 'secretRevealed'))
    .toBeLessThan(f.attack.events.findIndex(e => e.type === 'minionDamaged'));
});
it.each([0, 1] as const)('player %i: set from hand has no cast/identity, including bot and hot-seat', player => {
  const before = ready(); before.activePlayer = player;
  const result = play(before, 'hunter-05');
  const snapshot = structuredClone(before), events = structuredClone(result.events);
  const secretSet = result.events.find(e => e.type === 'secretSet')!;
  expect(secretSet).not.toHaveProperty('cardId');
  for (const viewer of [0, 1] as const) for (const bot of [null, player]) {
    const queue = buildAnimationQueue(result.events, false, { before, after: result.state, viewer, bot });
    expect(queue.map(s => s.kind)).toEqual(['secretSet']);
    expect(JSON.stringify(queue)).not.toContain('hunter-05');
    const tokens = secretTokens(before, player, viewer, [], queue[0]!.items, result.events);
    expect(tokens).toHaveLength(1);
    if (viewer === player) expect(tokens[0]!.card?.id).toBe('hunter-05');
    else expect(JSON.stringify(tokens)).not.toContain('hunter-05');
    const entries = buildHistory(result.events, { before, after: result.state, catalog, heroes });
    expect(entries).toMatchObject([{ kind: 'secret', cardId: '' }]);
    expect(JSON.stringify(entries)).not.toMatch(/hunter-05|Резонансная/);
    expect(result.events.map(eventLabel).join(' ')).not.toMatch(/hunter-05|Резонансная/);
  }
  expect(before).toEqual(snapshot); expect(result.events).toEqual(events);
});
it('retains two independent secret sources and reveals them one at a time in play order', () => {
  testCatalog.set('test-secret', { ...catalog.get('hunter-05')!, id: 'test-secret', name: 'Второй секрет' });
  const before = ready(), attacker = summon(before, 1, 'hunter-14');
  const first = play(before, 'hunter-05'), second = play(first.state, 'test-secret');
  const end = run(second.state, { type: 'endTurn', player: 0 });
  const result = run(end.state, { type: 'attack', player: 1, attacker, defender: { kind: 'hero', player: 0 } });
  const queue = buildAnimationQueue(result.events), completed = [];
  expect(end.state.players[0].secrets).toHaveLength(2);
  const reveals = result.events.filter(e => e.type === 'secretRevealed');
  expect(reveals.map(e => e.card.cardId)).toEqual(['hunter-05', 'test-secret']);
  let count = 2;
  for (const step of queue) {
    if (step.items.some(i => i.event.type === 'secretRevealed')) count--;
    const tokens = secretTokens(end.state, 0, 1, completed, step.items, result.events);
    expect(tokens).toHaveLength(count); expect(tokens.every(t => !t.card)).toBe(true);
    completed.push(...step.items);
  }
});
it('FIFO ahead-of-screen match cannot reveal a pending secret or publish its history', () => {
  const f = fixture(0), initial = ready();
  // The first packet holds an unrelated visible spell; later packets set and reveal the mine.
  const first = play(initial, 'warrior-08'), set = play(first.state, 'hunter-05');
  const playback = createAnimationPlayback(initial, () => uniformSpeeds(1));
  const state = shallowRef(initial), events = shallowRef<MatchEvent[]>([]), scope = effectScope();
  const history = scope.run(() => useHistory(state, events, playback.busy))!;
  const send = (before: typeof initial, after: typeof initial, batch: MatchEvent[]) => {
    playback.enqueue(before, after, batch, false, { viewer: 1, bot: 0 });
    state.value = after; events.value = batch;
  };
  send(initial, first.state, first.events); send(first.state, set.state, set.events);
  const projected = () => secretTokens(playback.shown.value, 0, 1, playback.completed.value,
    playback.visibleItems.value, playback.events.value);
  expect(state.value.players[0].secrets).toHaveLength(1);
  expect(projected()).toEqual([]); expect(history.value).toEqual([]);
  vi.advanceTimersByTime(1320); expect(playback.step.value?.kind).toBe('armor');
  vi.advanceTimersByTime(250); expect(playback.step.value?.kind).toBe('secretSet');
  expect(projected()).toHaveLength(1); expect(projected()[0]!.card).toBeUndefined();
  vi.runAllTimers(); expect(history.value.find(e => e.kind === 'secret')?.cardId).toBe('');
  playback.start(f.end.state, f.attack.state, f.attack.events, false, { viewer: 1 });
  expect(f.attack.state.players[0].secrets).toEqual([]);
  expect(projected()).toHaveLength(1); // Already revealed in the engine, still a '?' on screen.
  vi.advanceTimersByTime(350); expect(playback.step.value?.items[0]?.event.type).toBe('secretRevealed');
  expect(projected()).toEqual([]);
  playback.reset(initial); scope.stop(); expect(vi.getTimerCount()).toBe(0);
});
