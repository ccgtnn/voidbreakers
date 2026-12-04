import { expect, it } from 'vitest';
import type { Effect } from '../../src/effects/index';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { projectBoardTokens } from '../../src/ui/game/boardTokens';
import { boardMinion } from '../../src/ui/game/selectors';
import { battlecryEndpoints } from '../../src/ui/game/battlecryAim';
import { play, ready, summon } from './animationFixture';

it.each(['source', 'target'] as const)('keeps original %s until its journal transform/death phase', subject => {
  for (const transform of [false, true]) {
    const before = ready(), watcher = summon(before, subject === 'source' ? 0 : 1, 'neutral-18');
    const target = subject === 'target' ? watcher : { kind: 'hero' as const, player: 0 as const };
    before.players[0].hero.damage = 5;
    const effects: Effect[] = [transform
      ? { type: 'transform', target: subject === 'source' ? 'eventTarget' : 'source', cardId: 'neutral-09' }
      : { type: 'destroy', target: subject === 'source' ? 'eventTarget' : 'source' }];
    before.players[watcher.player].board[0]!.damage = subject === 'target' ? 1 : 0;
    before.players[watcher.player].board[0]!.triggers.push({ source: watcher, sourceType: 'minion', once: true,
      ability: { trigger: subject === 'source' ? { on: 'minionSummoned', who: 'friendly' }
        : { on: 'cardPlayed', who: 'enemy' }, effects } });
    const result = play(before, 'neutral-12', { target });
    const events = structuredClone(result.events);
    const queue = buildAnimationQueue(result.events, false, { before, after: result.state });
    const kinds = queue.map(s => s.kind);
    expect(kinds.slice(0, 3)).toEqual(['summon', 'battlecryAim', 'impact']);
    expect(kinds[3]).toBe(transform ? 'transform' : 'death');
    const summonItem = queue[0]!.items[0]!;
    if (summonItem.kind !== 'summon') throw new Error('Missing landing');
    const source = summonItem.event.target;
    const initial = before.players[0].board.map(m => boardMinion(m, []));
    const landing = projectBoardTokens(initial, 0, result.state, [], [summonItem]);
    expect(landing.find(r => r.entry.instanceId === source.instanceId)?.entry.card.id).toBe('neutral-12');
    const player = subject === 'source' ? 0 : 1;
    const projected = () => projectBoardTokens(before.players[player].board.map(m => boardMinion(m, [])),
      player, result.state, queue.slice(0, 3).flatMap(s => s.items), queue[3]!.items);
    expect(projected().some(r => transform ? r.entry.card.id === 'neutral-09' : r.dying)).toBe(true);
    expect(result.events).toEqual(events);
    const visualEvents = queue.flatMap(s => s.items).filter(i => i.kind !== 'battlecryAim').map(i => i.event);
    expect(new Set(visualEvents).size).toBe(visualEvents.length);
  }
});
it('reads arrow endpoints from presented DOM identities, without falling back to heroes', () => {
  const source = { kind: 'minion' as const, player: 0 as const, instanceId: 12 };
  const target = { kind: 'minion' as const, player: 1 as const, instanceId: 21 };
  const boxes = new Map([
    ['[data-character="minion-0-12"]', { left: 110, top: 220, width: 40, height: 60 }],
    ['[data-character="minion-1-21"]', { left: 210, top: 120, width: 40, height: 60 }],
  ]);
  const scene = { clientWidth: 1000, getBoundingClientRect: () => ({ left: 10, top: 20, width: 500 }),
    querySelector: (selector: string) => {
      const box = boxes.get(selector);
      return box ? { getBoundingClientRect: () => box } : null;
    } } as unknown as HTMLElement;
  expect(battlecryEndpoints(scene, source, target)).toEqual({ origin: { x: 240, y: 460 }, end: { x: 440, y: 260 } });
  boxes.clear(); expect(battlecryEndpoints(scene, source, target)).toBeUndefined();
});

it('lands before lethal battlecry damage and the target death, without inventing an aim', () => {
  const before = ready(), target = summon(before, 1, 'neutral-09');
  const result = play(before, 'mage-15');
  const queue = buildAnimationQueue(result.events);
  expect(queue.map(s => s.kind)).toEqual(['summon', 'impact', 'death', 'move']);
  expect(queue[1]?.items[0]).toMatchObject({ event: { type: 'minionDamaged', target, amount: 2 } });
  expect(queue[2]?.items[0]).toMatchObject({ event: { type: 'minionDied', instanceId: target.instanceId } });
  expect(result.state.players[1].board).toEqual([]);
});
