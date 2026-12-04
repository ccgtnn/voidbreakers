import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as ai from '../../src/ai/index';
import { act, animationBusy, animationStep, goToMenu, match, newMatch, viewer } from '../../src/ui/game/store';
import { mountPresentation, visualTick } from './presentationRenderer';
import { stubVisualEnvironment, visualAnimations, type VisualNode } from './presentationHost';
import { setAllSpeeds } from './speedFixture';

let mounted: ReturnType<typeof mountPresentation> | undefined;
beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); stubVisualEnvironment(); });
afterEach(async () => {
  mounted?.app.unmount(); mounted = undefined; goToMenu(); await visualTick();
  expect(vi.getTimerCount()).toBe(0); visualAnimations.length = 0;
  setAllSpeeds(.4); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});
function start(first: 0 | 1, mode: 'bot' | 'hot-seat' = 'bot') {
  for (let seed = 1; seed <= 20; seed++) {
    vi.setSystemTime(seed); newMatch(mode);
    if (match.value.pendingChoices[0]!.player === first) return;
  }
  throw new Error('No opening seed');
}
const cards = (root: VisualNode) => root.querySelectorAll('[data-choice-card]');
const click = (node: VisualNode) => (node.props.onClick as () => void)();
function expectFan(root: VisualNode, original: VisualNode[], disabled: boolean) {
  expect(cards(root).map(n => n.id)).toEqual(original.map(n => n.id));
  expect(original.every(n => n.visible())).toBe(true);
  expect(original.map(n => n.props.disabled)).toEqual(original.map(() => disabled));
  expect(root.querySelector('.mulligan-confirm')!.props.disabled).toBe(disabled);
}
it.each([0, 1] as const)('real bot start, first=%i: fan identity and token guards survive deal and bot wait', async first => {
  vi.spyOn(ai, 'chooseAction').mockImplementation((_state, _catalog, player) => ({ type: 'mulligan', player, replace: [] }));
  start(first);
  mounted = mountPresentation(); await visualTick();
  const root = mounted.root, original = cards(root), opening = match.value;
  expect(original).toHaveLength(first === 0 ? 4 : 3);
  expect(animationStep.value?.kind).toBe('mulliganDeal');
  const confirm = root.querySelector('.mulligan-confirm')!;
  const oldConfirm = confirm.props.onClick as () => void;
  const deal = animationStep.value!;
  vi.advanceTimersByTime(deal.duration); await visualTick();
  expect(animationBusy.value).toBe(false);
  expectFan(root, original, first === 0);
  if (first === 0) {
    const oldCard = original[0]!.props.onClick as () => void;
    click(original[0]!); oldConfirm();
    expect(match.value).toBe(opening);
    expect(original[0]!.props['aria-pressed']).toBe(false);
    expect(act({ type: 'mulligan', player: 1, replace: [] })).toBe(false);
    vi.advanceTimersByTime(350); await visualTick();
    expect(match.value).toBe(opening); expectFan(root, original, true);
    vi.advanceTimersByTime(400); await visualTick();
    expect(match.value.pendingChoices[0]!.player).toBe(1);
    expectFan(root, original, false);
    expect(visualAnimations.filter(a => original.includes(a.node))).toHaveLength(original.length);
    oldCard(); await visualTick();
    expect(original[0]!.props['aria-pressed']).toBe(false); // Bot dispatch invalidates the captured token.
    click(original[0]!); await visualTick();
    expect(original[0]!.props['aria-pressed']).toBe(true);
  }
  click(confirm); await visualTick();
  expect(match.value.pendingChoices.some(c => c.player === 1)).toBe(false);
  // A callback captured for the opening token cannot answer a restarted match.
  start(first); await visualTick(); const restarted = match.value;
  oldConfirm(); expect(match.value).toBe(restarted);
});
it('hot-seat keeps the next private fan behind handoff and rejects the preceding callback', async () => {
  start(0, 'hot-seat'); mounted = mountPresentation(true); await visualTick();
  const root = mounted.root;
  expect(cards(root)).toHaveLength(0);
  mounted.ready(); await visualTick();
  const player = viewer.value, confirm = root.querySelector('.mulligan-confirm')!;
  click(confirm); await visualTick(); const answered = match.value;
  click(confirm); expect(match.value).toBe(answered);
  await vi.runAllTimersAsync(); await visualTick();
  expect(viewer.value).not.toBe(player); expect(cards(root)).toHaveLength(0);
  mounted.ready(); await visualTick();
  expect(animationStep.value?.kind).toBe('mulliganDeal');
  expect(cards(root)).toHaveLength(match.value.players[viewer.value].hand.length);
  click(confirm); expect(match.value).toBe(answered);
});
