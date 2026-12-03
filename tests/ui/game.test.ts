import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatchState, createMinion, createStat, dispatch, legalActions,
  type Action, type PlayerId } from '../../src/engine/index';
import { getDeck, getHero } from '../../src/content/index';
import { catalog } from '../../src/ui/game/catalog';
import { watchingPlayer, manaCrystals, minionFlags, canPlay, handCard,
  boardMinion } from '../../src/ui/game/selectors';
import { skipAnimations, act, match, lastError, lastEvents, recentEvents, newHotSeatMatch, heroes } from '../../src/ui/game/store';
import { mulliganLabel, toggleReplacement } from '../../src/ui/game/mulligan';
import { classColor } from '../../src/ui/cards/presentation';
import { eventLabel } from '../../src/ui/game/log';

function start(seed = 123) {
  const decks = [getDeck('starter-virgil')!, getDeck('starter-soladris')!] as const;
  return dispatch(createMatchState(), { type: 'startMatch', seed,
    decks: [decks[0].cards, decks[1].cards],
    heroPowers: [getHero(decks[0].hero)!.powerCardId, getHero(decks[1].hero)!.powerCardId],
  }, catalog).state;
}

describe('watching player and hot-seat transitions', () => {
  it('prioritizes the first pending choice over the active turn', () => {
    const state = createMatchState();
    state.activePlayer = 0;
    state.pendingChoices = [{ kind: 'mulligan', player: 1 }, { kind: 'mulligan', player: 0 }];
    expect(watchingPlayer(state)).toBe(1);
    state.pendingChoices = [];
    expect(watchingPlayer(state)).toBe(0);
    state.activePlayer = 1;
    expect(watchingPlayer(state)).toBe(1);
  });
  it.each([1, 2, 123, 2026])('completes both mulligans and changes turns with seed %i', seed => {
    let state = start(seed);
    const choices = state.pendingChoices.map(c => c.player);
    expect(choices).toHaveLength(2);
    for (const player of choices) {
      expect(watchingPlayer(state)).toBe(player);
      const hand = state.players[player].hand;
      const result = dispatch(state, { type: 'mulligan', player,
        replace: [hand[0]!.instanceId] }, catalog);
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    expect(state.pendingChoices).toEqual([]);
    const player = watchingPlayer(state);
    expect(legalActions(state, catalog, player)).toContainEqual({ type: 'endTurn', player });
    const result = dispatch(state, { type: 'endTurn', player }, catalog);
    expect(result.error).toBeUndefined();
    expect(watchingPlayer(result.state)).toBe(1 - player);
  });
});

describe('mana crystals', () => {
  it.each([
    [0, 0, 0, 0, 0], [5, 0, 2, 3, 2], [5, 2, 1, 6, 0],
    [5, 2, 5, 2, 3], [10, 3, 0, 10, 0], [3, 0, 5, 0, 3],
  ])('%i crystals + %i temporary - %i spent', (crystals, temp, spent, lit, dim) => {
    const player = createMatchState().players[0];
    player.manaCrystals = crystals;
    player.manaSpent = spent;
    player.stats.tempMana = createStat(temp);
    expect(manaCrystals(player)).toEqual({ lit, dim, locked: 0 });
  });
});

describe('minion and hand projections', () => {
  it('combines independent layers with current stats and legal attacks', () => {
    const card = catalog.get('warrior-15')!;
    const minion = createMinion(55, card, 0, 1);
    minion.keywords = ['taunt', 'divineShield', 'stealth'];
    minion.statuses = [{ status: 'frozen', duration: 'permanent',
      source: { kind: 'hero', player: 1 }, appliedOnTurn: 1 }];
    minion.damage = 1;
    minion.stats.attack = createStat(9);
    const actions: Action[] = [{ type: 'attack', player: 0,
      attacker: { kind: 'minion', player: 0, instanceId: 55 },
      defender: { kind: 'hero', player: 1 } }];
    expect(minionFlags(minion, actions)).toEqual({ taunt: true, divineShield: true,
      stealth: true, frozen: true, canAttack: true, legendary: true, damaged: true });
    expect(boardMinion(minion, actions)).toMatchObject({ attack: 9, health: card.health! - 1 });
    expect(minionFlags(minion, []).canAttack).toBe(false);
    minion.keywords = [];
    minion.statuses = [];
    minion.damage = 0;
    expect(minionFlags(minion, [])).toMatchObject({ taunt: false, divineShield: false,
      stealth: false, frozen: false, damaged: false });
  });
  it('only highlights cards named by a playCard action and reads cost modifiers', () => {
    const card = start().players[0].hand[0]!;
    card.stats.cost = createStat(1);
    const actions: Action[] = [{ type: 'playCard', player: 0, instanceId: card.instanceId }];
    expect(canPlay(actions, card.instanceId)).toBe(true);
    expect(canPlay(actions, card.instanceId + 1)).toBe(false);
    expect(canPlay([{ type: 'endTurn', player: 0 }], card.instanceId)).toBe(false);
    expect(handCard(card, actions)).toMatchObject({ cost: 1, playable: true });
  });
  it('uses class instead of ID prefix, including service cards', () => {
    const card = catalog.get('warrior-01')!;
    const warrior = { ...card, id: 'mage-01' };
    const neutral = { ...catalog.get('neutral-01')!, id: 'warrior-service' };
    const mage = { ...card, id: 'service', class: 'mage' };
    expect(classColor(warrior)).toBe('warrior');
    expect(classColor(neutral)).toBe('neutral');
    expect(classColor(mage)).toBe('mage');
  });
});

describe('store and mulligan input', () => {
  afterEach(() => vi.useRealTimers());
  it('starts real decks and preserves state on errors, clearing the toast after 2 seconds', () => {
    vi.useFakeTimers();
    vi.setSystemTime(123456);
    newHotSeatMatch();
    skipAnimations();
    expect(match.value).toEqual(start(123456));
    expect(match.value.players.map(p => p.heroPower?.cardId)).toEqual(heroes.map(h => h!.powerCardId));
    const before = match.value;
    const events = lastEvents.value;
    expect(act({ type: 'endTurn', player: watchingPlayer(before) })).toBe(false);
    expect(match.value).toBe(before);
    expect(lastEvents.value).toBe(events);
    expect(lastError.value).toBeTruthy();
    vi.advanceTimersByTime(1999);
    expect(lastError.value).toBeTruthy();
    vi.advanceTimersByTime(1);
    expect(lastError.value).toBeUndefined();
    const player = watchingPlayer(match.value);
    expect(act({ type: 'mulligan', player, replace: [] })).toBe(true);
    expect(match.value).not.toBe(before);
    expect(recentEvents.value).toEqual([...events, ...lastEvents.value].slice(-5));
  });
  it('toggles selected instance IDs without changing its input', () => {
    const selected = [10];
    expect(toggleReplacement(selected, 11)).toEqual([10, 11]);
    expect(toggleReplacement(selected, 10)).toEqual([]);
    expect(selected).toEqual([10]);
  });
  it('updates the mulligan label when cards are marked and unmarked', () => {
    let selected: number[] = [];
    expect(mulliganLabel(selected.length)).toBe('Оставить все');
    for (let id = 1; id <= 5; id++) {
      selected = toggleReplacement(selected, id);
      expect(mulliganLabel(selected.length)).toBe(`Заменить (${id})`);
    }
    for (let id = 5; id >= 1; id--) selected = toggleReplacement(selected, id);
    expect(mulliganLabel(selected.length)).toBe('Оставить все');
  });
  it('keeps private card names out of draw event labels', () => {
    const card = start().players[0].hand[0]!;
    expect(eventLabel({ type: 'cardDrawn', player: 0 as PlayerId, card })).toBe('▣ Добор');
  });
});

// The view model never includes the opponent's face-up hand.
it('projects the watching hero below and uses engine hero and weapon stats', async () => {
  const { battleSides, heroDetails, canEndTurn } = await import('../../src/ui/game/view');
  const state = start();
  const player = watchingPlayer(state);
  const sides = battleSides(state, [], heroes);
  expect(sides[1]!.player).toBe(state.players[player]);
  expect(sides[1]!.hero).toBe(heroes[player]);
  expect(sides[0]!.hand).toEqual([]);
  expect(sides[1]!.hand.length).toBeGreaterThan(0);
  const p = state.players[player];
  p.hero.damage = 5;
  p.hero.armor = 4;
  p.weapon = { instanceId: 200, cardId: 'warrior-07',
    stats: { attack: createStat(7), durability: createStat(2) } };
  p.hero.stats.attack = createStat(3);
  p.heroPower!.usedThisTurn = true;
  expect(heroDetails(p)).toMatchObject({ health: 25, armor: 4, powerDim: true, attack: 10,
    weapon: { attack: 7, durability: 2, baseAttack: catalog.get('warrior-07')!.attack,
      baseDurability: catalog.get('warrior-07')!.durability } });
  p.weapon = null;
  p.heroPower!.usedThisTurn = false;
  p.manaCrystals = 0;
  expect(heroDetails(p)).toMatchObject({ weapon: null, powerDim: true, attack: 3 });
  p.manaCrystals = 10;
  expect(heroDetails(p).powerDim).toBe(false);
  expect(canEndTurn([])).toBe(false);
  expect(canEndTurn([{ type: 'endTurn', player }])).toBe(true);
});
