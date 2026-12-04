import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSSRApp, defineComponent, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import Hero from '../../src/ui/components/Hero.vue';
import BoardRow from '../../src/ui/components/BoardRow.vue';
import HandRow from '../../src/ui/components/HandRow.vue';
import { provideControls } from '../../src/ui/game/controls';
import { presentedHand, presentedPlayers } from '../../src/ui/game/presentation';
import { battleSides } from '../../src/ui/game/view';
import { actions, animationStep, goToMenu, heroes, match, shown, skipAnimations } from '../../src/ui/game/store';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); });
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.useRealTimers(); });
async function render(player: 0 | 1) {
  return renderToString(createSSRApp(defineComponent({ setup() {
    provideControls(ref(false));
    return () => h('div', battleSides(shown.value, actions.value, heroes, player).flatMap(e => [
      h(Hero, { side: e.side, player: e.player, playerId: e.id, hero: e.hero }),
      h(BoardRow, { side: e.side, player: e.id, minions: presentedPlayers.value[e.id]!.board }),
      h(HandRow, { side: e.side, playerId: e.id, cards: presentedHand(e.id, actions.value),
        count: presentedPlayers.value[e.id]!.hand.length }),
    ]));
  } })));
}
it('shows armor in its phase and reserves the next minion only when that packet starts', async () => {
  const f = humanPosition(['warrior-08', 'neutral-01']);
  expect(f.play(0)).toBe(true); expect(f.play(1, { position: 0 })).toBe(true);
  const step = animationStep.value;
  let html = await render(f.player);
  expect(html).toContain('Броня: 8');
  expect(html).not.toContain(`data-character="minion-${f.player}-${f.cards[1]!.instanceId}"`);
  expect(html).toContain(`data-hand-card="${f.cards[1]!.instanceId}"`);
  expect(html).not.toContain(`data-hand-card="${f.cards[0]!.instanceId}"`);
  vi.advanceTimersByTime(step!.duration);
  html = await render(f.player);
  expect(html).toContain('visibility:hidden');
  expect(html).not.toContain(`data-hand-card="${f.cards[1]!.instanceId}"`);
  skipAnimations();
});
it('keeps one inert dead target in its presented row without a second ghost body', async () => {
  const f = humanPosition(['mage-06', 'mage-06']), target = f.summon(f.enemy, 'neutral-13');
  expect(f.play(0, { target })).toBe(true); expect(f.play(1, { target })).toBe(true);
  const html = await render(f.player);
  expect(match.value.players[f.enemy].board).toHaveLength(0);
  expect(html.match(new RegExp(`data-character="minion-${f.enemy}-${target.instanceId}"`, 'g'))).toHaveLength(1);
  expect(html).not.toContain('data-historical-character');
  expect(html).not.toContain(`&quot;instanceId&quot;:${target.instanceId}`);
  skipAnimations();
});
