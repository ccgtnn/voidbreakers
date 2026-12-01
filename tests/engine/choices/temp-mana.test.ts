import { expect, test } from 'vitest';
import { dispatch, getStat } from '../../../src/engine/index';
import { catalog, fixture } from './fixture';

test('coin lets one crystal pay for a two-mana card; spending prevents reuse', () => {
  const f = fixture();
  f.state.players[0].manaCrystals = 1;
  const coin = f.put('coin'), unit = f.put('unit');
  expect(dispatch(f.state, { type: 'playCard', player: 0, instanceId: unit }, catalog).error).toBeDefined();
  const gained = dispatch(f.state, { type: 'playCard', player: 0, instanceId: coin }, catalog);
  expect(gained.error).toBeUndefined();
  expect(getStat(gained.state.players[0].stats.tempMana)).toBe(1);
  const played = dispatch(gained.state, { type: 'playCard', player: 0, instanceId: unit }, catalog);
  expect(played.error).toBeUndefined();
  expect(played.state.players[0].manaSpent).toBe(2);
  expect(played.state.players[0].manaCrystals).toBe(1);
  const another = structuredClone(gained.state.players[0].graveyard[0]!);
  another.instanceId = played.state.nextInstanceId++;
  another.cardId = 'unit';
  played.state.players[0].hand.push(another);
  expect(dispatch(played.state, { type: 'playCard', player: 0, instanceId: another.instanceId }, catalog).error).toBeDefined();
});

test.each([false, true])('temporary mana expires at end of turn whether spent or unused; spent=%s', (spent) => {
  const f = fixture(); f.state.players[0].manaCrystals = 1;
  let state = f.play('coin').state;
  if (spent) {
    const id = state.nextInstanceId++;
    state.players[0].hand.push({ instanceId: id, cardId: 'unit', stats: {} });
    state = dispatch(state, { type: 'playCard', player: 0, instanceId: id }, catalog).state;
  }
  state = dispatch(state, { type: 'endTurn', player: 0 }, catalog).state;
  expect(getStat(state.players[0].stats.tempMana)).toBe(0);
  state = dispatch(state, { type: 'endTurn', player: 1 }, catalog).state;
  expect(state.players[0].manaSpent).toBe(0);
  expect(getStat(state.players[0].stats.tempMana)).toBe(0);
});
