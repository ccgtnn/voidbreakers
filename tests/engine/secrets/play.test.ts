import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat, legalActions } from '../../../src/engine/index';
import { definition } from '../catalog';
import { fixture, hero, mine } from './fixture';

test('a secret is paid once, kept out of the graveyard until revealed, and resolves as a spell only on cast', () => {
  const f = fixture(), card = f.put('mine');
  const before = structuredClone(f.state);
  const result = dispatch(f.state, { type: 'playCard', player: 0, instanceId: card }, f.catalog);
  expect(result.error).toBeUndefined(); expect(f.state).toEqual(before);
  expect(result.state.players[0].manaSpent).toBe(2);
  expect(result.state.players[0].hand).toEqual([]);
  expect(result.state.players[0].graveyard).toEqual([]);
  expect(result.state.players[0].secrets!.map(c => c.instanceId)).toEqual([card]);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
  expect(result.events.find(e => e.type === 'secretSet')).toEqual({ type: 'secretSet', player: 0, instanceId: card });
  expect(result.state.players[0].counters.spellsCastThisMatch).toBe(1);
  expect(JSON.parse(JSON.stringify(result.state))).toEqual(result.state);
});

test('duplicate active secret rejects atomically, including legalActions', () => {
  const f = fixture(); const current = f.play(f.state, 'mine').state;
  const card = { ...current.players[0].secrets![0]!, instanceId: current.nextInstanceId++ };
  current.players[0].hand.push(card);
  const action = { type: 'playCard' as const, player: 0 as const, instanceId: card.instanceId };
  const before = structuredClone(current), result = dispatch(current, action, f.catalog);
  expect(result.error).toBe('That secret is already active'); expect(result.state).toBe(current);
  expect(current).toEqual(before); expect(result.events).toEqual([]);
  expect(legalActions(current, f.catalog, 0)).not.toContainEqual(action);
});

test('default limit is five, modifiers change it, and lowering it does not remove existing secrets', () => {
  const f = fixture(); let current = f.state;
  for (let n = 0; n < 6; n++) f.catalog.set(`mine-${n}`, definition(`mine-${n}`, { type: 'spell', cost: 0, secret: mine }));
  for (let n = 0; n < 5; n++) current = f.play(current, `mine-${n}`).state;
  const card = { ...current.players[0].secrets![0]!, cardId: 'mine-5', instanceId: current.nextInstanceId++ };
  current.players[0].hand.push(card);
  const action = { type: 'playCard' as const, player: 0 as const, instanceId: card.instanceId };
  expect(dispatch(current, action, f.catalog).error).toBe('Secret zone is full');
  const api = createEffectApi(current, f.catalog, []);
  expect(api.readStat({ kind: 'player', player: 0 }, 'maxSecrets')).toBe(5);
  api.addModifier({ kind: 'player', player: 0 }, 'maxSecrets', 'add', 1, 'permanent', hero(0));
  expect(getStat(current.players[0].stats.maxSecrets!)).toBe(6);
  const result = dispatch(current, action, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.players[0].secrets).toHaveLength(6);
  expect(current.players[0].secrets).toHaveLength(5);
  const next = result.state;
  createEffectApi(next, f.catalog, []).addModifier({ kind: 'player', player: 0 }, 'maxSecrets', 'set', 0, 'permanent', hero(0));
  expect(next.players[0].secrets).toHaveLength(6);
});

test('secret queries resolve actual instances and no-op reads leave old states unchanged', () => {
  const f = fixture(); const before = structuredClone(f.state);
  const emptyApi = createEffectApi(f.state, f.catalog, []);
  expect(emptyApi.query({ kind: 'card', zone: 'secret' }, { api: emptyApi, player: 0, source: hero(0), sourceType: 'spell' })).toEqual([]);
  expect(f.state).toEqual(before); expect(f.state.players[0]).not.toHaveProperty('secrets');
  const result = f.play(f.state, 'mine');
  const api = createEffectApi(result.state, f.catalog, []);
  const refs = api.query({ kind: 'card', zone: 'secret' }, { api, player: 0, source: hero(0), sourceType: 'spell' });
  expect(refs).toEqual([{ kind: 'card', player: 0, instanceId: result.state.players[0].secrets![0]!.instanceId, zone: 'secret' }]);
  expect(api.readStat(refs[0]!, 'cost')).toBe(2);
});

test('a suspended cast continuation does not put the installed secret in the graveyard', () => {
  const f = fixture();
  f.catalog.set('hybrid', definition('hybrid', { type: 'spell', secret: mine, abilities: [
    { trigger: { on: 'spell' }, effects: [{ type: 'chooseOne', options: [
      { label: 'A', effects: [{ type: 'gainArmor', amount: 1 }] },
      { label: 'B', effects: [{ type: 'gainArmor', amount: 2 }] },
    ] }] },
  ] }));
  const first = f.play(f.state, 'hybrid');
  expect(first.state.pendingChoices[0]?.kind).toBe('chooseOne');
  const result = dispatch(first.state, { type: 'choose', player: 0, index: 0 }, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.players[0].secrets).toHaveLength(1);
  expect(result.state.players[0].graveyard).toEqual([]);
  expect(result.events.filter(e => e.type === 'spellResolved')).toHaveLength(1);
});

test('stored secret stats retain modifiers without aliasing the input hand card', () => {
  const f = fixture(), id = f.put('mine');
  createEffectApi(f.state, f.catalog, []).addModifier({ kind: 'card', player: 0, instanceId: id, zone: 'hand' },
    'cost', 'add', -1, 'permanent', hero(0));
  const result = dispatch(f.state, { type: 'playCard', player: 0, instanceId: id }, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.players[0].manaSpent).toBe(1);
  result.state.players[0].secrets![0]!.stats.cost!.modifiers[0]!.value = 99;
  expect(f.state.players[0].hand[0]!.stats.cost!.modifiers[0]!.value).toBe(-1);
});

test('turn-limited modifiers expire even after a card moves from hand to secret zone', () => {
  const f = fixture(), id = f.put('mine');
  createEffectApi(f.state, f.catalog, []).addModifier({ kind: 'card', player: 0, instanceId: id, zone: 'hand' },
    'cost', 'add', -1, 'thisTurn', hero(0));
  const played = dispatch(f.state, { type: 'playCard', player: 0, instanceId: id }, f.catalog);
  expect(played.error).toBeUndefined(); expect(played.state.players[0].manaSpent).toBe(1);
  const ended = dispatch(played.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(ended.error).toBeUndefined(); expect(ended.state.players[0].secrets).toHaveLength(1);
  expect(ended.state.players[0].secrets![0]!.stats.cost!.modifiers).toEqual([]);
});
