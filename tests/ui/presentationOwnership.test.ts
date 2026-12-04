import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createCardInstance } from '../../src/engine/index';
import { act, animationBusy, animationStep, goToMenu, match, newMatch, shownViewer,
  skipAnimations, viewer } from '../../src/ui/game/store';
import { createControls } from '../../src/ui/game/controls';
import { effectScope } from 'vue';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';
import { mountPresentation, visualTick } from './presentationRenderer';
import { stubVisualEnvironment, visualAnimations, type VisualNode } from './presentationHost';

let mounted: ReturnType<typeof mountPresentation> | undefined;
beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); stubVisualEnvironment(); });
afterEach(async () => {
  mounted?.app.unmount(); mounted = undefined; goToMenu(); await visualTick();
  expect(vi.getTimerCount()).toBe(0); visualAnimations.length = 0;
  setAllSpeeds(.4); vi.unstubAllGlobals(); vi.useRealTimers();
});
async function mount(handoff = false) {
  mounted = mountPresentation(handoff); await visualTick(); return mounted.root;
}
const body = (root: VisualNode, player: number, id: number) => root.querySelector(`[data-character="minion-${player}-${id}"]`)!;
const visible = (root: VisualNode, selector: string) => root.querySelectorAll(selector).filter(n => n.visible());

