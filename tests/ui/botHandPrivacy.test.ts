import { readFileSync } from 'node:fs';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as ai from '../../src/ai/index';
import { createCardInstance } from '../../src/engine/index';
import HandRow from '../../src/ui/components/HandRow.vue';
import { provideControls } from '../../src/ui/game/controls';
import { act, botHandIntent, goToMenu, inputBusy, lastEvents, match, newMatch,
  skipAnimations, viewer } from '../../src/ui/game/store';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(123456); });
afterEach(() => { goToMenu(); vi.restoreAllMocks(); vi.useRealTimers(); });
async function renderHand() {
  return renderToString(createSSRApp(defineComponent({ setup() {
    provideControls(inputBusy);
    return () => h(HandRow, { side: 'enemy', playerId: 0, cards: [], count: match.value.players[0].hand.length });
  } })));
}
function intent() {
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  act({ type: 'mulligan', player: viewer.value, replace: [] });
  skipAnimations(); vi.runAllTimers();
  const card = createCardInstance(match.value.nextInstanceId++, 'neutral-01');
  match.value.players[0].hand.push(card);
  const position = match.value.players[0].hand.length - 1;
  vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'playCard', player: 0, instanceId: card.instanceId });
  act({ type: 'endTurn', player: viewer.value }); skipAnimations(); vi.advanceTimersByTime(50);
  return { card, position };
}
it('renders only backs and touches the saved position until normal cardPlayed', async () => {
  const { card, position } = intent();
  expect(botHandIntent.value).toEqual({ player: 0, position });
  const html = await renderHand();
  const backs = html.match(/<div class="[^"]*\bcard-back\b[^"]*"[^>]*>/g)!;
  expect(backs).toHaveLength(match.value.players[0].hand.length);
  expect(backs.filter(back => back.includes('bot-touched'))).toEqual([backs[position]]);
  for (const privateValue of ['neutral-01', 'data-cost', 'data-preview-id', 'data-hand-card', 'title=', 'card-view']) {
    expect(html).not.toContain(privateValue);
  }
  expect(html.match(/aria-label="[^"]*"/g)).toEqual(['aria-label="Рука соперника"']);
  expect(lastEvents.value.some(e => e.type === 'cardPlayed')).toBe(false);
  vi.advanceTimersByTime(699); expect(botHandIntent.value).not.toBeNull();
  vi.advanceTimersByTime(1); expect(botHandIntent.value).toBeNull();
  expect(lastEvents.value).toContainEqual(expect.objectContaining({ type: 'cardPlayed', card: expect.objectContaining({ instanceId: card.instanceId }) }));
});
it.each(['menu', 'bot', 'hot-seat'] as const)('clears presentation and old timers on %s', next => {
  intent();
  if (next === 'menu') goToMenu(); else newMatch(next);
  expect(botHandIntent.value).toBeNull();
  skipAnimations(); vi.runAllTimers();
  const fresh = match.value;
  vi.advanceTimersByTime(10_000);
  expect(match.value).toBe(fresh); expect(botHandIntent.value).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});
it('uses variables and transform; reduced motion disables movement and retains subtle emphasis', () => {
  const css = readFileSync('src/ui/styles/hand-row.css', 'utf8');
  expect(css).toMatch(/\.card-back\.bot-touched\s*{[^}]*transform: translate\(var\(--bot-hand-shift-x\), var\(--bot-hand-lift\)\);[^}]*box-shadow: var\(--bot-hand-shadow\)/);
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.card-back { transition: none; }\s*\.card-back\.bot-touched { transform: none; }/);
});
