import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, animationBusy, animationStep, goToMenu, match, newMatch, shownViewer, viewer } from '../../src/ui/game/store';
import { mountPresentation, visualTick } from './presentationRenderer';
import { stubVisualEnvironment, visualAnimations } from './presentationHost';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

let mounted: ReturnType<typeof mountPresentation> | undefined;
beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); stubVisualEnvironment(); });
afterEach(async () => {
  mounted?.app.unmount(); mounted = undefined; goToMenu(); await visualTick();
  expect(vi.getTimerCount()).toBe(0); visualAnimations.length = 0;
  setAllSpeeds(.4); vi.unstubAllGlobals(); vi.useRealTimers();
});
async function mount(handoff = false) { mounted = mountPresentation(handoff); await visualTick(); return mounted.root; }
async function phase() { vi.advanceTimersByTime(animationStep.value!.duration); await visualTick(); }
it('keeps a removed source through aim, healing and the following projectile without remounting', async () => {
  const f = humanPosition(['neutral-12', 'mage-06']); f.owner.hero.damage = 5;
  const root = await mount();
  expect(f.play(0, { position: 0, target: { kind: 'hero', player: f.player } })).toBe(true);
  await visualTick(); await phase();
  expect(animationStep.value?.kind).toBe('battlecryAim');
  const id = f.cards[0]!.instanceId, selector = `[data-character="minion-${f.player}-${id}"]`;
  const node = root.querySelector(selector)!;
  expect(f.play(1, { target: { kind: 'minion', player: f.player, instanceId: id } })).toBe(true);
  await visualTick(); expect(match.value.players[f.player].board).toHaveLength(0);
  expect(root.querySelector(selector)).toBe(node); expect(node.props['data-input']).toBeUndefined();
  await phase(); expect(animationStep.value?.kind).toBe('impact');
  expect(root.querySelector(selector)).toBe(node); expect(node.visible()).toBe(true);
  await phase(); expect(animationStep.value?.kind).toBe('projectile');
  expect(root.querySelector(selector)).toBe(node); expect(node.visible()).toBe(true);
});
it('reveals a transformed identity in its phase at the original slot, preserving neighbours', async () => {
  const f = humanPosition(['mage-06', 'warrior-08', 'mage-06']);
  f.summon(f.enemy); const target = f.summon(f.enemy, 'neutral-13'); f.summon(f.enemy);
  const original = match.value.players[f.enemy].board[1]!;
  original.triggers.push({ source: target, sourceType: 'minion', once: true,
    ability: { trigger: { on: 'damaged', who: 'source' },
      effects: [{ type: 'transform', target: 'source', cardId: 'neutral-09' }] } });
  const root = await mount();
  const old = root.querySelector(`[data-character="minion-${f.enemy}-${target.instanceId}"]`)!;
  const neighbour = root.querySelectorAll('[data-token]')[0]!;
  expect(f.play(0, { target })).toBe(true); expect(f.play(1)).toBe(true); await visualTick();
  const next = match.value.players[f.enemy].board[1]!;
  const nextRef = { kind: 'minion' as const, player: f.enemy, instanceId: next.instanceId };
  expect(f.play(2, { target: nextRef })).toBe(false);
  expect(root.querySelector(`[data-character="minion-${f.enemy}-${target.instanceId}"]`)).toBe(old);
  expect(root.querySelector(`[data-character="minion-${f.enemy}-${next.instanceId}"]`)).toBeNull();
  while (animationStep.value?.kind !== 'transform') await phase();
  const replacement = root.querySelector(`[data-character="minion-${f.enemy}-${next.instanceId}"]`)!;
  expect(replacement.visible()).toBe(true); expect(root.querySelectorAll('[data-token]')[0]).toBe(neighbour);
  expect(root.querySelectorAll('[data-token]')[1]!.props['data-token']).toBe(next.instanceId);
  expect(root.querySelectorAll('[data-token]')).toHaveLength(3);
  expect(f.play(2, { target: nextRef })).toBe(true);
});
it('shows a targeted buff once at its snapshot boundary, without an early final attack', async () => {
  const f = humanPosition(['paladin-02', 'warrior-08']), target = f.summon(f.player);
  const root = await mount();
  const selector = `[data-character="minion-${f.player}-${target.instanceId}"]`;
  const token = root.querySelector(selector)!;
  const attack = () => Number(token.querySelector('[attack]')!.props.attack);
  const before = attack();
  expect(f.play(0, { target })).toBe(true); expect(f.play(1)).toBe(true); await visualTick();
  expect(attack()).toBe(before); expect(animationStep.value?.kind).toBe('projectile');
  await phase(); expect(attack()).toBe(before + 3);
  expect(animationStep.value?.kind).toBe('armor');
  expect(root.querySelector(selector)).toBe(token);
});
it('keeps the next hot-seat hand private until the whole FIFO and explicit ready', async () => {
  const f = humanPosition(['warrior-08', 'warrior-08']); const root = await mount();
  expect(f.play(0)).toBe(true); expect(f.play(1)).toBe(true);
  expect(act({ type: 'endTurn', player: f.player })).toBe(true); await visualTick();
  expect(viewer.value).not.toBe(shownViewer.value);
  expect(root.querySelectorAll('[data-hand-card]')).toHaveLength(1); // old, already consumed second spell
  let count = 0;
  while (animationBusy.value && count++ < 20) await phase();
  expect(animationBusy.value).toBe(false);
  expect(root.querySelectorAll('[data-hand-card]')).toHaveLength(0);
  mounted!.ready(); await visualTick();
  expect(root.querySelectorAll('[data-hand-card]').length).toBeGreaterThan(0);
});
it('unmount before the pending nextTick creates no WAAPI and clears every phase lease', async () => {
  const f = humanPosition(['neutral-09']); await mount();
  expect(f.play(0, { position: 0 })).toBe(true);
  mounted!.app.unmount(); mounted = undefined; await visualTick();
  expect(visualAnimations).toHaveLength(0); expect(animationBusy.value).toBe(false);
  newMatch('hot-seat'); await visualTick(); expect(animationBusy.value).toBe(false);
});

it('maps a displayed insertion gap to current neighbours while a prior summon waits', async () => {
  const f = humanPosition(['warrior-08', 'neutral-09', 'neutral-05']);
  const first = f.summon(f.player), second = f.summon(f.player);
  const root = await mount();
  expect(f.play(0)).toBe(true); expect(f.play(1, { position: 0 })).toBe(true); await visualTick();
  mounted!.input({ kind: 'card', instanceId: f.cards[2]!.instanceId }); await visualTick();
  expect(root.querySelectorAll('[data-token]').map(n => n.props['data-token'])).toEqual([first.instanceId, second.instanceId]);
  // Current row is [pending, first, second]; the displayed middle gap must mean engine position 2.
  expect(root.querySelectorAll('.position-gap').map(n => n.props['data-position'])).toEqual([1, 2, 3]);
  const middle = root.querySelector('[data-position="2"]')!;
  (middle.props.onClick as (e: object) => void)({ button: 0, stopPropagation() {} });
  expect(match.value.players[f.player].board.map(m => m.instanceId)).toEqual([
    f.cards[1]!.instanceId, first.instanceId, f.cards[2]!.instanceId, second.instanceId,
  ]);
});
