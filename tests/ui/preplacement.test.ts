import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import SettingsPanel from '../../src/ui/components/SettingsPanel.vue';
import { settingsOpen } from '../../src/ui/game/settingsPanelState';
import { mountSettings } from './settingsFixture';
import * as engine from '../../src/engine/index';
import * as store from '../../src/ui/game/store';
import { preplacement } from '../../src/ui/game/preplacement';
import { turnExpired } from '../../src/ui/game/turnTimerState';
import { humanPosition } from './nonblockingFixture';
import { mountPresentation, visualTick } from './presentationRenderer';
import { stubVisualEnvironment, visualAnimations, VisualNode } from './presentationHost';
import { setAllSpeeds } from './speedFixture';

let mounted: ReturnType<typeof mountPresentation> | undefined;
let windowEvents: Map<string, EventListener>;
beforeEach(() => {
  vi.useFakeTimers(); setAllSpeeds(1); stubVisualEnvironment();
  windowEvents = new Map();
  Object.assign(window, { addEventListener: (name: string, fn: EventListener) => windowEvents.set(name, fn),
    removeEventListener: (name: string) => windowEvents.delete(name) });
  vi.stubGlobal('Element', VisualNode);
});
afterEach(async () => {
  mounted?.app.unmount(); mounted = undefined; store.goToMenu(); await visualTick();
  expect(preplacement.value).toBeUndefined(); expect(vi.getTimerCount()).toBe(0);
  visualAnimations.length = 0; setAllSpeeds(.4); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});
