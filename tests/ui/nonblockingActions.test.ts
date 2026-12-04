import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { createCardInstance, createStat, getMinionHealth } from '../../src/engine/index';
import { act, actions, animationAfter, animationBusy, animationStep, canOpenSettings, goToMenu,
  lastEvents, match, shown, skipAnimations } from '../../src/ui/game/store';
import { createControls } from '../../src/ui/game/controls';
import { battleSides, heroDetails } from '../../src/ui/game/view';
import { heroes } from '../../src/ui/game/store';
import { presentedPlayers } from '../../src/ui/game/presentation';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); });
afterEach(() => { goToMenu(); setAllSpeeds(.4); expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); });
it('accepts two human actions before the first presentation ends, with current armor and mana', () => {
  const f = humanPosition(['warrior-08', 'warrior-08']);
  expect(f.play(0)).toBe(true); const first = animationStep.value, a = match.value;
  expect(f.play(1)).toBe(true); const b = match.value;
  expect(animationStep.value).toBe(first); expect(animationAfter.value).toBe(a);
  expect(b.players[f.player].hand).toEqual([]);
  const sides = battleSides(b, actions.value, heroes, f.player), human = sides[1]!;
  expect(human.hand).toEqual([]); expect(human.mana.lit).toBe(4);
  expect(heroDetails(human.player).armor).toBe(16);
  expect(shown.value.players[f.player].hero.armor).toBe(0);
  vi.advanceTimersByTime(250);
  expect(heroDetails(match.value.players[f.player]).armor).toBe(16);
  expect(animationAfter.value).toBe(b); expect(animationBusy.value).toBe(true);
  skipAnimations(); expect(shown.value).toBe(b);
});
it('waits for a draw to arrive before playing it; spent cards cannot be reused and phases preserve a new selection', () => {
  const f = humanPosition(['mage-09', 'mage-06']);
  f.owner.deck = ['neutral-01', 'neutral-02'].map(id => createCardInstance(match.value.nextInstanceId++, id));
  expect(f.play(0)).toBe(true);
  const drawn = match.value.players[f.player].hand.find(c => c.cardId === 'neutral-01')!;
  expect(drawn).toBeDefined(); expect(animationBusy.value).toBe(true);
  expect(actions.value.some(a => a.type === 'playCard' && a.instanceId === drawn.instanceId)).toBe(true);
  expect(act({ type: 'playCard', player: f.player, instanceId: drawn.instanceId, position: 0 })).toBe(false);
  vi.advanceTimersByTime(animationStep.value!.duration);
  expect(act({ type: 'playCard', player: f.player, instanceId: drawn.instanceId, position: 0 })).toBe(true);
  const state = match.value, events = lastEvents.value, step = animationStep.value;
  expect(act({ type: 'playCard', player: f.player, instanceId: drawn.instanceId, position: 0 })).toBe(false);
  expect(match.value).toBe(state); expect(lastEvents.value).toBe(events); expect(animationStep.value).toBe(step);
  const scope = effectScope(), controls = scope.run(() => createControls())!;
  controls.input({ kind: 'card', instanceId: f.cards[1]!.instanceId });
  const selected = controls.selection.value;
  vi.advanceTimersByTime(600); expect(controls.selection.value).toBe(selected);
  expect(match.value.players[f.player].board.map(m => m.instanceId)).toEqual([drawn.instanceId]);
  scope.stop(); skipAnimations();
});
it('uses new mana, modified costs and newly summoned targets while previous effects are running', () => {
  const f = humanPosition(['warrior-08', 'coin', 'neutral-13', 'warrior-01']);
  f.owner.manaCrystals = 1; f.cards[0]!.stats.cost = createStat(1);
  f.cards[2]!.stats.cost = createStat(1); f.cards[3]!.stats.cost = createStat(0);
  expect(f.play(0)).toBe(true); // Leaves a visible armor phase and no mana.
  expect(actions.value.some(a => a.type === 'playCard' && a.instanceId === f.cards[2]!.instanceId)).toBe(false);
  expect(f.play(1)).toBe(true);
  expect(actions.value.some(a => a.type === 'playCard' && a.instanceId === f.cards[2]!.instanceId)).toBe(true);
  expect(f.play(2, { position: 0 })).toBe(true);
  const target = { kind: 'minion' as const, player: f.player, instanceId: f.cards[2]!.instanceId };
  expect(actions.value).toContainEqual(expect.objectContaining({ type: 'playCard', instanceId: f.cards[3]!.instanceId, target: expect.objectContaining(target) }));
  expect(f.play(3, { target })).toBe(false);
  vi.advanceTimersByTime(700); // armor, empty coin packet, then landing
  expect(f.play(3, { target })).toBe(true);
  expect(getMinionHealth(match.value.players[f.player].board[0]!)).toBeGreaterThan(1);
  skipAnimations();
});
it('rejects a spent attack while its first animation is still active', () => {
  const f = humanPosition(), attacker = f.summon(f.player);
  const action = { type: 'attack' as const, player: f.player, attacker, defender: { kind: 'hero' as const, player: f.enemy } };
  expect(act(action)).toBe(true); const first = animationStep.value, accepted = match.value;
  expect(act(action)).toBe(false); expect(match.value).toBe(accepted);
  expect(animationStep.value).toBe(first);
  expect(actions.value).not.toContainEqual(action);
  skipAnimations();
});
it('keeps exact historical identities for a target killed while an earlier projectile is showing', () => {
  const f = humanPosition(['mage-06', 'mage-06']), target = f.summon(f.enemy, 'neutral-13');
  expect(f.play(0, { target })).toBe(true);
  const first = animationStep.value;
  expect(f.play(1, { target })).toBe(true);
  expect(match.value.players[f.enemy].board).toEqual([]);
  expect(animationStep.value).toBe(first);
  const bodies = presentedPlayers.value[f.enemy]!.board;
  expect(bodies.map(m => m.instanceId)).toEqual([target.instanceId]);
  expect(bodies[0]!.interactive).toBe(false);
  expect(canOpenSettings.value).toBe(false);
  skipAnimations(); expect(canOpenSettings.value).toBe(true);
});
it('keeps a transformed projectile target as an exact-id ghost while later actions queue', () => {
  const f = humanPosition(['mage-06', 'warrior-08']), target = f.summon(f.enemy, 'neutral-13');
  const original = match.value.players[f.enemy].board[0]!;
  original.triggers.push({ source: target, sourceType: 'minion', once: true,
    ability: { trigger: { on: 'damaged', who: 'source' },
      effects: [{ type: 'transform', target: 'source', cardId: 'neutral-09' }] } });
  expect(f.play(0, { target })).toBe(true); const active = animationStep.value!;
  const replacement = match.value.players[f.enemy].board[0]!;
  expect(replacement.instanceId).not.toBe(target.instanceId);
  expect(f.play(1)).toBe(true); expect(animationStep.value).toBe(active);
  expect(match.value.players[f.enemy].board.map(m => m.instanceId)).toEqual([replacement.instanceId]);
  const bodies = presentedPlayers.value[f.enemy]!.board;
  expect(bodies.map(m => m.instanceId)).toEqual([target.instanceId]);
  expect(bodies.every(m => m.instanceId !== replacement.instanceId)).toBe(true);
  skipAnimations();
});
