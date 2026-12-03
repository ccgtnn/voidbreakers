import { expect, test } from 'vitest';
import { runEffects, type Effect } from '../../../src/effects/index';
import { dispatch, legalActions, getStat } from '../../../src/engine/index';
import { choiceCard, damage, fixture, wrath } from './choose-one-fixture';

const armor = (amount: number): Effect => ({ type: 'gainArmor', amount });
const simple: Effect = { type: 'chooseOne', options: [
  { label: 'A', effects: [armor(2)] }, { label: 'Б', effects: [armor(4)] },
] };
const condition = { type: 'counterAtLeast', name: 'cardsPlayedThisTurn', value: 1 } as const;

test('nested if and following abilities resume once, before afterSpell triggers', () => {
  const card = choiceCard('nested', simple);
  card.abilities = [{ trigger: { on: 'spell' }, effects: [armor(1),
    { type: 'if', condition, then: [simple, armor(8)] }, armor(16)] },
  { trigger: { on: 'spell' }, effects: [armor(32)] }];
  const f = fixture([card]);
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'afterSpell' }, effects: [armor(64)] }, true,
    { kind: 'hero', player: 0 });
  const offered = f.play('nested');
  expect(offered.state.players[0].hero.armor).toBe(1);
  expect(offered.events.some(e => e.type === 'spellResolved')).toBe(false);
  const result = dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(result.state.players[0].hero.armor).toBe(123);
  expect(result.events.flatMap(e => e.type === 'armorGained' ? [e.amount] : [])).toEqual([2, 8, 16, 32, 64]);
  const resolved = result.events.findIndex(e => e.type === 'spellResolved');
  expect(resolved).toBeGreaterThan(result.events.findIndex(e => e.type === 'armorGained' && e.amount === 32));
  expect(resolved).toBeLessThan(result.events.findIndex(e => e.type === 'armorGained' && e.amount === 64));
  expect(result.state.players[0].counters.cardsPlayedThisTurn).toBe(1);
});

test('nested choices retain parent continuation and consume only the selected branch', () => {
  const nested: Effect = { type: 'chooseOne', options: [
    { label: 'Вложенный', effects: [simple, armor(8)] }, { label: 'Другой', effects: [armor(1000)] },
  ] };
  const card = choiceCard('nested', nested); card.abilities[0]!.effects.push(armor(16));
  const f = fixture([card]); const state = f.play('nested').state;
  const middle = dispatch(state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(middle.state.pendingChoices).toHaveLength(1);
  expect(middle.state.players[0].hero.armor).toBe(0);
  expect(middle.events.some(e => e.type === 'spellResolved')).toBe(false);
  const end = dispatch(middle.state, { type: 'choose', player: 0, index: 1 }, f.catalog);
  expect(end.state.players[0].hero.armor).toBe(28);
  expect(end.state.players[0].graveyard).toHaveLength(1);
});

test('branch target does not replace the original play target in the outer continuation', () => {
  const card = choiceCard('retarget', wrath);
  card.abilities[0]!.effects = [damage(1), wrath, damage(2)];
  const f = fixture([card]); const original = f.summon(); const selected = f.summon(0);
  const offered = f.play('retarget', original);
  expect(offered.error).toBeUndefined();
  const result = dispatch(offered.state, { type: 'choose', player: 0, index: 1, target: selected }, f.catalog);
  expect(result.state.players[1].board[0]!.damage).toBe(3);
  expect(result.state.players[0].board[0]!.damage).toBe(1);
  expect(result.state.players[0].hand).toHaveLength(1);
});

test('choice → discover → then → outer continuation preserves both kinds and play completion', () => {
  const card = choiceCard('digChoice', { type: 'chooseOne', options: [
    { label: 'Раскопка', effects: [{ type: 'discover', pool: { cardType: 'minion' }, then: [
      { type: 'modifyStat', target: 'eventTarget', stat: 'cost', op: 'add', value: -1, duration: 'permanent' },
    ] }] }, { label: 'Броня', effects: [armor(9)] },
  ] });
  card.abilities[0]!.effects.push(armor(3));
  const f = fixture([card]); const state = f.play('digChoice').state;
  const middle = dispatch(state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(middle.state.pendingChoices[0]?.kind).toBe('discover');
  expect(middle.state.players[0].hero.armor).toBe(0);
  expect(middle.events.some(e => e.type === 'spellResolved')).toBe(false);
  const end = dispatch(middle.state, legalActions(middle.state, f.catalog, 0)[0]!, f.catalog);
  expect(end.state.players[0].hero.armor).toBe(3);
  const cardInHand = end.state.players[0].hand[0]!;
  expect(getStat(cardInHand.stats.cost!)).toBe(Math.max(0, f.catalog.get(cardInHand.cardId)!.cost - 1));
  expect(end.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
});

test('targetDied inside a chosen branch uses the normal death checkpoint before draw and spellResolved', () => {
  const card = choiceCard('death', { type: 'chooseOne', options: [
    { label: 'Урон', effects: [damage(5), { type: 'if', condition: { type: 'targetDied' }, then: [{ type: 'draw', count: 1 }] }] },
    { label: 'Броня', effects: [armor(2)] },
  ] });
  const f = fixture([card]); const target = f.summon(); const state = f.play('death').state;
  const result = dispatch(state, { type: 'choose', player: 0, index: 0, target }, f.catalog);
  expect(result.state.players[1].board).toEqual([]);
  expect(result.state.players[0].hand).toHaveLength(1);
  const types = result.events.map(e => e.type);
  expect(types.indexOf('minionDied')).toBeLessThan(types.indexOf('cardDrawn'));
  expect(types.indexOf('cardDrawn')).toBeLessThan(types.indexOf('spellResolved'));
});

test('turnEnd choice pauses cleanup and turn switch; choosing resumes each phase once', () => {
  const f = fixture();
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'turnEnd', whose: 'friendly' }, effects: [simple, armor(8)] },
    true, { kind: 'hero', player: 0 });
  const offered = dispatch(f.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(offered.state.turn).toBe(1); expect(offered.state.activePlayer).toBe(0);
  const end = dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(end.state.players[0].hero.armor).toBe(10);
  expect(end.state.turn).toBe(2); expect(end.state.activePlayer).toBe(1);
  expect(end.events.filter(e => e.type === 'turnStarted')).toHaveLength(1);
  expect(end.events.some(e => e.type === 'turnEnded')).toBe(false);
  expect(end.state.turnContinuation).toBeUndefined();
});

test('empty discover pool preserves the chosen branch continuation', () => {
  const card = choiceCard('emptyDig', { type: 'chooseOne', options: [
    { label: 'Раскопка', effects: [{ type: 'discover', pool: { class: 'mage' } }] },
    { label: 'Броня', effects: [armor(9)] },
  ] });
  card.abilities[0]!.effects.push(armor(3));
  const f = fixture([card]); const offered = f.play('emptyDig');
  const result = dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[0].hero.armor).toBe(3);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
});