it.each([false, true])('reserves before nextTick and finishes landing before aim/effect, reduced=%s', async reduced => {
  stubVisualEnvironment(reduced);
  const f = humanPosition(['neutral-12']); f.owner.hero.damage = 5;
  const root = await mount();
  expect(f.play(0, { target: { kind: 'hero', player: f.player } })).toBe(true);
  const step = animationStep.value!, id = f.cards[0]!.instanceId;
  expect(visible(root, '[data-hand-card]')).toHaveLength(1);
  vi.advanceTimersByTime(60); await visualTick();
  const token = body(root, f.player, id);
  expect(token.visible()).toBe(false);
  expect(visible(root, '[data-cast]')).toHaveLength(1);
  const flight = visualAnimations.find(a => a.node.matches('[data-cast]'))!;
  vi.advanceTimersByTime(step.duration - 1); await visualTick();
  expect(animationStep.value).toBe(step);
  expect(flight.animation.cancel).not.toHaveBeenCalled();
  expect(visible(root, '[locked]')).toHaveLength(0);
  vi.advanceTimersByTime(1); await visualTick();
  expect(animationStep.value?.kind).toBe('battlecryAim');
  expect(flight.animation.currentTime).toBe(step.duration);
  expect(body(root, f.player, id)).toBe(token);
  expect(token.visible()).toBe(true); expect(visible(root, '[data-cast]')).toHaveLength(0);
  expect(visible(root, '[locked]')).toHaveLength(1);
  expect(root.querySelectorAll('[aria-label="Здоровье: 25"]')).toHaveLength(1);
  vi.advanceTimersByTime(animationStep.value!.duration); await visualTick();
  expect(animationStep.value?.kind).toBe('impact');
  expect(root.querySelectorAll('[aria-label="Здоровье: 28"]')).toHaveLength(1);
});
it('keeps one mulligan window and its nodes/WAAPI after early confirmation', async () => {
  newMatch('hot-seat');
  const root = await mount(true); mounted!.ready(); await visualTick();
  expect(animationStep.value?.kind).toBe('mulliganDeal');
  const cards = root.querySelectorAll('[data-choice-card]');
  const player = viewer.value, count = match.value.players[player].hand.length;
  expect(cards).toHaveLength(count);
  vi.advanceTimersByTime(100);
  const animation = visualAnimations.find(a => a.node === cards[0])!;
  const before = animation.animation.currentTime;
  const confirm = root.querySelector('.mulligan-confirm')!;
  (confirm.props.onClick as () => void)(); await visualTick();
  expect(match.value.pendingChoices[0]?.player).not.toBe(player);
  expect(root.querySelectorAll('[data-choice-card]').map(n => n.id)).toEqual(cards.map(n => n.id));
  expect(animation.animation.currentTime).toBe(before);
  expect(animation.animation.cancel).not.toHaveBeenCalled();
  expect(cards[0]!.visible()).toBe(true);
  // The captured token cannot answer the next player's choice.
  const state = match.value; (confirm.props.onClick as () => void)(); expect(match.value).toBe(state);
});
it('publishes each drawn card at arrival and permits play with a staggered flight still pending', async () => {
  const f = humanPosition(['mage-09']);
  f.owner.deck = ['neutral-09', 'neutral-09'].map(id => createCardInstance(match.value.nextInstanceId++, id));
  const root = await mount(); expect(f.play(0)).toBe(true); await visualTick();
  const drawn = match.value.players[f.player].hand[0]!;
  const action = { type: 'playCard' as const, player: f.player, instanceId: drawn.instanceId, position: 0 };
  expect(act(action)).toBe(false); expect(root.querySelectorAll('[data-hand-card]')).toHaveLength(0);
  vi.advanceTimersByTime(449); await visualTick();
  expect(root.querySelectorAll('[data-hand-card]')).toHaveLength(0);
  vi.advanceTimersByTime(1); await visualTick();
  expect(root.querySelectorAll(`[data-hand-card="${drawn.instanceId}"]`)).toHaveLength(1);
  expect(animationStep.value?.kind).toBe('draw'); expect(animationBusy.value).toBe(true);
  expect(visible(root, '[data-mechanic]')).toHaveLength(1);
  const scope = effectScope(), controls = scope.run(() => createControls())!;
  expect(controls.presentedActions.value).toContainEqual(action);
  expect(act(action)).toBe(true); expect(act(action)).toBe(false); scope.stop();
  await visualTick();
  expect(root.querySelectorAll('[data-token]')).toHaveLength(0);
  vi.advanceTimersByTime(120); await visualTick();
  expect(animationStep.value?.kind).toBe('summon');
  expect(visible(root, '[data-cast]')).toHaveLength(1);
  expect(body(root, f.player, drawn.instanceId).visible()).toBe(false);
});
it('two spells retain the same target body and reveal each damage only in its impact phase', async () => {
  const f = humanPosition(['mage-06', 'mage-06']), target = f.summon(f.enemy, 'neutral-13');
  const root = await mount(), token = body(root, f.enemy, target.instanceId!);
  expect(f.play(0, { target })).toBe(true); expect(f.play(1, { target })).toBe(true); await visualTick();
  expect(match.value.players[f.enemy].board).toHaveLength(0);
  expect(body(root, f.enemy, target.instanceId!)).toBe(token);
  expect(token.props['data-input']).toBeUndefined();
  expect(token.querySelector('[health]')!.props.health).toBe(5);
  expect(visualAnimations.some(a => a.node.matches('.projectile-flight'))).toBe(true);
  vi.advanceTimersByTime(350); await visualTick();
  expect(token.querySelector('[health]')!.props.health).toBe(2);
  vi.advanceTimersByTime(500); await visualTick(); // freeze after the first impact
  vi.advanceTimersByTime(300); await visualTick();
  expect(animationStep.value?.kind).toBe('projectile');
  expect(body(root, f.enemy, target.instanceId!)).toBe(token);
  expect(token.querySelector('[health]')!.props.health).toBe(2);
  vi.advanceTimersByTime(350); await visualTick(); expect(token.querySelector('[health]')!.props.health).toBe(0);
});
it('keeps landing geometry in packet order despite a later insertion', async () => {
  const f = humanPosition(['warrior-08', 'neutral-09', 'neutral-09']); f.summon(f.player);
  const root = await mount();
  expect(f.play(0)).toBe(true); expect(f.play(1, { position: 1 })).toBe(true);
  expect(f.play(2, { position: 0 })).toBe(true); await visualTick();
  vi.advanceTimersByTime(250); await visualTick();
  const id = f.cards[1]!.instanceId;
  expect(root.querySelectorAll('[data-token]').map(n => n.props['data-token'])).toEqual([
    match.value.players[f.player].board[1]!.instanceId, id,
  ]);
  const flight = visualAnimations.filter(a => a.node.matches('[data-cast]')).at(-1)!;
  expect(flight.frames.at(-1)!.transform).toContain('510px'); // packet slot 1 centre, not future slot 2 (670)
});
it.each(['reset', 'unmount'] as const)('%s detaches arrivals and stale callbacks before another show', async kind => {
  const f = humanPosition(['neutral-09']); const root = await mount();
  expect(f.play(0, { position: 0 })).toBe(true); await visualTick();
  const flight = visualAnimations.find(a => a.node.matches('[data-cast]'))!;
  const late = flight.animation.onfinish;
  if (kind === 'reset') newMatch('hot-seat'); else { mounted!.app.unmount(); mounted = undefined; }
  await visualTick(); const state = match.value, step = animationStep.value;
  late?.(); expect(match.value).toBe(state); expect(animationStep.value).toBe(step);
  expect(flight.animation.cancel).toHaveBeenCalledOnce();
  expect(visible(root, '[data-cast]')).toHaveLength(0);
});