async function setup(reduced = false, ids = ['neutral-12']) {
  window.matchMedia = (() => ({ matches: reduced })) as unknown as typeof window.matchMedia;
  const f = humanPosition(ids); f.owner.hero.damage = 5;
  mounted = mountPresentation(false, true); await visualTick();
  const root = mounted.root, scene = root.querySelector('.battle-scene')!;
  let under: VisualNode | null = null;
  Object.assign(document, { elementFromPoint: () => under });
  const send = (name: string, target: VisualNode, x = 500, y = 470) => {
    under = target;
    const event = { target, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true,
      button: 0, detail: 1, preventDefault() {}, stopImmediatePropagation() {}, cancelable: true };
    (name === 'pointerdown' || name === 'click' ? scene.listeners : windowEvents).get(name)?.(event as unknown as Event);
  };
  const click = (node: VisualNode) => {
    send('pointerdown', node); send('pointerup', node); send('click', node);
    const handler = node.props.onClick as ((event: object) => void) | undefined;
    handler?.({ button: 0, stopPropagation() {} });
  };
  const hand = () => root.querySelector(`[data-hand-card="${f.cards[0]!.instanceId}"]`)!;
  const body = () => root.querySelector(`[data-character="minion-${f.player}-${f.cards[0]!.instanceId}"]`)!;
  const target = () => root.querySelector(`[data-character="hero-${f.player}-"]`)!;
  return { ...f, root, scene, send, click, hand, body, target };
}
it.each([false, true])('click placement lands before player aim and dispatch, reduced=%s', async reduced => {
  const f = await setup(reduced), before = store.match.value;
  const dispatch = vi.spyOn(engine, 'dispatch');
  f.click(f.hand()); await visualTick();
  f.click(f.root.querySelector('[data-position="0"]')!); await visualTick();
  expect(preplacement.value?.landed).toBe(false);
  const token = f.body(); expect(token.visible()).toBe(false);
  expect(f.hand()).toBeNull(); expect(f.root.querySelector('[origin]')).toBeNull();
  f.click(f.target()); expect(dispatch).not.toHaveBeenCalled();
  expect(store.match.value).toBe(before); expect(f.owner.manaSpent).toBe(0); expect(f.owner.board).toHaveLength(0);
  const duration = preplacement.value!.step.duration;
  vi.advanceTimersByTime(duration - 1); await visualTick(); expect(preplacement.value?.landed).toBe(false);
  vi.advanceTimersByTime(1); await visualTick();
  expect(preplacement.value?.landed).toBe(true); expect(f.body()).toBe(token); expect(token.visible()).toBe(true);
  const arrow = f.root.querySelector('[origin]')!;
  expect(arrow.props.origin).toEqual({ x: 350, y: 470 });
  f.send('pointermove', f.target(), 750, 250); await visualTick();
  expect(f.root.querySelector('[origin]')!.props.end).toEqual({ x: 350, y: 470 }); // snapped to target
  f.click(f.target()); await visualTick();
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(dispatch.mock.calls[0]![1]).toMatchObject({ type: 'playCard', position: 0, target: { kind: 'hero', player: f.player } });
  expect(store.match.value.players[f.player].manaSpent).toBe(3);
  expect(f.body()).toBe(token); expect(token.visible()).toBe(true);
  expect(f.root.querySelector('[origin]')).toBeNull();
  expect(visualAnimations.filter(a => a.node.matches('[data-cast]'))).toHaveLength(1);
  vi.advanceTimersByTime(0); await visualTick();
  expect(store.animationStep.value?.kind).toBe('impact'); expect(f.body()).toBe(token);
  vi.advanceTimersByTime(500); await visualTick(); expect(f.body()).toBe(token);
});
it('drag uses pointer input to place, then a second gesture chooses the target once', async () => {
  const f = await setup(), dispatch = vi.spyOn(engine, 'dispatch');
  f.send('pointerdown', f.hand(), 400, 600);
  f.send('pointermove', f.scene, 500, 300);
  f.send('pointerup', f.scene, 500, 300); await visualTick();
  expect(preplacement.value).toBeDefined(); expect(dispatch).not.toHaveBeenCalled();
  vi.advanceTimersByTime(preplacement.value!.step.duration); await visualTick();
  f.send('pointerdown', f.body(), 350, 470);
  f.send('pointermove', f.target(), 700, 200);
  f.send('pointerup', f.target(), 700, 200); await visualTick();
  expect(dispatch).toHaveBeenCalledTimes(1); expect(store.match.value.players[f.player].board).toHaveLength(1);
});
it.each(['escape', 'empty', 'timeout', 'reset', 'unmount'] as const)('%s cancels placement and invalidates late completion', async kind => {
  const f = await setup(), before = store.match.value, dispatch = vi.spyOn(engine, 'dispatch');
  mounted!.input({ kind: 'card', instanceId: f.cards[0]!.instanceId });
  mounted!.input({ kind: 'position', position: 0 }); await visualTick();
  const late = visualAnimations.find(a => a.node.matches('[data-cast]'))!.animation.onfinish;
  if (kind === 'escape') windowEvents.get('keydown')?.({ key: 'Escape' } as KeyboardEvent);
  if (kind === 'empty') mounted!.input({ kind: 'cancel' });
  if (kind === 'timeout') turnExpired.value = true;
  if (kind === 'reset') { store.newMatch('hot-seat'); dispatch.mockClear(); }
  if (kind === 'unmount') { mounted!.app.unmount(); mounted = undefined; }
  await visualTick(); late?.(); await visualTick();
  expect(preplacement.value).toBeUndefined(); expect(dispatch).not.toHaveBeenCalled();
  if (kind !== 'reset') { expect(store.match.value).toBe(before); expect(f.owner.manaSpent).toBe(0); }
  if (kind === 'escape' || kind === 'empty' || kind === 'timeout') expect(f.hand()).not.toBeNull();
});
it('invalid and stale targets never dispatch or spend, and reset removes a landed token', async () => {
  const f = await setup(), dispatch = vi.spyOn(engine, 'dispatch');
  mounted!.input({ kind: 'card', instanceId: f.cards[0]!.instanceId });
  mounted!.input({ kind: 'position', position: 0 }); await visualTick();
  vi.advanceTimersByTime(450); await visualTick();
  mounted!.input({ kind: 'character', ref: { kind: 'minion', player: f.enemy, instanceId: -1 } });
  store.act({ type: 'endTurn', player: f.player }); dispatch.mockClear();
  f.click(f.target()); expect(dispatch).not.toHaveBeenCalled(); expect(f.owner.manaSpent).toBe(0);
   store.newMatch('hot-seat'); await visualTick(); expect(preplacement.value).toBeUndefined();
});

