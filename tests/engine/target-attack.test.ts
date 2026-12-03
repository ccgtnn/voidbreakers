import { expect, test } from 'vitest';
import { describeCard, validateCard } from '../../src/effects/index';
import type { EntityRef, PlayerId } from '../../src/effects/index';
import { createEffectApi, createMatchState, dispatch, legalActions } from '../../src/engine/index';
import { definition } from './catalog';

const spell = definition('target-attack-spell', { type: 'spell', cost: 0,
  abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'destroy', target: { type: 'chosen', filter: { kind: 'minion', side: 'friendly' } } },
    { type: 'damage', target: { type: 'all', filter: { kind: 'minion', side: 'enemy' } },
      amount: { type: 'targetStat', stat: 'attack' } },
  ] }],
});
const unit = definition('target-attack-unit', { attack: 2, health: 10 });
const catalog = new Map([spell, unit].map(card => [card.id, card]));

function fixture() {
  const state = createMatchState();
  state.turn = 1;
  const api = createEffectApi(state, catalog, []);
  api.createCard(0, spell.id, 'hand');
  const play = { type: 'playCard' as const, player: 0 as const, instanceId: state.players[0].hand[0]!.instanceId };
  function summon(player: PlayerId): EntityRef {
    api.summon(player, unit.id);
    return { kind: 'minion', player, instanceId: state.players[player].board.at(-1)!.instanceId, zone: 'board' };
  }
  const plays = () => legalActions(state, catalog, 0).filter(action => action.type === 'playCard');
  return { state, api, play, summon, plays };
}

test('the sacrifice and attack-based damage validate and describe as two sentences', () => {
  expect(validateCard(spell)).toEqual([]);
  expect(describeCard(spell)).toBe(
    'Уничтожьте ваше существо. Нанесите урон, равный его атаке, всем вражеским существам.',
  );
});

test('all enemy minions take the chosen friendly minion’s modified attack', () => {
  const { state, api, play, summon, plays } = fixture();
  const other = summon(0);
  const target = summon(0);
  const enemies = [summon(1), summon(1)];
  api.addModifier(target, 'attack', 'add', 3, 'permanent', other);
  const action = { ...play, target };
  expect(plays()).toEqual([{ ...play, target: other }, action]);

  const result = dispatch(state, action, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board.map(minion => minion.instanceId)).toEqual([other.instanceId]);
  expect(result.state.players[0].board[0]?.damage).toBe(0);
  expect(result.state.players[1].board.map(minion => minion.damage)).toEqual([5, 5]);
  expect(result.state.players[1].hero.damage).toBe(0);
  expect(result.events.filter(event => event.type === 'minionDamaged')
    .map(event => [event.target, event.amount])).toEqual(enemies.map(enemy => [enemy, 5]));
});

test('the spell cannot be played without a friendly minion', () => {
  const { state, play, summon, plays } = fixture();
  const enemy = summon(1);
  expect(plays()).toEqual([]);
  expect(dispatch(state, play, catalog)).toEqual({ state, events: [], error: 'No valid targets' });
  expect(dispatch(state, { ...play, target: enemy }, catalog))
    .toEqual({ state, events: [], error: 'No valid targets' });
});

test('the chosen minion is destroyed even when the enemy board is empty', () => {
  const { state, play, summon, plays } = fixture();
  const action = { ...play, target: summon(0) };
  expect(plays()).toEqual([action]);
  const result = dispatch(state, action, catalog);
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].board).toEqual([]);
  expect(result.events.some(event => event.type === 'minionDamaged')).toBe(false);
});
