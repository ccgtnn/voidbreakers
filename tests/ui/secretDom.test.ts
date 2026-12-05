import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createCardInstance, createEffectApi } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { act, animationBusy, animationStep, goToMenu, lastEvents, match, newMatch, shownViewer,
  skipAnimations, viewer } from '../../src/ui/game/store';
import { humanPosition } from './nonblockingFixture';
import { mountPresentation, visualTick } from './presentationRenderer';
import { stubVisualEnvironment, visualAnimations, VisualNode } from './presentationHost';
import { setAllSpeeds } from './speedFixture';
import * as ai from '../../src/ai/index';

let mounted: ReturnType<typeof mountPresentation> | undefined;
const dump = (node: VisualNode): string => JSON.stringify(node.props) + node.text + node.children.map(dump).join('');
const privateText = /hunter-05|Резонансная мина|cards\/hunter\/05\.webp/;
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(123456); setAllSpeeds(1); stubVisualEnvironment();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.assign(document, { fonts: { ready: Promise.resolve() }, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('getComputedStyle', () => ({ width: '100', height: '140', paddingTop: '0', paddingBottom: '0',
    transform: 'none', getPropertyValue: (name: string) => name === '--history-inset' ? '0' : name === '--history-gap' ? '6' : '100' }));
});
afterEach(async () => {
  mounted?.app.unmount(); mounted = undefined; goToMenu(); await visualTick();
  expect(vi.getTimerCount()).toBe(0); visualAnimations.length = 0;
  setAllSpeeds(.4); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});
async function mount(handoff = false) {
  mounted = mountPresentation(handoff, false, true, true); await visualTick(); return mounted.root;
}
async function phase() { vi.advanceTimersByTime(animationStep.value!.duration); await visualTick(); }
async function drain() { for (let i = 0; animationBusy.value && i < 30; i++) await phase(); expect(animationBusy.value).toBe(false); }
const click = (node: VisualNode) => (node.props.onClick as (e: object) => void)({ stopPropagation() {} });

