import { setAllSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { playerSettings } from '../../src/ui/game/playerSettings';
import { effectScope } from 'vue';
import { createCardInstance, createEffectApi, getStat } from '../../src/engine/index';
import { actions, act, animationBusy, animationStep, goToMenu, lastEvents, match, newMatch,
  reducedMotion, shown, skipAnimations, viewer } from '../../src/ui/game/store';
import { impactDisplay } from '../../src/ui/game/animationView';
import { catalog } from '../../src/ui/game/catalog';
import { useBoardTokens } from '../../src/ui/game/boardTokens';
import { boardMinion } from '../../src/ui/game/selectors';
import { createControls } from '../../src/ui/game/controls';

beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); });
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.useRealTimers(); vi.unstubAllGlobals(); });
function spell() {
  newMatch('hot-seat'); skipAnimations();
  while (match.value.pendingChoices.length) {
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations();
  }
  const owner = match.value.players[viewer.value];
  owner.manaCrystals = 10; owner.manaSpent = 0;
  const card = createCardInstance(match.value.nextInstanceId++, 'mage-06');
  owner.hand.push(card);
  // Get the action after the fixture setup, using the real engine's public API via store.
  return { type: 'playCard' as const, player: viewer.value, instanceId: card.instanceId,
    target: { kind: 'hero' as const, player: (1 - viewer.value) as 0 | 1 } };
}
it('keeps shown before dispatch, blocks controls and store, then commits shown at queue end', () => {
  const action = spell(), before = shown.value, immutable = structuredClone(before);
  expect(act(action)).toBe(true);
  const after = match.value, events = lastEvents.value;
  expect(animationBusy.value).toBe(true);
  expect(shown.value).toBe(before);
  expect(shown.value).toEqual(immutable);
  expect(after).not.toBe(before);
  expect(animationStep.value?.kind).toBe('projectile');
  expect(actions.value.some(a => a.type === 'endTurn')).toBe(true);
  expect(act({ type: 'endTurn', player: viewer.value })).toBe(false);
  expect(lastEvents.value).toBe(events);
  const scope = effectScope(), controls = scope.run(() => createControls())!;
  controls.input({ kind: 'heroPower' });
  expect(controls.selection.value).toEqual({ kind: 'idle' });
  const selected = { kind: 'attacker' as const, ref: { kind: 'hero' as const, player: viewer.value } };
  controls.selection.value = selected;
  controls.input({ kind: 'cancel' });
  expect(controls.selection.value).toBe(selected);
  vi.advanceTimersByTime(1149);
  expect(shown.value).toBe(before);
  vi.advanceTimersByTime(1);
  expect(animationBusy.value).toBe(false);
  expect(shown.value).toBe(after);
  expect(act({ type: 'endTurn', player: viewer.value })).toBe(true);
  scope.stop();
});
it('skip instantly shows the logical result and cancels pending animation timers', () => {
  expect(act(spell())).toBe(true);
  const after = match.value;
  skipAnimations();
  expect(animationBusy.value).toBe(false);
  expect(shown.value).toBe(after);
  expect(vi.getTimerCount()).toBe(0);
  vi.runAllTimers();
  expect(shown.value).toBe(after);
});
it('reset during playback cancels the old result', () => {
  expect(act(spell())).toBe(true);
  newMatch('hot-seat'); skipAnimations();
  const fresh = match.value;
  vi.runAllTimers();
  expect(shown.value).toBe(fresh);
  expect(animationBusy.value).toBe(false);
});
it('uses .2 durations for reduced motion without DOM', () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  expect(reducedMotion()).toBe(true);
  expect(act(spell())).toBe(true);
  expect(animationStep.value?.duration).toBe(70);
  vi.advanceTimersByTime(230);
  expect(shown.value).toBe(match.value);
});

it('keeps a dead token through impact and removes it through the queued death phase', () => {
  const action = spell(), enemy = action.target.player;
  createEffectApi(match.value, catalog, []).summon(enemy, 'neutral-09');
  const minion = match.value.players[enemy].board[0]!;
  minion.damage = getStat(minion.stats.health) - 1;
  const rows = useBoardTokens(() => shown.value.players[enemy].board.map(m => boardMinion(m, [])), () => enemy);
  expect(rows.value).toHaveLength(1);
  expect(act({ ...action, target: { kind: 'minion', player: enemy, instanceId: minion.instanceId } })).toBe(true);
  expect(match.value.players[enemy].board).toHaveLength(0);
  expect(rows.value[0]!.dying).toBe(false);
  vi.advanceTimersByTime(850);
  expect(rows.value[0]!.dying).toBe(true);
  expect(shown.value.players[enemy].board).toHaveLength(1);
  vi.advanceTimersByTime(450);
  expect(rows.value).toHaveLength(0);
  expect(animationStep.value?.kind).toBe('move');
  expect(shown.value.players[enemy].board).toHaveLength(1);
  vi.advanceTimersByTime(150);
  expect(shown.value).toBe(match.value);
});
it('shows a summon overlay without inserting a minion into shown', () => {
  spell();
  const player = viewer.value;
  const card = createCardInstance(match.value.nextInstanceId++, 'neutral-05');
  match.value.players[player].hand.push(card);
  const rows = useBoardTokens(() => shown.value.players[player].board.map(m => boardMinion(m, [])), () => player);
  expect(act({ type: 'playCard', player, instanceId: card.instanceId, position: 0 })).toBe(true);
  expect(animationStep.value?.kind).toBe('summon');
  expect(shown.value.players[player].board).toHaveLength(0);
  expect(rows.value.map(row => row.entry.instanceId)).toEqual([card.instanceId]);
  vi.advanceTimersByTime(450);
  expect(rows.value.map(row => row.entry.instanceId)).toEqual([card.instanceId]);
  expect(shown.value).toBe(match.value);
});

it('keeps damage colour for a buffed minion even above its printed health', () => {
  const action = spell(), enemy = action.target.player;
  createEffectApi(match.value, catalog, []).summon(enemy, 'neutral-09');
  const minion = match.value.players[enemy].board[0]!;
  minion.stats.health.base = 8;
  const target = { kind: 'minion' as const, player: enemy, instanceId: minion.instanceId };
  expect(act({ ...action, target })).toBe(true);
  expect(impactDisplay(target)).toBeUndefined();
  vi.advanceTimersByTime(350);
  expect(impactDisplay(target)).toEqual({ health: 5, damaged: true });
  expect(shown.value.players[enemy].board[0]!.damage).toBe(0);
  vi.advanceTimersByTime(800);
  expect(impactDisplay(target)).toBeUndefined();
});
