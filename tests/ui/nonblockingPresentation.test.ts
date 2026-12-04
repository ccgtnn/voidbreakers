import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSSRApp, defineComponent, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import Hero from '../../src/ui/components/Hero.vue';
import BoardRow from '../../src/ui/components/BoardRow.vue';
import HandRow from '../../src/ui/components/HandRow.vue';
import HistoricalCharacters from '../../src/ui/components/HistoricalCharacters.vue';
import { provideControls } from '../../src/ui/game/controls';
import { battleSides } from '../../src/ui/game/view';
import { actions, animationStep, goToMenu, heroes, match, skipAnimations } from '../../src/ui/game/store';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); });
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.useRealTimers(); });
async function render(player: 0 | 1) {
  return renderToString(createSSRApp(defineComponent({ setup() {
    provideControls(ref(false));
    return () => h('div', [
      ...battleSides(match.value, actions.value, heroes, player).flatMap(e => [
        h(Hero, { side: e.side, player: e.player, playerId: e.id, hero: e.hero }),
        h(BoardRow, { side: e.side, player: e.id, minions: e.board }),
        h(HandRow, { side: e.side, playerId: e.id, cards: e.hand, count: e.player.hand.length }),
      ]), h(HistoricalCharacters),
    ]);
  } })));
}
it('renders current armor and a single current hand/board while older packets run', async () => {
  const f = humanPosition(['warrior-08', 'neutral-01']);
  expect(f.play(0)).toBe(true); expect(f.play(1, { position: 0 })).toBe(true);
  const step = animationStep.value;
  let html = await render(f.player);
  expect(html).toContain('Броня: 8');
  expect(html.match(new RegExp(`data-character="minion-${f.player}-${f.cards[1]!.instanceId}"`, 'g'))).toHaveLength(1);
  expect(html).not.toContain(`data-hand-card="${f.cards[1]!.instanceId}"`);
  expect(html).not.toContain(`data-hand-card="${f.cards[0]!.instanceId}"`);
  vi.advanceTimersByTime(step!.duration);
  html = await render(f.player); expect(html).toContain('Броня: 8');
  expect(html).not.toContain('stat-overlay');
  skipAnimations();
});
it('renders a killed historical target as a noninteractive exact-id body without reintroducing it into the live row', async () => {
  const f = humanPosition(['mage-06', 'mage-06']), target = f.summon(f.enemy, 'neutral-13');
  expect(f.play(0, { target })).toBe(true); expect(f.play(1, { target })).toBe(true);
  const html = await render(f.player);
  expect(match.value.players[f.enemy].board).toHaveLength(0);
  expect(html).toContain('data-historical-character');
  expect(html).toContain(`data-character="minion-${f.enemy}-${target.instanceId}"`);
  expect(html).not.toContain(`data-token="${target.instanceId}"`);
  const ghost = html.slice(html.indexOf('data-historical-character'));
  expect(ghost).not.toContain('data-input'); expect(ghost).not.toContain('<button');
  skipAnimations();
});
it('keeps a snapshot body mounted but invisible until a later dispatch removes its live identity', async () => {
  const f = humanPosition(['mage-06']), attacker = f.summon(f.player);
  expect((await render(f.player))).not.toContain('data-historical-key');
  const { act } = await import('../../src/ui/game/store');
  expect(act({ type: 'attack', player: f.player, attacker, defender: { kind: 'hero', player: f.enemy } })).toBe(true);
  const active = animationStep.value;
  let html = await render(f.player);
  expect(html).toContain('historical-current');
  expect(html).toContain(`data-historical-key="minion-${f.player}-${attacker.instanceId}"`);
  expect(f.play(0, { target: attacker })).toBe(true); expect(animationStep.value).toBe(active);
  html = await render(f.player);
  expect(html).not.toContain('historical-current');
  expect(html).toContain(`data-historical-key="minion-${f.player}-${attacker.instanceId}"`);
  expect(html).not.toContain(`data-token="${attacker.instanceId}"`);
  skipAnimations();
});
