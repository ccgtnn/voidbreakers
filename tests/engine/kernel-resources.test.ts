import { expect, test } from 'vitest';
import { createCardInstance, createEffectApi } from '../../src/engine/index';
import { hero, kernelCatalog, setup } from './kernel-fixture';

test('armor gains/losses report actual changes and never go below zero', () => {
  const { api, events } = setup();
  api.gainArmor(0, 5);
  api.loseArmor(0, 2);
  expect(api.getArmor(0)).toBe(3);
  api.loseArmor(0, 99);
  api.loseArmor(0, 1);
  expect(api.getArmor(0)).toBe(0);
  expect(events).toEqual([{ type: 'armorGained', player: 0, amount: 5 },
    { type: 'armorLost', player: 0, amount: 2 }, { type: 'armorLost', player: 0, amount: 3 }]);
});

test('summon clones catalog data into rightmost board slot and full/invalid summons do nothing', () => {
  const { state, api, summon, events } = setup();
  state.players[0].stats.boardSlots.base = 2;
  const first = summon(0, 'shield');
  const second = summon(0, 'mage');
  const next = state.nextInstanceId;
  api.summon(0, 'unit');
  api.summon(1, 'frost');
  api.summon(1, 'missing');
  expect(state.nextInstanceId).toBe(next);
  expect(state.players[0].board.map((minion) => minion.instanceId)).toEqual([first.instanceId, second.instanceId]);
  expect(events.map((event) => event.type)).toEqual(['minionSummoned', 'minionSummoned']);
  state.players[0].board[0]!.keywords.length = 0;
  expect(kernelCatalog.get('shield')!.keywords).toEqual(['divineShield', 'taunt']);
  expect(state.players[0].board[0]).toMatchObject({ owner: 0, summonedOnTurn: 1, attacksThisTurn: 0, triggers: [] });
});

test('createCard burns excess hand cards and draw reuses fatigue/overdraw behavior', () => {
  const { api, state, events } = setup();
  state.players[0].stats.handLimit.base = 1;
  api.createCard(0, 'unit', 'hand');
  api.createCard(0, 'shield', 'hand');
  expect(state.players[0].hand).toHaveLength(1);
  expect(state.players[0].graveyard[0]!.cardId).toBe('shield');
  expect(events.at(-1)).toMatchObject({ type: 'cardBurned', player: 0, card: { cardId: 'shield', stats: {} } });
  api.createCard(0, 'mage', 'deck');
  api.draw(0, 2);
  expect(state.players[0].graveyard.map((card) => card.cardId)).toEqual(['shield', 'mage']);
  expect(state.players[0].fatigue).toBe(1);
  expect(state.players[0].hero.damage).toBe(1);
  expect(events.slice(-3).map((event) => event.type)).toEqual(['cardBurned', 'fatigueDamage', 'heroDamaged']);
});

test('deck positions and kernel randomness are deterministic and persist in match RNG', () => {
  const { api, state, events } = setup();
  api.createCard(0, 'unit', 'deck', 'bottom');
  api.createCard(0, 'shield', 'deck', 'top');
  expect(state.players[0].deck.map((card) => card.cardId)).toEqual(['shield', 'unit']);
  const copy = structuredClone(state);
  const duplicate = createEffectApi(copy, kernelCatalog, []);
  api.createCard(0, 'mage', 'deck', 'random');
  duplicate.createCard(0, 'mage', 'deck', 'random');
  expect(copy).toEqual(state);
  const before = structuredClone(state.rng);
  expect(api.random()).toBe(duplicate.random());
  expect(state.rng).not.toEqual(before);
  expect(events.at(-1)).toMatchObject({ type: 'cardCreated', zone: 'deck' });
});

test('destroyWeapon, counters and event snapshots are independent from later state changes', () => {
  const { state, api, events } = setup();
  state.players[0].weapon = { instanceId: 20, cardId: 'blade', stats: {
    attack: { base: 4, modifiers: [] }, durability: { base: 3, modifiers: [] },
  } };
  api.destroyWeapon(0);
  api.destroyWeapon(0);
  expect(events).toEqual([{ type: 'weaponDestroyed', player: 0, instanceId: 20, cardId: 'blade' }]);
  state.players[0].counters.cardsPlayedThisTurn = 2;
  state.players[0].counters.spellsCastThisMatch = 7;
  expect(api.counter('cardsPlayedThisTurn', 0)).toBe(2);
  expect(api.counter('spellsCastThisMatch', 0)).toBe(7);
  expect(api.counter('missing', 0)).toBe(0);
  state.players[0].deck.push(createCardInstance(21, 'unit'));
  api.draw(0, 1);
  const event = structuredClone(events.at(-1));
  api.addModifier({ kind: 'card', player: 0, instanceId: 21, zone: 'hand' }, 'cost', 'add', -1, 'permanent', hero);
  expect(events.at(-1)).toEqual(event);
});
