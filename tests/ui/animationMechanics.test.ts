import { expect, it } from 'vitest';
import { createCardInstance, createEffectApi, getStat, type MatchEvent } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { ANIMATION_MS, buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { heroPresentation, isSummoningSick, statusPresentation } from '../../src/ui/game/mechanicView';
import { drawnCards, isFaceUpDraw } from '../../src/ui/game/handPresentation';
import { play, ready, run, summon } from './animationFixture';

it('plays real freeze gain, then expiration once at the end of the owner turn', () => {
  const before = ready(), target = summon(before, 1, 'neutral-18');
  const frozen = play(before, 'mage-06', { target });
  expect(buildAnimationQueue(frozen.events).map(s => [s.kind, s.duration])).toEqual([
    ['castShow', 400], ['projectile', 350], ['impact', 500], ['freeze', 300],
  ]);
  const other = run(frozen.state, { type: 'endTurn', player: 0 });
  expect(buildAnimationQueue(other.events)).toEqual([]);
  const thaw = run(other.state, { type: 'endTurn', player: 1 });
  expect(buildAnimationQueue(thaw.events).at(-1)).toMatchObject({ kind: 'thaw', duration: 250 });
  const thawItem = buildAnimationQueue(thaw.events).at(-1)!.items[0]!;
  expect(statusPresentation({ frozen: true }, target, [], [thawItem]).frozen).toBe(false);
});
it('uses shield pop instead of a damage splat for real intrinsic shield consumption', () => {
  const state = ready(), events: MatchEvent[] = [];
  const shield = [...catalog.values()].find(c => c.type === 'minion' && c.keywords.includes('divineShield'))!;
  const target = summon(state, 1, shield.id);
  createEffectApi(state, catalog, events).damage({ kind: 'hero', player: 0 }, target, 3);
  const queue = buildAnimationQueue(events);
  expect(queue.map(s => [s.kind, s.duration])).toEqual([['shieldPop', 300]]);
  expect(queue[0]!.items[0]!.event).toMatchObject({ type: 'statusLost', status: 'divineShield', reason: 'consumed' });
  expect(queue.flatMap(s => s.items).some(i => i.kind === 'impact')).toBe(false);
});
it('smoke dissipates on a real attack, and other granted statuses flash', () => {
  const state = ready(), attacker = summon(state, 0), events: MatchEvent[] = [];
  const api = createEffectApi(state, catalog, events);
  api.addStatus(attacker, 'stealth', 'permanent', attacker);
  api.addStatus(attacker, 'immune', 'thisTurn', attacker);
  expect(buildAnimationQueue(events).map(s => s.kind)).toEqual(['statusFlash']);
  const result = run(state, { type: 'attack', player: 0, attacker, defender: { kind: 'hero', player: 1 } });
  expect(buildAnimationQueue(result.events).map(s => s.kind)).toEqual(['attack', 'smoke', 'impact']);
});
it('supports property gain events even for properties not yet grantable by catalog effects', () => {
  const target = { kind: 'minion' as const, player: 0 as const, instanceId: 5 };
  for (const [status, kind] of [['divineShield', 'shieldGain'], ['taunt', 'taunt']] as const) {
    const queue = buildAnimationQueue([{ type: 'statusGained', target, status }]);
    expect(queue.map(s => [s.kind, s.duration])).toEqual([[kind, 250]]);
    const visual = statusPresentation({ [status]: false }, target, queue[0]!.items, []);
    expect(visual[status]).toBe(true);
  }
});
it('draws three real cards at offsets 0, 120, 240 and reveals only completed arrivals', () => {
  const state = ready(), events: MatchEvent[] = [];
  state.players[0].deck = Array.from({ length: 3 }, () => createCardInstance(state.nextInstanceId++, 'neutral-01'));
  createEffectApi(state, catalog, events).draw(0, 3);
  const queue = buildAnimationQueue(events);
  expect(queue).toHaveLength(1);
  expect(queue[0]!.duration).toBe(690);
  expect(queue[0]!.items.map(i => 'delay' in i ? i.delay : -1)).toEqual([0, 120, 240]);
  expect(drawnCards(0, queue[0]!.items)).toHaveLength(3);
  expect(drawnCards(1, queue[0]!.items)).toEqual([]);
  expect(isFaceUpDraw(0, 0, 3)).toBe(true);
  expect(isFaceUpDraw(1, 0, 3)).toBe(false);
  expect(isFaceUpDraw(0, 0, 0)).toBe(false);
  const reduced = buildAnimationQueue(events, true);
  expect(reduced[0]!.duration).toBe(138);
  expect(reduced[0]!.items.map(i => 'delay' in i ? i.delay : -1)).toEqual([0, 24, 48]);
});
it('burns real overflow draws and puts fatigue deck flash before hero damage', () => {
  const state = ready(), events: MatchEvent[] = [];
  state.players[0].stats.handLimit.base = 0;
  state.players[0].deck = [createCardInstance(state.nextInstanceId++, 'neutral-01')];
  createEffectApi(state, catalog, events).draw(0, 1);
  expect(buildAnimationQueue(events).map(s => [s.kind, s.duration])).toEqual([['burn', 600]]);
  events.length = 0;
  createEffectApi(state, catalog, events).draw(0, 1);
  expect(buildAnimationQueue(events).map(s => [s.kind, s.duration])).toEqual([['fatigue', 250], ['impact', 500]]);
});
it('combines the real three-target AoE wave with damage and freeze on that half', () => {
  const state = ready();
  for (let i = 0; i < 3; i++) summon(state, 1, 'neutral-18');
  const queue = buildAnimationQueue(play(state, 'mage-14').events);
  expect(queue.map(s => s.kind)).toEqual(['castShow', 'wave']);
  expect(queue[1]!.duration).toBe(500);
  expect(queue[1]!.items[0]).toMatchObject({ kind: 'wave', players: [1] });
  expect(queue[1]!.items.filter(i => i.kind === 'impact')).toHaveLength(3);
  expect(queue[1]!.items.filter(i => i.kind === 'freeze')).toHaveLength(3);
});
it('flips the real hero power, flies armor in, and breaks an exhausted weapon', () => {
  const before = ready();
  const powered = run(before, { type: 'heroPower', player: 0 });
  const powerQueue = buildAnimationQueue(powered.events);
  expect(powerQueue.map(s => [s.kind, s.duration])).toEqual([['armor', 250], ['power', 250]]);
  expect(heroPresentation(before.players[0], 0, powered.state.players[0], [], powerQueue[0]!.items).armor).toBe(2);
  expect(before.players[0].hero.armor).toBe(0);
  const weapon = [...catalog.values()].find(c => c.type === 'weapon')!;
  const equipped = play(before, weapon.id).state;
  equipped.players[0].weapon!.stats.durability.base = 1;
  const result = run(equipped, { type: 'attack', player: 0, attacker: { kind: 'hero', player: 0 }, defender: { kind: 'hero', player: 1 } });
  const broken = buildAnimationQueue(result.events).at(-1)!;
  expect(broken).toMatchObject({ kind: 'weaponBreak', duration: 350 });
  expect(heroPresentation(equipped.players[0], 0, result.state.players[0], [], []).weapon).not.toBeNull();
  expect(heroPresentation(equipped.players[0], 0, result.state.players[0], broken.items, []).weapon).toBeNull();
});
it('distinguishes public summoning sickness from freeze, zero attack, charge, rush and old summons', () => {
  const result = play(ready(), 'neutral-01'), minion = result.state.players[0].board[0]!;
  expect(getStat(minion.stats.attack)).toBeGreaterThan(0);
  expect(isSummoningSick(minion, result.state.turn)).toBe(true);
  for (const keyword of ['charge', 'rush'] as const) {
    expect(isSummoningSick({ ...minion, keywords: [keyword] }, result.state.turn)).toBe(false);
  }
  expect(isSummoningSick(minion, result.state.turn + 1)).toBe(false);
  minion.stats.attack.base = 0;
  expect(isSummoningSick(minion, result.state.turn)).toBe(false);
  minion.stats.attack.base = 1;
  createEffectApi(result.state, catalog, []).addStatus({ kind: 'minion', player: 0, instanceId: minion.instanceId }, 'frozen', 'permanent', { kind: 'hero', player: 1 });
  expect(isSummoningSick(minion, result.state.turn)).toBe(false);
  expect(ANIMATION_MS.sleep).toBe(1500);
});

it('staggered overflow flights retain the burn duration after the first successful draw', () => {
  const state = ready(), events: MatchEvent[] = [];
  state.players[0].stats.handLimit.base = 1;
  state.players[0].deck = Array.from({ length: 2 }, () => createCardInstance(state.nextInstanceId++, 'neutral-01'));
  createEffectApi(state, catalog, events).draw(0, 2);
  const queue = buildAnimationQueue(events);
  expect(queue).toHaveLength(1);
  expect(queue[0]!.duration).toBe(720);
  expect(queue[0]!.items.map(i => [i.kind, 'delay' in i ? i.delay : -1])).toEqual([['draw', 0], ['burn', 120]]);
});
