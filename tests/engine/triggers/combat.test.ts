import { expect, test } from 'vitest';
import { createStat } from '../../../src/engine/index';
import { fixture, hero } from './fixture';

test('friendly damaged minions grant armor; enemy minions and heroes do not', () => {
  const { state, summon, run } = fixture();
  summon('watch');
  const attacker = summon('unit'), defender = summon('unit', 1);
  const result = run({ type: 'attack', player: 0, attacker, defender });
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.armor).toBe(1);
  const f = fixture();
  f.summon('watch');
  const hit = f.run({ type: 'attack', player: 0, attacker: f.summon('unit'), defender: hero(1) });
  expect(hit.state.players[0].hero.armor).toBe(0);
  expect(state.players[0].hero.armor).toBe(0);
});

test('self damage draws separately for every hit, including multiple effects in one resolve', () => {
  const f = fixture();
  f.summon('draw');
  f.put('unit', 'deck'); f.put('unit', 'deck');
  const effects = [1, 1].map((amount) => ({ type: 'damage' as const,
    target: { type: 'all' as const, filter: { kind: 'minion' as const } }, amount }));
  // Use an entity trigger to produce two hits from a regular spell event.
  f.api.addTrigger({ kind: 'player', player: 0 }, { trigger: { on: 'afterSpell', whose: 'friendly' }, effects }, true, hero(0));
  const result = f.play();
  expect(result.events.filter((event) => event.type === 'cardDrawn')).toHaveLength(2);
  expect(result.state.players[0].deck).toHaveLength(0);
});

test.each([false, true])('damage source freezes its victim; ice is defender=%s', (defending) => {
  const f = fixture();
  const attacker = f.summon(defending ? 'unit' : 'ice');
  const defender = f.summon(defending ? 'ice' : 'unit', 1);
  const result = f.run({ type: 'attack', player: 0, attacker, defender });
  const victim = result.state.players[defending ? 0 : 1].board[0]!;
  expect(victim.statuses.some((entry) => entry.status === 'frozen')).toBe(true);
});

test('dealtDamage against a hero retains source attribution', () => {
  const f = fixture();
  const result = f.run({ type: 'attack', player: 0, attacker: f.summon('ice'), defender: hero(1) });
  expect(result.state.players[1].hero.statuses[0]!.status).toBe('frozen');
});

test.each([false, true])('weapon afterAttack filters defender; minion=%s, final durability still triggers', (minion) => {
  const f = fixture();
  f.state.players[0].weapon = { instanceId: f.state.nextInstanceId++, cardId: 'blade',
    stats: { attack: createStat(2), durability: createStat(1) } };
  const result = f.run({ type: 'attack', player: 0, attacker: hero(0), defender: minion ? f.summon('unit', 1) : hero(1) });
  expect(result.error).toBeUndefined();
  expect(result.state.players[0].hero.armor).toBe(minion ? 3 : 1);
  expect(result.state.players[0].weapon).toBeNull();
});

test('silenced suppresses intrinsic and registered minion triggers', () => {
  const f = fixture();
  const source = f.summon('watch');
  f.api.addTrigger(source, { trigger: { on: 'damaged', who: 'friendly' }, effects: [{ type: 'gainArmor', amount: 10 }] }, false, source);
  f.api.addStatus(source, 'silenced', 'permanent', source);
  const result = f.run({ type: 'attack', player: 0, attacker: source, defender: f.summon('unit', 1) });
  expect(result.state.players[0].hero.armor).toBe(0);
});
