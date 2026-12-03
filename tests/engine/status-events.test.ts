import { expect, test } from 'vitest';
import { createEffectApi, dispatch, legalActions } from '../../src/engine/index';
import { cards, end, fixture, hero, realCatalog, realFrost, statusEvents, syntheticFrost } from './status-fixture';

test.each(['real', 'synthetic'] as const)('%s spell freezes once, refreeze is silent, owner turn end thaws', kind => {
  const f = fixture(), target = f.summon();
  const spell = kind === 'real' ? realFrost : syntheticFrost;
  expect(spell).toBeDefined();
  const first = f.cast(f.state, spell, target);
  const source = { kind: 'card', player: 0, instanceId: first.events.find(e => e.type === 'cardPlayed')!.card.instanceId, zone: 'hand' };
  expect(statusEvents(first.events)).toEqual([{ type: 'statusGained', target, status: 'frozen', source }]);
  const again = f.cast(first.state, spell, target);
  expect(statusEvents(again.events)).toEqual([]);
  const otherEnd = end(again.state);
  expect(statusEvents(otherEnd.events)).toEqual([]);
  const thaw = end(otherEnd.state);
  expect(statusEvents(thaw.events)).toEqual([
    { type: 'statusLost', target: { kind: 'minion', player: 1, instanceId: target.instanceId }, status: 'frozen', reason: 'expired' },
  ]);
  expect(thaw.events.filter(e => e.type === 'unfrozen')).toHaveLength(1);
});

test.each(['real', 'synthetic'] as const)('%s intrinsic shield is consumed instead of damage, never gained on summon', kind => {
  const f = fixture();
  const id = kind === 'real' ? [...realCatalog.values()].find(card => card.type === 'minion' && card.keywords.includes('divineShield'))!.id : 'status-shield';
  const target = f.summon(id);
  expect(statusEvents(f.events)).toEqual([]);
  f.events.length = 0;
  f.api.damage(hero(), target, 0);
  expect(f.events).toEqual([]);
  f.api.damage(hero(), target, 1);
  expect(f.events).toEqual([
    { type: 'statusLost', target, status: 'divineShield', reason: 'consumed' },
    { type: 'shieldPopped', target, source: hero() },
  ]);
  expect(f.state.players[1].board[0]!.damage).toBe(0);
  f.api.damage(hero(), target, 1);
  expect(f.events.at(-1)).toEqual({ type: 'minionDamaged', target, source: hero(), amount: 1 });
});

test.each(['intrinsic', 'granted', 'both'] as const)('attack consumes %s stealth exactly once', kind => {
  const f = fixture();
  const attacker = f.summon(kind === 'granted' ? 'status-unit' : 'status-hidden', 0);
  if (kind !== 'intrinsic') f.api.addStatus(attacker, 'stealth', 'permanent', hero());
  const action = { type: 'attack' as const, player: 0 as const, attacker, defender: hero(1) };
  expect(legalActions(f.state, cards, 0)).toContainEqual(action);
  const result = dispatch(f.state, action, cards);
  expect(result.error).toBeUndefined();
  expect(statusEvents(result.events)).toEqual([{ type: 'statusLost', target: attacker, status: 'stealth', reason: 'consumed' }]);
  expect(result.events.slice(0, 3).map(e => e.type)).toEqual(['attackDeclared', 'statusLost', 'heroDamaged']);
});

test('removeStatus spell removes duplicated status once and is silent when absent', () => {
  const f = fixture(), target = f.summon();
  f.api.addStatus(target, 'frozen', 'permanent', hero());
  f.api.addStatus(target, 'frozen', 'thisTurn', hero());
  const first = f.cast(f.state, cards.get('status-remove')!, target);
  expect(statusEvents(first.events)).toEqual([{ type: 'statusLost', target, status: 'frozen', reason: 'removed' }]);
  const again = f.cast(first.state, cards.get('status-remove')!, target);
  expect(statusEvents(again.events)).toEqual([]);
});

test('removeStatus also removes an intrinsic keyword and reports the real change', () => {
  const f = fixture(), target = f.summon('status-hidden');
  f.events.length = 0;
  f.api.removeStatus(target, 'stealth');
  f.api.removeStatus(target, 'stealth');
  expect(f.events).toEqual([{ type: 'statusLost', target, status: 'stealth', reason: 'removed' }]);
  expect(createEffectApi(f.state, cards, []).hasStatus(target, 'stealth')).toBe(false);
});