test('separate play abilities retain list-local destroy/targetStat semantics around a choice', () => {
  const card = choiceCard('separate', simple);
  card.abilities.unshift(
    { trigger: { on: 'spell' }, effects: [{ type: 'destroy', target: { type: 'chosen', filter: { kind: 'minion' } } }] },
    { trigger: { on: 'spell' }, effects: [{ type: 'damage', target: 'enemyHero', amount: { type: 'targetStat', stat: 'attack' } }] },
  );
  const f = fixture([card]); const target = f.summon(); const offered = f.play('separate', target);
  expect(offered.state.players[1].hero.damage).toBe(0);
  const result = dispatch(offered.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(result.state.players[1].hero.damage).toBe(0);
  expect(result.state.players[0].hero.armor).toBe(2);
});

test('discover continuation restores the original eventTarget and survives JSON serialization', () => {
  const f = fixture(); const target = f.summon();
  const effects: Effect[] = [{ type: 'chooseOne', options: [
    { label: 'Раскопка', effects: [{ type: 'discover', pool: { cardType: 'minion' } }] },
    { label: 'Броня', effects: [armor(9)] },
  ] }, { type: 'damage', target: 'eventTarget', amount: 1 }];
  runEffects(effects, { api: f.api, player: 0, source: { kind: 'hero', player: 0 }, sourceType: 'spell', eventTarget: target });
  const offered = JSON.parse(JSON.stringify(f.state)) as typeof f.state;
  const middle = dispatch(offered, { type: 'choose', player: 0, index: 0 }, f.catalog);
  const restored = JSON.parse(JSON.stringify(middle.state)) as typeof f.state;
  const result = dispatch(restored, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(result.state.pendingChoices).toEqual([]);
  expect(result.state.players[1].board[0]!.damage).toBe(1);
});

test('hero power shares the play-ability continuation without replaying its payment or usage', () => {
  const power = choiceCard('power', simple, 'heroPower');
  power.abilities = [{ trigger: { on: 'spell' }, effects: [simple] }, { trigger: { on: 'spell' }, effects: [armor(8)] }];
  const f = fixture([power]); f.state.players[0].heroPower = { cardId: 'power', usedThisTurn: false };
  f.state.players[0].stats.heroPowerCost.base = 2;
  const offered = dispatch(f.state, { type: 'heroPower', player: 0 }, f.catalog);
  expect(offered.error).toBeUndefined(); expect(offered.state.players[0].hero.armor).toBe(0);
  expect(offered.state.players[0].heroPower!.usedThisTurn).toBe(true);
  const result = dispatch(offered.state, { type: 'choose', player: 0, index: 1 }, f.catalog);
  expect(result.state.players[0].hero.armor).toBe(12); expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.events.some(e => e.type === 'heroPowerUsed')).toBe(false);
  expect(dispatch(result.state, { type: 'heroPower', player: 0 }, f.catalog).error).toBeDefined();
});
