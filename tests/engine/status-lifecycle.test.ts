import { expect, test } from 'vitest';
import { createEffectApi, dispatch, hasProperty } from '../../src/engine/index';
import { refreshAuras } from '../../src/engine/auras/index';
import { definition } from './catalog';
import { cards, end, fixture, hero, statusEvents } from './status-fixture';

// Duplicate entries retain their durations; events describe presence, not entry counts.
test('expiration reports only loss of the final status entry, respecting intrinsic keywords', () => {
  const f = fixture(), target = f.summon('status-hidden', 0);
  f.api.addStatus(target, 'stealth', 'thisTurn', hero());
  expect(statusEvents(f.events)).toEqual([]);
  f.api.addStatus(hero(), 'immune', 'thisTurn', hero(1));
  f.api.addStatus(hero(), 'immune', 'permanent', hero());
  const result = end(f.state);
  expect(statusEvents(result.events)).toEqual([]);
  expect(hasProperty(result.state.players[0].board[0]!, 'stealth')).toBe(true);
  const events: typeof f.events = [];
  const api = createEffectApi(result.state, cards, events);
  api.removeStatus(hero(), 'immune');
  api.removeStatus(hero(), 'immune');
  expect(events).toEqual([{ type: 'statusLost', target: hero(), status: 'immune', reason: 'removed' }]);
});

test.each(['thisTurn', 'nextTurn', { turns: 1 }] as const)('duration %j expires once on the appropriate turn', duration => {
  const f = fixture();
  f.api.addStatus(hero(), 'immune', duration, hero(1));
  let result = end(f.state);
  if (duration === 'nextTurn') {
    expect(statusEvents(result.events)).toEqual([]);
    result = end(result.state);
    expect(statusEvents(result.events)).toEqual([]);
    result = end(result.state);
  }
  expect(statusEvents(result.events)).toEqual([
    { type: 'statusLost', target: hero(), status: 'immune', reason: 'expired' },
  ]);
  expect(statusEvents(end(result.state).events)).toEqual([]);
});

test('source death expires bound statuses during aura refresh, once across all subsequent passes', () => {
  const f = fixture(), source = f.summon('status-unit', 0);
  f.api.addStatus(hero(1), 'bleeding', 'whileSourceAlive', source);
  f.api.destroy(source);
  const result = end(f.state);
  expect(result.events.filter(e => e.type === 'minionDied')).toHaveLength(1);
  expect(statusEvents(result.events)).toEqual([
    { type: 'statusLost', target: hero(1), status: 'bleeding', reason: 'expired' },
  ]);
  const events: typeof f.events = [];
  refreshAuras(result.state, cards, events);
  refreshAuras(result.state, cards, events);
  expect(events).toEqual([]);
});

test('silence removes statuses and intrinsic properties with distinct reasons, without duplicates', () => {
  const f = fixture(), target = f.summon('status-shield');
  f.api.addStatus(target, 'frozen', 'permanent', hero());
  f.api.addStatus(target, 'frozen', 'thisTurn', hero());
  f.api.addStatus(target, 'stealth', 'permanent', hero());
  f.events.length = 0;
  f.api.addStatus(target, 'silenced', 'permanent', hero());
  expect(f.events).toEqual([
    { type: 'statusLost', target, status: 'frozen', reason: 'silenced' },
    { type: 'statusLost', target, status: 'stealth', reason: 'silenced' },
    { type: 'statusLost', target, status: 'divineShield', reason: 'silenced' },
    { type: 'statusGained', target, status: 'silenced', source: hero() },
  ]);
  f.events.length = 0;
  f.api.addStatus(target, 'silenced', 'permanent', hero());
  f.api.removeStatus(target, 'frozen');
  f.api.damage(hero(), target, 1);
  expect(statusEvents(f.events)).toEqual([]);
  expect(f.state.players[1].board[0]!.keywords).toEqual([]);
});

test('aura recalculation and numeric modifier expiration produce no status events', () => {
  const f = fixture();
  const banner = definition('status-banner', { auras: [
    { scope: { kind: 'minion', side: 'friendly' }, stat: 'health', op: 'add', value: 2 },
  ] });
  const catalog = new Map([...cards, [banner.id, banner]]);
  const api = createEffectApi(f.state, catalog, f.events);
  api.summon(0, banner.id);
  const target = f.summon('status-unit', 0);
  api.addModifier(target, 'attack', 'add', 2, 'thisTurn', hero());
  refreshAuras(f.state, catalog, f.events);
  refreshAuras(f.state, catalog, f.events);
  expect(statusEvents(f.events)).toEqual([]);
  const result = dispatch(f.state, { type: 'endTurn', player: 0 }, catalog);
  expect(result.error).toBeUndefined();
  expect(statusEvents(result.events)).toEqual([]);
});

test('gain events snapshot source and target and stale refs never emit status events', () => {
  const f = fixture(), target = f.summon(), source = hero();
  f.events.length = 0;
  f.api.addStatus(target, 'frozen', 'permanent', source);
  const snapshot = structuredClone(f.events);
  target.instanceId = 999;
  source.player = 1;
  expect(f.events).toEqual(snapshot);
  f.api.addStatus(target, 'immune', 'permanent', source);
  f.api.removeStatus(target, 'frozen');
  expect(f.events).toEqual(snapshot);
});
