import { expect, it } from 'vitest';
import { createCardInstance, getStat } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { ANIMATION_MS, buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { play, ready, run, summon } from './animationFixture';

it('plays a mutual death followed by the real summon deathrattle', () => {
  const state = ready();
  const card = [...catalog.values()].find(c => c.type === 'minion'
    && JSON.stringify(c.abilities).includes('deathrattle') && JSON.stringify(c.abilities).includes('summon'))!;
  expect(card).toBeDefined();
  const attacker = summon(state, 0, card.id), defender = summon(state, 1);
  for (const owner of state.players) for (const minion of owner.board) {
    minion.damage = getStat(minion.stats.health) - 1;
  }
  const result = run(state, { type: 'attack', player: 0, attacker, defender });
  const steps = buildAnimationQueue(result.events);
  expect(steps.map(s => s.kind)).toEqual(['attack', 'impact', 'death', 'summon']);
  expect(steps.map(s => s.duration)).toEqual([350, 500, 450, 300]);
  expect(steps[1]!.items).toHaveLength(2);
  expect(steps[2]!.items).toHaveLength(2);
  expect(steps[3]!.items.length).toBeGreaterThan(0);
  expect(steps.flatMap(s => s.items.map(i => i.event))).toEqual(result.events.filter(e =>
    ['attackDeclared', 'minionDamaged', 'minionDied', 'minionSummoned'].includes(e.type)));
});
it('a targeted spell has a projectile, impact and freeze, without an attack lunge', () => {
  const state = ready(), target = summon(state, 1, 'neutral-18');
  const events = play(state, 'mage-06', { target }).events;
  const steps = buildAnimationQueue(events);
  expect(steps.map(s => s.kind)).toEqual(['castShow', 'projectile', 'impact', 'freeze']);
  expect(steps[0]!.items).toHaveLength(1);
});
it('groups AoE damage to three minions in parallel', () => {
  const state = ready();
  for (let i = 0; i < 3; i++) summon(state, 1, 'neutral-18');
  const result = play(state, 'mage-14');
  const steps = buildAnimationQueue(result.events);
  expect(steps[1]!.kind).toBe('wave');
  expect(steps[1]!.items.filter(i => i.kind === 'impact')).toHaveLength(3);
  expect(steps[1]!.items.filter(i => i.kind === 'freeze')).toHaveLength(3);
  expect(steps[1]!.duration).toBe(ANIMATION_MS.impact);
});
it('draw gets a flight while mana and turn bookkeeping have no steps', () => {
  const state = ready();
  state.players[1].deck = [createCardInstance(state.nextInstanceId++, 'neutral-09')]; state.players[1].stats.drawsPerTurn.base = 1;
  const events = run(state, { type: 'endTurn', player: 0 }).events;
  expect(events.some(e => e.type === 'cardDrawn')).toBe(true);
  expect(buildAnimationQueue(events).map(s => s.kind)).toEqual(['draw']);
});
it('reduced motion scales every step by .2 while preserving event ordering', () => {
  const events = play(ready(), 'mage-06', { target: { kind: 'hero', player: 1 } }).events;
  const regular = buildAnimationQueue(events), reduced = buildAnimationQueue(events, true);
  expect(reduced.map(s => s.items)).toEqual(regular.map(s => s.items));
  expect(reduced.map(s => s.duration)).toEqual(regular.map(s => s.duration * .2));
});

it('healing follows the real summon event and uses the impact phase', () => {
  const state = ready(); state.players[0].hero.damage = 5;
  const result = play(state, 'neutral-12', { position: 0, target: { kind: 'hero', player: 0 } });
  const steps = buildAnimationQueue(result.events);
  expect(steps.map(s => s.kind)).toEqual(['summon', 'impact']);
  expect(steps[1]!.items[0]!.event).toMatchObject({ type: 'healed', amount: 3 });
});

it('reserves a final layout window after a lethal spell so neighbours can move before commit', () => {
  const state = ready(), target = summon(state, 1);
  state.players[1].board[0]!.damage = getStat(state.players[1].board[0]!.stats.health) - 1;
  const steps = buildAnimationQueue(play(state, 'mage-06', { target }).events);
  expect(steps.map(step => [step.kind, step.duration])).toEqual([['castShow', 400], ['projectile', 350], ['impact', 500], ['death', 450], ['move', 150]]);
});
