import { afterEach, expect, it, vi } from 'vitest';
import { createCardInstance } from '../../src/engine/index';
import * as store from '../../src/ui/game/store';
import { preplacement } from '../../src/ui/game/preplacement';
import { humanPosition } from './nonblockingFixture';
import { mountPresentation, visualTick } from './presentationRenderer';
import { opacity, stubVisualEnvironment, visualAnimations } from './presentationHost';
import { setAllSpeeds } from './speedFixture';

let mounted: ReturnType<typeof mountPresentation> | undefined;
afterEach(async () => {
  mounted?.app.unmount(); mounted = undefined; store.goToMenu(); await visualTick();
  expect(vi.getTimerCount()).toBe(0); visualAnimations.length = 0;
  setAllSpeeds(.4); vi.unstubAllGlobals(); vi.useRealTimers();
});
const cases = [false, true].flatMap(reduced => [.1, .4, 1].flatMap(speed =>
  ['ordinary', 'preplacement'].map(path => ({ reduced, speed, path }))));
it.each(cases)('$path gradually morphs real views at speed=$speed reduced=$reduced', async ({ path, speed, reduced }) => {
  vi.useFakeTimers(); stubVisualEnvironment(reduced); setAllSpeeds(speed);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.assign(document, { fonts: { ready: Promise.resolve() } });
  const f = humanPosition([path === 'ordinary' ? 'neutral-09' : 'neutral-12']);
  mounted = mountPresentation(false, false, true); await visualTick();
  mounted.input({ kind: 'card', instanceId: f.cards[0]!.instanceId });
  mounted.input({ kind: 'position', position: 0 }); await visualTick();
  const root = mounted.root, flight = visualAnimations.find(a => a.node.matches('[data-cast]'))!;
  const card = visualAnimations.find(a => a.node.matches('.landing-card'))!;
  const token = visualAnimations.find(a => a.node.matches('.landing-token'))!;
  const body = root.querySelector(`[data-character="minion-${f.player}-${f.cards[0]!.instanceId}"]`)!;
  expect(card.node.querySelector('.card-view')).not.toBeNull();
  expect(token.node.querySelector('.minion-token')).not.toBeNull();
  const duration = Number(flight.options.duration);
  expect(duration).toBeCloseTo(450 * (reduced ? .2 : 1) / speed);
  expect(opacity(card)).toBe(1); expect(opacity(token)).toBe(0); expect(body.visible()).toBe(false);
  vi.advanceTimersByTime(duration * .45);
  expect(opacity(card)).toBeGreaterThan(0); expect(opacity(card)).toBeLessThan(1);
  expect(opacity(token)).toBeGreaterThan(0); expect(opacity(token)).toBeLessThan(1);
  vi.advanceTimersByTime(duration * .3);
  expect(opacity(card)).toBe(0); expect(opacity(token)).toBe(1); expect(body.visible()).toBe(false);
  const dust = visualAnimations.find(a => a.node.matches('.landing-dust'))!;
  expect(opacity(dust)).toBeCloseTo(0); // Contact, never an early airborne burst.
  if (reduced) {
    expect(flight.frames.every(frame => !('transform' in frame))).toBe(true);
    expect(flight.node.style.left).toBe('300px'); expect(flight.node.style.top).toBe('420px');
  } else {
    expect(flight.frames.at(-1)?.transform).toBe(flight.frames.at(-2)?.transform);
    expect(flight.frames.at(-1)?.transform).toContain('scale(1,1.4)');
  }
  vi.advanceTimersByTime(duration * .25 + 1); await visualTick();
  expect(root.querySelector('[data-cast]')).toBeNull();
  expect(root.querySelectorAll('.landing-token')).toHaveLength(0);
  expect(root.querySelectorAll('.minion-token').filter(n => n.visible())).toHaveLength(1);
  expect(body.visible()).toBe(true);
  if (path === 'preplacement') expect(preplacement.value?.landed).toBe(true);
});

it.each(['reset', 'unmount'])('%s removes morph layers and ignores captured completion', async end => {
  vi.useFakeTimers(); stubVisualEnvironment(); setAllSpeeds(1);
  const f = humanPosition(['neutral-12']);
  mounted = mountPresentation(); await visualTick();
  mounted.input({ kind: 'card', instanceId: f.cards[0]!.instanceId });
  mounted.input({ kind: 'position', position: 0 }); await visualTick();
  vi.advanceTimersByTime(200);
  const root = mounted.root, late = visualAnimations.map(a => a.animation.onfinish);
  if (end === 'reset') store.goToMenu();
  else { mounted.app.unmount(); mounted = undefined; }
  await visualTick(); late.forEach(fn => fn?.()); await visualTick();
  expect(preplacement.value).toBeUndefined();
  expect(root.querySelector('.landing-token')).toBeNull();
  expect(visualAnimations.every(a => a.animation.playState === 'idle')).toBe(true);
});

it.each([false, true])('bot reveal hands a real card to the same morph, reduced=%s', async reduced => {
  vi.useFakeTimers(); stubVisualEnvironment(reduced); setAllSpeeds(1);
  store.newMatch('bot'); store.skipAnimations(); vi.runAllTimers();
  store.act({ type: 'mulligan', player: store.viewer.value, replace: [] });
  store.skipAnimations(); vi.runAllTimers();
  const state = store.match.value, player = store.botPlayer.value!;
  state.activePlayer = player;
  state.players[player].manaCrystals = 10; state.players[player].manaSpent = 0;
  state.players[player].board = [];
  const card = createCardInstance(state.nextInstanceId++, 'neutral-09');
  state.players[player].hand = [card];
  mounted = mountPresentation(); await visualTick();
  expect(store.act({ type: 'playCard', player, instanceId: card.instanceId, position: 0 }, 'bot')).toBe('applied');
  await visualTick(); expect(store.animationStep.value?.kind).toBe('castShow');
  vi.advanceTimersByTime(store.animationStep.value!.duration); await visualTick();
  expect(store.animationStep.value?.kind).toBe('summon');
  const cardMorph = visualAnimations.find(a => a.node.matches('.landing-card'))!;
  const tokenMorph = visualAnimations.find(a => a.node.matches('.landing-token'))!;
  expect(opacity(cardMorph)).toBe(1); expect(opacity(tokenMorph)).toBe(0);
  const duration = Number(cardMorph.options.duration);
  vi.advanceTimersByTime(duration * .45);
  expect(opacity(cardMorph)).toBeGreaterThan(0); expect(opacity(cardMorph)).toBeLessThan(1);
  expect(opacity(tokenMorph)).toBeGreaterThan(0); expect(opacity(tokenMorph)).toBeLessThan(1);
  vi.advanceTimersByTime(duration * .55 + 1); await visualTick();
  expect(mounted.root.querySelector('.landing-token')).toBeNull();
  expect(mounted.root.querySelector(`[data-character="minion-${player}-${card.instanceId}"]`)!.visible()).toBe(true);
});
