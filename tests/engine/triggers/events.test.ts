import { expect, test } from 'vitest';
import { ability, armor, fixture, hero } from './fixture';

test('cardPlayed filters its subject rather than the chosen spell target', () => {
  const f = fixture();
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'cardPlayed', who: 'friendly', targetKind: 'card' }, armor(6)), false, hero(0));
  const result = f.play('unit');
  expect(result.state.players[0].hero.armor).toBe(6);
});

test('cardDrawn target is the drawn card and can be modified by an entity trigger', () => {
  const f = fixture();
  const source = f.summon('unit');
  f.put('unit', 'deck');
  f.state.players[1].stats.drawsPerTurn.base = 1;
  f.put('unit', 'deck', 1);
  f.api.addTrigger(source, ability({ on: 'cardDrawn', who: 'enemy', targetKind: 'card' }, [
    { type: 'modifyStat', target: 'eventTarget', stat: 'attack', op: 'add', value: 7, duration: 'permanent' },
  ]), false, hero(1));
  const result = f.end();
  expect(result.state.players[1].hand[0]!.stats.attack!.modifiers[0]!.value).toBe(7);
  expect(result.state.players[1].hand[0]!.stats.attack!.modifiers[0]!.source).toEqual({ ...source, zone: 'board' });
});

test('minionSummoned supplies the summoned minion as eventTarget', () => {
  const f = fixture();
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'minionSummoned', who: 'friendly', targetKind: 'minion' }, [
    { type: 'addStatus', target: 'eventTarget', status: 'frozen', duration: 'permanent' },
  ]), false, hero(0));
  const result = f.play('unit');
  expect(result.state.players[0].board[0]!.statuses[0]!.status).toBe('frozen');
});

test('once entity trigger is removed after its first event in a multi-event queue', () => {
  const f = fixture();
  const source = f.summon('unit');
  f.api.addTrigger(source, ability({ on: 'cardDrawn', who: 'friendly' }, armor(3)), true, source);
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'afterSpell', whose: 'friendly' }, [{ type: 'draw', count: 2 }]), true, hero(0));
  f.put('unit', 'deck'); f.put('unit', 'deck');
  const result = f.play();
  expect(result.state.players[0].hero.armor).toBe(4);
  expect(result.state.players[0].board[0]!.triggers).toEqual([]);
});
