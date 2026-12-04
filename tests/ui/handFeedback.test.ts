import { readFileSync } from 'node:fs';
import { createSSRApp, defineComponent, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, it } from 'vitest';
import { getDeck } from '../../src/content/index';
import { createCardInstance, createMatchState, createMinion, createStat, dispatch,
  legalActions, type MatchState } from '../../src/engine/index';
import CardView from '../../src/ui/components/CardView.vue';
import StatBadge from '../../src/ui/components/StatBadge.vue';
import HandRow from '../../src/ui/components/HandRow.vue';
import { catalog } from '../../src/ui/game/catalog';
import { provideControls } from '../../src/ui/game/controls';
import { handCard } from '../../src/ui/game/selectors';

it.each([
  [2, 3, 'increased'], [4, 3, 'decreased'], [3, 3, 'base'],
  [0, 3, 'increased'], [0, 0, 'base'], [1, 0, 'decreased'],
])('cost %i with base %i has color %s in CardView', async (cost, base, color) => {
  const card = { ...catalog.get('warrior-01')!, cost: base };
  const html = await renderToString(createSSRApp(CardView, { card, cost }));
  expect(html).toContain(`badge-cost stat-${color}`);
  expect(html).toContain(`Стоимость: ${cost}`);
});

it.each(['attack', 'health', 'durability'] as const)('preserves %s colors', async kind => {
  for (const [value, color] of [[4, 'increased'], [2, 'decreased'], [3, 'base']] as const) {
    const html = await renderToString(createSSRApp(StatBadge, { kind, value, base: 3 }));
    expect(html).toContain(`badge-${kind} stat-${color}`);
  }
});

it('colors the displayed overlay and keeps damaged health red', async () => {
  for (const [props, expected] of [
    [{ kind: 'cost', value: 4, overlay: 0, base: 3 }, 'badge-cost stat-increased'],
    [{ kind: 'health', value: 4, base: 3, damaged: true }, 'badge-health stat-decreased'],
  ] as const) {
    expect(await renderToString(createSSRApp(StatBadge, props))).toContain(expected);
  }
});

function fixture(cardId = 'neutral-01') {
  let state = dispatch(createMatchState(), { type: 'startMatch', seed: 123,
    decks: [getDeck('starter-virgil')!.cards, getDeck('starter-soladris')!.cards],
  }, catalog).state;
  while (state.pendingChoices.length) {
    state = dispatch(state, { type: 'mulligan', player: state.pendingChoices[0]!.player,
      replace: [] }, catalog).state;
  }
  const player = state.activePlayer;
  const card = createCardInstance(state.nextInstanceId++, cardId);
  state.players[player].hand = [card];
  state.players[player].manaCrystals = 10;
  state.players[player].manaSpent = 0;
  state.players[player].board = [];
  state.players[(1 - player) as 0 | 1].board = [];
  return { state, player, card };
}

async function renderedCard(state: MatchState, player: 0 | 1, selected = false) {
  const entry = handCard(state.players[player].hand[0]!, legalActions(state, catalog, player));
  const html = await renderToString(createSSRApp(defineComponent({ setup() {
    const controls = provideControls(ref(false));
    if (selected) controls.selection.value = { kind: 'card', instanceId: entry.instanceId };
    return () => h(HandRow, { side: 'player', playerId: player, cards: [entry], count: 1 });
  } })));
  const classes = /class="([^"]*\bhand-card\b[^"]*)"/.exec(html)![1]!;
  expect(classes.includes('playable')).toBe(entry.playable);
  return { entry, classes };
}

it('keeps a free card ready at zero mana, and removes readiness when mana is insufficient', async () => {
  const { state, player, card } = fixture();
  state.players[player].manaCrystals = 0;
  card.stats.cost = createStat(0);
  expect((await renderedCard(state, player)).entry).toMatchObject({ cost: 0, playable: true });
  card.stats.cost = createStat(1);
  const blocked = await renderedCard(state, player, true);
  expect(blocked.entry.playable).toBe(false);
  expect(blocked.classes).not.toContain('selected');
  state.players[player].manaCrystals = 1;
  expect((await renderedCard(state, player, true)).classes).toContain('selected');
});

it('requires a legal mandatory target even with enough mana', async () => {
  const { state, player } = fixture('warrior-01');
  expect((await renderedCard(state, player)).entry.playable).toBe(false);
  state.players[player].board.push(createMinion(state.nextInstanceId++, catalog.get('neutral-01')!, player, state.turn));
  expect((await renderedCard(state, player)).entry.playable).toBe(true);
});

it('removes readiness on a full board and restores it when a slot opens', async () => {
  const { state, player } = fixture();
  for (let i = 0; i < 7; i++) {
    state.players[player].board.push(createMinion(state.nextInstanceId++, catalog.get('neutral-01')!, player, state.turn));
  }
  expect((await renderedCard(state, player)).entry.playable).toBe(false);
  state.players[player].board.pop();
  expect((await renderedCard(state, player)).entry.playable).toBe(true);
});

it('removes readiness outside the turn and while a choice is pending', async () => {
  const { state, player } = fixture();
  expect((await renderedCard(state, player)).entry.playable).toBe(true);
  state.activePlayer = (1 - player) as 0 | 1;
  expect((await renderedCard(state, player)).entry.playable).toBe(false);
  state.activePlayer = player;
  state.pendingChoices = [{ kind: 'mulligan', player }];
  expect((await renderedCard(state, player)).entry.playable).toBe(false);
});

it('suppresses decorative outer glows in the hand and reserves ready glow for playable cards', () => {
  const hand = readFileSync('src/ui/styles/hand-row.css', 'utf8');
  const interaction = readFileSync('src/ui/styles/interaction.css', 'utf8');
  expect(hand).toMatch(/\.hand-row \.hand-card \.card-view\s*{\s*filter: none;/);
  expect(hand).toMatch(/\.hand-row \.hand-card \.badge-cost\s*{\s*box-shadow: var\(--badge-shadow\);/);
  expect(interaction).toMatch(/\.hand-row \.hand-card\.playable[^{}]*{ box-shadow: var\(--control-ready-glow\); }/);
});