it('waits for actual WAAPI completion after its nominal landing time', async () => {
  const f = await setup(), dispatch = vi.spyOn(engine, 'dispatch');
  mounted!.input({ kind: 'card', instanceId: f.cards[0]!.instanceId });
  mounted!.input({ kind: 'position', position: 0 }); await visualTick();
  const flight = visualAnimations.find(a => a.node.matches('[data-cast]'))!.animation;
  flight.pause(); vi.advanceTimersByTime(1000); await visualTick();
  expect(preplacement.value?.landed).toBe(false); expect(f.root.querySelector('[origin]')).toBeNull();
  f.click(f.target()); expect(dispatch).not.toHaveBeenCalled();
  flight.play(); vi.advanceTimersByTime(450); await visualTick();
  expect(preplacement.value?.landed).toBe(true); expect(f.root.querySelector('[origin]')).not.toBeNull();
});
it('hands off a preplaced body while an older packet still plays without blocking input', async () => {
  const f = await setup(false, ['neutral-12', 'mage-06']);
  expect(f.play(1, { target: { kind: 'hero', player: f.enemy } })).toBe(true); await visualTick();
  f.click(f.hand()); await visualTick(); f.click(f.root.querySelector('[data-position="0"]')!); await visualTick();
  const token = f.body(), dispatch = vi.spyOn(engine, 'dispatch');
  vi.advanceTimersByTime(350); await visualTick(); vi.advanceTimersByTime(100); await visualTick();
  expect(preplacement.value?.landed).toBe(true); expect(store.animationStep.value?.kind).toBe('impact');
  f.click(f.target()); await visualTick();
  expect(dispatch).toHaveBeenCalledTimes(1); expect(f.body()).toBe(token); expect(token.visible()).toBe(true);
  expect(store.committedPlacements.value).toHaveLength(1); expect(f.hand()).toBeNull();
  vi.advanceTimersByTime(400); await visualTick(); vi.advanceTimersByTime(300); await visualTick();
  vi.advanceTimersByTime(0); await visualTick();
  expect(f.body()).toBe(token); expect(token.visible()).toBe(true);
  expect(f.root.querySelector('[origin]')).toBeNull();
  expect(visualAnimations.filter(a => a.node.matches('[data-cast]'))).toHaveLength(1);
});
it('keeps an untargeted minion on its ordinary one-dispatch landing path', async () => {
  const f = await setup(false, ['neutral-09']), dispatch = vi.spyOn(engine, 'dispatch');
  f.click(f.hand()); await visualTick(); f.click(f.root.querySelector('[data-position="0"]')!); await visualTick();
  expect(preplacement.value).toBeUndefined(); expect(dispatch).toHaveBeenCalledTimes(1);
  expect(f.body().visible()).toBe(false); expect(store.animationStep.value?.kind).toBe('summon');
  vi.advanceTimersByTime(450); await visualTick(); expect(f.body().visible()).toBe(true);
});

it.each([
  { finish: 'land', fifo: false }, { finish: 'cancel', fifo: false },
  { finish: 'land', fifo: true }, { finish: 'cancel', fifo: true },
])('blocks settings during flight, then respects FIFO after $finish (FIFO=$fifo)', async ({ finish, fifo }) => {
  const f = await setup(false, ['neutral-12', 'mage-06']), settings = mountSettings();
  try {
    if (fifo) { expect(f.play(1, { target: { kind: 'hero', player: f.enemy } })).toBe(true); await visualTick(); }
    f.click(f.hand()); await visualTick(); f.click(f.root.querySelector('[data-position="0"]')!); await visualTick();
    const disabled = async () => (await renderToString(createSSRApp(SettingsPanel)))
      .match(/<button[^>]*>/)?.[0]?.includes('disabled');
    expect(preplacement.value?.landed).toBe(false);
    expect(store.canOpenSettings.value).toBe(false); expect(await disabled()).toBe(true);
    expect(store.inputBusy.value).toBe(false); // No extra game-input lock.
    await settings.api.show(); expect(settingsOpen.value).toBe(false);
    expect(settings.closeFocus).not.toHaveBeenCalled(); expect(preplacement.value).toBeDefined();
    if (finish === 'land') { vi.advanceTimersByTime(450); await visualTick(); expect(preplacement.value?.landed).toBe(true); }
    else { mounted!.input({ kind: 'cancel' }); await visualTick(); expect(preplacement.value).toBeUndefined(); }
    expect(store.canOpenSettings.value).toBe(!fifo); expect(await disabled()).toBe(fifo);
    if (fifo) {
      expect(store.animationBusy.value).toBe(true);
      await settings.api.show(); expect(settingsOpen.value).toBe(false);
      store.skipAnimations(); await visualTick();
    }
    expect(store.canOpenSettings.value).toBe(true); expect(await disabled()).toBe(false);
    await settings.api.show(); expect(settingsOpen.value).toBe(true);
    expect(settings.closeFocus).toHaveBeenCalledOnce();
  } finally { settings.app.unmount(); }
});