it('hot-seat own preview is removed from DOM at handoff and stays hidden to the new viewer', async () => {
  const f = humanPosition(['hunter-05']); const root = await mount();
  expect(f.play(0)).toBe(true); await visualTick();
  const token = root.querySelector('button.secret-token')!;
  expect(token.props['aria-label']).toContain('Резонансная мина');
  click(token); await visualTick(); expect(root.querySelector('.secret-preview')).not.toBeNull();
  (root.querySelector('.secret-tokens')!.props.onPointerleave as (e: object) => void)({ pointerType: 'touch' });
  await visualTick(); expect(root.querySelector('.secret-preview')).not.toBeNull();
  expect(dump(root.querySelector('.secret-preview')!)).toContain('cards/hunter/05.webp');
  expect(act({ type: 'endTurn', player: f.player })).toBe(true);
  await drain(); expect(shownViewer.value).toBe(f.enemy);
  expect(dump(root)).not.toMatch(privateText);
  expect(root.querySelector('button.secret-token')).toBeNull();
  expect(root.querySelector('span.secret-token')!.props['aria-label']).toBe('Неизвестный секрет');
  mounted!.ready(); await visualTick(); expect(dump(root)).not.toMatch(privateText);
});
it('hides known own secrets behind Я готов, including art and accessible labels', async () => {
  const f = humanPosition(['hunter-05']); expect(f.play(0)).toBe(true); skipAnimations();
  const root = await mount(true); expect(dump(root)).not.toMatch(privateText);
  mounted!.ready(); await visualTick();
  const token = root.querySelector('button.secret-token')!;
  expect(token.props['aria-label']).toContain('Резонансная мина');
  click(token); await visualTick(); expect(dump(root)).toMatch(privateText);
});
it('future match reveal waits for FIFO; history reveals it after playback and reset clears it', async () => {
  const f = humanPosition(['hunter-05']); expect(f.play(0)).toBe(true); skipAnimations();
  expect(act({ type: 'endTurn', player: f.player })).toBe(true); skipAnimations();
  const enemy = match.value.players[f.enemy]; enemy.hand = []; enemy.manaCrystals = 10;
  const armor = createCardInstance(match.value.nextInstanceId++, 'warrior-08'); enemy.hand.push(armor);
  createEffectApi(match.value, catalog, []).summon(f.enemy, 'hunter-14');
  const attacker = enemy.board.at(-1)!; attacker.summonedOnTurn = 0;
  const root = await mount();
  expect(act({ type: 'playCard', player: f.enemy, instanceId: armor.instanceId })).toBe(true);
  expect(act({ type: 'attack', player: f.enemy,
    attacker: { kind: 'minion', player: f.enemy, instanceId: attacker.instanceId }, defender: { kind: 'hero', player: f.player } })).toBe(true);
  await visualTick(); expect(match.value.players[f.player].secrets).toEqual([]);
  expect(dump(root)).not.toMatch(privateText); expect(root.querySelector('span.secret-token')).not.toBeNull();
  await phase(); expect(animationStep.value?.kind).toBe('attack'); expect(dump(root)).not.toMatch(privateText);
  await phase(); expect(animationStep.value?.items[0]?.event.type).toBe('secretRevealed');
  expect(root.querySelector('span.secret-token')).toBeNull();
  expect(dump(root.querySelector('.cast-effect')!)).toMatch(privateText);
  expect(root.querySelectorAll('.history-icon').some(n => dump(n).match(privateText))).toBe(false);
  await drain();
  const reveal = root.querySelectorAll('.history-icon').find(n => String(n.props['aria-label']).startsWith('Секрет раскрыт:'))!;
  expect(reveal.props['aria-label']).toContain('Резонансная мина');
  click(reveal); await visualTick();
  expect(dump(root.querySelector('.history-preview')!)).toContain('cards/hunter/05.webp');
  goToMenu(); await visualTick(); expect(dump(root)).not.toMatch(privateText);
  expect(animationBusy.value).toBe(false);
});
it('bot installation never exposes its name or art in card show, history or tooltips', async () => {
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
  skipAnimations(); vi.runAllTimers();
  vi.spyOn(ai, 'chooseAction').mockImplementation(state => ({ type: 'endTurn', player: state.activePlayer }));
  const bot = match.value.players[0];
  for (const p of match.value.players) { p.hand = []; p.board = []; }
  bot.manaCrystals = 10; bot.manaSpent = 0;
  const card = createCardInstance(match.value.nextInstanceId++, 'hunter-05'); bot.hand.push(card);
  const root = await mount();
  expect(act({ type: 'endTurn', player: viewer.value })).toBe(true); skipAnimations();
  expect(act({ type: 'playCard', player: 0, instanceId: card.instanceId }, 'bot')).toBe('applied');
  await visualTick(); expect(lastEvents.value.some(e => e.type === 'secretSet')).toBe(true);
  expect(animationStep.value?.kind).toBe('secretSet'); expect(dump(root)).not.toMatch(privateText);
  await phase(); expect(root.querySelectorAll('.history-icon')).toHaveLength(1);
  const entry = root.querySelector('.history-icon')!;
  expect(entry.props['aria-label']).toBe('Секрет установлен');
  click(entry); await visualTick(); expect(root.querySelector('.history-preview')).toBeNull();
  expect(dump(root)).not.toMatch(privateText);
});
it('unmount cancels reveal WAAPI, FIFO and late callbacks', async () => {
  const f = humanPosition(['hunter-05']); expect(f.play(0)).toBe(true); skipAnimations();
  expect(act({ type: 'endTurn', player: f.player })).toBe(true); skipAnimations();
  const ref = f.summon(f.enemy, 'hunter-14'); const root = await mount();
  expect(act({ type: 'attack', player: f.enemy, attacker: ref, defender: { kind: 'hero', player: f.player } })).toBe(true);
  await visualTick(); await phase(); expect(animationStep.value?.kind).toBe('castShow');
  expect(root.querySelector('.cast-effect')).not.toBeNull();
  const running = visualAnimations.filter(a => a.node.matches('.cast-effect')).map(a => a.animation);
  expect(running.length).toBeGreaterThan(0);
  mounted!.app.unmount(); mounted = undefined;
  expect(running.every(a => a.playState === 'idle')).toBe(true);
  expect(animationBusy.value).toBe(false); goToMenu(); vi.runAllTimers();
  expect(animationStep.value).toBeUndefined();
});
